// What the student shared, in plain words, including what is still unclear.
// Contains no scores, careers, streams or recommendations.

import {
  AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, STRENGTH_LABELS, STYLE_LABELS, SUBJECT_LABELS,
} from "./labels.mjs";
import { QUALITIES, describe } from "./aspirations.mjs";

const list = (items) => [...new Set(items)];

const inspiration = (a) => {
  const why = a.qualities.map((id) => QUALITIES[id].label);
  const own = { yes: "you would like similar work", no: "you want a different path" }[a.similarWork];
  return [describe(a), [why.join(", "), own].filter(Boolean).join("; ")].filter(Boolean).join(": ");
};

/** Returns { shared: [{ title, items }], unclear: [sentence] }. */
export function summarise(profile, { answers, outlook, avoid, contradictions, hasFamilyView, excludedAspirations = [] }) {
  const strongest = (traits, labels) => Object.entries(traits)
    .filter(([, t]) => t.value >= 0.5).sort((a, b) => b[1].value - a[1].value).slice(0, 4).map(([id]) => labels[id]);
  const subjects = (test) => Object.entries(profile.subjects).filter(([, s]) => test(s)).map(([id]) => SUBJECT_LABELS[id]);

  const shared = [
    { title: "You seem to enjoy", items: strongest(profile.interests, INTEREST_LABELS) },
    { title: "Subjects you like", items: subjects((s) => s.liking > 0) },
    { title: "Subjects that take more effort", items: subjects((s) => s.confidence < 0) },
    { title: "Strengths you described", items: list(profile.observedStrengths.map((s) => STRENGTH_LABELS[s.strength])) },
    { title: "How you like to work", items: Object.entries(profile.workStyle).filter(([, t]) => t.value !== 0).map(([id, t]) => STYLE_LABELS[id][t.value > 0 ? 0 : 1]) },
    { title: "What matters to you", items: [...strongest(profile.motivations, MOTIVATION_LABELS), ...(profile.lifestyle.steadyIncomeImportant ? ["a steady income"] : [])] },
    { title: "Who or what inspires you", items: profile.aspirations.filter((a) => a.influence !== "family").map(inspiration) },
    { title: "Work you are curious about", items: profile.statedAspirations.filter((a) => a.source === "own_choice").map((a) => a.label) },
    { title: "What you would rather avoid", items: [...avoid.map((id) => AREA_LABELS[id]), ...profile.constraints.avoidConditions.map((id) => CONDITION_LABELS[id])] },
  ].filter((s) => s.items.length);

  const topics = (quality) => list(answers.filter((a) => quality.includes(a.quality)
    && !answers.some((b) => b !== a && b.answersAs === a.answersAs && b.quality === "useful")).map((a) => a.topic));
  const unsure = topics(["unsure", "vague"]);
  const unmatched = topics(["not_understood"]);
  const mixed = contradictions.filter((c) => c.status !== "resolved").map((c) => INTEREST_LABELS[c.trait]);

  const unclear = [
    unsure.length && `You were not sure about: ${unsure.join(", ")}. That is completely fine.`,
    mixed.length && `You had mixed feelings about ${mixed.join(", ")}.`,
    unmatched.length && `I could not fully understand your own words about: ${unmatched.join(", ")}. I have not guessed.`,
    hasFamilyView && "You mentioned what your family has in mind. I have kept that apart from your own interests.",
    excludedAspirations.length && `You mentioned ${excludedAspirations.join(" and ")}, and also said no to that kind of work or something it depends on. I have followed the no. You can change either answer.`,
    outlook === "not_clear" && "Your future plan is still open, and there is no rush to decide.",
    !strongest(profile.interests, INTEREST_LABELS).length && "Your main interests are not clear to me yet, so we should keep exploring.",
  ].filter(Boolean);
  if (!unclear.length) unclear.push("This is only one conversation, so it cannot show everything about you.");
  return { shared, unclear };
}
