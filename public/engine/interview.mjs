// The interview controller. It alone decides what is asked next, what an answer means
// and when the interview ends. It makes no recommendation. See CAREER_ENGINE_SPEC.md
// section 3. The conversation adapter only rewords what this file has chosen.

import { ENGINE_VERSION } from "./vocabulary.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import { CLUSTERS } from "./taxonomy.mjs";
import { answerFingerprint, tidy } from "./profile.mjs";
import { compareBySeed, scoreClusters } from "./score-clusters.mjs";
import {
  AREA_LABELS, INTEREST_LABELS, MOTIVATION_LABELS, SUBJECT_LABELS,
} from "./labels.mjs";
import {
  CORE_QUESTIONS, DISCOVERY_QUESTIONS, PROBES, aspirationQuestion, clarifyQuestion, contradictionQuestion, experimentQuestion, experimentFor,
  futureQuestion, gapQuestion, goalQuestion, leadInterest, reasonQuestion, reflectQuestion, streamReasonQuestion, subjectQuestion,
} from "./questions.mjs";
import {
  engagedWith, futureCoverage, mentionsPrestige, readCommitment, readDislikeReason, readFutureSelf, readReflection,
  readStreamPreference, readSubjectViews, statesStreamPlan, STREAM_REASONS, isSubject,
} from "./discovery.mjs";
import { tasksFromText } from "./tasks.mjs";
import { FIGURES, MAX_ASPIRATIONS, KINDS, areasOf, aspiration, clarityOf, clearlyRejectsScience, describe, readAspirations } from "./aspirations.mjs";
import {
  ACTIVITY_THEMES, FIELD_BY_ID, HOBBIES, JOURNEY_ORDER, JOURNEY_VERSION, chooseScenario, fieldsQuestion,
  readExtras, readFieldsAnswer, readScenarioAnswer, scenarioQuestion, sectionOf, SECTION_IDS,
} from "./journey.mjs";
import { buildEvidenceLayer, fieldsFromText, scenarioFromText } from "./journey-evidence.mjs";
import { areasFromText, chosenOptions, isUnsure, isVague, optionsFromText, rejectsScience, signalsFromText } from "./signals.mjs";
import { needsSupport } from "./safety.mjs";
import { allowedFor, validateInterpretation } from "./interpretation.mjs";
import { summarise } from "./summary.mjs";

export const MAX_QUESTIONS = 16;
export const MAX_FOLLOW_UPS = 3; // besides the one question about a role model
// Discovery questions (questions.mjs) are counted apart: they never add scoring evidence.
export const MAX_DISCOVERY_FOLLOW_UPS = 5; // an experiment and its reflection count as one
export const MAX_TOTAL = 20; // the conversation stays within about 16 to 20 questions
// Every planned step, and the follow-up about a role model, which most students are asked.
const ABOUT = JOURNEY_ORDER.length + 1;

// The school subjects the scoring reads, and the Class 11 and 12 subjects they stand for.
const SUBJECT_LINKS = {
  maths: ["maths", "applied_maths"], physical_science: ["physics", "chemistry"], biology: ["biology", "biotechnology"],
  computers: ["computer_science", "informatics_practices", "information_technology"],
  social_science: ["history", "political_science", "geography", "sociology", "psychology"],
  economics_money: ["economics", "accountancy", "business_studies", "entrepreneurship"],
  languages: ["english"], art_music: ["fine_arts"], physical_education: ["physical_education"],
};
const SCIENCE_AREAS = ["engineering", "natural_sci", "health"];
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
    // Discovery evidence (discovery.mjs). Never scoring evidence, and never in the fingerprint.
    discovery: {
      stream: { status: "unknown", want: [], avoid: [], family: [], science: false, reasons: [], history: [], skipped: false },
      subjects: {},       // Class 12 subject -> { views, reasons, questionIds }
      tasks: [],          // { task, polarity, source: "stated", questionId, quote, readBy }
      future: { environments: [], independence: null, leads: false, impact: [], industries: [], questionIds: [] },
      goal: { commitment: null, describesTasks: null, attraction: null, tasks: [], careerId: null, clusterId: null },
      experiments: [],    // { experimentId, clusterId, engaged, tasks, enjoyed, wouldRepeat, signal }
      subjectNotes: [],   // { subject, reason, questionId }: why a subject is not enjoyed
      // The journey (journey.mjs). Never read by the scoring code or the stream decision.
      journey: {
        version: JOURNEY_VERSION,
        hobbies: [],      // hobby card IDs, in the order chosen
        fields: [],       // { fieldId, lens, depth, from: "tap" | "words" }
        scenarios: [],    // { scenarioId, approach, reason, from }
        learning: [], difficulty: null, combinations: {},
        unsure: [],       // journey questions the student was not sure about
      },
    },
    sections: [],         // the section of each question asked, in order
  };
  const scoredCount = () => state.answers.filter((a) => !a.discovery).length;
  const wasAsked = (id) => state.asked.some((q) => q.id === id);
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
      // Work already explained by the role-model follow-up or the "what would you do" question.
      const explained = new Set([
        ...state.aspirations.filter((a) => a.type === "profession" && (a.qualities.length || a.activities.length)).map((a) => a.clusterId),
        ...(state.discovery.goal.describesTasks || state.discovery.goal.attraction ? [state.discovery.goal.clusterId ?? CAREER_AREA(state.discovery.goal.careerId)] : []),
      ]);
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
    const last = state.asked.at(-1);
    if (last?.id === "DS-EXPERIMENT") return reflectQuestion(last.clusterId); // an activity is always followed by what the student made of it
    const left = stepsLeft();
    const coreLeft = CORE_QUESTIONS.filter((q) => !isAnswered(q.id)).length + (probeAsked() ? 0 : 1);
    const followUp = scoredCount() < MAX_QUESTIONS ? chooseFollowUp() : null;
    // Never let a follow-up use up the space a planned question needs.
    if (followUp && scoredCount() + 1 + coreLeft <= MAX_QUESTIONS && state.answers.length + 1 + left <= MAX_TOTAL) return followUp;
    const extra = chooseDiscovery();
    if (extra && state.answers.length + (extra.id === "DS-EXPERIMENT" ? 2 : 1) + left <= MAX_TOTAL) return extra;
    if (scoredCount() >= MAX_QUESTIONS) return null;
    return nextStep();
  }

  // ---- The planned journey (journey.mjs), one step at a time ----

  // Q13 is skipped if the student has already said which stream they want.
  const streamKnown = () => !["unknown", "undecided"].includes(state.discovery.stream.status);
  function stepDone(step) {
    if (step === "PROBE") return probeAsked();
    if (step === "Q13") {
      // Skipped when they have already said which stream they want. If they have not said why,
      // the step is still to come, as the question about why.
      const s = state.discovery.stream;
      return wasAsked("Q13") || (s.skipped || streamKnown()) && (s.reasons.length > 0 || wasAsked("DS-STREAM-WHY") || s.skipped && !streamKnown());
    }
    if (step.startsWith("JX-") || step === "Q14") return wasAsked(step);
    return isAnswered(step);
  }
  const stepsLeft = () => JOURNEY_ORDER.filter((step) => !stepDone(step)).length;

  function nextStep() {
    for (const step of JOURNEY_ORDER) {
      if (step === "Q13" && !wasAsked("Q13") && !state.discovery.stream.skipped && streamKnown()) {
        // They have said it already, so ask only why, if they have not said that either.
        state.discovery.stream.skipped = true;
        if (!state.discovery.stream.reasons.length && !wasAsked("DS-STREAM-WHY")) return streamReasonQuestion(streamTarget());
        continue;
      }
      if (stepDone(step)) continue;
      if (step === "PROBE") return chooseProbe();
      if (step === "JX-FIELDS") return fieldsQuestion();
      if (step === "JX-SCENARIO") {
        // A challenge that connects with their answers, and a different one they may try as well.
        const themes = journeyThemes();
        const seed = answerFingerprint(profile());
        const first = chooseScenario(themes, seed);
        return scenarioQuestion(first, chooseScenario(themes, seed, [first]));
      }
      if (step === "Q13") return DISCOVERY_QUESTIONS[0];
      if (step === "Q14") return DISCOVERY_QUESTIONS[1];
      return CORE_QUESTIONS.find((q) => q.id === step);
    }
    return null;
  }

  // What the student has shown so far, for choosing a challenge they can connect with.
  // Hobbies, activities they would try and fields they chose. Never a role model.
  function journeyThemes() {
    const themes = {};
    const add = (list, amount) => { for (const t of list ?? []) themes[t] = (themes[t] ?? 0) + amount; };
    const j = state.discovery.journey;
    for (const id of j.hobbies) add(HOBBIES.find((h) => h.id === id)?.themes, 1);
    for (const a of state.answers.filter((x) => x.questionId === "Q02")) for (const o of a.options.filter((x) => x.part === "try")) add(ACTIVITY_THEMES[o.id], 1);
    for (const f of j.fields) {
      const field = FIELD_BY_ID.get(f.fieldId);
      // The reason they gave counts more than the field's name: AI chosen for its use in films
      // connects with a creative challenge, not a robotics one.
      add([field.theme], 1);
      if (f.lens) add([field.lenses[f.lens].theme], 3);
    }
    return themes;
  }

  // ---- Discovery: what to ask next, only when it is still missing ----

  const streamTarget = () => {
    const { want, science, status } = state.discovery.stream;
    return status === "confused" ? "SEVERAL" : want.length === 1 && !science ? want[0] : science && !want.length ? "SCIENCE" : "SEVERAL";
  };

  // Work the student said they might want themselves: a profession, or a role model's field.
  function goalTarget() {
    const own = state.aspirations.filter((a) => a.influence !== "family");
    const job = own.find((a) => a.type === "profession" && (a.careerId || a.clusterId));
    if (job) return { careerId: job.careerId ?? null, clusterId: job.clusterId ?? CAREER_AREA(job.careerId) };
    const like = own.find((a) => a.type !== "profession" && a.similarWork === "yes" && a.field);
    return like ? { careerId: null, clusterId: like.field } : null;
  }

  // A school subject they said was not for them, that now sounds interesting as a Class 11 subject.
  function subjectConflict() {
    const views = state.discovery.subjects;
    for (const [subject, linked] of Object.entries(SUBJECT_LINKS)) {
      if (valueOf("liking", subject) >= 0) continue;
      const warmer = linked.find((id) => views[id]?.views.some((v) => ["like", "curious", "willing"].includes(v)));
      if (warmer && !state.discovery.subjectNotes.some((n) => n.subject === warmer)) return warmer;
    }
    return null;
  }

  // An experiment only where the evidence is thin or two areas are close. Never in an area the student avoids.
  function experimentTarget() {
    const ranked = rankedClusters().filter((c) => !state.avoid.has(c.clusterId) && experimentFor(c.clusterId)
      && !(rejectsScienceOverall() && SCIENCE_AREAS.includes(c.clusterId)));
    const [a, b] = ranked;
    if (!a) return null;
    if (a.confidence !== "strong") return a.clusterId;
    return b && a.fit - b.fit <= 5 ? b.clusterId : null;
  }

  function chooseDiscovery() {
    const last = state.asked.at(-1);
    if (!last || last.isFollowUp) return null; // never straight after an evidence follow-up
    const used = state.asked.filter((q) => q.isDiscovery && q.id.startsWith("DS-") && q.id !== "DS-REFLECT").length;
    if (used >= MAX_DISCOVERY_FOLLOW_UPS) return null;
    const d = state.discovery;
    if (last.id === "Q13" && ["decided", "leaning", "considering_science", "confused"].includes(d.stream.status) && !d.stream.reasons.length && !wasAsked("DS-STREAM-WHY")) {
      return streamReasonQuestion(streamTarget());
    }
    // Only for a picture that is thin, never for a student who could not picture one: that would be pressure.
    if (last.id === "Q07" && lastAnswer()?.quality === "useful" && futureCoverage(d.future) < 2 && !wasAsked("DS-FUTURE")) return futureQuestion();
    if (last.id === "Q08" && !wasAsked("DS-GOAL")) { const target = goalTarget(); if (target) return goalQuestion(target); }
    if (last.id === "Q14" && !wasAsked("DS-SUBJECT")) { const subject = subjectConflict(); if (subject) return subjectQuestion(subject); }
    // Not for a student who has been unsure or brief most of the time: an activity would only add length.
    const unsureAnswers = state.answers.filter((a) => ["unsure", "vague", "not_understood"].includes(a.quality)).length;
    // Not after FU-GAP either: that question has already asked them to choose between their two closest areas.
    if ((last.id.startsWith("Q10") || last.id === "Q11") && !wasAsked("DS-EXPERIMENT") && !wasAsked("FU-GAP") && state.answers.length >= 8 && unsureAnswers < state.answers.length / 2) {
      const target = experimentTarget();
      if (target) return experimentQuestion(target);
    }
    return null;
  }
  const probeAsked = () => state.asked.some((q) => q.id.startsWith("Q10"));

  let current = null;
  const advance = () => {
    current = choose();
    if (current) {
      state.asked.push(current);
      state.sections.push(sectionOf(current, state.sections.at(-1)));
    }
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
      for (const { clusterId, positive, negative } of areas.filter((a) => !a.family)) {
        if (base === "Q09" && negative) { understood = true; continue; } // "not a doctor" is never curiosity about health
        if (base === "Q09" && !state.curious.includes(clusterId)) state.curious.push(clusterId);
        if (base === "Q11" && !positive) state.avoid.add(clusterId);
        understood = true;
      }
      return { ids: [], understood }; // naming a job is curiosity, not proof of interest
    }
    const signals = signalsFromText(question.textGroup, question.textValue, text);
    const ids = signals
      .map((s) => addEvidence(question, s.group, s.trait, s.value, { kind: "free_text", word: s.word, certainty: s.certainty }))
      .filter(Boolean);
    // An interest the answer both claimed and rejected is an open contradiction, to be asked about.
    for (const s of signals.filter((x) => x.mixed && x.group === "interest")) {
      if (!state.contradictions.some((c) => c.trait === s.trait)) state.contradictions.push({ trait: s.trait, evidenceIds: evidenceOf("interest", s.trait).map((e) => e.id), status: "open" });
    }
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
      // People chosen from the cards: a name and the field they are known for, never evidence.
      const carded = options.filter((o) => o.figureId && FIGURES[o.figureId])
        .map((o) => aspiration({ type: "person", figureId: o.figureId, field: FIGURES[o.figureId].field, influence: "own" }));
      const typedPeople = (read?.people ?? []).filter((p) => !p.figureId || !carded.some((c) => c.figureId === p.figureId));
      const people = [...carded, ...typedPeople.map((p) => aspiration({
        type: p.known ? "known_person" : "person", figureId: p.figureId, field: p.field, influence: p.family ? "unknown" : "own",
      }))];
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

  /**
   * `journey` carries what the student tapped on the journey cards: the answer to a journey
   * question (JX-FIELDS, JX-SCENARIO), or a question's extra parts (journey.mjs EXTRA_PARTS).
   * It is cleaned in journey.mjs and kept apart from the scoring evidence.
   */
  function answer({ selected, text = "", interpretation, journey } = {}) {
    if (!current) return { type: "finished" };
    const question = current;
    const result = answerCurrent({ selected, text, interpretation, journey });
    if (result.type === "accepted") recordExtras(question, journey);
    return result;
  }

  function recordExtras(question, raw) {
    const extras = readExtras(question.answersAs ?? question.id, raw ?? {});
    const j = state.discovery.journey;
    if (extras.hobbies) j.hobbies = extras.hobbies;
    if (extras.learning) j.learning = extras.learning;
    if (extras.difficulty) j.difficulty = extras.difficulty;
    if (extras.combinations) j.combinations = extras.combinations;
  }

  function answerCurrent({ selected, text = "", interpretation, journey } = {}) {
    const full = String(text).trim();
    const typed = full.slice(0, MAX_TEXT);
    const checked = interpretation !== undefined && typed && !selected ? validateInterpretation(interpretation, current, full) : null;
    // A concern raised by either check pauses the interview. Neither can clear the other's.
    if (needsSupport(typed) || checked?.value?.concern === true) return { type: "support" };
    if (current.isJourney) return answerJourney(current, typed, journey, selected?.unsure === true);
    if (current.isDiscovery) return answerDiscovery(current, typed, checked?.ok ? checked.value : null, selected?.unsure === true, checked, selected);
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
    if (typed) noteDiscovery(question, typed, null);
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
    noteDiscovery(question, typed, v);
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

  // ---- Discovery answers (never scoring evidence) ----

  // Task preferences, the future self and stream plans can come up in any answer.
  function noteDiscovery(question, typed, v) {
    const id = question.answersAs ?? question.id;
    const by = v ? "ai" : "rules";
    if (!question.private && !["Q12", "FU-ASPIRE"].includes(id)) noteTasks(question.id, typed, v?.tasks, by);
    if (id === "Q07" || question.discovery === "future") noteFuture(question.id, readFutureSelf(typed), v?.future);
    if (statesStreamPlan(typed) || (v?.streamPreference?.want?.length ?? 0) > 0) noteStream(mergeStream(readStreamPreference(typed), v?.streamPreference), question.id, by);
  }

  function noteTasks(questionId, typed, aiTasks, by) {
    const rules = tasksFromText(typed);
    const list = aiTasks ? [...aiTasks] : [];
    for (const r of rules) {
      const ai = list.find((t) => t.task === r.task);
      if (!ai) list.push({ ...r, quote: r.word, readBy: "rules" });
      else if (ai.polarity !== r.polarity && r.polarity !== "uncertain") ai.polarity = "uncertain"; // the two readings disagree
    }
    for (const t of list) {
      if (state.discovery.tasks.some((x) => x.task === t.task && x.questionId === questionId)) continue;
      state.discovery.tasks.push({ task: t.task, polarity: t.polarity, source: "stated", questionId, quote: t.quote ?? t.word ?? null, readBy: t.readBy ?? by });
    }
  }

  function noteFuture(questionId, rules, ai) {
    const f = state.discovery.future;
    const union = (key) => [...new Set([...f[key], ...rules[key], ...(ai?.[key] ?? [])])];
    Object.assign(f, {
      environments: union("environments"), impact: union("impact"), industries: union("industries"),
      independence: ai?.independence ?? rules.independence ?? f.independence,
      leads: f.leads || rules.leads || ai?.leads === true,
      questionIds: [...new Set([...f.questionIds, questionId])],
    });
  }

  // The AI's reading of stream plans, cross-checked with the rules. A "no" from either is kept.
  function mergeStream(rules, ai) {
    if (!ai) return rules;
    const avoid = [...new Set([...rules.avoid, ...(ai.avoid ?? [])])];
    const family = [...new Set([...rules.family, ...(ai.family ?? [])])];
    const want = [...new Set([...(ai.want ?? []), ...rules.want])].filter((s) => !avoid.includes(s));
    return {
      want, avoid, family, science: (ai.science === true || rules.science) && !avoid.includes("PCM"),
      undecided: !want.length && (ai.undecided === true || rules.undecided), confused: ai.confused === true || rules.confused,
      tentative: rules.tentative, reasons: rules.reasons,
    };
  }

  function noteStream(read, questionId, by) {
    const s = state.discovery.stream;
    for (const x of read.avoid) if (!s.avoid.includes(x)) s.avoid.push(x);
    for (const x of read.family) if (!s.family.includes(x)) s.family.push(x);
    if (read.want.length || read.science) {
      const before = s.want.join("+") + (s.science ? "+SCIENCE" : "");
      const after = read.want.join("+") + (read.science ? "+SCIENCE" : "");
      if (before && before !== after) {
        // Their plans changed during the chat. The old reasons were about the old choice, so they move to the history.
        s.history.push({ questionId, from: before, to: after, reasons: s.reasons });
        s.reasons = [...read.reasons];
      }
      s.want = read.want.filter((x) => !s.avoid.includes(x));
      s.science = read.science;
      s.status = read.confused || s.want.length > 1 || (s.science && s.want.length) ? "confused"
        : s.want.length === 1 ? (read.tentative ? "leaning" : "decided") : s.science ? "considering_science" : s.status;
    } else if (read.undecided && s.status === "unknown") s.status = "undecided";
    s.readBy = by;
    return read.want.length > 0 || read.science || read.undecided || read.avoid.length > 0 || read.family.length > 0;
  }

  function answerDiscovery(question, typed, v, tappedUnsure, checked, selected = {}) {
    const kind = question.discovery;
    const tapped = tappedDiscovery(kind, tappedUnsure ? {} : selected);
    const unsure = tappedUnsure || tapped.undecided || (typed !== "" && isUnsure(typed));
    if (!typed && !unsure && !tapped.any) return { type: "empty" };
    const d = state.discovery;
    const by = v ? "ai" : tapped.any && !typed ? "tap" : "rules";
    let understood = false;

    if (kind === "stream" || kind === "stream_reason") {
      const read = mergeTapped(mergeStream(typed ? readStreamPreference(typed) : readStreamPreference(""), v?.streamPreference), tapped);
      if (kind === "stream") understood = noteStream(unsure && !read.want.length ? { ...read, undecided: true } : read, question.id, by);
      else if (read.want.length || read.avoid.length) noteStream(read, question.id, by);
      // The reader's own reasons: a family pushing a different stream is never the student's reason.
      const reasons = [...new Set([...(typed ? readStreamPreference(typed).reasons : []), ...(v?.streamReasons ?? []), ...tapped.reasons])]
        .filter((r) => !(r === "parents" && d.stream.family.length && d.stream.want.length && !d.stream.want.some((w) => d.stream.family.includes(w) || (d.stream.family.includes("SCIENCE") && ["PCM", "PCB"].includes(w)))));
      for (const r of reasons) if (!d.stream.reasons.includes(r)) d.stream.reasons.push(r);
      understood ||= reasons.length > 0;
    }
    if (kind === "subjects" || kind === "subject_clarify") {
      const rules = readSubjectViews(typed, { bareMeans: kind === "subjects" ? "like" : null });
      const read = v?.subjectViews?.length ? [...v.subjectViews, ...rules.filter((r) => !v.subjectViews.some((x) => x.subject === r.subject))] : rules;
      // A view the student tapped is theirs; the words only add subjects they did not tap.
      const views = [...tapped.views, ...read.filter((r) => !tapped.views.some((t) => t.subject === r.subject))];
      for (const { subject, view, reason } of views) {
        const entry = d.subjects[subject] ??= { views: [], reasons: [], questionIds: [] };
        if (!entry.views.includes(view)) entry.views.push(view);
        if (reason && !entry.reasons.includes(reason)) entry.reasons.push(reason);
        if (!entry.questionIds.includes(question.id)) entry.questionIds.push(question.id);
      }
      understood = views.length > 0;
      if (statesStreamPlan(typed)) noteStream(mergeStream(readStreamPreference(typed), v?.streamPreference), question.id, by);
    }
    if (kind === "subject_clarify") {
      const reason = v?.dislikeReason ?? readDislikeReason(typed);
      if (reason) { d.subjectNotes.push({ subject: question.subject, reason, questionId: question.id }); understood = true; }
    }
    if (kind === "future") understood = true;
    if (kind === "goal") {
      const before = d.tasks.length;
      noteTasks(question.id, typed, v?.tasks, by);
      const named = d.tasks.slice(before).filter((t) => t.polarity === "positive");
      const prestige = mentionsPrestige(typed);
      Object.assign(d.goal, {
        careerId: question.careerId ?? null, clusterId: question.clusterId ?? null,
        // Not answering is not the same as not knowing what the work involves.
        tasks: named.map((t) => t.task), describesTasks: named.length > 0 ? true : typed && !unsure && !isVague(typed) ? false : null,
        commitment: v?.commitment ?? readCommitment(typed),
        attraction: v?.attraction ?? (named.length && prestige ? "mixed" : named.length ? "work" : prestige ? "prestige" : null),
      });
      understood = named.length > 0 || d.goal.attraction !== null;
    }
    if (kind === "experiment") {
      const before = d.tasks.length;
      noteTasks(question.id, typed, v?.tasks, by);
      const engaged = engagedWith(typed) || (v?.quality === "useful");
      d.experiments.push({ experimentId: question.experimentId, clusterId: question.clusterId, engaged, tasks: d.tasks.slice(before).filter((t) => t.polarity === "positive").map((t) => t.task), enjoyed: null, wouldRepeat: null, signal: "unclear" });
      understood = engaged;
    }
    if (kind === "reflect") {
      const rules = readReflection(typed);
      const r = { enjoyed: v?.reflection?.enjoyed ?? rules.enjoyed, wouldRepeat: v?.reflection?.wouldRepeat ?? rules.wouldRepeat };
      const record = d.experiments.find((e) => e.experimentId === question.experimentId);
      if (record) {
        Object.assign(record, r);
        // One activity is a hint, never proof. "supports" needs enjoyment and no wish to stop.
        record.signal = r.enjoyed === "yes" && r.wouldRepeat !== "no" && record.engaged ? "supports"
          : r.enjoyed === "no" || r.wouldRepeat === "no" ? "against" : "unclear";
      }
      understood = r.enjoyed !== null || r.wouldRepeat !== null;
    }
    if (kind !== "goal" && kind !== "experiment" && typed) noteTasks(question.id, typed, v?.tasks, by);
    if (kind === "future" && typed) noteFuture(question.id, readFutureSelf(typed), v?.future);

    const quality = understood ? "useful" : unsure ? "unsure" : isVague(typed) ? "vague" : "not_understood";
    if (typed) state.transcript.push({ questionId: question.id, text: typed, readBy: by, reason: checked && !checked.ok ? checked.reason : null, evidenceIds: [] });
    state.answers.push({
      questionId: question.id, answersAs: question.id, topic: question.topic, quality, options: [], evidenceIds: [], discovery: true,
      private: d.stream.family.length > 0 && (kind === "stream" || kind === "stream_reason"),
    });
    state.revising = false;
    advance();
    return { type: "accepted", quality, ...(v ? { readBy: "ai" } : {}) };
  }

  // Cards tapped on a discovery question, as the same readings the words would give.
  // Q13: { want: [PCM | PCB | SCIENCE | COMMERCE | ARTS | UNDECIDED], family: [... | NONE] }
  // Q14: { views: { subject: like | dislike | curious } }      DS-STREAM-WHY: { reasons: [...] }
  function tappedDiscovery(kind, selected = {}) {
    const list = (key, allowed) => [...new Set(Array.isArray(selected?.[key]) ? selected[key] : [])].filter((x) => allowed.includes(x));
    const streams = ["PCM", "PCB", "COMMERCE", "ARTS"];
    const out = { want: [], science: false, undecided: false, family: [], reasons: [], views: [], any: false };
    if (kind === "stream" || kind === "stream_reason") {
      const want = list("want", [...streams, "SCIENCE", "UNDECIDED"]);
      out.want = want.filter((x) => streams.includes(x)).slice(0, 2);
      out.science = want.includes("SCIENCE") && !out.want.some((x) => x === "PCM" || x === "PCB");
      out.undecided = want.includes("UNDECIDED") && !out.want.length && !out.science;
      out.family = list("family", [...streams, "SCIENCE"]).slice(0, 2);
      out.reasons = list("reasons", Object.keys(STREAM_REASONS));
      out.any = want.length > 0 || out.family.length > 0 || out.reasons.length > 0 || list("family", ["NONE"]).length > 0;
    }
    if (kind === "subjects") {
      const raw = selected?.views && typeof selected.views === "object" && !Array.isArray(selected.views) ? selected.views : {};
      out.views = Object.entries(raw).filter(([subject, view]) => isSubject(subject) && ["like", "dislike", "curious"].includes(view))
        .map(([subject, view]) => ({ subject, view, reason: null }));
      out.any = out.views.length > 0;
    }
    return out;
  }

  // A stream the student tapped is their own wish; one tapped for their family is the family's.
  function mergeTapped(read, tapped) {
    if (!tapped.any) return read;
    const family = [...new Set([...read.family, ...tapped.family])];
    const avoid = read.avoid;
    const want = [...new Set([...tapped.want, ...read.want])].filter((x) => !avoid.includes(x));
    const science = (tapped.science || read.science) && !want.some((x) => x === "PCM" || x === "PCB") && !avoid.includes("PCM");
    return { ...read, want, family, science, undecided: !want.length && !science && (tapped.undecided || read.undecided), tentative: read.tentative };
  }

  // ---- Journey answers (journey.mjs): never scoring evidence, never discovery evidence ----
  // Nothing here touches the evidence, the tasks, the stream plans or the subjects the stream
  // decision reads. Typed words are read only for the fields and approaches they name.

  function answerJourney(question, typed, raw, tappedUnsure) {
    const j = state.discovery.journey;
    let understood = false;
    if (question.cards === "fields") {
      const tapped = readFieldsAnswer(raw ?? {});
      const worded = typed ? fieldsFromText(typed) : [];
      const list = tapped.fields.map((fieldId) => ({ fieldId, lens: tapped.lenses[fieldId] ?? null, depth: tapped.depth[fieldId] ?? null, from: "tap" }));
      for (const w of worded) if (!list.some((x) => x.fieldId === w.fieldId)) list.push({ ...w, depth: null, from: "words" });
      j.fields = list.slice(0, 3);
      understood = j.fields.length > 0;
    }
    if (question.cards === "scenario") {
      const allowed = [question.scenarioId, question.secondScenarioId].filter(Boolean);
      const tapped = readScenarioAnswer(raw ?? {}, allowed).map((c) => ({ ...c, from: "tap" }));
      if (!tapped.length && typed) {
        const approach = scenarioFromText(question.scenarioId, typed);
        if (approach) tapped.push({ scenarioId: question.scenarioId, approach, reason: null, from: "words" });
      }
      j.scenarios = tapped;
      understood = tapped.length > 0;
    }
    const unsure = tappedUnsure || (!understood && typed !== "" && isUnsure(typed));
    if (!understood && !typed && !unsure) return { type: "empty" };
    if (!understood && !j.unsure.includes(question.id)) j.unsure.push(question.id);
    const quality = understood ? "useful" : unsure ? "unsure" : isVague(typed) ? "vague" : "not_understood";
    if (typed) state.transcript.push({ questionId: question.id, text: typed, readBy: "rules", reason: null, evidenceIds: [] });
    state.answers.push({ questionId: question.id, answersAs: question.id, topic: question.topic, quality, options: [], evidenceIds: [], discovery: true, journey: true, private: false });
    state.revising = false;
    advance();
    return { type: "accepted", quality };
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
      answerIds: state.answers.filter((a) => !a.discovery).flatMap((a) => (a.options.length
        ? a.options.map((o) => `${a.questionId}.${o.part}.${o.id}`) : [`${a.questionId}.${a.quality}`])).sort(),
      aptitude: { status: "not_started", formVersion: null, domains: {} },
      discovery: { ...structuredClone(state.discovery), goalStatus: goalStatus(), outlook: state.outlook },
    };
  }

  // Whether the student has a specific goal, several, a broad direction, or none yet.
  function goalStatus() {
    const own = state.aspirations.filter((a) => a.influence !== "family");
    const jobs = own.filter((a) => a.type === "profession" && (a.careerId || a.clusterId));
    if (jobs.length > 1) return "multiple";
    if (jobs.length === 1) return state.curious.filter((id) => id !== (jobs[0].clusterId ?? CAREER_AREA(jobs[0].careerId))).length > 1 ? "multiple" : "specific";
    if (state.curious.length || own.some((a) => a.similarWork === "yes" || a.type === "profession")) return "broad";
    return "none";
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
    state.sections = state.asked.reduce((list, q) => [...list, sectionOf(q, list.at(-1))], []);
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
      const section = current ? state.sections.at(-1) : null;
      return { number, about: Math.max(ABOUT, number), section, sectionIndex: section ? SECTION_IDS.indexOf(section) : SECTION_IDS.length };
    },
    askedIds: () => state.asked.map((q) => q.id),
    answers: () => structuredClone(state.answers),
    transcript: () => structuredClone(state.transcript),
    result: () => {
      const p = profile();
      return {
        profile: p,
        // What the six sections showed together (journey-evidence.mjs). For the summary only.
        journey: buildEvidenceLayer(p, { answers: state.answers }),
        ruledOut: { clusterIds: [...state.avoid], careerIds: [], science: rejectsScienceOverall() },
        summary: summarise(p, { answers: state.answers.filter((a) => !a.discovery), outlook: state.outlook, avoid: [...state.avoid], contradictions: state.contradictions, hasFamilyView: state.family.length > 0 || p.aspirations.some((a) => a.influence === "family"),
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

const CAREER_AREA = (careerId) => CAREER_BY_ID.get(careerId)?.clusterId ?? null;
