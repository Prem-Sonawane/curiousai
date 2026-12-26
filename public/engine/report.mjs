// Builds the student's Career Intelligence Report from structured evidence and local content. No
// AI, no network, no hidden scores, and nothing the student typed. The same answers and choices
// always give the same report.
//
// The screen and the PDF are both drawn from the object returned here, so they match:
//   report  = { brand, title, intro, disclaimer, pages: [page] }
//   page    = { title, sections: [section] }
//   section = { kind, id, title, ... } with kind one of:
//     "groups"  { intro, groups: [{ label, items: [item] }] }
//     "verdict" the one recommended stream (stream-decision.mjs)
//     "charts"  { charts: [donut, radar, bars] }      "aptitude" the reasoning activity
//     "careers" { chosen, aligned, explore }          "steps"    { intro, items: [{ title, text }] }
//   item    = { id, text }: the ID says which evidence the sentence came from
// reportText() lists every field that is shown, in reading order.
//
// The ten parts: student overview, final stream recommendation, why this stream, subject
// combination, career cards, exploration insights, degree and eligibility roadmap, skills,
// alternatives and next steps.
//
// Never included: name, phone, email, city, account ID, family expectations or typed words. A role
// model appears only if they are a public figure on the fixed list in aspirations.mjs.

import { APTITUDES } from "./vocabulary.mjs";
import { CLUSTERS } from "./taxonomy.mjs";
import { QUALITIES, clarityOf, describe } from "./aspirations.mjs";
import { AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, STRENGTH_LABELS, STYLE_LABELS } from "./labels.mjs";
import { answerFingerprint, minimumAnswers, toEngineInput } from "./profile.mjs";
import { scoreClusters } from "./score-clusters.mjs";
import { EXPLORING_BELOW, LEANING_FROM } from "./score-streams.mjs";
import { isScienceCareer } from "./select-cards.mjs";
import { CLASS12_SUBJECTS, STREAM_LABELS } from "./pathways.mjs";
import { LIBRARY_BY_ID, PICK_COUNT, streamAccess } from "./career-library.mjs";
import { analysePicks, matchCareers } from "./career-match.mjs";
import { decideStream } from "./stream-decision.mjs";
import { MATCH_LABELS, matchText } from "./library-cards.mjs";
import { condense, localOutlook, validateOutlook } from "./career-outlook.mjs";
import { FORM_PLAN } from "./aptitude-items.mjs";

export const REPORT_TITLE = "Your Career Intelligence Report";
export const DISCLAIMER = "This report is designed to help you explore options and talk them through with a parent, teacher or counsellor. Degree rules change: always check the current official bulletin and your school's subject list. Your interests can grow and change over time.";
export const REASONING_NOTE = "Based on 10 reasoning questions, one or two of each kind. It is not an IQ test or a measure of your overall ability. Use it as one small supporting signal while exploring careers.";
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
export const CONFIDENCE_BADGES = Object.freeze({ high: "HIGH CONFIDENCE", medium: "MEDIUM CONFIDENCE", low: "LOW CONFIDENCE: DISCUSS FURTHER" });
const CONFIDENCE_MEANING = {
  high: "Your interests, subjects, the work you enjoy and your career choices point the same way.",
  medium: "There is real support for this, and a few things are still worth checking.",
  low: "This is the best-supported stream, but the evidence is thin or close. Use it to start a conversation, not to finish one.",
};

const first = (text) => text[0].toUpperCase() + text.slice(1);
const lowerFirst = (text) => text[0].toLowerCase() + text.slice(1);
const join = (items) => {
  if (items.length < 2) return items[0] ?? "";
  const last = items.some((t) => t.includes(" and ")) ? " as well as " : " and ";
  return `${items.slice(0, -1).join(", ")}${last}${items.at(-1)}`;
};
const item = (id, text) => ({ id, text: first(text) });
const capped = (items, max) => (items.length <= max ? items : [...items.slice(0, max - 1), { id: "more", text: `and ${items.length - max + 1} more` }]);
const isScienceArea = (clusterId) => isScienceCareer({ clusterId, streamTags: [] });
const groups = (list) => list.filter(([, items]) => items.length).map(([label, items]) => ({ label, items }));

/**
 * picks:    the student's own top five library careers, in their order (career-library.mjs IDs).
 *           None to five; the page asks for five before showing the report
 * ruledOut: what the student said no to
 *
 * Throws an error with code "INVALID_REPORT_DATA" rather than building a partial report.
 */
export function buildReport({ profile, ruledOut, picks, outlook } = {}) {
  const invalid = (why) => { throw Object.assign(new Error(`Report data is not valid: ${why}`), { code: "INVALID_REPORT_DATA" }); };
  if (!profile || typeof profile !== "object" || profile.interviewStatus !== "complete") invalid("the conversation is not complete");
  if (!["complete", "partial", "skipped"].includes(profile.aptitude?.status)) invalid("the reasoning activity is missing");
  const chosen = picks ?? [];
  if (!Array.isArray(chosen) || new Set(chosen).size !== chosen.length || chosen.length > PICK_COUNT) invalid("the chosen careers are not a list of up to five");
  if (!chosen.every((id) => LIBRARY_BY_ID.has(id))) invalid("a chosen career is not one of the 20 careers");

  const no = ruledOut ?? {};
  const seed = answerFingerprint(profile);
  const decision = decideStream(profile, { ruledOut: no, picks: chosen });
  const match = matchCareers(profile, { ruledOut: no });
  const context = {
    profile, chosen, no, decision, match,
    input: { ...toEngineInput(profile), seed },
    // As with the cards, the interview alone decides which areas are supported.
    areas: scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).filter((c) => c.fit > 50 && c.confidence !== "none"
      && !(no.clusterIds ?? []).includes(c.clusterId) && !(no.science && isScienceArea(c.clusterId))),
    reasoning: readReasoning(profile.aptitude),
  };

  return {
    brand: "Curious Minds",
    title: REPORT_TITLE,
    intro: "Guidance for exploration, not a final career decision.",
    // Exactly two pages: who the student is and their stream (sections 1 to 4), then their five careers.
    pages: [
      { title: "Your profile and stream recommendation", sections: [overview(context), verdict(context), charts(context), aptitude(context)] },
      { title: "", sections: [careers({ ...context, outlook })] }, // the section heading names this page
    ],
    disclaimer: DISCLAIMER,
  };
}

// ============================ 1. Student overview ============================

const GOAL_TEXT = {
  specific: "You have a career goal in mind.",
  multiple: "You have more than one career idea, and that is a good place to explore from.",
  broad: "You have a broad direction rather than one job, which is very common in Class 10.",
  none: "You have not settled on a career goal yet, so your interests led the way.",
};

function overview({ profile, input, no, chosen, decision }) {
  const { values } = input;
  const sorted = (group, labels) => Object.keys(labels).filter((id) => (values[group][id] ?? 0) > 0).sort((a, b) => values[group][b] - values[group][a]);
  const own = input.aspirations.filter((a) => a.influence !== "family" && clarityOf(a) !== "unclear");
  const allowed = (clusterId) => clusterId && !(no.clusterIds ?? []).includes(clusterId) && !(no.science && isScienceArea(clusterId));
  const goals = [
    ...own.filter((a) => a.type === "profession" && allowed(a.clusterId)).map((a) => item(`aspiration:${a.careerId ?? a.clusterId}`, describe(a))),
    ...input.curiousClusterIds.filter(allowed).map((id) => item(`curious:${id}`, AREA_LABELS[id])),
  ];
  const people = own.filter((a) => a.type !== "profession");
  return {
    kind: "groups", id: "overview", title: "1. Student overview",
    intro: GOAL_TEXT[profile.discovery?.goalStatus ?? "none"],
    groups: groups([
      ["Main interests", sorted("interest", INTEREST_LABELS).slice(0, 3).map((id) => item(`interest:${id}`, `${INTEREST_LABELS[id]}${values.interest[id] < 0.5 ? " (a small hint)" : ""}`))],
      ["Goals and ideas", capped(goals.filter((g, i) => goals.findIndex((x) => x.text === g.text) === i), 2)],
      ["Stream in mind", [item("preference", decision.preference.streams.length
        ? decision.preference.streams.map((s) => (s === "SCIENCE" ? "Science" : STREAM_LABELS[s])).join(" or ") : "Not decided yet")]],
      ["Work style", Object.entries(STYLE_LABELS).filter(([id]) => values.style[id]).map(([id, sides]) => item(`style:${id}`, sides[values.style[id] > 0 ? 0 : 1])).slice(0, 2)],
      ["What matters", [
        ...sorted("motivation", MOTIVATION_LABELS).slice(0, 2).map((id) => item(`motivation:${id}`, MOTIVATION_LABELS[id])),
        ...(profile.lifestyle?.steadyIncomeImportant === true ? [item("lifestyle:income", "a steady income")] : []),
      ].slice(0, 2)],
      // A person is named only if they are a public figure on the fixed list; anyone else is "someone you know".
      ["Inspired by", [
        ...[...new Map(people.map((a) => [a.figureId ?? `${a.type}-${a.field}`, describe(a)])).entries()].map(([id, text]) => item(`aspiration:${id}`, text)).slice(0, 2),
        ...[...new Set(own.flatMap((a) => a.qualities))].slice(0, 2).map((id) => item(`aspiration:${id}`, QUALITIES[id].label)),
      ]],
      ["Strengths", capped([...new Set((profile.observedStrengths ?? []).map((s) => s.strength).filter((s) => STRENGTH_LABELS[s]))].map((s) => item(`strength:${s}`, STRENGTH_LABELS[s])), 3)],
      ["Rather avoid", capped([
        ...input.avoidConditions.map((id) => item(`avoid:${id}`, CONDITION_LABELS[id])),
        ...(no.clusterIds ?? []).filter((id) => AREA_LABELS[id]).map((id) => item(`avoid:${id}`, AREA_LABELS[id])),
        ...(no.science ? [item("rejected:science", "Science")] : []),
      ], 3)],
    ]).slice(0, OVERVIEW_GROUPS), // in order of importance, so page 1 always has room
  };
}
const OVERVIEW_GROUPS = 6;

// ======================= 2. Final stream recommendation =======================

// Compact, so sections 1 to 4 always fit on page 1: lists are capped, never the text size.
const SUBJECT_LINE = { PCM: "Physics, Chemistry, Mathematics and English", PCB: "Physics, Chemistry, Biology and English",
  COMMERCE: "Accountancy, Business Studies, Economics and English", ARTS: "English and three or four of History, Political Science, Psychology, Geography and more" };

// Each point kept to a whole clause of about twenty words, so the box never outgrows page 1.
const short = (list) => list.map((x) => ({ ...x, text: condense(x.text, 18, 125) }));

function verdict({ decision }) {
  const d = decision;
  const alternative = d.alternatives[0];
  return {
    kind: "verdict", id: "verdict", title: "2. Your recommended stream",
    stream: d.primary, direction: d.label, confidence: d.confidence, badge: CONFIDENCE_BADGES[d.confidence],
    meaning: CONFIDENCE_MEANING[d.confidence],
    subjects: `Usually studies ${SUBJECT_LINE[d.primary]}.`,
    preference: d.preference.text,
    also: alternative ? `Also worth considering: ${alternative.label}.` : "",
    reasonsTitle: "Why this was chosen",
    reasons: short((d.supporting.length ? d.supporting : [{ id: "thin", text: "Your answers gave only a little evidence, so this is the best-supported option rather than a clear match." }]).slice(0, 3)),
    cautionsTitle: "Keep in mind",
    // The most important things first: the stream's trade-off, then anything it does not open or the student said.
    cautions: short([...(d.tradeOff ? [{ id: `tradeoff:${d.decidedBy}`, text: d.tradeOff }] : []), ...d.against, ...d.limitations.map((text, i) => ({ id: `limit:${i}`, text }))].slice(0, 2)),
  };
}

// ======================= Evidence at a glance (charts) =======================

function readReasoning({ domains } = {}) {
  return APTITUDES.map((id) => {
    const { correct = 0, attempted = 0, total = FORM_PLAN[id] } = domains?.[id] ?? {};
    const open = total - attempted;
    const state = attempted === 0 ? "none" : attempted < minimumAnswers(total) ? "few" : "read";
    return { id, correct, attempted, open, total, state, value: attempted ? correct / attempted : null };
  });
}

const aptitude = ({ reasoning }) => ({
  kind: "aptitude", id: "aptitude", title: "4. Aptitude performance",
  legend: ["Correct", "Not correct", "Skipped, not counted"],
  rows: reasoning.map((r) => ({
    ...r, label: REASONING_LABELS[r.id],
    valueText: r.state === "none" ? "Not answered" : `${r.correct}/${r.attempted}`,
    note: r.state === "few" ? `${r.open} skipped, too few to read` : r.state === "read" && r.open ? `${r.open} skipped` : "",
  })),
  note: REASONING_NOTE,
});

const MAX_AREAS = 5;
const AREA_STRENGTH = { strong: "Strong", moderate: "Good", early: "Early hint" };

const charts = (context) => ({ kind: "charts", id: "charts", title: "3. Your evidence at a glance", charts: [interestChart(context), reasoningChart(context), directionChart(context)] });

function interestChart({ areas }) {
  const shown = areas.slice(0, MAX_AREAS);
  const total = shown.reduce((sum, c) => sum + c.fit - 50, 0);
  const names = shown.map((c) => AREA_LABELS[c.clusterId]);
  return {
    id: "interests", kind: "donut", title: "Interest Profile",
    about: "Career areas your answers support. A bigger part means more support, not a percentage.",
    rows: shown.map((c) => ({ id: c.clusterId, label: AREA_LABELS[c.clusterId], value: (c.fit - 50) / total, valueText: AREA_STRENGTH[c.confidence] })),
    reading: !shown.length ? "No career area stands out yet, so everything is still open."
      : shown.length === 1 ? `${names[0]} is the one area that stands out so far.`
      : shown[0].fit - shown[1].fit < 3 ? `${names[0]} and ${lowerFirst(names[1])} have almost equal support.`
      : `${names[0]} has the most support, followed by ${lowerFirst(names[1])}.`,
  };
}

function reasoningChart({ reasoning, areas }) {
  const top = areas[0]?.clusterId;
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
    about: top ? `Your reasoning results. Ringed corners matter most in ${lowerFirst(AREA_LABELS[top])}.`
      : "Your reasoning results. A wider shape means more correct answers.",
    rows: reasoning.map((r) => ({ id: r.id, label: REASONING_SHORT[r.id], value: r.state === "read" ? r.value : null, used: used.includes(r.id) })),
    reading: `${result}${top ? ` Your top area uses ${names(used)} reasoning most; both grow with practice.` : ""}`,
  };
}

function directionChart({ decision: d }) {
  const level = (fit) => (fit >= LEANING_FROM ? "Clear evidence" : fit >= EXPLORING_BELOW ? "Some evidence" : fit > 50 ? "A little evidence" : "No clear evidence yet");
  const shown = d.comparison.filter((c) => !c.excluded);
  const top = [...shown].sort((a, b) => b.fit - a.fit)[0];
  const reading = top.stream !== d.primary && d.unpointed.includes(top.stream) ? `${STREAM_LABELS[top.stream]} scores slightly higher overall, but nothing you said points to it in particular, so ${d.label} was chosen.`
    : top.stream !== d.primary ? `${STREAM_LABELS[top.stream]} has slightly more evidence overall, but the two were close, so ${d.label} was chosen after comparing your subjects, goals and the work you enjoy.`
    : d.confidence === "high" ? `${d.label} is clearly ahead of the other streams.`
    : `${d.label} leads, but not every part of your answers confirms it yet.`;
  return {
    id: "directions", kind: "bars", title: "Stream Comparison",
    about: "Evidence for each stream from your answers. Not a prediction.",
    rows: shown.map(({ stream, label, fit }) => ({ id: stream, label, value: Math.min(1, Math.max(0, (fit - 50) / 50)), valueText: level(fit), lead: stream === d.primary })),
    reading: `${reading}${d.excluded.PCM === "science_rejected" ? " Science is left out because you said no to it." : ""}`,
  };
}

// ======================= 5. The five careers and their outlook =======================

// What each stream route means for a career, against the recommended stream, in a few words.
function accessLine(careerId, decision) {
  const a = streamAccess(careerId)[decision.primary];
  const need = join(a.missing.map((x) => CLASS12_SUBJECTS[x]));
  return a.status === "open" ? `Open with ${decision.label}`
    : a.status === "check" ? `${decision.label}: depends on the university`
    : a.status === "with_elective" ? `${decision.label}: needs ${need} too`
    : `Not open with ${decision.label}: needs ${need}`;
}
const FIT_WORDS = { aligned: "Fits your answers", explore: "Worth exploring", set_aside: "Set aside for now" };

const CHECKS = { confirmed: "your answers confirm it", suggested: "your interests suggest it", conflicts: "something you said points the other way", not_seen: "your answers did not show this yet" };

function careers({ profile, no, chosen, match, decision, outlook }) {
  // The student's own five. If they chose fewer, the engine's best supported careers fill the
  // remaining places, and are labelled as suggestions, never as their choice.
  const suggested = match.top.filter((id) => !chosen.includes(id)).slice(0, PICK_COUNT - chosen.length);
  const ids = [...chosen, ...suggested];
  const sources = new Set();
  const cards = ids.map((id, i) => {
    const c = LIBRARY_BY_ID.get(id);
    const checked = outlook?.[id] ? validateOutlook(outlook[id], id) : localOutlook(id);
    sources.add(checked.source);
    const entry = match.ranked.find((r) => r.careerId === id);
    return {
      id, place: i + 1, title: c.title, areaId: c.clusterId, area: AREA_LABELS[c.clusterId],
      choice: chosen.includes(id) ? `Your choice ${i + 1}` : "Suggested by your answers",
      fit: `${FIT_WORDS[entry.status]} · ${accessLine(id, decision)}`,
      ...checked.value,
    };
  });
  // Careers the engine found in the student's answers that they did not choose, kept apart.
  const alsoMatching = match.top.filter((id) => !ids.includes(id) && match.ranked.find((r) => r.careerId === id).status === "aligned").slice(0, 3)
    .map((id) => ({ id, title: LIBRARY_BY_ID.get(id).title, text: matchText(match.ranked.find((r) => r.careerId === id)).reasons[0]?.text ?? "" }));
  const ai = sources.has("ai") || sources.has("mixed");
  // What the student's own five have in common, checked against what they said. Never used to score.
  const common = chosen.length >= 3 ? analysePicks(profile, chosen, { ruledOut: no }).patterns.filter((p) => p.kind === "task").slice(0, 3)
    .map((p) => ({ id: `pattern:${p.id}`, text: `${p.count} of your ${chosen.length} involve ${p.label}: ${CHECKS[p.check]}.` })) : [];
  return {
    kind: "outlook", id: "careers", title: "5. Career cards selected: your future opportunities",
    intro: chosen.length ? "The five careers you chose, in your order, with where each can lead." : "Careers your answers point to, with where each can lead.",
    cards,
    commonTitle: common.length ? `What your ${chosen.length === 5 ? "five" : "choices"} have in common` : "",
    common,
    alsoTitle: alsoMatching.length ? "Also matching your answers" : "",
    also: alsoMatching,
    note: ai
      ? "Career outlooks were written with the help of AI from general trends and checked by our rules. They are not forecasts: check current information and talk to people in the field."
      : "Career outlooks give general information, not forecasts. Check current information and talk to people in the field.",
  };
}


/** Every piece of text in the report, in reading order. The screen and the PDF must both show exactly this. */
export function reportText(report) {
  const out = [report.brand, report.title, report.intro];
  const items = (list) => list.map((i) => i.text);
  for (const page of report.pages) {
    out.push(page.title);
    for (const s of page.sections) {
      if (s.kind === "groups") out.push(s.title, s.intro, ...s.groups.flatMap((g) => [g.label, ...items(g.items)]));
      if (s.kind === "verdict") out.push(s.title, s.direction, s.badge, s.subjects, s.meaning, s.preference, s.also,
        s.reasonsTitle, ...items(s.reasons), ...(s.cautions.length ? [s.cautionsTitle, ...items(s.cautions)] : []));
      if (s.kind === "charts") out.push(s.title, ...s.charts.flatMap((c) => [c.title, c.about, ...c.rows.flatMap((r) => [r.label, r.valueText]), c.reading]));
      if (s.kind === "aptitude") out.push(s.title, ...s.legend, ...s.rows.flatMap((r) => [r.label, r.valueText, r.note]), s.note);
      if (s.kind === "outlook") out.push(s.title, s.intro, ...s.cards.flatMap(cardText).flatMap(splitLabel),
        ...(s.common.length ? [s.commonTitle, ...items(s.common)] : []),
        ...(s.also.length ? [s.alsoTitle, ...s.also.flatMap((x) => splitLabel(alsoLine(x)))] : []), s.note);
    }
  }
  out.push(report.disclaimer);
  return out.filter(Boolean);
}

/**
 * The lines of one career card, in reading order. A { label, text } line is drawn with its label in
 * bold, on screen and in the PDF. Labels are structure, never found by searching the text.
 */
export const cardText = (c) => [
  `${c.choice} · ${c.area}`, c.title, c.fit, c.overview,
  { label: "Future opportunities", text: c.opportunities.join(" · ") },
  { label: "Career scope", text: `${c.india} ${c.international} Industries: ${c.industries.join(", ")}.` },
  { label: "Skills to develop", text: c.skills.join(" · ") },
  { label: "Career outlook", text: `${c.outlook} Who may enjoy it: ${c.whoMayEnjoy}` },
];

/** A line as its drawn parts: a plain line, or a bold label (with its colon) and its text. */
export const splitLabel = (line) => (typeof line === "string" ? [line] : [`${line.label}:`, line.text]);
/** A career the engine found that the student did not choose, as one labelled line. */
export const alsoLine = (x) => (x.text ? { label: x.title, text: x.text } : x.title);
