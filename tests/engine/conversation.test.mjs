import test from "node:test";
import assert from "node:assert/strict";
import { buildRequest, createMockAdapter, createServerAdapter, phraseQuestion } from "../../public/engine/conversation.mjs";
import { createInterview } from "../../public/engine/interview.mjs";

// An interview that has reached Q03, with Q01 and Q02 answered and the steps in between skipped.
function atSubjects() {
  const interview = createInterview({ sessionId: "SESSION-ID" });
  interview.answer({ text: "I love drawing" });
  interview.answer({ selected: { try: ["visual_design", "stories_media"] } });
  while (interview.current().id !== "Q03") interview.answer({ selected: { unsure: true } });
  return { question: interview.current(), context: interview.conversationContext() };
}
const replying = (reply) => ({ name: "fake", phrase: async () => (typeof reply === "string" ? reply : JSON.stringify(reply)) });
const good = {
  questionId: "Q03",
  acknowledgement: "Designing sounds like something you really enjoy.",
  questionText: "Leaving marks aside, which school subjects do you enjoy and which are not for you?",
};
const ask = (adapter, options) => {
  const { question, context } = atSubjects();
  return phraseQuestion(adapter, question, context, options);
};

test("a valid reply is used as written", async () => {
  assert.deepEqual(await ask(replying(good)), {
    acknowledgement: good.acknowledgement, questionText: good.questionText, source: "fake", reason: null,
  });
});

const bad = {
  "malformed JSON": ["{ not json", "invalid_json"],
  "JSON in a code block": ["```json\n" + JSON.stringify(good) + "\n```", "invalid_json"],
  "empty reply": ["", "invalid_json"],
  "null": ["null", "invalid_shape"],
  "a list": [[good], "invalid_shape"],
  "extra field": [{ ...good, options: ["Maths"] }, "invalid_shape"],
  "hidden reasoning field": [{ ...good, reasoning: "x" }, "invalid_shape"],
  "missing acknowledgement": [{ questionId: "Q03", questionText: good.questionText }, "invalid_shape"],
  "acknowledgement is a number": [{ ...good, acknowledgement: 5 }, "invalid_shape"],
  "empty acknowledgement": [{ ...good, acknowledgement: " " }, "acknowledgement_length"],
  "long acknowledgement": [{ ...good, acknowledgement: "a".repeat(141) }, "acknowledgement_length"],
  "long question": [{ ...good, questionText: `Which school subjects do you enjoy ${"really ".repeat(40)}?` }, "question_length"],
  "wrong question ID": [{ ...good, questionId: "Q04" }, "wrong_question_id"],
  "question ID in another case": [{ ...good, questionId: "q03" }, "wrong_question_id"],
  "two questions": [{ ...good, questionText: "Which school subjects do you enjoy? Which are not for you?" }, "not_one_question"],
  "question in the acknowledgement": [{ ...good, acknowledgement: "Designing, right?" }, "not_one_question"],
  "no question": [{ ...good, questionText: "Tell me which school subjects you enjoy." }, "not_one_question"],
  "stream name": [{ ...good, acknowledgement: "That sounds like a PCM student." }, "stream"],
  "stream claim": [{ ...good, acknowledgement: "Science would keep doors open." }, "stream"],
  "exam": [{ ...good, questionText: "Which school subjects do you enjoy for NEET?" }, "stream"],
  "career recommendation": [{ ...good, acknowledgement: "You would be a great designer." }, "recommendation"],
  "advice": [{ ...good, acknowledgement: "You should try designing as a career." }, "recommendation"],
  "perfect match": [{ ...good, acknowledgement: "Designing is perfect for you." }, "recommendation"],
  "markup": [{ ...good, acknowledgement: "<b>Designing</b> is fun." }, "unsafe"],
  "code-like text": [{ ...good, acknowledgement: "onclick='x' designing" }, "unsafe"],
  "link": [{ ...good, acknowledgement: "See www.example.com for more." }, "unsafe"],
  "asks for contact details": [{ ...good, questionText: "Which school subjects do you enjoy, and what is your phone number?" }, "unsafe"],
  "new subject": [{ ...good, acknowledgement: "Biology is lovely too." }, "new_topic"],
  "unrelated question": [{ ...good, questionText: "Where would you travel during summer vacation?" }, "new_topic"],
  "already covered question": [{ ...good, questionText: "Which of these activities would you happily try for a weekend?" }, "repeated_topic"],
};
for (const [why, [reply, reason]] of Object.entries(bad)) {
  test(`fallback: ${why}`, async () => {
    const { question } = atSubjects();
    const r = await ask(replying(reply));
    assert.equal(r.reason, reason);
    assert.equal(r.source, "fallback");
    assert.equal(r.questionText, question.text);
    assert.ok(r.acknowledgement);
  });
}

test("fallback: timeout, rejection, thrown error and non-text reply", async () => {
  let signal;
  const slow = { name: "slow", phrase: (_, options) => { signal = options.signal; return new Promise(() => {}); } };
  assert.equal((await ask(slow, { timeoutMs: 20 })).reason, "timeout");
  assert.equal(signal.aborted, true);
  assert.equal((await ask({ name: "x", phrase: async () => { throw new Error("503"); } })).reason, "error");
  assert.equal((await ask({ name: "x", phrase: () => { throw new Error("sync"); } })).reason, "error");
  assert.equal((await ask({ name: "x", phrase: async () => undefined })).reason, "invalid_json");
});

test("the server adapter is a placeholder that makes no request", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => assert.fail("network used");
  try {
    for (const adapter of [createServerAdapter(), createMockAdapter()]) assert.ok((await ask(adapter)).questionText);
    assert.equal((await ask(createServerAdapter())).reason, "error");
  } finally { globalThis.fetch = original; }
});

test("the mock adapter's replies pass every check for a whole interview", async () => {
  const interview = createInterview({ sessionId: "x" });
  const answers = { Q01: { text: "idk" }, Q02: { text: "yes" }, Q03: { text: "ok" }, Q09: { selected: { area: ["health"] } } };
  while (interview.current()) {
    const q = interview.current();
    const r = await phraseQuestion(createMockAdapter(), q, interview.conversationContext());
    // Discovery questions name streams and subjects, so no adapter may reword them.
    assert.equal(r.source, q.fixedWording ? "engine" : "mock", `${q.id}: ${r.reason}`);
    if (q.fixedWording) assert.equal(r.questionText, q.text);
    interview.answer(answers[q.id] ?? { selected: { unsure: true } });
  }
});

test("no personal information or typed text ever reaches the adapter", async () => {
  const typed = "I am Zubin Qureshi from Nashik, 9876543210, zubin@mail.in, uid Xy12AbC, I love coding";
  const interview = createInterview({ sessionId: "SESSION-ID" });
  const requests = [];
  const spy = { name: "spy", phrase: async (request) => { requests.push(request); return "{}"; } };
  while (interview.current()) {
    await phraseQuestion(spy, interview.current(), interview.conversationContext());
    const q = interview.current();
    if (q.id === "Q11") interview.answer({ selected: { area: ["sport"], condition: ["medical_settings"] }, text: typed });
    else if (q.id === "Q09") interview.answer({ text: `my father wants me to be a lawyer. ${typed}` });
    else interview.answer({ text: typed });
  }
  // One more, as if asked after the private Q11 answer.
  requests.push(buildRequest({ id: "X", topic: "x", text: "x" }, interview.conversationContext()));
  assert.ok(requests.length > 11);
  for (const request of requests) {
    assert.deepEqual(Object.keys(request).sort(), ["answerSummary", "canonicalQuestion", "facts", "question", "questionId", "topic"]);
    // The question reference holds engine IDs only.
    assert.ok(Object.values(request.question).every((v) => /^[A-Za-z0-9_-]+$/.test(v)), JSON.stringify(request.question));
    assert.doesNotMatch(JSON.stringify(request), /Zubin|Qureshi|Nashik|98765|zubin|mail|Xy12|SESSION|father|lawyer|Hospital/i);
    assert.ok(request.answerSummary.length <= 240 && request.facts.length <= 2);
  }
  assert.ok(requests.some((r) => r.facts.includes("working with computers")), "facts should still be useful");
});
