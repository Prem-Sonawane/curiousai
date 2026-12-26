// Turns a StudentCareerProfile (CAREER_ENGINE_SPEC.md section 2.2) into the small,
// clean view the scoring code reads.
//
// - Only known fields are read. Names, cities, language, gender, quotes and free text
//   never reach the scoring code.
// - Invalid values are treated as missing, and missing is neutral, never a dislike.
// - Aspirations and family expectations are deliberately left out of `values`, so they can
//   never change a score. `aspirations` is read separately, for the cards.

import {
  INTERESTS, SUBJECTS, WORK_STYLES, MOTIVATIONS, APTITUDES, AVOID_CONDITIONS,
} from "./vocabulary.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import { CLUSTER_IDS } from "./taxonomy.mjs";
import { readStored } from "./aspirations.mjs";

const PROFILE_FIELDS = [
  "schemaVersion", "engineVersion", "sessionId", "language", "interviewStatus", "interests",
  "subjects", "observedStrengths", "workStyle", "motivations", "exposure", "statedAspirations", "aspirations",
  "lifestyle", "constraints", "contradictions", "evidence", "answerIds", "aptitude", "clusterScores",
  "streamScores", "streamOutcome", "discovery",
];

const QUESTION_ID = /^(Q(0[1-9]|1[01])(-[A-Z]+)?|FU-[A-Z0-9-]+|APT)$/;
const ALL_TRAITS = new Set([...INTERESTS, ...SUBJECTS, ...WORK_STYLES, ...MOTIVATIONS, ...APTITUDES]);

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const object = (v) => (isObject(v) ? v : {});
const array = (v) => (Array.isArray(v) ? v : []);
const isSigned = (v) => typeof v === "number" && v >= -1 && v <= 1; // NaN fails
const isChoice = (v) => v === -1 || v === 0 || v === 1;
const own = (obj, key) => (Object.hasOwn(obj, key) ? obj[key] : undefined);

/** Removes floating-point noise, so equal scores really compare as equal. */
export const tidy = (n) => Math.round(n * 1e9) / 1e9 + 0;

// Aptitude scoring (section 4.2, revised for the 10-question form; see APTITUDE_CONTENT_REVIEW.md).
// The share of a domain's answers that are correct gives a base value, as in the first form:
//   a quarter or less -0.5, half 0, three quarters 0.5, all 1.
// The base is then scaled by how many questions the domain has, out of the first form's 4,
// because fewer questions are weaker evidence: 2 questions count half, 1 question a quarter.
//   2 questions: 0 right -0.25, 1 right 0, 2 right 0.5.   1 question: wrong -0.125, right 0.25.
// The first form (4 questions a domain) keeps its old values, so stored results read the same.
const FULL_FORM = 4;
const baseValue = (share) => (share <= 0.25 ? -0.5 : share < 0.75 ? 0 : share < 1 ? 0.5 : 1);
/** The first form's minimum. Kept for results stored from it. */
export const MIN_APTITUDE_ANSWERS = 3;

/**
 * How many answers a domain needs before it says anything. Skipping is never a weakness.
 * A domain with 4 questions needs 3. A domain with 1 or 2 needs all of them.
 */
export const minimumAnswers = (total = FULL_FORM) => (total >= FULL_FORM ? MIN_APTITUDE_ANSWERS : Math.max(1, total));

/** A domain's scoring value, or undefined when there is too little evidence. */
export function aptitudeValue({ correct, attempted, total = FULL_FORM }) {
  if (!(total >= 1) || attempted < minimumAnswers(total)) return undefined;
  if (total >= FULL_FORM) return baseValue(correct / FULL_FORM);
  return tidy(baseValue(correct / attempted) * (total / FULL_FORM));
}

const SAFE_ID = /^[A-Za-z0-9_.-]{1,60}$/;

/**
 * A stable fingerprint of what the student answered, used to settle ties. The same answers
 * always give the same text, whatever the session, name, date or order of the records.
 * It holds engine IDs only: anything that is not a known kind of ID is left out.
 * Reasoning results are left out too, so they cannot reshuffle the cards. So are answers about
 * role models: those may add a career for a stated reason, but never by changing how ties fall.
 */
export function answerFingerprint(profile) {
  const source = object(profile);
  const evidence = array(source.evidence).map(object)
    .filter((e) => e.kind !== "aptitude" && e.questionId !== "APT" && QUESTION_ID.test(e.questionId) && ALL_TRAITS.has(e.traitId) && isSigned(e.contribution))
    .map((e) => `${e.questionId}:${e.traitId}:${tidy(e.contribution)}`);
  const answers = array(source.answerIds).filter((id) => typeof id === "string" && SAFE_ID.test(id) && !/^(Q12|FU-ASPIRE)\./.test(id));
  return [...new Set([...evidence, ...answers])].sort().join("|");
}

/**
 * Returns:
 *   values:   trait numbers by scoring group. A missing key means "never observed"
 *   links:    trait -> its evidence, by scoring group
 *   answered: base questions ("Q01".."Q11") that produced evidence
 *   ignored:  paths of input that was not used. Paths only, never values
 */
export function toEngineInput(profile) {
  const source = object(profile);
  const ignored = Object.keys(source).filter((k) => !PROFILE_FIELDS.includes(k));

  const evidence = new Map();
  array(source.evidence).forEach((item, i) => {
    const e = object(item);
    const valid = typeof e.id === "string" && !evidence.has(e.id)
      && typeof e.questionId === "string" && QUESTION_ID.test(e.questionId)
      && ALL_TRAITS.has(e.traitId) && isSigned(e.contribution);
    if (!valid) { ignored.push(`evidence[${i}]`); return; }
    const aptitude = e.questionId === "APT" || e.kind === "aptitude";
    evidence.set(e.id, {
      id: e.id,
      // Every version of the conditional question counts as one question.
      questionId: e.questionId.startsWith("Q") ? e.questionId.slice(0, 3) : e.questionId,
      traitId: e.traitId,
      contribution: e.contribution,
      fromInterview: !aptitude,
    });
  });

  const values = { interest: {}, subject: {}, style: {}, motivation: {}, aptitude: {} };
  const links = { interest: {}, subject: {}, style: {}, motivation: {}, aptitude: {} };

  const readGroup = (field, group, allowed, readValue) => {
    const traits = object(source[field]);
    for (const id of Object.keys(traits)) if (!allowed.includes(id)) ignored.push(`${field}.${id}`);
    for (const id of allowed) {
      const trait = own(traits, id);
      if (trait === undefined) continue;
      const value = readValue(object(trait));
      if (value === undefined) { ignored.push(`${field}.${id}`); continue; }
      values[group][id] = value;
      // The trait's own links say which group the evidence belongs to. This matters
      // because "physical_science" is both an interest and a subject.
      links[group][id] = [...new Set(array(trait.evidenceIds))]
        .map((key) => evidence.get(key))
        .filter((e) => e && e.traitId === id);
    }
  };

  const signedValue = (t) => (isSigned(t.value) ? t.value : undefined);
  readGroup("interests", "interest", INTERESTS, signedValue);
  readGroup("workStyle", "style", WORK_STYLES, signedValue);
  readGroup("motivations", "motivation", MOTIVATIONS, signedValue);
  // Affinity is always recalculated, so a stored value cannot disagree with its inputs.
  readGroup("subjects", "subject", SUBJECTS, (s) => {
    if (!isChoice(s.liking) && !isChoice(s.confidence)) return undefined;
    return tidy(0.7 * (isChoice(s.liking) ? s.liking : 0) + 0.3 * (isChoice(s.confidence) ? s.confidence : 0));
  });

  const aptitude = object(source.aptitude);
  if (aptitude.status === "complete" || aptitude.status === "partial") {
    const domains = object(aptitude.domains);
    for (const id of Object.keys(domains)) if (!APTITUDES.includes(id)) ignored.push(`aptitude.domains.${id}`);
    for (const id of APTITUDES) {
      const d = own(domains, id);
      if (d === undefined) continue;
      const { correct, attempted } = object(d);
      // Results without a total come from the first form, which had 4 questions in every domain.
      const total = own(object(d), "total") ?? 4;
      const valid = Number.isInteger(correct) && Number.isInteger(attempted) && Number.isInteger(total)
        && correct >= 0 && correct <= attempted && attempted <= total && total >= 1 && total <= 4;
      if (!valid) { ignored.push(`aptitude.domains.${id}`); continue; }
      const value = aptitudeValue({ correct, attempted, total });
      if (value !== undefined) values.aptitude[id] = value;
    }
  }

  const constraints = object(source.constraints);
  const interview = [...evidence.values()].filter((e) => e.fromInterview);

  return {
    seed: typeof source.sessionId === "string" ? source.sessionId : "",
    endedEarly: source.interviewStatus === "ended_early",
    values,
    links,
    answered: new Set(interview.map((e) => e.questionId).filter((q) => q.startsWith("Q"))),
    avoidConditions: AVOID_CONDITIONS.filter((c) => array(constraints.avoidConditions).includes(c)),
    // Used only to order routes within a cluster. They never lower a score.
    prefersShorterRoute: constraints.earnSoon === true || constraints.studyCostMatters === true,
    openContradictions: array(source.contradictions)
      .filter((c) => isObject(c) && c.status === "open")
      .map((c) => array(c.traitIds).filter((id) => ALL_TRAITS.has(id))),
    // For discussion only. Family expectations are left out, so a report cannot
    // present them as the student's own idea.
    namedCareerIds: [...new Set(array(source.statedAspirations)
      .filter((a) => isObject(a) && a.source !== "family_expectation" && CAREER_BY_ID.has(a.careerId))
      .map((a) => a.careerId))],
    // Areas the student chose themselves. They widen the cards but never change a score.
    curiousClusterIds: [...new Set(array(source.statedAspirations)
      .filter((a) => isObject(a) && a.source === "own_choice" && CLUSTER_IDS.includes(a.clusterId))
      .map((a) => a.clusterId))],
    // Role models and imagined professions. Read only by the cards and their explanations.
    aspirations: readStored(source.aspirations),
    ignored,
  };
}
