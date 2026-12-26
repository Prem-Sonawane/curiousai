// How well the student's own evidence supports each of the 20 library careers, and what the five
// careers they chose have in common.
//
// Rules, in order. Nothing here uses a new score or weight:
//   1. A career is set aside if it sits in an area the student said no to, or needs Science and the
//      student said no to Science.
//   2. "aligned" needs the engine's own area confidence (strong or moderate) and a fit above 50,
//      from the interview alone, exactly as the cards and study direction already use it.
//      "explore" is everything else that is not set aside.
//   3. Within a status, careers are ordered by their area's fit, then by the student's stated task
//      preferences (a dislike counts against), then by an experiment, then by work style and
//      motivation tags, then by the answer fingerprint. Inferred tasks only settle ties after that.
// The student's own picks and named aspirations never move a career up or down.

import { AREA_LABELS, INTEREST_LABELS } from "./labels.mjs";
import { answerFingerprint, toEngineInput } from "./profile.mjs";
import { compareBySeed, scoreClusters } from "./score-clusters.mjs";
import { LIBRARY, LIBRARY_BY_ID, PICK_COUNT, eligibleStreams, streamAccess } from "./career-library.mjs";
import { TASKS, inferredTasks } from "./tasks.mjs";

export const TOP_COUNT = 5;
const MAX_PER_AREA = 2;
const MAX_PER_SHELF = 3;
const STATUS_ORDER = ["aligned", "explore", "set_aside"];
const SCIENCE_ONLY = (careerId) => eligibleStreams(careerId).every((s) => s === "PCM" || s === "PCB");

/** The student's task preferences: stated ones first, then inferred ones, each with its source. */
export function taskProfile(profile) {
  const stated = {};
  for (const t of profile?.discovery?.tasks ?? []) {
    const entry = stated[t.task] ??= { positive: 0, negative: 0, uncertain: 0, questionIds: [] };
    entry[t.polarity] += 1;
    if (!entry.questionIds.includes(t.questionId)) entry.questionIds.push(t.questionId);
  }
  const balance = (id) => (stated[id] ? stated[id].positive - stated[id].negative : 0);
  return {
    stated,
    liked: Object.keys(stated).filter((id) => balance(id) > 0),
    disliked: Object.keys(stated).filter((id) => balance(id) < 0),
    uncertain: Object.keys(stated).filter((id) => balance(id) === 0),
    inferred: inferredTasks(profile?.interests ?? {}).filter((t) => !stated[t.task]),
    balance,
  };
}

/**
 * Returns {
 *   ranked: every library career with { careerId, status, fit, confidence, areaId, tasksLiked, tasksDisliked,
 *           interests, experiment, conflicts, setAsideBecause }, best supported first
 *   top:    up to five career IDs: the best supported, at most two from one area and three from one shelf
 * }
 */
export function matchCareers(profile, { ruledOut = {} } = {}) {
  const seed = answerFingerprint(profile);
  const input = toEngineInput(profile);
  const areas = new Map(scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).map((c) => [c.clusterId, c]));
  const tasks = taskProfile(profile);
  const inferredIds = tasks.inferred.filter((t) => t.polarity === "positive").map((t) => t.task);
  const experiments = profile?.discovery?.experiments ?? [];
  const avoided = new Set(ruledOut.clusterIds ?? []);

  const ranked = LIBRARY.map((c) => {
    const area = areas.get(c.clusterId);
    const setAsideBecause = avoided.has(c.clusterId) ? "area_avoided"
      : ruledOut.science && SCIENCE_ONLY(c.id) ? "science_rejected" : null;
    const supported = ["strong", "moderate"].includes(area.confidence) && area.fit > 50 && area.parts.interest >= 0;
    const experiment = experiments.find((e) => c.domains.includes(e.clusterId) && e.signal !== "unclear") ?? null;
    const styleMatch = mean(Object.entries(c.workStyle).map(([id, side]) => side * (input.values.style[id] ?? 0)))
      + mean(c.motivations.map((id) => input.values.motivation[id] ?? 0));
    return {
      careerId: c.id, areaId: c.clusterId,
      status: setAsideBecause ? "set_aside" : supported ? "aligned" : "explore",
      fit: area.fit, confidence: area.confidence,
      tasksLiked: c.tasks.filter((t) => tasks.liked.includes(t)),
      tasksDisliked: c.tasks.filter((t) => tasks.disliked.includes(t)),
      tasksInferred: c.tasks.filter((t) => inferredIds.includes(t) && !tasks.liked.includes(t)),
      interests: c.interests.filter((id) => (input.values.interest[id] ?? 0) > 0),
      experiment: experiment && { experimentId: experiment.experimentId, signal: experiment.signal },
      conflicts: c.conditions.filter((x) => input.avoidConditions.includes(x)),
      setAsideBecause,
      styleMatch,
    };
  });
  const taskScore = (r) => r.tasksLiked.length - r.tasksDisliked.length;
  const experimentScore = (r) => (r.experiment?.signal === "supports" ? 1 : r.experiment?.signal === "against" ? -1 : 0);
  ranked.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
    || b.fit - a.fit
    || taskScore(b) - taskScore(a)
    || experimentScore(b) - experimentScore(a)
    || (a.conflicts.length > 0) - (b.conflicts.length > 0)
    || b.styleMatch - a.styleMatch
    || b.tasksInferred.length - a.tasksInferred.length
    || compareBySeed(a.careerId, b.careerId, seed));

  // Five that differ from each other: never more than two from one area or three from one shelf.
  const top = [];
  const count = (test) => top.filter((id) => test(LIBRARY_BY_ID.get(id))).length;
  for (const relaxed of [false, true]) {
    for (const r of ranked) {
      if (top.length >= TOP_COUNT || r.status === "set_aside" || top.includes(r.careerId)) continue;
      const c = LIBRARY_BY_ID.get(r.careerId);
      if (count((x) => x.clusterId === c.clusterId) >= MAX_PER_AREA) continue;
      if (!relaxed && count((x) => x.shelf === c.shelf) >= MAX_PER_SHELF) continue;
      top.push(r.careerId);
    }
  }
  return { ranked: ranked.map(({ styleMatch, ...r }) => r), top };
}

/**
 * What the student's own five choices have in common, checked against the conversation.
 * Choosing a career is an aspiration. It never raises that career's support.
 *
 * Returns {
 *   picks:    [{ careerId, status, access }]   status from matchCareers, access by stream
 *   patterns: [{ kind: "task" | "interest" | "area", id, label, count, check }]
 *             check: "confirmed" (they said so), "suggested" (their interests point that way),
 *                    "conflicts" (they said they dislike it) or "not_seen" (nothing yet)
 *   shelves:  { stream: number of picks filed there }
 *   openFor:  { stream: number of picks that stream keeps open, possibly with an elective }
 * }
 */
export function analysePicks(profile, picks = [], { ruledOut = {} } = {}) {
  const chosen = [...new Set(picks)].filter((id) => LIBRARY_BY_ID.has(id)).slice(0, PICK_COUNT);
  const { ranked } = matchCareers(profile, { ruledOut });
  const tasks = taskProfile(profile);
  const inferred = new Set(tasks.inferred.filter((t) => t.polarity === "positive").map((t) => t.task));
  const input = toEngineInput(profile);
  const tally = (list) => list.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map());
  const cards = chosen.map((id) => LIBRARY_BY_ID.get(id));
  const min = chosen.length >= 3 ? 2 : 1;
  const sorted = (m) => [...m].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const patterns = [
    ...sorted(tally(cards.flatMap((c) => c.tasks))).map(([id, count]) => ({
      kind: "task", id, label: TASKS[id].label, count,
      check: tasks.liked.includes(id) ? "confirmed" : tasks.disliked.includes(id) ? "conflicts" : inferred.has(id) ? "suggested" : "not_seen",
    })),
    ...sorted(tally(cards.flatMap((c) => c.interests))).map(([id, count]) => ({
      kind: "interest", id, label: INTEREST_LABELS[id], count,
      check: (input.values.interest[id] ?? 0) > 0 ? "confirmed" : (input.values.interest[id] ?? 0) < 0 ? "conflicts" : "not_seen",
    })),
    ...sorted(tally(cards.map((c) => c.clusterId))).map(([id, count]) => ({ kind: "area", id, label: AREA_LABELS[id], count, check: "not_seen" })),
  ];
  for (const p of patterns.filter((x) => x.kind === "area")) {
    const r = ranked.find((x) => x.areaId === p.id);
    p.check = r?.status === "aligned" ? "confirmed" : r?.status === "set_aside" ? "conflicts" : "not_seen";
  }
  const access = Object.fromEntries(chosen.map((id) => [id, streamAccess(id)]));
  const streams = ["PCM", "PCB", "COMMERCE", "ARTS"];
  return {
    picks: chosen.map((id) => ({ careerId: id, status: ranked.find((r) => r.careerId === id).status, access: access[id] })),
    patterns: patterns.slice(0, 8),
    shelves: Object.fromEntries(streams.map((s) => [s, cards.filter((c) => c.shelf === s).length])),
    openFor: Object.fromEntries(streams.map((s) => [s, chosen.filter((id) => access[id][s].status !== "closed").length])),
  };
}

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
