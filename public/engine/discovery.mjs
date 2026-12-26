// Reads the discovery answers: stream preference, Class 11 subjects, the student's future self,
// what they picture in the work they want, career experiments and what they made of them.
//
// Discovery evidence is never scoring evidence. Nothing here adds to profile.evidence, so no
// cluster or stream fit can change because of it. It is kept with its source, and the stream
// decision and career ranking read it by their own written rules.
//
// Every reader works on fixed word lists, in English, Hinglish and a little Hindi, so the same
// words always give the same reading. An AI reading, when there is one, is checked in
// interpretation.mjs and merged in interview.mjs.

import { clauses, has, hasAny, isUnsure, isVague, normalise } from "./signals.mjs";
import { CLASS12_SUBJECTS, STREAM_IDS } from "./pathways.mjs";

export const STREAM_REASONS = Object.freeze({
  own_interest: "they enjoy the subjects or the kind of thinking",
  career_goal: "it leads to work they want to do",
  parents: "their family wants it",
  peers: "their friends are choosing it",
  prestige: "it is seen as the best or most respected option",
  unsure_of_content: "they are not sure what it involves yet",
});
export const SUBJECT_VIEWS = Object.freeze(["like", "dislike", "curious", "difficult", "willing"]);
// Why a student does not enjoy a subject. Only "genuine" is a real lack of interest.
export const DISLIKE_REASONS = Object.freeze({
  exam_pressure: "exams or marks, more than the subject itself",
  difficulty: "finding it difficult",
  confidence: "not feeling confident yet",
  exposure: "not having studied enough of it to know",
  teaching: "how it has been taught",
  genuine: "not enjoying the subject itself",
});

const STREAM_WORDS = {
  PCM: ["pcm", "maths science", "science with maths", "non medical", "nonmedical", "non med"],
  PCB: ["pcb", "bio science", "science with biology", "medical side", "medical stream", "biology stream"],
  COMMERCE: ["commerce", "comm", "accounts stream"],
  ARTS: ["arts", "humanities", "art stream"],
};
const SCIENCE = ["science", "विज्ञान"];
const WANT = ["want", "will take", "take", "choose", "chose", "opt", "go for", "prefer", "thinking of", "planning", "lena", "lunga", "lungi", "leni", "lena hai", "loon", "lu", "chahta", "chahti", "interested", "like", "decided", "pakka"];
const AVOID = ["not", "dont", "never", "no", "hate", "nahi", "nahin", "avoid", "except"];
const UNDECIDED = ["not decided", "havent decided", "have not decided", "not sure", "dont know", "no idea", "undecided", "not yet", "pata nahi", "abhi nahi socha", "not thought", "decide nahi", "socha nahi", "abhi tak nahi"];
const CONFUSED = ["confused", "between", "torn", "either", "dono", "can not decide", "cant decide", "cannot decide"];

const REASON_WORDS = {
  own_interest: ["i like", "i love", "i enjoy", "interest*", "fun", "enjoy", "pasand", "accha lagta", "my favourite", "good at"],
  career_goal: ["to become", "want to be", "become a", "become an", "for my career", "career in", "my career", "banna", "engineer*", "doctor*", "ca", "lawyer*", "job"],
  parents: ["parents", "father", "mother", "dad", "mom", "papa", "mummy", "family", "ghar wale", "gharwale"],
  peers: ["friends", "friend", "everyone", "classmates", "dost", "sab log", "my class", "sab le rahe", "sabne liya"],
  prestige: ["respect", "scope", "best stream", "top stream", "status", "society", "log kya", "toppers", "only good", "most options", "safe option", "highest paid", "money", "izzat", "naam"],
  unsure_of_content: ["dont know what", "not sure what", "no idea what", "what it involves", "what they study", "dont know much"],
};

const SUBJECT_WORDS = {
  physics: ["physics"], chemistry: ["chemistry", "chem"], maths: ["maths", "math", "mathematics", "ganit", "गणित"], applied_maths: ["applied maths", "applied mathematics"],
  biology: ["biology", "bio"], english: ["english"], computer_science: ["computer science", "computers", "computer", "coding", "cs"],
  informatics_practices: ["informatics", "ip"], information_technology: ["information technology"], electronics: ["electronics"],
  biotechnology: ["biotech*"], physical_education: ["physical education", "pe", "sports"], accountancy: ["accountancy", "accounts", "accounting"],
  business_studies: ["business studies", "bst", "business"], economics: ["economics", "eco"], entrepreneurship: ["entrepreneurship"],
  history: ["history", "इतिहास"], political_science: ["political science", "pol science", "polity", "civics"], geography: ["geography", "geo"],
  psychology: ["psychology", "psych"], sociology: ["sociology"], fine_arts: ["fine arts", "art", "drawing", "painting"],
};
const VIEW_WORDS = {
  curious: ["curious", "want to try", "want to learn", "sounds interesting", "sound interesting", "looks interesting", "never studied", "new to me", "would like to learn", "try karna"],
  difficult: ["difficult", "hard", "tough", "struggle", "weak", "mushkil", "scary", "scared", "kathin"],
  willing: ["okay with", "ok with", "fine with", "can manage", "dont mind", "willing", "chalega", "no problem", "okay", "ok", "is fine", "are fine", "seems fine"],
  like: ["like", "love", "enjoy", "favourite", "favorite", "interesting", "fun", "pasand", "accha", "acha", "achha", "good at", "maza",
    "sounds good", "sound good", "looks good", "great", "nice", "right for me", "suits me", "my thing"],
};
const DISLIKE_WORDS = ["hate", "dislike", "not for me", "boring", "bored", "snooze", "dont like", "dont enjoy", "nahi pasand", "pasand nahi", "never want", "bakwas"];
const REASON_FOR_DISLIKE = {
  exam_pressure: ["exam*", "marks", "test*", "board*", "result*", "score*", "ratta", "memoris*", "memoriz*"],
  teaching: ["teacher*", "taught", "class is boring", "sir", "madam", "maam"],
  confidence: ["not confident", "confidence", "scared", "afraid", "weak", "dar lagta", "nervous"],
  exposure: ["never studied", "dont know much", "havent tried", "not much idea", "new to me"],
  difficulty: ["difficult", "hard", "tough", "struggle", "mushkil", "cant understand", "dont understand"],
};

const ENVIRONMENTS = {
  office: ["office", "desk", "laptop", "cabin"], outdoors: ["outdoor*", "outside", "field", "site", "travel*", "nature"],
  lab: ["lab", "laboratory", "research centre"], hospital: ["hospital", "clinic"], studio: ["studio", "stage", "set"],
  school: ["school", "classroom", "college", "university"], home: ["from home", "home office", "my own place"],
  courtroom: ["court", "courtroom"], workshop: ["workshop", "factory", "garage"], shop: ["shop", "store", "market"],
};
const INDEPENDENT = ["my own boss", "own business", "own company", "my own startup", "run my own", "my own studio", "my own shop", "independent*", "freelanc*", "on my own", "by myself", "khud ka", "khud ki", "apna business", "apni company"];
const TEAM = ["team", "colleagues", "together", "with people", "group"];
const LEAD = ["lead*", "manage*", "in charge", "boss of", "head of", "my team", "run a", "running a", "ceo", "founder"];
const IMPACT = {
  help_people: ["help*", "patients", "save lives", "care for", "madad"], society: ["society", "country", "nation", "poor", "village*", "change the world", "difference"],
  create: ["create*", "build*", "invent*", "make something", "design*"], money: ["money", "rich", "earn*", "salary", "income"],
  knowledge: ["discover*", "research*", "understand*", "learn*"],
};
const INDUSTRIES = {
  tech_data: ["tech*", "software", "it company", "google", "computer*", "ai", "app*"], health: ["hospital", "medical", "health*", "medicine"],
  business: ["business", "startup*", "company", "shop", "brand"], finance: ["bank*", "finance", "stock*", "accounts"],
  design: ["design*", "fashion", "art"], media: ["film*", "media", "news", "youtube", "music"], law_policy: ["court", "law", "government", "upsc", "police"],
  engineering: ["construction", "machines", "factory", "car*", "robot*", "isro", "space"], natural_sci: ["research", "lab", "environment", "wildlife"],
  humanities: ["school", "teach*", "ngo", "counsel*"], sport: ["sport*", "cricket", "gym", "fitness", "stadium"],
};

const YES = ["yes", "yeah", "haan", "han", "sure", "definitely", "really enjoyed", "enjoyed", "loved", "liked", "fun", "maza", "mazaa", "maza aaya", "accha laga", "acha laga", "would love"];
const NO = ["no", "not really", "nahi", "boring", "bore", "didnt enjoy", "did not enjoy", "hated", "not fun", "never again", "not for me", "maza nahi"];
const MIXED = ["a bit", "a little", "partly", "some parts", "kind of", "sort of", "mixed", "thoda", "both"];
const REPEAT_YES = ["often", "every day", "again", "regularly", "more of this", "do this more", "baar baar", "roz"];
const REPEAT_NO = ["not often", "not again", "once is enough", "not regularly", "not every day", "never again"];

const COMMITTED = ["definitely", "for sure", "pakka", "decided", "since childhood", "always wanted", "dream", "100", "sure about"];
const EXPLORING = ["maybe", "might", "exploring", "not sure", "thinking", "one option", "shayad", "could be"];
const PRESTIGE = ["respect", "famous", "rich", "money", "status", "salary", "society", "log", "proud"];

const found = (words, list) => list.find((w) => has(words, w));

/**
 * What a student says about their stream plans.
 * Returns { want: [stream], avoid: [stream], science: bool, undecided, confused, reasons: [id] }.
 * "Science" without PCM or PCB is kept as `science`, never guessed as one of them.
 */
export function readStreamPreference(text) {
  const want = new Set(), avoid = new Set(), family = new Set();
  let science = false;
  // "Not sure, maybe PCM" is doubt, never a "no": phrases of uncertainty are removed before looking for one.
  const doubtless = String(text).replace(/\b(not sure|no idea|don'?t know|do not know|not decided|haven'?t decided|pata nahi|decide nahi)\b/gi, " ");
  for (const { words, direction, family: familyWish } of clauses(doubtless)) {
    const negative = direction < 0 || hasAny(words, AVOID);
    const named = STREAM_IDS.filter((stream) => hasAny(words, STREAM_WORDS[stream]));
    const sciencePlain = hasAny(words, SCIENCE) && !named.some((s) => s === "PCM" || s === "PCB");
    // "My parents want me to take PCB" is the family's wish, never the student's own preference.
    if (familyWish) { for (const s of named) family.add(s); if (sciencePlain) family.add("SCIENCE"); continue; }
    for (const stream of named) (negative ? avoid : want).add(stream);
    if (sciencePlain) {
      if (negative) { avoid.add("PCM"); avoid.add("PCB"); } else science = true;
    }
  }
  for (const s of avoid) want.delete(s);
  const plain = normalise(String(text));
  const undecided = !want.size && !science && (hasAny(plain, UNDECIDED) || isUnsure(text));
  const confused = want.size + (science ? 1 : 0) > 1 || (hasAny(plain, CONFUSED) && (want.size > 0 || science));
  // "Not sure, maybe PCM": a lean, not a decision.
  const tentative = (want.size > 0 || science) && (hasAny(plain, ["maybe", "might", "probably", "shayad", "i think", "not sure", "thinking of"]) || isUnsure(text));
  // A family pushing a different stream is not the student's reason for their own choice.
  const opposed = family.size > 0 && want.size > 0 && ![...want].some((s) => family.has(s) || (family.has("SCIENCE") && (s === "PCM" || s === "PCB")));
  const reasons = readStreamReasons(text).filter((r) => !(opposed && r === "parents"));
  return { want: [...want], avoid: [...avoid], family: [...family], science, undecided, confused, tentative, reasons };
}

/** Why a student leans towards a stream. Several reasons can be true at once. */
export function readStreamReasons(text) {
  const reasons = [];
  for (const { words, family } of clauses(String(text))) {
    for (const [id, list] of Object.entries(REASON_WORDS)) {
      if (reasons.includes(id)) continue;
      if (id === "parents" ? family || hasAny(words, list) : hasAny(words, list)) reasons.push(id);
    }
  }
  return reasons;
}

/** True if any answer so far shows a clear stream preference, so the question need not be asked. */
export function statesStreamPlan(text) {
  const plain = normalise(String(text));
  const read = readStreamPreference(text);
  return (read.want.length > 0 || read.science) && hasAny(plain, WANT);
}

/**
 * Views on Class 11 and 12 subjects, clause by clause.
 * Returns [{ subject, view, reason }], where reason (for dislike or difficult) is one of DISLIKE_REASONS.
 */
export function readSubjectViews(text, { bareMeans = null } = {}) {
  const result = [];
  // A feeling covers a whole list: in "physics and maths are fun", both are fun.
  let pending = [], last = null;
  const add = (subjects, view, reason) => {
    for (const subject of subjects) if (!result.some((r) => r.subject === subject)) result.push({ subject, view, reason });
  };
  const parts = String(text).split(/(?<=[.!?;\n।])/).flatMap((sentence, n) => clauses(sentence).map((c) => ({ ...c, sentence: n })));
  let sentence = 0;
  for (const { words, direction, sentence: at } of parts) {
    if (at !== sentence) { if (bareMeans && !last) add(pending, bareMeans, null); pending = []; last = null; sentence = at; } // a feeling never carries into the next sentence
    const subjects = Object.keys(SUBJECT_WORDS).filter((s) => hasAny(words, SUBJECT_WORDS[s])
      && !(s === "maths" && hasAny(words, SUBJECT_WORDS.applied_maths))
      && !(s === "computer_science" && hasAny(words, SUBJECT_WORDS.information_technology)));
    const disliked = hasAny(words, DISLIKE_WORDS) || (direction < 0 && hasAny(words, VIEW_WORDS.like));
    const view = disliked ? "dislike"
      : found(words, VIEW_WORDS.curious) ? "curious"
      : found(words, VIEW_WORDS.difficult) ? "difficult"
      : found(words, VIEW_WORDS.willing) ? "willing"
      : found(words, VIEW_WORDS.like) ? (direction < 0 ? "dislike" : "like") : null;
    if (!view) {
      if (subjects.length && last && last.direction === direction && !pending.length) add(subjects, last.view, last.reason);
      else pending.push(...subjects);
      continue;
    }
    const reason = ["dislike", "difficult"].includes(view) ? readDislikeReason(words) : null;
    add([...pending, ...subjects], view, reason);
    pending = [];
    last = { view, reason, direction };
  }
  // A bare list ("Biology and fine arts") answering "which would you enjoy" counts as enjoying them.
  if (bareMeans && !last) add(pending, bareMeans, null);
  return result;
}

/** Why a student does not enjoy a subject, or null if they did not say. Exams come before difficulty. */
export function readDislikeReason(text) {
  const plain = text.startsWith(" ") ? text : normalise(String(text));
  for (const id of ["exam_pressure", "teaching", "confidence", "exposure", "difficulty"]) {
    if (hasAny(plain, REASON_FOR_DISLIKE[id])) return id;
  }
  return hasAny(plain, DISLIKE_WORDS) ? "genuine" : null;
}

/** The working life a student pictures at about 25. Every field may be empty. */
export function readFutureSelf(text) {
  const plain = normalise(String(text));
  const pick = (table) => Object.keys(table).filter((id) => hasAny(plain, table[id]));
  return {
    environments: pick(ENVIRONMENTS),
    independence: hasAny(plain, INDEPENDENT) ? "own" : hasAny(plain, TEAM) ? "team" : null,
    leads: hasAny(plain, LEAD),
    impact: pick(IMPACT),
    industries: pick(INDUSTRIES),
  };
}

/** How much of the future self an answer covered. Used to decide if a follow-up is worth asking. */
export const futureCoverage = (f) => [f.environments.length > 0, f.independence !== null || f.leads, f.impact.length > 0, f.industries.length > 0].filter(Boolean).length;

/** What a student made of a career experiment: { enjoyed, wouldRepeat }. Each is null if not said. */
export function readReflection(text) {
  const plain = normalise(String(text));
  const mixed = hasAny(plain, MIXED);
  const no = hasAny(plain, NO) && !hasAny(plain, ["not really difficult", "no problem"]);
  const yes = hasAny(plain, YES) && !hasAny(plain, ["maza nahi", "accha nahi", "acha nahi", "not fun"]);
  return {
    enjoyed: mixed || (yes && no) ? "mixed" : yes ? "yes" : no ? "no" : null,
    wouldRepeat: hasAny(plain, REPEAT_NO) ? "no" : hasAny(plain, REPEAT_YES) ? "yes" : isUnsure(text) ? "unsure" : null,
  };
}

/** Whether a career goal sounds settled or open: "committed", "exploring" or null. */
export function readCommitment(text) {
  const plain = normalise(String(text));
  if (hasAny(plain, EXPLORING)) return "exploring";
  return hasAny(plain, COMMITTED) ? "committed" : null;
}

/** True if what attracts the student is mainly the title: respect, money or fame. */
export const mentionsPrestige = (text) => hasAny(normalise(String(text)), PRESTIGE);

/** Engaged means the student actually tried the activity, rather than skipping it. */
export const engagedWith = (text) => !isVague(text) && !isUnsure(text) && normalise(String(text)).trim().split(" ").length >= 6;

export const isSubject = (id) => Object.hasOwn(CLASS12_SUBJECTS, id);
