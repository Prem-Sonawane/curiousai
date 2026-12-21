// Builds the student's two-page report from structured evidence and local content. No AI, no
// network, no hidden scores, and nothing the student typed. The same answers and choices always
// give the same report.
//
// The screen and the PDF are both drawn from the object returned here, so they match.
//   report = { brand, title, intro, disclaimer, pages: [first, second] }
//   first  = { title, verdict, aptitude, charts: [donut, radar, bars] }
//   second = { title, profile, aspirations or null, careers, steps }
//   item   = { id, text }: the ID says which evidence the sentence came from
// reportText() lists every field that is shown, in reading order.
//
// Never included: name, phone, email, city, account ID, family expectations or typed words. A role
// model appears only if they are a public figure on the fixed list in aspirations.mjs.

import { APTITUDES } from "./vocabulary.mjs";
import { CLUSTERS, STREAM_SUBJECT_WEIGHTS } from "./taxonomy.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import { FIGURES, QUALITIES, clarityOf, describe } from "./aspirations.mjs";
import { CAREER_CONTENT } from "./career-content.mjs";
import { AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, STRENGTH_LABELS, STYLE_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { CORE_QUESTIONS, PROBES } from "./questions.mjs";
import { MIN_APTITUDE_ANSWERS, answerFingerprint, toEngineInput } from "./profile.mjs";
import { scoreClusters } from "./score-clusters.mjs";
import { EXPLORING_BELOW, LEANING_FROM } from "./score-streams.mjs";
import { isScienceCareer } from "./select-cards.mjs";
import { areaEvidence, buildExploration } from "./exploration.mjs";
import { RANK_COUNT } from "./ranking.mjs";
import { DIRECTION_NAMES, DIRECTION_RULES, recommendStudyDirection } from "./study-direction.mjs";

export const REPORT_TITLE = "Your Career Intelligence Report";
export const DISCLAIMER = "This report is designed to help you explore options. Your interests can grow and change over time.";
export const REASONING_NOTE = "This activity measures performance on a small set of reasoning questions. It is not an IQ test or a measure of your overall ability. Use it as one supporting signal while exploring careers.";
export const REASONING_LABELS = Object.freeze({
  quantitative: "Quantitative reasoning",
  logical: "Logical and pattern reasoning",
  verbal: "Verbal reasoning",
  spatial: "Visual and spatial reasoning",
  scientific: "Scientific and analytical reasoning",
  practical: "Practical and technical reasoning",
});
// Short names for the corners of the radar.
export const REASONING_SHORT = Object.freeze({
  quantitative: "Quantitative", logical: "Logical", verbal: "Verbal", spatial: "Visual", scientific: "Scientific", practical: "Practical",
});

const first = (text) => text[0].toUpperCase() + text.slice(1);
const lowerFirst = (text) => text[0].toLowerCase() + text.slice(1);
// "A, B and C", or "A, B as well as C" when a name already contains "and".
const join = (items) => {
  if (items.length < 2) return items[0] ?? "";
  const last = items.some((t) => t.includes(" and ")) ? " as well as " : " and ";
  return `${items.slice(0, -1).join(", ")}${last}${items.at(-1)}`;
};
const isScienceArea = (clusterId) => isScienceCareer({ clusterId, streamTags: [] });
const SCIENCE_SUBJECTS = ["physical_science", "biology"];

/**
 * rankedIds:    careers the student chose themselves, in their order. Optional: none to five.
 *               They can strengthen a study direction (study-direction.mjs). Saved careers are
 *               a different list and must never be passed here
 * ruledOut:     what the student said no to
 * cardRuledOut: the rule-outs used for the cards, if the student chose to include avoided areas
 *
 * Throws an error with code "INVALID_REPORT_DATA" rather than building a partial report.
 */
export function buildReport({ profile, ruledOut, cardRuledOut, rankedIds } = {}) {
  const invalid = (why) => { throw Object.assign(new Error(`Report data is not valid: ${why}`), { code: "INVALID_REPORT_DATA" }); };
  if (!profile || typeof profile !== "object" || profile.interviewStatus !== "complete") invalid("the conversation is not complete");
  if (!["complete", "partial", "skipped"].includes(profile.aptitude?.status)) invalid("the reasoning activity is missing");
  const chosen = rankedIds ?? [];
  if (!Array.isArray(chosen) || new Set(chosen).size !== chosen.length || chosen.length > RANK_COUNT) invalid("the chosen careers are not a list of up to five");

  const no = ruledOut ?? {};
  const explored = buildExploration(profile, { ruledOut: cardRuledOut ?? no });
  const shown = new Set([...explored.cards, ...explored.more].map((c) => c.id));
  if (!chosen.every((id) => shown.has(id))) invalid("a chosen career was not on a card");

  const seed = answerFingerprint(profile);
  const context = {
    profile, chosen, no,
    cards: explored.cards,
    input: { ...toEngineInput(profile), seed },
    // As with the cards, the interview alone decides which areas are supported.
    areas: scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).filter((c) => c.fit > 50 && c.confidence !== "none"
      && !(no.clusterIds ?? []).includes(c.clusterId) && !(no.science && isScienceArea(c.clusterId))),
    direction: recommendStudyDirection(profile, { ruledOut: no, rankedIds: chosen }),
    reasoning: readReasoning(profile.aptitude),
  };

  return {
    brand: "Curious Minds",
    title: REPORT_TITLE,
    intro: "Guidance for exploration, not a final career decision.",
    pages: [
      { title: "Study direction and performance", verdict: verdict(context), aptitude: aptitude(context), charts: [interestChart(context), reasoningChart(context), directionChart(context)] },
      { title: "Understanding yourself and exploring careers", profile: personalProfile(context), aspirations: aspirations(context), careers: careers(context), steps: nextSteps(context) },
    ],
    disclaimer: DISCLAIMER,
  };
}

// ================================ Page 1 ================================

// ---- Study direction verdict ----

const USUAL_SUBJECTS = {
  PCM: "Physics, Chemistry and Maths", PCB: "Physics, Chemistry and Biology",
  COMMERCE: "Accountancy, Business Studies and Economics", ARTS: "History, Political Science or Geography",
};
const BADGE_MEANING = {
  strong: "Your interests, subjects, work style and career choices point the same way.",
  moderate: "There is real support for this, but it is not the only possibility yet.",
  unchosen: "There is real support for this. Choosing careers you like from your cards could make it clearer.",
  mixed: "Your answers do not point clearly to one direction yet, and that is fine in Class 10.",
};

// What the student enjoys that connects to a direction, strongest first.
function liked(stream, areaIds, { values }) {
  const best = {};
  for (const area of areaIds) {
    for (const [id, weight] of Object.entries(CLUSTERS[area].weights.interest)) best[id] = Math.max(best[id] ?? 0, weight * (values.interest[id] ?? 0));
  }
  return {
    interests: Object.keys(best).filter((id) => best[id] > 0).sort((a, b) => best[b] - best[a]).slice(0, 2).map((id) => INTEREST_LABELS[id]),
    subjects: Object.keys(STREAM_SUBJECT_WEIGHTS[stream]).filter((id) => (values.subject[id] ?? 0) >= DIRECTION_RULES.likedSubject)
      .sort((a, b) => values.subject[b] - values.subject[a]).slice(0, 2).map((id) => SUBJECT_LABELS[id]),
  };
}

function connection(stream, areaIds, input, verb, name) {
  const { interests, subjects } = liked(stream, areaIds, input);
  const parts = [interests.length && `your interest in ${join(interests)}`, subjects.length && `your liking for ${join(subjects)}`].filter(Boolean);
  return `${first(parts.join(", together with ")) || "What you told us"}${parts.length > 1 ? "," : ""} ${verb} ${name}.`;
}

function verdict({ direction, input, areas, profile, chosen }) {
  const { state, badge, primary, alternative, reasons, alternativeReasons, mixText, rejectedScience } = direction;
  const base = { title: "Your recommended study direction", state, meaning: BADGE_MEANING[state === "moderate" && chosen.length < DIRECTION_RULES.rankedAligned ? "unchosen" : state] };
  const noScience = rejectedScience ? [{ id: "rejected:science", text: "You told us Science is not for you, so it is not suggested." }] : [];

  if (state === "mixed") {
    const noticed = areas.slice(0, 3).map(({ clusterId }) => {
      const e = areaEvidence(clusterId, input);
      return { id: `area:${clusterId}`, text: `${AREA_LABELS[clusterId]}: ${lowerFirst([e.interests[0], e.subjects[0], e.curious[0], e.motives[0]].find(Boolean) ?? "a first hint in your answers.")}` };
    });
    if (!noticed.length) noticed.push({ id: "open", text: unsureTopics(profile).length > 4 ? "You were not sure about many questions, so we have not guessed." : "No career area stands out in your answers so far." });
    return {
      ...base, title: "Your study direction", direction: "Your direction is still open", badge: "STILL EXPLORING", subjects: "",
      summary: mixText, reasonsTitle: "What we noticed", reasons: [...noticed, ...noScience],
      also: { title: "What could make this clearer", text: "Try two of the next steps on page 2, and notice which one you want to go back to. That is useful evidence too." },
    };
  }

  const name = DIRECTION_NAMES[primary];
  const also = alternative && {
    title: `Also worth considering: ${DIRECTION_NAMES[alternative]}`,
    text: [connection(alternative, direction.alternativeAreaIds, input, "also connects with", "this direction"),
      alternativeReasons.find((r) => r.id.startsWith("aptitude:"))?.text, "Compare both before you decide."].filter(Boolean).join(" "),
    reasonIds: alternativeReasons.map((r) => r.id),
  };
  return {
    ...base, direction: name, badge: badge.toUpperCase(), subjects: `Usually includes ${USUAL_SUBJECTS[primary]}`,
    summary: `${connection(primary, direction.areaIds, input, state === "strong" ? "points clearly towards" : "shows a meaningful connection with", name)} This is currently your strongest direction to explore.`,
    reasonsTitle: "Why this matches your answers", reasons: [...reasons, ...noScience].slice(0, 6), also: also || null,
  };
}

// ---- Aptitude performance ----

// state: "read", "few" (too few answers to read anything into) or "none" (nothing answered)
function readReasoning({ domains } = {}) {
  return APTITUDES.map((id) => {
    const { correct = 0, attempted = 0, total = 4 } = domains?.[id] ?? {};
    const open = total - attempted;
    const state = attempted === 0 ? "none" : attempted < MIN_APTITUDE_ANSWERS ? "few" : "read";
    return { id, correct, attempted, open, total, state, value: attempted ? correct / attempted : null };
  });
}

const aptitude = ({ reasoning }) => ({
  title: "Aptitude performance",
  legend: ["Correct", "Not correct", "Skipped, not counted"],
  rows: reasoning.map((r) => ({
    ...r, label: REASONING_LABELS[r.id],
    valueText: r.state === "none" ? "Not answered" : `${r.correct}/${r.attempted}`,
    note: r.state === "few" ? `${r.open} skipped, too few to read` : r.state === "read" && r.open ? `${r.open} skipped` : "",
  })),
  note: REASONING_NOTE,
});

// ---- Three charts. value is 0 to 1 for drawing, or null when there is nothing to draw. ----

const MAX_AREAS = 5;
const AREA_STRENGTH = { strong: "Strong", moderate: "Good", early: "Early hint" };

function interestChart({ areas }) {
  const shown = areas.slice(0, MAX_AREAS);
  const total = shown.reduce((sum, c) => sum + c.fit - 50, 0);
  const names = shown.map((c) => AREA_LABELS[c.clusterId]);
  return {
    id: "interests", kind: "donut", title: "Interest Profile",
    about: "Career areas your answers support. Bigger parts have more support than the others. They are not percentages of your interest.",
    rows: shown.map((c) => ({ id: c.clusterId, label: AREA_LABELS[c.clusterId], value: (c.fit - 50) / total, valueText: AREA_STRENGTH[c.confidence] })),
    reading: !shown.length ? "No career area stands out yet, so everything is still open."
      : shown.length === 1 ? `${names[0]} is the one area that stands out so far.`
      : shown[0].fit - shown[1].fit < 3 ? `${names[0]} and ${lowerFirst(names[1])} have almost equal support.`
      : `${names[0]} has the most support, followed by ${lowerFirst(names[1])}.`,
  };
}

function reasoningChart({ reasoning, areas }) {
  const top = areas[0]?.clusterId;
  // The two kinds of thinking the student's top area uses most, from the engine's own area table.
  const used = top ? Object.entries(CLUSTERS[top].weights.aptitude).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id) : [];
  const read = reasoning.filter((r) => r.state === "read");
  const names = (ids) => join(ids.map((id) => REASONING_SHORT[id].toLowerCase()));
  const high = Math.max(...read.map((r) => r.value));
  const best = read.filter((r) => r.value === high).map((r) => r.id);
  const result = read.length < 3 ? "There were too few answers to draw a full shape, so we read nothing into it."
    : best.length === read.length ? "Your results were similar across the kinds of thinking you answered."
    : best.length > 3 ? "Your results were high and close together in most kinds of thinking."
    : `Your highest results here were in ${names(best)} reasoning.`;
  return {
    id: "reasoning", kind: "radar", title: "Reasoning Profile",
    about: top ? `The shape of your reasoning results. Ringed corners are used most in your top area, ${lowerFirst(AREA_LABELS[top])}.`
      : "The shape of your reasoning results. A wider shape means more correct answers.",
    rows: reasoning.map((r) => ({ id: r.id, label: REASONING_SHORT[r.id], value: r.state === "read" ? r.value : null, used: used.includes(r.id) })),
    reading: `${result}${top ? ` ${AREA_LABELS[top]} often uses ${names(used)} reasoning. Both grow with practice.` : ""}`,
  };
}

function directionChart({ direction: { comparison, primary, alternative, state, rejectedScience } }) {
  const top = [...comparison].sort((a, b) => b.fit - a.fit)[0];
  // "Clear" only for the leading direction and any close to it, so the words agree with the bars.
  const close = (comparison.find((d) => d.id === primary)?.fit ?? Infinity) - DIRECTION_RULES.alternativeWithin;
  const level = (fit) => (fit >= LEANING_FROM && fit >= close ? "Clear evidence" : fit >= EXPLORING_BELOW ? "Some evidence" : fit > 50 ? "A little evidence" : "No clear evidence yet");
  const lead = DIRECTION_NAMES[primary];
  const reading = state === "mixed" ? (top.fit > 50 ? "No direction is clearly ahead and well supported yet, so none is picked." : "No direction has clear evidence yet.")
    : top.id !== primary ? `${DIRECTION_NAMES[top.id]} also scores well, but fewer of your career areas support it, so ${lead} comes first.`
    : alternative ? `${lead} leads, and ${DIRECTION_NAMES[alternative]} is close enough to compare.`
    : state === "strong" ? `${lead} is clearly ahead of the other directions.`
    : `${lead} leads, but not every part of your answers confirms it yet.`;
  return {
    id: "directions", kind: "bars", title: "Study Direction Comparison",
    about: "The evidence in your chat answers for each direction. Reasoning results are not included. It is not a prediction.",
    rows: comparison.map(({ id, fit }) => ({ id, label: DIRECTION_NAMES[id], value: Math.min(1, Math.max(0, (fit - 50) / 50)), valueText: level(fit), lead: id === primary })),
    reading: `${reading}${rejectedScience ? " Science is left out because you said no to it." : ""}`,
  };
}

// ================================ Page 2 ================================

// ---- Personal profile ----

const capped = (items, max) => (items.length <= max ? items : [...items.slice(0, max - 1), { id: "more", text: `and ${items.length - max + 1} more` }]);

function personalProfile({ profile, input, areas, no }) {
  const { values } = input;
  const item = (id, text) => ({ id, text: first(text) });
  const sorted = (group, labels) => Object.keys(labels).filter((id) => (values[group][id] ?? 0) > 0).sort((a, b) => values[group][b] - values[group][a]);
  const groups = [
    ["Your interests", sorted("interest", INTEREST_LABELS).slice(0, 3).map((id) => item(`interest:${id}`, `${INTEREST_LABELS[id]}${values.interest[id] < 0.5 ? " (a small hint)" : ""}`))],
    ["Subjects you enjoy", capped(Object.keys(SUBJECT_LABELS).filter((id) => profile.subjects?.[id]?.liking === 1).map((id) => item(`subject:${id}`, SUBJECT_LABELS[id])), 4)],
    ["Subjects that take more effort", capped(Object.keys(SUBJECT_LABELS).filter((id) => profile.subjects?.[id]?.confidence === -1).map((id) => item(`effort:${id}`, SUBJECT_LABELS[id])), 4)],
    ["Strengths you described", capped([...new Set((profile.observedStrengths ?? []).map((s) => s.strength).filter((s) => STRENGTH_LABELS[s]))].map((s) => item(`strength:${s}`, STRENGTH_LABELS[s])), 4)],
    ["How you like to work", Object.entries(STYLE_LABELS).filter(([id]) => values.style[id]).map(([id, sides]) => item(`style:${id}`, sides[values.style[id] > 0 ? 0 : 1]))],
    ["What matters to you", [
      ...sorted("motivation", MOTIVATION_LABELS).slice(0, 3).map((id) => item(`motivation:${id}`, MOTIVATION_LABELS[id])),
      ...(profile.lifestyle?.steadyIncomeImportant === true ? [item("lifestyle:income", "a steady income")] : []),
    ]],
    ["Work you are curious about", capped(input.curiousClusterIds.filter((id) => !(no.clusterIds ?? []).includes(id) && !(no.science && isScienceArea(id))).map((id) => item(`curious:${id}`, AREA_LABELS[id])), 3)],
    ["What you would rather avoid", capped([
      ...input.avoidConditions.map((id) => item(`avoid:${id}`, CONDITION_LABELS[id])),
      ...(no.clusterIds ?? []).filter((id) => AREA_LABELS[id]).map((id) => item(`avoid:${id}`, AREA_LABELS[id])),
    ], 4)],
  ];
  const mixed = (profile.contradictions ?? []).filter((c) => c.status !== "resolved").flatMap((c) => c.traitIds).map((id) => INTEREST_LABELS[id]).filter(Boolean);
  const unsure = unsureTopics(profile);
  const sure = areas.some((c) => c.confidence === "strong") ? "Several of your answers point the same way, so parts of this picture are fairly clear."
    : areas.some((c) => c.confidence === "moderate") ? "There are good signs in your answers, and the picture is still forming."
    : "Your answers keep many options open, which is common in Class 10.";
  const less = mixed.length ? `You had mixed feelings about ${join(mixed.slice(0, 2))}.`
    : unsure.length > 2 ? "You were unsure about several questions, so treat this as a first sketch."
    : unsure.length ? `You were not sure about ${join(unsure)}.` : "";
  return {
    title: "Your personal profile", intro: [sure, less].filter(Boolean).join(" "),
    groups: groups.filter(([, items]) => items.length).map(([label, items]) => ({ label, items })),
  };
}

const TOPICS = Object.fromEntries([...CORE_QUESTIONS, ...PROBES].map((q) => [q.id, q.topic]));
function unsureTopics({ answerIds = [] }) {
  return [...new Set(answerIds.flatMap((id) => {
    const [question, quality] = id.split(".");
    const clarified = answerIds.some((x) => x.startsWith(`FU-CLARIFY-${question}.`) && !/\.(unsure|vague|not_understood)$/.test(x));
    if (question === "Q12") return []; // having no role model is not a gap
    return ["unsure", "vague", "not_understood"].includes(quality) && TOPICS[question] && !clarified ? [TOPICS[question]] : [];
  }))];
}

// ---- Aspirations: null if the student skipped the question or nothing clear came of it ----

function aspirations({ input, no }) {
  const own = input.aspirations.filter((a) => a.influence !== "family" && clarityOf(a) !== "unclear");
  const allowed = (clusterId) => clusterId && !(no.clusterIds ?? []).includes(clusterId) && !(no.science && isScienceArea(clusterId));
  const people = own.filter((a) => a.type !== "profession");
  const list = (pairs, max) => capped([...new Map(pairs).entries()].map(([id, text]) => ({ id: `aspiration:${id}`, text: first(text) })), max);
  const groups = [
    ["Who inspires you", list(people.map((a) => [a.figureId ?? `${a.type}-${a.field}`, describe(a)]), 4)],
    ["What you admire", list(own.flatMap((a) => a.qualities).map((id) => [id, QUALITIES[id].label]), 5)],
    ["Work you would like to explore", list([
      ...own.filter((a) => a.type === "profession" && allowed(a.clusterId)).map((a) => [a.careerId ?? a.clusterId, describe(a)]),
      ...people.filter((a) => a.similarWork === "yes" && allowed(a.field)).map((a) => [a.field, AREA_LABELS[a.field]]),
      ...own.flatMap((a) => a.activities).map((id) => [id, INTEREST_LABELS[id]]),
    ], 4)],
  ].filter(([, items]) => items.length).map(([label, items]) => ({ label, items }));
  if (!groups.length) return null;
  return {
    title: "Your aspirations", groups,
    note: people.length ? "Admiring someone does not mean you want their job, so we count only what you admire and any work you named yourself."
      : "What you imagine for yourself helps us choose careers to show you. It does not decide your study direction.",
  };
}

// ---- The six careers ----

function careers({ cards, chosen }) {
  return {
    title: "Your career discoveries",
    intro: "Six careers to explore, in no special order. The bold line says why each one is here.",
    choices: chosen.length ? `${chosen.length > 1 ? "The careers you chose, in your order" : "The career you chose"}: ${chosen.map((id) => CAREER_BY_ID.get(id).title).join(", ")}.` : "",
    cards: cards.map(({ id, title, area, areaId, summary, reason, note }) => ({ id, title, area, areaId, summary, reason, note })),
  };
}

// ---- Next steps ----

const ACTIVITY_IDEAS = {
  making_fixing: "Help build or repair something at school or at home.",
  computing: "Join or start a small computer or coding group at school.",
  maths_puzzles: "Try a puzzle or maths club, or start a weekly puzzle with friends.",
  physical_science: "Take part in a science exhibition, or ask to try an extra experiment.",
  living_world: "Help with a school garden, or keep notes on plants and animals nearby.",
  health_care: "Join a first-aid session or a health awareness activity.",
  visual_design: "Offer to design a poster or display for a school event.",
  stories_media: "Write for the school magazine, or join a drama or film activity.",
  people_society: "Join a community service activity, and notice what people need.",
  debate_fairness: "Take part in a debate or student council discussion.",
  money_trade: "Help run a stall, and keep a record of costs and sales.",
  organising_leading: "Volunteer to help organise a school event.",
  sport_movement: "Help coach or organise a game for younger students.",
};
const CHAPTERS = { PCM: "Physics or Maths", PCB: "Biology", COMMERCE: "Business Studies or Economics", ARTS: "History or Political Science" };

function nextSteps({ input, areas, cards, chosen, direction, no }) {
  const { primary, alternative } = direction;
  const { values } = input;

  // What the student chose comes first, then the cards from their best supported areas.
  const place = (card) => { const i = areas.findIndex((c) => c.clusterId === card.areaId); return i < 0 ? areas.length : i; };
  const ids = [...new Set([...chosen, ...[...cards].sort((a, b) => place(a) - place(b)).map((c) => c.id)])];
  const one = CAREER_BY_ID.get(ids[0]);
  const two = CAREER_BY_ID.get((chosen.length > 1 ? undefined : ids.slice(1).find((id) => CAREER_BY_ID.get(id).clusterId !== one.clusterId)) ?? ids[1]);
  const as = ({ title }) => `${/^[aeiou]/i.test(title) ? "an" : "a"} ${title.toLowerCase()}`;

  const subjects = Object.keys(SUBJECT_LABELS).filter((id) => (values.subject[id] ?? 0) > 0 && !(no.science && SCIENCE_SUBJECTS.includes(id)))
    .sort((a, b) => values.subject[b] - values.subject[a]).slice(0, 2).map((id) => SUBJECT_LABELS[id]);
  const read = alternative
    ? ["Compare your two directions", `Read a Class 11 chapter of ${CHAPTERS[primary]}, then one of ${CHAPTERS[alternative]}. Note which you want to keep reading.`]
    : primary ? ["Look inside Class 11", `Read a Class 11 chapter of ${CHAPTERS[primary]}. Note what holds your attention and what feels heavy.`]
    : subjects.length > 1 ? ["Compare two subjects", `Read one Class 11 chapter linked to ${subjects[0]}, and one linked to ${subjects[1]}. Note which you want to keep reading.`]
    : ["Compare two subjects", `Read one Class 11 chapter ${subjects.length ? `linked to ${subjects[0]}, and one ` : ""}from a subject you know little about. Note what surprises you.`];

  const figure = input.aspirations.find((a) => a.figureId && a.influence !== "family");
  const interest = Object.keys(INTEREST_LABELS).filter((id) => (values.interest[id] ?? 0) > 0).sort((a, b) => values.interest[b] - values.interest[a])[0];
  const last = figure ? ["Learn from your role model", `Find an interview with ${FIGURES[figure.figureId].label}. Note which parts of the daily work appeal to you, not only the success.`]
    : interest ? ["Join in at school", ACTIVITY_IDEAS[interest]]
    : ["Try something new", "Try one school activity you have never done before, just to see how it feels."];

  return {
    title: "Your next steps", intro: "Pick one to start this week, and talk about this report with a parent, teacher or counsellor.",
    items: [
      read,
      ["Try a small project", `Test how it feels to be ${as(one)}. ${CAREER_CONTENT[one.id].tryNow}`],
      ["Talk to someone", `Ask ${as(two)}, or someone in a similar job, what a normal day is like and what they find hard.`],
      last,
    ].map(([title, text]) => ({ title, text })),
  };
}

/** Every piece of text in the report, in reading order. The screen and the PDF must both show exactly this. */
export function reportText({ brand, title, intro, disclaimer, pages: [one, two] }) {
  const { verdict: v, aptitude: a } = one;
  const groups = (list) => list.flatMap((g) => [g.label, ...g.items.map((i) => i.text)]);
  return [
    brand, title, intro, one.title,
    v.title, v.direction, v.badge, v.subjects, v.summary, v.meaning, v.reasonsTitle, ...v.reasons.map((r) => r.text), v.also?.title, v.also?.text,
    a.title, ...a.legend, ...a.rows.flatMap((r) => [r.label, r.valueText, r.note]), a.note,
    ...one.charts.flatMap((c) => [c.title, c.about, ...c.rows.flatMap((r) => [r.label, r.valueText]), c.reading]),
    two.title,
    two.profile.title, two.profile.intro, ...groups(two.profile.groups),
    ...(two.aspirations ? [two.aspirations.title, two.aspirations.note, ...groups(two.aspirations.groups)] : []),
    two.careers.title, two.careers.intro, ...two.careers.cards.flatMap((c) => [c.area, c.title, c.summary, c.reason, c.note]), two.careers.choices,
    two.steps.title, two.steps.intro, ...two.steps.items.flatMap((s) => [s.title, s.text]),
    disclaimer,
  ].filter(Boolean);
}
