// The interview's questions, answer options and the signals each option gives.
// See CAREER_ENGINE_SPEC.md section 3. Only this file defines what can be asked.
//
// A question has one or more `parts`. Each part is a group of options with a maximum
// number of choices. An option's `signals` are [group, trait, contribution].
// Every question's `text` must contain exactly one question mark.

import { AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS, STYLE_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { CLUSTERS } from "./taxonomy.mjs";
import { KINDS, QUALITIES, describe, qualitiesFor } from "./aspirations.mjs";

const interest = (trait, value) => ["interest", trait, value];
const motive = (trait, value = 1) => ["motivation", trait, value];
const opt = (id, label, signals = [], extra = {}) => ({ id, label, signals, ...extra });
const none = (id, label) => opt(id, label, [], { exclusive: true });

/** The interest that matters most to a cluster. */
export function leadInterest(clusterId) {
  return Object.entries(CLUSTERS[clusterId].weights.interest).sort((a, b) => b[1] - a[1])[0][0];
}

const ACTIVITIES = {
  making_fixing: "Build or repair something",
  computing: "Make a simple game, app or website",
  maths_puzzles: "Solve number or logic puzzles",
  physical_science: "Try experiments with light, motion or chemicals",
  living_world: "Look closely at plants, animals or nature",
  health_care: "Learn first aid or how the body works",
  visual_design: "Design a poster, outfit or room",
  stories_media: "Write, act, film or record a story",
  people_society: "Find out why people behave as they do",
  debate_fairness: "Debate an issue or argue for a fairer rule",
  money_trade: "Run a small stall and track the money",
  organising_leading: "Plan an event and get a team moving",
  sport_movement: "Train for a sport, dance or fitness goal",
};
const activities = (value) => Object.entries(ACTIVITIES).map(([id, label]) => opt(id, label, [interest(id, value)]));
const subjects = (group, value) => Object.entries(SUBJECT_LABELS).map(([id, label]) => opt(id, label, [[group, id, value]]));
const areas = (effect) => Object.entries(AREA_LABELS).map(([id, label]) => opt(id, label, [], { [effect]: id }));
const pair = (trait) => ({
  key: trait, max: 1,
  options: [
    opt("a", capital(STYLE_LABELS[trait][0]), [["style", trait, 1]]),
    opt("b", capital(STYLE_LABELS[trait][1]), [["style", trait, -1]]),
    opt("depends", "Depends", [["style", trait, 0]]),
  ],
});
const lifestyle = (key, a, b) => ({
  key, max: 1,
  options: [
    opt("a", a[1], [], { lifestyle: [key, a[0]] }),
    opt("b", b[1], [], { lifestyle: [key, b[0]] }),
    opt("depends", "Depends", [], { lifestyle: [key, "unsure"] }),
  ],
});

// `text` values: what a typed answer is worth. `thanks` is the local acknowledgement.
export const CORE_QUESTIONS = deepFreeze([
  {
    id: "Q01", topic: "natural interests",
    text: "On a free afternoon with no homework, what do you usually end up doing?",
    textGroup: "interest", textValue: 0.5, thanks: "It sounds like you enjoy {facts}.",
    // Broad options give a weaker hint to each interest than a specific answer does.
    parts: [{ key: "pick", max: 2, options: [
      opt("make", "Making, drawing or fixing things", [interest("making_fixing", 0.3), interest("visual_design", 0.3)], { broad: true }),
      opt("screen", "Computers, puzzles or strategy games", [interest("computing", 0.3), interest("maths_puzzles", 0.3)], { broad: true }),
      opt("active", "Sport, dance or being outdoors", [interest("sport_movement", 0.3)], { broad: true }),
      opt("stories", "Stories, films, music or writing", [interest("stories_media", 0.3)], { broad: true }),
      opt("science", "Science videos, experiments or nature", [interest("physical_science", 0.3), interest("living_world", 0.3)], { broad: true }),
      opt("people", "Listening to people or helping them", [interest("people_society", 0.3), interest("health_care", 0.3)], { broad: true }),
      opt("plan", "Planning things or earning a little money", [interest("organising_leading", 0.3), interest("money_trade", 0.3)], { broad: true }),
      opt("news", "News, discussions or debates", [interest("debate_fairness", 0.3)], { broad: true }),
      none("rest", "Mostly resting or on my phone"),
    ] }],
  },
  {
    id: "Q02", topic: "things to try",
    text: "Which of these activities would you happily try for a weekend?",
    textGroup: "interest", textValue: 0.5, thanks: "Good choices. You seem drawn to {facts}.",
    parts: [
      { key: "try", label: "I would try (up to 3)", max: 3, options: activities(0.5) },
      { key: "skip", label: "I would skip (up to 2)", max: 2, options: activities(-0.7) },
    ],
  },
  {
    id: "Q03", topic: "school subjects",
    text: "Forget marks for a minute. Which school subjects do you enjoy, and which are not for you?",
    textGroup: "liking", textValue: 1, thanks: "Thanks. {facts} came through clearly.",
    parts: [
      { key: "like", label: "I enjoy (up to 4)", max: 4, options: subjects("liking", 1) },
      { key: "dislike", label: "Not for me (up to 4)", max: 4, options: subjects("liking", -1) },
    ],
  },
  {
    id: "Q04", topic: "study comfort",
    text: "Which subjects feel comfortable to learn, and which take a lot of effort?",
    textGroup: "confidence", textValue: 1, thanks: "Thank you for being honest about that.",
    parts: [
      { key: "comfortable", label: "Comfortable (up to 3)", max: 3, options: subjects("confidence", 1) },
      { key: "effort", label: "Takes effort (up to 3)", max: 3, options: subjects("confidence", -1) },
    ],
  },
  {
    id: "Q05", topic: "strengths",
    text: "Tell me about something you did that you felt proud of. What was your part in it?",
    textGroup: "interest", textValue: 0.3, thanks: "That is something to feel good about.",
    parts: [{ key: "pick", label: "Pick up to 2, or type your own", max: 2, options: [
      opt("fixed", "Made or fixed something", [interest("making_fixing", 0.3)], { strength: "making" }),
      opt("app", "Built a game, app or website", [interest("computing", 0.3)], { strength: "problem_solving" }),
      opt("puzzle", "Cracked a difficult puzzle", [interest("maths_puzzles", 0.3)], { strength: "problem_solving" }),
      opt("experiment", "Did a science project or model", [interest("physical_science", 0.3)], { strength: "observing" }),
      opt("nature", "Looked after plants or animals", [interest("living_world", 0.3)], { strength: "caring" }),
      opt("unwell", "Helped someone who was unwell", [interest("health_care", 0.3)], { strength: "caring" }),
      opt("drew", "Drew or designed something", [interest("visual_design", 0.3)], { strength: "creating" }),
      opt("performed", "Wrote, acted or performed", [interest("stories_media", 0.3)], { strength: "creating" }),
      opt("friend", "Helped a friend sort out a problem", [interest("people_society", 0.3)], { strength: "caring" }),
      opt("spoke", "Spoke up for something fair", [interest("debate_fairness", 0.3)], { strength: "leading" }),
      opt("sold", "Sold something or managed money", [interest("money_trade", 0.3)], { strength: "organising" }),
      opt("event", "Organised an event or a team", [interest("organising_leading", 0.3)], { strength: "organising" }),
      opt("trained", "Got better at a sport through practice", [interest("sport_movement", 0.3)], { strength: "persistence" }),
      opt("taught", "Explained something to a classmate", [], { strength: "explaining" }),
    ] }],
  },
  {
    id: "Q06", topic: "solving problems",
    text: "Your class stall at the school fair is getting very few visitors. What would you do first?",
    textGroup: "interest", textValue: 0.3, thanks: "That is a practical way to start.",
    parts: [{ key: "pick", max: 1, options: [
      opt("redesign", "Redesign the posters and display", [interest("visual_design", 0.3)]),
      opt("rebuild", "Rebuild or rearrange the stall", [interest("making_fixing", 0.3)]),
      opt("prices", "Check prices and offer a deal", [interest("money_trade", 0.3)]),
      opt("team", "Give everyone in the team a clear job", [interest("organising_leading", 0.3)]),
      opt("announce", "Make a fun announcement or act", [interest("stories_media", 0.3)]),
      opt("ask", "Ask visitors what they want", [interest("people_society", 0.3)]),
      opt("pattern", "Work out when visitors came and why", [interest("maths_puzzles", 0.3)]),
      opt("online", "Set up an online order page", [interest("computing", 0.3)]),
      opt("test", "Test two ideas and compare them", [interest("physical_science", 0.3)]),
      opt("rules", "Ask the teachers for a fairer spot", [interest("debate_fairness", 0.3)]),
      opt("healthy", "Offer healthy food or a first-aid corner", [interest("health_care", 0.3)]),
      opt("plants", "Add a plant or nature corner", [interest("living_world", 0.3)]),
      opt("games", "Run a quick sports challenge", [interest("sport_movement", 0.3)]),
    ] }],
  },
  {
    // Kept apart from the scored questions: the answers become aspirations, never evidence.
    id: "Q12", topic: "who or what inspires you",
    text: "Is there anyone whose professional journey inspires you, or is there a profession you have always imagined yourself pursuing?",
    thanks: "Thank you for sharing that.",
    parts: [{ key: "who", label: "Pick up to 2, or type a name or profession", max: 2, options: [
      ...Object.entries(KINDS).map(([id, kind]) => opt(id, kind.label, [], { kind: id })),
      none("nobody", "No one in particular"),
    ] }],
  },
  {
    id: "Q07", topic: "work style and future life",
    text: "Picture a working day you would enjoy. Which side is closer to you?",
    thanks: "That gives me a clearer picture.",
    parts: [
      pair("hands_on"), pair("people"), pair("open_ended"), pair("outdoors"),
      lifestyle("location", ["near_home", "Living near home"], ["open_to_move", "Moving to a new place"]),
      lifestyle("hours", ["regular", "Regular hours"], ["varied", "Days that change"]),
    ],
  },
  {
    id: "Q08", topic: "motivation",
    text: "Which two things matter most to you in your future work?",
    textGroup: "motivation", textValue: 1, thanks: "Those are good things to care about.",
    parts: [{ key: "pick", label: "Pick up to 2", max: 2, options: [
      opt("help_others", "Helping people", [motive("help_others")]),
      opt("create", "Creating something new", [motive("create")]),
      opt("understand", "Understanding how things work", [motive("understand")]),
      opt("make_things_work", "Solving practical problems", [motive("make_things_work")]),
      opt("independence", "Making my own decisions", [motive("independence")]),
      opt("society", "Making society fairer", [motive("society")]),
      opt("challenge", "Taking on challenges", [motive("challenge")]),
      // Most students care about income, so it says nothing about which field fits.
      opt("income", "A steady income", [], { lifestyle: ["steadyIncomeImportant", true] }),
    ] }],
  },
  {
    id: "Q09", topic: "jobs you are curious about",
    text: "Which kinds of work are you curious about, even a little?",
    textGroup: "interest", textValue: 0.2, thanks: "Curiosity is a good place to start.",
    parts: [
      { key: "area", label: "Areas of work (up to 3)", max: 3, options: areas("curious") },
      { key: "sure", label: "How clear is your future plan right now?", max: 1, options: [
        opt("clear", "Quite clear", [], { outlook: "clear" }),
        opt("ideas", "A few ideas", [], { outlook: "some_ideas" }),
        opt("open", "Not clear yet", [], { outlook: "not_clear" }),
      ] },
    ],
  },
  {
    id: "Q11", topic: "things to avoid",
    text: "Is there any kind of work you would rather avoid?",
    private: true, thanks: "Thanks, I will keep that in mind.",
    parts: [
      { key: "area", label: "Areas of work (up to 3)", max: 3, options: [...areas("avoid"), none("nothing", "Nothing to avoid")] },
      { key: "condition", label: "Working conditions", max: 5, options:
        Object.entries(CONDITION_LABELS).map(([id, label]) => opt(id, label, [], { avoidCondition: id })) },
    ],
  },
]);

// The one conditional question. `interests` decides which version qualifies.
export const PROBES = deepFreeze([
  {
    id: "Q10-SCI", topic: "directions within science", needsScienceGate: true,
    interests: ["physical_science", "making_fixing", "computing", "maths_puzzles", "living_world", "health_care"],
    compares: ["engineering", "tech_data", "natural_sci", "health"],
    text: "You seem to enjoy some science topics. Which would you like to find out more about?",
    parts: [{ key: "pick", max: 1, options: [
      opt("machines", "How machines, structures or circuits work", [interest("physical_science", 0.3), interest("making_fixing", 0.3)]),
      opt("bodies", "How bodies, plants or diseases work", [interest("health_care", 0.3), interest("living_world", 0.3)]),
      opt("software", "How software and data work", [interest("computing", 0.3)]),
      opt("several", "More than one of these"),
      none("neither", "None of these, really"),
    ] }],
  },
  {
    id: "Q10-COM", topic: "directions within business",
    interests: ["money_trade", "organising_leading"], compares: ["business", "finance"],
    text: "In a small business, which part sounds most interesting to you?",
    parts: [{ key: "pick", max: 1, options: [
      opt("money", "Tracking money and prices", [interest("money_trade", 0.3)]),
      opt("grow", "Starting it and leading the team", [interest("organising_leading", 0.3)]),
      opt("several", "Both", [interest("money_trade", 0.3), interest("organising_leading", 0.3)]),
      none("neither", "Neither"),
    ] }],
  },
  {
    id: "Q10-HUM", topic: "directions within people and society",
    interests: ["people_society", "debate_fairness"], compares: ["humanities", "law_policy"],
    text: "Which of these ideas would you rather explore?",
    parts: [{ key: "pick", max: 1, options: [
      opt("people", "Why people think and act as they do", [interest("people_society", 0.3)]),
      opt("rules", "How rules and laws could be fairer", [interest("debate_fairness", 0.3)]),
      opt("several", "Both", [interest("people_society", 0.3), interest("debate_fairness", 0.3)]),
      none("neither", "Neither"),
    ] }],
  },
  {
    id: "Q10-CRE", topic: "directions within creative work",
    interests: ["visual_design", "stories_media"], compares: ["design", "media"],
    text: "When you create something, which part do you like most?",
    parts: [{ key: "pick", max: 1, options: [
      opt("look", "How it looks", [interest("visual_design", 0.3)]),
      opt("story", "The story or message", [interest("stories_media", 0.3)]),
      opt("built", "How it is built and used", [interest("making_fixing", 0.3)]),
      opt("several", "More than one of these"),
    ] }],
  },
  {
    id: "Q10-WIDE", topic: "what catches your eye", interests: [], compares: [],
    text: "Which of these headlines would you open first?",
    parts: [{ key: "pick", max: 1, options: [
      opt("animal", "A rare animal is seen again after 50 years", [interest("living_world", 0.3)]),
      opt("shop", "How a small shop doubled its customers", [interest("money_trade", 0.3)]),
      opt("set", "Inside the design of a famous film set", [interest("visual_design", 0.3)]),
      opt("friends", "Why some friendships last for life", [interest("people_society", 0.3)]),
      opt("athlete", "A day in the life of a young athlete", [interest("sport_movement", 0.3)]),
      opt("app", "Students build an app for their village", [interest("computing", 0.3)]),
      none("neither", "None of these"),
    ] }],
  },
]);

// ---- Follow-ups. Each builds a question from engine IDs, never from typed text. ----

/** Asks a question again in a simpler way. The answer still counts as that question. */
export function clarifyQuestion(question) {
  return {
    ...question, id: `FU-CLARIFY-${question.id}`, answersAs: question.id, isFollowUp: true,
    text: {
      Q02: "Imagine a free weekend. What is closest to something you might try?",
      Q03: "Think of a normal school week. Which classes do you look forward to?",
      Q05: "Can you think of one small thing you did well, even at home or with friends?",
    }[question.id],
  };
}

export function contradictionQuestion(trait) {
  return {
    id: "FU-CONTRA", topic: "mixed feelings", isFollowUp: true, trait,
    text: `You showed interest in ${INTEREST_LABELS[trait]}, but also some doubt. How do you really feel about it?`,
    textGroup: null, thanks: "That clears it up, thank you.",
    parts: [{ key: "pick", max: 1, options: [
      opt("yes", "I do enjoy it", [interest(trait, 0.3)], { resolves: "enjoys" }),
      opt("sometimes", "Only sometimes", [], { resolves: "mixed" }),
      opt("no", "Not really", [interest(trait, -0.3)], { resolves: "avoids" }),
    ] }],
  };
}

export function reasonQuestion(clusterId) {
  return {
    id: "FU-REASON", topic: "why that work interests you", isFollowUp: true, clusterId,
    text: `You were curious about ${AREA_LABELS[clusterId].toLowerCase()}. What makes it interesting to you?`,
    textGroup: "interest", textValue: 0.3, thanks: "Knowing the reason really helps.",
    parts: [{ key: "pick", max: 1, options: [
      opt("activity", "I like the work itself", [interest(leadInterest(clusterId), 0.3)], { ownReason: "likes the work itself" }),
      opt("people", "Helping people through it", [motive("help_others", 0.3)], { ownReason: "helping people" }),
      opt("hard", "It looks challenging", [motive("challenge", 0.3)], { ownReason: "the challenge" }),
      opt("income", "Good income or respect", [], { lifestyle: ["steadyIncomeImportant", true] }),
      // Recorded, but never scored as the student's own interest.
      opt("family", "My family suggested it", [], { family: true }),
    ] }],
  };
}

/**
 * Asks what the student sees in a role model or profession, and whether they want that kind of
 * work themselves. One question covers everyone they named, so it is not repeated for each.
 */
export function aspirationQuestion(aspirations) {
  const people = aspirations.filter((a) => a.type !== "profession");
  const about = people.length ? people : aspirations;
  const names = people.filter((a) => a.figureId).map(describe);
  const known = people.some((a) => a.type === "known_person");
  const target = !people.length ? "that work" : names.length === people.length ? names.join(" and ") : people.length > 1 ? "them" : "this person";
  const offered = [...new Set(about.flatMap((a) => qualitiesFor(a.field ?? a.clusterId)))].slice(0, 8);
  const unnamedProfession = !people.length && !aspirations.some((a) => a.clusterId);

  const parts = [{
    key: "admire", label: people.length ? "What inspires me (up to 3)" : "What draws me to it (up to 3)", max: 3,
    options: offered.map((id) => opt(id, capital(QUALITIES[id].label), [], { admires: id })),
  }];
  if (unnamedProfession) parts.unshift({ key: "work", label: "The kind of work (up to 2)", max: 2, options: areas("imagined") });
  if (people.length) parts.push({ key: "similar", label: "My own future", max: 1, options: [
    opt("yes", "I would like to do similar work", [], { similar: "yes" }),
    opt("no", "I admire them, but want a different path", [], { similar: "no" }),
    opt("unsure", "I have not decided", [], { similar: "unsure" }),
  ] });
  if (!people.length || known) parts.push({ key: "idea", label: known ? "If I follow this path, the idea is" : "This idea is", max: 1, options: [
    opt("own", "My own", [], { influence: "own" }),
    opt("shared", "Partly my family's", [], { influence: "shared" }),
    opt("family", "Mostly my family's", [], { influence: "family" }),
  ] });
  return {
    id: "FU-ASPIRE", answersAs: "Q12", topic: "what inspires you", isFollowUp: true, thanks: "Thank you, that helps me understand.",
    text: people.length ? `What inspires you most about ${target}?` : unnamedProfession ? "What kind of work have you imagined, and what draws you to it?" : "What draws you most to that work?",
    parts,
  };
}

export function gapQuestion(clusterA, clusterB) {
  const side = (id, clusterId) => opt(id, ACTIVITIES[leadInterest(clusterId)], [interest(leadInterest(clusterId), 0.3)]);
  return {
    id: "FU-GAP", topic: "choosing between two interests", isFollowUp: true,
    text: "If you had one month for just one of these, which would you pick?",
    thanks: "That helps me tell them apart.",
    parts: [{ key: "pick", max: 1, options: [side("a", clusterA), side("b", clusterB), opt("several", "Both equally"), none("neither", "Neither")] }],
  };
}

function capital(text) {
  return text[0].toUpperCase() + text.slice(1);
}

function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") deepFreeze(child);
  return Object.freeze(value);
}
