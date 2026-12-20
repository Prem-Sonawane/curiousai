// Chooses the eight exploration cards (CAREER_ENGINE_SPEC.md section 5.5).
// The same answers always give the same cards. Anything the evidence does not decide is
// settled by a fingerprint of the answers, never by chance, time or session.

import { CLUSTERS } from "./taxonomy.mjs";
import { CAREERS } from "./careers.mjs";
import { CAREER_CONTENT } from "./career-content.mjs";
import { answerFingerprint, toEngineInput } from "./profile.mjs";
import { compareBySeed, scoreClusters } from "./score-clusters.mjs";

export const CARD_COUNT = 8;
export const MAX_PER_CLUSTER = 2;
const MAX_SAME_STREAM = 4;
const PRACTICAL = "diploma_or_practical";
const ROUTE_PREFERENCE = [PRACTICAL, "self_directed", "degree"];

const LIFE_CLUSTERS = ["health", "natural_sci"];
const SCIENCE_STREAMS = ["PCM", "PCB"];

/** True for careers that belong to Science: a science cluster, or linked only to PCM or PCB. */
export function isScienceCareer(career) {
  return career.clusterId === "engineering" || LIFE_CLUSTERS.includes(career.clusterId)
    || (career.streamTags.length > 0 && career.streamTags.every((s) => SCIENCE_STREAMS.includes(s)));
}

/**
 * options.ruledOut: { careerIds, clusterIds, science } the student has said no to.
 *
 * Returns:
 *   mode:     "personalised", or "exploring" when no area has solid evidence yet
 *   cards:    { careerId, clusterId, slot, confidence, conflicts }, most relevant first.
 *             `conflicts` lists working conditions the student wanted to avoid
 *   complete: false if too much was ruled out to show eight cards
 *   alsoDiscuss: careers the student named that are not on a card
 */
export function selectCards(profile, { ruledOut = {} } = {}) {
  const seed = answerFingerprint(profile);
  const input = { ...toEngineInput(profile), seed };
  // The interview alone decides which areas count. The reasoning activity can only change
  // the order of those areas, so it never adds or removes one.
  // Tied areas are ordered by the fingerprint instead of the session ID.
  const clusters = scoreClusters({ ...profile, sessionId: seed });
  const scoreOf = new Map(scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).map((c) => [c.clusterId, c]));
  const curious = new Set(input.curiousClusterIds);
  const noCareers = new Set(ruledOut.careerIds ?? []);
  const noClusters = new Set(ruledOut.clusterIds ?? []);

  const allowed = orderCareers(CAREERS.filter((c) => !noCareers.has(c.id) && !noClusters.has(c.clusterId)
    && (!isScienceCareer(c) || (!ruledOut.science
      && (curious.has(c.clusterId) || hasScienceEvidence(c, scoreOf.get(c.clusterId), input.values))))), input);
  const conflictsOf = (c) => CAREER_CONTENT[c.id].conditions.filter((x) => input.avoidConditions.includes(x));
  const careersIn = (id) => allowed.filter((c) => c.clusterId === id);
  const inOrder = (ids) => ids.flatMap(careersIn);

  // ---- Clusters in the order they should be considered ----
  const available = clusters.filter((c) => careersIn(c.clusterId).length).map((c) => c.clusterId);
  const label = (id) => scoreOf.get(id).confidence;
  const matched = available.filter((id) => label(id) !== "none");
  const solid = matched.filter((id) => label(id) !== "early");
  const unmatched = available.filter((id) => label(id) === "none").sort((a, b) =>
    curious.has(b) - curious.has(a)
    || (scoreOf.get(a).fit < 50) - (scoreOf.get(b).fit < 50) // areas the student pushed away come last
    || compareBySeed(`mix:${a}`, `mix:${b}`, input.seed));

  // ---- Picking, with the limits applied to every card ----
  const picks = [];
  const count = (test) => picks.filter((p) => test(p.career)).length;
  const fits = (c, streamLimit = MAX_SAME_STREAM) => !picks.some((p) => p.career.id === c.id)
    && count((p) => p.clusterId === c.clusterId) < MAX_PER_CLUSTER
    && c.streamTags.every((s) => count((p) => p.streamTags.includes(s)) < streamLimit);
  const take = (careers, slot, { allowConflict = false } = {}) => {
    if (picks.length >= CARD_COUNT) return;
    const free = careers.filter((c) => fits(c));
    const choice = free.find((c) => !conflictsOf(c).length) ?? (allowConflict ? free[0] : undefined);
    if (choice) picks.push({ career: choice, slot });
  };
  const unused = (ids) => ids.filter((id) => !picks.some((p) => p.career.clusterId === id));
  const first = (id) => id && take(careersIn(id), "close_match", { allowConflict: true });
  const second = (id) => {
    if (!solid.includes(id)) return;
    const routes = picks.filter((p) => p.career.clusterId === id).map((p) => p.career.routeType);
    const others = careersIn(id);
    take([...others.filter((c) => !routes.includes(c.routeType)), ...others], "another_way_in");
  };

  const mode = solid.length ? "personalised" : "exploring";
  if (mode === "personalised") {
    const [a, b, c, d] = matched;
    const neighbours = CLUSTERS[a].neighbours;
    first(a); first(b); second(a); first(c); second(b);
    take(inOrder(unused([...curious, ...neighbours].filter((id) => available.includes(id)))), "nearby");
    if (solid.includes(c)) second(c); else first(d);
    take(inOrder(unused(unmatched).sort((x, y) => curious.has(y) - curious.has(x) || neighbours.includes(x) - neighbours.includes(y))), "something_different");
  }
  // Breadth first: one card from each area not used yet, then second cards.
  for (const id of unused([...matched, ...unmatched])) take(careersIn(id), matched.includes(id) ? "close_match" : "something_different");
  for (let round = 0; round < MAX_PER_CLUSTER; round++) {
    for (const id of [...matched, ...unmatched]) take(careersIn(id), "something_different", { allowConflict: true });
  }
  // Only if rule-outs leave too little: allow more from one stream, never a ruled-out area.
  for (const c of allowed) if (picks.length < CARD_COUNT && fits(c, CARD_COUNT)) picks.push({ career: c, slot: "something_different" });

  includePractical(picks, allowed, fits, conflictsOf);

  const cards = picks.map(({ career, slot }) => ({
    careerId: career.id,
    clusterId: career.clusterId,
    slot: label(career.clusterId) === "none" ? "something_different" : slot, // never claim a match without evidence
    confidence: label(career.clusterId),
    conflicts: conflictsOf(career),
  }));
  const shown = new Set(cards.map((c) => c.careerId));
  return {
    mode, cards, complete: cards.length === CARD_COUNT,
    alsoDiscuss: input.namedCareerIds.filter((id) => !shown.has(id) && allowed.some((c) => c.id === id)),
  };
}

// A Science career needs a positive sign of interest or a liked subject in its own area,
// and no dislike of the school subject it rests on.
function hasScienceEvidence(career, score, { interest, subject }) {
  if (score.confidence === "none" || score.parts.interest < 0 || score.parts.subject < 0) return false;
  const likes = (group, ids) => ids.some((id) => (group[id] ?? 0) > 0);
  const notDisliked = (ids) => ids.every((id) => (subject[id] ?? 0) >= 0);
  if (LIFE_CLUSTERS.includes(career.clusterId) || career.streamTags.includes("PCB")) {
    return notDisliked(["biology"]) && (likes(interest, ["living_world", "health_care"]) || likes(subject, ["biology"]));
  }
  const subjects = career.clusterId === "engineering" ? ["maths", "physical_science"] : ["maths"];
  return notDisliked(subjects)
    && (likes(interest, ["physical_science", "making_fixing", "computing", "maths_puzzles"]) || likes(subject, subjects));
}

// Best tag match first, then route preference if cost or earning soon matters, then seed.
function orderCareers(careers, { values, prefersShorterRoute, seed }) {
  const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  const match = (c) => mean(Object.entries(c.workStyleTags).map(([id, side]) => side * (values.style[id] ?? 0)))
    + mean(c.motivationTags.map((id) => values.motivation[id] ?? 0));
  const route = (c) => (prefersShorterRoute ? ROUTE_PREFERENCE.indexOf(c.routeType) : 0);
  return [...careers].sort((a, b) => match(b) - match(a) || route(a) - route(b) || compareBySeed(a.id, b.id, seed));
}

// At least one card has a diploma or practical route. If none does, swap the least relevant card that allows it.
function includePractical(picks, allowed, fits, conflictsOf) {
  if (picks.some((p) => p.career.routeType === PRACTICAL)) return;
  for (let i = picks.length - 1; i >= 0; i--) {
    const [removed] = picks.splice(i, 1);
    const options = allowed.filter((c) => c.routeType === PRACTICAL && fits(c) && !conflictsOf(c).length);
    const choice = options.find((c) => c.clusterId === removed.career.clusterId) ?? options[0];
    picks.splice(i, 0, choice ? { career: choice, slot: removed.slot } : removed);
    if (choice) return;
  }
}
