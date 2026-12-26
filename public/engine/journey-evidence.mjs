// The connected evidence layer: what the six sections of the journey show together.
// See CONVERSATION_V2.md section 5.
//
// It reads a finished interview profile and sorts what the student said into eight kinds of
// evidence, each item with the question and section it came from:
//   aspiration, interest, problemSolving, subjectCuriosity, academic, goals, externalInfluence,
//   uncertainty
// Then it looks for themes that came up in three or more different sections ("connections").
//
// This layer is for the end-of-conversation summary and for people reviewing the record. It
// is never read by the scoring code, the stream decision, the career matching or the report,
// and nothing here can change them. A theme seen twice in the same section counts once, so
// saying the same thing in different words is not double-counted.
//
// Rules that keep it fair:
//   - choosing a role model is aspiration evidence only. Their field becomes a theme only if
//     the student said they would like to do similar work
//   - a family's wish is external influence, never the student's own goal
//   - a liking for technology is read through the lens the student chose: AI used in medicine
//     is a health theme as much as a technology theme
//   - finding a subject hard is how they learn, never a weakness, and never rules a subject out

import { normalise, hasAny } from "./signals.mjs";
import { AREA_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { CLASS12_SUBJECTS, STREAM_LABELS } from "./pathways.mjs";
import { FIGURES, QUALITIES } from "./aspirations.mjs";
import {
  ACTIVITY_THEMES, APPROACH_REASONS, APPROACH_STYLES, COMBINATION_CARDS, DIFFICULTY_RESPONSES, FIELD_BY_ID, HOBBIES,
  LEARNING_WAYS, LENSES, SCENARIO_BY_ID, SECTIONS, SUBJECT_CARDS, TECH_DEPTH, THEMES,
} from "./journey.mjs";

export const CATEGORIES = Object.freeze({
  aspiration: "Aspiration",
  interest: "Genuine interest",
  problemSolving: "Problem-solving inclination",
  subjectCuriosity: "Subject curiosity",
  academic: "Academic compatibility",
  goals: "Future goals",
  externalInfluence: "External influence",
  uncertainty: "Uncertainty and contradictions",
});

// Career areas and Class 11 subjects, as themes.
const AREA_THEMES = {
  engineering: ["engineering"], tech_data: ["technology"], natural_sci: ["environment", "life_science"], health: ["health"],
  design: ["creative"], media: ["media"], business: ["business"], finance: ["finance"], humanities: ["society", "education"],
  law_policy: ["law_policy"], skilled: ["engineering"], sport: ["sport"],
};
const CLASS12_THEMES = {
  physics: ["engineering", "space"], chemistry: ["life_science"], maths: ["technology"], applied_maths: ["finance"], biology: ["health", "life_science"],
  computer_science: ["technology"], informatics_practices: ["technology"], information_technology: ["technology"], electronics: ["engineering"],
  biotechnology: ["life_science", "health"], accountancy: ["finance"], business_studies: ["business"], economics: ["finance"], entrepreneurship: ["business"],
  history: ["society"], political_science: ["law_policy"], geography: ["environment"], psychology: ["society"], sociology: ["society"],
  fine_arts: ["creative"], english: ["media"], physical_education: ["sport"],
};
// How each option of the school-stall challenge (Q06) works on the problem.
const Q06_STYLES = {
  redesign: "creative", rebuild: "technical", prices: "organising", team: "organising", announce: "creative", ask: "people",
  pattern: "scientific", online: "technical", test: "scientific", rules: "policy", healthy: "people", plants: "scientific", games: "people",
};
const MOTIVE_THEMES = { help_others: ["society", "health"], society: ["society", "law_policy"], create: ["creative"], understand: [], make_things_work: ["engineering"], independence: ["business"], challenge: [] };
const SECTION_OF_QUESTION = (id) => (["Q01", "Q02", "Q05"].includes(id) ? "discover" : id === "Q06" ? "decide" : ["Q03", "Q04"].includes(id) ? "explore" : "envision");
const SECTION_TITLE = Object.fromEntries(SECTIONS.map((s) => [s.id, s.title]));

// ---- Reading typed words on the journey questions ----

const FIELD_WORDS = {
  ai: ["ai", "artificial intelligence", "machine learning", "chatgpt"], robotics: ["robot*"], space: ["space", "rocket*", "satellite*", "isro"],
  cybersecurity: ["cyber*", "hacking", "hacker*", "ethical hack*"], electronics: ["electronic*", "circuit*"], sustainable_engineering: ["solar", "renewable*", "green energy", "sustainab*"],
  biotechnology: ["biotech*"], medical_research: ["medical research", "new medicines", "cure for", "cure diseases"], genetics: ["gene", "genes", "genetic*", "dna"],
  health_tech: ["health tech", "healthcare technology", "medical devices", "telemedicine"], neuroscience: ["brain", "neuro*"], environmental_science: ["environment*", "climate", "ecology", "wildlife"],
  entrepreneurship: ["startup*", "start up", "entrepreneur*", "own business"], fintech: ["fintech", "upi", "digital payments"], finance: ["invest*", "stock market", "shares", "finance"],
  marketing: ["marketing", "advertis*"], business_analytics: ["analytics", "data analysis"], economics: ["economics", "economy"],
  psychology: ["psycholog*", "mental health", "how people think"], architecture: ["architect*"], design: ["graphic design", "graphics", "ui design", "logo*"],
  law: ["law", "lawyer*", "legal", "advocate"], media: ["media", "film*", "journalis*", "storytelling", "youtube", "content creat*"],
  public_policy: ["policy", "policies", "government", "ias", "civil service*"], social_innovation: ["ngo", "social work", "social enterprise", "social innovation"],
};
const LENS_WORDS = {
  domain: ["in medicine", "in hospitals", "for doctors", "for patients", "in healthcare", "in farming", "in banks", "in schools"],
  business: ["business", "startup", "company", "money", "earn*", "sell*"],
  creative: ["creative", "art", "film", "films", "music", "games", "explain*", "story", "stories"],
  problem: ["solve*", "problem*", "help people", "helping people", "save lives", "fix the"],
  technology: ["build*", "code", "coding", "program*", "how it works", "how they work", "engineer*", "make them", "making them"],
};

/** Fields a student named in their own words, with the lens their words suggest. IDs only. */
export function fieldsFromText(text) {
  const words = normalise(String(text));
  const lens = Object.keys(LENS_WORDS).find((l) => hasAny(words, LENS_WORDS[l])) ?? null;
  return Object.keys(FIELD_WORDS).filter((id) => hasAny(words, FIELD_WORDS[id])).slice(0, 3).map((fieldId) => ({ fieldId, lens }));
}

const STOP = new Set("a an the and or of to it its in on for with how what why who your you i would make making their them they that this so as is be by at from do".split(" "));
const content = (text) => new Set(normalise(text).trim().split(" ").filter((w) => w.length > 2 && !STOP.has(w)));

/** The approach a student described in their own words, if one clearly matches. */
export function scenarioFromText(scenarioId, text) {
  const s = SCENARIO_BY_ID.get(scenarioId);
  if (!s) return null;
  const said = content(text);
  const scored = s.approaches.map((a) => ({ id: a.id, n: [...content(a.label)].filter((w) => said.has(w) || [...said].some((x) => x.length > 4 && w.startsWith(x.slice(0, 5)))).length }))
    .sort((a, b) => b.n - a.n);
  return scored[0].n >= 2 && scored[0].n > (scored[1]?.n ?? 0) ? scored[0].id : null;
}

// ---- The layer ----

/**
 * profile: a finished interview profile. answers: the interview's answer records (for how
 * many answers were unsure). Returns { categories, themes, connections, bridges, note }.
 */
export function buildEvidenceLayer(profile, { answers = [] } = {}) {
  const items = [];
  const add = (category, section, source, detail, themes = [], extra = {}) => items.push({ category, section, source, detail, themes, ...extra });
  const d = profile?.discovery ?? {};
  const j = d.journey ?? {};
  const answerIds = profile?.answerIds ?? [];

  // Discover and elsewhere: interests the scored answers already hold (one item per question and theme).
  for (const e of profile?.evidence ?? []) {
    if (e.group !== "interest" || !(e.contribution > 0) || e.kind === "aptitude") continue;
    const question = e.questionId.startsWith("Q10") ? "Q10" : e.questionId;
    add(question === "Q06" ? "problemSolving" : "interest", SECTION_OF_QUESTION(question), question, INTEREST_LABELS[e.traitId], ACTIVITY_THEMES[e.traitId] ?? []);
  }
  for (const id of j.hobbies ?? []) {
    const h = HOBBIES.find((x) => x.id === id);
    if (h) add("interest", "discover", "Q01", h.label.toLowerCase(), h.themes);
  }

  // Get inspired: who, and why. A field counts only when they want similar work.
  for (const a of profile?.aspirations ?? []) {
    if (a.influence === "family") { add("externalInfluence", "inspired", "Q12", "a role model or profession their family suggested"); continue; }
    const who = a.figureId && FIGURES[a.figureId] ? FIGURES[a.figureId].label : a.type === "profession" ? (AREA_LABELS[a.clusterId] ?? "a profession") : "someone they admire";
    const why = (a.qualities ?? []).map((q) => QUALITIES[q]?.label).filter(Boolean);
    const field = a.type === "profession" ? a.clusterId : a.similarWork === "yes" ? a.field : null;
    add("aspiration", "inspired", "Q12", why.length ? `${who}, for ${join(why)}` : who, field ? AREA_THEMES[field] ?? [] : [], { similarWork: a.similarWork ?? null });
  }

  // Imagine: each field through the lens the student chose.
  for (const f of j.fields ?? []) {
    const field = FIELD_BY_ID.get(f.fieldId);
    if (!field) continue;
    const lensTheme = f.lens ? field.lenses[f.lens].theme : null;
    add("interest", "imagine", "JX-FIELDS", f.lens ? `${field.label}: ${field.lenses[f.lens].label.toLowerCase()}` : field.label, [...new Set([lensTheme ?? field.theme])], { fieldId: field.id, lens: f.lens });
    if (f.depth && TECH_DEPTH[f.depth]) add("subjectCuriosity", "imagine", "JX-FIELDS", TECH_DEPTH[f.depth].label.toLowerCase(), SUBJECT_CARDS[TECH_DEPTH[f.depth].subject]?.themes ?? []);
  }

  // Decide: how they approach a problem, from the school stall and the journey challenge.
  for (const id of answerIds.filter((x) => x.startsWith("Q06.pick."))) {
    const option = id.split(".")[2];
    if (Q06_STYLES[option]) add("problemSolving", "decide", "Q06", APPROACH_STYLES[Q06_STYLES[option]], [], { style: Q06_STYLES[option] });
  }
  for (const c of j.scenarios ?? []) {
    const s = SCENARIO_BY_ID.get(c.scenarioId);
    const a = s?.approaches.find((x) => x.id === c.approach);
    if (!a) continue;
    add("problemSolving", "decide", "JX-SCENARIO", `${s.title}: ${a.label.toLowerCase()}`, a.themes, { style: a.style });
    if (c.reason === "other_way") add("uncertainty", "decide", "JX-SCENARIO", "would rather contribute to that challenge in another way");
  }

  // Explore: subjects, how they learn, and what they would study.
  for (const [id, s] of Object.entries(profile?.subjects ?? {})) {
    if (s.liking > 0) add("subjectCuriosity", "explore", "Q03", SUBJECT_LABELS[id], SUBJECT_CARDS[id]?.themes ?? []);
    if (s.confidence > 0) add("academic", "explore", "Q04", `${SUBJECT_LABELS[id]} feels comfortable`);
    if (s.confidence < 0) add("academic", "explore", "Q04", `${SUBJECT_LABELS[id]} takes effort`);
  }
  for (const w of j.learning ?? []) if (LEARNING_WAYS[w]) add("academic", "explore", "Q03", `learns best by ${LEARNING_WAYS[w].toLowerCase()}`);
  if (j.difficulty && DIFFICULTY_RESPONSES[j.difficulty]) add("academic", "explore", "Q04", `when it gets hard: ${lowerFirst(DIFFICULTY_RESPONSES[j.difficulty])}`);
  for (const [subject, view] of Object.entries(d.subjects ?? {})) {
    const views = view.views ?? [];
    if (views.some((v) => ["like", "curious", "willing"].includes(v))) add("subjectCuriosity", "explore", "Q14", CLASS12_SUBJECTS[subject], CLASS12_THEMES[subject] ?? []);
  }
  for (const c of COMBINATION_CARDS) if (j.combinations?.[c.id] === "explore") add("subjectCuriosity", "explore", "Q14", `would explore ${c.label}`);

  // Envision: what they want their work to do, and the areas they are curious about.
  for (const [id, m] of Object.entries(profile?.motivations ?? {})) if (m.value > 0) add("goals", "envision", "Q08", MOTIVATION_LABELS[id], MOTIVE_THEMES[id] ?? []);
  for (const a of profile?.statedAspirations ?? []) {
    if (a.source === "own_choice") add("goals", "envision", "Q09", AREA_LABELS[a.clusterId], AREA_THEMES[a.clusterId] ?? []);
    else add("externalInfluence", "envision", "Q09", `family hopes for ${AREA_LABELS[a.clusterId].toLowerCase()}`);
  }
  for (const id of d.future?.industries ?? []) if (AREA_LABELS[id]) add("goals", "envision", "Q07", AREA_LABELS[id], AREA_THEMES[id] ?? []);
  const stream = d.stream ?? {};
  for (const s of stream.want ?? []) add("goals", "envision", "Q13", `has ${STREAM_LABELS[s]} in mind`);
  if (stream.science && !(stream.want ?? []).length) add("goals", "envision", "Q13", "has Science in mind, not sure which");
  for (const s of stream.family ?? []) add("externalInfluence", "envision", "Q13", `family hopes for ${s === "SCIENCE" ? "Science" : STREAM_LABELS[s]}`);
  for (const r of stream.reasons ?? []) if (["parents", "peers", "prestige"].includes(r)) add("externalInfluence", "envision", "Q13", { parents: "family's wishes", peers: "what friends are choosing", prestige: "what is seen as respected" }[r]);

  // Uncertainty and contradictions: said openly, never held against them.
  if (d.outlook === "not_clear") add("uncertainty", "envision", "Q09", "future plan not clear yet");
  if (d.goalStatus === "none") add("uncertainty", "envision", "Q09", "no particular goal yet");
  for (const c of profile?.contradictions ?? []) add("uncertainty", "discover", "FU-CONTRA", `mixed feelings about ${INTEREST_LABELS[c.traitIds?.[0]] ?? "an interest"}`);
  const unsureCount = answers.filter((a) => ["unsure", "vague"].includes(a.quality)).length;
  if (unsureCount) add("uncertainty", "envision", "all", `not sure about ${unsureCount} ${unsureCount === 1 ? "question" : "questions"}`);
  if ((stream.history ?? []).length) add("uncertainty", "envision", "Q13", "stream plans changed during the conversation");

  // ---- Themes and connections ----
  const themes = {};
  for (const item of items) {
    if (!["interest", "aspiration", "problemSolving", "subjectCuriosity", "goals"].includes(item.category)) continue;
    for (const t of item.themes) {
      const entry = themes[t] ??= { sections: [], sources: [] };
      if (!entry.sections.includes(item.section)) entry.sections.push(item.section);
      if (!entry.sources.includes(item.source)) entry.sources.push(item.source);
    }
  }
  const connections = Object.entries(themes)
    .filter(([, e]) => e.sections.length >= 3)
    .sort(([a, x], [b, y]) => y.sections.length - x.sections.length || y.sources.length - x.sources.length || (a < b ? -1 : 1))
    .slice(0, 3)
    .map(([theme, e]) => ({
      theme, sections: sortSections(e.sections),
      text: `${capital(THEMES[theme])} came up in ${join(sortSections(e.sections).map((s) => sectionPhrase(s)))}.`,
    }));

  // Where a lens shows the interest is in the field a technology is used in, not the technology.
  const bridges = (j.fields ?? []).flatMap((f) => {
    const field = FIELD_BY_ID.get(f.fieldId);
    const lensTheme = f.lens && field ? field.lenses[f.lens].theme : null;
    if (!field || !lensTheme || lensTheme === field.theme) return [];
    return [{ fieldId: field.id, lens: f.lens, theme: lensTheme,
      text: `You chose ${lowerFirst(field.label)} for ${lowerFirst(field.lenses[f.lens].label)}, so ${THEMES[lensTheme]} may matter to you as much as the field itself.` }];
  });

  const spread = Object.keys(themes).length;
  const note = connections.length ? null
    : items.length < 6 ? "There is not enough yet to see a pattern, and that is fine."
    : spread >= 5 ? "Your interests are spread across several areas. That is common, and worth exploring rather than narrowing too early."
    : "No single theme ran through every part of the conversation yet.";

  const categories = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, merge(items.filter((i) => i.category === c))]));
  return { categories, themes, connections, bridges, note };
}

// Merges items that say the same thing in the same section, keeping every source.
function merge(list) {
  const out = [];
  for (const item of list) {
    const same = out.find((x) => x.detail === item.detail && x.section === item.section);
    if (same) { if (!same.sources.includes(item.source)) same.sources.push(item.source); continue; }
    const { source, ...rest } = item;
    out.push({ ...rest, sources: [source] });
  }
  return out;
}

const ORDER = SECTIONS.map((s) => s.id);
const sortSections = (list) => [...list].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
const sectionPhrase = (id) => ({
  discover: "what you enjoy", inspired: "who inspires you", imagine: "the fields you chose", decide: "how you would tackle a challenge",
  explore: "the subjects you like", envision: "the future you pictured",
}[id] ?? SECTION_TITLE[id]);
const join = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const lowerFirst = (text) => (/^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text);

export { APPROACH_REASONS, LENSES };
