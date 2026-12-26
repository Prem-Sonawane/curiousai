// Decides what the report says about study directions. Every rule and threshold is here,
// in one place, so nothing about a recommendation is hidden in display code.
//
// States:
//   strong    one direction, clearly supported by interests, subjects, work style and the
//             careers the student chose, with a clear lead and nothing rejected or unresolved
//   moderate  real support, but another direction is still plausible
//   mixed     no badge: the report describes the student's mix of interests instead
//
// Only the interview decides which directions can appear. Reasoning results can change how
// strong the lead looks, but never add a direction. A ranked career can support a direction
// but never creates one. Role models and imagined professions never count towards a direction or
// its badge: they are only mentioned once the interview has supported it. A student who rejected Science is never shown a Science direction.

import { CLUSTERS, STREAM_SUBJECT_WEIGHTS } from "./taxonomy.mjs";
import { STREAMS } from "./vocabulary.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import { LIBRARY_BY_ID } from "./career-library.mjs";
import { AREA_LABELS, STYLE_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { DOMAIN_LABELS } from "./aptitude.mjs";
import { answerFingerprint, toEngineInput } from "./profile.mjs";
import { scoreClusters } from "./score-clusters.mjs";
import { scoreStreams } from "./score-streams.mjs";
import { isScienceCareer } from "./select-cards.mjs";
import { QUALITIES, aspirationSupport } from "./aspirations.mjs";

export const DIRECTION_RULES = Object.freeze({
  strongLead: 10,          // points ahead of the next direction the student has not rejected
  alternativeWithin: 10,   // a direction this close is shown as an alternative
  linkedRelevance: 0.6,    // how closely a career area must connect to a direction
  likedSubject: 0.3,       // subject affinity that counts as liking it
  rankedAligned: 2,        // ranked careers that must connect for "strongly suggested"
  rankedRelevance: 1,      // a ranked career connects if this direction is its area's main route, or it is linked directly
});

export const DIRECTION_NAMES = Object.freeze({
  PCM: "Science with Maths (PCM)",
  PCB: "Science with Biology (PCB)",
  COMMERCE: "Commerce",
  ARTS: "Arts and Humanities",
});

export const BADGES = Object.freeze({ strong: "Strongly Suggested", moderate: "Moderately Suggested" });

const SCIENCE_STREAMS = ["PCM", "PCB"];
const COUNT_WORDS = ["", "one", "two", "three", "four", "five"]; // a student may choose up to five careers
const RULES = DIRECTION_RULES;

// How an interest is described when the evidence is mixed.
const INTEREST_KINDS = {
  making_fixing: "practical", computing: "technical", maths_puzzles: "problem-solving", physical_science: "investigative",
  living_world: "nature-focused", health_care: "caring", visual_design: "creative", stories_media: "creative",
  people_society: "people-focused", debate_fairness: "fairness-minded", money_trade: "business-minded",
  organising_leading: "organising", sport_movement: "active",
};

// "A, B and C", or "A, B as well as C" when a name already contains "and".
const join = (items) => {
  if (items.length < 2) return items[0] ?? "";
  const last = items.some((t) => t.includes(" and ")) ? " as well as " : " and ";
  return `${items.slice(0, -1).join(", ")}${last}${items.at(-1)}`;
};
const isScienceArea = (clusterId) => isScienceCareer({ clusterId, streamTags: [] });
// A career the student chose from the 20-card library, read the same way as a catalogue career:
// its area, and the stream shelf it is filed on.
const libraryCareer = (id) => { const c = LIBRARY_BY_ID.get(id); return c && { clusterId: c.clusterId, streamTags: [c.shelf] }; };

/**
 * Returns {
 *   state, badge, primary, alternative,      // primary and alternative are stream IDs or null
 *   reasons: [{ id, text }],                 // why the primary direction is suggested
 *   alternativeReasons: [{ id, text }],
 *   mixText,                                  // used when the state is "mixed"
 *   rejectedScience,
 *   areaIds, alternativeAreaIds,              // the career areas behind each direction
 *   comparison: [{ id, fit }]                 // the interview's fit for each direction not rejected, for the chart
 * }
 */
export function recommendStudyDirection(profile, { ruledOut = {}, rankedIds = [] } = {}) {
  const seed = answerFingerprint(profile);
  const input = toEngineInput(profile);
  const rejectedScience = ruledOut.science === true;
  const avoided = ruledOut.clusterIds ?? [];
  const interviewOnly = { ...profile, aptitude: undefined, sessionId: seed };

  const areas = scoreClusters(interviewOnly).filter((c) => !avoided.includes(c.clusterId) && !(rejectedScience && isScienceArea(c.clusterId)));
  const solid = areas.filter((c) => c.confidence === "strong" || c.confidence === "moderate");
  const linkedAreas = (stream) => solid.filter((c) => CLUSTERS[c.clusterId].streams[stream] >= RULES.linkedRelevance);
  const allowed = (stream) => !(rejectedScience && SCIENCE_STREAMS.includes(stream)) && linkedAreas(stream).length > 0;

  const full = scoreStreams({ ...profile, sessionId: seed }).streamScores;
  const fitOf = (stream) => full.find((s) => s.streamId === stream).fit;
  const shown = STREAMS.filter((s) => !(rejectedScience && SCIENCE_STREAMS.includes(s)));

  // Which directions can be named, and which one comes first, is decided by the interview alone.
  const interview = scoreStreams(interviewOnly);
  const interviewFit = (stream) => interview.streamScores.find((s) => s.streamId === stream).fit;
  const named = interview.streamOutcome.streams.filter(allowed).sort((a, b) => interviewFit(b) - interviewFit(a));
  const comparison = shown.map((id) => ({ id, fit: interviewFit(id) }));
  const base = { rejectedScience, comparison, areaIds: [], alternativeAreaIds: [], reasons: [], alternativeReasons: [], alternative: null };
  if (!named.length) {
    return { ...base, state: "mixed", badge: null, primary: null, mixText: mixDescription(input, areas) };
  }

  const primary = named[0];
  const others = shown.filter((s) => s !== primary).sort((a, b) => fitOf(b) - fitOf(a));
  const alternative = named[1] ?? others.find((s) => allowed(s) && full.find((x) => x.streamId === s).sufficientEvidence
    && fitOf(primary) - fitOf(s) <= RULES.alternativeWithin) ?? null;
  const lead = fitOf(primary) - (others.length ? fitOf(others[0]) : 50);

  const strongArea = linkedAreas(primary).find((c) => c.confidence === "strong");
  const likedSubjects = Object.keys(STREAM_SUBJECT_WEIGHTS[primary]).filter((s) => (input.values.subject[s] ?? 0) >= RULES.likedSubject);
  const styleFits = strongArea && strongArea.parts.style > 0;
  const aligned = rankedIds.map((id) => CAREER_BY_ID.get(id) ?? libraryCareer(id)).filter((c) => c
    && (CLUSTERS[c.clusterId].streams[primary] >= RULES.rankedRelevance || c.streamTags.includes(primary))).length;
  const unresolved = (profile.contradictions ?? []).some((c) => c.status === "open");
  const strong = !alternative && !unresolved && lead >= RULES.strongLead && strongArea && likedSubjects.length > 0
    && styleFits && aligned >= RULES.rankedAligned;

  // Worked out after the badge, so it cannot affect it.
  const aspired = aspirationSupport(input.aspirations, {
    scores: new Map(scoreClusters(interviewOnly).map((c) => [c.clusterId, c])), avoided, rejectedScience, isScienceArea,
  });

  return {
    ...base,
    state: strong ? "strong" : "moderate",
    badge: strong ? BADGES.strong : BADGES.moderate,
    primary, alternative, mixText: "",
    areaIds: linkedAreas(primary).map((c) => c.clusterId),
    alternativeAreaIds: alternative ? linkedAreas(alternative).map((c) => c.clusterId) : [],
    reasons: reasonsFor(primary, { input, linked: linkedAreas(primary), likedSubjects, aligned, chosen: rankedIds.length, styleArea: styleFits ? strongArea : null, aspired }),
    alternativeReasons: alternative ? reasonsFor(alternative, {
      input, linked: linkedAreas(alternative), aligned: 0, styleArea: null,
      likedSubjects: Object.keys(STREAM_SUBJECT_WEIGHTS[alternative]).filter((s) => (input.values.subject[s] ?? 0) >= RULES.likedSubject),
    }) : [],
  };
}

function reasonsFor(stream, { input, linked, likedSubjects, aligned, chosen = 0, styleArea, aspired = new Map() }) {
  const reasons = [];
  if (linked.length) {
    reasons.push({
      id: `area:${linked.map((c) => c.clusterId).join("+")}`,
      text: `Your answers point to ${join(linked.slice(0, 2).map((c) => AREA_LABELS[c.clusterId].toLowerCase()))}, which often connect${linked.length > 1 ? "" : "s"} to this direction.`,
    });
  }
  if (likedSubjects.length) reasons.push({ id: `subject:${likedSubjects.join("+")}`, text: `You enjoy ${join(likedSubjects.map((s) => SUBJECT_LABELS[s]))}.` });
  if (styleArea) {
    const [style] = Object.entries(CLUSTERS[styleArea.clusterId].weights.style)
      .filter(([id, w]) => w * (input.values.style[id] ?? 0) > 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0] ?? [];
    if (style) reasons.push({ id: `style:${style}`, text: `You like ${STYLE_LABELS[style][input.values.style[style] > 0 ? 0 : 1]}, which suits this kind of work.` });
  }
  if (aligned) reasons.push({ id: `ranked:${aligned}`, text: chosen === 1 ? "The career you chose connects to this direction."
    : `${aligned} of the ${COUNT_WORDS[chosen]} careers you chose connect${aligned === 1 ? "s" : ""} to this direction.` });
  // Supporting only: listed after the interview reasons, never on its own.
  const inspired = linked.map((c) => aspired.get(c.clusterId)).find(Boolean);
  if (reasons.length && inspired) {
    reasons.push(inspired.basis.kind === "quality"
      ? { id: `aspiration:${inspired.basis.id}`, text: `What inspires you, ${QUALITIES[inspired.basis.id].label}, connects to this direction too.` }
      : { id: "aspiration:work", text: "The work you have imagined for yourself connects to this direction too." });
  }
  const helped = linked[0] && Object.entries(CLUSTERS[linked[0].clusterId].weights.aptitude)
    .filter(([id]) => (input.values.aptitude[id] ?? 0) > 0).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (reasons.length && helped) reasons.push({ id: `aptitude:${helped}`, text: `You also seemed comfortable with ${DOMAIN_LABELS[helped].toLowerCase()} in the reasoning activity.` });
  return reasons;
}

function mixDescription({ values }, areas) {
  const kinds = [...new Set(Object.keys(INTEREST_KINDS).filter((id) => (values.interest[id] ?? 0) > 0)
    .sort((a, b) => values.interest[b] - values.interest[a]).map((id) => INTEREST_KINDS[id]))].slice(0, 3);
  const hint = areas.filter((c) => c.confidence !== "none").slice(0, 2).map((c) => AREA_LABELS[c.clusterId].toLowerCase());
  const lead = kinds.length > 1 ? `Your responses currently show a mix of ${join(kinds)} interests.`
    : kinds.length ? `Your responses currently show ${kinds[0]} interests, which can lead in more than one direction.`
    : "Your responses currently keep many directions open.";
  const areasLine = hint.length ? ` Areas such as ${hint.join(" or ")} are a good place to start.` : "";
  return `${lead}${areasLine} Explore these directions before making a final stream choice.`;
}
