// Phase 5: ten realistic students, end to end (conversation, cards, decision, report).
// Each expectation follows from the documented rules in stream-decision.mjs and real eligibility,
// not from whatever the engine happens to output.
import test from "node:test";
import assert from "node:assert/strict";
import { createInterview } from "../../public/engine/interview.mjs";
import { decideStream } from "../../public/engine/stream-decision.mjs";
import { matchCareers } from "../../public/engine/career-match.mjs";
import { buildReport, reportText } from "../../public/engine/report.mjs";
import { createRanking } from "../../public/engine/ranking.mjs";
import { LIBRARY, eligibleStreams } from "../../public/engine/career-library.mjs";
const streamAccessAll = (id) => eligibleStreams(id).length === 4;
import { PROFILES } from "./scenario-profiles.mjs";

function run(name) {
  const { script, picks } = PROFILES[name];
  const interview = createInterview({ sessionId: name });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  const decision = decideStream(profile, { ruledOut, picks });
  const report = buildReport({ profile: { ...profile, aptitude: { status: "skipped", formVersion: null, domains: {} } }, ruledOut, picks });
  return { ids: interview.askedIds(), profile, ruledOut, decision, report, text: reportText(report).join("\n"), d: profile.discovery };
}
const cautions = (r) => r.decision.against.map((x) => x.text).join(" ");

test("every scenario: one stream, a stated confidence, no repeated question, and a report that says the same", () => {
  for (const name of Object.keys(PROFILES)) {
    const r = run(name);
    assert.equal(new Set(r.ids).size, r.ids.length, `${name}: repeated question`);
    assert.ok(r.ids.length <= 20, `${name}: ${r.ids.length} questions`);
    assert.ok(["PCM", "PCB", "COMMERCE", "ARTS"].includes(r.decision.primary));
    const verdict = r.report.pages[0].sections.find((s) => s.id === "verdict");
    assert.equal(verdict.stream, r.decision.primary, name);
    assert.match(verdict.badge, /CONFIDENCE/);
    // A goal is asked about at most twice: never role model, "what would you do" and "why" in a row.
    assert.ok(!(r.ids.includes("DS-GOAL") && r.ids.includes("FU-REASON") && r.d.goal.describesTasks && r.d.goal.clusterId === r.profile.statedAspirations.find((a) => a.source === "own_choice")?.clusterId), `${name}: goal asked about three times`);
  }
});

test("1. wants engineering but dislikes Maths: PCM, with the Maths problem stated plainly, never PCB", () => {
  const r = run("engineeringNoMaths");
  assert.equal(r.decision.primary, "PCM"); // engineering needs Physics and Maths; nothing they said points to Biology
  assert.match(cautions(r), /Mathematics is not for you/);
  assert.notEqual(r.decision.confidence, "high");
  assert.ok(!r.ids.includes("FU-REASON"), "engineering was already explained");
});

test("2. wants medicine but unsure about Biology: PCB, and doubt about Biology is never read as dislike", () => {
  const r = run("medicineUnsureBiology");
  assert.equal(r.decision.primary, "PCB");
  assert.ok(r.d.subjects.biology.views.includes("difficult") && !r.d.subjects.biology.views.includes("dislike"));
  assert.match(cautions(r), /confidence or exams, not a lack of interest/);
  assert.equal(r.ruledOut.science, false);
});

test("3. entrepreneurship and technology: confusion is recorded, the alternative stays visible", () => {
  const r = run("entrepreneurTech");
  assert.equal(r.d.stream.status, "confused");
  assert.ok(["COMMERCE", "PCM"].includes(r.decision.primary));
  assert.ok(r.decision.alternatives.some((a) => ["COMMERCE", "PCM"].includes(a.stream) && a.stream !== r.decision.primary));
});

test("4. parents want Science, student prefers Arts: the student's choice is used, the family's is not", () => {
  const r = run("parentsScienceLovesArts");
  assert.deepEqual(r.d.stream.want, ["ARTS"]);
  assert.ok(r.d.stream.family.includes("SCIENCE"));
  assert.equal(r.decision.primary, "ARTS");
  assert.ok(r.profile.aspirations.some((a) => a.careerId === "doctor" && a.influence === "family"));
  assert.doesNotMatch(r.text, /doctor/i); // the family's wish is never shown as the student's goal
});

test("5. likes Maths and Economics: Commerce, with Maths-based routes kept open", () => {
  const r = run("mathsEconomics");
  assert.equal(r.decision.primary, "COMMERCE");
  assert.ok(r.decision.subjects.optional.includes("Mathematics"));
  assert.ok(r.decision.alternatives.some((a) => a.stream === "PCM"));
});

test("6. wants design but unsure of the stream: Arts, and design is never claimed to need one stream", () => {
  const r = run("designUnsure");
  assert.equal(r.decision.primary, "ARTS");
  const designer = r.report.pages[1].sections.find((s) => s.id === "careers").cards.find((c) => c.id === "designer");
  assert.match(designer.fit, /Open with Arts \/ Humanities$/);
  assert.ok(streamAccessAll("designer"), "B.Des is open to every stream");
});

test("7. no goal: low confidence, every doubt named, no experiment or future follow-up forced on them", () => {
  const r = run("noGoal");
  assert.equal(r.d.goalStatus, "none");
  assert.equal(r.decision.confidence, "low");
  assert.ok(r.decision.limitations.length >= 2);
  assert.ok(!r.ids.includes("DS-EXPERIMENT") && !r.ids.includes("DS-FUTURE"));
  // The careers they picked do not decide anything: their answers do not support them.
  assert.notEqual(r.decision.decidedBy, "goals");
});

test("8. careers from all four shelves: the shelves are not votes", () => {
  const r = run("allShelves");
  const counts = decideStream(r.profile, { ruledOut: r.ruledOut, picks: PROFILES.allShelves.picks }).comparison;
  const without = decideStream(r.profile, { ruledOut: r.ruledOut, picks: [] }).comparison;
  assert.deepEqual(counts, without);
  assert.equal(r.d.stream.status, "leaning"); // "not sure, maybe PCM" is a lean, not a decision, and never an avoidance
  assert.deepEqual(r.d.stream.avoid, []);
  const chosen = r.report.pages[1].sections.find((s) => s.id === "careers").cards.map((c) => c.id);
  assert.deepEqual(chosen, PROFILES.allShelves.picks);
});

test("9. contradictory interests: the contradiction is asked about, and the result is not high confidence", () => {
  const r = run("contradictory");
  assert.ok(r.ids.includes("FU-CONTRA") || r.profile.contradictions.length > 0);
  assert.notEqual(r.decision.confidence, "high");
  assert.equal(r.d.stream.status, "confused");
});

test("10. changes stream preference: the latest choice counts, the old reasons go with the old choice", () => {
  const r = run("changesPreference");
  assert.deepEqual(r.d.stream.want, ["COMMERCE"]);
  assert.deepEqual(r.d.stream.history.map((h) => [h.from, h.to, h.reasons]), [["PCM", "COMMERCE", ["peers", "prestige"]]]);
  assert.deepEqual(r.d.stream.reasons, []);
  assert.equal(r.decision.primary, "COMMERCE");
  assert.match(r.text, /Stream in mind\nCommerce/); // the latest choice is the one shown
});

// --- Phase 6: choosing the top five ---

test("choosing five: all 20 can be chosen, none twice, choices can change, and across any shelves", () => {
  const ids = LIBRARY.map((c) => c.id);
  const ranking = createRanking(ids);
  for (const id of ids) assert.ok(["added", "full"].includes(ranking.toggle(id)));
  assert.deepEqual(ranking.ids(), ids.slice(0, 5));
  assert.equal(ranking.toggle(ids[10]), "full");
  assert.equal(ranking.toggle(ids[0]), "removed"); // the same card again takes it out, never twice
  assert.equal(ranking.toggle(ids[19]), "added");
  assert.deepEqual(ranking.ids(), [...ids.slice(1, 5), ids[19]]);
  assert.equal(new Set(ranking.ids()).size, 5);
  assert.ok(ranking.move(ids[19], -1));
  assert.equal(ranking.toggle("not_a_card"), "unknown");
  assert.ok(ranking.isComplete());
});

test("changing the five chosen careers changes neither the stream fits nor the engine's career matches", () => {
  const { profile, ruledOut } = run("mathsEconomics");
  const before = matchCareers(profile, { ruledOut });
  for (const picks of [["doctor", "nurse", "pharmacist", "physiotherapist", "biotechnologist"], ["lawyer", "journalist", "designer", "psychologist", "civil_servant"]]) {
    assert.deepEqual(decideStream(profile, { ruledOut, picks }).comparison, decideStream(profile, { ruledOut, picks: [] }).comparison);
    assert.deepEqual(matchCareers(profile, { ruledOut }), before);
  }
});
