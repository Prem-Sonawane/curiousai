import test from "node:test";
import assert from "node:assert/strict";
import { CAREERS, CAREER_BY_ID } from "../../public/engine/careers.mjs";
import { CLUSTERS, CLUSTER_IDS } from "../../public/engine/taxonomy.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { selectCards } from "../../public/engine/select-cards.mjs";
import { CONFIDENCE_LABELS, INTERESTS, STREAMS } from "../../public/engine/vocabulary.mjs";
import { PROFILES, build, profileOf, random } from "./fixtures.mjs";

const PRACTICAL = "diploma_or_practical";
const SLOTS = ["close_match", "another_way_in", "nearby", "something_different"];
const clustersOf = (cards) => new Set(cards.map((c) => c.clusterId));

function assertRules({ mode, cards, complete }, label) {
  assert.equal(complete, true, label);
  assert.equal(cards.length, 5, label);
  assert.equal(new Set(cards.map((c) => c.careerId)).size, 5, label);
  const careers = cards.map((c) => CAREER_BY_ID.get(c.careerId));
  cards.forEach((card, i) => {
    assert.equal(careers[i].clusterId, card.clusterId, label);
    assert.ok(CLUSTER_IDS.includes(card.clusterId) && SLOTS.includes(card.slot) && CONFIDENCE_LABELS.includes(card.confidence), label);
    if (card.confidence === "none") assert.equal(card.slot, "something_different", label);
  });
  assert.ok(careers.some((c) => c.routeType === PRACTICAL), label);
  for (const s of STREAMS) assert.ok(careers.filter((c) => c.streamTags.includes(s)).length <= 3, `${label} ${s}`);
  if (mode === "personalised") {
    assert.equal(clustersOf(cards).size, 4, label);
    assert.equal(cards[0].clusterId, cards[2].clusterId, label);
    assert.notEqual(careers[0].routeType, careers[2].routeType, label);
  } else {
    assert.equal(clustersOf(cards).size, 5, label);
  }
}

test("five cards obey every diversity rule for all profiles", () => {
  for (const name of Object.keys(PROFILES)) assertRules(selectCards(profileOf(name)), name);
});

test("rules also hold for many random profiles and sessions", () => {
  const next = random(7);
  for (let i = 0; i < 1500; i++) {
    const interests = {};
    for (const id of INTERESTS) if (next() < 0.3) interests[id] = next() < 0.8 ? { Q01: 0.5, Q02: 0.5 } : { Q02: -0.7 };
    assertRules(selectCards(build({ interests, styles: { hands_on: next() < 0.5 ? 1 : -1 }, sessionId: `s${i}` })), `random ${i}`);
  }
});

test("cards follow the slot order in section 5.5", () => {
  for (const name of ["design", "biology", "technology", "business", "debate"]) {
    const profile = profileOf(name);
    const [first, second] = scoreClusters(profile);
    const { cards } = selectCards(profile);
    const { neighbours } = CLUSTERS[first.clusterId];
    assert.equal(cards[0].clusterId, first.clusterId, name);
    assert.equal(cards[1].clusterId, second.clusterId, name);
    assert.deepEqual(cards.slice(0, 2).map((c) => c.slot), ["close_match", "close_match"], name);
    assert.ok(neighbours.includes(cards[3].clusterId), name);
    assert.ok(!neighbours.includes(cards[4].clusterId), name);
  }
});

test("different students get clearly different cards", () => {
  const names = ["design", "biology", "technology", "business", "debate"];
  const sets = names.map((n) => selectCards(profileOf(n)).cards.map((c) => c.careerId));
  assert.equal(new Set(names.map((n) => scoreClusters(profileOf(n))[0].clusterId)).size, 5);
  sets.forEach((a, i) => sets.slice(i + 1).forEach((b) => {
    assert.ok(a.filter((id) => b.includes(id)).length <= 2);
  }));
});

test("no evidence gives starter cards, never a match", () => {
  for (const profile of [{}, null, profileOf("empty"), profileOf("perfectAptitudeOnly")]) {
    const result = selectCards(profile);
    assert.equal(result.mode, "starter");
    for (const card of result.cards) {
      assert.equal(card.slot, "something_different");
      assert.equal(card.confidence, "none");
    }
    assertRules(result, "starter");
  }
});

test("starter cards rotate between sessions and reach every cluster", () => {
  const seen = {};
  for (let i = 0; i < 600; i++) {
    const { cards } = selectCards({ sessionId: `s${i}` });
    for (const c of cards) seen[c.clusterId] = (seen[c.clusterId] ?? 0) + 1;
  }
  for (const id of CLUSTER_IDS) assert.ok(seen[id] > 150 && seen[id] < 350, `${id} ${seen[id]}`); // about 250 each
});

test("ruled-out careers and clusters never appear", () => {
  for (const name of Object.keys(PROFILES)) {
    const profile = profileOf(name);
    const { cards } = selectCards(profile);
    const careerIds = cards.map((c) => c.careerId);
    const withoutCareers = selectCards(profile, { ruledOut: { careerIds } });
    assert.ok(withoutCareers.cards.every((c) => !careerIds.includes(c.careerId)), name);
    assert.equal(withoutCareers.cards.length, 5, name);

    const clusterIds = [cards[0].clusterId];
    const withoutCluster = selectCards(profile, { ruledOut: { clusterIds } });
    assert.ok(withoutCluster.cards.every((c) => !clusterIds.includes(c.clusterId)), name);
    assertRules(withoutCluster, name);
  }
});

test("if almost everything is ruled out, the result says it is incomplete", () => {
  const profile = profileOf("design");
  const onlyDesign = selectCards(profile, { ruledOut: { clusterIds: CLUSTER_IDS.filter((id) => id !== "design") } });
  assert.equal(onlyDesign.complete, false);
  assert.ok(onlyDesign.cards.every((c) => c.clusterId === "design"));

  const practical = CAREERS.filter((c) => c.routeType === PRACTICAL).map((c) => c.id);
  const noPractical = selectCards(profile, { ruledOut: { careerIds: practical } });
  assert.equal(noPractical.complete, false);
  assert.equal(noPractical.cards.length, 5);

  assert.deepEqual(selectCards(profile, { ruledOut: { clusterIds: CLUSTER_IDS } }).cards, []);
});

test("the practical-route rule replaces a card when the first choice has none", () => {
  // Leaves the top two design routes without a practical option.
  const result = selectCards(profileOf("design"), { ruledOut: { careerIds: ["interior_designer"] } });
  assertRules(result, "repair");
  assert.deepEqual(result.cards.slice(0, 3).map((c) => c.clusterId), ["design", "media", "design"]);
});

test("cost or earning soon changes the route order, not the clusters", () => {
  const answers = { interests: { living_world: { Q01: 0.5, Q02: 0.5 }, health_care: { Q01: 0.5, Q02: 0.5 } } };
  const plain = selectCards(build(answers));
  const soon = selectCards(build({ ...answers, constraints: { earnSoon: true } }));
  assert.equal(soon.cards[0].clusterId, plain.cards[0].clusterId);
  assert.equal(CAREER_BY_ID.get(soon.cards[0].careerId).routeType, PRACTICAL);
});

test("careers the student named are kept for discussion, but family expectations are not", () => {
  const aspiration = (careerId, source) => ({ careerId, label: "x", source, evidenceIds: [] });
  const profile = {
    ...profileOf("design"),
    statedAspirations: [aspiration("doctor", "own_choice"), aspiration("civil_engineer", "family_expectation"), aspiration("not_a_career", "own_choice")],
  };
  assert.deepEqual(selectCards(profile).alsoDiscuss, ["doctor"]);
  assert.deepEqual(selectCards(profile).cards, selectCards(profileOf("design")).cards);
});
