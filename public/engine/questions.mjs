// The interview's questions, and what an answer to each can mean. See CAREER_ENGINE_SPEC.md
// section 3. Only this file defines what can be asked.
//
// Students answer in their own words. Nothing here is shown to them as a choice.
// A question has one or more `parts`: the answer key. Each part is a group of meanings with a
// maximum number that one answer can have. An option's `signals` are [group, trait, contribution],
// and its `words` are what a typed or spoken answer must say for it to count (signals.mjs).
//   anyTone:  counts even in a negative sentence ("I am not sure" is still about being unsure)
//   opposite: the option a negative sentence means instead ("I don't like working alone")
// Every question's `text` must contain exactly one question mark, and must never list answers.

import { AREA_LABELS, CONDITION_LABELS, INTEREST_LABELS, STYLE_LABELS, SUBJECT_LABELS } from "./labels.mjs";
import { CLUSTERS } from "./taxonomy.mjs";
import { KINDS, QUALITIES, describe, qualitiesFor } from "./aspirations.mjs";
import { CAREER_BY_ID } from "./careers.mjs";
import { CLASS12_SUBJECTS, STREAM_LABELS } from "./pathways.mjs";
import { MAX_PERSONALITIES, MOTIVATION_CARDS, PERSONALITIES } from "./journey.mjs";

const interest = (trait, value) => ["interest", trait, value];
const motive = (trait, value = 1) => ["motivation", trait, value];
const opt = (id, label, signals = [], extra = {}) => ({ id, label, signals, ...extra });
const none = (id, label) => opt(id, label, [], { exclusive: true });
// Adds the words that let a typed answer count as this option.
const say = (option, words, extra = {}) => ({ ...option, words, ...extra });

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
// What a student might say about each side of a working day.
const STYLE_WORDS = {
  hands_on: [["with my hands", "hands on", "practical work", "physical work", "making things", "building things", "fixing things"],
    ["desk", "laptop", "computer all day", "sitting"]],
  people: [["people", "team", "teams", "together", "colleagues", "customers", "meeting", "talking to"],
    ["alone", "on my own", "by myself", "quiet", "independently", "solo"]],
  open_ended: [["my own way", "freedom", "creative", "new things", "something new", "different every day", "flexible", "experiment*"],
    ["clear steps", "instructions", "routine", "fixed tasks", "structured", "clear rules", "step by step", "same every day"]],
  outdoors: [["outdoors", "outside", "outdoor", "field", "on site", "moving around", "travel*"],
    ["indoors", "inside", "office", "one place"]],
};
const pair = (trait) => ({
  key: trait, max: 1,
  options: [
    say(opt("a", capital(STYLE_LABELS[trait][0]), [["style", trait, 1]]), STYLE_WORDS[trait][0], { opposite: "b" }),
    say(opt("b", capital(STYLE_LABELS[trait][1]), [["style", trait, -1]]), STYLE_WORDS[trait][1], { opposite: "a" }),
    opt("depends", "Depends", [["style", trait, 0]]),
  ],
});
const lifestyle = (key, a, b) => ({
  key, max: 1,
  options: [
    say(opt("a", a[1], [], { lifestyle: [key, a[0]] }), a[2], { opposite: "b" }),
    say(opt("b", b[1], [], { lifestyle: [key, b[0]] }), b[2], { opposite: "a" }),
    opt("depends", "Depends", [], { lifestyle: [key, "unsure"] }),
  ],
});

// Things a student might want to avoid, said in any tone ("no blood", "I hate travelling").
const CONDITION_WORDS = {
  medical_settings: ["blood", "injection*", "needle*", "surgery", "sick people"],
  public_speaking: ["public speaking", "in public", "speaking in front", "stage", "presentation*", "speech*", "crowds"],
  long_desk_hours: ["desk", "sitting all day", "sitting for long", "office job", "computer all day"],
  frequent_travel: ["travel*", "away from home"],
  physical_risk: ["danger*", "risky", "risk", "heights", "injur*", "unsafe"],
};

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
    text: "If you had a free weekend to try something new, what would you like to try?",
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
      say(opt("fixed", "Made or fixed something", [interest("making_fixing", 0.3)], { strength: "making" }), ["fixed", "repair*", "built a", "made a", "make a", "building a"]),
      say(opt("app", "Built a game, app or website", [interest("computing", 0.3)], { strength: "problem_solving" }), ["app", "apps", "website", "game", "coded", "coding", "program*"]),
      say(opt("puzzle", "Cracked a difficult puzzle", [interest("maths_puzzles", 0.3)], { strength: "problem_solving" }), ["puzzle*", "solved", "olympiad", "quiz"]),
      say(opt("experiment", "Did a science project or model", [interest("physical_science", 0.3)], { strength: "observing" }), ["experiment*", "science project", "model", "exhibition"]),
      say(opt("nature", "Looked after plants or animals", [interest("living_world", 0.3)], { strength: "caring" }), ["plant*", "animal*", "pet", "pets", "garden*"]),
      say(opt("unwell", "Helped someone who was unwell", [interest("health_care", 0.3)], { strength: "caring" }), ["unwell", "sick", "first aid", "injured", "hurt"]),
      say(opt("drew", "Drew or designed something", [interest("visual_design", 0.3)], { strength: "creating" }), ["drew", "draw*", "design*", "paint*", "sketch*", "poster*"]),
      say(opt("performed", "Wrote, acted or performed", [interest("stories_media", 0.3)], { strength: "creating" }), ["wrote", "acted", "acting", "performed", "sang", "singing", "danc*", "drama", "speech"]),
      say(opt("friend", "Helped a friend sort out a problem", [interest("people_society", 0.3)], { strength: "caring" }), ["helped my friend", "helped a friend", "helped my friends", "listened"]),
      say(opt("spoke", "Spoke up for something fair", [interest("debate_fairness", 0.3)], { strength: "leading" }), ["spoke up", "stood up", "unfair", "fairer", "complain*"]),
      say(opt("sold", "Sold something or managed money", [interest("money_trade", 0.3)], { strength: "organising" }), ["sold", "selling", "earned", "business"]),
      say(opt("event", "Organised an event or a team", [interest("organising_leading", 0.3)], { strength: "organising" }), ["organis*", "organiz*", "event", "led the team", "planned"]),
      say(opt("trained", "Got better at a sport through practice", [interest("sport_movement", 0.3)], { strength: "persistence" }), ["practice*", "practis*", "trained", "training", "tournament", "won"]),
      say(opt("taught", "Explained something to a classmate", [], { strength: "explaining" }), ["taught", "teach*", "explained", "explain*"]),
    ] }],
  },
  {
    id: "Q06", topic: "solving problems",
    text: "Your class stall at the school fair is getting very few visitors. What would you do first?",
    textGroup: "interest", textValue: 0.3, thanks: "That is a practical way to start.",
    parts: [{ key: "pick", max: 1, options: [
      say(opt("redesign", "Redesign the posters and display", [interest("visual_design", 0.3)]), ["poster*", "decorat*", "display", "colour*", "design*", "banner*"]),
      say(opt("rebuild", "Rebuild or rearrange the stall", [interest("making_fixing", 0.3)]), ["rearrange", "move the stall", "rebuild", "build*", "fix*"]),
      say(opt("prices", "Check prices and offer a deal", [interest("money_trade", 0.3)]), ["price*", "discount*", "offer", "deal", "cheaper", "free sample*"]),
      say(opt("team", "Give everyone in the team a clear job", [interest("organising_leading", 0.3)]), ["team", "jobs", "roles", "divide", "organis*", "organiz*"]),
      say(opt("announce", "Make a fun announcement or act", [interest("stories_media", 0.3)]), ["announce*", "shout", "perform*", "act", "sing*", "advert*", "promot*", "attract"]),
      say(opt("ask", "Ask visitors what they want", [interest("people_society", 0.3)]), ["ask*", "survey", "feedback", "what they want", "talk to"]),
      say(opt("pattern", "Work out when visitors came and why", [interest("maths_puzzles", 0.3)]), ["data", "count*", "pattern*", "track*", "analy*", "why"]),
      say(opt("online", "Set up an online order page", [interest("computing", 0.3)]), ["online", "instagram", "whatsapp", "website", "app", "social media", "qr"]),
      say(opt("test", "Test two ideas and compare them", [interest("physical_science", 0.3)]), ["test*", "try two", "compare", "experiment*"]),
      say(opt("rules", "Ask the teachers for a fairer spot", [interest("debate_fairness", 0.3)]), ["teacher*", "fairer", "better spot", "complain*"]),
      say(opt("healthy", "Offer healthy food or a first-aid corner", [interest("health_care", 0.3)]), ["healthy", "first aid", "nutrition*"]),
      say(opt("plants", "Add a plant or nature corner", [interest("living_world", 0.3)]), ["plant*", "nature", "flower*", "green"]),
      say(opt("games", "Run a quick sports challenge", [interest("sport_movement", 0.3)]), ["game*", "sport*", "challenge", "competition", "contest"]),
    ] }],
  },
  {
    // Kept apart from the scored questions: the answers become aspirations, never evidence.
    id: "Q12", topic: "who or what inspires you",
    text: "Does anyone's journey inspire you, such as one of these people or someone else, or is there a profession you have always imagined yourself pursuing?",
    thanks: "Thank you for sharing that.",
    parts: [
      // The role-model cards (journey.mjs). Choosing someone is never evidence for a field.
      { key: "people", label: "People on the cards (up to 3)", max: MAX_PERSONALITIES, options: [
        ...PERSONALITIES.map((p) => opt(p.id, p.name, [], { figureId: p.figureId })),
        none("dont_know", "I don't know these people"),
      ] },
      { key: "who", label: "Pick up to 2, or type a name or profession", max: 2, options: [
        ...Object.entries(KINDS).map(([id, kind]) => opt(id, kind.label, [], { kind: id })),
        none("nobody", "No one in particular"),
      ] },
    ],
  },
  {
    id: "Q07", topic: "work style and future life",
    // Future self: asked during the main conversation, not as a separate exercise.
    text: "Imagine yourself at about 25, in work you really enjoy. What does a typical working day look like: what are you doing, where are you, and who is around you?",
    thanks: "That gives me a clearer picture.",
    parts: [
      pair("hands_on"), pair("people"), pair("open_ended"), pair("outdoors"),
      lifestyle("location", ["near_home", "Living near home", ["near home", "near my family", "my city", "my town", "close to home", "hometown"]],
        ["open_to_move", "Moving to a new place", ["move", "abroad", "another city", "new city", "new place", "another country"]]),
      lifestyle("hours", ["regular", "Regular hours", ["fixed hours", "regular hours", "9 to 5", "nine to five", "weekends off"]],
        ["varied", "Days that change", ["different hours", "varied", "flexible hours", "no fixed hours", "every day is different"]]),
    ],
  },
  {
    id: "Q08", topic: "motivation",
    text: "What would make your future work feel worthwhile to you?",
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
      say(opt("income", "A steady income", [], { lifestyle: ["steadyIncomeImportant", true] }), ["salary", "steady income", "income", "stable", "secure", "earn*", "money", "pay"]),
    ] }],
  },
  {
    id: "Q09", topic: "jobs you are curious about",
    text: "What kinds of work are you curious about, even a little?",
    textGroup: "interest", textValue: 0.2, thanks: "Curiosity is a good place to start.",
    parts: [
      { key: "area", label: "Areas of work (up to 3)", max: 3, options: areas("curious") },
      { key: "sure", label: "How clear is your future plan right now?", max: 1, options: [
        say(opt("open", "Not clear yet", [], { outlook: "not_clear" }), ["not sure", "no idea", "dont know", "not clear", "undecided", "confused"], { anyTone: true }),
        say(opt("ideas", "A few ideas", [], { outlook: "some_ideas" }), ["few ideas", "some ideas", "maybe", "thinking about", "a few"]),
        say(opt("clear", "Quite clear", [], { outlook: "clear" }), ["i know", "already decided", "definitely", "certain", "i am sure", "im sure"]),
      ] },
    ],
  },
  {
    id: "Q11", topic: "things to avoid",
    text: "Is there any kind of work, or anything about work, that you would rather avoid?",
    private: true, thanks: "Thanks, I will keep that in mind.",
    parts: [
      { key: "area", label: "Areas of work (up to 3)", max: 3, options: [...areas("avoid"), none("nothing", "Nothing to avoid")] },
      { key: "condition", label: "Working conditions", max: 5, options:
        Object.entries(CONDITION_LABELS).map(([id, label]) => say(opt(id, label, [], { avoidCondition: id }), CONDITION_WORDS[id], { anyTone: true })) },
    ],
  },
]);

// The one conditional question. Each version is open: its options are only an answer key. `interests` decides which version qualifies.
export const PROBES = deepFreeze([
  {
    id: "Q10-SCI", topic: "directions within science", needsScienceGate: true,
    interests: ["physical_science", "making_fixing", "computing", "maths_puzzles", "living_world", "health_care"],
    compares: ["engineering", "tech_data", "natural_sci", "health"],
    text: "You seem to enjoy some science topics. What in science would you most like to find out more about?",
    textGroup: "interest", textValue: 0.3,
    parts: [{ key: "pick", max: 1, options: [
      say(opt("machines", "How machines, structures or circuits work", [interest("physical_science", 0.3), interest("making_fixing", 0.3)]), ["machine*", "engine*", "circuit*", "structure*", "bridge*", "electric*", "rocket*", "physics"]),
      say(opt("bodies", "How bodies, plants or diseases work", [interest("health_care", 0.3), interest("living_world", 0.3)]), ["body", "bodies", "disease*", "medicine", "plant*", "animal*", "cell*", "gene*", "biology"]),
      say(opt("software", "How software and data work", [interest("computing", 0.3)]), ["software", "coding", "code", "data", "ai", "app", "apps", "computer*"]),
      opt("several", "More than one of these"),
      none("neither", "None of these, really"),
    ] }],
  },
  {
    id: "Q10-COM", topic: "directions within business",
    interests: ["money_trade", "organising_leading"], compares: ["business", "finance"],
    text: "Imagine helping to run a small business. What part of it would you enjoy most?",
    textGroup: "interest", textValue: 0.3,
    parts: [{ key: "pick", max: 1, options: [
      say(opt("money", "Tracking money and prices", [interest("money_trade", 0.3)]), ["money", "price*", "account*", "profit*", "budget*", "numbers"]),
      say(opt("grow", "Starting it and leading the team", [interest("organising_leading", 0.3)]), ["start*", "lead*", "team", "grow*", "ideas", "marketing", "customers"]),
      opt("several", "Both", [interest("money_trade", 0.3), interest("organising_leading", 0.3)]),
      none("neither", "Neither"),
    ] }],
  },
  {
    id: "Q10-HUM", topic: "directions within people and society",
    interests: ["people_society", "debate_fairness"], compares: ["humanities", "law_policy"],
    text: "What would you most like to understand better about people or society?",
    textGroup: "interest", textValue: 0.3,
    parts: [{ key: "pick", max: 1, options: [
      say(opt("people", "Why people think and act as they do", [interest("people_society", 0.3)]), ["people", "mind*", "behav*", "psycholog*", "feel*", "friendship*", "emotion*"]),
      say(opt("rules", "How rules and laws could be fairer", [interest("debate_fairness", 0.3)]), ["law*", "rules", "justice", "fair*", "rights", "government", "politic*"]),
      opt("several", "Both", [interest("people_society", 0.3), interest("debate_fairness", 0.3)]),
      none("neither", "Neither"),
    ] }],
  },
  {
    id: "Q10-CRE", topic: "directions within creative work",
    interests: ["visual_design", "stories_media"], compares: ["design", "media"],
    text: "When you make something creative, what part of it do you enjoy most?",
    textGroup: "interest", textValue: 0.3,
    parts: [{ key: "pick", max: 1, options: [
      say(opt("look", "How it looks", [interest("visual_design", 0.3)]), ["look*", "colour*", "design*", "style", "visual*", "draw*"]),
      say(opt("story", "The story or message", [interest("stories_media", 0.3)]), ["story", "stories", "message", "meaning", "writing", "script*"]),
      say(opt("built", "How it is built and used", [interest("making_fixing", 0.3)]), ["build*", "how it works", "making it work", "function*"]),
      opt("several", "More than one of these"),
    ] }],
  },
  {
    id: "Q10-WIDE", topic: "what catches your eye", interests: [], compares: [],
    text: "What is something you like to read or watch about, just because it interests you?",
    textGroup: "interest", textValue: 0.3,
    parts: [{ key: "pick", max: 1, options: [
      say(opt("animal", "A rare animal is seen again after 50 years", [interest("living_world", 0.3)]), ["animal*", "wildlife", "nature", "plant*", "forest*"]),
      say(opt("shop", "How a small shop doubled its customers", [interest("money_trade", 0.3)]), ["business*", "shop*", "money", "startup*", "entrepreneur*"]),
      say(opt("set", "Inside the design of a famous film set", [interest("visual_design", 0.3)]), ["design*", "film*", "art", "fashion", "architecture"]),
      say(opt("friends", "Why some friendships last for life", [interest("people_society", 0.3)]), ["people", "friend*", "psycholog*", "relationship*", "mind*"]),
      say(opt("athlete", "A day in the life of a young athlete", [interest("sport_movement", 0.3)]), ["sport*", "athlete*", "cricket", "football", "fitness", "olympic*"]),
      say(opt("app", "Students build an app for their village", [interest("computing", 0.3)]), ["app", "apps", "tech*", "coding", "gadget*", "computer*", "ai", "robot*"]),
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
      Q02: "Imagine a free weekend with nothing planned. What is one small thing you might enjoy trying, at home or outside?",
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
      // In this order, so "not always" reads as mixed and "I don't enjoy it" as a no.
      say(opt("sometimes", "Only sometimes", [], { resolves: "mixed" }), ["sometimes", "depends", "a bit", "a little", "not always", "mixed", "kind of", "sort of", "both"], { anyTone: true }),
      say(opt("no", "Not really", [interest(trait, -0.3)], { resolves: "avoids" }), ["not really", "no", "not for me", "dont", "nahi"], { anyTone: true }),
      say(opt("yes", "I do enjoy it", [interest(trait, 0.3)], { resolves: "enjoys" }), ["yes", "i do", "enjoy", "love", "like it", "really like", "haan"]),
    ] }],
  };
}

export function reasonQuestion(clusterId) {
  return {
    id: "FU-REASON", topic: "why that work interests you", isFollowUp: true, clusterId,
    text: `You were curious about ${AREA_LABELS[clusterId].toLowerCase()}. What makes it interesting to you?`,
    textGroup: "interest", textValue: 0.3, thanks: "Knowing the reason really helps.",
    parts: [{ key: "pick", max: 2, options: [
      // Recorded, but never scored as the student's own interest.
      say(opt("family", "My family suggested it", [], { family: true }), ["my parents", "my father", "my mother", "my family", "my dad", "my mom", "my papa", "my mummy", "suggested"], { anyTone: true }),
      say(opt("activity", "I like the work itself", [interest(leadInterest(clusterId), 0.3)], { ownReason: "likes the work itself" }), ["the work itself", "doing it", "fun", "interesting", "enjoy"]),
      say(opt("people", "Helping people through it", [motive("help_others", 0.3)], { ownReason: "helping people" }), ["help*", "people"]),
      say(opt("hard", "It looks challenging", [motive("challenge", 0.3)], { ownReason: "the challenge" }), ["challeng*", "hard", "difficult", "tough"]),
      say(opt("income", "Good income or respect", [], { lifestyle: ["steadyIncomeImportant", true] }), ["money", "salary", "income", "respect", "pay", "rich"]),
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
  // For the people on the cards, the same seven reasons for everyone, so the choices never hint
  // at a profession. For anyone else, reasons that mix their field with other strengths.
  const carded = people.some((a) => PERSONALITIES.some((p) => p.figureId === a.figureId));
  const offered = carded ? MOTIVATION_CARDS.map((m) => m.quality)
    : [...new Set(about.flatMap((a) => qualitiesFor(a.field ?? a.clusterId)))].slice(0, 8);
  const unnamedProfession = !people.length && !aspirations.some((a) => a.clusterId);

  const parts = [{
    key: "admire", label: people.length ? "What inspires me (up to 3)" : "What draws me to it (up to 3)", max: 3,
    options: offered.map((id) => opt(id, capital(QUALITIES[id].label), [], { admires: id })),
  }];
  if (unnamedProfession) parts.unshift({ key: "work", label: "The kind of work (up to 2)", max: 2, options: areas("imagined") });
  // Wanting similar work, or not, is read by readAspirations() in aspirations.mjs.
  if (people.length) parts.push({ key: "similar", label: "My own future", max: 1, options: [
    opt("yes", "I would like to do similar work", [], { similar: "yes" }),
    opt("no", "I admire them, but want a different path", [], { similar: "no" }),
    say(opt("unsure", "I have not decided", [], { similar: "unsure" }), ["not decided", "havent decided", "not sure", "dont know"], { anyTone: true }),
  ] });
  if (!people.length || known) parts.push({ key: "idea", label: known ? "If I follow this path, the idea is" : "This idea is", max: 1, options: [
    say(opt("family", "Mostly my family's", [], { influence: "family" }), ["parents want", "family wants", "father wants", "mother wants", "papa wants", "their idea", "my parents idea", "my familys idea"], { anyTone: true }),
    say(opt("shared", "Partly my family's", [], { influence: "shared" }), ["partly", "both of us", "together with my family", "my family and me", "me and my family"]),
    say(opt("own", "My own", [], { influence: "own" }), ["my own", "my idea", "i chose", "myself"]),
  ] });
  return {
    id: "FU-ASPIRE", answersAs: "Q12", topic: "what inspires you", isFollowUp: true, thanks: "Thank you, that helps me understand.",
    text: people.length ? `What inspires you most about ${target}, and would you like to do something similar one day?`
      : unnamedProfession ? "What kind of work have you imagined, and what draws you to it?" : "What draws you most to that work, and whose idea was it at first?",
    parts,
  };
}

export function gapQuestion(clusterA, clusterB) {
  const side = (id, clusterId) => opt(id, ACTIVITIES[leadInterest(clusterId)], [interest(leadInterest(clusterId), 0.3)]);
  return {
    id: "FU-GAP", topic: "choosing between two interests", isFollowUp: true, clusterA, clusterB,
    text: `Your answers point to both ${INTEREST_LABELS[leadInterest(clusterA)]} and ${INTEREST_LABELS[leadInterest(clusterB)]}. If you had a whole free month, what would you spend it on?`,
    textGroup: "interest", textValue: 0.3,
    thanks: "That helps me tell them apart.",
    parts: [{ key: "pick", max: 1, options: [side("a", clusterA), side("b", clusterB), opt("several", "Both equally"), none("neither", "Neither")] }],
  };
}

// ---- Discovery: never scored ----
// These questions build the picture the stream decision and the career ranking need: plans,
// Class 11 subjects, the future self, the work behind a job title, and short career experiments.
// Their answers never become scoring evidence (see discovery.mjs), so they cannot change a fit.
// They are always shown in the engine's own words (`fixedWording`), because they name streams,
// subjects or an activity that must stay exactly as written.

const discovery = (id, kind, topic, text, thanks, extra = {}) => ({
  id, discovery: kind, topic, text, thanks, isDiscovery: true, fixedWording: true, parts: [], ...extra,
});

export const DISCOVERY_QUESTIONS = deepFreeze([
  discovery("Q13", "stream", "stream plans",
    "Have you already thought about which stream you would like to choose after Class 10?",
    "Thanks. It is fine to be sure, unsure or somewhere in between."),
  // The page shows the four usual combinations (pathways.mjs) next to this question.
  discovery("Q14", "subjects", "Class 11 and 12 subjects",
    "Here is what each stream usually studies in Class 11 and 12. Which of these subjects would you enjoy, which would you rather not take, and are any you are curious about?",
    "Thank you. That tells me a lot about what you would enjoy studying.", { info: "combinations" }),
]);

/** Why the student leans towards the stream, or streams, they named. */
export function streamReasonQuestion(stream) {
  const name = stream === "SCIENCE" ? "Science" : stream === "SEVERAL" ? null : STREAM_LABELS[stream];
  return discovery("DS-STREAM-WHY", "stream_reason", "why that stream",
    name ? `What makes you lean towards ${name}?` : "What draws you to each of the streams you are thinking about?",
    "Knowing why helps me a lot.", { stream });
}

/** Asked when the student's picture of their future working day left out what matters most. */
export function futureQuestion() {
  return discovery("DS-FUTURE", "future", "your future working life",
    "In that working day, what would you be responsible for, and what difference would you like your work to make?",
    "That is a clear picture of the life you want.");
}

/** Task over title: what the student imagines doing in the work they named. */
export function goalQuestion({ careerId = null, clusterId = null } = {}) {
  const title = CAREER_BY_ID.get(careerId)?.title.toLowerCase() ?? (clusterId ? AREA_LABELS[clusterId].toLowerCase() : "the work you mentioned");
  return discovery("DS-GOAL", "goal", "the work behind the title",
    `You mentioned ${careerId || clusterId ? `${title} as work you might want` : title}. What do you picture yourself actually doing on a normal day in that work, and which parts would you enjoy most?`,
    "Thanks. What you would actually do matters more than the job title.", { careerId, clusterId });
}

/** When a subject the student said was not for them now sounds interesting. */
export function subjectQuestion(subject) {
  return discovery("DS-SUBJECT", "subject_clarify", "a subject you had mixed feelings about",
    `Earlier ${CLASS12_SUBJECTS[subject]} did not sound like your subject, but now parts of it seem to interest you. Is it the subject itself you do not enjoy, or things like exams, marks or how it is taught?`,
    "That difference really matters, thank you.", { subject });
}

// Short activities that let a student try a kind of work during the chat. One activity is
// never proof of anything: what they make of it is recorded as experiment evidence only.
export const EXPERIMENTS = deepFreeze({
  launch: { clusters: ["business", "finance"], tasks: ["organising", "communicating", "leading", "analysing"],
    text: "Let us try a quick activity. Imagine you have Rs 50,000 to launch a product for students. What would you create, and how would you get students to buy it?" },
  app: { clusters: ["tech_data"], tasks: ["technology", "problem_solving", "designing"],
    text: "Let us try a quick activity. Imagine you could design an app that fixes a problem students face every day. What would it do, and how would it work?" },
  teach: { clusters: ["humanities"], tasks: ["teaching", "communicating", "helping"],
    text: "Let us try a quick activity. Pick something you understand well and explain it in a few lines as if you were teaching a younger student. How would you explain it?" },
  redesign: { clusters: ["design"], tasks: ["designing", "problem_solving"],
    text: "Let us try a quick activity. Imagine you are redesigning your school timetable app or notice board. What would you change, and why?" },
  investigate: { clusters: ["natural_sci"], tasks: ["experimenting", "researching", "analysing"],
    text: "Let us try a quick activity. Imagine you notice that plants near one window grow much faster than the rest. How would you find out why?" },
  build: { clusters: ["engineering", "skilled"], tasks: ["building", "problem_solving", "designing"],
    text: "Let us try a quick activity. Your school water tank overflows every morning and wastes water. How would you design something simple to stop it?" },
  care: { clusters: ["health"], tasks: ["helping", "problem_solving", "researching"],
    text: "Let us try a quick activity. A younger student hurts their knee during a game and is scared. What would you do first, and what would you want to understand about the injury?" },
  agree: { clusters: ["law_policy"], tasks: ["communicating", "analysing", "leading"],
    text: "Let us try a quick activity. Your class must agree on one new school rule, and half the class disagrees with the other half. How would you help them reach a fair decision?" },
  broadcast: { clusters: ["media"], tasks: ["communicating", "performing"],
    text: "Let us try a quick activity. You have two minutes on the school radio to get everyone excited about a cleanliness drive. What would you say, and how would you say it?" },
  coach: { clusters: ["sport"], tasks: ["teaching", "organising", "helping"],
    text: "Let us try a quick activity. A friend wants to get fitter for sports day in four weeks. What plan would you make for them?" },
});
export const experimentFor = (clusterId) => Object.keys(EXPERIMENTS).find((id) => EXPERIMENTS[id].clusters.includes(clusterId)) ?? null;

export function experimentQuestion(clusterId) {
  const id = experimentFor(clusterId);
  return discovery("DS-EXPERIMENT", "experiment", "a quick career activity", EXPERIMENTS[id].text,
    "Thanks for giving that a go.", { clusterId, experimentId: id });
}

export function reflectQuestion(clusterId) {
  return discovery("DS-REFLECT", "reflect", "what the activity showed you",
    "How did that feel: which part did you enjoy, which part felt like hard work, and would you like to do things like that often?",
    "Thank you. Noticing that is really useful.", { clusterId, experimentId: experimentFor(clusterId) });
}

function capital(text) {
  return text[0].toUpperCase() + text.slice(1);
}

function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") deepFreeze(child);
  return Object.freeze(value);
}
