// What an AI interpreter may say about one answer, and the check every reply must pass.
// Shared by the browser and the server, so both apply exactly the same rules.
//
// The AI listens and understands. The rules score. An interpretation can only name evidence
// from the engine's fixed lists (vocabulary.mjs, labels.mjs, aspirations.mjs), say whether it
// is positive or negative, clear or tentative, and whose idea it is. It never gives a number,
// a score, a stream or a career: how much each piece of evidence counts is set by the question
// in questions.mjs, exactly as for the rules. Anything else in a reply is dropped.

import { AVOID_CONDITIONS, INTERESTS, MOTIVATIONS, SUBJECTS, WORK_STYLES } from "./vocabulary.mjs";
import { CLUSTER_IDS } from "./taxonomy.mjs";
import { STRENGTH_LABELS } from "./labels.mjs";
import { FIGURES, INFLUENCES, QUALITY_IDS, RANKS, SIMILAR_WORK } from "./aspirations.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import {
  CORE_QUESTIONS, DISCOVERY_QUESTIONS, PROBES, aspirationQuestion, clarifyQuestion, contradictionQuestion, experimentFor, experimentQuestion,
  futureQuestion, gapQuestion, goalQuestion, reasonQuestion, reflectQuestion, streamReasonQuestion, subjectQuestion,
} from "./questions.mjs";
import { TASK_IDS } from "./tasks.mjs";
import { CLASS12_SUBJECTS, STREAM_IDS } from "./pathways.mjs";
import { DISLIKE_REASONS, STREAM_REASONS, SUBJECT_VIEWS } from "./discovery.mjs";

export const MAX_ANSWER = 1500;  // characters sent for interpretation
const MAX_EVIDENCE = 12;
const MAX_QUOTE_WORDS = 8;

const TRAITS = { interest: INTERESTS, liking: SUBJECTS, confidence: SUBJECTS, style: WORK_STYLES, motivation: MOTIVATIONS };
const STRENGTHS = Object.keys(STRENGTH_LABELS);
const QUALITIES = ["useful", "unsure", "vague", "not_understood"];
const OWNERS = ["student", "family", "other"];
const LIFESTYLE = { location: ["near_home", "open_to_move"], hours: ["regular", "varied"] };
const OUTLOOKS = ["clear", "some_ideas", "not_clear"];
const RESOLVES = ["enjoys", "mixed", "avoids"];
const KINDS = ["person", "known_person", "profession"];
const TASK_POLARITY = ["positive", "negative", "uncertain"];
const SUBJECT_IDS = Object.keys(CLASS12_SUBJECTS);
const ENVIRONMENTS = ["office", "outdoors", "lab", "hospital", "studio", "school", "home", "courtroom", "workshop", "shop"];
const IMPACTS = ["help_people", "society", "create", "money", "knowledge"];
const FEELINGS = ["yes", "no", "mixed"];
const REPEAT = ["yes", "no", "unsure"];

/** The JSON schema the model is asked to follow. Every list is closed. */
export function interpretationSchema() {
  const ids = (list) => ({ type: "string", enum: [...list] });
  const list = (items) => ({ type: "array", items });
  return {
    type: "object",
    properties: {
      quality: ids(QUALITIES),
      concern: { type: "boolean", description: "true if the answer may show the student is unsafe, in distress, or being harmed" },
      evidence: list({
        type: "object",
        properties: {
          group: ids(Object.keys(TRAITS)),
          trait: ids([...new Set(Object.values(TRAITS).flat())]),
          polarity: ids(["positive", "negative"]),
          certainty: ids(["clear", "tentative"]),
          owner: ids(OWNERS),
          past: { type: "boolean" },
          quote: { type: "string", description: "the student's exact words this comes from" },
        },
        required: ["group", "trait", "polarity", "certainty", "owner", "quote"],
      }),
      areas: list({ type: "object", properties: { area: ids(CLUSTER_IDS), owner: ids(OWNERS), feeling: ids(["curious", "avoid"]) }, required: ["area", "owner", "feeling"] }),
      avoidConditions: list(ids(AVOID_CONDITIONS)),
      rejectsScience: { type: "boolean", description: "true only if the student clearly says they do not want Science themselves" },
      strengths: list(ids(STRENGTHS)),
      lifestyle: { type: "object", properties: { location: ids(LIFESTYLE.location), hours: ids(LIFESTYLE.hours), steadyIncomeImportant: { type: "boolean" } } },
      outlook: ids(OUTLOOKS),
      contradiction: ids(RESOLVES),
      aspirations: list({
        type: "object",
        properties: {
          type: ids(KINDS), figureId: ids(Object.keys(FIGURES)), field: ids(CLUSTER_IDS), careerId: ids([...CAREER_BY_ID.keys()]),
          area: ids(CLUSTER_IDS), influence: ids(INFLUENCES), qualities: list(ids(QUALITY_IDS)), similarWork: ids(SIMILAR_WORK),
          rank: { ...ids(RANKS), description: "only, first (clearly wanted alongside looser options) or alternative (one of several)" },
        },
        required: ["type", "influence"],
      }),
      admired: list(ids(QUALITY_IDS)),
      similarWork: ids(SIMILAR_WORK),
      influence: ids(INFLUENCES),
      // Discovery: never scored (discovery.mjs).
      tasks: list({ type: "object", properties: { task: ids(TASK_IDS), polarity: ids(TASK_POLARITY), quote: { type: "string" } }, required: ["task", "polarity", "quote"] }),
      streamPreference: { type: "object", properties: {
        want: list(ids(STREAM_IDS)), avoid: list(ids(STREAM_IDS)), family: list(ids([...STREAM_IDS, "SCIENCE"])),
        science: { type: "boolean", description: "true if they want Science without saying PCM or PCB" },
        undecided: { type: "boolean" }, confused: { type: "boolean" },
      } },
      streamReasons: list(ids(Object.keys(STREAM_REASONS))),
      subjectViews: list({ type: "object", properties: { subject: ids(SUBJECT_IDS), view: ids(SUBJECT_VIEWS), reason: ids(Object.keys(DISLIKE_REASONS)) }, required: ["subject", "view"] }),
      dislikeReason: ids(Object.keys(DISLIKE_REASONS)),
      future: { type: "object", properties: {
        environments: list(ids(ENVIRONMENTS)), independence: ids(["own", "team"]), leads: { type: "boolean" },
        impact: list(ids(IMPACTS)), industries: list(ids(CLUSTER_IDS)),
      } },
      reflection: { type: "object", properties: { enjoyed: ids(FEELINGS), wouldRepeat: ids(REPEAT) } },
      commitment: ids(["committed", "exploring"]),
      attraction: ids(["work", "prestige", "mixed"]),
    },
    required: ["quality", "concern", "evidence"],
  };
}

// ---- What each question can be answered with ----

const base = (q) => q.answersAs ?? q.id;

/**
 * The fields an interpretation may fill for this question, and how much each evidence group is
 * worth. The worth comes from the question itself (its text value, or its answer key), never
 * from the AI, so an interpretation can never make an answer count for more than a tap did.
 */
export function allowedFor(question) {
  const id = base(question);
  const groups = {};
  if (question.textGroup && !["Q09", "Q11"].includes(id)) groups[question.textGroup] = question.textValue;
  for (const part of question.parts ?? []) {
    for (const option of part.options) {
      for (const [group, , value] of option.signals ?? []) {
        if (question.id !== "FU-CONTRA") groups[group] = Math.max(groups[group] ?? 0, Math.abs(value));
      }
    }
  }
  for (const g of Object.keys(groups)) if (!groups[g]) delete groups[g]; // "depends" options are worth nothing
  return {
    groups,
    curious: id === "Q09" || question.id === "FU-REASON",
    avoid: id === "Q11",
    conditions: id === "Q11",
    strengths: id === "Q05",
    lifestyle: id === "Q07" ? ["location", "hours"] : ["Q08", "FU-REASON"].includes(question.id) ? ["steadyIncomeImportant"] : [],
    outlook: id === "Q09",
    contradiction: question.id === "FU-CONTRA",
    aspirations: question.id === "Q12" ? "list" : question.id === "FU-ASPIRE" ? "follow_up" : null,
    // Discovery fields. Tasks can come from any answer except private ones and role models.
    tasks: !question.private && !["Q12", "FU-ASPIRE"].includes(id),
    stream: ["Q13", "Q14", "DS-STREAM-WHY"].includes(id),
    streamReasons: ["Q13", "DS-STREAM-WHY"].includes(id),
    subjects: ["Q14", "DS-SUBJECT"].includes(id),
    dislikeReason: id === "DS-SUBJECT",
    future: id === "Q07" || id === "DS-FUTURE",
    reflection: id === "DS-REFLECT",
    goal: id === "DS-GOAL",
  };
}

/** Plain words for the prompt: what this question can tell us. Engine IDs only. */
export function instructionsFor(question) {
  const a = allowedFor(question);
  const lines = [];
  for (const group of Object.keys(a.groups)) lines.push(`evidence in group "${group}"${question.trait ? ` about "${question.trait}" only` : ""}`);
  if (a.curious) lines.push("areas of work the student is curious about (owner says whose idea it is)");
  if (a.avoid) lines.push("areas of work to avoid (feeling \"avoid\")");
  if (a.conditions) lines.push("avoidConditions");
  if (a.strengths) lines.push("strengths shown in what they did");
  if (a.lifestyle.length) lines.push(`lifestyle: ${a.lifestyle.join(", ")}`);
  if (a.outlook) lines.push("outlook: how clear their future plan is");
  if (a.contradiction) lines.push(`contradiction: how they really feel about "${question.trait}" (enjoys, mixed or avoids)`);
  if (a.aspirations === "list") lines.push("aspirations: people who inspire them and professions they imagine, with influence (own, shared, family or unknown)");
  if (a.aspirations === "follow_up") lines.push("admired: qualities they admire; similarWork; influence");
  if (a.tasks) lines.push("tasks: kinds of work they say they enjoy (positive), dislike (negative) or are unsure about, each with a quote");
  if (a.stream) lines.push("streamPreference: streams they want or avoid themselves; streams a family member wants go in family; science if they say Science without PCM or PCB");
  if (a.streamReasons) lines.push("streamReasons: why they lean towards a stream");
  if (a.subjects) lines.push("subjectViews: Class 11 and 12 subjects they like, dislike, are curious about, find difficult or are willing to take, with the reason for a dislike");
  if (a.dislikeReason) lines.push("dislikeReason: whether they dislike the subject itself (genuine) or exams, difficulty, confidence, exposure or teaching");
  if (a.future) lines.push("future: where they work, independence, whether they lead, the impact they want and industries");
  if (a.reflection) lines.push("reflection: whether they enjoyed the activity and would like to do it often");
  if (a.goal) lines.push("tasks they picture in that work; commitment (committed or exploring); attraction (work, prestige or mixed)");
  lines.push("areas with owner \"family\" if a family member wants something for them");
  return lines;
}

/**
 * Rebuilds a question from a reference made only of engine IDs, so a server never has to trust
 * question text sent by a browser. Returns null for anything it does not recognise.
 */
export function questionFor(ref = {}) {
  const id = String(ref.id ?? "");
  const known = [...CORE_QUESTIONS, ...PROBES, ...DISCOVERY_QUESTIONS].find((q) => q.id === id);
  if (known) return known;
  const clarified = /^FU-CLARIFY-(.+)$/.exec(id);
  if (clarified) {
    const q = CORE_QUESTIONS.find((c) => c.id === clarified[1]);
    return q ? clarifyQuestion(q) : null;
  }
  const isArea = (x) => CLUSTER_IDS.includes(x);
  if (id === "FU-CONTRA" && INTERESTS.includes(ref.trait)) return contradictionQuestion(ref.trait);
  if (id === "FU-REASON" && isArea(ref.clusterId)) return reasonQuestion(ref.clusterId);
  if (id === "FU-GAP" && isArea(ref.clusterA) && isArea(ref.clusterB)) return gapQuestion(ref.clusterA, ref.clusterB);
  if (id === "FU-ASPIRE") return aspirationQuestion([]);
  if (id === "DS-STREAM-WHY" && [...STREAM_IDS, "SCIENCE", "SEVERAL"].includes(ref.stream)) return streamReasonQuestion(ref.stream);
  if (id === "DS-FUTURE") return futureQuestion();
  if (id === "DS-GOAL") return goalQuestion({ careerId: CAREER_BY_ID.has(ref.careerId) ? ref.careerId : null, clusterId: isArea(ref.clusterId) ? ref.clusterId : null });
  if (id === "DS-SUBJECT" && Object.hasOwn(CLASS12_SUBJECTS, ref.subject ?? "")) return subjectQuestion(ref.subject);
  if (id === "DS-EXPERIMENT" && isArea(ref.clusterId) && experimentFor(ref.clusterId)) return experimentQuestion(ref.clusterId);
  if (id === "DS-REFLECT" && isArea(ref.clusterId) && experimentFor(ref.clusterId)) return reflectQuestion(ref.clusterId);
  return null;
}

/** The reference for a question: its ID and the engine IDs it was built from. */
export function questionRef(question) {
  const ref = { id: question.id };
  for (const key of ["trait", "clusterId", "clusterA", "clusterB", "stream", "subject", "careerId"]) if (question[key]) ref[key] = question[key];
  return ref;
}

// ---- Checking a reply ----

const normal = (text) => ` ${String(text).toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;

/**
 * Returns { ok: true, value } with only what is allowed for this question, or
 * { ok: false, reason } if the reply cannot be used at all. `answer` is what the student wrote:
 * every quote must come from it, so the AI cannot put words in the student's mouth.
 */
export function validateInterpretation(raw, question, answer) {
  const no = (reason) => ({ ok: false, reason });
  let reply = raw;
  if (typeof raw === "string") { try { reply = JSON.parse(raw); } catch { return no("invalid_json"); } }
  if (!reply || typeof reply !== "object" || Array.isArray(reply)) return no("invalid_shape");
  if (!QUALITIES.includes(reply.quality) || typeof reply.concern !== "boolean" || !Array.isArray(reply.evidence)) return no("invalid_shape");

  const allowed = allowedFor(question);
  const said = normal(answer);
  const dropped = [];
  const keep = (ok, what) => { if (!ok) dropped.push(what); return ok; };
  const array = (v) => (Array.isArray(v) ? v : []);
  const pick = (v, list) => (list.includes(v) ? v : undefined);
  const value = { quality: reply.quality, concern: reply.concern, evidence: [], curious: [], family: [], avoid: [], avoidConditions: [], strengths: [], lifestyle: {}, droppedCount: 0 };

  for (const e of array(reply.evidence).slice(0, MAX_EVIDENCE)) {
    if (!e || typeof e !== "object") { dropped.push("evidence"); continue; }
    const quote = typeof e.quote === "string" ? e.quote.trim() : "";
    const traitOk = TRAITS[e.group]?.includes(e.trait) && (question.id !== "FU-GAP" || e.group === "interest");
    if (!keep(traitOk && e.group in allowed.groups, `evidence:${e.group}`)) continue;
    if (!keep(["positive", "negative"].includes(e.polarity) && ["clear", "tentative"].includes(e.certainty) && OWNERS.includes(e.owner), "evidence:fields")) continue;
    if (!keep(quote && said.includes(normal(quote)), "evidence:quote")) continue; // must be the student's own words
    if (e.owner !== "student" || e.past === true) { dropped.push("evidence:not_own_or_past"); continue; } // not evidence about the student now
    if (value.evidence.some((x) => x.group === e.group && x.trait === e.trait)) continue;
    value.evidence.push({ group: e.group, trait: e.trait, sign: e.polarity === "positive" ? 1 : -1, certainty: e.certainty, quote: quote.split(/\s+/).slice(0, MAX_QUOTE_WORDS).join(" ") });
  }

  for (const a of array(reply.areas)) {
    if (!a || !CLUSTER_IDS.includes(a.area) || !OWNERS.includes(a.owner)) { dropped.push("area"); continue; }
    if (a.owner === "family") { if (!value.family.includes(a.area)) value.family.push(a.area); continue; }
    if (a.owner !== "student") continue;
    if (a.feeling === "curious" && allowed.curious && !value.curious.includes(a.area)) value.curious.push(a.area);
    else if (a.feeling === "avoid" && allowed.avoid && !value.avoid.includes(a.area)) value.avoid.push(a.area);
    else dropped.push("area:not_for_this_question");
  }
  value.curious = value.curious.filter((id) => !value.family.includes(id)); // a family's wish is never the student's curiosity
  if (allowed.conditions) value.avoidConditions = [...new Set(array(reply.avoidConditions).filter((c) => AVOID_CONDITIONS.includes(c)))];
  if (allowed.strengths) value.strengths = [...new Set(array(reply.strengths).filter((s) => STRENGTHS.includes(s)))].slice(0, 4);
  const lifestyle = reply.lifestyle && typeof reply.lifestyle === "object" ? reply.lifestyle : {};
  for (const key of allowed.lifestyle) {
    if (key === "steadyIncomeImportant" && lifestyle[key] === true) value.lifestyle[key] = true;
    else if (LIFESTYLE[key]?.includes(lifestyle[key])) value.lifestyle[key] = lifestyle[key];
  }
  value.rejectsScience = reply.rejectsScience === true;
  if (allowed.outlook) value.outlook = pick(reply.outlook, OUTLOOKS);
  if (allowed.contradiction) value.contradiction = pick(reply.contradiction, RESOLVES);

  if (allowed.aspirations === "list") {
    value.aspirations = array(reply.aspirations).filter((a) => a && KINDS.includes(a.type) && INFLUENCES.includes(a.influence)).slice(0, 4).map((a) => ({
      type: a.type,
      // A person is kept only as an ID from the fixed list of public figures. Nobody else is named.
      figureId: a.type === "person" && Object.hasOwn(FIGURES, a.figureId ?? "") ? a.figureId : null,
      field: pick(a.field, CLUSTER_IDS) ?? null,
      careerId: a.type === "profession" && CAREER_BY_ID.has(a.careerId) ? a.careerId : null,
      clusterId: a.type === "profession" ? pick(a.area, CLUSTER_IDS) ?? null : null,
      influence: a.influence,
      qualities: [...new Set(array(a.qualities).filter((q) => QUALITY_IDS.includes(q)))],
      activities: [],
      similarWork: a.type === "profession" ? null : pick(a.similarWork, SIMILAR_WORK) ?? null,
      rank: a.type === "profession" ? pick(a.rank, RANKS) ?? null : null,
    }));
  }
  if (allowed.aspirations === "follow_up") {
    value.admired = [...new Set(array(reply.admired).filter((q) => QUALITY_IDS.includes(q)))];
    value.similarWork = pick(reply.similarWork, SIMILAR_WORK);
    value.influence = pick(reply.influence, INFLUENCES);
  }
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const only = (list, allowedIds, max = 8) => [...new Set(array(list).filter((x) => allowedIds.includes(x)))].slice(0, max);
  if (allowed.tasks) {
    value.tasks = [];
    for (const t of array(reply.tasks).slice(0, 8)) {
      const quote = typeof t?.quote === "string" ? t.quote.trim() : "";
      if (!keep(TASK_IDS.includes(t?.task) && TASK_POLARITY.includes(t?.polarity) && quote && said.includes(normal(quote)), "task")) continue;
      if (!value.tasks.some((x) => x.task === t.task)) value.tasks.push({ task: t.task, polarity: t.polarity, quote: quote.split(/\s+/).slice(0, MAX_QUOTE_WORDS).join(" "), readBy: "ai" });
    }
  }
  if (allowed.stream && reply.streamPreference) {
    const p = obj(reply.streamPreference);
    const avoid = only(p.avoid, STREAM_IDS, 4);
    value.streamPreference = {
      want: only(p.want, STREAM_IDS, 4).filter((x) => !avoid.includes(x)), avoid, family: only(p.family, [...STREAM_IDS, "SCIENCE"], 5),
      science: p.science === true, undecided: p.undecided === true, confused: p.confused === true,
    };
  }
  if (allowed.streamReasons) value.streamReasons = only(reply.streamReasons, Object.keys(STREAM_REASONS));
  if (allowed.subjects) {
    value.subjectViews = array(reply.subjectViews).filter((x) => SUBJECT_IDS.includes(x?.subject) && SUBJECT_VIEWS.includes(x?.view)).slice(0, 12)
      .map((x) => ({ subject: x.subject, view: x.view, reason: Object.hasOwn(DISLIKE_REASONS, x.reason ?? "") ? x.reason : null }));
  }
  if (allowed.dislikeReason) value.dislikeReason = pick(reply.dislikeReason, Object.keys(DISLIKE_REASONS));
  if (allowed.future && reply.future) {
    const f = obj(reply.future);
    value.future = { environments: only(f.environments, ENVIRONMENTS), independence: pick(f.independence, ["own", "team"]) ?? null, leads: f.leads === true, impact: only(f.impact, IMPACTS), industries: only(f.industries, CLUSTER_IDS, 4) };
  }
  if (allowed.reflection && reply.reflection) {
    const r = obj(reply.reflection);
    value.reflection = { enjoyed: pick(r.enjoyed, FEELINGS) ?? null, wouldRepeat: pick(r.wouldRepeat, REPEAT) ?? null };
  }
  if (allowed.goal) { value.commitment = pick(reply.commitment, ["committed", "exploring"]); value.attraction = pick(reply.attraction, ["work", "prestige", "mixed"]); }
  value.droppedCount = dropped.length;
  return { ok: true, value };
}
