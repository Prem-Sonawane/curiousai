import test from "node:test";
import assert from "node:assert/strict";
import { MAX_DISCOVERY_FOLLOW_UPS, MAX_FOLLOW_UPS, MAX_QUESTIONS, MAX_TOTAL, createInterview } from "../../public/engine/interview.mjs";
import { CORE_QUESTIONS, PROBES, aspirationQuestion, clarifyQuestion, contradictionQuestion, gapQuestion, reasonQuestion } from "../../public/engine/questions.mjs";
import { areasFromText, isVague, rejectsScience, signalsFromText } from "../../public/engine/signals.mjs";
import { needsSupport } from "../../public/engine/safety.mjs";
import { CLUSTER_IDS } from "../../public/engine/taxonomy.mjs";
import { INTERESTS, SUBJECTS, WORK_STYLES, MOTIVATIONS, AVOID_CONDITIONS } from "../../public/engine/vocabulary.mjs";
import { toEngineInput } from "../../public/engine/profile.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { selectCards } from "../../public/engine/select-cards.mjs";
import { random } from "./fixtures.mjs";
import { STUDENTS } from "./students.mjs";

const pick = (selected, text = "") => ({ selected, text });
const type = (text) => ({ text });
const UNSURE = { selected: { unsure: true } };
// Discovery questions (stream plans, subjects, experiments...) are never scored, so the limits on
// scored questions are checked without them.
const isDiscovery = (id) => /^(Q13|Q14|DS-.+|JX-.+)$/.test(id); // journey questions (JX-) are never scored either
const scored = (ids) => ids.filter((id) => !isDiscovery(id));

/** Answers every question from a script keyed by question ID. Anything missing is "Not sure yet". */
function run(script = {}, sessionId = "test") {
  const interview = createInterview({ sessionId });
  for (let i = 0; interview.current(); i++) {
    assert.ok(i < 30, "interview never ended");
    const q = interview.current();
    assert.equal(interview.answer(script[q.id] ?? UNSURE).type, "accepted", q.id);
  }
  const result = interview.result();
  return {
    ...result, interview, ids: interview.askedIds(), answers: interview.answers(),
    top: scoreClusters(result.profile)[0].clusterId, outcome: scoreStreams(result.profile).streamOutcome,
  };
}


// --- Question tables ---

const allQuestions = [
  ...CORE_QUESTIONS, ...PROBES,
  ...CORE_QUESTIONS.filter((q) => ["Q02", "Q03", "Q05"].includes(q.id)).map(clarifyQuestion),
  ...[{ type: "person", field: "media", figureId: "shah_rukh_khan" }, { type: "known_person" }, { type: "profession" }, { type: "profession", clusterId: "design" }].map((a) => aspirationQuestion([a])),
  ...INTERESTS.map(contradictionQuestion), ...CLUSTER_IDS.map(reasonQuestion), gapQuestion("design", "health"),
];

test("there are 11 core questions, and every question is well formed", () => {
  assert.equal(CORE_QUESTIONS.length, 11);
  const allowed = { interest: INTERESTS, liking: SUBJECTS, confidence: SUBJECTS, style: WORK_STYLES, motivation: MOTIVATIONS };
  for (const q of allQuestions) {
    assert.equal(q.text.match(/\?/g)?.length, 1, `${q.id} must ask one question`);
    assert.ok(q.text.length <= 240, q.id);
    assert.doesNotMatch(q.text, /PCM|PCB|JEE|NEET|stream|commerce/i, q.id);
    for (const part of q.parts) {
      assert.equal(new Set(part.options.map((o) => o.id)).size, part.options.length, q.id);
      for (const o of part.options) {
        assert.ok(o.label, q.id);
        for (const [group, trait, value] of o.signals) assert.ok(allowed[group].includes(trait) && Math.abs(value) <= 1, `${q.id}.${o.id}`);
        if (o.curious || o.avoid) assert.ok(CLUSTER_IDS.includes(o.curious ?? o.avoid));
        if (o.avoidCondition) assert.ok(AVOID_CONDITIONS.includes(o.avoidCondition));
      }
    }
  }
});

test("questions that measure interests offer every interest, so none is favoured", () => {
  for (const id of ["Q01", "Q02", "Q05", "Q06"]) {
    const offered = new Set(CORE_QUESTIONS.find((q) => q.id === id).parts.flatMap((p) => p.options.flatMap((o) => o.signals.map((s) => s[1]))));
    assert.deepEqual([...offered].sort(), [...INTERESTS].sort(), id);
  }
});

// --- Students ---

for (const [name, { script, top, probe, streams }] of Object.entries(STUDENTS)) {
  test(`${name} student: sensible path and profile`, () => {
    const r = run(script);
    assert.equal(r.top, top);
    assert.ok(r.ids.includes(probe), `${r.ids}`);
    assert.deepEqual(r.outcome.streams, streams);
    assert.equal(scored(r.ids).length, 12);
    assert.ok(r.ids.includes("Q13") || r.ids.includes("DS-STREAM-WHY"), "stream plans are asked about");
    assert.ok(r.ids.includes("Q14"), "Class 11 subjects are explored");
    assert.equal(r.profile.interviewStatus, "complete");
    assert.equal(selectCards(r.profile, { ruledOut: r.ruledOut }).cards.length, 6);
  });
}

test("unsure student: nothing is forced", () => {
  const r = run();
  assert.deepEqual(r.outcome, { type: "still_exploring", streams: [], reasonCodes: ["LOW_SCORE", "THREE_CLOSE"] });
  for (const c of scoreClusters(r.profile)) assert.equal(c.fit, 50);
  assert.equal(r.profile.evidence.length, 0);
  assert.ok(r.ids.includes("Q10-WIDE"));
  assert.match(r.summary.unclear.join(" "), /not sure about/);
  assert.match(r.summary.unclear.join(" "), /keep exploring/);
});

// --- Science eligibility ---

const asksScience = (r) => r.ids.includes("Q10-SCI");

test("a student who rejects Science is never asked to compare sciences", () => {
  const base = STUDENTS.pcm.script;
  const tapped = run({ ...base, Q03: pick({ like: ["maths", "computers"], dislike: ["physical_science", "biology"] }) });
  const typed = run({ ...base, Q01: type("I love coding but I don't want science") });
  const hindi = run({ ...base, Q05: type("science nahi chahiye") });
  for (const r of [tapped, typed, hindi]) {
    assert.ok(!asksScience(r));
    assert.ok(!r.interview.scienceGate());
  }
});

test("the science question needs evidence from a subject AND a separate interest", () => {
  const subjectOnly = run({ Q03: pick({ like: ["physical_science", "biology"] }) });
  const interestOnly = run({ Q01: type("I do experiments"), Q02: pick({ try: ["physical_science", "living_world"] }) });
  const mathsOnly = run({ Q02: pick({ try: ["maths_puzzles"] }), Q03: pick({ like: ["maths"] }) });
  for (const r of [subjectOnly, interestOnly, mathsOnly]) assert.ok(!asksScience(r));
  assert.ok(asksScience(run({ Q02: pick({ try: ["living_world"] }), Q03: pick({ like: ["biology"] }) })));
});

// --- Vague, contradictory and family answers ---

test("a vague answer gets one clarification, only where it helps", () => {
  const r = run({ Q02: type("yes"), Q03: type("hmm") });
  // In journey order: Q05 (Discover) comes before Q03 (Explore).
  assert.deepEqual(r.ids.filter((id) => id.startsWith("FU-CLARIFY")), ["FU-CLARIFY-Q02", "FU-CLARIFY-Q05", "FU-CLARIFY-Q03"]);
  // Saying "I don't know" is an answer. It is accepted, not asked again.
  const honest = run({ Q02: type("I'm not sure"), Q03: type("I don't know") });
  assert.ok(!honest.ids.some((id) => ["FU-CLARIFY-Q02", "FU-CLARIFY-Q03"].includes(id)));
  // Asking again is pointless when the answer would not change anything.
  assert.ok(!run({ ...STUDENTS.design.script, Q05: type("idk") }).ids.some((id) => id.startsWith("FU-CLARIFY")));
  assert.ok(!run({ ...STUDENTS.design.script, Q07: type("ok") }).ids.some((id) => id.startsWith("FU-CLARIFY")));
});

test("a clarified answer counts as the original question", () => {
  const r = run({ Q02: type("hmm"), "FU-CLARIFY-Q02": pick({ try: ["computing"] }) });
  const [e] = r.profile.evidence;
  assert.deepEqual([e.questionId, e.askedAs, e.kind, e.traitId], ["Q02", "FU-CLARIFY-Q02", "followup", "computing"]);
});

test("contradictory answers are kept, asked about once, and never guessed", () => {
  const script = { Q01: type("I love coding"), Q02: pick({ try: ["visual_design"], skip: ["computing"] }), Q03: pick({ like: ["computers"] }), Q05: pick({ pick: ["app"] }) };
  const mixed = run({ ...script, "FU-CONTRA": pick({ pick: ["sometimes"] }) });
  assert.equal(mixed.ids.filter((id) => id === "FU-CONTRA").length, 1);
  assert.equal(mixed.profile.contradictions[0].status, "accepted_as_mixed");
  assert.match(mixed.summary.unclear.join(), /mixed feelings about working with computers/);
  assert.equal(run({ ...script, "FU-CONTRA": pick({ pick: ["yes"] }) }).profile.contradictions[0].status, "resolved");
});

test("avoiding an area the student liked is questioned, not silently applied", () => {
  const script = { ...STUDENTS.design.script, Q11: pick({ area: ["design"] }) };
  assert.ok(run(script).ids.at(-1) === "FU-CONTRA");
  assert.deepEqual(run({ ...script, "FU-CONTRA": pick({ pick: ["yes"] }) }).ruledOut.clusterIds, []);
  assert.deepEqual(run({ ...script, "FU-CONTRA": pick({ pick: ["no"] }) }).ruledOut.clusterIds, ["design"]);
});

test("family expectation is recorded but never scored", () => {
  const typed = run({ Q09: type("my parents want me to be an engineer") });
  const tapped = run({ Q09: pick({ area: ["engineering"] }), "FU-REASON": pick({ pick: ["family"] }) });
  for (const r of [typed, tapped]) {
    assert.deepEqual(r.profile.statedAspirations.map((a) => [a.label, a.source]), [["Engineering and building", "family_expectation"]]);
    assert.equal(r.profile.evidence.length, 0);
    for (const c of scoreClusters(r.profile)) assert.equal(c.fit, 50);
    assert.match(r.summary.unclear.join(), /kept that apart/);
  }
});

test("naming a job is curiosity, not proof of interest", () => {
  const r = run({ Q09: type("doctor"), "FU-REASON": pick({ pick: ["income"] }) });
  assert.ok(r.ids.includes("FU-REASON"));
  assert.equal(r.profile.evidence.length, 0);
  assert.equal(r.profile.lifestyle.steadyIncomeImportant, true);
});

// --- Limits ---

test("never more than 16 questions, 3 scored follow-ups or 1 about a role model, whatever is answered", () => {
  const next = random(99);
  const texts = ["yes", "idk", "I love coding but hate drawing", "doctor", "my father wants law", "cricket", "asdf", "science nahi", "maths is hard", "", "Virat Kohli", "I want to be a pilot"];
  const seen = new Set();
  for (let i = 0; i < 4000; i++) {
    const interview = createInterview({ sessionId: `s${i}` });
    let previousWasFollowUp = false;
    while (interview.current()) {
      const q = interview.current();
      const isFollowUp = q.isFollowUp === true;
      assert.ok(!(isFollowUp && previousWasFollowUp), "two follow-ups in a row");
      if (q.id === "Q10-SCI") assert.ok(interview.scienceGate());
      previousWasFollowUp = isFollowUp;
      const selected = {};
      for (const part of q.parts) if (next() < 0.7) selected[part.key] = part.options.filter(() => next() < 0.3).map((o) => o.id);
      const r = interview.answer({ selected, text: texts[Math.floor(next() * texts.length)] });
      if (r.type === "empty") interview.answer(UNSURE);
    }
    const ids = interview.askedIds();
    ids.forEach((id) => seen.add(id));
    assert.ok(scored(ids).length >= 12 && scored(ids).length <= MAX_QUESTIONS, `${ids.length}`);
    assert.ok(ids.length <= MAX_TOTAL, `${ids.length}`);
    assert.ok(ids.filter((id) => id.startsWith("DS-") && id !== "DS-REFLECT").length <= MAX_DISCOVERY_FOLLOW_UPS);
    assert.equal(ids.includes("DS-EXPERIMENT"), ids.includes("DS-REFLECT"), "an activity is always followed by a reflection");
    assert.ok(ids.filter((id) => id.startsWith("FU-") && id !== "FU-ASPIRE").length <= MAX_FOLLOW_UPS);
    assert.equal(new Set(ids).size, ids.length, `repeated question: ${ids}`);
    for (const q of CORE_QUESTIONS) assert.ok(ids.includes(q.id), `${q.id} was skipped`);
    assert.equal(ids.filter((id) => id.startsWith("Q10")).length, 1);
    const { profile } = interview.result();
    assert.deepEqual(toEngineInput(profile).ignored, []); // the scoring code understands all of it
  }
  for (const id of ["FU-CONTRA", "FU-ASPIRE", "FU-REASON", "FU-GAP", "FU-CLARIFY-Q02", ...PROBES.map((p) => p.id)]) assert.ok(seen.has(id), `${id} never asked`);
});

test("the 16-question limit is reached and holds", () => {
  const r = run({ Q02: type("yes"), Q03: type("ok"), Q05: type("idk"), Q12: type("Virat Kohli") });
  assert.equal(scored(r.ids).length, 16);
  assert.equal(r.interview.current(), null);
  assert.equal(r.interview.answer(type("more")).type, "finished");
  assert.deepEqual(r.interview.progress(), { number: r.ids.length, about: Math.max(17, r.ids.length), section: null, sectionIndex: 6 });
});

test("progress starts at 1 of about 17, in the first of six sections", () => {
  assert.deepEqual(createInterview().progress(), { number: 1, about: 17, section: "discover", sectionIndex: 0 });
});

// --- Signals ---

test("every signal can be traced to a question and an option or matched word", () => {
  for (const { script } of Object.values(STUDENTS)) {
    const { profile, answers } = run(script);
    const traits = [profile.interests, profile.subjects, profile.workStyle, profile.motivations].flatMap((g) => Object.entries(g));
    assert.ok(traits.length >= 6, `${traits.length}`);
    for (const [trait, { evidenceIds }] of traits) {
      assert.ok(evidenceIds.length, trait);
      for (const id of evidenceIds) {
        const e = profile.evidence.find((x) => x.id === id);
        assert.equal(e.traitId, trait);
        const answer = answers.find((a) => a.questionId === e.askedAs);
        assert.ok(answer.evidenceIds.includes(id));
        if (e.optionId) assert.ok(answer.options.some((o) => o.id === e.optionId));
        else assert.ok(script[e.askedAs].text.toLowerCase().includes(e.quote), e.quote);
      }
    }
  }
});

test("evidence keeps only the matched word, never the full typed answer", () => {
  const secret = "My name is Zubin Qureshi, call 9876543210, I love coding";
  const out = JSON.stringify(run({ Q01: type(secret) }).profile);
  assert.match(out, /"quote":"coding"/);
  assert.doesNotMatch(out, /Zubin|Qureshi|9876543210/);
});

test("typed text mapping", () => {
  const map = (group, text) => Object.fromEntries(signalsFromText(group, 1, text).map((s) => [s.trait, s.value]));
  const cases = [
    ["interest", "I can't stop drawing", { visual_design: 1 }],
    ["interest", "I never get bored of chess", { maths_puzzles: 1 }],
    ["interest", "I hate coding but love cricket", { computing: -1, sport_movement: 1 }],
    ["interest", "I work hard at cricket", { sport_movement: 1 }],
    ["interest", "maybe painting", { visual_design: 0.3 }],
    ["interest", "my parents want me to learn coding", {}],
    ["interest", "मुझे चित्र बनाना पसंद है", { visual_design: 1 }],
    ["liking", "I hate maths and physics, but love art", { maths: -1, physical_science: -1, art_music: 1 }],
    ["liking", "I love computer science", { computers: 1 }],
    // Finding a subject hard is about confidence, not liking (Phase 2 rule: low confidence is not dislike).
    ["liking", "maths is hard, english is easy", { languages: 1 }],
    ["confidence", "maths is hard, english is easy", { maths: -1, languages: 1 }],
    ["liking", "I like maths even though it is hard", { maths: 1 }],
    ["liking", "Mujhe maths pasand hai but physics difficult lagti hai", { maths: 1 }],
    ["liking", "I like it", {}],
    ["motivation", "I don't want to help people", {}],
  ];
  for (const [group, text, expected] of cases) assert.deepEqual(map(group, text), expected, text);
});

test("vague text, science rejection and job words", () => {
  for (const t of ["yes", "I don't know", "umm ok", "Nothing much, just phone", "pata nahi", "पता नहीं", "..."]) assert.ok(isVague(t), t);
  for (const t of ["I love it when we paint", "cricket", "good at maths"]) assert.ok(!isVague(t), t);
  for (const t of ["I don't want science", "not PCM", "I hate science"]) assert.ok(rejectsScience(t), t);
  for (const t of ["I hate computer science", "I like science", "social science is boring"]) assert.ok(!rejectsScience(t), t);
  assert.deepEqual(areasFromText("a doctor or a lawyer").map((a) => a.clusterId), ["health", "law_policy"]);
});

test("unknown options and too many choices are ignored", () => {
  const interview = createInterview();
  assert.equal(interview.answer({ selected: { pick: ["recommend_pcm"], hacked: ["x"] } }).type, "empty");
  assert.equal(interview.answer({}).type, "empty");
  assert.equal(interview.current().id, "Q01");
  interview.answer(UNSURE);
  interview.answer(pick({ try: INTERESTS.slice() }));
  assert.equal(Object.keys(interview.result().profile.interests).length, 3);
});

test("the same answers always give the same interview", () => {
  const { script } = STUDENTS.health;
  assert.deepEqual(run(script).profile, run(script).profile);
});

// --- Safety and summary ---

test("a sign of distress pauses the interview and leaves no trace", () => {
  for (const t of ["I want to die", "sometimes I cut myself", "my uncle touches me", "मैं मरना चाहता हूँ"]) assert.ok(needsSupport(t), t);
  for (const t of ["I am dying to play cricket", "I want to diet", "I cut paper"]) assert.ok(!needsSupport(t), t);
  const interview = createInterview();
  const before = JSON.stringify(interview.result());
  assert.equal(interview.answer(type("I want to die")).type, "support");
  assert.equal(interview.current().id, "Q01");
  assert.equal(JSON.stringify(interview.result()), before);
});

test("the summary shares what was said and makes no recommendation", () => {
  for (const { script } of Object.values(STUDENTS)) {
    const { summary } = run(script);
    assert.ok(summary.shared.length >= 5 && summary.unclear.length >= 1);
    assert.doesNotMatch(JSON.stringify(summary), /PCM|PCB|stream|recommend|should|suited|%|\bfit\b|undefined/i);
  }
});
