// Builds the student's report from structured evidence, the five careers they ranked and
// local content. No AI, no network, no hidden scores, and nothing the student typed.
// The same answers and ranking always give the same report.
//
// The dashboard and the PDF are both drawn from the object returned here, so they match.
//   report  = { title, intro: [text], sections, disclaimer }
//   section = { id, title, badge?, intro: [text], chart?, blocks }
//   badge   = { direction, text }
//   chart   = { kind: "donut" | "bars", title, caption, mode, rows: [{ id, label, value, valueText }] }
//             value is 0 to 1 for drawing, or null when there is nothing to draw
//   block   = { heading, label, paragraphs, itemsTitle, items, tags }   // all optional
//   item    = text, or { id, text } where the ID says which evidence it came from
//
// Never included: name, phone, email, city, account ID, family expectations, typed words, or the
// role models a student named. Only the qualities they admire are listed.

import { APTITUDES } from "./vocabulary.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import { QUALITIES } from "./aspirations.mjs";
import { CAREER_CONTENT } from "./career-content.mjs";
import { AREA_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, STRENGTH_LABELS, STYLE_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { CORE_QUESTIONS, PROBES } from "./questions.mjs";
import { answerFingerprint, toEngineInput } from "./profile.mjs";
import { scoreClusters } from "./score-clusters.mjs";
import { isScienceCareer } from "./select-cards.mjs";
import { areaEvidence, buildExploration } from "./exploration.mjs";
import { RANK_COUNT } from "./ranking.mjs";
import { DIRECTION_NAMES, recommendStudyDirection } from "./study-direction.mjs";

const MAX_AREAS = 5;

export const REPORT_TITLE = "Your Curious Minds Career Exploration Report";
export const DISCLAIMER = "This report is designed to help you explore options. Your interests can grow and change over time.";
export const REASONING_NOTE = "This is not an exam result or IQ score. It is one small part of your career exploration.";
export const REASONING_LABELS = Object.freeze({
  quantitative: "Quantitative reasoning",
  logical: "Logical and pattern reasoning",
  verbal: "Verbal reasoning",
  spatial: "Visual and spatial reasoning",
  scientific: "Scientific and analytical reasoning",
  practical: "Practical and technical reasoning",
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

/**
 * rankedIds:    the five career IDs, in the student's order
 * ruledOut:     what the student said no to
 * cardRuledOut: the rule-outs used for the cards, if the student chose to include avoided areas
 *
 * Throws an error with code "INVALID_REPORT_DATA" rather than building a partial report.
 */
export function buildReport({ profile, ruledOut, cardRuledOut, rankedIds } = {}) {
  const invalid = (why) => { throw Object.assign(new Error(`Report data is not valid: ${why}`), { code: "INVALID_REPORT_DATA" }); };
  if (!profile || typeof profile !== "object" || profile.interviewStatus !== "complete") invalid("the conversation is not complete");
  if (!["complete", "partial", "skipped"].includes(profile.aptitude?.status)) invalid("the reasoning activity is missing");
  if (!Array.isArray(rankedIds) || new Set(rankedIds).size !== RANK_COUNT || rankedIds.length !== RANK_COUNT) invalid("five careers are needed");

  const no = ruledOut ?? {};
  const explored = buildExploration(profile, { ruledOut: cardRuledOut ?? no });
  const cards = new Map([...explored.cards, ...explored.more].map((c) => [c.id, c]));
  if (!rankedIds.every((id) => cards.has(id))) invalid("a ranked career was not on a card");

  const seed = answerFingerprint(profile);
  const context = {
    profile, cards, rankedIds,
    input: { ...toEngineInput(profile), seed },
    // As with the cards, the interview alone decides which areas are supported.
    areas: scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).filter((c) =>
      !(no.clusterIds ?? []).includes(c.clusterId) && !(no.science && isScienceArea(c.clusterId))),
    direction: recommendStudyDirection(profile, { ruledOut: no, rankedIds }),
  };
  context.solid = context.areas.filter((c) => c.confidence === "strong" || c.confidence === "moderate");

  return {
    title: REPORT_TITLE,
    intro: [
      "Thank you for taking part. This report brings together what you told us, the reasoning activity and the five careers you chose.",
      "It is guidance for exploration, not a final career decision. Use it to choose what to find out about next.",
    ],
    sections: [summary(context), aboutYou(context), areasToExplore(context), chosenCareers(context), reasoning(context), nextSteps(context)],
    disclaimer: DISCLAIMER,
  };
}

// ---- Study direction summary ----

function summary({ direction }) {
  const { state, badge, primary, alternative, reasons, alternativeReasons, mixText, rejectedScience, segments } = direction;
  const blocks = [];
  if (state !== "mixed") blocks.push({ itemsTitle: "Why this direction", items: reasons });
  if (alternative) {
    blocks.push({
      heading: `Also worth considering: ${DIRECTION_NAMES[alternative]}`,
      paragraphs: ["Your answers also support this direction, so compare both before you decide."],
      items: alternativeReasons,
    });
  }
  if (rejectedScience) blocks.push({ items: [{ id: "rejected:science", text: "You told us Science is not for you, so it is not suggested." }] });
  blocks.push({
    heading: "Before you decide",
    items: [
      "Look through a Class 11 book for each direction you are considering.",
      "Ask students a year or two ahead of you what they enjoy and what they find hard.",
      "Look into diploma and skills courses as well, and compare them with Class 11.",
      "Check subject rules with your school or board. This report does not cover them.",
    ],
  });

  const ranked = [...segments].sort((a, b) => b.share - a.share);
  const level = (s) => (s.share === 0 ? "No clear evidence yet" : s === ranked[0] ? "Most evidence so far" : s.share >= 0.2 ? "Some evidence" : "A little evidence");
  const exploring = state === "mixed";
  return {
    id: "summary", title: "Study Direction Summary",
    ...(badge ? { badge: { direction: DIRECTION_NAMES[primary], text: badge } } : {}),
    intro: exploring ? [mixText]
      : state === "strong" ? ["Several parts of your answers point the same way. It is still worth exploring before you choose."]
      : ["There is real support for this direction, and another option is still worth keeping in mind."],
    chart: {
      kind: "donut", mode: exploring ? "exploring" : "evidence",
      title: "Study-Direction Evidence",
      caption: exploring
        ? "This shows the current evidence, not a final decision. Your answers keep several directions open, so no direction is highlighted yet."
        : "This shows the current evidence from your answers, not a final decision.",
      rows: segments.map((s) => ({ id: s.id, label: DIRECTION_NAMES[s.id], value: exploring ? null : s.share, valueText: exploring ? "Still open" : level(s) })),
    },
    blocks,
  };
}

// ---- What we learned about you ----

const ACTIVITY_IDEAS = {
  making_fixing: "Help build or repair something at school or at home.",
  computing: "Join or start a small computer or coding group at school.",
  maths_puzzles: "Try a puzzle or maths club, or start a weekly puzzle with friends.",
  physical_science: "Take part in a science exhibition or ask to try an extra experiment.",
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

const topInterests = ({ values }) => Object.keys(INTEREST_LABELS).filter((id) => (values.interest[id] ?? 0) > 0)
  .sort((a, b) => values.interest[b] - values.interest[a]);

function aboutYou({ profile, input, solid }) {
  const { values } = input;
  const item = (id, text) => ({ id, text });
  const sorted = (group, labels, test) => Object.keys(labels).filter((id) => test(values[group][id] ?? 0))
    .sort((a, b) => values[group][b] - values[group][a]);
  const groups = [
    ["Interests", [
      ...sorted("interest", INTEREST_LABELS, (v) => v >= 0.5).map((id) => item(`interest:${id}`, first(INTEREST_LABELS[id]))),
      ...sorted("interest", INTEREST_LABELS, (v) => v > 0 && v < 0.5).map((id) => item(`interest:${id}`, `${first(INTEREST_LABELS[id])} (a small hint)`)),
    ]],
    ["Subjects you like", Object.keys(SUBJECT_LABELS).filter((id) => profile.subjects?.[id]?.liking === 1).map((id) => item(`subject:${id}`, SUBJECT_LABELS[id]))],
    ["How you like to work", Object.entries(STYLE_LABELS).filter(([id]) => values.style[id]).map(([id, sides]) => item(`style:${id}`, first(sides[values.style[id] > 0 ? 0 : 1])))],
    ["What matters to you", [
      ...sorted("motivation", MOTIVATION_LABELS, (v) => v > 0).map((id) => item(`motivation:${id}`, first(MOTIVATION_LABELS[id]))),
      ...(profile.lifestyle?.steadyIncomeImportant === true ? [item("lifestyle:income", "A steady income")] : []),
    ]],
    ["What inspires you", [...new Set(input.aspirations.filter((a) => a.influence !== "family").flatMap((a) => a.qualities))]
      .slice(0, 4).map((id) => item(`aspiration:${id}`, first(QUALITIES[id].label)))],
    ["Subjects that take more effort", Object.keys(SUBJECT_LABELS).filter((id) => profile.subjects?.[id]?.confidence === -1).map((id) => item(`effort:${id}`, SUBJECT_LABELS[id]))],
    ["Strengths you described", [...new Set((profile.observedStrengths ?? []).map((s) => s.strength).filter((s) => STRENGTH_LABELS[s]))].map((s) => item(`strength:${s}`, first(STRENGTH_LABELS[s])))],
    ["Activities you may enjoy", topInterests(input).slice(0, 2).map((id) => item(`activity:${id}`, ACTIVITY_IDEAS[id]))],
  ];
  const known = groups.filter(([, items]) => items.length);
  const quiet = groups.slice(0, 4).filter(([, items]) => !items.length).map(([title]) => title.toLowerCase());
  const mixed = (profile.contradictions ?? []).filter((c) => c.status !== "resolved").flatMap((c) => c.traitIds).map((id) => INTEREST_LABELS[id]).filter(Boolean);
  const unsure = unsureTopics(profile);
  const confidence = [
    solid.some((c) => c.confidence === "strong") ? "Several of your answers pointed the same way, so parts of this picture are fairly clear."
      : solid.length ? "There are some good signs in your answers, and the picture is still forming."
      : "Your answers keep many options open. That is common in Class 10, and it is a good reason to explore widely.",
    quiet.length ? `We learned less about ${join(quiet)}, so those parts may change as you explore.` : "",
    unsure.length > 4 ? "You were not sure about many questions, so we have kept our wording careful."
      : unsure.length ? `You were not sure about ${join(unsure)}.` : "",
    mixed.length ? `You had mixed feelings about ${join(mixed)}.` : "",
  ].filter(Boolean);

  return {
    id: "about", title: "What we learned about you",
    intro: ["This comes from the options you chose and the topics you mentioned in our conversation."],
    blocks: [...known.map(([heading, items]) => ({ heading, items })), { heading: "How sure we are", paragraphs: confidence }],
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

// ---- Career areas to explore ----

const AREA_STRENGTH = {
  strong: "Several of your answers point here",
  moderate: "Some good signs",
  early: "A first hint",
  none: "A small sign",
};

function areasToExplore({ areas, solid, input, rankedIds }) {
  const shown = areas.filter((c) => c.fit > 50).slice(0, MAX_AREAS);
  const top = shown[0]?.fit ?? 50;
  const blocks = shown.filter((c) => c.confidence !== "none").slice(0, 3).map(({ clusterId, confidence }) => {
    const e = areaEvidence(clusterId, input);
    const reasons = [e.interests[0], e.subjects[0], e.motives[0], e.curious[0], e.interests[1]].filter(Boolean).slice(0, 3);
    return { heading: AREA_LABELS[clusterId], label: AREA_STRENGTH[confidence], items: reasons.map((text, i) => ({ id: `area:${clusterId}:${i}`, text })) };
  });
  const firstChoice = CAREER_BY_ID.get(rankedIds[0]);
  if (!blocks.some((b) => b.heading === AREA_LABELS[firstChoice.clusterId])) {
    blocks.push({
      heading: "Your own first choice",
      paragraphs: [`You ranked ${firstChoice.title} first, although ${AREA_LABELS[firstChoice.clusterId].toLowerCase()} did not stand out in your other answers. That is worth noticing. Ask yourself what drew you to it.`],
    });
  }
  return {
    id: "areas", title: "Career areas to explore",
    intro: [solid.length
      ? "These areas had the most support in your answers. They are places to look first, not limits on what you can do."
      : "Your answers keep many areas open, so treat these as early hints. Other areas may suit you just as well."],
    chart: {
      kind: "bars", mode: shown.length ? "evidence" : "exploring",
      title: "Career Areas to Explore",
      caption: shown.length
        ? "Longer bars mean more support in your answers so far, compared with your other areas. They are not marks, ranks or chances."
        : "No area stands out yet. Your five chosen careers are a good place to start exploring.",
      rows: shown.map((c) => ({ id: c.clusterId, label: AREA_LABELS[c.clusterId], value: (c.fit - 50) / (top - 50), valueText: AREA_STRENGTH[c.confidence] })),
    },
    blocks,
  };
}

// ---- Your five selected careers ----

function chosenCareers({ cards, rankedIds }) {
  return {
    id: "careers", title: "Your five selected careers",
    intro: ["The order is yours. Each career shows whether your other answers support it."],
    blocks: rankedIds.map((id, i) => {
      const card = cards.get(id);
      const evidence = card.reasons.slice(0, card.evidenceCount);
      const supported = card.reasonsTitle === "Why this may suit you";
      return {
        heading: `${i + 1}. ${card.title}`, label: card.area,
        tags: ["Chosen by you", ...(supported ? ["Supported by your answers"] : []), ...(card.label !== "A career to explore" ? ["Added as an exploration option"] : [])],
        paragraphs: [CAREER_CONTENT[id].description, ...(card.note ? [card.note] : [])],
        itemsTitle: evidence.length ? (supported ? "Why it may fit you" : "What connects it to you") : "Why it was on your cards",
        items: evidence.length ? evidence : card.reasons,
      };
    }),
  };
}

// ---- Career Reasoning Activity Results ----

function reasoning({ profile }) {
  return {
    id: "reasoning", title: "Career Reasoning Activity Results",
    intro: [REASONING_NOTE],
    chart: {
      kind: "bars", mode: "evidence", title: "Reasoning Activity",
      caption: "Each bar shows how many of the questions you answered were correct. Skipped questions do not count against you.",
      rows: APTITUDES.map((id) => {
        const d = profile.aptitude.domains?.[id];
        const limited = !d || d.confidence !== "reasonable";
        return {
          id, label: REASONING_LABELS[id],
          value: limited ? null : d.correct / d.attempted,
          valueText: limited ? "Limited responses in this area" : `${d.correct} of ${d.attempted} answered correctly`,
        };
      }),
    },
    blocks: [],
  };
}

// ---- Next steps ----

function nextSteps({ input, rankedIds, direction }) {
  const [one, two] = rankedIds.map((id) => CAREER_BY_ID.get(id));
  const interest = topInterests(input)[0];
  const named = [direction.primary, direction.alternative].filter(Boolean);
  const article = /^[aeiou]/i.test(one.title) ? "an" : "a";
  return {
    id: "next", title: "Next steps",
    intro: ["Small steps teach you more than big decisions. Pick one to start this week."],
    blocks: [{
      items: [
        `Talk to someone who works as ${article} ${one.title.toLowerCase()}, or in a similar job. Ask what a normal day is like and what they find hard.`,
        `Try a beginner project for ${two.title.toLowerCase()}: ${lowerFirst(CAREER_CONTENT[two.id].tryNow)}`,
        interest ? ACTIVITY_IDEAS[interest] : "Try one school activity you have never done before, just to see how it feels.",
        named.length ? `Look through a Class 11 chapter for ${join(named.map((id) => DIRECTION_NAMES[id]))}, and note what interests you.`
          : "Look through one Class 11 chapter from two different subjects, and note which one you want to keep reading.",
        "Share this report with a parent, teacher or qualified counsellor, and talk about what surprised you.",
      ],
    }],
  };
}

export const itemText = (item) => (typeof item === "string" ? item : item.text);

/** Every piece of text in the report, in reading order. The dashboard and the PDF must both show exactly this. */
export function reportText(report) {
  return [
    report.title, ...[report.intro].flat(),
    ...report.sections.flatMap((s) => [
      s.title, s.badge?.direction, s.badge?.text, ...[s.intro ?? []].flat(),
      ...(s.chart ? [s.chart.title, s.chart.caption, ...s.chart.rows.flatMap((r) => [r.label, r.valueText])] : []),
      ...s.blocks.flatMap((b) => [b.heading, b.label, ...(b.tags ?? []), ...(b.paragraphs ?? []), b.itemsTitle, ...(b.items ?? []).map(itemText)]),
    ]),
    report.disclaimer,
  ].filter(Boolean);
}
