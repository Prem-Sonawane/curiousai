// The conversation adapter: the only place wording from an AI can enter the interview.
// The engine has already chosen the question. An adapter may only reword it, and
// anything that fails a check is replaced by the engine's own wording.
//
// Adapter interface:
//   { name, phrase(request, { signal }) -> Promise<string> }    // a JSON string
//   optional: sendsAnswers (true if the student's last answer may be included, so the
//             acknowledgement can respond to it), interpret(request, { signal }) -> Promise<object>
//
// The request never holds the student's name, contact details or IDs. Only an adapter with
// sendsAnswers receives the student's own words, after the page has removed their name and the
// server has removed numbers and email addresses. The question may name a public figure the
// student mentioned, but only one from the fixed list in aspirations.mjs.

import { CAREERS } from "./careers.mjs";
import { SUBJECT_LABELS } from "./labels.mjs";
import { MAX_ANSWER, questionRef } from "./interpretation.mjs";

const LIMITS = Object.freeze({ acknowledgement: 140, question: 260, summary: 240, facts: 2 });
const TIMEOUT_MS = 6000;
const INTERPRET_TIMEOUT_MS = 10000;

export function buildRequest(question, context, { withAnswer = false } = {}) {
  return Object.freeze({
    questionId: question.id,
    question: questionRef(question),
    topic: question.topic,
    canonicalQuestion: question.text,
    answerSummary: context.summary.slice(0, LIMITS.summary),
    facts: context.facts.slice(0, LIMITS.facts),
    ...(withAnswer ? { studentAnswer: String(context.lastAnswer ?? "").slice(0, MAX_ANSWER), covered: (context.covered ?? []).slice(-16) } : {}),
  });
}

// ---- Adapters ----

/** For tests and local development. Works offline and always gives the same reply. */
export function createMockAdapter() {
  return {
    name: "mock",
    async phrase(request) {
      return JSON.stringify({
        questionId: request.questionId,
        acknowledgement: mockAcknowledgement(request),
        questionText: request.canonicalQuestion,
      });
    },
  };
}

function mockAcknowledgement({ questionId, facts }) {
  if (questionId === "Q01") return "Let us start with something easy.";
  if (!facts.length) return "Thanks, that helps.";
  const about = joinWords(facts);
  const lines = [`It is nice to hear about ${about}.`, `Thanks for telling me about ${about}.`, `I will remember ${about}.`];
  return lines[questionId.charCodeAt(questionId.length - 1) % lines.length];
}

/**
 * Talks to the server endpoint (api/conversation.js), which alone holds the AI key and calls the
 * AI. `send(body, { signal })` is the page's transport, so this file makes no request itself.
 * Without one, every call fails and students see the engine's own wording.
 */
export function createServerAdapter({ send } = {}) {
  const call = async (body, options) => {
    if (typeof send !== "function") throw new Error("The server conversation adapter is not available");
    return send(body, options);
  };
  return {
    name: "server",
    sendsAnswers: typeof send === "function",
    async phrase(request, options) {
      const reply = await call({ action: "phrase", request }, options);
      if (typeof reply?.reply !== "string") throw new Error("invalid server reply");
      return reply.reply;
    },
    async interpret(request, options) {
      const reply = await call({ action: "interpret", request }, options);
      if (!reply || typeof reply.interpretation !== "object") throw new Error("invalid server reply");
      return reply.interpretation;
    },
  };
}

/**
 * Asks an adapter to read one answer. Resolves to the raw reading, which interview.answer()
 * checks, or undefined if there is none, so the rules read the answer instead. Never rejects.
 */
export async function interpretAnswer(adapter, question, text, { timeoutMs = INTERPRET_TIMEOUT_MS } = {}) {
  if (typeof adapter?.interpret !== "function" || !String(text).trim()) return { interpretation: undefined, reason: "no_interpreter" };
  const controller = new AbortController();
  let timer;
  try {
    const interpretation = await Promise.race([
      adapter.interpret({ question: questionRef(question), answer: String(text).trim().slice(0, MAX_ANSWER) }, { signal: controller.signal }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), timeoutMs); }),
    ]);
    return { interpretation, reason: null };
  } catch (err) {
    return { interpretation: undefined, reason: err?.message === "timeout" ? "timeout" : "error" };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

// ---- Using an adapter safely ----

/** Always resolves to { acknowledgement, questionText, source, reason }. Never rejects. */
export async function phraseQuestion(adapter, question, context, { timeoutMs = TIMEOUT_MS } = {}) {
  // Questions that name streams, subjects or an activity are always shown exactly as written.
  if (question.fixedWording) return { acknowledgement: localAcknowledgement(context), questionText: question.text, source: "engine", reason: null };
  const controller = new AbortController();
  let timer;
  try {
    const raw = await Promise.race([
      adapter.phrase(buildRequest(question, context, { withAnswer: adapter.sendsAnswers === true }), { signal: controller.signal }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), timeoutMs); }),
    ]);
    const checked = validateReply(raw, question, context);
    if (checked.ok) return { ...checked.value, source: adapter.name, reason: null };
    return fallback(question, context, checked.reason);
  } catch (err) {
    return fallback(question, context, err?.message === "timeout" ? "timeout" : "error");
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

function fallback(question, context, reason) {
  return { acknowledgement: localAcknowledgement(context), questionText: question.text, source: "fallback", reason };
}

const NOT_SURE = ["That is completely fine.", "No problem, we can leave that open.", "Many students feel the same way.", "That is okay. Let us try something else."];

export function localAcknowledgement({ previous, facts, thanks = "" }) {
  if (!previous) return "";
  if (previous.quality === "unsure" || previous.quality === "vague") return NOT_SURE[previous.number % NOT_SURE.length];
  if (previous.quality === "not_understood") return "Thanks for telling me in your own words.";
  if (!thanks.includes("{facts}")) return thanks;
  return facts.length ? thanks.replace("{facts}", joinWords(facts)) : "Thanks for sharing that.";
}

const joinWords = (words) => words.join(words.some((w) => w.includes(" and ")) ? " as well as " : " and ");

// ---- Checks on the reply ----

const BLOCKED = {
  stream: /\b(pcmb?|pcb|jee|neet|streams?|commerce|humanities|science (is|would|will|side|group)|(choose|take|pick|opt for|go for|study) (science|arts|maths|biology))\b/i,
  recommendation: /\b(recommend\w*|suggest\w*|advi[sc]e\w*|you (should|must|ought|need to)|ideal|perfect|best (career|job|option|path|choice|fit)|(good|great|right|suited|suitable|meant|born|cut out) (fit |match )?(for|to be)|you('d| would|'ll| will| could| can) (be|become|make)|careers? (in|as)|become an?)\b/i,
  unsafe: /[<>{}\[\]`\\=]|https?:|www\.|\S@\S|\d{5,}|\b(kill\w*|suicid\w*|die|dead|sex\w*|drugs?|stupid|idiot|dumb|ugly|depress\w*|diagnos\w*|iq|password|otp|phone number|address)\b/i,
};

const STOP_WORDS = new Set(("a an the and or but if of in on at to for from with about into is are was were be been do does did have has had you your "
  + "i me my we us it its this that these those there here what which who whose when where why how would could can will shall may might "
  + "one any some so too very just really more most much many like feel right now tell please").split(" "));

const stem = (word) => word.replace(/(ies|ing|ed|es|s)$/, "");
const contentWords = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{M}']+/gu) ?? [])
  .filter((w) => w.length > 2 && !STOP_WORDS.has(w)).map(stem));

function similarity(a, b) {
  const [x, y] = [contentWords(a), contentWords(b)];
  if (!x.size || !y.size) return 0;
  return [...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size);
}

// Subjects and careers an AI might slip in although the engine did not ask about them.
const TOPIC_WORDS = [...new Set([
  ...CAREERS.map((c) => c.title.toLowerCase()),
  ...Object.values(SUBJECT_LABELS).flatMap((l) => l.toLowerCase().split(/, | and | or /)),
  "engineering", "engineer", "medicine", "coding", "biology", "physics", "chemistry", "maths", "mathematics", "law", "banking", "civil services",
])].filter((w) => w.length > 2);
const mentions = (text, word) => new RegExp(`(^|[^\\p{L}])${word}s?([^\\p{L}]|$)`, "iu").test(text);

/** Returns { ok: true, value } or { ok: false, reason }. */
export function validateReply(raw, question, context) {
  const no = (reason) => ({ ok: false, reason });
  let reply;
  try { reply = JSON.parse(raw); } catch { return no("invalid_json"); }
  if (reply === null || typeof reply !== "object" || Array.isArray(reply)) return no("invalid_shape");
  if (Object.keys(reply).sort().join() !== "acknowledgement,questionId,questionText") return no("invalid_shape");
  if (reply.questionId !== question.id) return no("wrong_question_id");
  if (typeof reply.acknowledgement !== "string" || typeof reply.questionText !== "string") return no("invalid_shape");

  const acknowledgement = reply.acknowledgement.trim();
  const questionText = reply.questionText.trim();
  if (!acknowledgement || acknowledgement.length > LIMITS.acknowledgement) return no("acknowledgement_length");
  if (questionText.length < 10 || questionText.length > LIMITS.question) return no("question_length");
  if (/[?？]/.test(acknowledgement) || (questionText.match(/[?？]/g) ?? []).length !== 1 || !/[?？]$/.test(questionText)) return no("not_one_question");

  const all = `${acknowledgement} ${questionText}`;
  for (const [reason, pattern] of Object.entries(BLOCKED)) if (pattern.test(all)) return no(reason);

  // The student's own words may be echoed back, but nothing new may be brought in.
  const allowed = `${question.text} ${context.facts.join(" ")} ${context.lastAnswer ?? ""}`;
  if (TOPIC_WORDS.some((w) => mentions(all, w) && !mentions(allowed, w))) return no("new_topic");
  const toThis = similarity(questionText, question.text);
  const toCovered = Math.max(0, ...context.covered.map((text) => similarity(questionText, text)));
  if (toCovered > 0 && toCovered >= toThis) return no("repeated_topic");
  if (toThis < 0.3) return no("new_topic");
  return { ok: true, value: { acknowledgement, questionText } };
}
