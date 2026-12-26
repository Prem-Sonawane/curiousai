// Task over title: the kinds of work a student enjoys doing, whatever the job is called.
//
// Task preferences are discovery evidence. They are kept apart from the scoring evidence in
// profile.evidence, so they never change a cluster or stream fit. The career ranking and the
// stream decision read them, by the rules written in career-match.mjs and stream-decision.mjs.
//
// Each task can be:
//   stated    the student said it ("I love explaining things to my brother")
//   inferred  it follows from an interest the interview found. Always shown as an inference
// and positive, negative or uncertain.

import { clauses } from "./signals.mjs";

export const TASKS = Object.freeze({
  building: { label: "building and making things", clusters: ["engineering", "skilled"] },
  problem_solving: { label: "solving problems", clusters: ["engineering", "tech_data", "finance"] },
  researching: { label: "researching and investigating", clusters: ["natural_sci", "humanities", "health"] },
  teaching: { label: "teaching and explaining", clusters: ["humanities", "media"] },
  helping: { label: "helping people", clusters: ["health", "humanities"] },
  designing: { label: "designing and visualising", clusters: ["design", "engineering"] },
  organising: { label: "managing and organising", clusters: ["business", "finance"] },
  leading: { label: "leading teams", clusters: ["business", "law_policy"] },
  analysing: { label: "analysing information", clusters: ["tech_data", "finance", "law_policy"] },
  technology: { label: "working with technology", clusters: ["tech_data", "engineering"] },
  communicating: { label: "communicating and persuading", clusters: ["media", "business", "law_policy"] },
  performing: { label: "performing and creative expression", clusters: ["media", "design"] },
  experimenting: { label: "experimenting and discovering", clusters: ["natural_sci", "engineering", "health"] },
});
export const TASK_IDS = Object.freeze(Object.keys(TASKS));

// A trailing * matches any ending. English, Hinglish and a little Hindi.
const TASK_WORDS = {
  building: ["build*", "make things", "making things", "construct*", "assembl*", "fix*", "repair*", "banana", "banaana", "model*"],
  problem_solving: ["solve*", "solving", "problem*", "puzzle*", "figure out", "figuring out", "logic*", "crack*"],
  researching: ["research*", "investigat*", "find out", "finding out", "discover*", "study why", "explore", "curious why"],
  teaching: ["teach*", "explain*", "tutor*", "padhana", "padhaana", "samjhana", "samjhaana", "mentor*"],
  helping: ["help*", "care for", "caring", "look after", "support people", "madad", "seva", "serve people"],
  designing: ["design*", "draw*", "sketch*", "visuali*", "layout*", "decorat*", "redesign*"],
  organising: ["organis*", "organiz*", "plan*", "manag*", "schedul*", "arrang*", "coordinat*"],
  leading: ["lead*", "captain*", "in charge", "my own team", "boss", "head a", "run a team"],
  analysing: ["analys*", "analyz*", "data", "numbers", "statistic*", "patterns", "compare*", "calculat*"],
  technology: ["coding", "code", "program*", "computer*", "app", "apps", "software", "website*", "robot*", "tech*", "ai", "gadget*"],
  communicating: ["talk*", "convinc*", "persuad*", "speak*", "present*", "debat*", "argu*", "sell*", "pitch*", "write*", "writing"],
  performing: ["perform*", "act*", "sing*", "danc*", "stage", "film*", "music", "creat*"],
  experimenting: ["experiment*", "test*", "lab", "laboratory", "try different", "trial*"],
};

const NEGATIVE = ["not", "dont", "doesnt", "hate", "dislike", "never", "boring", "bored", "avoid", "no", "nahi", "nahin", "pasand nahi"];
const UNSURE = ["maybe", "not sure", "might", "kind of", "sort of", "shayad", "i think"];

// An interest suggests a task, but never proves it: these are always "inferred".
export const INTEREST_TASKS = Object.freeze({
  making_fixing: ["building"], computing: ["technology", "problem_solving"], maths_puzzles: ["problem_solving", "analysing"],
  physical_science: ["experimenting", "researching"], living_world: ["researching"], health_care: ["helping"],
  visual_design: ["designing"], stories_media: ["performing", "communicating"], people_society: ["helping", "researching"],
  debate_fairness: ["communicating"], money_trade: ["analysing", "organising"], organising_leading: ["organising", "leading"],
  sport_movement: [],
});

const pattern = (word) => {
  const stem = word.endsWith("*") ? word.slice(0, -1) : word;
  return new RegExp(` ${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${word.endsWith("*") ? "\\p{L}*" : ""} `, "u");
};
const PATTERNS = Object.fromEntries(Object.entries(TASK_WORDS).map(([id, words]) => [id, words.map((w) => [w, pattern(w)])]));

/**
 * Task preferences stated in one answer, read sentence by sentence.
 * Returns [{ task, polarity: "positive" | "negative" | "uncertain", word }].
 */
export function tasksFromText(text) {
  const found = new Map();
  // Clause by clause, so "computer science sounds interesting, biology is boring" keeps the two feelings apart.
  for (const { words, direction, tentative, family } of clauses(String(text))) {
    if (family) continue; // a family's wish says nothing about what the student enjoys
    const plain = ` ${words.trim()} `;
    const negative = direction < 0 || (NEGATIVE.some((w) => plain.includes(` ${w} `)) && !/ (dont mind|not only|never get bored) /.test(plain));
    const unsure = tentative || UNSURE.some((w) => plain.includes(` ${w} `));
    for (const [task, list] of Object.entries(PATTERNS)) {
      const hit = list.find(([, re]) => re.test(plain));
      if (!hit || found.has(task)) continue;
      found.set(task, { task, polarity: negative ? "negative" : unsure ? "uncertain" : "positive", word: hit[0].replace("*", "") });
    }
  }
  return [...found.values()];
}

/** Tasks suggested by the interests the interview found, strongest first. Never stated by the student. */
export function inferredTasks(interests = {}) {
  const score = {};
  for (const [id, trait] of Object.entries(interests)) {
    const value = trait?.value ?? 0;
    for (const task of INTEREST_TASKS[id] ?? []) score[task] = (score[task] ?? 0) + value;
  }
  return Object.entries(score).filter(([, v]) => v !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]))
    .map(([task, v]) => ({ task, polarity: v > 0 ? "positive" : "negative", source: "inferred" }));
}
