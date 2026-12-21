import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { CAREERS, CAREER_BY_ID } from "../../public/engine/careers.mjs";
import { CAREER_BRIEFS, CAREER_CONTENT, pathwayFor, validateContent } from "../../public/engine/career-content.mjs";
import { CLUSTER_IDS } from "../../public/engine/taxonomy.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { CARD_COUNT, MAX_PER_CLUSTER, MORE_COUNT, isScienceCareer, selectCards } from "../../public/engine/select-cards.mjs";
import { buildExploration } from "../../public/engine/exploration.mjs";
import { createRanking, createSaved } from "../../public/engine/ranking.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { answerFingerprint } from "../../public/engine/profile.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { AVOID_CONDITIONS, CONFIDENCE_LABELS, INTERESTS, STREAMS, SUBJECTS } from "../../public/engine/vocabulary.mjs";
import { PROFILES, build, profileOf, random } from "./fixtures.mjs";
import { STUDENTS } from "./students.mjs";

const SLOTS = ["close_match", "another_way_in", "nearby", "something_different"];
const clustersOf = (cards) => new Set(cards.map((c) => c.clusterId));
const idsOf = (cards) => cards.map((c) => c.careerId);
const overlap = (a, b) => a.filter((id) => b.includes(id)).length;

/** The real interview, start to finish. Anything not in the script is "Not sure yet". */
function interviewed(script = {}, sessionId = "cards") {
  const interview = createInterview({ sessionId });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  return interview.result();
}
const cardsFor = (script, sessionId) => {
  const { profile, ruledOut } = interviewed(script, sessionId);
  return { ...selectCards(profile, { ruledOut }), profile, ruledOut };
};
function withAptitude(profile, right) {
  const activity = createActivity();
  for (const item of ITEMS) {
    activity.choose(right(item) ? item.answer : item.options.find((o) => o.id !== item.answer).id);
    activity.next();
  }
  return addAptitude(profile, activity.results());
}

function assertRules({ mode, cards, complete, more }, label) {
  assert.equal(complete, true, label);
  assert.equal(cards.length, 6, label);
  assert.ok(more.length <= MORE_COUNT, label);
  assert.equal(new Set(idsOf([...cards, ...more])).size, 6 + more.length, label);
  assert.ok(["personalised", "exploring"].includes(mode), label);
  const careers = cards.map((c) => CAREER_BY_ID.get(c.careerId));
  cards.forEach((card, i) => {
    assert.equal(careers[i].clusterId, card.clusterId, label);
    assert.ok(SLOTS.includes(card.slot) && CONFIDENCE_LABELS.includes(card.confidence), label);
    if (card.confidence === "none") assert.equal(card.slot, "something_different", label);
  });
  for (const id of CLUSTER_IDS) assert.ok([...cards, ...more].filter((c) => c.clusterId === id).length <= MAX_PER_CLUSTER, `${label} ${id}`);
  assert.ok(clustersOf(cards).size >= 4, label);
  assert.ok(careers.some((c) => c.routeType === "diploma_or_practical"), label);
  for (const s of STREAMS) assert.ok(careers.filter((c) => c.streamTags.includes(s)).length <= 3, `${label} ${s}`);
}

// --- Selection rules ---

test("six cards, at most 2 per area and at least 4 areas, for every profile", () => {
  assert.equal(CARD_COUNT, 6);
  for (const name of Object.keys(PROFILES)) assertRules(selectCards(profileOf(name)), name);
  for (const [name, { script }] of Object.entries(STUDENTS)) assertRules(cardsFor(script), name);
});

test("rules hold for many random profiles, with areas and conditions to avoid", () => {
  const next = random(7);
  const some = (list, p) => list.filter(() => next() < p);
  for (let i = 0; i < 2500; i++) {
    const interests = Object.fromEntries(some(INTERESTS, 0.3).map((id) => [id, next() < 0.8 ? { Q01: 0.5, Q02: 0.5 } : { Q02: -0.7 }]));
    const profile = build({
      interests, sessionId: `s${i}`,
      subjects: Object.fromEntries(some(SUBJECTS, 0.5).map((id) => [id, [next() < 0.6 ? 1 : -1, 0]])),
      styles: { hands_on: next() < 0.5 ? 1 : -1 },
      constraints: { avoidConditions: some(AVOID_CONDITIONS, 0.3) },
    });
    const clusterIds = some(CLUSTER_IDS, 0.3).slice(0, 3); // the most a student can tap
    const result = selectCards(profile, { ruledOut: { clusterIds, science: next() < 0.2 } });
    assertRules(result, `random ${i}`);
    assert.ok(result.cards.every((c) => !clusterIds.includes(c.clusterId)), `random ${i} shows a ruled-out area`);
  }
});

// --- Students ---

const EXPECTED = { design: ["design", "media"], pcm: ["tech_data", "engineering"], health: ["health", "natural_sci"], business: ["business", "finance"], sport: ["sport", "health"] };

for (const [name, areas] of Object.entries(EXPECTED)) {
  test(`${name} student: both main areas are shown, the first one twice, plus something different`, () => {
    const { mode, cards } = cardsFor(STUDENTS[name].script);
    assert.equal(mode, "personalised");
    for (const area of areas) assert.ok(cards.some((c) => c.clusterId === area), area);
    assert.equal(cards.filter((c) => c.clusterId === areas[0]).length, 2);
    assert.ok(cards.some((c) => c.slot === "something_different"));
    const top = cards.filter((c) => c.clusterId === areas[0]).map((c) => CAREER_BY_ID.get(c.careerId).routeType);
    assert.notEqual(top[0], top[1], "the two cards should show different routes");
  });
}

test("different students get clearly different cards", () => {
  const sets = Object.values(STUDENTS).map(({ script }) => idsOf(cardsFor(script).cards));
  sets.forEach((a, i) => sets.slice(i + 1).forEach((b) => assert.ok(overlap(a, b) <= 2, `${overlap(a, b)} shared`)));
  assert.ok(new Set(sets.flat()).size >= 20);
});

test("unsure student: a wide mix, one card from each of six areas, and no claims", () => {
  const { mode, cards } = cardsFor({});
  assert.equal(mode, "exploring");
  assert.equal(clustersOf(cards).size, 6);
  for (const c of cards) assert.deepEqual([c.slot, c.confidence], ["something_different", "none"]);
});

test("weak hints still count as exploring", () => {
  const { mode, cards } = cardsFor({ Q02: { selected: { try: ["sport_movement", "stories_media"] } } });
  assert.equal(mode, "exploring");
  assert.equal(clustersOf(cards).size, 6);
});

// --- The same answers always give the same cards ---

// Students who are mostly unsure, but each in their own way.
const UNSURE = [{}];
for (const value of ["help_others", "create", "understand", "make_things_work", "independence", "society", "challenge", "income"]) {
  for (const [side, place] of [["a", "a"], ["a", "b"], ["b", "a"], ["b", "b"], ["depends", "depends"]]) {
    UNSURE.push({ Q07: { selected: { people: [side], location: [place] } }, Q08: { selected: { pick: [value] } } });
  }
}
const everyStudent = () => [...Object.values(STUDENTS).map((s) => s.script), ...UNSURE];
const view = (script, sessionId) => {
  const { profile, ruledOut } = interviewed(script, sessionId);
  return buildExploration(profile, { ruledOut });
};

test("same answers give identical cards, text and order in every session", () => {
  for (const script of everyStudent()) {
    const expected = view(script, "first");
    for (const sessionId of ["", "second", "a1b2c3d4", "zzz"]) assert.deepEqual(view(script, sessionId), expected);
  }
});

test("same answers lead to the same questions in every session, even when directions tie", () => {
  // Design and business are equally strong here, so the conditional question is a tie.
  const tied = { Q02: { selected: { try: ["visual_design", "money_trade"] } }, Q05: { selected: { pick: ["drew", "sold"] } } };
  const asked = (sessionId) => {
    const interview = createInterview({ sessionId });
    while (interview.current()) interview.answer(tied[interview.current().id] ?? { selected: { unsure: true } });
    return interview.askedIds();
  };
  const expected = asked("0");
  assert.ok(["Q10-CRE", "Q10-COM"].some((id) => expected.includes(id)), `${expected}`);
  for (let i = 1; i < 60; i++) assert.deepEqual(asked(`${i}`), expected);
});

test("personal details, dates and record order do not change the cards", () => {
  const { profile, ruledOut } = interviewed(STUDENTS.design.script);
  const expected = buildExploration(profile, { ruledOut });
  const shuffled = {
    ...profile, name: "Someone", phone: "9999999999", city: "Somewhere", createdAt: 123, sessionId: "other", language: "hi",
    evidence: [...profile.evidence].reverse(), answerIds: [...profile.answerIds].reverse(),
  };
  assert.deepEqual(buildExploration(shuffled, { ruledOut }), expected);
});

test("the fingerprint holds sorted engine IDs only, never typed words or personal data", () => {
  const { profile } = interviewed({ Q01: { text: "I am Zubin Qureshi, 9876543210, and I love coding" }, Q09: { text: "my father wants law" } }, "SESSION");
  const print = answerFingerprint({ ...profile, name: "Zubin" });
  assert.match(print, /Q01:computing:0\.5/);
  assert.doesNotMatch(print, /Zubin|Qureshi|9876|coding|father|SESSION/i);
  assert.deepEqual(print.split("|"), print.split("|").sort());
  // Anything that is not an ID is dropped.
  assert.equal(answerFingerprint({ ...profile, answerIds: [...profile.answerIds, "Zubin Qureshi", "a@b.in", 5] }), print);
  for (const empty of [undefined, null, {}, "text"]) assert.equal(answerFingerprint(empty), "");
});

test("no engine module uses chance or the clock", () => {
  const dir = new URL("../../public/engine/", import.meta.url);
  for (const file of readdirSync(dir)) {
    assert.doesNotMatch(readFileSync(new URL(file, dir), "utf8"), /Math\.random|getRandomValues|randomUUID|Date\.now|new Date|performance\.now/, file);
  }
});

test("changing relevant evidence changes the cards", () => {
  const base = STUDENTS.design.script;
  const before = idsOf(cardsFor(base).cards);
  const changes = {
    "new interest": { ...base, Q02: { selected: { try: ["sport_movement", "health_care", "living_world"] } }, Q01: { text: "cricket" } },
    "area to avoid": { ...base, Q11: { selected: { area: ["media"] } } },
    "curiosity": { ...base, Q09: { selected: { area: ["law_policy"] } } },
    "work style": { ...base, Q07: { selected: { hands_on: ["b"], people: ["b"], open_ended: ["b"] } } },
  };
  for (const [why, script] of Object.entries(changes)) assert.notDeepEqual(idsOf(cardsFor(script).cards), before, why);
});

test("unsure students who answered differently get varied cards, with no fixed default list", () => {
  const sets = UNSURE.map((script) => {
    const { mode, cards, more } = cardsFor(script);
    assert.equal(mode, "exploring");
    assertRules({ mode, cards, more, complete: true }, JSON.stringify(script));
    return idsOf(cards).sort().join();
  });
  assert.ok(new Set(sets).size >= UNSURE.length * 0.8, `${new Set(sets).size} of ${UNSURE.length} sets differ`);
  const shown = {};
  for (const id of sets.join().split(",")) shown[id] = (shown[id] ?? 0) + 1;
  for (const [id, n] of Object.entries(shown)) assert.ok(n < UNSURE.length * 0.75, `${id} shown to ${n} of ${UNSURE.length}`);
  const areas = new Set(Object.keys(shown).map((id) => CAREER_BY_ID.get(id).clusterId));
  assert.equal(areas.size, 9, "every area that needs no Science evidence should appear for someone");
});

// --- Dislikes ---

test("areas the student wants to avoid never appear", () => {
  for (const { script } of Object.values(STUDENTS)) {
    const avoid = [...clustersOf(cardsFor(script).cards)].slice(0, 3);
    const { profile } = interviewed(script);
    const result = selectCards(profile, { ruledOut: { clusterIds: avoid } });
    assertRules(result, `${avoid}`);
    assert.ok(result.cards.every((c) => !avoid.includes(c.clusterId)));
    const careerIds = idsOf(result.cards);
    assert.equal(overlap(idsOf(selectCards(profile, { ruledOut: { careerIds } }).cards), careerIds), 0);
  }
  const typed = cardsFor({ ...STUDENTS.design.script, Q11: { text: "I never want to be a doctor or work in a bank" } });
  assert.deepEqual([...typed.ruledOut.clusterIds].sort(), ["finance", "health"]);
  assert.ok(typed.cards.every((c) => !["finance", "health"].includes(c.clusterId)));
});

test("conditions to avoid are respected, or openly mentioned in a strong area", () => {
  const { profile, ruledOut } = interviewed({ ...STUDENTS.health.script, Q11: { selected: { condition: ["medical_settings"] } } });
  const { cards } = selectCards(profile, { ruledOut });
  const medical = cards.filter((c) => c.conflicts.length);
  assert.ok(medical.length <= 1, `${idsOf(medical)}`);
  for (const c of buildExploration(profile, { ruledOut }).cards.filter((x) => x.area === "Healthcare")) {
    assert.match(c.note, /wanted to avoid \(hospitals or blood\)/);
  }
});

test("too many rule-outs is reported, never quietly overridden", () => {
  const ruledOut = { clusterIds: CLUSTER_IDS.filter((id) => !["design", "media"].includes(id)) };
  const result = selectCards(profileOf("design"), { ruledOut });
  assert.equal(result.complete, false);
  assert.ok(result.cards.every((c) => ["design", "media"].includes(c.clusterId)));
  assert.throws(() => buildExploration(profileOf("design"), { ruledOut }), { code: "TOO_FEW" });
});

// --- Science is never pushed ---

const scienceIn = (cards) => cards.map((c) => CAREER_BY_ID.get(c.careerId)).filter(isScienceCareer).map((c) => c.id);

test("no Science career without evidence for it", () => {
  for (const script of UNSURE) assert.deepEqual(scienceIn(cardsFor(script).cards), []);
  for (const name of ["design", "business"]) assert.deepEqual(scienceIn(cardsFor(STUDENTS[name].script).cards), [], name);
  assert.deepEqual(scienceIn(selectCards(profileOf("debate")).cards), []);
  // Caring about people is not evidence of interest in medicine.
  const caring = cardsFor({ Q02: { selected: { try: ["people_society"] } }, Q07: { selected: { people: ["a"], hands_on: ["a"] } }, Q08: { selected: { pick: ["help_others", "understand"] } } });
  assert.deepEqual(scienceIn(caring.cards), []);
});

test("perfect aptitude never brings in Science careers", () => {
  for (const script of [{}, STUDENTS.design.script, STUDENTS.business.script]) {
    const { profile, ruledOut } = interviewed(script);
    assert.deepEqual(scienceIn(selectCards(withAptitude(profile, () => true), { ruledOut }).cards), []);
  }
});

test("a student who rejects Science gets none, even with strong computing interests", () => {
  const base = STUDENTS.pcm.script;
  for (const script of [
    { ...base, Q01: { text: "I love coding but I don't want science" } },
    { ...base, Q03: { selected: { like: ["maths", "computers"], dislike: ["physical_science", "biology"] } } },
  ]) {
    const { cards, ruledOut } = cardsFor(script);
    assert.equal(ruledOut.science, true);
    assert.deepEqual(scienceIn(cards), []);
    assert.ok(cards.some((c) => c.clusterId === "tech_data"), "computing itself should remain");
  }
});

test("evidence does bring Science in, for both directions when both are supported", () => {
  assert.ok(scienceIn(cardsFor(STUDENTS.pcm.script).cards).length >= 2);
  assert.ok(scienceIn(cardsFor(STUDENTS.health.script).cards).length >= 2);
  const tags = selectCards(profileOf("mathsAndBiology")).cards.flatMap((c) => CAREER_BY_ID.get(c.careerId).streamTags);
  assert.ok(tags.includes("PCM") && tags.includes("PCB"), "two plausible directions must both be visible");
});

test("a student's own curiosity is included; a family expectation is not", () => {
  const curious = cardsFor({ ...STUDENTS.design.script, Q09: { selected: { area: ["health"] } } });
  assert.ok(curious.cards.some((c) => c.clusterId === "health"));
  const family = cardsFor({ ...STUDENTS.design.script, Q09: { text: "my parents want me to be a doctor" } });
  assert.ok(family.cards.every((c) => c.clusterId !== "health"));
});

// --- Aptitude ---

test("aptitude supports the cards but does not choose them", () => {
  for (const [name, { script, top }] of Object.entries(STUDENTS)) {
    const { profile, ruledOut } = interviewed(script);
    const base = selectCards(profile, { ruledOut }).cards;
    for (const right of [() => true, () => false, (i) => i.domain === "quantitative", (i) => i.domain === "verbal"]) {
      const scored = withAptitude(profile, right);
      const { cards } = selectCards(scored, { ruledOut });
      assert.equal(scoreClusters(scored)[0].clusterId, top, name);
      assert.equal(cards[0].careerId, base[0].careerId, name);
      assert.ok(overlap(idsOf(base), idsOf(cards)) >= 5, `${name}: ${overlap(idsOf(base), idsOf(cards))}`);
      // It may reorder the areas the interview supports, but never add or remove one.
      const supported = (list) => Object.fromEntries(list.map((c) => [c.clusterId, c.confidence]));
      for (const [area, level] of Object.entries(supported(cards))) if (area in supported(base)) assert.equal(level, supported(base)[area]);
      assert.deepEqual(scienceIn(cards).length > 0, scienceIn(base).length > 0, name);
    }
  }
});

// --- What the student reads ---

test("every card description is 12 to 18 words", () => {
  for (const { id } of CAREERS) {
    const words = CAREER_BRIEFS[id].summary.split(/\s+/).length;
    assert.ok(words >= 12 && words <= 18, `${id}: ${words}`);
  }
});

test("saving is separate from the ranking and never reaches the engine", () => {
  const saved = createSaved(["a", "b"], ["b", "gone"]);
  assert.deepEqual(saved.ids(), ["b"]);
  assert.deepEqual([saved.toggle("a"), saved.toggle("b"), saved.toggle("x")], ["saved", "removed", "unknown"]);
  assert.deepEqual([saved.ids(), saved.has("a"), saved.has("b")], [["a"], true, false]);
  const { profile, ruledOut } = interviewed(STUDENTS.design.script);
  const expected = buildExploration(profile, { ruledOut });
  assert.deepEqual(buildExploration({ ...profile, savedCareerIds: ["doctor"] }, { ruledOut, savedCareerIds: ["doctor"] }), expected);
});

test("every career has complete content, marked as awaiting review", () => {
  assert.deepEqual(validateContent(), []);
  assert.equal(Object.keys(CAREER_CONTENT).length, 48);
  const broken = { ...CAREER_CONTENT, doctor: { ...CAREER_CONTENT.doctor, skills: ["One"], review: { status: "approved", reviewer: null } } };
  assert.match(validateContent(broken).join(), /doctor: needs 3 skills.*doctor: invalid review/);
});

test("content makes no claim about eligibility, exams, pay, colleges or demand", () => {
  const text = JSON.stringify([Object.values(CAREER_CONTENT).map(({ review, conditions, ...c }) => c), CAREER_BRIEFS, CAREERS.map(pathwayFor)]);
  assert.doesNotMatch(text, /\b(NEET|JEE|CLAT|UPSC|PCM|PCB|eligib\w*|entrance|salary|salaries|lakh|IIT|AIIMS|fees?|guarantee\w*|in demand|high.paying|best|perfect|boys|girls)\b|₹|\d+ ?%/i);
});

test("each card has 2 or 3 reasons, local content and a careful label", () => {
  for (const [name, { script }] of [...Object.entries(STUDENTS), ["unsure", { script: {} }]]) {
    const { profile, ruledOut } = interviewed(script);
    const { cards, intro } = buildExploration(withAptitude(profile, () => true), { ruledOut });
    assert.equal(cards.length, 6);
    assert.equal(intro.length, 2);
    for (const c of cards) {
      assert.ok(c.reasons.length >= 2 && c.reasons.length <= 3, `${name} ${c.id}`);
      assert.equal(new Set(c.reasons).size, c.reasons.length);
      assert.equal(c.description, CAREER_CONTENT[c.id].description);
      assert.equal(c.summary, CAREER_BRIEFS[c.id].summary);
      assert.ok(c.reasons.includes(c.reason) && c.subjects.length && c.pathway.length === 3 && c.workplaces.length === 3);
      assert.equal(c.skills.length, 3);
      assert.equal(c.next.length, 2);
      assert.ok(["A career to explore", "Something different to explore"].includes(c.label));
      if (c.label !== "A career to explore") assert.equal(c.reasonsTitle, "Why we included this");
    }
    assert.doesNotMatch(JSON.stringify({ cards, intro }), /\b(PCM|PCB|stream|perfect|ideal|best|should|score|recommend\w*|undefined|null|NaN)\b|\d+ ?%/i, name);
  }
});

test("reasons come from this student's evidence", () => {
  const { profile, ruledOut } = interviewed(STUDENTS.design.script);
  const { cards } = buildExploration(profile, { ruledOut });
  const design = cards.filter((c) => c.area === "Design");
  for (const c of design) assert.ok(c.reasons.includes("Designing came up more than once in your answers."), c.id);
  assert.notDeepEqual(design[0].reasons, design[1].reasons); // not copied from card to card
  assert.doesNotMatch(JSON.stringify(cards), /redraw|for my friends/i); // typed words are never repeated
  // Nothing the student disliked is used as a reason.
  assert.doesNotMatch(JSON.stringify(cards.map((c) => c.reasons)), /Maths|puzzles/);
});

test("with no evidence, cards do not claim to suit the student", () => {
  const { mode, intro, cards } = buildExploration(interviewed().profile);
  assert.equal(mode, "exploring");
  assert.match(intro.join(" "), /still exploring/);
  for (const c of cards) assert.equal(c.reasonsTitle, "Why we included this");
  assert.ok(new Set(cards.map((c) => c.reasons.join())).size >= 5, "reasons should differ between cards");
  assert.equal(new Set(cards.map((c) => c.reason)).size, 6);
});

test("aptitude is never the only reason given", () => {
  const { cards } = buildExploration(withAptitude(interviewed().profile, () => true));
  assert.doesNotMatch(JSON.stringify(cards), /kind of thinking/);
});

test("cards are shown in a mixed order, so the first does not look like the best", () => {
  const scripts = everyStudent();
  const topFirst = scripts.filter((script) => {
    const { profile, ruledOut } = interviewed(script);
    return buildExploration(profile, { ruledOut }).cards[0].id === selectCards(profile, { ruledOut }).cards[0].careerId;
  }).length;
  assert.ok(topFirst < scripts.length / 2, `${topFirst} of ${scripts.length}`); // about 1 in 6 expected
});

// --- Ranking ---

test("ranking: add, remove, reorder, limit and reset", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const r = createRanking(ids);
  assert.equal(r.isComplete(), false);
  assert.deepEqual(["a", "b", "c", "d"].map((id) => r.toggle(id)), Array(4).fill("added"));
  assert.equal(r.isComplete(), false);
  r.toggle("e");
  assert.equal(r.isComplete(), true); // exactly five
  assert.equal(r.toggle("f"), "full");
  assert.equal(r.toggle("zzz"), "unknown");
  assert.deepEqual(r.ids(), ["a", "b", "c", "d", "e"]);
  assert.equal(r.move("e", -1), true);
  assert.equal(r.move("a", 1), true);
  assert.deepEqual(r.ids(), ["b", "a", "c", "e", "d"]);
  assert.equal(r.move("b", -1), false);
  assert.equal(r.move("d", 1), false);
  assert.equal(r.move("h", 1), false);
  assert.equal(r.toggle("a"), "removed");
  assert.deepEqual(r.ids(), ["b", "c", "e", "d"]); // the rest close up
  assert.equal(r.isComplete(), false);
  r.ids().push("x"); // outside changes do not leak in
  assert.equal(r.ids().length, 4);
  r.reset();
  assert.deepEqual(r.ids(), []);
});
