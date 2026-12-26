// Turns one answer into structured signals. Tapped options use their own table in
// questions.mjs. Typed text is matched against the fixed word lists below, so the same
// words always give the same result and no AI is involved.

// A trailing * matches any ending: "draw*" matches drawing and drawn.
const INTEREST_WORDS = {
  making_fixing: ["fix*", "repair*", "build things", "building things", "building models", "carpentry", "craft*", "tools", "make things", "making things"],
  computing: ["coding", "code", "program*", "scratch", "python", "computer", "computers", "website*", "robot*", "make games", "making games", "small games", "app", "apps", "hacking", "software", "ai", "technology"],
  maths_puzzles: ["puzzle*", "chess", "sudoku", "maths problems", "number*", "logic", "गणित"],
  physical_science: ["experiment*", "physics", "chemistry", "chemical*", "space", "astronomy", "circuit*", "electronics", "rocket*"],
  living_world: ["animal*", "plant*", "garden*", "nature", "biology", "pet", "pets", "wildlife", "farming", "environment", "जानवर"],
  health_care: ["doctor*", "nurse*", "medicine", "medical", "first aid", "anatomy", "human body", "health", "hospital*", "bodies"],
  visual_design: ["draw*", "sketch*", "paint*", "design*", "logo", "logos", "logo design", "fashion", "photo*", "editing", "edits", "animation", "चित्र*", "ड्राइंग"],
  stories_media: ["story", "stories", "writing", "write", "poem*", "poetry", "acting", "drama", "theatre", "film*", "video editing", "vlog*", "singing", "music", "novel*", "कहानी*", "संगीत"],
  people_society: ["psychology", "people", "listening to friends", "history", "culture*", "social work", "teaching", "logon ki help", "logo ki help", "logon ki madad", "logo ki madad"],
  debate_fairness: ["debat*", "argu*", "law", "lawyer*", "politic*", "justice", "fair", "unfair", "news", "rights"],
  money_trade: ["business", "sell*", "shop", "money", "stock*", "trading", "marketing", "dukan"],
  organising_leading: ["organis*", "organiz*", "leading", "leader*", "captain", "event", "events", "planning"],
  sport_movement: ["cricket", "football", "sport*", "badminton", "kabaddi", "running", "gym", "dance", "dancing", "yoga", "athlet*", "fitness", "kho kho", "swimming", "खेल*", "क्रिकेट"],
};

const SUBJECT_WORDS = {
  maths: ["math", "maths", "mathematics", "algebra", "geometry", "ganit", "गणित"],
  physical_science: ["physics", "chemistry", "science", "विज्ञान"],
  biology: ["biology", "bio", "science", "विज्ञान"],
  computers: ["computer", "computers", "coding", "ict"],
  social_science: ["history", "geography", "civics", "political science", "social science", "social studies", "sst", "इतिहास"],
  economics_money: ["economics", "commerce", "accounts", "business studies"],
  languages: ["english", "hindi", "marathi", "sanskrit", "language*", "literature", "हिंदी", "हिन्दी"],
  art_music: ["art", "drawing", "music", "craft", "चित्रकला", "संगीत"],
  physical_education: ["pe", "sport*", "physical education", "games period", "खेल"],
};

const MOTIVE_WORDS = {
  help_others: ["help*", "serve people"],
  create: ["creat*", "new ideas"],
  understand: ["understand*", "learn*", "discover*", "research"],
  make_things_work: ["solve problems", "solving problems", "practical"],
  independence: ["independen*", "own boss", "freedom", "my own decisions"],
  society: ["society", "fair", "justice", "country", "nation"],
  challenge: ["challeng*", "compet*", "win", "adventure"],
};

// Words for areas of work, used only for jobs a student is curious about or wants to avoid.
// Each area lists job titles and the names of the field itself ("design", "journalism"), but not
// everyday words that say little about work ("news", "stories" or "art" alone).
const AREA_WORDS = {
  engineering: ["engineer*", "architect*", "civil", "mechanical", "robotics"],
  tech_data: ["software", "coder", "coding", "programmer", "developer", "data", "hacker", "computer*", "ai", "technology", "tech industry", "it sector"],
  natural_sci: ["scientist", "environment*", "forest*", "farmer", "farming", "agriculture", "wildlife", "astronaut"],
  health: ["doctor*", "nurse*", "medical", "medicine", "surgeon", "dentist", "hospital*", "physio*", "pharmac*", "healthcare", "डॉक्टर"],
  design: ["designer*", "design", "designing", "graphic design", "ui", "ux", "fashion", "artist", "animator", "animation", "illustrat*", "visual content"],
  media: ["journalist*", "journalism", "reporter*", "news reporting", "actor*", "actress", "writer*", "youtuber*", "filmmaker*", "filmmaking", "film making", "films", "movies",
    "storytell*", "tell stories", "content creat*", "director", "singer", "media", "mass communication"],
  business: ["business*", "entrepreneur*", "startup*", "shop", "manager"],
  finance: ["bank*", "accountant*", "ca", "chartered accountant", "accounts", "stock*", "finance"],
  humanities: ["teacher*", "teaching", "psycholog*", "social work*", "historian", "counsellor"],
  law_policy: ["lawyer*", "law", "judge", "ias", "ips", "police", "government", "politic*", "upsc"],
  skilled: ["electrician*", "mechanic", "chef*", "cook", "plumber*", "carpenter*"],
  sport: ["cricketer*", "footballer*", "athlete*", "sport*", "coach", "player", "fitness"],
};

const WORDS = { interest: INTEREST_WORDS, liking: SUBJECT_WORDS, confidence: SUBJECT_WORDS, motivation: MOTIVE_WORDS };

const NEGATIVE = ["not", "dont", "doesnt", "didnt", "cant", "wont", "isnt", "hate", "hated", "dislike", "never", "boring", "bored",
  "avoid", "except", "no", "without", "scared", "nahi", "nahin", "नहीं"];
// Negative about a school subject, but not about an interest ("I work hard at cricket").
const EFFORT = ["hard", "difficult", "tough", "struggle", "weak", "effort", "mushkil", "मुश्किल"];
const POSITIVE = ["like", "love", "enjoy", "favourite", "favorite", "fun", "interesting", "good", "easy", "comfortable", "pasand", "पसंद",
  "accha", "acha", "achha", "badhiya", "maza", "mazaa", "अच्छा"];
const FAMILY = ["parents", "father", "mother", "dad", "mom", "mum", "papa", "mummy", "family", "माता", "पिता", "पापा", "मम्मी"];
const WANTS = ["want", "wants", "wanted", "expect*", "says", "say", "told", "force*", "chahte", "चाहते"];
const TENTATIVE = ["maybe", "perhaps", "sometimes", "might", "a bit", "a little", "kind of", "i think", "shayad", "शायद"];
// Phrases that contain a negative word but mean something positive.
const POSITIVE_PHRASES = ["cant stop", "never get bored", "never bored", "not boring", "not bad", "not hard", "not difficult", "why not", "no homework", "not only", "dont mind"];

const VAGUE = ["yes", "no", "ok", "okay", "hmm", "nothing", "nothing much", "stuff", "things", "idk", "dont know", "no idea",
  "not sure", "anything", "whatever", "maybe", "normal", "good", "fine", "dunno", "pata nahi", "kuch nahi", "nahi pata", "पता नहीं", "कुछ नहीं"];

const FILLER = ["i", "im", "just", "um", "umm", "uh", "my", "on", "phone", "mobile", "reels", "instagram", "youtube", "scrolling", "sleep", "sleeping", "tv"];

// Lower case, letters and numbers only, single spaces, padded so whole words can be matched.
export function normalise(text) {
  const plain = text.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  return ` ${plain} `;
}

export const has = (padded, word) => (word.endsWith("*") ? padded.includes(` ${word.slice(0, -1)}`) : padded.includes(` ${word} `));
export const hasAny = (padded, words) => words.some((w) => has(padded, w));

// Splits text into clauses with a direction. A feeling carries on through a list:
// in "I hate maths and physics, but love art", only art is positive.
export function clauses(text) {
  const result = [];
  const subjectPhrases = [["computer science", "computer"], ["social science", "sst"], ["political science", "civics"]];
  for (const sentence of text.split(/[.;!?\n।]+|\b(?:but|however|lekin|magar|par|parantu)\b/i)) {
    let direction = 1;
    for (const part of sentence.split(/,|\band\b|\baur\b/i)) {
      let words = normalise(part);
      for (const [phrase, subject] of subjectPhrases) words = words.replaceAll(` ${phrase} `, ` ${subject} `);
      for (const phrase of POSITIVE_PHRASES) words = words.replaceAll(` ${phrase} `, " good ");
      const negative = hasAny(words, NEGATIVE);
      const positive = !negative && hasAny(words, POSITIVE);
      if (negative) direction = -1;
      else if (positive) direction = 1;
      if (words.trim()) result.push({
        words, direction, positive,
        effort: hasAny(words, EFFORT),
        tentative: hasAny(words, TENTATIVE),
        // "My parents want me to..." is never the student's own interest.
        family: hasAny(words, FAMILY) && hasAny(words, WANTS),
      });
    }
  }
  return result;
}

/** True if the typed answer says too little to use. */
export function isVague(text) {
  const words = normalise(text).trim();
  const meaningful = words.split(" ").filter((w) => !FILLER.includes(w)).join(" ");
  return meaningful === "" || VAGUE.includes(words) || VAGUE.includes(meaningful);
}

const UNSURE = ["not sure", "unsure", "dont know", "do not know", "no idea", "idk", "dunno", "not yet", "havent decided", "have not decided",
  "cant say", "no clue", "not certain", "pata nahi", "nahi pata", "पता नहीं", "decide nahi", "decided nahi", "socha nahi", "confused hoon", "samajh nahi", "abhi tak nahi"];

/** True if the student says they are not sure. That is an answer too, never a reason to insist. */
export const isUnsure = (text) => hasAny(normalise(text), UNSURE);

/**
 * What a typed or spoken answer means, using the question's answer key (questions.mjs).
 * Returns [{ part, option }], like chosenOptions(). An option counts when its words appear in a
 * sentence that is not negative, unless it has `anyTone`. In a negative sentence an option with
 * an `opposite` means the opposite: "I don't want to work alone" is about working with people.
 */
export function optionsFromText(question, text) {
  const parts = clauses(text);
  return question.parts.flatMap((part) => {
    const found = [];
    for (const option of part.options.filter((o) => o.words)) {
      for (const { words, direction } of parts) {
        if (!hasAny(words, option.words)) continue;
        const meant = direction > 0 || option.anyTone ? option : option.opposite && part.options.find((o) => o.id === option.opposite);
        if (meant && !found.includes(meant)) found.push(meant);
        break;
      }
    }
    return found.slice(0, part.max).map((option) => ({ part: part.key, option }));
  });
}

/** True if the student says they do not want Science, in any answer. */
export function rejectsScience(text) {
  return clauses(text).some(({ words, direction }) => direction === -1
    && hasAny(words, ["science", "pcm", "pcb", "विज्ञान"]));
}

/** Matches typed text. Returns [{ group, trait, value, word, certainty }], one per trait. */
export function signalsFromText(group, value, text) {
  const found = new Map();
  if (!WORDS[group]) return [];
  for (const { words, direction: feeling, positive, effort, tentative, family } of clauses(text)) {
    if (family) continue;
    // Finding a subject hard is about confidence, never a lack of interest: on a question about
    // liking, "physics is difficult" says nothing either way, unless they also say they like it.
    if (effort && group === "liking" && !positive && feeling > 0) continue;
    const direction = effort && group === "confidence" ? -1 : feeling;
    for (const [trait, list] of Object.entries(WORDS[group])) {
      const word = list.find((w) => has(words, w));
      if (!word) continue;
      const earlier = found.get(trait);
      if (earlier) {
        // "I love drawing. Actually I hate drawing": the answer says both, so it is mixed and tentative,
        // never a clear yes from whichever came first. The interview asks about it.
        if (Math.sign(earlier.value) !== direction && !earlier.mixed) {
          const strength = group === "interest" ? Math.min(Math.abs(earlier.value), 0.3) : Math.abs(earlier.value);
          found.set(trait, { ...earlier, value: Math.sign(earlier.value) * strength, certainty: "tentative", mixed: true });
        }
        continue;
      }
      const strength = tentative && group === "interest" ? Math.min(value, 0.3) : value;
      found.set(trait, { group, trait, value: direction * strength, word: word.replace("*", ""), certainty: tentative ? "tentative" : "clear" });
    }
  }
  // Disliking something is not evidence about what matters in work.
  return [...found.values()].filter((s) => group !== "motivation" || s.value > 0);
}

/**
 * Areas of work named in typed text: [{ clusterId, positive, negative, family }].
 * Naming an area is never a career goal on its own: callers decide what it means for their question.
 * `negative` marks a "no" ("I don't want to be a doctor"), which must never become curiosity.
 */
export function areasFromText(text) {
  return clauses(text).flatMap(({ words, positive, direction, family }) => Object.entries(AREA_WORDS)
    .filter(([, list]) => hasAny(words, list))
    .map(([clusterId]) => ({ clusterId, positive, negative: direction < 0, family })));
}

/** The options a student tapped, checked against the question. Unknown IDs are ignored. */
// Options are taken in the order the student chose them, so when more are chosen than a part
// allows, the first ones chosen count, never the ones that happen to come first in the key.
export function chosenOptions(question, selected = {}) {
  return question.parts.flatMap((part) => {
    const ids = [...new Set(Array.isArray(selected?.[part.key]) ? selected[part.key] : [])];
    const chosen = ids.map((id) => part.options.find((o) => o.id === id)).filter(Boolean);
    const exclusive = chosen.find((o) => o.exclusive);
    return (exclusive ? [exclusive] : chosen.slice(0, part.max)).map((option) => ({ part: part.key, option }));
  });
}
