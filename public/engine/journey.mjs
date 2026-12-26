// The discovery journey: six connected sections, and the cards a student can tap in each.
// See CONVERSATION_V2.md.
//
// What this file decides:
//   - the order of the conversation, section by section (JOURNEY_ORDER)
//   - the cards shown for each question, and which answer-key option a card stands for
//   - two journey questions of its own: emerging fields (Imagine) and a real-world challenge
//     (Decide), plus small extra parts on three questions (how you learn, what you do when a
//     subject gets hard, and which subject combinations you would explore)
//
// What it never does:
//   - add scoring evidence. A card that stands for an answer-key option goes through that
//     question's answer key, with the key's own values, exactly as if the option were tapped.
//     Everything else here is journey evidence (journey-evidence.mjs), which the scoring code
//     and the stream decision never read
//   - hold an image, a link or a file name. Cards name an `art` key; the page looks that up in
//     public/visuals/manifest.mjs. Swapping or losing an image cannot change anything here
//
// Wording rules: plain English for a Class 10 student, no stream is better than another, and
// no card promises jobs, pay or success.

import { compareBySeed } from "./score-clusters.mjs";

export const JOURNEY_VERSION = "journey-1";

// ---- The six sections ----

export const SECTIONS = deepFreeze([
  { id: "discover", title: "Discover", tagline: "The person behind the student",
    intro: "Let us start with you: what you enjoy, what you make time for, and what you are proud of." },
  { id: "inspired", title: "Get inspired", tagline: "People and what moves you",
    intro: "Now some people who have built, healed, led and discovered things. What matters is why someone inspires you, not who they are." },
  { id: "imagine", title: "Imagine", tagline: "Fields shaping the future",
    intro: "Here are fields where people are working on new problems. Some you may know, some may be new. Pick what makes you curious." },
  { id: "decide", title: "Decide", tagline: "Real-world challenges",
    intro: "Time for a couple of real situations. There is no right answer: each choice is a different and useful way to help." },
  { id: "explore", title: "Explore", tagline: "Subjects and how you learn",
    intro: "Let us look at what you enjoy learning, how you like to learn, and the subjects you could study after Class 10." },
  { id: "envision", title: "Envision", tagline: "Your future self",
    intro: "Last part: what you would like your future to look like. It is completely fine not to know yet." },
]);
export const SECTION_IDS = Object.freeze(SECTIONS.map((s) => s.id));

// The order of the conversation. "PROBE" is whichever version of Q10 the engine chooses.
// The 11 scored questions keep their answer keys. Q10 stays after Q09, where it was before, so
// it is chosen from the same scored evidence as before.
export const JOURNEY_ORDER = Object.freeze([
  "Q01", "Q02", "Q05",          // Discover
  "Q12",                        // Get inspired (its follow-up comes straight after)
  "JX-FIELDS",                  // Imagine
  "Q06", "JX-SCENARIO",         // Decide
  "Q03", "Q04", "Q14",          // Explore
  "Q07", "Q08", "Q09", "PROBE", "Q13", "Q11", // Envision
]);

const BASE_SECTION = {
  Q01: "discover", Q02: "discover", Q05: "discover",
  Q12: "inspired",
  "JX-FIELDS": "imagine",
  Q06: "decide", "JX-SCENARIO": "decide",
  Q03: "explore", Q04: "explore", Q14: "explore", "DS-SUBJECT": "explore",
  Q07: "envision", Q08: "envision", Q09: "envision", Q10: "envision", Q11: "envision", Q13: "envision",
  "DS-STREAM-WHY": "envision", "DS-FUTURE": "envision", "DS-GOAL": "envision",
};

/** The section a question belongs to. A follow-up belongs to the section of the question before it. */
export function sectionOf(question, previousSection = "discover") {
  const id = question?.answersAs ?? question?.id ?? "";
  if (BASE_SECTION[id]) return BASE_SECTION[id];
  if (id.startsWith("Q10")) return "envision";
  return previousSection;
}

// ---- Themes: what connects answers across sections (journey-evidence.mjs) ----

export const THEMES = deepFreeze({
  technology: "technology and computing",
  engineering: "building machines and structures",
  space: "space",
  health: "health and the human body",
  life_science: "living things and biology",
  environment: "the environment",
  business: "business and enterprise",
  finance: "money and finance",
  creative: "design and visual creativity",
  media: "stories, media and communication",
  society: "people, minds and society",
  law_policy: "law, rules and public policy",
  education: "teaching and learning",
  sport: "sport and movement",
  agriculture: "farming and food",
});

// ---- Discover: what the student does (Q01), would try (Q02) and is proud of (Q05) ----

// Q01. `option` is the Q01 answer-key option the card stands for: its values are the key's own
// broad, tentative ones. Several hobbies share an option, so a student who taps "Coding" and
// "Gaming" gives one piece of evidence, not two. Cards without an option are journey evidence only.
export const HOBBIES = deepFreeze([
  { id: "coding", label: "Coding", hint: "Apps, games, websites", option: "screen", themes: ["technology"], art: "hobby-coding" },
  { id: "gaming", label: "Gaming", hint: "Strategy, puzzles, building worlds", option: "screen", themes: ["technology", "creative"], art: "hobby-gaming" },
  { id: "sports", label: "Sports", hint: "Playing, training, competing", option: "active", themes: ["sport"], art: "hobby-sports" },
  { id: "dance", label: "Dance", hint: "Moving, performing, choreography", option: "active", themes: ["sport", "media"], art: "hobby-dance" },
  { id: "music", label: "Music", hint: "Singing, playing, producing", option: "stories", themes: ["media"], art: "hobby-music" },
  { id: "writing", label: "Writing", hint: "Stories, poems, blogs", option: "stories", themes: ["media"], art: "hobby-writing" },
  { id: "photography", label: "Photography and video", hint: "Shooting, editing, reels", option: "stories", themes: ["creative", "media"], art: "hobby-photography" },
  { id: "drawing", label: "Drawing and design", hint: "Sketching, painting, digital art", option: "make", themes: ["creative"], art: "hobby-drawing" },
  { id: "building", label: "Building things", hint: "Models, repairs, DIY kits", option: "make", themes: ["engineering"], art: "hobby-building" },
  { id: "experiments", label: "Experiments and science videos", hint: "Trying things, asking why", option: "science", themes: ["engineering", "life_science"], art: "hobby-experiments" },
  { id: "nature", label: "Exploring nature", hint: "Plants, animals, the outdoors", option: "science", themes: ["environment", "life_science"], art: "hobby-nature" },
  { id: "reading", label: "Reading and research", hint: "Books, facts, finding things out", option: null, words: "reading books and finding out about things", themes: ["society"], art: "hobby-reading" },
  { id: "helping", label: "Helping people", hint: "Listening, caring, volunteering", option: "people", themes: ["society", "health"], art: "hobby-helping" },
  { id: "selling", label: "Selling or running something", hint: "A stall, a small business, saving up", option: "plan", themes: ["business", "finance"], art: "hobby-selling" },
  { id: "debating", label: "Debating and the news", hint: "Arguing a case, current affairs", option: "news", themes: ["law_policy", "society"], art: "hobby-debating" },
]);
export const MAX_HOBBIES = 4;
// Q01's own "nothing in particular" option.
export const HOBBY_NONE = deepFreeze({ id: "rest", label: "Mostly resting or on my phone", option: "rest" });

// Q02 uses the answer key's own activities (one card per interest), with "I'd try" and "Skip".
export const ACTIVITY_ART = deepFreeze({
  making_fixing: "act-making", computing: "act-computing", maths_puzzles: "act-puzzles", physical_science: "act-experiments",
  living_world: "act-nature", health_care: "act-health", visual_design: "act-design", stories_media: "act-stories",
  people_society: "act-people", debate_fairness: "act-debate", money_trade: "act-money", organising_leading: "act-organising",
  sport_movement: "act-sport",
});
export const ACTIVITY_THEMES = deepFreeze({
  making_fixing: ["engineering"], computing: ["technology"], maths_puzzles: ["technology"], physical_science: ["engineering"],
  living_world: ["life_science", "environment"], health_care: ["health"], visual_design: ["creative"], stories_media: ["media"],
  people_society: ["society"], debate_fairness: ["law_policy"], money_trade: ["finance", "business"], organising_leading: ["business"],
  sport_movement: ["sport"],
});

// ---- Get inspired: six people, chosen for the range of what they did ----
// Each `figureId` is in aspirations.mjs, where a role model never adds scoring evidence. Choosing
// someone is aspiration evidence only: what the student admires about them matters more.
// Facts checked against public sources on 2026-12-26. Photos and their licences are listed in
// public/visuals/manifest.mjs and public/assets/CREDITS.md.
export const PERSONALITIES = deepFreeze([
  { id: "sundar_pichai", figureId: "sundar_pichai", name: "Sundar Pichai", role: "Technology leader",
    bio: "Grew up in Chennai and studied engineering at IIT Kharagpur. CEO of Google since 2015 and of its parent company, Alphabet, since 2019.",
    knownFor: "Leading products used by billions of people, such as Search, Android and Chrome." },
  { id: "satya_nadella", figureId: "satya_nadella", name: "Satya Nadella", role: "Technology leader",
    bio: "Grew up in Hyderabad and became Microsoft's CEO in 2014, and its chairman in 2021.",
    knownFor: "Changing Microsoft's work culture and growing its cloud computing and AI work." },
  { id: "ashneer_grover", figureId: "ashneer_grover", name: "Ashneer Grover", role: "Entrepreneur",
    bio: "Co-founder and former managing director of BharatPe, a payments company for small shops. Many people know him from the first season of Shark Tank India.",
    knownFor: "Building financial technology businesses that help small shopkeepers accept digital payments." },
  { id: "apj_abdul_kalam", figureId: "apj_abdul_kalam", name: "Dr. A. P. J. Abdul Kalam", role: "Aerospace scientist and former President",
    bio: "Worked on India's space and missile programmes at ISRO and DRDO, and was President of India from 2002 to 2007.",
    knownFor: "Inspiring generations of students through science, teaching and his own journey from Rameswaram." },
  { id: "kiran_mazumdar_shaw", figureId: "kiran_mazumdar_shaw", name: "Kiran Mazumdar-Shaw", role: "Biotechnology entrepreneur",
    bio: "Founded Biocon in Bengaluru in 1978, starting in a rented garage, and built it into a major biotechnology company.",
    knownFor: "Making medicines such as insulin more affordable through biotechnology." },
  { id: "devi_shetty", figureId: "devi_shetty", name: "Dr. Devi Shetty", role: "Heart surgeon",
    bio: "A cardiac surgeon who founded Narayana Health in Bengaluru in 2000.",
    knownFor: "Bringing heart surgery within reach of many more families by making it far more affordable." },
]);
export const MAX_PERSONALITIES = 3;

// What a student may find inspiring about someone. Each is a quality in aspirations.mjs.
export const MOTIVATION_CARDS = deepFreeze([
  { quality: "expertise", label: "Their knowledge and expertise", art: "motive-expertise" },
  { quality: "problem_solving", label: "Their ability to solve difficult problems", art: "motive-problems" },
  { quality: "business_sense", label: "Their entrepreneurial mindset", art: "motive-enterprise" },
  { quality: "contribution", label: "Their contribution to society", art: "motive-society" },
  { quality: "innovation", label: "Their creativity and innovation", art: "motive-innovation" },
  { quality: "leadership", label: "Their leadership and determination", art: "motive-leadership" },
  { quality: "overcoming", label: "Their journey despite challenges", art: "motive-journey" },
]);

// ---- Imagine: emerging fields ----
// Each field can attract a student for different reasons. The five lenses keep those apart, so
// an interest in AI is never read as one thing: building it, the field it is used in, the
// problem it solves, a business around it, or explaining and using it creatively.
export const LENSES = deepFreeze({
  technology: "How the technology works",
  domain: "The field where it is used",
  problem: "The problem it can solve",
  business: "Building a business around it",
  creative: "Explaining it or using it creatively",
});
export const LENS_IDS = Object.freeze(Object.keys(LENSES));
// For the technology lens: which part of the technology. Journey evidence about subjects only.
export const TECH_DEPTH = deepFreeze({
  maths: { label: "The maths and logic behind it", subject: "maths" },
  physics: { label: "The physics and electronics", subject: "physical_science" },
  code: { label: "Writing the code", subject: "computers" },
  design: { label: "Designing how people use it", subject: "art_music" },
});

export const FIELD_GROUPS = deepFreeze([
  { id: "tech", title: "Technology and engineering" },
  { id: "life", title: "Healthcare and life sciences" },
  { id: "business", title: "Business and finance" },
  { id: "society", title: "Arts, society and creativity" },
]);

// `lenses`: what each lens means for this field, and the theme it points to.
const field = (id, group, label, about, example, problems, theme, lenses) => ({ id, group, label, about, example, problems, theme, lenses, art: `field-${id.replace(/_/g, "-")}` });
const lens = (label, theme) => ({ label, theme });
export const FIELDS = deepFreeze([
  // Technology and engineering
  field("ai", "tech", "Artificial intelligence", "Computer systems that learn from examples to spot patterns, understand language or make predictions.",
    "Apps that translate speech between Indian languages.", "Making AI accurate, fair and safe to rely on.", "technology", {
      technology: lens("Building intelligent systems", "technology"), domain: lens("AI in healthcare and medicine", "health"),
      problem: lens("Using AI on problems like farming or pollution", "environment"), business: lens("AI in business and finance", "business"),
      creative: lens("AI in art, music, games and media", "creative") }),
  field("robotics", "tech", "Robotics", "Machines that sense what is around them and move on their own.",
    "Robots that sort parcels, or help surgeons make precise movements.", "Making machines move safely and reliably around people.", "engineering", {
      technology: lens("Designing and building the machines", "engineering"), domain: lens("Robots in hospitals, farms or factories", "health"),
      problem: lens("Taking over dangerous or tiring jobs", "society"), business: lens("Starting a robotics company", "business"),
      creative: lens("Robots in films, games and shows", "media") }),
  field("space", "tech", "Space technology", "Rockets, satellites and the systems that run them.",
    "Satellites that track weather, guide navigation and watch over crops.", "Launching safely and getting useful data back to Earth.", "space", {
      technology: lens("Building rockets and satellites", "space"), domain: lens("Using space data for weather, farming or maps", "environment"),
      problem: lens("Watching Earth's climate from space", "environment"), business: lens("India's growing space companies", "business"),
      creative: lens("Explaining space to the public", "media") }),
  field("cybersecurity", "tech", "Cybersecurity", "Protecting computers, networks and data from attacks and misuse.",
    "Keeping digital payments and medical records safe.", "Finding weak spots before attackers do.", "technology", {
      technology: lens("Finding and fixing weak spots", "technology"), domain: lens("Protecting banks, hospitals or governments", "finance"),
      problem: lens("Investigating online crime and fraud", "law_policy"), business: lens("Running a security company", "business"),
      creative: lens("Teaching people to stay safe online", "education") }),
  field("electronics", "tech", "Electronics", "Circuits and devices: phones, sensors, chargers and chips.",
    "Low-cost sensors that check the quality of drinking water.", "Making devices smaller, cheaper and less power-hungry.", "engineering", {
      technology: lens("Designing circuits and chips", "engineering"), domain: lens("Medical devices and health monitors", "health"),
      problem: lens("Cheap sensors for clean water or air", "environment"), business: lens("Making and selling devices", "business"),
      creative: lens("Designing gadgets people love to use", "creative") }),
  field("sustainable_engineering", "tech", "Sustainable engineering", "Designing energy, buildings and transport that do less harm to the planet.",
    "Solar micro-grids that bring power to villages.", "Cutting pollution and waste while keeping things affordable.", "environment", {
      technology: lens("Engineering cleaner energy and transport", "engineering"), domain: lens("Greener cities and buildings", "environment"),
      problem: lens("Cutting pollution and waste", "environment"), business: lens("Green businesses and startups", "business"),
      creative: lens("Convincing people to change habits", "media") }),
  // Healthcare and life sciences
  field("biotechnology", "life", "Biotechnology", "Using living cells and molecules to make medicines, vaccines and better crops.",
    "Vaccines and insulin made at large scale.", "Making treatments safe, effective and affordable.", "life_science", {
      technology: lens("The lab techniques and tools", "life_science"), domain: lens("Medicines and vaccines", "health"),
      problem: lens("Crops that survive drought and pests", "agriculture"), business: lens("Building a biotech company", "business"),
      creative: lens("Explaining science to the public", "media") }),
  field("medical_research", "life", "Medical research", "Finding out how diseases work and testing new treatments.",
    "Trials that show whether a new medicine really helps patients.", "Turning lab discoveries into treatments that work.", "health", {
      technology: lens("Lab work and data analysis", "life_science"), domain: lens("Understanding diseases and patients", "health"),
      problem: lens("Diseases that affect millions in India", "health"), business: lens("Bringing new treatments to market", "business"),
      creative: lens("Sharing health research clearly", "media") }),
  field("genetics", "life", "Genetics", "How DNA shapes living things, and what differences in genes mean for health.",
    "Tests that spot inherited conditions early.", "Understanding which genes matter, and using that knowledge responsibly.", "life_science", {
      technology: lens("Reading and analysing DNA", "technology"), domain: lens("Inherited conditions and health", "health"),
      problem: lens("Saving endangered species", "environment"), business: lens("Genetic testing services", "business"),
      creative: lens("The ethics and stories behind it", "society") }),
  field("health_tech", "life", "Healthcare technology", "Devices, apps and data systems that support doctors and patients.",
    "Video consultations for patients far from a hospital.", "Getting tools that doctors trust into everyday care.", "health", {
      technology: lens("Building the apps and devices", "technology"), domain: lens("Improving diagnosis and care", "health"),
      problem: lens("Reaching patients in remote places", "society"), business: lens("Starting a health startup", "business"),
      creative: lens("Designing tools patients find easy", "creative") }),
  field("neuroscience", "life", "Neuroscience", "How the brain and nervous system work: memory, learning and emotions.",
    "Research into conditions such as epilepsy and dementia.", "Understanding the most complex organ in the body.", "health", {
      technology: lens("Brain scans and brain-computer links", "technology"), domain: lens("Brain health and treatment", "health"),
      problem: lens("How people learn and remember", "education"), business: lens("Brain-health products and services", "business"),
      creative: lens("What the brain tells us about people", "society") }),
  field("environmental_science", "life", "Environmental science", "How air, water, soil and living things interact, and how people affect them.",
    "Tracking river pollution and planning clean-ups.", "Measuring environmental damage and finding ways to reduce it.", "environment", {
      technology: lens("Sensors, maps and climate data", "technology"), domain: lens("Forests, rivers and wildlife", "life_science"),
      problem: lens("Pollution and climate change", "environment"), business: lens("Businesses that protect nature", "business"),
      creative: lens("Campaigns that change behaviour", "media") }),
  // Business and finance
  field("entrepreneurship", "business", "Entrepreneurship", "Starting and growing a business from an idea.",
    "A student startup that delivers home-cooked tiffins across a city.", "Finding what customers need and building something they value.", "business", {
      technology: lens("Building the product", "technology"), domain: lens("Running and growing the business", "business"),
      problem: lens("Businesses that solve social problems", "society"), business: lens("Raising money and planning growth", "finance"),
      creative: lens("Branding and telling the story", "creative") }),
  field("fintech", "business", "Fintech", "Technology that changes how people pay, save, borrow and invest.",
    "UPI payments from a basic smartphone.", "Making money services safe, simple and open to everyone.", "finance", {
      technology: lens("Building secure payment systems", "technology"), domain: lens("How banking and money work", "finance"),
      problem: lens("Bringing banking to people left out", "society"), business: lens("Starting a fintech company", "business"),
      creative: lens("Designing apps people trust", "creative") }),
  field("finance", "business", "Investment and finance", "Managing money for people and organisations: saving, investing and planning.",
    "Helping a family plan ahead for education costs.", "Weighing risk against reward, and using money wisely.", "finance", {
      technology: lens("Data and tools for investing", "technology"), domain: lens("Markets, banks and investing", "finance"),
      problem: lens("Helping families plan their money", "society"), business: lens("Funding new businesses", "business"),
      creative: lens("Explaining money clearly", "education") }),
  field("marketing", "business", "Marketing", "Understanding customers, and telling them about products in ways that work.",
    "The campaign that launches a new snack brand.", "Reaching the right people with an honest, memorable message.", "business", {
      technology: lens("Digital and social media tools", "technology"), domain: lens("Understanding what customers want", "society"),
      problem: lens("Campaigns for good causes", "society"), business: lens("Growing a brand", "business"),
      creative: lens("Creating ads, videos and campaigns", "media") }),
  field("business_analytics", "business", "Business analytics", "Using data to help organisations make better decisions.",
    "Working out which products a shop should stock before a festival.", "Turning numbers into decisions people can act on.", "business", {
      technology: lens("Working with data and software", "technology"), domain: lens("How businesses decide", "business"),
      problem: lens("Data for public services", "law_policy"), business: lens("Advising companies", "finance"),
      creative: lens("Making charts and data stories", "creative") }),
  field("economics", "business", "Economics", "How people, businesses and governments use limited resources.",
    "Studying how fuel prices affect household budgets.", "Explaining prices, jobs, growth and inequality.", "finance", {
      technology: lens("Models and data", "technology"), domain: lens("Markets and money", "finance"),
      problem: lens("Poverty, jobs and inequality", "society"), business: lens("Advising businesses", "business"),
      creative: lens("Explaining the economy to everyone", "media") }),
  // Arts, society and creativity
  field("psychology", "society", "Psychology", "How people think, feel, learn and behave.",
    "Counsellors helping students manage stress.", "Understanding behaviour and supporting mental well-being.", "society", {
      technology: lens("Apps and tools for mental health", "technology"), domain: lens("Working directly with people", "society"),
      problem: lens("Stress, loneliness and well-being", "health"), business: lens("Understanding customers and workplaces", "business"),
      creative: lens("Writing and talking about the mind", "media") }),
  field("architecture", "society", "Architecture", "Designing buildings and spaces that are useful, safe and beautiful.",
    "Affordable homes that stay cool without air conditioning.", "Balancing looks, safety, cost and climate.", "creative", {
      technology: lens("Structures and building methods", "engineering"), domain: lens("Homes, schools and public spaces", "society"),
      problem: lens("Affordable and climate-friendly buildings", "environment"), business: lens("Running a design practice", "business"),
      creative: lens("The look and feel of spaces", "creative") }),
  field("design", "society", "Graphic and communication design", "Making ideas clear through images, lettering, layouts and screens.",
    "Signs that help people find their way in a metro station.", "Communicating clearly and attractively to many kinds of people.", "creative", {
      technology: lens("Designing apps and websites", "technology"), domain: lens("Brands, books and signs", "creative"),
      problem: lens("Making information easy for everyone", "society"), business: lens("Running a design studio", "business"),
      creative: lens("Illustration and visual storytelling", "creative") }),
  field("law", "society", "Law", "The rules a society lives by, and how they settle disputes and protect rights.",
    "A lawyer helping someone claim fair compensation.", "Making justice fair, accessible and quick.", "law_policy", {
      technology: lens("Law about technology and data", "technology"), domain: lens("Courts, cases and rights", "law_policy"),
      problem: lens("Justice for people who cannot afford it", "society"), business: lens("Law for companies and deals", "business"),
      creative: lens("Arguing a case and persuading people", "media") }),
  field("media", "society", "Media and storytelling", "Telling true and imagined stories through writing, film, audio and social media.",
    "A documentary that brings attention to a local problem.", "Telling stories that are accurate, engaging and responsible.", "media", {
      technology: lens("Cameras, editing and digital tools", "technology"), domain: lens("News and journalism", "law_policy"),
      problem: lens("Stories that change minds", "society"), business: lens("Building an audience or channel", "business"),
      creative: lens("Writing, filming and performing", "media") }),
  field("public_policy", "society", "Public policy", "Shaping the plans and rules governments use to solve public problems.",
    "Designing a scheme that helps girls stay in school.", "Finding policies that work, and checking whether they do.", "law_policy", {
      technology: lens("Data for better decisions", "technology"), domain: lens("How government works", "law_policy"),
      problem: lens("Education, health and poverty", "society"), business: lens("Working between companies and government", "business"),
      creative: lens("Explaining policies to the public", "media") }),
  field("social_innovation", "society", "Social innovation", "New ideas, organisations and businesses that tackle social problems.",
    "A low-cost water filter shared through women's self-help groups.", "Making change that lasts and reaches the people who need it.", "society", {
      technology: lens("Low-cost technology for communities", "technology"), domain: lens("Working with communities", "society"),
      problem: lens("Water, health and education gaps", "health"), business: lens("Social enterprises", "business"),
      creative: lens("Campaigns and storytelling for change", "media") }),
]);
export const MAX_FIELDS = 3;
export const FIELD_BY_ID = new Map(FIELDS.map((f) => [f.id, f]));

// ---- Decide: real-world challenges ----
// Every challenge has a technical, a scientific, an organising or business, and a people or
// creative way in, so no stream has only the dull options. `style` is how the approach works
// on a problem; `themes` is what it is about.
export const APPROACH_STYLES = deepFreeze({
  technical: "building or fixing the technology",
  scientific: "investigating and testing",
  organising: "organising people, money and plans",
  people: "understanding and working with people",
  creative: "designing, telling stories and communicating",
  policy: "changing rules and systems",
});
// Why the student chose their approach. Asked straight after the choice, on the same card.
export const APPROACH_REASONS = deepFreeze({
  enjoy: "I would enjoy doing this regularly",
  good_at: "It is what I am good at",
  useful: "It seemed the most useful thing to do",
  other_way: "I would rather contribute in another way",
});

const way = (id, label, style, themes) => ({ id, label, style, themes });
const challenge = (id, title, story, themes, approaches) => ({ id, title, story, themes, approaches, art: `scenario-${id.replace(/_/g, "-")}` });
export const SCENARIOS = deepFreeze([
  challenge("hospital_ai", "AI in a hospital", "A hospital wants to use AI to improve patient care, but the system is not giving reliable results. How would you approach the challenge?",
    ["health", "technology"], [
      way("tech", "Understand how the AI system works and improve its technology", "technical", ["technology"]),
      way("medical", "Investigate the medical problem and understand the patients' conditions", "scientific", ["health"]),
      way("organise", "Organise the project, the resources and the people to make it succeed", "organising", ["business"]),
      way("patients", "Understand how patients use the system, and improve its design and communication", "people", ["society", "creative"]),
    ]),
  challenge("pollution", "A city that cannot breathe", "Your city's air is so polluted that schools close for days every winter. How would you most like to help?",
    ["environment"], [
      way("research", "Research what is causing it, and measure where it is worst", "scientific", ["environment"]),
      way("engineer", "Design a cleaner engine, filter or energy system", "technical", ["engineering"]),
      way("business", "Build a business that makes clean options affordable", "organising", ["business"]),
      way("awareness", "Run a campaign that changes everyday habits", "creative", ["media", "society"]),
      way("policy", "Draft rules the city could actually enforce", "policy", ["law_policy"]),
    ]),
  challenge("startup", "Your first startup", "You and two friends get the chance to build a startup. Which part would excite you most?",
    ["business"], [
      way("product", "Building the product itself", "technical", ["technology"]),
      way("research", "Testing whether the idea really works", "scientific", ["business"]),
      way("strategy", "Planning the business, the money and how it grows", "organising", ["business", "finance"]),
      way("brand", "Creating the brand and telling its story", "creative", ["creative", "media"]),
      way("customers", "Understanding what customers think and feel", "people", ["society"]),
      way("impact", "Making sure it helps the people who need it most", "policy", ["society"]),
    ]),
  challenge("robot", "The robot that keeps failing", "A robot arm in a factory keeps dropping parts, and the team asks for your help. What would you do first?",
    ["engineering", "technology"], [
      way("trace", "Open it up and trace the fault", "technical", ["engineering"]),
      way("maths", "Check the measurements and calculations it relies on", "scientific", ["technology"]),
      way("test", "Run careful tests to find exactly when it fails", "scientific", ["engineering"]),
      way("team", "Coordinate the team so work keeps going while it is fixed", "organising", ["business"]),
      way("workers", "Talk to the workers who use it every day", "people", ["society"]),
    ]),
  challenge("reading", "Falling behind in reading", "Many children in a village school are falling behind in reading. How would you most like to help?",
    ["education", "society"], [
      way("app", "Build a simple app that helps them practise", "technical", ["technology"]),
      way("why", "Find out why they are falling behind", "scientific", ["education"]),
      way("teach", "Train volunteers and teach small groups yourself", "people", ["education", "society"]),
      way("organise", "Raise funds and organise the whole programme", "organising", ["business"]),
      way("policy", "Work with officials to change how support reaches schools", "policy", ["law_policy"]),
    ]),
  challenge("farming", "Rain that cannot be trusted", "Farmers in a district keep losing crops because the rain has become unpredictable. How would you help?",
    ["agriculture", "environment"], [
      way("sensors", "Set up sensors and weather alerts for farmers", "technical", ["technology"]),
      way("crops", "Study crops that can survive dry spells", "scientific", ["life_science", "agriculture"]),
      way("market", "Help farmers sell directly and get fairer prices", "organising", ["business", "finance"]),
      way("explain", "Explain new methods in ways farmers trust", "people", ["education", "society"]),
      way("insurance", "Design a crop insurance scheme that pays out fairly", "policy", ["finance", "law_policy"]),
    ]),
  challenge("satellite", "Watching the coast from space", "A space agency invites students to help plan a satellite that watches over India's coastline. What part would you take?",
    ["space", "environment"], [
      way("build", "Design the satellite's cameras and instruments", "technical", ["space", "engineering"]),
      way("measure", "Decide what to measure about the sea and the weather", "scientific", ["environment"]),
      way("plan", "Plan the budget, the schedule and the team", "organising", ["business"]),
      way("share", "Explain the mission so people care about it", "creative", ["media"]),
    ]),
  challenge("wellbeing", "Exam stress", "Many students at your school say they feel stressed and alone before exams. What would you do?",
    ["society", "health"], [
      way("understand", "Find out what is really causing the stress", "scientific", ["society"]),
      way("support", "Set up a friendly peer-support group", "people", ["society", "health"]),
      way("app", "Build a simple app for check-ins and getting help", "technical", ["technology"]),
      way("school", "Work with the school to organise calmer exam timetables and breaks", "organising", ["education"]),
      way("create", "Make videos or posters that get everyone talking", "creative", ["media", "creative"]),
    ]),
  challenge("loans", "Shops that cannot grow", "Many small shopkeepers in your town cannot get a bank loan to grow their business. How would you help?",
    ["finance", "business"], [
      way("app", "Build a simple app that keeps a record of their sales", "technical", ["technology"]),
      way("judge", "Work out a fair way to tell whether a loan is safe", "scientific", ["finance"]),
      way("lend", "Start a service that lends small amounts", "organising", ["business", "finance"]),
      way("teach", "Teach shopkeepers about saving and credit", "people", ["education", "society"]),
      way("rules", "Push for rules that make banks reach them", "policy", ["law_policy"]),
    ]),
  challenge("lake", "A lake full of plastic", "A lake near your home is choking with plastic and weeds. How would you help bring it back?",
    ["environment"], [
      way("test", "Test the water and find where the pollution comes from", "scientific", ["environment", "life_science"]),
      way("machine", "Design a machine or system to clean it", "technical", ["engineering"]),
      way("products", "Turn the collected waste into products people buy", "organising", ["business"]),
      way("community", "Bring the neighbourhood together to protect it", "people", ["society"]),
      way("officials", "Get local officials to act and keep it clean", "policy", ["law_policy"]),
    ]),
  challenge("animation", "An Indian show for the world", "A small Indian animation studio wants its first show to reach audiences around the world. Where would you help?",
    ["creative", "media"], [
      way("tools", "Build the animation tools and effects", "technical", ["technology"]),
      way("story", "Write the characters and the story", "creative", ["media"]),
      way("look", "Design how the characters and their world look", "creative", ["creative"]),
      way("business", "Plan how to fund the show and sell it abroad", "organising", ["business", "finance"]),
      way("audiences", "Study what audiences in different countries enjoy", "people", ["society"]),
    ]),
]);
export const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));
// When nothing the student has said points to a challenge, one of these is used: none of them
// leans towards one stream.
const OPEN_SCENARIOS = ["startup", "pollution", "reading", "animation", "wellbeing", "lake"];
export const MAX_SCENARIOS = 2; // one, and an optional second on the same card

// ---- Explore: subjects and learning ----

// Q03 and Q04 use the answer key's own subjects. These are only the examples on each card.
export const SUBJECT_CARDS = deepFreeze({
  maths: { topics: ["Puzzles and patterns", "Numbers and logic", "Solving problems step by step"], art: "subject-maths", themes: ["technology"] },
  physical_science: { topics: ["Electricity and circuits", "Motion, machines and space", "Chemical reactions and materials"], art: "subject-physical-science", themes: ["engineering", "space"] },
  biology: { topics: ["The human body", "Living organisms", "Diseases, genetics and ecosystems"], art: "subject-biology", themes: ["health", "life_science"] },
  computers: { topics: ["Coding", "How apps and the internet work"], art: "subject-computers", themes: ["technology"] },
  social_science: { topics: ["History and politics", "Society and culture", "Geography"], art: "subject-social-science", themes: ["society", "law_policy"] },
  economics_money: { topics: ["Business decisions", "Money and markets", "Entrepreneurship"], art: "subject-economics", themes: ["business", "finance"] },
  languages: { topics: ["Reading and writing", "Storytelling", "Speaking and debating"], art: "subject-languages", themes: ["media"] },
  art_music: { topics: ["Drawing and design", "Music and performance"], art: "subject-arts", themes: ["creative", "media"] },
  physical_education: { topics: ["Sport and fitness", "How the body moves"], art: "subject-pe", themes: ["sport"] },
});

// Extra parts, recorded as journey evidence only.
export const LEARNING_WAYS = deepFreeze({
  problems: "Solving problems",
  experiments: "Doing experiments",
  reading: "Reading and researching",
  discussing: "Discussing ideas",
  making: "Creating practical things",
});
export const MAX_LEARNING_WAYS = 2;
// What the student does when a subject gets hard. None of these is a weakness, and none rules a
// subject out: a student who struggles with maths now can still choose it.
export const DIFFICULTY_RESPONSES = deepFreeze({
  persist: "I keep trying until I get it",
  ask: "I ask a friend, teacher or family member",
  investigate: "I look for another way to understand it",
  lose_confidence: "I start to feel it is not for me",
  depends: "It depends on the subject",
});
// The combinations a student could explore after Class 10 (pathways.mjs has their subjects).
export const COMBINATION_CARDS = deepFreeze([
  { id: "PCM", label: "Science: PCM", subjects: "Physics, Chemistry and Mathematics", note: "Computer Science or Electronics are sometimes offered as an extra subject.", art: "combo-pcm" },
  { id: "PCB", label: "Science: PCB", subjects: "Physics, Chemistry and Biology", note: "Biotechnology is sometimes offered as an extra subject.", art: "combo-pcb" },
  { id: "PCMB", label: "Science: PCMB", subjects: "Physics, Chemistry, Mathematics and Biology", note: "Keeps both science routes open, with a heavier workload.", art: "combo-pcmb" },
  { id: "COMMERCE", label: "Commerce", subjects: "Accountancy, Business Studies and Economics", note: "Mathematics or Applied Mathematics is often offered too.", art: "combo-commerce" },
  { id: "ARTS", label: "Arts / Humanities", subjects: "Choose from History, Political Science, Psychology, Sociology, Geography, Economics and more", note: "Which subjects you can combine depends on your school.", art: "combo-arts" },
]);
export const COMBINATION_VIEWS = deepFreeze({ explore: "I would explore this", not_for_me: "Not for me" });

// Q13: which stream the student leans towards, and whether someone at home hopes for one.
export const STREAM_CHOICES = deepFreeze({
  PCM: "Science with Maths (PCM)", PCB: "Science with Biology (PCB)", SCIENCE: "Science, not sure which",
  COMMERCE: "Commerce", ARTS: "Arts / Humanities", UNDECIDED: "I have not decided yet",
});
// DS-STREAM-WHY, in the student's own voice. The IDs are discovery.mjs STREAM_REASONS.
export const STREAM_REASON_CARDS = deepFreeze({
  own_interest: "I enjoy the subjects or the kind of thinking",
  career_goal: "It leads to work I want to do",
  parents: "My family wants it",
  peers: "My friends are choosing it",
  prestige: "It is seen as the best or most respected option",
  unsure_of_content: "I am not sure yet what it involves",
});
export const FAMILY_CHOICES = deepFreeze({
  PCM: "PCM", PCB: "PCB", SCIENCE: "Science", COMMERCE: "Commerce", ARTS: "Arts / Humanities", NONE: "No one is pushing me",
});

// ---- Journey questions ----
// Shown in the engine's own words, so the cards and the question always match.

const journeyQuestion = (id, topic, text, thanks, extra) => ({
  id, topic, text, thanks, isDiscovery: true, isJourney: true, fixedWording: true, parts: [], ...extra,
});

export function fieldsQuestion() {
  return journeyQuestion("JX-FIELDS", "emerging fields", "Which of these fields make you curious, and what is it about them that draws you in?",
    "Thanks. What draws you to a field tells me more than the field itself.", { cards: "fields" });
}

/**
 * The real-world challenge to show. One that connects with what the student has said so far,
 * or, when nothing does, one of the open challenges. Ties are settled by the answers, never by
 * the order of the list. `exclude` keeps a second challenge different from the first.
 */
export function chooseScenario(themes = {}, seed = "", exclude = []) {
  const weight = (s) => s.themes.reduce((sum, t) => sum + (themes[t] ?? 0), 0);
  const pool = SCENARIOS.filter((s) => !exclude.includes(s.id));
  const best = Math.max(0, ...pool.map(weight));
  const candidates = best > 0 ? pool.filter((s) => weight(s) === best) : pool.filter((s) => OPEN_SCENARIOS.includes(s.id));
  return [...candidates].sort((a, b) => compareBySeed(a.id, b.id, seed))[0]?.id ?? pool[0].id;
}

export function scenarioQuestion(scenarioId, secondId = null) {
  const s = SCENARIO_BY_ID.get(scenarioId);
  return journeyQuestion("JX-SCENARIO", "a real-world challenge", s.story, "Thank you. How you would approach a problem says a lot.",
    { cards: "scenario", scenarioId, secondScenarioId: secondId });
}

// ---- Reading what the page sends ----
// The page sends IDs only. Anything unknown, repeated or over a limit is dropped here, so a
// tampered request can never add an option, a theme or a field that does not exist.

const ids = (value, allowed, max) => [...new Set(Array.isArray(value) ? value : [])].filter((v) => typeof v === "string" && Object.hasOwn(allowed, v)).slice(0, max);
const one = (value, allowed) => (typeof value === "string" && Object.hasOwn(allowed, value) ? value : null);
const asMap = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const FIELD_MAP = asMap(FIELDS);

/** Cleans a JX-FIELDS answer: { fields, lenses: { fieldId: lensId }, depth: { fieldId: depthId } }. */
export function readFieldsAnswer(raw = {}) {
  const fields = ids(raw?.fields, FIELD_MAP, MAX_FIELDS);
  const lenses = {};
  const depth = {};
  for (const f of fields) {
    const l = one(raw?.lenses?.[f], LENSES);
    if (l) lenses[f] = l;
    const d = l === "technology" ? one(raw?.depth?.[f], TECH_DEPTH) : null;
    if (d) depth[f] = d;
  }
  return { fields, lenses, depth };
}

/** Cleans a JX-SCENARIO answer: up to two { scenarioId, approach, reason } records. */
export function readScenarioAnswer(raw = {}, allowedScenarios = []) {
  const list = Array.isArray(raw?.choices) ? raw.choices : [];
  const out = [];
  for (const c of list) {
    const s = SCENARIO_BY_ID.get(c?.scenarioId);
    if (!s || !allowedScenarios.includes(s.id) || out.some((x) => x.scenarioId === s.id)) continue;
    const approach = s.approaches.find((a) => a.id === c?.approach)?.id ?? null;
    if (!approach) continue;
    out.push({ scenarioId: s.id, approach, reason: one(c?.reason, APPROACH_REASONS) });
    if (out.length >= MAX_SCENARIOS) break;
  }
  return out;
}

/** Cleans the extra parts some questions carry. Each question may carry only its own. */
export const EXTRA_PARTS = Object.freeze({ Q01: ["hobbies"], Q03: ["learning"], Q04: ["difficulty"], Q14: ["combinations"] });
export function readExtras(questionId, raw = {}) {
  const allowed = EXTRA_PARTS[questionId] ?? [];
  const out = {};
  if (allowed.includes("hobbies")) { const h = ids(raw?.hobbies, asMap(HOBBIES), MAX_HOBBIES); if (h.length) out.hobbies = h; }
  if (allowed.includes("learning")) { const l = ids(raw?.learning, LEARNING_WAYS, MAX_LEARNING_WAYS); if (l.length) out.learning = l; }
  if (allowed.includes("difficulty")) { const d = one(raw?.difficulty, DIFFICULTY_RESPONSES); if (d) out.difficulty = d; }
  if (allowed.includes("combinations")) {
    const views = {};
    for (const c of COMBINATION_CARDS) { const v = one(raw?.combinations?.[c.id], COMBINATION_VIEWS); if (v) views[c.id] = v; }
    if (Object.keys(views).length) out.combinations = views;
  }
  return out;
}

/** The Q01 answer for a set of hobby cards: answer-key options, in the order tapped. */
export function hobbyAnswer(hobbyIds = []) {
  const chosen = ids(hobbyIds, { ...asMap(HOBBIES), rest: HOBBY_NONE }, MAX_HOBBIES);
  if (chosen.includes("rest")) return { pick: ["rest"], hobbies: [], words: "" };
  const cards = chosen.map((id) => HOBBIES.find((h) => h.id === id));
  return {
    pick: [...new Set(cards.map((h) => h.option).filter(Boolean))],
    hobbies: cards.map((h) => h.id),
    // A card with no answer-key option is read like the student's own words, only when it is all they chose.
    words: cards.every((h) => !h.option) ? cards.map((h) => h.words).join(" and ") : "",
  };
}

function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object" && !Object.isFrozen(child)) deepFreeze(child);
  return Object.freeze(value);
}
