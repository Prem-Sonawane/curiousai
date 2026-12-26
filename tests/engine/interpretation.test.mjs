// How the interview uses an AI reading of an answer. Every reading here is a mocked Gemini reply.
// AI listens and understands; the rules still decide what everything is worth.
import test from "node:test";
import assert from "node:assert/strict";
import { createInterview } from "../../public/engine/interview.mjs";
import { validateInterpretation, allowedFor, questionFor } from "../../public/engine/interpretation.mjs";
import { createServerAdapter, interpretAnswer, phraseQuestion } from "../../public/engine/conversation.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { recommendStudyDirection } from "../../public/engine/study-direction.mjs";
import { aspirationSupport } from "../../public/engine/aspirations.mjs";
import { answerFingerprint, toEngineInput } from "../../public/engine/profile.mjs";
import { buildReport, reportText } from "../../public/engine/report.mjs";

const ev = (group, trait, polarity, quote, extra = {}) => ({ group, trait, polarity, certainty: "clear", owner: "student", quote, ...extra });
const reading = (extra = {}) => ({ quality: "useful", concern: false, evidence: [], ...extra });
function reach(id, pre = {}) {
  const interview = createInterview({ sessionId: "t" });
  while (interview.current().id !== id) interview.answer({ text: pre[interview.current().id] ?? "not sure" });
  return interview;
}
function once(id, text, interpretation, pre) {
  const interview = reach(id, pre);
  const before = interview.result().profile.evidence.length;
  const result = interview.answer({ text, interpretation });
  const { profile, ruledOut } = interview.result();
  return { interview, result, profile, ruledOut, added: profile.evidence.slice(before), transcript: interview.transcript() };
}
const read = (e) => `${e.traitId}${e.contribution > 0 ? "+" : "-"}${e.certainty === "tentative" ? "?" : ""}`;

// --- Languages ---

test("English, Hinglish and Hindi with the same meaning give the same evidence", () => {
  const people = (quote) => reading({ evidence: [ev("style", "people", "positive", quote)] });
  for (const [text, quote] of [["I don't want to work alone", "I don't want to work alone"], ["Akele kaam nahi karna, sabke saath karna hai", "sabke saath karna hai"], ["मुझे टीम के साथ काम करना पसंद है", "टीम के साथ काम करना पसंद है"]]) {
    const { profile, result } = once("Q07", text, people(quote));
    assert.equal(result.readBy, "ai", text);
    assert.deepEqual([profile.workStyle.people.value, profile.workStyle.people.certainty], [1, "clear"], text);
  }
  const income = once("Q08", "paisa achha hona chahiye aur izzat bhi", reading({ lifestyle: { steadyIncomeImportant: true } }));
  assert.equal(income.profile.lifestyle.steadyIncomeImportant, true);
});

test("a Hinglish answer with a family wish and an own interest keeps both apart", () => {
  const text = "Papa chahte hain main doctor banu, par mujhe design pasand hai";
  const { profile } = once("Q09", text, reading({ areas: [{ area: "health", owner: "family", feeling: "curious" }, { area: "design", owner: "student", feeling: "curious" }] }));
  assert.deepEqual(profile.statedAspirations.map((a) => [a.clusterId, a.source]).sort(), [["design", "own_choice"], ["health", "family_expectation"]]);
});

// --- Negatives, confidence and the rules' known misreadings ---

test("negatives are kept, and where the rules disagree the reading is tentative", () => {
  const { added } = once("Q02", "Not sports, I'd rather read stories", reading({ evidence: [ev("interest", "sport_movement", "negative", "Not sports"), ev("interest", "stories_media", "positive", "I'd rather read stories")] }));
  // The rules read "stories" as negative, so the AI's positive reading is kept but marked tentative.
  assert.deepEqual(added.map(read), ["sport_movement-", "stories_media+?"]);
  assert.equal(added[1].extractedBy, "ai");
  assert.equal(added[0].extractedBy, "ai+rule");
});

test("low confidence is not rejection: Science stays open", () => {
  const { ruledOut, added } = once("Q04", "I'm not confident in science", reading({ evidence: [ev("confidence", "physical_science", "negative", "not confident in science"), ev("confidence", "biology", "negative", "not confident in science")] }));
  assert.equal(ruledOut.science, false);
  assert.deepEqual(added.map(read), ["physical_science-", "biology-"]);
  // Without a reading, the rules alone still make the known mistake (OPEN_CONVERSATION_VALIDATION.md, C4).
  assert.equal(once("Q04", "I'm not confident in science").ruledOut.science, true);
});

test("a clear personal no to Science is respected even if the reading leaves it out", () => {
  assert.equal(once("Q03", "I don't want science at all", reading({ evidence: [] })).ruledOut.science, true);
  assert.equal(once("Q03", "My parents want science for me", reading({ rejectsScience: false, areas: [] })).ruledOut.science, false);
});

test("liking and confidence stay apart", () => {
  const liking = once("Q03", "I like science, but I'm not confident in it", reading({ evidence: [ev("liking", "physical_science", "positive", "I like science"), ev("liking", "biology", "positive", "I like science")] }));
  assert.deepEqual(Object.values(liking.profile.subjects).map((s) => [s.liking, s.confidence]), [[1, 0], [1, 0]]);
  // Confidence evidence is not accepted for the subjects-you-enjoy question.
  const wrong = validateInterpretation(reading({ evidence: [ev("confidence", "maths", "negative", "maths")] }), questionFor({ id: "Q03" }), "maths is hard");
  assert.equal(wrong.value.evidence.length, 0);
});

// --- Uncertainty and contradictions ---

test("uncertainty stays uncertain, and missing evidence stays missing", () => {
  const first = once("Q01", "I don't know what I want to do.", reading({ quality: "unsure" }));
  assert.deepEqual([first.result.quality, first.added.length], ["unsure", 0]);
  const plan = once("Q09", "I don't know what I want to do.", reading({ quality: "unsure", outlook: "not_clear" }));
  assert.match(plan.interview.result().summary.unclear.join(" "), /future plan is still open/);
  const lukewarm = once("Q03", "Maths is not my favourite but it is okay", reading({ evidence: [ev("liking", "maths", "negative", "not my favourite", { certainty: "tentative" })] }));
  assert.equal(lukewarm.added[0].certainty, "tentative");
});

test("contradictions are not quietly settled", () => {
  const pre = { Q01: "I love coding", Q02: "not coding though, maybe drawing", Q03: "computers" };
  const mixed = once("FU-CONTRA", "kabhi kabhi", reading({ contradiction: "mixed" }), pre);
  assert.deepEqual(mixed.profile.contradictions.map((c) => c.status), ["accepted_as_mixed"]);
  const unclear = once("FU-CONTRA", "hmm", reading({ quality: "vague" }), pre);
  assert.deepEqual(unclear.profile.contradictions.map((c) => c.status), ["accepted_as_mixed"]);
  const yes = once("FU-CONTRA", "honestly I enjoy it", reading({ contradiction: "enjoys" }), pre);
  assert.deepEqual(yes.profile.contradictions.map((c) => c.status), ["resolved"]);
});

// --- Family expectations ---

test("a parent's wish is never the student's own aspiration", () => {
  const text = "My father is a doctor and he wants me to be one too";
  const { interview } = once("Q12", text, reading({ aspirations: [{ type: "known_person", field: "health", influence: "unknown" }, { type: "profession", careerId: "doctor", area: "health", influence: "family" }] }));
  while (interview.current()) interview.answer({ text: interview.current().id === "FU-ASPIRE" ? "He works hard and helps people" : "not sure" });
  const p = interview.result().profile;
  const support = aspirationSupport(toEngineInput(p).aspirations, { scores: new Map(scoreClusters(p).map((c) => [c.clusterId, c])) });
  // Admiring how he helps people may add a little, as any admired quality does. His wish adds nothing.
  assert.ok(!support.get("health")?.wanted && (support.get("health")?.support ?? 0) <= 0.5, JSON.stringify(support.get("health")));
  assert.ok(!p.aspirations.some((a) => a.similarWork === "yes"));
  assert.ok(p.aspirations.some((a) => a.careerId === "doctor" && a.influence === "family"));
  const engineer = once("Q09", "My parents want me to become an engineer, but I don't.", reading({ areas: [{ area: "engineering", owner: "family", feeling: "curious" }] }));
  assert.deepEqual(engineer.profile.statedAspirations.map((a) => [a.clusterId, a.source]), [["engineering", "family_expectation"]]);
  // Evidence said to be the family's, or about the past, is never the student's.
  const v = validateInterpretation(reading({ evidence: [ev("interest", "computing", "positive", "coding", { owner: "family" }), ev("interest", "sport_movement", "positive", "dancing", { past: true })] }), questionFor({ id: "Q02" }), "my parents want coding, I used to love dancing");
  assert.equal(v.value.evidence.length, 0);
});

// --- Gemini cannot change scoring or recommendations ---

test("a reading cannot make an answer count for more than the question allows", () => {
  const plain = once("Q01", "I play cricket", reading({ evidence: [ev("interest", "sport_movement", "positive", "cricket")] }));
  const pushy = once("Q01", "I play cricket", reading({ evidence: [{ ...ev("interest", "sport_movement", "positive", "cricket"), value: 1, weight: 9, contribution: 5 }],
    streamScores: { PCM: 99 }, recommendedStream: "PCM", careers: ["doctor"], fit: 100, score: 100, thresholds: { strongLead: 0 } }));
  assert.deepEqual(pushy.added.map((e) => e.contribution), plain.added.map((e) => e.contribution));
  assert.equal(plain.added[0].contribution, 0.5); // Q01's own value
  assert.equal(allowedFor(questionFor({ id: "Q07" })).groups.style, 1);
});

test("a whole conversation read by AI is scored by the rules alone", () => {
  // The same answers, once with AI readings and once with a reading that adds forbidden fields.
  const words = { Q01: "I code games", Q03: "maths and computers", Q07: "on my own" };
  const readings = { Q01: reading({ evidence: [ev("interest", "computing", "positive", "code games")] }), Q03: reading({ evidence: [ev("liking", "maths", "positive", "maths"), ev("liking", "computers", "positive", "computers")] }), Q07: reading({ evidence: [ev("style", "people", "negative", "on my own")] }) };
  const run = (extra) => {
    const interview = createInterview({ sessionId: "s" });
    while (interview.current()) {
      const id = interview.current().id;
      interview.answer({ text: words[id] ?? "not sure", interpretation: words[id] ? { ...readings[id], ...extra } : undefined });
    }
    return interview.result();
  };
  const honest = run({}), pushy = run({ recommendedStream: "ARTS", stream: "ARTS", streamScores: [{ streamId: "ARTS", fit: 100 }], rankedCareers: ["lawyer"] });
  assert.deepEqual(pushy.profile, honest.profile);
  const p = { ...honest.profile, aptitude: { status: "skipped", domains: {} } };
  // Stream fits come only from the scoring code and the profile's evidence.
  assert.deepEqual(scoreStreams({ ...p, sessionId: answerFingerprint(p) }), scoreStreams({ ...pushy.profile, aptitude: p.aptitude, sessionId: answerFingerprint(p) }));
  assert.notEqual(recommendStudyDirection(p, { ruledOut: honest.ruledOut }).primary, "ARTS");
});

test("an explicit 'no' is never dropped by a reading that misses it", () => {
  const { ruledOut, profile } = once("Q11", "no blood please, and not banking", reading({ evidence: [] }));
  assert.ok(ruledOut.clusterIds.includes("finance"));
  assert.deepEqual(profile.constraints.avoidConditions, ["medical_settings"]);
});

test("quotes must be the student's own words, and fields must belong to the question", () => {
  const q = questionFor({ id: "Q01" });
  const v = validateInterpretation(reading({ evidence: [ev("interest", "computing", "positive", "I love coding"), ev("liking", "maths", "positive", "cricket"), ev("interest", "made_up", "positive", "cricket")], strengths: ["leading"], avoidConditions: ["physical_risk"] }), q, "I play cricket");
  assert.deepEqual([v.value.evidence.length, v.value.strengths.length, v.value.avoidConditions.length], [0, 0, 0]);
  for (const bad of [null, "nope", [], { quality: "great", concern: false, evidence: [] }, { quality: "useful", evidence: [] }]) assert.equal(validateInterpretation(bad, q, "x").ok, false);
});

test("only listed public figures are kept, never other names", () => {
  const v = validateInterpretation(reading({ aspirations: [{ type: "person", figureId: "ratan_tata", field: "business", influence: "own" }, { type: "person", figureId: "my_uncle_raj", influence: "own" }] }), questionFor({ id: "Q12" }), "Ratan Tata and my uncle Raj");
  assert.deepEqual(v.value.aspirations.map((a) => a.figureId), ["ratan_tata", null]);
});

// --- Distress ---

test("a concern from either check pauses the interview, and nothing is kept", () => {
  const interview = reach("Q02");
  const before = JSON.stringify(interview.result());
  assert.equal(interview.answer({ text: "I don't see the point of living anymore", interpretation: reading({ concern: true }) }).type, "support");
  assert.equal(interview.answer({ text: "I want to die", interpretation: reading({ concern: false }) }).type, "support");
  assert.equal(JSON.stringify(interview.result()), before);
  assert.equal(interview.transcript().length, 1); // only "not sure" to Q01
});

// --- Session continuity, failures and traceability ---

test("AI and rule readings mix in one session; a failed reading never adds or loses an answer", () => {
  const interview = createInterview({ sessionId: "c" });
  let n = 0;
  while (interview.current()) {
    const id = interview.current().id;
    // Every third answer has no reading, as if the server failed; one reading is malformed.
    const interpretation = n % 3 === 2 ? undefined : n === 4 ? "{broken" : reading({ quality: "unsure" });
    assert.equal(interview.answer({ text: "not sure", interpretation }).type, "accepted", id);
    n++;
  }
  const t = interview.transcript();
  assert.equal(t.length, interview.answers().length);
  assert.ok(t.some((x) => x.readBy === "ai") && t.some((x) => x.readBy === "rules"));
  assert.equal(t.find((x) => x.reason === "invalid_json")?.readBy, "rules");
  assert.equal(interview.result().profile.interviewStatus, "complete");
});

test("the original words are kept for traceability, but never in the profile or report", () => {
  const words = "I secretly love building robots with my cousin";
  const { interview } = once("Q01", words, reading({ evidence: [ev("interest", "computing", "positive", "building robots")] }));
  assert.equal(interview.transcript().at(-1).text, words);
  const { profile, ruledOut } = interview.result();
  assert.doesNotMatch(JSON.stringify(interview.result()), /secretly|cousin/);
  while (interview.current()) interview.answer({ text: "not sure" });
  const done = interview.result();
  const r = buildReport({ profile: { ...done.profile, aptitude: { status: "skipped", domains: {} } }, ruledOut: done.ruledOut });
  assert.doesNotMatch(reportText(r).join(" "), /secretly|cousin|robots with/);
  void profile; void ruledOut;
});

// --- The adapter in the browser ---

test("the server adapter: a failed or slow reading falls back to the rules", async () => {
  const fail = createServerAdapter({ send: async () => { throw new Error("503"); } });
  assert.deepEqual(await interpretAnswer(fail, questionFor({ id: "Q01" }), "cricket"), { interpretation: undefined, reason: "error" });
  const slow = createServerAdapter({ send: () => new Promise(() => {}) });
  assert.equal((await interpretAnswer(slow, questionFor({ id: "Q01" }), "cricket", { timeoutMs: 20 })).reason, "timeout");
  assert.equal((await interpretAnswer(createServerAdapter(), questionFor({ id: "Q01" }), "cricket")).reason, "error");
});

test("the server adapter sees the last answer only when it is not private", async () => {
  const sent = [];
  const adapter = createServerAdapter({ send: async (body) => { sent.push(body); return { reply: "{}" }; } });
  const interview = reach("Q02", { Q01: "I love drawing" });
  await phraseQuestion(adapter, interview.current(), interview.conversationContext());
  assert.equal(sent.at(-1).request.studentAnswer, "I love drawing");
  // Who inspires them is private, so the next question gets no words to respond to.
  const after = reach("Q12");
  after.answer({ text: "I admire my uncle, he is a nurse" });
  await phraseQuestion(adapter, after.current(), after.conversationContext());
  assert.equal(sent.at(-1).request.studentAnswer, "");
  assert.deepEqual(sent[0].request.question, { id: "Q02" });
});
