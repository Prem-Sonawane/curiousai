// Stream fit, minimum evidence and outcome (CAREER_ENGINE_SPEC.md section 6).
// There is no default stream. Anything unclear is "still_exploring".

import { CLUSTERS, CLUSTER_IDS, STREAM_SUBJECT_WEIGHTS, POSITIVE_ONLY_SUBJECTS } from "./taxonomy.mjs";
import { STREAMS } from "./vocabulary.mjs";
import { tidy, toEngineInput } from "./profile.mjs";
import { clusterSignal, rankByFit, scoreClusters, toFit } from "./score-clusters.mjs";

export const EXPLORING_BELOW = 57;
export const LEANING_FROM = 62;
const NEAR_POINTS = 6;
const PCMB_FROM = 60;
const PCMB_GAP = 8;
const MIN_BASE_QUESTIONS = 5;

const PCM_INTERESTS = ["physical_science", "making_fixing", "computing", "maths_puzzles"];
const PCB_INTERESTS = ["living_world", "health_care"];
const COMMERCE_INTERESTS = ["money_trade", "organising_leading"];
const ARTS_INTERESTS = ["visual_design", "stories_media", "people_society", "debate_fairness"];

/** Pure formula. `signals` maps cluster ID to signal, `subjects` maps subject ID to affinity. */
export function streamFit(streamId, signals, subjects) {
  const [best, second] = CLUSTER_IDS
    .map((id) => CLUSTERS[id].streams[streamId] * Math.max(0, signals[id]))
    .sort((a, b) => b - a);
  const clusterPart = 0.7 * best + 0.3 * second;

  let subjectPart = 0;
  for (const [id, weight] of Object.entries(STREAM_SUBJECT_WEIGHTS[streamId])) {
    const affinity = subjects[id] ?? 0;
    const positiveOnly = POSITIVE_ONLY_SUBJECTS[streamId]?.includes(id);
    subjectPart += weight * (positiveOnly ? Math.max(0, affinity) : affinity);
  }
  return {
    fit: toFit(0.6 * clusterPart + 0.4 * subjectPart),
    clusterPart: tidy(clusterPart),
    subjectPart: tidy(subjectPart),
  };
}

/** Returns { streamScores, streamOutcome }, with streams highest first. */
export function scoreStreams(profile) {
  const input = toEngineInput(profile);
  const subjects = input.values.subject;
  const signals = Object.fromEntries(CLUSTER_IDS.map(
    (id) => [id, clusterSignal(id, input.values, input.avoidConditions).signal],
  ));
  const streamScores = rankByFit(STREAMS.map((streamId) => ({
    streamId,
    ...streamFit(streamId, signals, subjects),
    sufficientEvidence: hasMinimumEvidence(streamId, input),
  })), "streamId", input.seed);

  return { streamScores, streamOutcome: decide(streamScores, scoreClusters(profile), input) };
}

function hasMinimumEvidence(streamId, { answered, values, links }) {
  if (!answered.has("Q02") || !answered.has("Q03") || answered.size < MIN_BASE_QUESTIONS) return false;

  const subject = (id) => values.subject[id] ?? 0;
  const liked = (ids) => ids.some((id) => values.interest[id] > 0);
  // The interest must come from the interview, not from the two subject questions.
  const likedElsewhere = (ids) => ids.some((id) => values.interest[id] > 0
    && links.interest[id].some((e) => e.fromInterview && e.contribution > 0
      && e.questionId !== "Q03" && e.questionId !== "Q04"));

  switch (streamId) {
    case "PCM":
      return subject("maths") >= 0 && subject("physical_science") >= 0
        && Math.max(subject("maths"), subject("physical_science")) >= 0.3
        && likedElsewhere(PCM_INTERESTS);
    case "PCB":
      return subject("biology") >= 0.3 && subject("physical_science") >= -0.3
        && likedElsewhere(PCB_INTERESTS);
    case "COMMERCE":
      return subject("economics_money") >= 0 && liked(COMMERCE_INTERESTS);
    case "ARTS":
      return Object.keys(STREAM_SUBJECT_WEIGHTS.ARTS).some((id) => subject(id) >= 0.3)
        && liked(ARTS_INTERESTS);
    default:
      return false;
  }
}

function decide(streams, clusters, input) {
  const [top, second] = streams;
  const near = streams.filter((s) => tidy(top.fit - s.fit) <= NEAR_POINTS);
  const named = (type, list) => ({ type, streams: list.map((s) => s.streamId), reasonCodes: [] });

  // Reasons to show uncertainty whatever the scores say (section 6.4).
  const reasons = [];
  if (input.endedEarly) reasons.push("ENDED_EARLY");
  if (touchesTopClusters(input.openContradictions, clusters)) reasons.push("OPEN_CONTRADICTION");
  if (top.fit < EXPLORING_BELOW) reasons.push("LOW_SCORE");
  if (near.length >= 3) reasons.push("THREE_CLOSE");
  if (!leaderDependsOnStream(clusters)) reasons.push("LEADER_NOT_STREAM_DEPENDENT");
  if (reasons.length) return exploring(reasons);

  const isPcmPcb = [top, second].every((s) => s.streamId === "PCM" || s.streamId === "PCB");
  const likes = (id) => (input.values.subject[id] ?? 0) >= 0.3;
  if (isPcmPcb && second.fit >= PCMB_FROM && tidy(top.fit - second.fit) < PCMB_GAP
      && likes("maths") && likes("biology")
      && top.sufficientEvidence && second.sufficientEvidence) {
    return named("pcmb_combined", [top, second]);
  }
  if (!near.every((s) => s.sufficientEvidence)) return exploring(["LOW_EVIDENCE"]);
  if (near.length === 2) return named("two_open", near);
  if (top.fit >= LEANING_FROM) return named("leaning", [top]);
  return exploring(["LOW_SCORE"]);
}

const exploring = (reasonCodes) => ({ type: "still_exploring", streams: [], reasonCodes });

function touchesTopClusters(contradictions, clusters) {
  const used = new Set(clusters.slice(0, 3).flatMap(
    (c) => Object.values(CLUSTERS[c.clusterId].weights).flatMap(Object.keys),
  ));
  return contradictions.some((traits) => traits.some((id) => used.has(id)));
}

// A cluster depends on a stream if at least one stream is its main route (relevance 1).
function leaderDependsOnStream(clusters) {
  return clusters.filter((c) => c.fit === clusters[0].fit)
    .some((c) => Object.values(CLUSTERS[c.clusterId].streams).includes(1));
}
