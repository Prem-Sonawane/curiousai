// The final stream decision: always exactly one of PCM, PCB, Commerce or Arts.
//
// Every rule is here, so nothing about the decision is hidden in display code, and no AI is
// involved. It adds no new score or weight. It works in four steps:
//
//   1. Rule out streams the student said no to: Science if they rejected Science, and any stream
//      they said they do not want. If that would rule out everything, only the Science rule stays.
//   1b. Keep only streams that something the student said points to specifically: a supported career
//      area whose main route is that stream, a liked subject only that stream teaches, their own
//      preference, or a goal only that stream keeps open. If no stream has such evidence, all stay.
//      (Without this, disliking Maths could make PCB "win" for a student who never mentioned Biology.)
//   2. Take the stream fits from score-streams.mjs (unchanged formula), and find the streams within
//      NEAR_POINTS of the best one. If the study direction (study-direction.mjs) names a primary
//      stream and nothing else is that close, it is the decision: "decided by the evidence".
//   3. Otherwise compare the close streams on these questions, in this order, keeping only the
//      streams that do best on each, until one is left:
//        a. subjects they said they do not want to study (fewer is better)
//        b. their own career goals, and chosen careers their answers support, that the stream keeps open
//        c. Class 11 and 12 subjects they like or are curious about
//        d. kinds of work (tasks) they said they enjoy, and the future they pictured
//        e. what the career activity showed
//        f. a stream preference of their own (an interest or a career goal, not family, friends or prestige)
//        g. the higher stream fit
//        h. the answer fingerprint, never the table order, so Science is never a default
//   4. Confidence: "high" when the study direction was strong and decided alone, "medium" when it was
//      moderate, or when step 3 decided between close streams on subjects or goals, and "low"
//      otherwise. Every reason for doubt is listed.
//
// Aspirations and chosen careers can only help choose between streams that are already close.
// They never add a stream, and they never change a fit.

import { CLUSTERS } from "./taxonomy.mjs";
import { answerFingerprint, toEngineInput } from "./profile.mjs";
import { compareBySeed } from "./score-clusters.mjs";
import { scoreStreams } from "./score-streams.mjs";
import { scoreClusters } from "./score-clusters.mjs";
import { AREA_LABELS } from "./labels.mjs";
import { recommendStudyDirection } from "./study-direction.mjs";
import { CLASS12_SUBJECTS, STREAM_COMBINATIONS, STREAM_IDS, STREAM_LABELS } from "./pathways.mjs";
import { LIBRARY, LIBRARY_BY_ID, LIBRARY_FOR_CAREER, streamAccess } from "./career-library.mjs";
import { matchCareers, taskProfile } from "./career-match.mjs";
import { TASKS } from "./tasks.mjs";
import { STREAM_REASONS } from "./discovery.mjs";

export const NEAR_POINTS = 6; // the same "close" as score-streams.mjs
const SCIENCE = ["PCM", "PCB"];
const GENUINE_REASONS = ["own_interest", "career_goal"];
const OUTSIDE_REASONS = ["parents", "peers", "prestige"];
const FACTORS = ["subjects_avoided", "goals", "subjects_liked", "tasks", "experiment", "preference", "fit", "fingerprint"];
const FACTOR_TEXT = {
  subjects_avoided: "the subjects you said you would rather not study",
  goals: "which of your career goals each stream keeps open",
  subjects_liked: "the Class 11 and 12 subjects you liked",
  tasks: "the kind of work you said you enjoy",
  experiment: "what the career activity showed",
  preference: "the stream you said you were leaning towards",
  fit: "a small difference in the overall evidence",
  fingerprint: "a fixed tie-break, because the evidence was equal",
};
const DOUBTS = {
  ENDED_EARLY: "The conversation ended early, so some questions were not asked.",
  OPEN_CONTRADICTION: "Some of your answers pointed in different directions, and that is not settled yet.",
  LOW_SCORE: "Your answers so far do not point strongly to any one stream.",
  THREE_CLOSE: "Three or more streams were close to each other.",
  LEADER_NOT_STREAM_DEPENDENT: "Your strongest interests can be followed through more than one stream.",
  LOW_EVIDENCE: "There was not yet enough evidence from different questions to be sure.",
};

// A liked school subject (scoring vocabulary) and Class 11 subjects that only one stream teaches.
const OWN_SUBJECT = { PCM: "maths", PCB: "biology", COMMERCE: "economics_money", ARTS: "social_science" };
const UNIQUE_SUBJECTS = {
  PCM: ["maths"], PCB: ["biology", "biotechnology"], COMMERCE: ["accountancy", "business_studies"],
  ARTS: ["history", "political_science", "geography", "psychology", "sociology", "fine_arts"],
};
const subjectsOf = (stream) => {
  const c = STREAM_COMBINATIONS[stream];
  return [...c.core.filter((s) => s !== "english"), ...(c.chooseFrom ?? [])];
};
const has = (views, subject, kinds) => (views[subject]?.views ?? []).some((v) => kinds.includes(v));
// "Not for me" counts against a stream only for the subject itself, never for exams, marks or nerves.
const genuinelyAvoided = (views, subject) => has(views, subject, ["dislike"])
  && !(views[subject].reasons ?? []).some((r) => ["exam_pressure", "confidence", "exposure", "teaching", "difficulty"].includes(r));

/**
 * profile:   the interview profile (with discovery evidence)
 * ruledOut:  what the student said no to
 * picks:     the student's own top five library careers (career-library.mjs IDs)
 *
 * Returns {
 *   primary, label, confidence ("high" | "medium" | "low"), decidedBy (a factor ID or "evidence"),
 *   supporting: [{ id, text }], against: [{ id, text }], tradeOff: text or null,
 *   preference: { status, streams, reasons, matches, text },
 *   goals: [{ careerId, title, source, status, text }], subjects: { core, optional, chooseFrom, liked, avoided, curious, difficult },
 *   alternatives: [{ stream, label, text }], limitations: [text], comparison: [{ stream, label, fit, excluded }],
 *   excluded: { stream: reason }
 * }
 */
export function decideStream(profile, { ruledOut = {}, picks = [] } = {}) {
  const seed = answerFingerprint(profile);
  const input = toEngineInput(profile);
  const d = profile?.discovery ?? {};
  const views = d.subjects ?? {};
  const stated = d.stream ?? { want: [], avoid: [], family: [], reasons: [], status: "unknown" };
  const direction = recommendStudyDirection(profile, { ruledOut, rankedIds: picks });
  const outcome = scoreStreams({ ...profile, sessionId: seed });
  const fits = Object.fromEntries(outcome.streamScores.map((s) => [s.streamId, s.fit]));

  // ---- 1. What is ruled out ----
  const excluded = {};
  if (ruledOut.science) for (const s of SCIENCE) excluded[s] = "science_rejected";
  for (const s of stated.avoid ?? []) if (!excluded[s]) excluded[s] = "stream_avoided";
  if (STREAM_IDS.every((s) => excluded[s])) for (const s of STREAM_IDS) if (excluded[s] === "stream_avoided") delete excluded[s];
  const allowed = STREAM_IDS.filter((s) => !excluded[s]);

  // ---- 1b. Streams the student's own words point to ----
  const { ranked } = matchCareers(profile, { ruledOut });
  const tasks = taskProfile(profile);
  const goalCareers = goalsOf(input, picks, ranked);
  // Every career the student named or chose is checked against the stream and warned about,
  // even those their answers do not support yet (which never steer the decision).
  const watched = goalsOf(input, picks, ranked, { allPicks: true });
  // Only well-supported areas: a faint early hint (a liking for physics touching nature) is not a pointer.
  const areas = scoreClusters({ ...profile, aptitude: undefined, sessionId: seed }).filter((c) => c.fit > 50 && ["strong", "moderate"].includes(c.confidence));
  const specific = (s) => areas.some((c) => CLUSTERS[c.clusterId].streams[s] === 1)
    || (input.values.subject[OWN_SUBJECT[s]] ?? 0) >= 0.3
    || UNIQUE_SUBJECTS[s].some((x) => has(views, x, ["like", "curious", "willing"]))
    || ownPreference(stated).includes(s)
    || goalCareers.some((g) => g.source === "named" && streamAccess(g.careerId)[s].status === "open" && STREAM_IDS.some((o) => streamAccess(g.careerId)[o].status === "closed"));
  const pointed = allowed.filter(specific);
  const candidates = pointed.length ? pointed : allowed;

  // ---- 2. The evidence leader ----
  const best = Math.max(...candidates.map((s) => fits[s]));
  const near = candidates.filter((s) => best - fits[s] <= NEAR_POINTS);
  const leader = direction.primary && candidates.includes(direction.primary) ? direction.primary : null;
  const score = {
    subjects_avoided: (s) => -subjectsOf(s).filter((x) => genuinelyAvoided(views, x)).length * (s === "ARTS" ? 0.5 : 1),
    goals: (s) => goalCareers.reduce((n, g) => n + ({ open: 1, check: 0.5, with_elective: 0.5, closed: -1 }[streamAccess(g.careerId)[s].status]), 0),
    subjects_liked: (s) => subjectsOf(s).filter((x) => has(views, x, ["like", "curious", "willing"])).length
      - subjectsOf(s).filter((x) => genuinelyAvoided(views, x)).length,
    tasks: (s) => [...tasks.liked, ...(d.future?.industries ?? []).flatMap((id) => (CLUSTERS[id] ? [`area:${id}`] : []))]
      .reduce((n, t) => n + (t.startsWith("area:") ? CLUSTERS[t.slice(5)].streams[s] === 1 : (TASKS[t]?.clusters ?? []).some((c) => CLUSTERS[c].streams[s] === 1)), 0)
      - tasks.disliked.filter((t) => TASKS[t].clusters.every((c) => CLUSTERS[c].streams[s] === 1)).length,
    experiment: (s) => (d.experiments ?? []).reduce((n, e) => n + (CLUSTERS[e.clusterId]?.streams[s] === 1 ? { supports: 1, against: -1 }[e.signal] ?? 0 : 0), 0),
    preference: (s) => (ownPreference(stated).includes(s) ? 1 : 0),
    fit: (s) => fits[s],
    fingerprint: () => 0,
  };

  // ---- 3. Deciding ----
  let primary, decidedBy;
  if (leader && near.length === 1 && near[0] === leader) { primary = leader; decidedBy = "evidence"; }
  else {
    let left = leader && !near.includes(leader) ? [leader] : near;
    decidedBy = "evidence";
    for (const factor of FACTORS) {
      if (left.length === 1) break;
      if (factor === "fingerprint") { left = [...left].sort((a, b) => compareBySeed(a, b, seed)).slice(0, 1); decidedBy = factor; break; }
      const top = Math.max(...left.map(score[factor]));
      const kept = left.filter((s) => score[factor](s) === top);
      if (kept.length < left.length) decidedBy = factor;
      left = kept;
    }
    primary = left[0];
  }

  // ---- 4. Confidence and what to say ----
  const others = near.filter((s) => s !== primary);
  const confidence = decidedBy === "evidence" && direction.state === "strong" && !others.length ? "high"
    : (decidedBy === "evidence" && direction.state !== "mixed") || (leader && ["subjects_avoided", "goals", "subjects_liked"].includes(decidedBy)) ? "medium"
    : "low";

  const limitations = [...new Set(outcome.streamOutcome.reasonCodes.map((c) => DOUBTS[c]).filter(Boolean))];
  if (!Object.keys(views).length) limitations.push("We did not learn much about which Class 11 and 12 subjects you would enjoy.");
  if (!picks.length) limitations.push("You did not choose your five favourite careers, so they could not be compared with your answers.");
  if (stated.status === "unknown") limitations.push("We do not know yet which stream you were thinking about yourself.");
  if (confidence === "low" && !limitations.length) limitations.push("The evidence is still thin, so treat this as a starting point to discuss.");

  const preference = preferenceView(stated, primary);
  return {
    primary, label: STREAM_LABELS[primary], confidence, decidedBy,
    supporting: supportFor(primary, { direction, views, tasks, goalCareers, d, preference }),
    against: againstFor(primary, { views, goalCareers: watched, tasks, d, stated }),
    tradeOff: others.length && decidedBy !== "evidence"
      ? `${list(others.map((s) => STREAM_LABELS[s]))} ${others.length > 1 ? "were" : "was"} close. ${STREAM_LABELS[primary]} was chosen because of ${FACTOR_TEXT[decidedBy]}${["fit", "fingerprint"].includes(decidedBy) ? ", so talk this through with a counsellor before you decide" : ""}.`
      : others.length ? `${list(others.map((s) => STREAM_LABELS[s]))} ${others.length > 1 ? "are" : "is"} also close, so compare before you decide.` : null,
    preference,
    goals: watched.map((g) => ({ ...g, status: streamAccess(g.careerId)[primary].status, missing: streamAccess(g.careerId)[primary].missing })),
    subjects: subjectView(primary, views),
    alternatives: allowed.filter((s) => s !== primary).sort((a, b) => fits[b] - fits[a]).slice(0, 2)
      .map((s) => ({ stream: s, label: STREAM_LABELS[s], text: alternativeText(s, { fits, primary, views, goalCareers }) })),
    limitations,
    comparison: STREAM_IDS.map((s) => ({ stream: s, label: STREAM_LABELS[s], fit: fits[s], excluded: excluded[s] ?? null })),
    excluded,
    // Streams left out because nothing the student said points to them (step 1b).
    unpointed: pointed.length ? allowed.filter((s) => !pointed.includes(s)) : [],
    pcmbNote: [primary, ...others].some((s) => s === "PCM") && [primary, ...others].some((s) => s === "PCB")
      && (input.values.subject.maths ?? 0) > 0 && (input.values.subject.biology ?? 0) > 0
      ? "Some schools offer Physics, Chemistry, Maths and Biology together (PCMB), which keeps both engineering and medical routes open. Ask your school if it does." : null,
  };
}

// Career goals of the student's own (never a family's wish), and the chosen careers their answers
// support. A chosen career the answers do not support never steers the stream: picks are
// aspirations, and the shelf a pick sits on is never a vote for that stream.
function goalsOf(input, picks, ranked, { allPicks = false } = {}) {
  const goals = [];
  for (const a of input.aspirations) {
    if (a.influence === "family" || a.type !== "profession") continue;
    // A named career, or a field of work ("engineering"), read through a library career in that field.
    const id = LIBRARY_FOR_CAREER[a.careerId] ?? (a.clusterId ? LIBRARY.find((c) => c.clusterId === a.clusterId)?.id : null);
    const title = LIBRARY_FOR_CAREER[a.careerId] ? LIBRARY_BY_ID.get(id)?.title : a.clusterId ? `${AREA_LABELS[a.clusterId]} work` : null;
    if (id && !goals.some((g) => g.careerId === id)) goals.push({ careerId: id, title, source: "named" });
  }
  for (const id of picks) {
    const r = ranked.find((x) => x.careerId === id);
    if (r && (allPicks ? r.status !== "set_aside" : r.status === "aligned") && !goals.some((g) => g.careerId === id)) goals.push({ careerId: id, title: LIBRARY_BY_ID.get(id).title, source: "chosen" });
  }
  return goals;
}

const ownPreference = (stated) => {
  const reasons = stated.reasons ?? [];
  const genuine = reasons.some((r) => GENUINE_REASONS.includes(r)) || !reasons.some((r) => OUTSIDE_REASONS.includes(r));
  if (!genuine) return [];
  return stated.status === "considering_science" ? SCIENCE : stated.want ?? []; // a lean counts only as a tie-break, like any preference
};

function preferenceView(stated, primary) {
  const streams = stated.status === "considering_science" ? ["SCIENCE"] : stated.want ?? [];
  const named = streams.map((s) => (s === "SCIENCE" ? "Science" : STREAM_LABELS[s]));
  const matches = streams.includes(primary) || (streams.includes("SCIENCE") && SCIENCE.includes(primary));
  const why = (stated.reasons ?? []).map((r) => STREAM_REASONS[r]).filter(Boolean);
  const outside = (stated.reasons ?? []).filter((r) => OUTSIDE_REASONS.includes(r));
  const text = stated.status === "undecided" || stated.status === "unknown" ? "You had not decided on a stream yet, and that is completely fine."
    : matches ? `You were already thinking about ${named.join(" or ")}, and your answers support that.`
    : `You were thinking about ${named.join(" or ")}. Your answers point more towards ${STREAM_LABELS[primary]}, so it is worth comparing the two carefully.`;
  const note = outside.length && !(stated.reasons ?? []).some((r) => GENUINE_REASONS.includes(r))
    ? " Your reasons were mostly about other people's views, so we did not count your preference as evidence on its own." : "";
  return { status: stated.status ?? "unknown", streams, reasons: stated.reasons ?? [], why, matches, text: text + note, familyWish: (stated.family ?? []).length > 0 };
}

function subjectView(stream, views) {
  const c = STREAM_COMBINATIONS[stream];
  const label = (ids) => ids.map((id) => CLASS12_SUBJECTS[id]);
  const all = [...c.core, ...(c.chooseFrom ?? []), ...c.optional];
  return {
    core: label(c.core), chooseFrom: label(c.chooseFrom ?? []), optional: label(c.optional),
    liked: label(all.filter((s) => has(views, s, ["like"]))),
    curious: label(all.filter((s) => has(views, s, ["curious", "willing"]))),
    difficult: label(all.filter((s) => has(views, s, ["difficult"]) || (has(views, s, ["dislike"]) && !genuinelyAvoided(views, s)))),
    avoided: label(all.filter((s) => genuinelyAvoided(views, s))),
  };
}

function supportFor(stream, { direction, views, tasks, goalCareers, d, preference }) {
  const items = [];
  if (direction.primary === stream) items.push(...direction.reasons.filter((r) => !r.id.startsWith("ranked:")));
  const liked = subjectsOf(stream).filter((s) => has(views, s, ["like", "curious", "willing"]));
  if (liked.length) items.push({ id: `subjects:${liked.join("+")}`, text: `You said you would enjoy or are curious about ${list(liked.map((s) => CLASS12_SUBJECTS[s]))}, which this stream includes.` });
  const open = goalCareers.filter((g) => streamAccess(g.careerId)[stream].status === "open");
  if (open.length) items.push({ id: `goals:${open.map((g) => g.careerId).join("+")}`, text: `It keeps open ${list(open.map((g) => lowerFirst(g.title)))}, which you ${open.some((g) => g.source === "named") ? "mentioned or chose" : "chose"}.` });
  const work = tasks.liked.filter((t) => TASKS[t].clusters.some((c) => CLUSTERS[c].streams[stream] === 1));
  if (work.length) items.push({ id: `tasks:${work.join("+")}`, text: `You said you enjoy ${list(work.slice(0, 3).map((t) => TASKS[t].label))}, which is common in careers this stream leads to.` });
  const tried = (d.experiments ?? []).find((e) => e.signal === "supports" && CLUSTERS[e.clusterId]?.streams[stream] === 1);
  if (tried) items.push({ id: `experiment:${tried.experimentId}`, text: "You enjoyed the activity you tried in the chat, which is linked to this direction. One activity is only a first hint." });
  if (preference.matches) items.push({ id: "preference", text: "It matches the stream you were already thinking about." });
  return dedupe(items).slice(0, 6);
}

function againstFor(stream, { views, goalCareers, tasks, d, stated }) {
  const items = [];
  const avoided = subjectsOf(stream).filter((s) => genuinelyAvoided(views, s));
  if (avoided.length) items.push({ id: `avoided:${avoided.join("+")}`, text: `You said ${list(avoided.map((s) => CLASS12_SUBJECTS[s]))} ${avoided.length > 1 ? "are" : "is"} not for you, and ${avoided.length > 1 ? "they are" : "it is"} part of this stream.` });
  const hard = subjectsOf(stream).filter((s) => has(views, s, ["difficult"]) || (has(views, s, ["dislike"]) && !genuinelyAvoided(views, s)));
  if (hard.length) items.push({ id: `difficult:${hard.join("+")}`, text: `${list(hard.map((s) => CLASS12_SUBJECTS[s]))} ${hard.length > 1 ? "feel" : "feels"} hard right now. That is about confidence or exams, not a lack of interest, and it can change with support.` });
  for (const g of goalCareers) {
    const a = streamAccess(g.careerId)[stream];
    if (a.status === "closed") items.push({ id: `closed:${g.careerId}`, text: `${g.title} usually needs ${list(a.missing.map((s) => CLASS12_SUBJECTS[s]))}, which this stream does not include.` });
    if (a.status === "with_elective") items.push({ id: `elective:${g.careerId}`, text: `${g.title} would need ${list(a.missing.map((s) => CLASS12_SUBJECTS[s]))} as an extra subject, which not every school offers.` });
  }
  const disliked = tasks.disliked.filter((t) => TASKS[t].clusters.some((c) => CLUSTERS[c].streams[stream] === 1));
  if (disliked.length) items.push({ id: `tasks:${disliked.join("+")}`, text: `You said you do not enjoy ${list(disliked.map((t) => TASKS[t].label))}, which some careers from this stream involve.` });
  const tried = (d.experiments ?? []).find((e) => e.signal === "against" && CLUSTERS[e.clusterId]?.streams[stream] === 1);
  if (tried) items.push({ id: `experiment:${tried.experimentId}`, text: "You did not enjoy the activity linked to this direction. One activity is not proof, but it is worth noticing." });
  if (stated.want?.length && !stated.want.includes(stream) && !(stated.status === "considering_science" && SCIENCE.includes(stream))) {
    items.push({ id: "preference", text: "It is not the stream you were thinking about, so compare it with your own choice." });
  }
  return dedupe(items).slice(0, 5);
}

function alternativeText(stream, { fits, primary, views, goalCareers }) {
  const gap = fits[primary] - fits[stream];
  const open = goalCareers.filter((g) => streamAccess(g.careerId)[stream].status === "open" && streamAccess(g.careerId)[primary].status !== "open");
  const liked = subjectsOf(stream).filter((s) => has(views, s, ["like", "curious"]));
  const why = [
    open.length ? `It would keep ${list(open.map((g) => lowerFirst(g.title)))} open` : null,
    liked.length ? `it includes ${list(liked.map((s) => CLASS12_SUBJECTS[s]))}, which you liked` : null,
  ].filter(Boolean);
  const reason = why.length ? `${why.join(", and ")}.` : "It also connects with some of your answers.";
  const notChosen = gap <= NEAR_POINTS ? "It was close, but the comparison above favoured the recommended stream." : "Your answers gave it less support overall.";
  return `${reason[0].toUpperCase()}${reason.slice(1)} ${notChosen}`;
}

const lowerFirst = (text) => text[0].toLowerCase() + text.slice(1);
const list = (items) => (items.length < 2 ? items[0] ?? "" : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const dedupe = (items) => items.filter((x, i) => items.findIndex((y) => y.id === x.id) === i);
