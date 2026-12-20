// Cluster fit and confidence (CAREER_ENGINE_SPEC.md sections 5.3 and 5.4).

import {
  CLUSTERS, CLUSTER_IDS, GROUPS, PART_WEIGHTS,
  CONSTRAINT_CLUSTERS, CONSTRAINT_STEP, CONSTRAINT_MAX,
} from "./taxonomy.mjs";
import { tidy, toEngineInput } from "./profile.mjs";

export const toFit = (signal) => tidy(Math.min(100, Math.max(0, 50 + 50 * signal)));

/**
 * Pure formula. `values` holds trait numbers by group; a missing trait adds nothing.
 * `parts` are the unweighted values from -1 to +1. `constraint` is the amount subtracted.
 */
export function clusterSignal(clusterId, values, avoidConditions = []) {
  const { weights } = CLUSTERS[clusterId];
  const parts = {};
  let signal = 0;
  for (const group of Object.keys(GROUPS)) {
    let part = 0;
    for (const [id, weight] of Object.entries(weights[group])) part += weight * (values[group]?.[id] ?? 0);
    parts[group] = tidy(part);
    signal += PART_WEIGHTS[group] * part;
  }
  const matches = avoidConditions.filter((c) => CONSTRAINT_CLUSTERS[c].includes(clusterId)).length;
  parts.constraint = Math.min(CONSTRAINT_MAX, matches * CONSTRAINT_STEP);
  return { signal: tidy(signal - parts.constraint), parts };
}

/** Scores all 12 clusters, highest first. Ties follow the session seed, not table order. */
export function scoreClusters(profile) {
  const input = toEngineInput(profile);
  const scores = CLUSTER_IDS.map((clusterId) => {
    const { signal, parts } = clusterSignal(clusterId, input.values, input.avoidConditions);
    const fit = toFit(signal);
    const { supporting, opposing } = evidenceFor(clusterId, input.links);
    const questions = new Set(supporting.filter((e) => e.fromInterview).map((e) => e.questionId)).size;
    return {
      clusterId,
      fit,
      parts,
      confidence: confidenceLabel(fit, parts, questions, input.openContradictions.length > 0),
      supportingEvidenceIds: unique(supporting),
      opposingEvidenceIds: unique(opposing),
    };
  });
  return rankByFit(scores, "clusterId", input.seed);
}

function evidenceFor(clusterId, links) {
  const supporting = [];
  const opposing = [];
  for (const [group, weights] of Object.entries(CLUSTERS[clusterId].weights)) {
    for (const [id, weight] of Object.entries(weights)) {
      for (const e of links[group][id] ?? []) {
        const effect = weight * e.contribution;
        if (effect > 0) supporting.push(e);
        if (effect < 0) opposing.push(e);
      }
    }
  }
  return { supporting, opposing };
}

const unique = (evidence) => [...new Set(evidence.map((e) => e.id))];

function confidenceLabel(fit, parts, questions, hasOpenContradiction) {
  const support = Object.keys(GROUPS).filter((group) => parts[group] > 0).length;
  if (fit >= 75 && support >= 3 && parts.interest > 0 && questions >= 4 && !hasOpenContradiction) return "strong";
  if (fit >= 62 && support >= 2 && questions >= 3) return "moderate";
  if (fit >= 55 && questions >= 1) return "early"; // aptitude alone gives 0 questions
  return "none";
}

export function rankByFit(scores, idField, seed) {
  return [...scores].sort((a, b) => b.fit - a.fit || compareBySeed(a[idField], b[idField], seed));
}

/** Repeatable order for equal items that depends on the session, not on any table. */
export function compareBySeed(a, b, seed) {
  return hash(`${seed}|${a}`) - hash(`${seed}|${b}`) || (a < b ? -1 : a > b ? 1 : 0);
}

// FNV-1a with a final mix, so similar strings spread evenly. Not for security.
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
