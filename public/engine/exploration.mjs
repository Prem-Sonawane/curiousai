// Turns the selected careers into what the student reads. Uses local content and the
// student's structured signals only: no scores, no streams, no typed words, no AI.

import { CAREER_BY_ID } from "./careers.mjs";
import { CAREER_BRIEFS, CAREER_CONTENT, afterClass10, pathwayFor } from "./career-content.mjs";
import { CLUSTERS } from "./taxonomy.mjs";
import { AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, STYLE_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { DOMAIN_LABELS } from "./aptitude.mjs";
import { answerFingerprint, toEngineInput } from "./profile.mjs";
import { compareBySeed } from "./score-clusters.mjs";
import { CARD_COUNT, selectCards } from "./select-cards.mjs";
import { aspirationReason } from "./aspirations.mjs";

const MAX_REASONS = 3;

/**
 * Returns { mode, intro, cards, more }: six cards, then up to two the student can ask for.
 *
 * On the card:         title, area, areaId, label, summary (12 to 18 words) and one `reason`
 * In the detail view:  description, reasons, skills, subjects, pathway, workplaces, next, note
 *
 * Throws an error with code "TOO_FEW" if the student ruled out too much for six cards.
 */
export function buildExploration(profile, options = {}) {
  const selection = selectCards(profile, options);
  if (!selection.complete) throw Object.assign(new Error("Not enough careers left to show"), { code: "TOO_FEW" });
  const input = toEngineInput(profile);

  const build = (card) => {
    const career = CAREER_BY_ID.get(card.careerId);
    const content = CAREER_CONTENT[career.id];
    return {
      id: career.id,
      title: career.title,
      area: AREA_LABELS[career.clusterId],
      areaId: career.clusterId,
      summary: CAREER_BRIEFS[career.id].summary,
      label: card.slot === "something_different" ? "Something different to explore" : "A career to explore",
      ...reasonsFor(career, card, input),
      description: content.description,
      skills: [...content.skills],
      subjects: relatedSubjects(career.clusterId),
      pathway: pathwayFor(career),
      workplaces: [...CAREER_BRIEFS[career.id].workplaces],
      next: afterClass10(career),
      note: card.conflicts.length
        ? `Worth knowing: this can involve something you wanted to avoid (${card.conflicts.map((c) => CONDITION_LABELS[c].toLowerCase()).join(", ")}).` : "",
    };
  };
  const cards = selection.cards.map(build);
  const more = selection.more.map(build);
  // One reason per card, from the student's own answers if there is one. Where two cards share
  // their strongest reason, the second leads with its next one.
  const used = new Set();
  for (const card of [...cards, ...more]) {
    const personal = card.reasons.slice(0, card.evidenceCount);
    card.reason = personal.find((r) => !used.has(r)) ?? personal[0] ?? card.reasons.find((r) => !used.has(r)) ?? card.reasons[0];
    used.add(card.reason);
  }
  // Shown in a mixed but repeatable order, so the first card does not look like the "best" one.
  const seed = answerFingerprint(profile);
  cards.sort((a, b) => compareBySeed(`show:${a.id}`, `show:${b.id}`, seed));
  return { mode: selection.mode, intro: introFor(selection), cards, more };
}

// School subjects that connect to an area, strongest first. Not an entry requirement.
const relatedSubjects = (clusterId) => Object.entries(CLUSTERS[clusterId].weights.subject)
  .filter(([, weight]) => weight > 0).sort((a, b) => b[1] - a[1]).map(([id]) => SUBJECT_LABELS[id]);

function introFor({ mode, cards }) {
  if (mode === "exploring") {
    return [
      "You are still exploring, and that is a good place to be. We do not have enough to say what suits you yet.",
      `So here is a wide mix of ${CARD_COUNT} careers from different areas. See which ones make you curious.`,
    ];
  }
  const directions = new Set(cards.filter((c) => ["strong", "moderate"].includes(c.confidence)).map((c) => c.clusterId)).size;
  return [
    `Here are ${CARD_COUNT} careers to explore, based on what you shared. They are ideas, not answers, and they are in no special order.`,
    directions > 1
      ? "Your interests point in more than one direction, so the cards cover several of them. A few are there just to widen your view."
      : "A few of them are there just to widen your view.",
  ];
}

const first = (text) => text[0].toUpperCase() + text.slice(1);

/** What the student's answers say about an area, strongest first, as short sentences by kind. */
export function areaEvidence(clusterId, { values, links, curiousClusterIds }) {
  const { weights } = CLUSTERS[clusterId];
  const liked = (group) => Object.keys(weights[group]).filter((id) => weights[group][id] * (values[group][id] ?? 0) > 0)
    .sort((a, b) => weights[group][b] * values[group][b] - weights[group][a] * values[group][a]);

  const interests = liked("interest").map((id) => {
    const questions = new Set(links.interest[id].filter((e) => e.contribution > 0).map((e) => e.questionId)).size;
    return questions > 1 ? `${first(INTEREST_LABELS[id])} came up more than once in your answers.` : `You showed some interest in ${INTEREST_LABELS[id]}.`;
  });
  const subjects = liked("subject").filter((id) => values.subject[id] >= 0.3).map((id) => `You enjoy or feel comfortable with ${SUBJECT_LABELS[id]}.`);
  const curious = curiousClusterIds.includes(clusterId) ? ["You said you were curious about this area of work."] : [];
  const motives = liked("motivation").map((id) => `${first(MOTIVATION_LABELS[id])} matters to you.`);
  return { interests, subjects, curious, motives, helped: liked("aptitude")[0] };
}

// The strongest reasons first, mixing what is true of the area with what is true of this career.
function reasonsFor(career, card, input) {
  const { values } = input;
  const { interests, subjects, curious, helped } = areaEvidence(career.clusterId, input);
  const styles = Object.entries(career.workStyleTags).filter(([id, side]) => side * (values.style[id] ?? 0) > 0)
    .map(([id, side]) => `You like ${STYLE_LABELS[id][side > 0 ? 0 : 1]}, and this work often includes that.`);
  const motives = career.motivationTags.filter((id) => (values.motivation[id] ?? 0) > 0)
    .map((id) => `${first(MOTIVATION_LABELS[id])} matters to you, and it is part of this work.`);

  // The second card from an area leads with other evidence, so the two do not read the same.
  const details = card.slot === "another_way_in"
    ? [subjects[0], interests[1], styles[0], motives[0], styles[1], motives[1]]
    : [curious[0], motives[0], styles[0], subjects[0], interests[1], motives[1], styles[1]];
  // Work they named themselves leads. Something they only admire supports the interview's own evidence.
  const aspired = card.aspiration && aspirationReason(card.aspiration, career.id);
  const leads = card.aspiration?.wanted || !interests.length;
  const evidence = [...(leads ? [aspired, interests[0]] : [interests[0], aspired]), ...details].filter(Boolean);
  // Supporting only: the activity never appears as the sole reason, or in front of another.
  if (evidence.length && evidence.length < MAX_REASONS && helped) {
    evidence.push(`You seemed comfortable with this kind of thinking: ${DOMAIN_LABELS[helped].toLowerCase()}.`);
  }
  const reasons = evidence.slice(0, MAX_REASONS);
  const evidenceCount = reasons.length;
  const isDifferent = card.slot === "something_different";
  // Without evidence, say what the card is for. Do not claim that it suits the student.
  const [[style, side]] = Object.entries(career.workStyleTags);
  if (reasons.length < 2) reasons.push(`It shows you a different kind of work: ${AREA_LABELS[career.clusterId].toLowerCase()}.`);
  if (reasons.length < 2) reasons.push(`It can help you find out if you enjoy ${STYLE_LABELS[style][side > 0 ? 0 : 1]}.`);
  return { reasonsTitle: evidence.length && !isDifferent ? "Why this may suit you" : "Why we included this", reasons, evidenceCount };
}
