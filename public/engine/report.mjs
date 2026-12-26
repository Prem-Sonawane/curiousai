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
import { MIN_APTITUDE_ANSWERS, answerFingerprint, toEngineInput } from "./profile.mjs";
import { scoreClusters } from "./score-clusters.mjs";
import { EXPLORING_BELOW, LEANING_FROM } from "./score-streams.mjs";
import { isScienceCareer } from "./select-cards.mjs";
import { ACCESS_TEXT, CLASS12_SUBJECTS, COMBINATION_NOTE, DEGREES, STREAM_IDS, STREAM_LABELS, degreeAccess } from "./pathways.mjs";
import { LIBRARY_BY_ID, PICK_COUNT, streamAccess } from "./career-library.mjs";
import { analysePicks, matchCareers, taskProfile } from "./career-match.mjs";
import { decideStream } from "./stream-decision.mjs";
import { MATCH_LABELS, matchText } from "./library-cards.mjs";
import { TASKS } from "./tasks.mjs";
import { DISLIKE_REASONS } from "./discovery.mjs";
import { EXPERIMENTS } from "./questions.mjs";

export const REPORT_TITLE = "Your Career Intelligence Report";
export const DISCLAIMER = "This report is designed to help you explore options and talk them through with a parent, teacher or counsellor. Degree rules change: always check the current official bulletin and your school's subject list. Your interests can grow and change over time.";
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
// A job title inside a sentence: "designer (graphic, product or UX)", never "designer (graphic, product or ux)".
const titled = (title) => lowerFirst(title);
const capped = (items, max) => (items.length <= max ? items : [...items.slice(0, max - 1), { id: "more", text: `and ${items.length - max + 1} more` }]);
const isScienceArea = (clusterId) => isScienceCareer({ clusterId, streamTags: [] });
// What a route is missing, in words. Where each university decides, it is never stated as a rule.
const needsText = ({ status, missing }) => (!missing.length ? ""
  : status === "check" ? ` (some universities need ${join(missing.map((x) => CLASS12_SUBJECTS[x]))} as an extra subject)`
  : ` (needs ${join(missing.map((x) => CLASS12_SUBJECTS[x]))})`);
const groups = (list) => list.filter(([, items]) => items.length).map(([label, items]) => ({ label, items }));

/**
 * picks:    the student's own top five library careers, in their order (career-library.mjs IDs).
 *           None to five; the page asks for five before showing the report
 * ruledOut: what the student said no to
 *
 * Throws an error with code "INVALID_REPORT_DATA" rather than building a partial report.
 */
export function buildReport({ profile, ruledOut, picks } = {}) {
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
    tasks: taskProfile(profile),
    patterns: analysePicks(profile, chosen, { ruledOut: no }),
    // As with the cards, the interview alone decides which areas are supported.
    areas: scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).filter((c) => c.fit > 50 && c.confidence !== "none"
      && !(no.clusterIds ?? []).includes(c.clusterId) && !(no.science && isScienceArea(c.clusterId))),
    reasoning: readReasoning(profile.aptitude),
  };

  return {
    brand: "Curious Minds",
    title: REPORT_TITLE,
    intro: "Guidance for exploration, not a final career decision.",
    pages: [
      { title: "Your stream recommendation", sections: [overview(context), verdict(context), whyStream(context), subjectCombination(context)] },
      { title: "Your evidence and your careers", sections: [charts(context), aptitude(context), careers(context)] },
      { title: "Your roadmap", sections: [insights(context), roadmap(context), skills(context), alternatives(context), nextSteps(context)] },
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
      ["Main interests", sorted("interest", INTEREST_LABELS).slice(0, 4).map((id) => item(`interest:${id}`, `${INTEREST_LABELS[id]}${values.interest[id] < 0.5 ? " (a small hint)" : ""}`))],
      ["Goals and ideas", capped(goals.filter((g, i) => goals.findIndex((x) => x.text === g.text) === i), 4)],
      // A person is named only if they are a public figure on the fixed list; anyone else is "someone you know".
      ["Who inspires you", [...new Map(people.map((a) => [a.figureId ?? `${a.type}-${a.field}`, describe(a)])).entries()].map(([id, text]) => item(`aspiration:${id}`, text)).slice(0, 3)],
      ["What you admire", [...new Set(own.flatMap((a) => a.qualities))].slice(0, 4).map((id) => item(`aspiration:${id}`, QUALITIES[id].label))],
      ["Your five chosen careers", chosen.map((id) => item(`pick:${id}`, LIBRARY_BY_ID.get(id).title))],
      ["Stream you were thinking about", [item("preference", decision.preference.streams.length
        ? decision.preference.streams.map((s) => (s === "SCIENCE" ? "Science" : STREAM_LABELS[s])).join(" or ") : "Not decided yet")]],
      ["How you like to work", Object.entries(STYLE_LABELS).filter(([id]) => values.style[id]).map(([id, sides]) => item(`style:${id}`, sides[values.style[id] > 0 ? 0 : 1]))],
      ["What matters to you", [
        ...sorted("motivation", MOTIVATION_LABELS).slice(0, 3).map((id) => item(`motivation:${id}`, MOTIVATION_LABELS[id])),
        ...(profile.lifestyle?.steadyIncomeImportant === true ? [item("lifestyle:income", "a steady income")] : []),
      ]],
      ["Strengths you described", capped([...new Set((profile.observedStrengths ?? []).map((s) => s.strength).filter((s) => STRENGTH_LABELS[s]))].map((s) => item(`strength:${s}`, STRENGTH_LABELS[s])), 4)],
      ["What you would rather avoid", capped([
        ...input.avoidConditions.map((id) => item(`avoid:${id}`, CONDITION_LABELS[id])),
        ...(no.clusterIds ?? []).filter((id) => AREA_LABELS[id]).map((id) => item(`avoid:${id}`, AREA_LABELS[id])),
        ...(no.science ? [item("rejected:science", "Science")] : []),
      ], 4)],
    ]),
  };
}

// ======================= 2. Final stream recommendation =======================

function verdict({ decision }) {
  const d = decision;
  return {
    kind: "verdict", id: "verdict", title: "2. Your recommended stream",
    stream: d.primary, direction: d.label, confidence: d.confidence, badge: CONFIDENCE_BADGES[d.confidence],
    meaning: CONFIDENCE_MEANING[d.confidence],
    summary: `Based on everything you shared, ${d.label} is the stream that fits you best right now.`,
    reasonsTitle: "Why this was chosen",
    reasons: d.supporting.length ? d.supporting : [{ id: "thin", text: "Your answers gave only a little evidence, so this is the best-supported option rather than a clear match." }],
    cautionsTitle: "Things to keep in mind",
    cautions: [...d.against, ...(d.tradeOff ? [{ id: `tradeoff:${d.decidedBy}`, text: d.tradeOff }] : [])].slice(0, 5),
    preference: d.preference.text,
    limitationsTitle: "What we could not be sure about",
    limitations: d.limitations.map((text, i) => ({ id: `limit:${i}`, text })),
  };
}

// ============================ 3. Why this stream? ============================

function whyStream({ decision, input, tasks, areas, profile, chosen }) {
  const d = decision, stream = d.primary;
  const linked = areas.filter((c) => CLUSTERS[c.clusterId].streams[stream] >= 0.6).slice(0, 2);
  const interests = [...new Set(linked.flatMap((c) => Object.keys(CLUSTERS[c.clusterId].weights.interest).filter((id) => (input.values.interest[id] ?? 0) > 0)))];
  const goals = d.goals.filter((g) => g.status !== "closed");
  const closed = d.goals.filter((g) => g.status === "closed");
  const work = tasks.liked.filter((t) => TASKS[t].clusters.some((c) => CLUSTERS[c].streams[stream] >= 0.6));
  const s = d.subjects;
  const future = profile.discovery?.future?.industries?.filter((id) => CLUSTERS[id]?.streams[stream] >= 0.6) ?? [];
  const pathways = Object.values(DEGREES).filter((x) => !x.anyStream && degreeAccess(x.id, stream).status === "open").map((x) => x.name);
  const rows = [
    ["Career goals", goals.length ? [item(`goals:${goals.map((g) => g.careerId).join("+")}`, `It keeps ${join(goals.map((g) => titled(g.title)))} open${goals.some((g) => g.status !== "open") ? ", some only with an extra subject or depending on the university" : ""}.`)]
      : chosen.length ? [item("goals:none", "None of the careers you named or chose needs this stream in particular.")] : [item("goals:none", "You have not settled on a goal, so this rests on your interests and subjects.")]],
    ["Interests", interests.length ? [item(`interests:${interests.join("+")}`, `Your interest in ${join(interests.slice(0, 3).map((id) => INTEREST_LABELS[id]))} connects with this stream.`)] : []],
    ["Subjects", s.liked.length || s.curious.length ? [item("subjects:liked", `You would enjoy ${join([...s.liked, ...s.curious].slice(0, 4))}.`)] : [item("subjects:none", "You did not say much about Class 11 subjects, so check the list below.")]],
    ["The work you enjoy", work.length ? [item(`tasks:${work.join("+")}`, `You enjoy ${join(work.slice(0, 3).map((t) => TASKS[t].label))}.`)] : []],
    ["Your future self", future.length ? [item(`future:${future.join("+")}`, `The working life you pictured, in ${join(future.map((id) => AREA_LABELS[id].toLowerCase()))}, fits this stream.`)] : []],
    ["Pathways it keeps open", pathways.length ? [item(`pathways:${stream}`, `Degrees such as ${join(pathways.slice(0, 4))}, besides the many degrees open to every stream.`)] : [item(`pathways:${stream}`, "Most degrees in business, law, humanities, design and the social sciences, which are open to every stream.")]],
    ["Not open with this stream", closed.map((g) => item(`closed:${g.careerId}`, `${g.title} needs ${join(g.missing.map((x) => CLASS12_SUBJECTS[x]))}.`))],
  ];
  return { kind: "groups", id: "why", title: "3. Why this stream?", intro: `How ${d.label} connects with your goals, interests, subjects and the work you enjoy.`, groups: groups(rows) };
}

// ========================== 4. Subject combination ==========================

function subjectCombination({ decision }) {
  const s = decision.subjects;
  return {
    kind: "groups", id: "subjects", title: "4. Subject combination",
    intro: COMBINATION_NOTE,
    groups: groups([
      ["Core subjects", s.core.map((x) => item(`core:${x}`, x))],
      ["Choose three or four from", s.chooseFrom.map((x) => item(`choose:${x}`, x))],
      ["Optional, if your school offers them", s.optional.map((x) => item(`optional:${x}`, x))],
      ["You said you would enjoy", s.liked.map((x) => item(`liked:${x}`, x))],
      ["You are curious about", s.curious.map((x) => item(`curious:${x}`, x))],
      ["Feels hard right now", s.difficult.map((x) => item(`difficult:${x}`, x))],
      ["You said is not for you", s.avoided.map((x) => item(`avoided:${x}`, x))],
      ...(decision.pcmbNote ? [["Keeping both Science routes", [item("pcmb", decision.pcmbNote)]]] : []),
    ]),
  };
}

// ======================= Evidence at a glance (charts) =======================

function readReasoning({ domains } = {}) {
  return APTITUDES.map((id) => {
    const { correct = 0, attempted = 0, total = 4 } = domains?.[id] ?? {};
    const open = total - attempted;
    const state = attempted === 0 ? "none" : attempted < MIN_APTITUDE_ANSWERS ? "few" : "read";
    return { id, correct, attempted, open, total, state, value: attempted ? correct / attempted : null };
  });
}

const aptitude = ({ reasoning }) => ({
  kind: "aptitude", id: "aptitude", title: "Aptitude performance",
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

const charts = (context) => ({ kind: "charts", id: "charts", title: "Your evidence at a glance", charts: [interestChart(context), reasoningChart(context), directionChart(context)] });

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
    about: "The evidence in your chat answers for each stream. Reasoning results are included. It is not a prediction.",
    rows: shown.map(({ stream, label, fit }) => ({ id: stream, label, value: Math.min(1, Math.max(0, (fit - 50) / 50)), valueText: level(fit), lead: stream === d.primary })),
    reading: `${reading}${d.excluded.PCM === "science_rejected" ? " Science is left out because you said no to it." : ""}`,
  };
}

// ============================== 5. Career cards ==============================

function careers({ chosen, match, decision }) {
  const entry = (id) => match.ranked.find((r) => r.careerId === id);
  const streamLine = (id) => {
    const access = streamAccess(id);
    const here = access[decision.primary];
    // A stream that needs an extra subject says which one, so it never looks as open as the rest.
    const open = STREAM_IDS.filter((s) => access[s].status !== "closed").map((s) => (access[s].status === "with_elective"
      ? `${STREAM_LABELS[s]} with ${join(access[s].missing.map((x) => CLASS12_SUBJECTS[x]))} as an extra subject` : STREAM_LABELS[s]));
    const via = open.length === STREAM_IDS.length && STREAM_IDS.every((s) => access[s].status !== "with_elective") ? "Open to every stream" : `Streams that can lead here: ${join(open)}`;
    return `${ACCESS_TEXT[here.status]}${needsText(here)}. ${via}.`;
  };
  const card = (id) => {
    const c = LIBRARY_BY_ID.get(id), e = entry(id), text = matchText(e);
    return {
      id, title: c.title, areaId: c.clusterId, area: AREA_LABELS[c.clusterId], summary: c.description,
      status: e.status, statusLabel: MATCH_LABELS[e.status],
      reasons: text.reasons, mismatches: text.mismatches,
      interests: c.interests.filter((i) => e.interests.includes(i)).map((i) => INTEREST_LABELS[i]),
      tasks: c.tasks.map((t) => TASKS[t].label),
      degrees: c.degrees.map((d) => DEGREES[d].name),
      streams: streamLine(id),
      subjects: c.subjects.map((s) => CLASS12_SUBJECTS[s]),
      skills: [...c.skills],
    };
  };
  const aligned = match.top.filter((id) => entry(id).status === "aligned");
  const explore = [...match.top.filter((id) => !aligned.includes(id)), ...chosen.filter((id) => entry(id).status !== "aligned" && !match.top.includes(id))];
  return {
    kind: "careers", id: "careers", title: "5. Career cards",
    chosenTitle: "Your five chosen careers",
    chosenIntro: chosen.length ? "Your own choices, in your order. They are your aspirations, so we compared them with your answers rather than replacing them." : "You did not choose any careers.",
    chosen: chosen.map((id, i) => ({ id, place: i + 1, title: LIBRARY_BY_ID.get(id).title, areaId: LIBRARY_BY_ID.get(id).clusterId,
      statusLabel: `${MATCH_LABELS[entry(id).status]}. ${streamLine(id)}` })),
    alignedTitle: "Careers most aligned with your answers",
    alignedIntro: aligned.length ? "Chosen by the engine from your answers, not from the careers you picked." : "None of the 20 careers is clearly supported by your answers yet, so here are the closest ones to explore.",
    aligned: (aligned.length ? aligned : explore.slice(0, 3)).map(card),
    exploreTitle: "Worth exploring further",
    explore: (aligned.length ? explore : explore.slice(3)).slice(0, 5).map((id) => ({ id, title: LIBRARY_BY_ID.get(id).title, statusLabel: MATCH_LABELS[entry(id).status], text: (matchText(entry(id)).mismatches[0] ?? matchText(entry(id)).reasons[0]).text })),
  };
}

// ========================= 6. Career exploration insights =========================

const VIEW_WORDS = { like: "would enjoy", curious: "are curious about", willing: "would be willing to take", difficult: "find hard right now", dislike: "would rather not take" };
const SIGNALS = { supports: "you enjoyed it", against: "you did not enjoy it much", unclear: "it was hard to tell how you felt" };
const CHECKS = { confirmed: "your answers confirm it", suggested: "your interests suggest it", conflicts: "this conflicts with something you said", not_seen: "your answers did not show this yet" };

function insights({ profile, tasks, patterns }) {
  const d = profile.discovery ?? {};
  const stated = [
    ...(tasks.liked.length ? [item("tasks:liked", `You said you enjoy ${join(tasks.liked.map((t) => TASKS[t].label))}.`)] : []),
    ...(tasks.disliked.length ? [item("tasks:disliked", `You said you do not enjoy ${join(tasks.disliked.map((t) => TASKS[t].label))}.`)] : []),
    ...["like", "curious", "difficult", "dislike"].flatMap((view) => {
      const ids = Object.keys(d.subjects ?? {}).filter((s) => d.subjects[s].views.includes(view));
      return ids.length ? [item(`subjects:${view}`, `Subjects you ${VIEW_WORDS[view]}: ${join(ids.map((s) => CLASS12_SUBJECTS[s]))}.`)] : [];
    }),
    ...(d.subjectNotes ?? []).map((n) => item(`subject_note:${n.subject}`, `${CLASS12_SUBJECTS[n.subject]}: the problem is ${DISLIKE_REASONS[n.reason]}.`)),
    ...(d.future?.impact?.length ? [item("future:impact", `In your future working life, you want to ${join(d.future.impact.map((i) => ({ help_people: "help people", society: "make a difference to society", create: "create things", money: "earn well", knowledge: "keep learning and discovering" }[i])))}.`)] : []),
    ...(d.future?.independence === "own" ? [item("future:own", "You pictured yourself working independently or running something of your own.")] : []),
    ...(d.goal?.attraction === "prestige" ? [item("goal:title", "What draws you to your goal is mostly the title or respect. Finding out about the daily work would help.")]
      : d.goal?.describesTasks === false ? [item("goal:work", "You were not sure yet what the daily work in your goal involves. Finding out would help.")] : []),
    ...((d.stream?.history ?? []).length ? [item("stream:changed", "Your stream plans changed during the chat, which is normal when you think things through.")] : []),
  ];
  const inferred = [
    ...tasks.inferred.filter((t) => t.polarity === "positive").slice(0, 3).map((t) => item(`inferred:${t.task}`, `Your interests suggest you may enjoy ${TASKS[t.task].label}.`)),
  ];
  const experiments = (d.experiments ?? []).map((e) => item(`experiment:${e.experimentId}`,
    `You tried a quick activity linked to ${AREA_LABELS[e.clusterId].toLowerCase()}${e.engaged ? "" : " but did not get far with it"}: ${SIGNALS[e.signal]}${e.tasks.length ? `, and it showed ${join(e.tasks.map((t) => TASKS[t].label))}` : ""}. One activity is a hint, not proof.`));
  const picked = patterns.patterns.filter((p) => p.kind !== "area").slice(0, 4).map((p) => item(`pattern:${p.kind}:${p.id}`,
    `${p.count} of your chosen careers involve ${p.label}: ${CHECKS[p.check]}.`));
  return {
    kind: "groups", id: "insights", title: "6. Career exploration insights",
    intro: "What your answers and the activity revealed. What you said is kept apart from what we inferred.",
    groups: groups([
      ["What you told us", capped(stated, 6)],
      ["What we inferred", inferred],
      ["What the activity showed", experiments],
      ["Patterns in the careers you chose", picked],
    ]),
  };
}

// ======================= 7. Degree and eligibility roadmap =======================

function roadmap({ decision, match, chosen }) {
  const ids = [...new Set([...match.top, ...chosen].flatMap((id) => LIBRARY_BY_ID.get(id).degrees))].slice(0, 8);
  return {
    kind: "groups", id: "roadmap", title: "7. Degree and eligibility roadmap",
    intro: `Degrees linked to your careers, and where they stand with ${decision.label}. Minimum marks, age limits and seats change every year: check the current official bulletin.`,
    groups: ids.map((id) => {
      const d = DEGREES[id], a = degreeAccess(id, decision.primary);
      return {
        label: d.name,
        items: [
          item(`access:${id}`, `${ACCESS_TEXT[a.status]}${needsText(a).replace(/^ \((.*)\)$/, ": $1")}`),
          item(`exams:${id}`, `Entrance: ${join(d.exams)}`),
          ...(d.note ? [item(`note:${id}`, d.note)] : []),
        ],
      };
    }),
  };
}

// =========================== 8. Skills development ===========================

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

function skills({ match, input, profile }) {
  const top = match.top.map((id) => LIBRARY_BY_ID.get(id));
  const list = [...new Set(top.flatMap((c) => c.skills))].slice(0, 6);
  const interests = Object.keys(ACTIVITY_IDEAS).filter((id) => (input.values.interest[id] ?? 0) > 0).sort((a, b) => input.values.interest[b] - input.values.interest[a]).slice(0, 2);
  const tried = (profile.discovery?.experiments ?? []).find((e) => e.signal === "supports");
  return {
    kind: "groups", id: "skills", title: "8. Skills development",
    intro: "Skills that matter across the careers most aligned with your answers, and ways to practise them now.",
    groups: groups([
      ["Skills to build", list.map((s) => item(`skill:${s}`, s))],
      ["Practise them", [
        ...interests.map((id) => item(`activity:${id}`, ACTIVITY_IDEAS[id])),
        ...(tried ? [item(`activity:${tried.experimentId}`, `Do the kind of activity you enjoyed in the chat again, this time for real: ${lowerFirst(EXPERIMENTS[tried.experimentId].text.replace(/^Let us try a quick activity\. /, ""))}`)] : []),
      ]],
    ]),
  };
}

// ========================= 9. Alternative possibilities =========================

function alternatives({ decision }) {
  const stream = decision.primary;
  const restricted = Object.values(DEGREES).filter((d) => degreeAccess(d.id, stream).status === "closed").map((d) => d.name);
  const elective = Object.values(DEGREES).filter((d) => degreeAccess(d.id, stream).status === "with_elective").map((d) => d.name);
  return {
    kind: "groups", id: "alternatives", title: "9. Alternative possibilities",
    intro: "Other streams worth considering, and why they were not the first choice.",
    groups: groups([
      ...decision.alternatives.map((a) => [a.label, [item(`alternative:${a.stream}`, a.text)]]),
      [`What ${decision.label} does not open`, restricted.length ? [item(`restricted:${stream}`, `${join(restricted.slice(0, 4))} need subjects this stream does not include.`)] : []],
      ["Possible with an extra subject", elective.length ? [item(`elective:${stream}`, `${join(elective)}, if your school lets you add the subject.`)] : []],
      ["Every stream can lead to", [item("open:all", "Law, business, design, journalism, psychology, the humanities and the civil services are open to students from any stream.")]],
    ]),
  };
}

// ============================== 10. Next steps ==============================

const CHAPTERS = { PCM: "Physics or Maths", PCB: "Biology", COMMERCE: "Accountancy, Business Studies or Economics", ARTS: "History, Political Science or Psychology" };

function nextSteps({ decision, match, chosen }) {
  const careerIds = [...new Set([...match.top, ...chosen])];
  const one = LIBRARY_BY_ID.get(careerIds[0]);
  const two = LIBRARY_BY_ID.get(careerIds.find((id) => LIBRARY_BY_ID.get(id).clusterId !== one.clusterId) ?? careerIds[1] ?? careerIds[0]);
  const alternative = decision.alternatives[0];
  const as = ({ title }) => `${/^[aeiou]/i.test(title) ? "an" : "a"} ${titled(title)}`;
  return {
    kind: "steps", id: "steps", title: "10. Next steps",
    intro: "Pick one to start this week, and talk about this report with a parent, teacher or counsellor.",
    items: [
      ["Look inside Class 11", alternative && decision.confidence !== "high"
        ? `Read a Class 11 chapter of ${CHAPTERS[decision.primary]}, then one of ${CHAPTERS[alternative.stream]}. Note which you want to keep reading.`
        : `Read a Class 11 chapter of ${CHAPTERS[decision.primary]}. Note what holds your attention and what feels heavy.`],
      ["Check your school's subjects", `Ask which ${decision.label} subjects and electives your school offers, and whether any you need are missing.`],
      ["Talk to someone", `Ask ${as(two)}, or someone in a similar job, what a normal day is like and what they find hard.`],
      ["Test the daily work", `Spend an hour finding out what ${as(one)} actually does each day: ${lowerFirst(one.day[0])}. Notice whether it still appeals to you.`],
    ].map(([title, text]) => ({ title, text })),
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
      if (s.kind === "verdict") out.push(s.title, s.direction, s.badge, s.summary, s.meaning, s.preference, s.reasonsTitle, ...items(s.reasons),
        ...(s.cautions.length ? [s.cautionsTitle, ...items(s.cautions)] : []), ...(s.limitations.length ? [s.limitationsTitle, ...items(s.limitations)] : []));
      if (s.kind === "charts") out.push(s.title, ...s.charts.flatMap((c) => [c.title, c.about, ...c.rows.flatMap((r) => [r.label, r.valueText]), c.reading]));
      if (s.kind === "aptitude") out.push(s.title, ...s.legend, ...s.rows.flatMap((r) => [r.label, r.valueText, r.note]), s.note);
      if (s.kind === "careers") out.push(s.title,
        s.chosenTitle, s.chosenIntro, ...s.chosen.flatMap((c) => [`${c.place}. ${c.title}`, c.statusLabel]),
        s.alignedTitle, s.alignedIntro, ...s.aligned.flatMap(careerText),
        ...(s.explore.length ? [s.exploreTitle, ...s.explore.flatMap((c) => [c.title, c.statusLabel, c.text])] : []));
      if (s.kind === "steps") out.push(s.title, s.intro, ...s.items.flatMap((x) => [x.title, x.text]));
    }
  }
  out.push(report.disclaimer);
  return out.filter(Boolean);
}

/** The text of one detailed career card, in reading order. */
export const careerText = (c) => [
  c.area, c.title, c.statusLabel, c.summary, ...c.reasons.map((r) => r.text),
  c.interests.length ? `Interests: ${c.interests.join(", ")}` : "", `Main tasks: ${c.tasks.join(", ")}`,
  `Degrees: ${c.degrees.join("; ")}`, c.streams, `Class 12 subjects: ${c.subjects.join(", ")}`, `Skills: ${c.skills.join(", ")}`,
  ...c.mismatches.map((m) => `Watch out: ${m.text}`),
].filter(Boolean);
