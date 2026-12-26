// Role models and professions a student has imagined for themselves.
//
// A separate dimension beside the scores: it never changes an area's fit, its confidence, a
// stream or a badge. It only helps choose and explain career cards (DEVELOPMENT_UPDATE.md).
//
// - Naming a person never suggests a career. Only what the student says about them can.
// - Only fixed IDs are kept. A public figure is stored as an ID from the list below. The
//   name of anyone else is never stored: they are "someone you know" or "someone".

import { AREA_LABELS, INTEREST_LABELS } from "./labels.mjs";
import { CAREERS, CAREER_BY_ID } from "./careers.mjs";
import { CLUSTERS, CLUSTER_IDS } from "./taxonomy.mjs";
import { INTERESTS } from "./vocabulary.mjs";
import { areasFromText, clauses, has, hasAny, normalise, signalsFromText } from "./signals.mjs";

export const MAX_ASPIRATIONS = 4;

// What a student may admire, and the areas of work where it matters most. An empty list
// means the quality is valuable everywhere, so it says nothing about a career area.
export const QUALITIES = deepFreeze({
  performance: { label: "performing", areas: { media: 1 }, words: ["acting", "act", "performance*", "performing", "dancing", "singing", "music", "films", "movies"] },
  creativity: { label: "creativity", areas: { design: 1, media: 1 }, words: ["creativ*", "imagination", "original", "artistic", "designs", "style"] },
  communication: { label: "communication", areas: { media: 0.5, humanities: 0.5, law_policy: 0.5 }, words: ["communicat*", "speaking", "speech*", "speaks", "talks", "wit", "humour"] },
  leadership: { label: "leadership", areas: { business: 0.5, law_policy: 0.5 }, words: ["leader*", "leads", "captain*", "leading", "manages people"] },
  business_sense: { label: "building a business", areas: { business: 1, finance: 0.5 }, words: ["business*", "entrepreneur*", "startup*", "company", "companies", "brand"] },
  technology: { label: "working with technology", areas: { tech_data: 1, engineering: 0.5 }, words: ["technolog*", "tech", "software", "computers", "coding", "google", "gadgets"] },
  innovation: { label: "new ideas and inventions", areas: { tech_data: 0.5, engineering: 0.5, design: 0.5 }, words: ["innovat*", "invent*", "new ideas", "vision", "visionary"] },
  discovery: { label: "curiosity and discovery", areas: { natural_sci: 1 }, words: ["discover*", "research*", "science", "scientific", "curious*", "curiosity", "experiments"] },
  helping: { label: "helping people", areas: { humanities: 1, health: 0.5 }, words: ["help*", "kind", "kindness", "caring", "cares", "charity", "serves", "treats people", "saves lives"] },
  fairness: { label: "standing up for others", areas: { law_policy: 1, humanities: 0.5 }, words: ["justice", "fairness", "equality", "rights", "stands up", "fights for", "honest*"] },
  sporting_skill: { label: "sporting skill", areas: { sport: 1 }, words: ["batting", "bowling", "game", "plays", "sporting", "fitness", "athletic*", "skills on the field"] },
  craft: { label: "skill with their hands", areas: { skilled: 1, design: 0.5 }, words: ["craft*", "cooking", "cooks", "makes things", "builds", "repairs"] },
  discipline: { label: "hard work and discipline", areas: {}, words: ["hard work", "hardwork*", "works hard", "worked hard", "disciplin*", "dedicat*", "practice", "consisten*", "mehnat", "focus*", "calm*"] },
  overcoming: { label: "overcoming difficulties", areas: {}, words: ["struggle*", "overc*", "never gave up", "never gives up", "came from nothing", "difficult*", "poor family", "self made"] },
  recognition: { label: "success and recognition", areas: {}, words: ["famous", "fame", "success*", "rich", "money", "popular*", "respected"] },
  // Offered on the role-model cards (journey.mjs). None points to a field of work: they say what
  // a student values, which can lead to very different careers.
  expertise: { label: "knowledge and expertise", areas: {}, words: ["expert*", "knowledge", "knowledgeable", "intelligen*", "brilliant", "genius", "knows so much"] },
  problem_solving: { label: "solving difficult problems", areas: {}, words: ["solves problems", "solve problems", "solved problems", "problem solv*", "difficult problems", "tough problems", "hard problems"] },
  contribution: { label: "contribution to society", areas: {}, words: ["contribut*", "for the country", "for the nation", "for society", "gave back", "gives back", "serve the country", "served the country", "for the people"] },
});
export const QUALITY_IDS = Object.freeze(Object.keys(QUALITIES));

// Choices offered first, by the field a role model is known for. Every list mixes their field
// with other strengths, so the options do not lead the student to that profession.
const GENERAL = ["discipline", "creativity", "leadership", "helping", "communication", "overcoming", "discovery", "business_sense"];
const OFFERED = {
  media: ["performance", "creativity", "business_sense", "communication", "discipline", "overcoming", "recognition"],
  business: ["business_sense", "leadership", "innovation", "communication", "helping", "discipline", "overcoming"],
  tech_data: ["technology", "leadership", "innovation", "business_sense", "communication", "discipline", "overcoming"],
  sport: ["sporting_skill", "discipline", "leadership", "overcoming", "communication", "business_sense", "recognition"],
  natural_sci: ["discovery", "innovation", "discipline", "helping", "leadership", "overcoming", "communication"],
  engineering: ["innovation", "discovery", "technology", "leadership", "discipline", "helping", "overcoming"],
  design: ["creativity", "craft", "business_sense", "innovation", "discipline", "overcoming", "recognition"],
  skilled: ["craft", "creativity", "business_sense", "communication", "discipline", "overcoming", "leadership"],
  law_policy: ["fairness", "leadership", "communication", "helping", "discipline", "overcoming", "discovery"],
  humanities: ["helping", "communication", "fairness", "discovery", "leadership", "discipline", "creativity"],
};
export const qualitiesFor = (field) => OFFERED[field] ?? GENERAL;

// Public figures students often name. `field` is what they are best known for. It is used to
// word the follow-up, and counts only if the student says they want similar work.
const figure = (label, field, ...aliases) => ({ label, field, aliases });
export const FIGURES = deepFreeze({
  shah_rukh_khan: figure("Shah Rukh Khan", "media", "shah rukh khan", "shahrukh khan", "shahrukh", "shah rukh", "srk"),
  amitabh_bachchan: figure("Amitabh Bachchan", "media", "amitabh", "amitabh bachchan"),
  aamir_khan: figure("Aamir Khan", "media", "aamir khan", "amir khan"),
  deepika_padukone: figure("Deepika Padukone", "media", "deepika", "deepika padukone"),
  alia_bhatt: figure("Alia Bhatt", "media", "alia bhatt"),
  priyanka_chopra: figure("Priyanka Chopra", "media", "priyanka chopra"),
  allu_arjun: figure("Allu Arjun", "media", "allu arjun"),
  rajinikanth: figure("Rajinikanth", "media", "rajinikanth", "rajnikanth"),
  ss_rajamouli: figure("S. S. Rajamouli", "media", "rajamouli"),
  satyajit_ray: figure("Satyajit Ray", "media", "satyajit ray"),
  ar_rahman: figure("A. R. Rahman", "media", "a r rahman", "ar rahman", "rahman"),
  arijit_singh: figure("Arijit Singh", "media", "arijit", "arijit singh"),
  shreya_ghoshal: figure("Shreya Ghoshal", "media", "shreya ghoshal"),
  lata_mangeshkar: figure("Lata Mangeshkar", "media", "lata mangeshkar"),
  sudha_murty: figure("Sudha Murty", "humanities", "sudha murty", "sudha murthy"),
  ratan_tata: figure("Ratan Tata", "business", "ratan tata"),
  mukesh_ambani: figure("Mukesh Ambani", "business", "ambani", "mukesh ambani"),
  narayana_murthy: figure("Narayana Murthy", "business", "narayana murthy", "narayan murthy"),
  falguni_nayar: figure("Falguni Nayar", "business", "falguni nayar"),
  ritesh_agarwal: figure("Ritesh Agarwal", "business", "ritesh agarwal"),
  steve_jobs: figure("Steve Jobs", "business", "steve jobs"),
  elon_musk: figure("Elon Musk", "business", "elon musk", "elon"),
  bill_gates: figure("Bill Gates", "tech_data", "bill gates"),
  sundar_pichai: figure("Sundar Pichai", "tech_data", "sundar pichai", "sunder pichai", "pichai"),
  satya_nadella: figure("Satya Nadella", "tech_data", "satya nadella", "nadella"),
  virat_kohli: figure("Virat Kohli", "sport", "kohli", "virat"),
  ms_dhoni: figure("M. S. Dhoni", "sport", "dhoni", "msd"),
  sachin_tendulkar: figure("Sachin Tendulkar", "sport", "sachin", "tendulkar"),
  rohit_sharma: figure("Rohit Sharma", "sport", "rohit sharma"),
  smriti_mandhana: figure("Smriti Mandhana", "sport", "smriti mandhana", "mandhana"),
  harmanpreet_kaur: figure("Harmanpreet Kaur", "sport", "harmanpreet"),
  pv_sindhu: figure("P. V. Sindhu", "sport", "sindhu", "pv sindhu"),
  saina_nehwal: figure("Saina Nehwal", "sport", "saina"),
  neeraj_chopra: figure("Neeraj Chopra", "sport", "neeraj chopra"),
  mary_kom: figure("Mary Kom", "sport", "mary kom"),
  sunil_chhetri: figure("Sunil Chhetri", "sport", "sunil chhetri", "chhetri"),
  lionel_messi: figure("Lionel Messi", "sport", "messi"),
  cristiano_ronaldo: figure("Cristiano Ronaldo", "sport", "ronaldo", "cr7"),
  apj_abdul_kalam: figure("A. P. J. Abdul Kalam", "engineering", "kalam", "abdul kalam"),
  cv_raman: figure("C. V. Raman", "natural_sci", "cv raman", "c v raman"),
  homi_bhabha: figure("Homi Bhabha", "natural_sci", "homi bhabha"),
  srinivasa_ramanujan: figure("Srinivasa Ramanujan", "natural_sci", "ramanujan"),
  kalpana_chawla: figure("Kalpana Chawla", "engineering", "kalpana chawla"),
  sunita_williams: figure("Sunita Williams", "engineering", "sunita williams"),
  albert_einstein: figure("Albert Einstein", "natural_sci", "einstein"),
  marie_curie: figure("Marie Curie", "natural_sci", "marie curie"),
  mahatma_gandhi: figure("Mahatma Gandhi", "law_policy", "mahatma gandhi", "gandhiji", "gandhi ji"),
  br_ambedkar: figure("B. R. Ambedkar", "law_policy", "ambedkar"),
  savitribai_phule: figure("Savitribai Phule", "humanities", "savitribai", "savitribai phule"),
  malala_yousafzai: figure("Malala Yousafzai", "humanities", "malala"),
  kiran_bedi: figure("Kiran Bedi", "law_policy", "kiran bedi"),
  sanjeev_kapoor: figure("Sanjeev Kapoor", "skilled", "sanjeev kapoor"),
  sabyasachi_mukherjee: figure("Sabyasachi Mukherjee", "design", "sabyasachi"),
  // On the role-model cards (journey.mjs), with Sundar Pichai, Satya Nadella and A. P. J. Abdul Kalam.
  ashneer_grover: figure("Ashneer Grover", "business", "ashneer grover", "ashneer"),
  kiran_mazumdar_shaw: figure("Kiran Mazumdar-Shaw", "natural_sci", "kiran mazumdar shaw", "kiran mazumdar", "mazumdar shaw"),
  devi_shetty: figure("Devi Shetty", "health", "devi shetty", "devi prasad shetty"),
});

// Who or what the student has in mind, when they tap instead of typing.
export const KINDS = deepFreeze({
  screen: { label: "An actor, musician, filmmaker or artist", person: true, field: "media" },
  business: { label: "An entrepreneur or business leader", person: true, field: "business" },
  athlete: { label: "An athlete or sportsperson", person: true, field: "sport" },
  scientist: { label: "A scientist or inventor", person: true, field: "natural_sci" },
  professional: { label: "A doctor, officer or other professional", person: true, field: null },
  known: { label: "Someone I know, such as family or a teacher", person: true, field: null },
  profession: { label: "A profession, not a person", person: false, field: null },
});

export const INFLUENCES = Object.freeze(["own", "shared", "family", "unknown"]);
export const SIMILAR_WORK = Object.freeze(["yes", "no", "unsure"]);

// ---- Reading typed text. Only IDs come out of here, never the text itself. ----

const FAMILY_MEMBERS = "parents|father|mother|dad|mom|mum|papa|mummy|maa|family|uncle|aunt|aunty|grandfather|grandmother|brother|sister|cousin|dada|dadi|nana|nani|chacha|mama|bhaiya|didi";
const FAMILY_WANTS = new RegExp(`(?<! like (?:my )?)(?: |^)(?:${FAMILY_MEMBERS})(?: \\S+){0,3} (?:want|wants|wanted|expect\\S*|say|says|said|told|tell|force\\S*|chahte|chahti)(?: |$)`);
const KNOWN_PERSON = new RegExp(` my (?:\\S+ )?(?:${FAMILY_MEMBERS}|teacher|sir|madam|maam|coach|neighbour|friend|tutor|principal) `);
const FAMILY_PERSON = new RegExp(` my (?:\\S+ )?(?:${FAMILY_MEMBERS}) `);
const WANTS_IT = ["want to be", "want to become", "become", "becoming", "dream*", "imagin*", "would like to be", "id like to be", "like to work", "wanna be", "want to work", "want to do", "aspire", "banna", "बनना", "i want", "pursue", "pursuing",
  "karna chahta", "karna chahti", "banna chahta", "banna chahti", "chahta hoon", "chahti hoon", "banunga", "banungi"];
const ADMIRES = ["admire*", "inspir*", "look up to", "respect", "role model", "hero", "idol", "fan of", "favourite", "favorite", "like how"];
const PAST = ["used to", "earlier", "no longer", "not anymore", "anymore", "before", "as a child", "when i was", "pehle"];
const THEM = ["his", "her", "their", "he", "she", "they", "him", "them"];
const LIKE_THEM = ["like him", "like her", "like them", "same as him", "same as her", "same work", "same job", "similar work", "do what he does", "do what she does", "be one"];
const NOT_LIKE_THEM = ["different path", "not his profession", "not her profession", "not the same", "dont want to act", "dont want that job", "own path"];
const NOT = ["not", "dont", "doesnt", "didnt", "cant", "wont", "isnt", "never", "no", "hate", "dislike", "nahi", "nahin", "नहीं", "except", "without"];
const NOBODY = /^(no|none|nobody|no one|nothing|nope|not really|no role model|koi nahi|कोई नहीं)( (one|in particular|particular|specific|as such|really|right now))*$/;
const REJECTS_SCIENCE = ["dont want", "do not want", "hate", "dont like", "do not like", "nahi chahiye", "नहीं चाहिए",
  "nahi leni", "nahi lena", "nahi lunga", "nahi lungi", "nahi karni", "नहीं लेनी"];

// Professions the shared word list does not know. Kept here so Q09 and Q11 are unchanged.
const MORE_JOBS = {
  media: ["musician", "dancer", "photographer", "film maker", "rj", "anchor", "author"],
  engineering: ["architect"], natural_sci: ["researcher", "biologist", "vet", "veterinary"],
  humanities: ["professor"], law_policy: ["officer", "civil servant", "collector"],
  design: ["designer"], sport: ["sportsperson", "boxer", "wrestler"], skilled: ["baker", "tailor", "beautician"],
};
// Other everyday names for careers in the catalogue.
const ALSO_CALLED = {
  software_developer: ["software engineer", "app developer", "programmer", "coder"], accountant: ["chartered accountant", "ca"],
  civil_servant: ["ias officer", "ias", "civil services"], physiotherapist: ["physio"], small_business_owner: ["shopkeeper"],
  architect: ["architecture"], psychologist: ["psychology"], journalist: ["journalism"],
};
// Words that make a named profession one option among several, rather than a settled first choice.
const ALTERNATIVE = ["or", "either", "between", "confused", "also", "maybe", "might", "ya", "ya phir", "ya toh", "shayad", "interests me", "options"];
export const RANKS = Object.freeze(["only", "first", "alternative"]);
const TITLES = CAREERS.flatMap((c) => [normalise(c.title).trim(), ...(ALSO_CALLED[c.id] ?? [])].map((words) => ({ id: c.id, clusterId: c.clusterId, words })))
  .sort((a, b) => b.words.length - a.words.length);

/** True only for a clear personal statement. Doubt or another person's view is not a rejection. */
export function clearlyRejectsScience(text) {
  return clauses(text).some(({ words }) => hasAny(words, REJECTS_SCIENCE) && hasAny(words, ["science", "pcm", "pcb", "विज्ञान"])
    && !KNOWN_PERSON.test(words) && !FAMILY_WANTS.test(words));
}

/**
 * Reads an answer. Returns
 *   people:      [{ figureId, known, family, field }]
 *   professions: [{ clusterId, careerId, influence }]
 *   qualities, activities: IDs
 *   similar:     "yes", "no" or null: whether they want the role model's kind of work
 *   unknownWork: true if they want to become something we do not recognise
 *   nobody:      true if they said there is no one
 * explaining: the answer is about someone already named, so "his business journey" is something
 *   they admire and not a profession they want.
 */
export function readAspirations(text, { explaining = false } = {}) {
  const found = { people: [], professions: [], qualities: [], activities: [], similar: null, unknownWork: false, nobody: NOBODY.test(normalise(text).trim()) };
  if (found.nobody) return found;
  const add = (list, value) => { if (!list.includes(value)) list.push(value); };

  const readable = text.replace(/never (gives?|gave|giving) up/gi, "overcomes"); // praise, not a "no"
  // "Mujhe designing aur technology dono pasand hain" is about liking things, across the whole sentence.
  const plain = normalise(readable);
  const likesOnly = /(pasand|accha lagta|acha lagta|achha lagta)/.test(plain) && !hasAny(plain, WANTS_IT);
  for (const { words, direction } of clauses(readable)) {
    if (hasAny(words, PAST)) continue; // "I used to want to be a doctor" is no longer the plan
    const wants = hasAny(words, WANTS_IT);
    const admires = hasAny(words, ADMIRES);
    const saysNo = hasAny(words, NOT);
    // "I don't want to be a doctor, engineer": the feeling carries over a plain list only.
    // "Not an engineer, maybe a lawyer": a hedge starts a new thought, so the "no" stops there.
    const negative = saysNo || (direction === -1 && !wants && !admires && !hasAny(words, ["maybe", "instead", "rather", "shayad"]) && !/ (i|my|his|her|their) /.test(words));

    if (hasAny(words, NOT_LIKE_THEM)) { found.similar = "no"; continue; }
    if (FAMILY_WANTS.test(words)) {
      for (const job of jobsIn(words)) found.professions.push({ ...job, influence: "family" });
      continue;
    }
    const figures = Object.keys(FIGURES).filter((id) => FIGURES[id].aliases.some((a) => has(words, a)));
    const known = KNOWN_PERSON.test(words);
    const likeThem = hasAny(words, LIKE_THEM) || (wants && / like /.test(words) && (figures.length > 0 || known));
    if (likeThem) found.similar = negative ? "no" : "yes";
    if (!negative) for (const id of figures) found.people.push({ figureId: id, known: false, family: false, field: FIGURES[id].field });

    // "My teacher inspires me" is about a person. "My aunt is a nurse" also says what she does.
    // After a comma, "is a lawyer" or "who is a nurse" is still about the person just named.
    const aboutLast = /^ (?:who |he |she )?(?:is|was|works) /.test(words) ? found.people.at(-1) : undefined;
    if (aboutLast && !known && !figures.length) {
      if (!aboutLast.figureId) aboutLast.field ??= jobsIn(words)[0]?.clusterId ?? null;
      for (const id of QUALITY_IDS) if (!negative && hasAny(words, QUALITIES[id].words)) add(found.qualities, id);
      continue;
    }
    const jobs = jobsIn(known ? words.replace(/ my (\S+ )?(teacher|coach|tutor|professor) /, " ") : words);
    if (known && !negative) found.people.push({ figureId: null, known: true, family: FAMILY_PERSON.test(words), field: jobs[0]?.clusterId ?? null });
    else if (jobs.length && !figures.length) {
      if (negative) { if (wants) found.similar ??= "no"; }
      else if (wants || (!explaining && !admires && !likesOnly && !hasAny(words, ["love", "like", "enjoy", "pasand", "accha lagta", "acha lagta", ...THEM]))) {
        const hedged = jobs.length > 1 || hasAny(words, ALTERNATIVE);
        for (const job of jobs) found.professions.push({ ...job, influence: "own", wanted: wants && !hedged, hedged });
      } else if (admires && !explaining && !hasAny(words, THEM)) {
        found.people.push({ figureId: null, known: false, family: false, field: jobs[0].clusterId });
      }
    }
    if (wants && !negative && !jobs.length && !figures.length && !known && !likeThem && !explaining) found.unknownWork = true;
    if (negative) continue;
    // A quality is something about the role model. "I love coding" is about the student instead.
    const own = (/ i (?:\S+ )?(?:love|like|enjoy) /.test(words) || likesOnly) && !admires && !figures.length && !known && !hasAny(words, THEM);
    if (!own && (explaining || admires || found.people.length || hasAny(words, THEM))) {
      for (const id of QUALITY_IDS) if (hasAny(words, QUALITIES[id].words)) add(found.qualities, id);
    }
    if (own && !wants) {
      for (const s of signalsFromText("interest", 1, words)) if (s.value > 0) add(found.activities, s.trait);
    }
  }
  rankProfessions(found.professions, normalise(text));
  return found;
}

// Several professions in one answer are kept as separate aspirations, never narrowed to one.
//   only         the one profession they named
//   first        one they clearly want, named alongside others they mention more loosely
//   alternative  one of several options ("engineer or lawyer", "confused between ...")
function rankProfessions(professions, plain) {
  const own = professions.filter((p) => p.influence !== "family");
  const wanted = own.filter((p) => p.wanted);
  for (const p of own) {
    p.rank = own.length === 1 && !hasAny(plain, ["or", "either", "between", "confused"]) ? "only"
      : wanted.length === 1 && own.length > 1 && p === wanted[0] ? "first" : "alternative";
  }
  for (const p of professions) { delete p.wanted; delete p.hedged; }
}

function jobsIn(words) {
  const titled = TITLES.filter((c) => new RegExp(` ${c.words}s? `).test(words))
    .filter((c, i, all) => !all.some((o, j) => j < i && o.words.includes(c.words)));
  // A full job title is more exact than the general word list. Words already inside a title
  // ("engineer" in "software engineer") do not count again, but other work named beside it does.
  let rest = words;
  for (const t of titled) rest = rest.replace(new RegExp(` ${t.words}s? `, "g"), " ");
  const areas = new Set(areasFromText(rest).map((a) => a.clusterId));
  for (const [id, list] of Object.entries(MORE_JOBS)) if (hasAny(rest, list)) areas.add(id);
  return [
    ...titled.map((c) => ({ careerId: c.id, clusterId: c.clusterId })),
    ...[...areas].filter((id) => !titled.some((t) => t.clusterId === id)).map((clusterId) => ({ careerId: null, clusterId })),
  ].slice(0, MAX_ASPIRATIONS);
}

// ---- The structured record ----

/** An aspiration with every field present. `field` is what a person is known for, not a suggestion. */
export function aspiration(values) {
  return {
    type: "person", figureId: null, field: null, clusterId: null, careerId: null, influence: "own",
    qualities: [], activities: [], similarWork: null, rank: null, ...values,
  };
}

/** How the student's role model or profession is described back to them. */
export function describe(a) {
  if (a.type === "profession") return a.careerId ? CAREER_BY_ID.get(a.careerId).title : a.clusterId ? AREA_LABELS[a.clusterId] : "A profession you have imagined";
  if (a.figureId) return FIGURES[a.figureId].label;
  if (a.type === "known_person") return "Someone you know";
  return a.field ? `Someone in ${lowerFirst(AREA_LABELS[a.field])}` : "Someone who inspires you";
}
const lowerFirst = (text) => text[0].toLowerCase() + text.slice(1);

/** clear: we know why. partial: we know who or what. unclear: we could not tell. */
export function clarityOf(a) {
  if (a.qualities.length || a.activities.length || a.similarWork === "yes" || (a.type === "profession" && a.clusterId)) return "clear";
  return a.figureId || a.field || a.type === "known_person" ? "partial" : "unclear";
}

/** Areas one aspiration points to: Map of area -> { support, basis }. A person alone gives none. */
export function areasOf(a) {
  const areas = new Map();
  const share = { own: 1, unknown: 1, shared: 0.5, family: 0 }[a.influence] ?? 0;
  const add = (id, support, basis) => {
    const value = support * share;
    if (value > 0 && value > (areas.get(id)?.support ?? 0)) areas.set(id, { support: value, basis });
  };
  if (a.type === "profession" && a.clusterId) add(a.clusterId, 1, { kind: "profession", careerId: a.careerId });
  if (a.type !== "profession" && a.similarWork === "yes" && a.field) add(a.field, 1, { kind: "similar_work" });
  for (const id of a.qualities) for (const [area, weight] of Object.entries(QUALITIES[id].areas)) add(area, 0.5 * weight, { kind: "quality", id, of: a.type });
  for (const id of a.activities) {
    for (const area of CLUSTER_IDS) if ((CLUSTERS[area].weights.interest[id] ?? 0) >= 0.6) add(area, 0.5, { kind: "activity", id });
  }
  return areas;
}

/** Reads a stored profile. Unknown IDs and shapes are dropped, and areas are always worked out again here. */
export function readStored(list) {
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const ids = (value, allowed) => (Array.isArray(value) ? [...new Set(value.filter((id) => allowed.includes(id)))] : []);
  return (Array.isArray(list) ? list : []).filter(isObject).slice(0, MAX_ASPIRATIONS).flatMap((a) => {
    if (!["person", "known_person", "profession"].includes(a.type) || !INFLUENCES.includes(a.influence)) return [];
    const career = CAREER_BY_ID.get(a.careerId);
    return [aspiration({
      type: a.type,
      figureId: Object.hasOwn(FIGURES, a.figureId ?? "") ? a.figureId : null,
      field: CLUSTER_IDS.includes(a.field) ? a.field : null,
      clusterId: career ? career.clusterId : CLUSTER_IDS.includes(a.clusterId) ? a.clusterId : null,
      careerId: career ? career.id : null,
      influence: a.influence,
      qualities: ids(a.qualities, QUALITY_IDS), activities: ids(a.activities, INTERESTS),
      similarWork: SIMILAR_WORK.includes(a.similarWork) ? a.similarWork : null,
      rank: a.type === "profession" && RANKS.includes(a.rank) ? a.rank : null,
    })];
  });
}

/**
 * The support aspirations give to each area, after exclusions. Used by the cards and to
 * explain them. `scores` are the interview-only area scores.
 *
 * Returns Map of area -> { support, order, basis, wanted }
 *   order:  points added when areas are put in order. Reduced by interest already recorded,
 *           so the same enthusiasm is not counted twice
 *   wanted: the student wants this work themselves, rather than admiring a quality
 */
export const ORDER_POINTS = 4;
export function aspirationSupport(aspirations, { scores, avoided = [], rejectedScience = false, isScienceArea = () => false }) {
  const result = new Map();
  for (const a of aspirations) {
    for (const [area, { support, basis }] of areasOf(a)) {
      const { parts } = scores.get(area);
      if (avoided.includes(area) || (rejectedScience && isScienceArea(area))) continue; // exclusions always win
      if (parts.interest < 0 || parts.subject < 0) continue;                              // and so do dislikes
      if (support <= (result.get(area)?.support ?? 0)) continue;                          // the strongest source counts, once
      result.set(area, {
        support, basis, order: ORDER_POINTS * support * (1 - Math.max(0, parts.interest)),
        wanted: basis.kind === "profession" || basis.kind === "similar_work",
      });
    }
  }
  return result;
}

/** One sentence that links a card to an aspiration. Never names the person. */
export function aspirationReason({ basis }, careerId) {
  switch (basis.kind) {
    case "profession": return basis.careerId === careerId
      ? "You told us you have imagined yourself in this profession."
      : "You have imagined yourself in this kind of work.";
    case "similar_work": return "You would like to do work like someone who inspires you.";
    case "quality": return basis.of === "profession"
      ? `You are drawn to ${QUALITIES[basis.id].label}, and it matters in this work.`
      : `You admire ${QUALITIES[basis.id].label} in someone who inspires you, and it matters in this work.`;
    default: return `You mentioned ${INTEREST_LABELS[basis.id]} when you told us what inspires you.`;
  }
}

function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") deepFreeze(child);
  return Object.freeze(value);
}
