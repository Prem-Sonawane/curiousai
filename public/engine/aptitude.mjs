// Runs and scores the Career Reasoning Activity. See CAREER_ENGINE_SPEC.md section 4.
// It only adds evidence to a profile. It never names a career or a stream.

import { APTITUDES } from "./vocabulary.mjs";
import { FORM_VERSION, ITEMS } from "./aptitude-items.mjs";
import { aptitudeValue, minimumAnswers } from "./profile.mjs";

export const DOMAIN_LABELS = Object.freeze({
  quantitative: "Working with numbers",
  logical: "Patterns and logic",
  verbal: "Understanding text",
  spatial: "Shapes and space",
  scientific: "Testing ideas and reading results",
  practical: "How things work",
});

/**
 * One student's run through the activity. There is no time limit.
 *   view()       { number, total, item, chosen, isFirst, isLast } or null when finished
 *   choose(id)   picks an option. Picking it again clears it
 *   next()       moves on. A question with no option chosen counts as skipped
 *   back()       returns to the previous question, keeping its answer
 *   results()    can be read at any time, including part-way
 */
export function createActivity({ items = ITEMS } = {}) {
  const answers = new Map(); // item ID -> option ID, or null if skipped
  let index = 0;
  const finished = () => index >= items.length;

  return {
    view() {
      if (finished()) return null;
      const { answer, rationale, review, ...item } = items[index]; // keep the answer out of the display code
      return { number: index + 1, total: items.length, item, chosen: answers.get(item.id) ?? null, isFirst: index === 0, isLast: index === items.length - 1 };
    },
    choose(optionId) {
      if (finished()) return;
      const item = items[index];
      if (!item.options.some((o) => o.id === optionId)) return;
      answers.set(item.id, answers.get(item.id) === optionId ? null : optionId);
    },
    next() {
      if (finished()) return;
      if (!answers.has(items[index].id)) answers.set(items[index].id, null);
      index += 1;
    },
    back() {
      if (index > 0 && !finished()) index -= 1;
    },
    /** "answered", "skipped" or "new" for each question, in order. */
    progress: () => items.map((i) => (!answers.has(i.id) ? "new" : answers.get(i.id) === null ? "skipped" : "answered")),
    results: () => scoreAnswers(answers, { items, complete: finished() }),
  };
}

/** Scores each domain separately. There is deliberately no overall total. */
export function scoreAnswers(answers, { items = ITEMS, complete = true } = {}) {
  const domains = {};
  for (const domain of APTITUDES) {
    const own = items.filter((i) => i.domain === domain);
    const given = own.filter((i) => answers.get(i.id) != null);
    const correct = given.filter((i) => answers.get(i.id) === i.answer).length;
    const enough = own.length > 0 && given.length >= minimumAnswers(own.length);
    domains[domain] = {
      correct,
      attempted: given.length,
      skipped: own.filter((i) => answers.has(i.id) && answers.get(i.id) == null).length,
      total: own.length,
      coverage: own.length ? given.length / own.length : 0,
      // Never higher than "reasonable", and only "indicative" with one or two questions:
      // so few questions cannot measure ability precisely.
      confidence: !enough ? "limited" : own.length >= 4 ? "reasonable" : "indicative",
      band: !enough ? "limited_evidence" : bandFor(correct, own.length),
    };
  }
  return { status: complete ? "complete" : "partial", formVersion: FORM_VERSION, domains };
}

// The first form's bands by correct answers out of 4, and the same idea for one or two questions.
// Neither form can say "strong" from one or two answers.
function bandFor(correct, total) {
  if (total >= 4) return ["not_shown_here", "not_shown_here", "mixed", "comfortable", "strong_here"][correct];
  return correct === total ? "comfortable" : correct === 0 ? "not_shown_here" : "mixed";
}

/** Returns a new profile with these results. Running it again replaces earlier results. */
export function addAptitude(profile, results) {
  const evidence = APTITUDES.flatMap((domain) => {
    const contribution = aptitudeValue(results.domains[domain]);
    if (contribution === undefined) return []; // limited evidence says nothing, good or bad
    return [{
      id: `apt_${domain}`, questionId: "APT", askedAs: "APT", kind: "aptitude", group: "aptitude",
      traitId: domain, contribution, optionId: null, quote: null, extractedBy: "rule", certainty: "tentative",
    }];
  });
  return {
    ...profile,
    aptitude: structuredClone(results),
    evidence: [...(profile.evidence ?? []).filter((e) => e.kind !== "aptitude"), ...evidence],
  };
}

/** Closing words for the student. No scores, ranks or judgements. */
export function feedbackFor(results) {
  const named = (bands) => APTITUDES.filter((d) => bands.includes(results.domains[d].band)).map((d) => DOMAIN_LABELS[d].toLowerCase());
  const comfortable = named(["comfortable", "strong_here"]);
  const limited = named(["limited_evidence"]);
  const others = APTITUDES.length - comfortable.length - limited.length;
  return [
    comfortable.length && `You seemed comfortable with: ${comfortable.join(", ")}.`,
    others > 0 && "Some kinds of question gave a mixed picture. That is common with only one or two questions of each kind.",
    limited.length && `You skipped most of these, so I will not read anything into them: ${limited.join(", ")}.`,
    "This is one small clue next to everything you told me in our chat. It does not decide anything.",
  ].filter(Boolean);
}
