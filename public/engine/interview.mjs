// The interview controller. It alone decides what is asked next, what an answer means
// and when the interview ends. It makes no recommendation. See CAREER_ENGINE_SPEC.md
// section 3. The conversation adapter only rewords what this file has chosen.

import { ENGINE_VERSION } from "./vocabulary.mjs";
import { CLUSTERS } from "./taxonomy.mjs";
import { answerFingerprint, tidy } from "./profile.mjs";
import { compareBySeed, scoreClusters } from "./score-clusters.mjs";
import {
  AREA_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, SUBJECT_LABELS,
} from "./labels.mjs";
import {
  CORE_QUESTIONS, PROBES, aspirationQuestion, clarifyQuestion, contradictionQuestion, gapQuestion, leadInterest, reasonQuestion,
} from "./questions.mjs";
import { MAX_ASPIRATIONS, KINDS, areasOf, aspiration, clarityOf, clearlyRejectsScience, describe, readAspirations } from "./aspirations.mjs";
import { areasFromText, chosenOptions, isUnsure, isVague, optionsFromText, rejectsScience, signalsFromText } from "./signals.mjs";
import { needsSupport } from "./safety.mjs";
import { allowedFor, validateInterpretation } from "./interpretation.mjs";
import { summarise } from "./summary.mjs";

export const MAX_QUESTIONS = 16;
export const MAX_FOLLOW_UPS = 3; // besides the one question about a role model
const ABOUT = 13;
const CLEAR_INTEREST = 0.6; // needs at least two questions
const MAX_TEXT = 600;

const SCIENCE_INTERESTS = ["physical_science", "living_world", "health_care", "making_fixing", "computing", "maths_puzzles"];
const FACT_LABELS = { interest: INTEREST_LABELS, liking: SUBJECT_LABELS, motivation: MOTIVATION_LABELS };

/**
 * sessionId must be random. Never pass a phone number, name or Firebase UID. It only labels
 * the profile: the same answers always lead to the same questions and the same cards.
 *
 *   current()   the question to show, or null when the interview is finished
 *   answer({ text, interpretation })
 *               The student's own words, typed or spoken. The question's answer key turns them
 *               into evidence. `interpretation` is an optional reply from an AI interpreter. It is
 *               checked here (interpretation.mjs) and, if valid, becomes the reading, with the
 *               rules as a cross-check (see answerInterpreted). Returns { type: "accepted" },
 *               { type: "empty" }, or { type: "support" } if the student may need help.
 *               Only "accepted" moves the interview on.
 *               `selected: { partKey: [optionId] }` sets meanings directly. The conversation screen
 *               never sends it: it is for tests and for answers recorded by the older version
 *   result()    { profile, ruledOut, summary }
 *   transcript() every answer in the student's own words, with how it was read. Kept in memory for
 *               traceability only: it is never part of the profile, the scores or the report
 *   reviseAspirations()  asks again who or what inspires the student and replaces that answer.
 *               Only after the last question. Returns whether it could
 */
export function createInterview({ sessionId = "" } = {}) {
  const state = {
    asked: [],          // questions shown, in order
    answers: [],        // one record per answered question
    evidence: [],       // one record per signal
    contradictions: [],
    lifestyle: { location: null, hours: null, steadyIncomeImportant: null },
    curious: [], family: [], avoid: new Set(), conditions: new Set(), strengths: [], exposure: [],
    outlook: null, scienceRejected: false,
    aspirations: [],    // role models and imagined professions, kept apart from the evidence
    transcript: [],     // the student's own words, never scored or reported
    revising: false,
  };
  const lastAnswer = () => state.answers.at(-1);
  const isAnswered = (id) => state.answers.some((a) => a.answersAs === id);
  const followUps = () => state.asked.filter((q) => q.isFollowUp && q.id !== "FU-ASPIRE");

  // ---- Reading the evidence ----

  const evidenceOf = (group, trait) => state.evidence.filter((e) => e.group === group && e.traitId === trait);
  const valueOf = (group, trait) => tidy(Math.max(-1, Math.min(1, evidenceOf(group, trait).reduce((sum, e) => sum + e.sign, 0))));
  const likes = (subject) => valueOf("liking", subject) > 0;
  const dislikes = (subject) => valueOf("liking", subject) < 0;

  function rejectsScienceOverall() {
    return state.scienceRejected || (dislikes("physical_science") && dislikes("biology"));
  }

  // Both parts must be true, from different questions (spec section 3.3).
  function scienceGate() {
    if (rejectsScienceOverall()) return false;
    const subject = likes("physical_science") || likes("biology") || (likes("maths") && likes("computers"));
    return subject && SCIENCE_INTERESTS.some((id) => valueOf("interest", id) > 0);
  }

  // ---- Choosing the next question ----

  // Scored clusters, with ties settled by the answers so far instead of the session.
  function rankedClusters() {
    const p = profile();
    return scoreClusters({ ...p, sessionId: answerFingerprint(p) });
  }

  function chooseProbe() {
    const strength = (probe) => probe.interests.reduce((sum, id) => sum + Math.max(0, valueOf("interest", id)), 0);
    const qualifying = PROBES.filter((probe) => (probe.needsScienceGate
      ? scienceGate()
      : probe.interests.some((id) => valueOf("interest", id) >= CLEAR_INTEREST)));
    if (!qualifying.length) return PROBES.find((p) => p.id === "Q10-WIDE");
    const ranked = qualifying.sort((a, b) => strength(b) - strength(a) || compareBySeed(a.id, b.id, answerFingerprint(profile())));
    const close = ranked.filter((p) => strength(ranked[0]) - strength(p) <= 0.3);
    const topTwo = rankedClusters().slice(0, 2).map((c) => c.clusterId);
    return close.find((p) => topTwo.every((id) => p.compares.includes(id))) ?? ranked[0];
  }

  // Returns a follow-up that could change the result, or null.
  function chooseFollowUp() {
    const last = state.asked.at(-1);
    if (!last || last.isFollowUp) return null; // never two in a row
    if (last.id === "Q12") {
      const own = state.aspirations.filter((a) => a.influence !== "family");
      return own.some((a) => !(a.qualities.length && (a.type === "profession" || a.similarWork))) ? aspirationQuestion(own) : null;
    }
    if (followUps().length >= MAX_FOLLOW_UPS) return null;
    const done = (id) => state.asked.some((q) => q.id === id);
    const answer = lastAnswer();

    // Nothing useful was said to a question the result depends on.
    if (answer.quality === "vague" && (last.id === "Q02" || last.id === "Q03")) return clarifyQuestion(last);
    if (!["Q05", "Q06", "Q07", "Q08", "Q09", "Q11"].includes(last.id) && !last.id.startsWith("Q10")) return null;

    const ranked = rankedClusters();
    const open = state.contradictions.find((c) => c.status === "open"
      && (c.clusterId || ranked.slice(0, 3).some((r) => c.trait in CLUSTERS[r.clusterId].weights.interest)));
    if (open && !done("FU-CONTRA")) return contradictionQuestion(open.trait);

    if (last.id === "Q09" && state.curious.length && !answer.textReason) {
      // Do not ask "why" twice about work the student has already explained.
      const explained = new Set(state.aspirations.filter((a) => a.type === "profession" && a.qualities.length).map((a) => a.clusterId));
      const weakest = state.curious.find((id) => !explained.has(id) && ranked.find((c) => c.clusterId === id).confidence !== "strong");
      if (weakest) return reasonQuestion(weakest);
    }

    const [a, b] = ranked;
    const compared = PROBES.find((p) => done(p.id))?.compares ?? [];
    if (last.id.startsWith("Q10") && a.fit - b.fit <= 5 && b.confidence !== "none"
        && leadInterest(a.clusterId) !== leadInterest(b.clusterId)
        && !(compared.includes(a.clusterId) && compared.includes(b.clusterId))
        && (scienceGate() || !isPhysicalVersusLife(a.clusterId, b.clusterId))) {
      return gapQuestion(a.clusterId, b.clusterId);
    }

    const interestsAreThin = !Object.keys(INTEREST_LABELS).some((id) => valueOf("interest", id) >= CLEAR_INTEREST);
    if (last.id === "Q05" && ["vague", "unsure"].includes(answer.quality) && interestsAreThin) return clarifyQuestion(last);
    return null;
  }

  function choose() {
    if (state.answers.length >= MAX_QUESTIONS) return null;
    const followUp = chooseFollowUp();
    // Never let a follow-up use up the space a core question needs.
    const coreLeft = CORE_QUESTIONS.filter((q) => !isAnswered(q.id)).length + (probeAsked() ? 0 : 1);
    if (followUp && state.answers.length + 1 + coreLeft <= MAX_QUESTIONS) return followUp;
    const next = CORE_QUESTIONS.find((q) => !isAnswered(q.id));
    return (!next || next.id === "Q11") && !probeAsked() ? chooseProbe() : next ?? null;
  }
  const probeAsked = () => state.asked.some((q) => q.id.startsWith("Q10"));

  let current = null;
  const advance = () => {
    current = choose();
    if (current) state.asked.push(current);
  };

  // ---- Recording an answer ----

  function addEvidence(question, group, trait, value, source) {
    const questionId = question.answersAs ?? question.id;
    if (state.evidence.some((e) => e.questionId === questionId && e.group === group && e.traitId === trait)) return null;
    const contribution = group === "liking" ? 0.7 * value : group === "confidence" ? 0.3 * value : value;
    const record = {
      id: `ev_${String(state.evidence.length + 1).padStart(2, "0")}`,
      questionId, askedAs: question.id,
      kind: question.isFollowUp ? "followup" : source.kind,
      group, traitId: trait, sign: value, contribution: tidy(contribution),
      optionId: source.optionId ?? null,
      quote: source.word ?? null, // only the matched word, never the whole answer
      extractedBy: source.extractedBy ?? "rule", certainty: source.certainty ?? "clear",
    };
    state.evidence.push(record);
    return record.id;
  }

  function applyOption(question, option, fromText = false) {
    if (option.lifestyle) state.lifestyle[option.lifestyle[0]] = option.lifestyle[1];
    if (option.outlook) state.outlook = option.outlook;
    if (option.curious && !state.curious.includes(option.curious)) state.curious.push(option.curious);
    if (option.avoid) state.avoid.add(option.avoid);
    if (option.avoidCondition) state.conditions.add(option.avoidCondition);
    const source = { kind: fromText ? "free_text" : question.id === "Q06" ? "scenario" : "tap", optionId: option.id, certainty: option.broad ? "tentative" : "clear" };
    const ids = option.signals.map(([group, trait, value]) => addEvidence(question, group, trait, value, source)).filter(Boolean);
    if (option.strength) state.strengths.push({ strength: option.strength, basis: "described_example", evidenceIds: ids });
    if (option.ownReason) state.exposure.push({ role: AREA_LABELS[question.clusterId], relation: "other", ownReason: option.ownReason, evidenceIds: ids });
    if (option.family) {
      state.family.push(question.clusterId);
      state.curious = state.curious.filter((id) => id !== question.clusterId);
    }
    if (option.resolves) resolve(question.trait, option.resolves, ids);
    return ids;
  }

  function applyText(question, text) {
    if (rejectsScience(text)) state.scienceRejected = true;
    const areas = areasFromText(text);
    for (const { clusterId, family } of areas) if (family && !state.family.includes(clusterId)) state.family.push(clusterId);
    const base = question.answersAs ?? question.id;
    let understood = areas.some((a) => a.family);
    if (base === "Q09" || base === "Q11") {
      for (const { clusterId, positive } of areas.filter((a) => !a.family)) {
        if (base === "Q09" && !state.curious.includes(clusterId)) state.curious.push(clusterId);
        if (base === "Q11" && !positive) state.avoid.add(clusterId);
        understood = true;
      }
      return { ids: [], understood }; // naming a job is curiosity, not proof of interest
    }
    const ids = signalsFromText(question.textGroup, question.textValue, text)
      .map((s) => addEvidence(question, s.group, s.trait, s.value, { kind: "free_text", word: s.word, certainty: s.certainty }))
      .filter(Boolean);
    return { ids, understood: understood || ids.length > 0 || state.scienceRejected && rejectsScience(text) };
  }

  // Role models and imagined professions. Nothing here adds evidence, so nothing here can change
  // a score, and a name is only ever a starting point for the follow-up question.
  function applyAspirations(question, chosen, text) {
    const options = chosen.map(({ option }) => option);
    const explaining = question.id === "FU-ASPIRE";
    const read = text ? readAspirations(text, { explaining }) : null;
    if (text && clearlyRejectsScience(text)) state.scienceRejected = true;
    const professions = (read?.professions ?? []).map((p) => aspiration({ type: "profession", ...p }));

    if (!explaining) {
      const kinds = options.filter((o) => o.kind).map((o) => o.kind);
      const people = (read?.people ?? []).map((p) => aspiration({
        type: p.known ? "known_person" : "person", figureId: p.figureId, field: p.field, influence: p.family ? "unknown" : "own",
      }));
      const tapped = kinds.filter((k) => KINDS[k].person)
        // Tapping "an actor" and typing an actor's name describes one person, not two.
        .filter((k) => !people.some((p) => (k === "known" ? p.type === "known_person" : p.type === "person" && (KINDS[k].field === null || p.field === KINDS[k].field))))
        .map((k) => aspiration({ type: k === "known" ? "known_person" : "person", field: KINDS[k].field, influence: k === "known" ? "unknown" : "own" }));
      if ((kinds.includes("profession") || read?.unknownWork) && !professions.length) professions.push(aspiration({ type: "profession" }));
      const list = [...people, ...tapped, ...professions];
      const understood = list.length > 0 || options.length > 0 || read?.nobody === true || read?.similar === "no" || (read?.activities.length ?? 0) > 0;
      // Someone we do not recognise. The name is not kept, but we can still ask what inspires them.
      if (!understood && text && !isVague(text)) list.push(aspiration({}));
      state.aspirations = list.slice(0, MAX_ASPIRATIONS);
      if (read) describeAll(explained(state.aspirations), read);
      return understood;
    }

    const own = explained(state.aspirations.filter((a) => a.influence !== "family"));
    const similar = options.find((o) => o.similar)?.similar;
    const influence = options.find((o) => o.influence)?.influence;
    const imagined = options.filter((o) => o.imagined).map((o) => o.imagined);
    if (imagined.length) {
      state.aspirations = state.aspirations.filter((a) => a.type !== "profession" || a.clusterId);
      professions.push(...imagined.map((clusterId) => aspiration({ type: "profession", clusterId })));
    }
    // The answer describes everyone it asked about.
    describeAll(own, { qualities: options.filter((o) => o.admires).map((o) => o.admires), similar });
    if (read) describeAll(own, read);
    const known = new Set(state.aspirations.map((a) => a.type === "profession" && (a.careerId ?? a.clusterId)));
    state.aspirations = [...state.aspirations, ...professions.filter((p) => !known.has(p.careerId ?? p.clusterId))].slice(0, MAX_ASPIRATIONS);
    if (influence) for (const a of state.aspirations) if (a.type !== "person" && (a.influence !== "family")) a.influence = influence;
    for (const p of professions) if (p.type === "profession") describeAll([p], { qualities: options.filter((o) => o.admires).map((o) => o.admires) });
    return options.length > 0 || !!read && (read.qualities.length + read.activities.length + read.professions.length > 0 || read.similar !== null);
  }

  // The question asks about people first, so the reasons belong to them if there are any.
  const explained = (list) => (list.some((a) => a.type !== "profession") ? list.filter((a) => a.type !== "profession") : list);

  function describeAll(list, { qualities = [], activities = [], similar }) {
    for (const a of list) {
      if (a.influence === "family") continue; // a family's wish is not something the student admires
      a.qualities = [...new Set([...a.qualities, ...qualities])];
      a.activities = [...new Set([...a.activities, ...activities])];
      if (similar && a.type !== "profession") a.similarWork = similar;
    }
  }

  // Notes traits where the student said both yes and no.
  function findContradictions() {
    const known = (trait) => state.contradictions.some((c) => c.trait === trait);
    for (const trait of Object.keys(INTEREST_LABELS)) {
      const clear = evidenceOf("interest", trait).filter((e) => e.certainty === "clear");
      if (!known(trait) && clear.some((e) => e.sign > 0) && clear.some((e) => e.sign < 0)) {
        state.contradictions.push({ trait, evidenceIds: clear.map((e) => e.id), status: "open" });
      }
    }
    for (const clusterId of state.avoid) {
      const trait = leadInterest(clusterId);
      if (!known(trait) && (valueOf("interest", trait) >= CLEAR_INTEREST || state.curious.includes(clusterId))) {
        state.contradictions.push({ trait, clusterId, evidenceIds: evidenceOf("interest", trait).map((e) => e.id), status: "open" });
      }
    }
  }

  function resolve(trait, how, ids) {
    const item = state.contradictions.find((c) => c.trait === trait && c.status === "open");
    if (!item) return;
    item.status = how === "mixed" ? "accepted_as_mixed" : "resolved";
    item.evidenceIds = [...item.evidenceIds, ...ids];
    if (how === "enjoys" && item.clusterId) state.avoid.delete(item.clusterId);
    if (how === "avoids" && item.clusterId) state.curious = state.curious.filter((id) => id !== item.clusterId);
  }

  function answer({ selected, text = "", interpretation } = {}) {
    if (!current) return { type: "finished" };
    const full = String(text).trim();
    const typed = full.slice(0, MAX_TEXT);
    const checked = interpretation !== undefined && typed && !selected ? validateInterpretation(interpretation, current, full) : null;
    // A concern raised by either check pauses the interview. Neither can clear the other's.
    if (needsSupport(typed) || checked?.value?.concern === true) return { type: "support" };
    if (checked?.ok) return answerInterpreted(current, typed, checked.value);
    const tapped = selected?.unsure === true ? [] : chosenOptions(current, selected);
    const unsure = selected?.unsure === true || (typed !== "" && isUnsure(typed));
    if (!tapped.length && !typed && !unsure) return { type: "empty" };

    const question = current;
    const aspires = (question.answersAs ?? question.id) === "Q12";
    // Own words are read with the question's answer key. Q12 has its own reader in aspirations.mjs.
    const worded = tapped.length || !typed || question.id === "Q12" ? [] : optionsFromText(question, typed);
    const chosen = [...tapped, ...worded];
    const evidenceIds = tapped.flatMap(({ option }) => applyOption(question, option));
    let understood = chosen.length > 0;
    if (aspires) understood = applyAspirations(question, chosen, typed);
    else if (typed && !(question.id === "Q11" && isVague(typed))) { // "no" to Q11 means nothing to avoid
      const fromText = applyText(question, typed);
      evidenceIds.push(...fromText.ids);
      understood ||= fromText.understood;
    }
    // After the general word lists, so a trait they already found is not counted twice.
    if (!aspires) evidenceIds.push(...worded.flatMap(({ option }) => applyOption(question, option, true)));
    if (question.id === "Q09" && unsure && !state.outlook) state.outlook = "not_clear";
    if (typed) state.transcript.push({ questionId: question.id, text: typed, readBy: "rules", reason: checked ? checked.reason : null, evidenceIds });
    const quality = understood ? "useful"
      : unsure ? "unsure"
      : question.id === "Q11" && isVague(typed) ? "useful"
      : isVague(typed) ? "vague" : "not_understood";
    if (question.id === "FU-CONTRA" && !chosen.length) resolve(question.trait, "mixed", []);

    state.answers.push({
      questionId: question.id, answersAs: question.answersAs ?? question.id, topic: question.topic, quality,
      options: chosen.map(({ part, option }) => ({ part, id: option.id, label: option.label })),
      evidenceIds,
      private: question.private === true || aspires || chosen.some(({ option }) => option.family),
    });
    state.revising = false;
    findContradictions();
    advance();
    return { type: "accepted", quality };
  }

  // ---- Answers read by an AI interpreter ----

  // How much a piece of AI evidence counts. The question decides, as it does for the rules.
  function worth(question, group, sign, certainty) {
    const amount = allowedFor(question).groups[group];
    return sign * (certainty === "tentative" && group === "interest" ? Math.min(amount, 0.3) : amount);
  }

  // The options a reading means, from the question's answer key, so state changes exactly as a tap would.
  function optionsWhere(question, test) {
    return question.parts.flatMap((part) => part.options.filter(test).map((option) => ({ part: part.key, option })));
  }

  /**
   * Records an answer from a checked AI reading. The rules read the same words too:
   *   - Evidence: the AI's reading counts. Where the rules read the opposite, it becomes tentative.
   *     Where only the rules found something, it is added as tentative. Silence is never negative.
   *   - Anything the student wants to avoid, from either reading, is kept. A "no" is never dropped.
   *   - Science is set aside only for a clear personal no, from the AI or the strict rule.
   *   - A family's wish is never the student's own, whichever reading noticed it.
   */
  function answerInterpreted(question, typed, v) {
    const id = question.answersAs ?? question.id;
    const allowed = allowedFor(question);

    // The rules' reading of the same words, for comparison. Nothing is recorded yet.
    const ruleOptions = question.id === "Q12" ? [] : optionsFromText(question, typed);
    const ruleSignals = [
      ...(question.textGroup && !["Q09", "Q11"].includes(id) ? signalsFromText(question.textGroup, question.textValue, typed) : []),
      ...ruleOptions.flatMap(({ option }) => (option.signals ?? []).map(([group, trait, value]) => ({ group, trait, value, word: null, certainty: "clear" }))),
    ].filter((s) => s.group in allowed.groups && question.id !== "FU-CONTRA");
    const evidenceIds = [];
    // "Not mentioned" is never evidence, in either direction.
    const record = (group, trait, value, source) => { const e = value && addEvidence(question, group, trait, value, { kind: "free_text", ...source }); if (e) evidenceIds.push(e); };
    for (const e of v.evidence) {
      const rule = ruleSignals.find((s) => s.group === e.group && s.trait === e.trait);
      const disagrees = rule && Math.sign(rule.value) !== e.sign;
      const certainty = disagrees ? "tentative" : e.certainty;
      record(e.group, e.trait, worth(question, e.group, e.sign, certainty), { word: e.quote, certainty, extractedBy: rule && !disagrees ? "ai+rule" : "ai" });
    }
    for (const s of ruleSignals) {
      if (v.evidence.some((e) => e.group === s.group && e.trait === s.trait)) continue;
      const value = s.group === "interest" ? Math.sign(s.value) * Math.min(Math.abs(s.value), 0.3) : s.value;
      record(s.group, s.trait, value, { word: s.word, certainty: "tentative", extractedBy: "rule" });
    }

    // Science: a clear personal no only. Doubt or low confidence is never a rejection.
    if (v.rejectsScience || clearlyRejectsScience(typed)) state.scienceRejected = true;

    // Areas of work. The rules' list of family wishes is kept too.
    const ruleAreas = areasFromText(typed);
    const family = [...new Set([...v.family, ...ruleAreas.filter((a) => a.family).map((a) => a.clusterId)])];
    for (const area of family) {
      if (!state.family.includes(area)) state.family.push(area);
      state.curious = state.curious.filter((c) => c !== area);
    }
    if (allowed.curious && question.id !== "FU-REASON") for (const area of v.curious) if (!family.includes(area) && !state.curious.includes(area)) state.curious.push(area);
    if (allowed.avoid) for (const area of [...v.avoid, ...ruleAreas.filter((a) => !a.family && !a.positive).map((a) => a.clusterId)]) state.avoid.add(area);

    // Everything else goes through the question's answer key, exactly like a tap.
    const chosen = [
      ...optionsWhere(question, (o) => v.avoidConditions.includes(o.avoidCondition)),
      ...ruleOptions.filter(({ option }) => option.avoidCondition), // a "no" from the rules is kept
      ...optionsWhere(question, (o) => o.strength && v.strengths.includes(o.strength)),
      ...optionsWhere(question, (o) => o.lifestyle && v.lifestyle[o.lifestyle[0]] === o.lifestyle[1]),
      ...optionsWhere(question, (o) => o.outlook && o.outlook === v.outlook),
      ...optionsWhere(question, (o) => o.resolves && o.resolves === v.contradiction),
      ...(question.id === "FU-REASON" && v.family.includes(question.clusterId) ? optionsWhere(question, (o) => o.family) : []),
    ].filter((c, i, all) => all.findIndex((x) => x.option === c.option && x.part === c.part) === i);
    for (const { option } of chosen) evidenceIds.push(...applyOption(question, option, true));
    if (question.id === "FU-CONTRA" && !v.contradiction) resolve(question.trait, "mixed", []);
    if (id === "Q09" && !state.outlook && v.quality === "unsure") state.outlook = "not_clear";

    // Role models and imagined work. The AI reading replaces the rules' reading of the same answer.
    let aspires = false;
    if (question.id === "Q12") {
      aspires = true;
      state.aspirations = v.aspirations.map((a) => aspiration(a));
    } else if (question.id === "FU-ASPIRE") {
      aspires = true;
      const own = explained(state.aspirations.filter((a) => a.influence !== "family"));
      describeAll(own, { qualities: v.admired, similar: v.similarWork });
      if (v.influence) for (const a of state.aspirations) if (a.type !== "person" && a.influence !== "family") a.influence = v.influence;
    }

    const understood = evidenceIds.length > 0 || chosen.length > 0 || family.length > 0 || state.scienceRejected
      || (aspires && (state.aspirations.length > 0 || v.quality === "useful"));
    const quality = understood ? "useful" : v.quality;
    state.transcript.push({ questionId: question.id, text: typed, readBy: "ai", dropped: v.droppedCount, evidenceIds });
    state.answers.push({
      questionId: question.id, answersAs: id, topic: question.topic, quality,
      options: chosen.map(({ part, option }) => ({ part, id: option.id, label: option.label })),
      evidenceIds,
      private: question.private === true || aspires || family.length > 0,
    });
    state.revising = false;
    findContradictions();
    advance();
    return { type: "accepted", quality, readBy: "ai" };
  }

  // ---- Output ----

  function traitsOf(group, labels) {
    return Object.fromEntries(Object.keys(labels).flatMap((trait) => {
      const found = evidenceOf(group, trait);
      if (!found.length) return [];
      const certainty = found.some((e) => e.certainty === "clear") ? "clear" : "tentative";
      return [[trait, { value: valueOf(group, trait), certainty, evidenceIds: found.map((e) => e.id) }]];
    }));
  }

  function profile() {
    const subjects = {};
    for (const trait of Object.keys(SUBJECT_LABELS)) {
      const found = [...evidenceOf("liking", trait), ...evidenceOf("confidence", trait)];
      if (!found.length) continue;
      const liking = valueOf("liking", trait);
      const confidence = valueOf("confidence", trait);
      subjects[trait] = { liking, confidence, affinity: tidy(0.7 * liking + 0.3 * confidence), evidenceIds: found.map((e) => e.id) };
    }
    const aspiration = (source) => (clusterId) => ({ careerId: null, clusterId, label: AREA_LABELS[clusterId], source, evidenceIds: [] });
    return {
      schemaVersion: "1.0",
      engineVersion: ENGINE_VERSION,
      sessionId,
      language: "en",
      interviewStatus: current ? "in_progress" : "complete",
      interests: traitsOf("interest", INTEREST_LABELS),
      subjects,
      observedStrengths: state.strengths,
      workStyle: traitsOf("style", { hands_on: 1, people: 1, open_ended: 1, outdoors: 1 }),
      motivations: traitsOf("motivation", MOTIVATION_LABELS),
      exposure: state.exposure,
      aspirations: state.aspirations.map((a) => ({
        ...a, clarity: clarityOf(a),
        // For people reading the record. The engine always works these out again itself.
        suggestedAreas: [...areasOf(a)].map(([clusterId, { basis }]) => ({ clusterId, basis: basis.kind })),
      })),
      statedAspirations: [...state.curious.map(aspiration("own_choice")), ...state.family.map(aspiration("family_expectation"))],
      lifestyle: { ...state.lifestyle },
      constraints: { avoidConditions: [...state.conditions] },
      contradictions: state.contradictions.map(({ trait, evidenceIds, status }) => ({ traitIds: [trait], evidenceIds, status })),
      evidence: state.evidence.map(({ sign, ...e }) => e),
      // Which options were tapped, as IDs. An answer without one records only how it was read.
      answerIds: state.answers.flatMap((a) => (a.options.length
        ? a.options.map((o) => `${a.questionId}.${o.part}.${o.id}`) : [`${a.questionId}.${a.quality}`])).sort(),
      aptitude: { status: "not_started", formVersion: null, domains: {} },
    };
  }

  /** What the conversation adapter may know. Built only from engine labels. */
  function conversationContext() {
    const last = lastAnswer();
    const facts = !last || last.private ? [] : factsFrom(last);
    const top = (group, labels, minimum) => Object.keys(labels)
      .filter((id) => valueOf(group, id) >= minimum)
      .sort((a, b) => valueOf(group, b) - valueOf(group, a)).slice(0, 3).map((id) => labels[id]);
    const interests = top("interest", INTEREST_LABELS, 0.5);
    const liked = top("liking", SUBJECT_LABELS, 1);
    return {
      previous: last && !state.revising ? { questionId: last.questionId, quality: last.quality, number: state.answers.length } : null,
      thanks: last ? state.asked.find((q) => q.id === last.questionId).thanks ?? "Thanks, that helps." : "",
      facts,
      summary: [interests.length && `Interests so far: ${interests.join(", ")}.`, liked.length && `Subjects enjoyed: ${liked.join(", ")}.`]
        .filter(Boolean).join(" "),
      covered: state.asked.slice(0, -1).map((q) => q.text),
      // For an adapter allowed to see it, so the acknowledgement can respond to what was said.
      // Never for a private answer, such as things to avoid or family wishes.
      lastAnswer: state.revising || !last || last.private ? "" : state.transcript.at(-1)?.text ?? "",
    };
  }

  function factsFrom(record) {
    const positive = state.evidence.filter((e) => record.evidenceIds.includes(e.id) && e.sign > 0 && FACT_LABELS[e.group]);
    return [...new Set(positive.map((e) => FACT_LABELS[e.group][e.traitId]))].slice(0, 2);
  }

  function reviseAspirations() {
    if (current) return false;
    const about = (q) => (q.answersAs ?? q.id) === "Q12";
    state.asked = state.asked.filter((q) => !about(q));
    state.answers = state.answers.filter((a) => a.answersAs !== "Q12");
    state.aspirations = [];
    state.revising = true;
    current = CORE_QUESTIONS.find((q) => q.id === "Q12");
    state.asked.push(current);
    return true;
  }

  // What to tell the student when a wish and something they ruled out point at the same work.
  function excludedAspirations(p, science) {
    const scores = new Map(scoreClusters(p).map((c) => [c.clusterId, c]));
    return state.aspirations.filter((a) => a.influence !== "family" && [...areasOf(a)].some(([id, { basis }]) =>
      basis.kind !== "quality" && basis.kind !== "activity"
      && (state.avoid.has(id) || (science && ["engineering", "natural_sci", "health"].includes(id))
        || scores.get(id).parts.interest < 0 || scores.get(id).parts.subject < 0))).map(describe);
  }

  advance();
  return {
    current: () => current,
    answer,
    reviseAspirations,
    conversationContext,
    scienceGate,
    progress: () => {
      const number = state.answers.length + (current ? 1 : 0);
      return { number, about: Math.max(ABOUT, number) };
    },
    askedIds: () => state.asked.map((q) => q.id),
    answers: () => structuredClone(state.answers),
    transcript: () => structuredClone(state.transcript),
    result: () => {
      const p = profile();
      return {
        profile: p,
        ruledOut: { clusterIds: [...state.avoid], careerIds: [], science: rejectsScienceOverall() },
        summary: summarise(p, { answers: state.answers, outlook: state.outlook, avoid: [...state.avoid], contradictions: state.contradictions, hasFamilyView: state.family.length > 0 || p.aspirations.some((a) => a.influence === "family"),
          excludedAspirations: excludedAspirations(p, rejectsScienceOverall()) }),
      };
    },
  };
}

// True when a choice would compare physical science with life science, which is the
// comparison only a student who has shown interest in science should be asked to make.
function isPhysicalVersusLife(a, b) {
  const physical = ["engineering", "tech_data"];
  const life = ["health", "natural_sci"];
  return (physical.includes(a) && life.includes(b)) || (physical.includes(b) && life.includes(a));
}
