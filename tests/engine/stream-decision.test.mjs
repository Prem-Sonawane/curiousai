// The final stream decision: always exactly one of PCM, PCB, Commerce or Arts, from written rules.
import test from "node:test";
import assert from "node:assert/strict";
import { createInterview } from "../../public/engine/interview.mjs";
import { NEAR_POINTS, decideStream } from "../../public/engine/stream-decision.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { answerFingerprint } from "../../public/engine/profile.mjs";
import { STREAM_IDS } from "../../public/engine/pathways.mjs";
import { random } from "./fixtures.mjs";
import { STUDENTS } from "./students.mjs";

const type = (text) => ({ text });
const pick = (selected) => ({ selected });
function finished(script, sessionId = "s") {
  const interview = createInterview({ sessionId });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  return interview.result();
}
const decide = (script, picks = []) => { const r = finished(script); return { ...decideStream(r.profile, { ruledOut: r.ruledOut, picks }), result: r }; };

test("PCM, PCB, Commerce and Arts are each recommended for the student whose evidence supports them", () => {
  assert.equal(decide(STUDENTS.pcm.script).primary, "PCM");
  assert.equal(decide(STUDENTS.health.script).primary, "PCB");
  assert.equal(decide(STUDENTS.business.script).primary, "COMMERCE");
  assert.equal(decide(STUDENTS.design.script).primary, "ARTS");
});

test("a clear evidence leader is decided by the evidence, with every field filled", () => {
  const d = decide(STUDENTS.pcm.script);
  assert.equal(d.decidedBy, "evidence");
  assert.ok(["high", "medium"].includes(d.confidence));
  assert.ok(d.supporting.length > 0 && d.subjects.core.includes("Mathematics"));
  assert.equal(d.comparison.length, 4);
  assert.ok(d.alternatives.length >= 1 && d.alternatives.every((a) => a.stream !== "PCM" && a.text));
});

test("a goal and the evidence that disagree: the evidence decides, and the goal's needs are spelled out", () => {
  // Wants to be a doctor, but every answer points to computing and engineering.
  const d = decide({ ...STUDENTS.pcm.script, Q12: type("I want to become a doctor") }, ["doctor"]);
  assert.equal(d.primary, "PCM");
  assert.ok(d.against.some((x) => x.id === "closed:doctor" && /Biology/.test(x.text)));
  assert.equal(d.goals.find((g) => g.careerId === "doctor").status, "closed");
});

test("an aspiration alone never chooses the stream", () => {
  const quiet = decide({});
  const dreaming = decide({ Q12: type("I want to become a doctor") }, ["doctor", "nurse", "pharmacist", "physiotherapist", "biotechnologist"]);
  assert.deepEqual(dreaming.comparison, quiet.comparison); // fits are untouched
  assert.equal(dreaming.confidence, "low");
});

test("two close streams: the comparison questions decide, and the trade-off is explained", () => {
  const script = {
    Q01: type("puzzles and animals"), Q02: pick({ try: ["maths_puzzles", "living_world", "computing"] }),
    Q03: pick({ like: ["maths", "biology", "physical_science"] }), Q04: pick({ comfortable: ["maths", "biology", "physical_science"] }),
    Q05: pick({ pick: ["puzzle", "nature"] }), Q08: pick({ pick: ["understand", "help_others"] }),
  };
  const base = decide(script);
  const fits = Object.fromEntries(base.comparison.map((c) => [c.stream, c.fit]));
  assert.ok(Math.abs(fits.PCM - fits.PCB) <= NEAR_POINTS, JSON.stringify(fits));
  // Subjects the student would enjoy in Class 11 tip the balance either way.
  const toPcb = decide({ ...script, Q14: type("I love biology and biotechnology, chemistry is fine") });
  const toPcm = decide({ ...script, Q14: type("I love maths and computer science, biology is boring") });
  assert.equal(toPcb.primary, "PCB");
  assert.equal(toPcm.primary, "PCM");
  for (const d of [toPcb, toPcm]) {
    assert.ok(["subjects_avoided", "subjects_liked", "evidence"].includes(d.decidedBy), d.decidedBy);
    if (d.decidedBy !== "evidence") assert.match(d.tradeOff, /close/);
  }
  assert.match(toPcb.pcmbNote ?? "", /PCMB/);
});

test("a subject the student does not want counts against its stream; exam nerves do not", () => {
  const script = { ...STUDENTS.health.script };
  const dislike = decide({ ...script, Q14: type("I hate biology, it is not for me") });
  assert.ok(dislike.against.some((x) => x.id.startsWith("avoided:") && /Biology/.test(x.text)) || dislike.primary !== "PCB");
  const nerves = decide({ ...script, Q14: type("Biology is hard because of exams and marks") });
  assert.equal(nerves.primary, "PCB");
  assert.ok(nerves.against.some((x) => x.id.startsWith("difficult:") && /confidence or exams/.test(x.text)));
  assert.ok(!nerves.against.some((x) => x.id.startsWith("avoided:")));
});

test("a stream the student said they do not want is ruled out, and so is Science after a clear no", () => {
  const noCommerce = decide({ ...STUDENTS.business.script, Q13: type("Not commerce, I do not want commerce") });
  assert.notEqual(noCommerce.primary, "COMMERCE");
  assert.equal(noCommerce.excluded.COMMERCE, "stream_avoided");
  const noScience = decide({ ...STUDENTS.pcm.script, Q01: type("I love coding but I don't want science") });
  assert.ok(!["PCM", "PCB"].includes(noScience.primary));
  assert.equal(noScience.excluded.PCM, "science_rejected");
});

test("a preference based on other people's views is acknowledged but not counted as evidence", () => {
  const d = decide({ Q13: type("PCM because my friends are taking it and it has the best scope") });
  assert.ok(d.preference.reasons.includes("peers"));
  assert.match(d.preference.text, /other people's views/);
  assert.notEqual(d.decidedBy, "preference");
});

test("missing information gives a low-confidence decision with every limitation named", () => {
  const d = decide({});
  assert.ok(STREAM_IDS.includes(d.primary));
  assert.equal(d.confidence, "low");
  const text = d.limitations.join(" ");
  assert.match(text, /do not point strongly/);
  assert.match(text, /Class 11 and 12 subjects/);
  assert.match(text, /five favourite careers/);
  assert.match(d.preference.text, /had not decided on a stream yet/);
  // Never even asked about stream plans (an older record): that is named as missing too.
  const r = finished({});
  const older = { ...r.profile, discovery: { ...r.profile.discovery, stream: { status: "unknown", want: [], avoid: [], family: [], reasons: [] } } };
  assert.match(decideStream(older, { ruledOut: r.ruledOut }).limitations.join(" "), /which stream you were thinking about/);
});

test("close calls are settled by the answers, never by table order, so no stream is a default", () => {
  const next = random(17);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const interview = createInterview({ sessionId: `${i}` });
    while (interview.current()) {
      const q = interview.current();
      const selected = Object.fromEntries(q.parts.map((p) => [p.key, p.options.filter(() => next() < 0.2).map((o) => o.id)]));
      if (interview.answer({ selected }).type === "empty") interview.answer({ selected: { unsure: true } });
    }
    const { profile, ruledOut } = interview.result();
    const d = decideStream(profile, { ruledOut });
    if (d.confidence === "low") seen.add(d.primary);
    // The same answers in another session give the same decision.
    assert.equal(decideStream({ ...profile, sessionId: "other" }, { ruledOut }).primary, d.primary);
  }
  assert.ok(seen.size >= 3, `low-confidence decisions only ever chose ${[...seen]}`);
});

test("the decision is pure: same input, same output, and the stream fits come straight from score-streams", () => {
  const r = finished(STUDENTS.design.script);
  const a = decideStream(r.profile, { ruledOut: r.ruledOut, picks: ["designer"] });
  const b = decideStream(structuredClone(r.profile), { ruledOut: { ...r.ruledOut }, picks: ["designer"] });
  assert.deepEqual(a, b);
  const fits = scoreStreams({ ...r.profile, sessionId: answerFingerprint(r.profile) }).streamScores;
  for (const c of a.comparison) assert.equal(c.fit, fits.find((s) => s.streamId === c.stream).fit);
});
