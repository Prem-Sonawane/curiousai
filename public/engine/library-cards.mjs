// What a student reads about each of the 20 library careers, on the card, in the detailed view
// and in the report. Built from local content and the student's structured evidence only:
// no AI, no typed words, no scores.
//
// The card itself is neutral, so it does not steer which careers the student picks as their own.
// How a career connects with their answers is in the detailed view and in the report.

import { AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS } from "./labels.mjs";
import { ACCESS_TEXT, CLASS12_SUBJECTS, DEGREES, STREAM_IDS, STREAM_LABELS } from "./pathways.mjs";
import { LIBRARY, LIBRARY_BY_ID, streamAccess } from "./career-library.mjs";
import { matchCareers } from "./career-match.mjs";
import { TASKS } from "./tasks.mjs";

export const MATCH_LABELS = Object.freeze({
  aligned: "Connects well with your answers",
  explore: "Worth exploring",
  set_aside: "Set aside for now",
});
const SET_ASIDE = {
  area_avoided: "You said you would rather avoid this area of work.",
  science_rejected: "This career needs Science, and you said Science is not for you.",
};

const first = (text) => text[0].toUpperCase() + text.slice(1);
const list = (items) => (items.length < 2 ? items[0] ?? "" : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Why a career connects with the student's answers, and what may not suit them. Engine IDs in, plain sentences out. */
export function matchText(entry) {
  const reasons = [];
  if (entry.tasksLiked.length) reasons.push({ id: `tasks:${entry.tasksLiked.join("+")}`, text: `You said you enjoy ${list(entry.tasksLiked.map((t) => TASKS[t].label))}, a big part of this work.` });
  if (entry.interests.length) reasons.push({ id: `interests:${entry.interests.join("+")}`, text: `It builds on your interest in ${list(entry.interests.map((i) => INTEREST_LABELS[i]))}.` });
  if (["strong", "moderate"].includes(entry.confidence)) reasons.push({ id: `area:${entry.areaId}`, text: `Several answers point to ${AREA_LABELS[entry.areaId].toLowerCase()}.` });
  if (entry.experiment?.signal === "supports") reasons.push({ id: `experiment:${entry.experiment.experimentId}`, text: "You enjoyed the activity in the chat that is linked to this kind of work." });
  if (!entry.tasksLiked.length && entry.tasksInferred.length) reasons.push({ id: `inferred:${entry.tasksInferred.join("+")}`, text: `Your interests suggest you may enjoy ${list(entry.tasksInferred.map((t) => TASKS[t].label))}. That is our inference, so check it for yourself.` });

  const mismatches = [];
  if (entry.setAsideBecause) mismatches.push({ id: `set_aside:${entry.setAsideBecause}`, text: SET_ASIDE[entry.setAsideBecause] });
  if (entry.tasksDisliked.length) mismatches.push({ id: `disliked:${entry.tasksDisliked.join("+")}`, text: `It involves ${list(entry.tasksDisliked.map((t) => TASKS[t].label))}, which you said you do not enjoy.` });
  if (entry.conflicts.length) mismatches.push({ id: `conditions:${entry.conflicts.join("+")}`, text: `It can involve ${list(entry.conflicts.map((c) => CONDITION_LABELS[c].toLowerCase()))}, which you wanted to avoid.` });
  if (entry.experiment?.signal === "against") mismatches.push({ id: `experiment:${entry.experiment.experimentId}`, text: "You did not enjoy the activity linked to this kind of work. One activity is not proof." });
  if (!reasons.length && !mismatches.length) mismatches.push({ id: "no_evidence", text: "Your answers did not say much about this kind of work yet." });
  return { reasons: reasons.slice(0, 4), mismatches: mismatches.slice(0, 3) };
}

/** Where each degree route stands for each stream, in words. */
export function pathwaysFor(careerId) {
  const c = LIBRARY_BY_ID.get(careerId);
  const access = streamAccess(careerId);
  return {
    degrees: c.degrees.map((id) => ({ id, name: DEGREES[id].name, exams: [...DEGREES[id].exams], note: DEGREES[id].note })),
    routes: [...c.routes],
    streams: STREAM_IDS.map((s) => ({
      stream: s, label: STREAM_LABELS[s], status: access[s].status, text: ACCESS_TEXT[access[s].status],
      missing: access[s].missing.map((x) => CLASS12_SUBJECTS[x]),
    })),
  };
}

/** The 20 cards, grouped by shelf, in library order. Each has the short card and the detailed view. */
export function buildLibraryCards(profile, { ruledOut = {} } = {}) {
  const { ranked } = matchCareers(profile, { ruledOut });
  const cards = LIBRARY.map((c) => {
    const entry = ranked.find((r) => r.careerId === c.id);
    return {
      id: c.id, title: c.title, shelf: c.shelf, shelfLabel: STREAM_LABELS[c.shelf],
      areaId: c.clusterId, area: AREA_LABELS[c.clusterId],
      summary: c.description,
      day: [...c.day],
      tasks: c.tasks.map((t) => first(TASKS[t].label)),
      skills: [...c.skills],
      subjects: c.subjects.map((s) => CLASS12_SUBJECTS[s]),
      ...pathwaysFor(c.id),
      match: { status: entry.status, label: MATCH_LABELS[entry.status], ...matchText(entry) },
    };
  });
  return {
    intro: [
      "Here are 20 careers, five filed under each stream. A career is not tied to the stream it is filed under: open one to see which streams can lead to it.",
      "Explore as many as you like. When you are ready, choose your five favourites and put them in order.",
    ],
    shelves: STREAM_IDS.map((s) => ({ stream: s, label: STREAM_LABELS[s], cards: cards.filter((c) => c.shelf === s) })),
    cards,
  };
}
