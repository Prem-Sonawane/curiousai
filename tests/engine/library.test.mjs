// The 20-card career library, its eligibility rules, the engine's own ranking, and the
// student's own top five.
import test from "node:test";
import assert from "node:assert/strict";
import { LIBRARY, LIBRARY_BY_ID, LIBRARY_FOR_CAREER, eligibleStreams, streamAccess, validateLibrary } from "../../public/engine/career-library.mjs";
import { DEGREES, STREAM_COMBINATIONS, degreeAccess, validatePathways } from "../../public/engine/pathways.mjs";
import { analysePicks, matchCareers } from "../../public/engine/career-match.mjs";
import { buildLibraryCards } from "../../public/engine/library-cards.mjs";
import { CAREER_BY_ID } from "../../public/engine/careers.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { STUDENTS } from "./students.mjs";
import { THIN } from "./scenario-profiles.mjs";

const type = (text) => ({ text });
function finished(script, sessionId = "s") {
  const interview = createInterview({ sessionId });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  return interview.result();
}

test("the library holds exactly 20 careers, five on each stream's shelf, with every field valid", () => {
  assert.deepEqual(validateLibrary(), []);
  assert.deepEqual(validatePathways(), []);
  assert.equal(LIBRARY.length, 20);
  for (const shelf of ["PCM", "PCB", "COMMERCE", "ARTS"]) assert.equal(LIBRARY.filter((c) => c.shelf === shelf).length, 5);
  for (const c of LIBRARY) {
    for (const field of ["id", "title", "description", "day", "tasks", "interests", "skills", "subjects", "degrees", "domains"]) assert.ok(c[field]?.length, `${c.id}.${field}`);
    // A shelf is never the only way in: the shelf's own stream always leads there.
    assert.ok(eligibleStreams(c.id).includes(c.shelf), c.id);
  }
  for (const [careerId, libraryId] of Object.entries(LIBRARY_FOR_CAREER)) assert.ok(CAREER_BY_ID.has(careerId) && LIBRARY_BY_ID.has(libraryId));
});

test("eligibility follows the degree rules, and is never assumed from the shelf", () => {
  const status = (id) => Object.fromEntries(Object.entries(streamAccess(id)).map(([s, r]) => [s, r.status]));
  assert.deepEqual(status("doctor"), { PCM: "closed", PCB: "open", COMMERCE: "closed", ARTS: "closed" });
  assert.deepEqual(status("mechanical_robotics_engineer"), { PCM: "open", PCB: "with_elective", COMMERCE: "closed", ARTS: "closed" });
  assert.deepEqual(streamAccess("mechanical_robotics_engineer").PCB.missing, ["maths"]);
  assert.deepEqual(status("pharmacist"), { PCM: "open", PCB: "open", COMMERCE: "closed", ARTS: "closed" });
  for (const id of ["chartered_accountant", "lawyer", "psychologist", "journalist", "designer", "civil_servant", "entrepreneur"]) {
    assert.deepEqual(eligibleStreams(id), ["PCM", "PCB", "COMMERCE", "ARTS"], id);
  }
  // Degrees that each university decides are never shown as simply open.
  assert.equal(degreeAccess("bsc_computing", "COMMERCE").status, "check");
  assert.equal(degreeAccess("ba_economics", "ARTS").status, "check");
  assert.equal(degreeAccess("mbbs", "COMMERCE").status, "closed");
  // Every rule names its entrance route and where it was checked.
  for (const d of Object.values(DEGREES)) assert.ok(d.exams.length && d.sources.length && d.basis, d.id);
  // Combinations are illustrative: Computer Science and IT appear only as optional.
  assert.ok(STREAM_COMBINATIONS.PCM.optional.includes("computer_science") && !STREAM_COMBINATIONS.PCM.core.includes("computer_science"));
});

test("the engine's top five come from the evidence, differ from each other, and respect exclusions", () => {
  for (const { script } of Object.values(STUDENTS)) {
    const r = finished(script);
    const { ranked, top } = matchCareers(r.profile, { ruledOut: r.ruledOut });
    assert.equal(ranked.length, 20);
    assert.equal(top.length, 5);
    const areas = top.map((id) => LIBRARY_BY_ID.get(id).clusterId);
    for (const a of new Set(areas)) assert.ok(areas.filter((x) => x === a).length <= 2, `${a} in ${top}`);
    // Aligned careers come first, and need the engine's own area support.
    const scores = new Map(scoreClusters({ ...r.profile, aptitude: undefined }).map((c) => [c.clusterId, c]));
    for (const e of ranked.filter((x) => x.status === "aligned")) assert.ok(["strong", "moderate"].includes(scores.get(e.areaId).confidence));
  }
  const avoided = finished({ ...STUDENTS.health.script, Q11: { selected: { area: ["health"] } } });
  const m = matchCareers(avoided.profile, { ruledOut: avoided.ruledOut });
  assert.ok(m.ranked.filter((x) => x.areaId === "health").every((x) => x.status === "set_aside"));
  assert.ok(!m.top.some((id) => LIBRARY_BY_ID.get(id).clusterId === "health"));
  const noScience = matchCareers(avoided.profile, { ruledOut: { ...avoided.ruledOut, science: true } });
  assert.equal(noScience.ranked.find((x) => x.careerId === "doctor").setAsideBecause, "area_avoided");
  assert.equal(noScience.ranked.find((x) => x.careerId === "civil_engineer").setAsideBecause, "science_rejected");
});

test("naming or choosing a career never raises it; skipping the aspiration question changes nothing", () => {
  const plain = finished(STUDENTS.design.script);
  const dreamer = finished({ ...STUDENTS.design.script, Q12: type("I want to become a doctor") });
  const order = (r) => matchCareers(r.profile, { ruledOut: r.ruledOut }).ranked.map((x) => [x.careerId, x.status, x.fit]);
  assert.deepEqual(order(dreamer), order(plain));
  assert.deepEqual(matchCareers(plain.profile, { ruledOut: plain.ruledOut }).top, matchCareers(plain.profile, { ruledOut: plain.ruledOut }).top);
  const skipped = finished({ ...STUDENTS.design.script, Q12: { selected: { unsure: true } } });
  assert.deepEqual(scoreClusters(skipped.profile), scoreClusters(plain.profile));
});

test("stated task preferences order careers within an area; a disliked task counts against", () => {
  const base = finished(STUDENTS.health.script);
  const caring = finished({ ...STUDENTS.health.script, "DS-FUTURE": type("I would spend the day helping patients and teaching them exercises") });
  const pos = (r, id) => matchCareers(r.profile, { ruledOut: r.ruledOut }).ranked.findIndex((x) => x.careerId === id);
  const entry = (r, id) => matchCareers(r.profile, { ruledOut: r.ruledOut }).ranked.find((x) => x.careerId === id);
  assert.ok(entry(caring, "physiotherapist").tasksLiked.includes("teaching"));
  assert.ok(pos(caring, "physiotherapist") <= pos(base, "physiotherapist"));
  const noHelping = finished({ ...STUDENTS.health.script, Q07: type("I do not want to help people all day, I would rather do experiments in a lab") });
  assert.ok(entry(noHelping, "nurse").tasksDisliked.includes("helping"));
});

test("an experiment the student enjoyed is recorded separately and only breaks ties", () => {
  const r = finished({ ...THIN, "DS-EXPERIMENT": type("I would make a cheap stationery kit and sell it on WhatsApp groups to students"), "DS-REFLECT": type("It was fun, I would do this again often") });
  const [e] = r.profile.discovery.experiments;
  assert.ok(e && ["supports", "unclear"].includes(e.signal), JSON.stringify(e));
  assert.ok(!r.profile.evidence.some((x) => x.questionId.startsWith("DS-")));
  const entry = matchCareers(r.profile, { ruledOut: r.ruledOut }).ranked.find((x) => LIBRARY_BY_ID.get(x.careerId).domains.includes(e.clusterId));
  if (e.signal === "supports") assert.equal(entry.experiment.signal, "supports");
});

test("the five chosen careers are analysed for patterns, and checked against the conversation", () => {
  const r = finished({ ...STUDENTS.pcm.script, "DS-FUTURE": type("I would be building robots and solving problems with code") });
  const picks = ["software_engineer", "mechanical_robotics_engineer", "data_scientist", "designer", "entrepreneur"];
  const a = analysePicks(r.profile, picks, { ruledOut: r.ruledOut });
  assert.deepEqual(a.picks.map((p) => p.careerId), picks);
  const task = (id) => a.patterns.find((p) => p.kind === "task" && p.id === id);
  assert.ok(task("problem_solving").count >= 3 && task("problem_solving").check === "confirmed", JSON.stringify(a.patterns));
  assert.ok(task("technology").count >= 2);
  assert.deepEqual(a.shelves, { PCM: 3, PCB: 0, COMMERCE: 1, ARTS: 1 });
  assert.equal(a.openFor.PCM, 5);
  assert.ok(a.openFor.COMMERCE < 5, "engineering is not open with Commerce");
});

test("the 20 cards are neutral, and the detailed view explains the connection and the degree routes", () => {
  const r = finished(STUDENTS.design.script);
  const lib = buildLibraryCards(r.profile, { ruledOut: r.ruledOut });
  assert.equal(lib.cards.length, 20);
  assert.deepEqual(lib.shelves.map((s) => s.cards.length), [5, 5, 5, 5]);
  const designer = lib.cards.find((c) => c.id === "designer");
  assert.equal(designer.match.status, "aligned");
  assert.ok(designer.match.reasons.length > 0 && designer.degrees.some((d) => d.name.startsWith("B.Des")));
  assert.ok(designer.streams.every((s) => s.status === "open"));
  const doctor = lib.cards.find((c) => c.id === "doctor");
  assert.deepEqual(doctor.streams.find((s) => s.stream === "ARTS").missing, ["Physics", "Chemistry", "Biology"]);
  // The short card shows nothing that ranks or labels it.
  for (const c of lib.cards) assert.ok(!/match|best|top/i.test(`${c.title} ${c.summary} ${c.day[0]}`), c.id);
});
