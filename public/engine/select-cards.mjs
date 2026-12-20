// Chooses the five exploration cards (CAREER_ENGINE_SPEC.md section 5.5).
//
// Not enforced yet, because the seed catalogue does not hold the data:
// - at most 2 cards that depend on a national entrance exam
// - filtering careers by frequent travel or physical risk

import { CLUSTERS } from "./taxonomy.mjs";
import { CAREERS } from "./careers.mjs";
import { toEngineInput } from "./profile.mjs";
import { compareBySeed, scoreClusters } from "./score-clusters.mjs";

const CARD_COUNT = 5;
const MAX_SAME_STREAM = 3;
const PRACTICAL = "diploma_or_practical";
const ROUTE_PREFERENCE = [PRACTICAL, "self_directed", "degree"];

/**
 * options.ruledOut: { careerIds, clusterIds } the student has said no to.
 *
 * Returns:
 *   mode:     "personalised", or "starter" when there is too little evidence
 *   cards:    { careerId, clusterId, slot, confidence }
 *   complete: false if so much was ruled out that five varied cards are not possible
 *   alsoDiscuss: careers the student named that are not on a card
 */
export function selectCards(profile, { ruledOut = {} } = {}) {
  const input = toEngineInput(profile);
  const noCareers = new Set(ruledOut.careerIds ?? []);
  const noClusters = new Set(ruledOut.clusterIds ?? []);
  const allowed = CAREERS.filter((c) => !noCareers.has(c.id) && !noClusters.has(c.clusterId));
  const hasPractical = allowed.some((c) => c.routeType === PRACTICAL);
  const byCluster = new Map();
  for (const c of orderCareers(allowed, input)) {
    byCluster.set(c.clusterId, [...(byCluster.get(c.clusterId) ?? []), c]);
  }

  const ranked = scoreClusters(profile).filter((c) => byCluster.has(c.clusterId));
  const matched = ranked.filter((c) => c.confidence !== "none");
  const mode = matched.length ? "personalised" : "starter";
  const order = mode === "personalised"
    ? [...matched, ...ranked.filter((c) => c.confidence === "none")]
    : starterOrder(ranked, input.seed);

  const slots = mode === "personalised" ? personalisedSlots(order, byCluster) : starterSlots(order, byCluster);
  const { picks, found } = search(slots, hasPractical);
  const confidence = new Map(ranked.map((c) => [c.clusterId, c.confidence]));
  const cards = picks.map(({ career, slot }) => {
    const label = confidence.get(career.clusterId);
    return {
      careerId: career.id,
      clusterId: career.clusterId,
      slot: label === "none" ? "something_different" : slot, // never claim a match without evidence
      confidence: label,
    };
  });
  const shown = new Set(cards.map((c) => c.careerId));
  const alsoDiscuss = input.namedCareerIds.filter(
    (id) => !shown.has(id) && allowed.some((c) => c.id === id),
  );
  return { mode, cards, complete: found && hasPractical, alsoDiscuss };
}

// Best tag match first, then route preference if cost or earning soon matters, then seed.
function orderCareers(careers, { values, prefersShorterRoute, seed }) {
  const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  const match = (c) => mean(Object.entries(c.workStyleTags).map(([id, side]) => side * (values.style[id] ?? 0)))
    + mean(c.motivationTags.map((id) => values.motivation[id] ?? 0));
  const route = (c) => (prefersShorterRoute ? ROUTE_PREFERENCE.indexOf(c.routeType) : 0);
  return [...careers].sort((a, b) => match(b) - match(a) || route(a) - route(b) || compareBySeed(a.id, b.id, seed));
}

// Rotates between sessions. Fields the student pushed away (below 50) come last.
function starterOrder(ranked, seed) {
  return [...ranked].sort((a, b) => (a.fit < 50) - (b.fit < 50)
    || compareBySeed(`starter:${a.clusterId}`, `starter:${b.clusterId}`, seed));
}

// Each slot is a function that lists its options, best first, given the earlier picks.
function personalisedSlots(order, byCluster) {
  const [top, second] = order;
  const neighbours = CLUSTERS[top.clusterId].neighbours;
  const from = (clusters, slot) => clusters.flatMap(
    (c) => byCluster.get(c.clusterId).map((career) => ({ career, slot })),
  );
  const unused = (picks) => order.filter((c) => !picks.some((p) => p.career.clusterId === c.clusterId));
  const isNeighbour = (c) => neighbours.includes(c.clusterId);
  const others = (picks) => from(unused(picks), "something_different");

  return [
    () => from([top], "close_match"),
    () => (second ? from([second], "close_match") : []),
    (picks) => [
      ...from([top], "another_way_in").filter((o) => o.career.routeType !== picks[0].career.routeType),
      ...others(picks), // only reached if ruled-out careers leave no second route
    ],
    (picks) => [...from(unused(picks).filter(isNeighbour), "nearby"), ...others(picks)],
    (picks) => [
      ...from(unused(picks).filter((c) => !isNeighbour(c)), "something_different"),
      ...others(picks),
    ],
  ];
}

function starterSlots(order, byCluster) {
  return Array.from({ length: CARD_COUNT }, () => (picks) => order
    .filter((c) => !picks.some((p) => p.career.clusterId === c.clusterId))
    .flatMap((c) => byCluster.get(c.clusterId).map((career) => ({ career, slot: "something_different" }))));
}

// Tries options best first and backs up from the last card, so a broken rule changes
// the lowest-priority card that can fix it.
function search(slots, needsPractical) {
  let best = [];
  const step = (picks) => {
    if (picks.length === CARD_COUNT) {
      if (needsPractical && !picks.some((p) => p.career.routeType === PRACTICAL)) return false;
      best = picks;
      return true;
    }
    if (picks.length > best.length) best = picks;
    return slots[picks.length](picks).some((option) => {
      const next = [...picks, option];
      return withinStreamLimit(next) && step(next);
    });
  };
  const found = step([]);
  return { picks: best, found };
}

function withinStreamLimit(picks) {
  const counts = {};
  for (const { career } of picks) {
    for (const s of career.streamTags) counts[s] = (counts[s] ?? 0) + 1;
  }
  return Object.values(counts).every((n) => n <= MAX_SAME_STREAM);
}
