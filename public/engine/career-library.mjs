// The 20 career cards every student sees, five on each stream's shelf. The student chooses their
// own top five from them.
//
// NOT READY FOR STUDENTS until a qualified career counsellor has reviewed it. No salaries, job
// demand or guaranteed outcomes. Degree rules live in pathways.mjs, with their sources.
//
// A shelf is where a card is filed for browsing, never the only stream that leads to it:
// `eligibleStreams()` works that out from the degree rules.
//
// clusterId links a card to the scoring areas in taxonomy.mjs, so the engine can say how well the
// student's own evidence supports it. Choosing a card never changes that.

import { CLUSTERS } from "./taxonomy.mjs";
import { INTERESTS, MOTIVATIONS, WORK_STYLES, AVOID_CONDITIONS } from "./vocabulary.mjs";
import { CLASS12_SUBJECTS, DEGREES, STREAM_IDS, degreeAccess } from "./pathways.mjs";
import { TASKS } from "./tasks.mjs";

const card = (id, title, shelf, clusterId, fields) => ({ id, title, shelf, clusterId, conditions: [], ...fields });

export const LIBRARY = deepFreeze([
  // ---- Science (PCM) ----
  card("software_engineer", "Software engineer", "PCM", "tech_data", {
    description: "Designs, writes and tests the software behind apps, websites and machines, usually as part of a team.",
    day: ["Breaking a problem into steps and writing code", "Finding and fixing bugs", "Discussing features with teammates and users"],
    tasks: ["technology", "problem_solving", "building"], interests: ["computing", "maths_puzzles"],
    skills: ["Logical thinking", "Programming", "Teamwork", "Patience with errors"],
    subjects: ["maths", "computer_science", "physics"], degrees: ["btech", "bsc_computing"], routes: [],
    domains: ["tech_data"], workStyle: { hands_on: -1, open_ended: 1 }, motivations: ["make_things_work", "create"], conditions: ["long_desk_hours"],
  }),
  card("mechanical_robotics_engineer", "Mechanical or robotics engineer", "PCM", "engineering", {
    description: "Designs and improves machines, vehicles and robots, from drawings and calculations to testing real parts.",
    day: ["Drawing and modelling parts on a computer", "Testing prototypes and finding faults", "Working with technicians on the shop floor"],
    tasks: ["building", "designing", "problem_solving", "experimenting"], interests: ["making_fixing", "physical_science"],
    skills: ["Problem-solving", "Technical drawing", "Careful testing"],
    subjects: ["physics", "maths", "chemistry"], degrees: ["btech"], routes: [],
    domains: ["engineering", "skilled"], workStyle: { hands_on: 1, open_ended: 1 }, motivations: ["make_things_work", "understand"], conditions: ["physical_risk"],
  }),
  card("civil_engineer", "Civil engineer", "PCM", "engineering", {
    description: "Plans and checks roads, bridges, buildings and water systems so they are safe and last.",
    day: ["Calculating loads and materials", "Visiting building sites", "Checking plans with architects and contractors"],
    tasks: ["building", "problem_solving", "organising"], interests: ["making_fixing", "physical_science"],
    skills: ["Planning", "Working with numbers", "Teamwork"],
    subjects: ["physics", "maths", "chemistry"], degrees: ["btech"], routes: [],
    domains: ["engineering"], workStyle: { outdoors: 1, people: 1 }, motivations: ["make_things_work", "society"], conditions: ["frequent_travel", "physical_risk"],
  }),
  card("architect", "Architect", "PCM", "engineering", {
    description: "Designs buildings and spaces that are useful, safe and pleasant, balancing creative ideas with many rules.",
    day: ["Sketching and modelling designs", "Meeting clients to understand what they need", "Checking drawings against building rules"],
    tasks: ["designing", "building", "communicating"], interests: ["visual_design", "making_fixing"],
    skills: ["Drawing", "Imagining spaces", "Explaining ideas"],
    subjects: ["maths", "physics", "fine_arts"], degrees: ["barch"], routes: [],
    domains: ["engineering", "design"], workStyle: { hands_on: -1, open_ended: 1 }, motivations: ["create", "make_things_work"], conditions: ["long_desk_hours"],
  }),
  card("data_scientist", "Data scientist", "PCM", "tech_data", {
    description: "Uses numbers, code and statistics to find patterns in data and answer real questions for a business or a cause.",
    day: ["Cleaning and exploring messy data", "Building models that make predictions", "Explaining findings to people who are not experts"],
    tasks: ["analysing", "problem_solving", "technology", "researching"], interests: ["maths_puzzles", "computing"],
    skills: ["Statistics", "Programming", "Asking good questions", "Explaining results"],
    subjects: ["maths", "computer_science", "economics"], degrees: ["btech", "bsc_computing", "ba_economics"], routes: [],
    domains: ["tech_data", "finance"], workStyle: { hands_on: -1, people: -1 }, motivations: ["understand", "challenge"], conditions: ["long_desk_hours"],
  }),

  // ---- Science (PCB) ----
  card("doctor", "Doctor", "PCB", "health", {
    description: "Finds out what is making people unwell and treats them. It means long training, big responsibility and a lot of patient contact.",
    day: ["Examining patients and listening to their problems", "Deciding on tests and treatment", "Working long shifts with nurses and other doctors"],
    tasks: ["helping", "problem_solving", "researching"], interests: ["health_care", "living_world"],
    skills: ["Listening", "Careful decision-making", "Staying calm under pressure"],
    subjects: ["biology", "chemistry", "physics"], degrees: ["mbbs"], routes: [],
    domains: ["health"], workStyle: { people: 1, open_ended: 1 }, motivations: ["help_others", "challenge"], conditions: ["medical_settings"],
  }),
  card("nurse", "Nurse", "PCB", "health", {
    description: "Cares for patients, gives treatment and supports families. Nurses are often the people patients see most.",
    day: ["Checking on patients and giving medicines", "Recording how patients are doing", "Comforting patients and their families"],
    tasks: ["helping", "organising"], interests: ["health_care", "people_society"],
    skills: ["Caring for others", "Teamwork", "Attention to detail"],
    subjects: ["biology", "chemistry", "english"], degrees: ["bsc_nursing"], routes: [],
    domains: ["health"], workStyle: { people: 1, hands_on: 1 }, motivations: ["help_others"], conditions: ["medical_settings"],
  }),
  card("pharmacist", "Pharmacist", "PCB", "health", {
    description: "Knows how medicines work and makes sure people get the right ones safely, in a pharmacy, hospital or company.",
    day: ["Checking prescriptions and doses", "Explaining to patients how to take medicines", "Keeping careful records"],
    tasks: ["helping", "analysing", "experimenting"], interests: ["health_care", "physical_science"],
    skills: ["Accuracy", "Knowledge of chemistry", "Explaining clearly"],
    subjects: ["chemistry", "biology", "physics"], degrees: ["bpharm"], routes: [],
    domains: ["health", "natural_sci"], workStyle: { people: 1, open_ended: -1 }, motivations: ["help_others", "understand"], conditions: [],
  }),
  card("physiotherapist", "Physiotherapist", "PCB", "health", {
    description: "Helps people move better after an injury, illness or surgery, using exercise and hands-on treatment.",
    day: ["Assessing how a patient moves", "Guiding exercises and hands-on treatment", "Tracking slow progress over weeks"],
    tasks: ["helping", "teaching"], interests: ["health_care", "sport_movement"],
    skills: ["Encouraging people", "Understanding the body", "Patience"],
    subjects: ["biology", "physics", "physical_education"], degrees: ["bpt"], routes: [],
    domains: ["health", "sport"], workStyle: { people: 1, hands_on: 1 }, motivations: ["help_others", "understand"], conditions: ["medical_settings"],
  }),
  card("biotechnologist", "Biotechnologist", "PCB", "natural_sci", {
    description: "Uses living cells and biology to develop medicines, better crops or cleaner processes, mostly in laboratories.",
    day: ["Planning and running experiments", "Recording results carefully", "Reading research and discussing it with the team"],
    tasks: ["experimenting", "researching", "analysing"], interests: ["living_world", "physical_science"],
    skills: ["Accuracy", "Patience", "Careful note-taking"],
    subjects: ["biology", "chemistry", "biotechnology"], degrees: ["bsc_life", "btech"], routes: [],
    domains: ["natural_sci", "health"], workStyle: { outdoors: -1, people: -1 }, motivations: ["understand", "challenge"], conditions: [],
  }),

  // ---- Commerce ----
  card("chartered_accountant", "Chartered accountant", "COMMERCE", "finance", {
    description: "Checks and manages the money records of companies and people, and advises on tax and financial rules.",
    day: ["Reviewing accounts and finding errors", "Preparing tax and audit reports", "Advising clients on money decisions"],
    tasks: ["analysing", "organising", "problem_solving"], interests: ["money_trade", "maths_puzzles"],
    skills: ["Working with numbers", "Attention to detail", "Honesty and judgement"],
    subjects: ["accountancy", "economics", "business_studies"], degrees: ["ca", "bcom"], routes: ["CA Foundation, Intermediate and Final, with practical training"],
    domains: ["finance"], workStyle: { hands_on: -1, open_ended: -1 }, motivations: ["understand", "challenge"], conditions: ["long_desk_hours"],
  }),
  card("financial_analyst", "Financial analyst", "COMMERCE", "finance", {
    description: "Studies companies, markets and numbers to help people and businesses decide where to put their money.",
    day: ["Reading company results and news", "Building spreadsheets and forecasts", "Presenting recommendations to a team"],
    tasks: ["analysing", "problem_solving", "communicating"], interests: ["money_trade", "maths_puzzles"],
    skills: ["Working with numbers", "Spreadsheets", "Clear reasoning"],
    subjects: ["maths", "economics", "accountancy"], degrees: ["bcom", "ba_economics", "bba"], routes: [],
    domains: ["finance", "tech_data"], workStyle: { people: -1, hands_on: -1 }, motivations: ["understand", "challenge"], conditions: ["long_desk_hours"],
  }),
  card("marketing_manager", "Marketing manager", "COMMERCE", "business", {
    description: "Works out what people want and how to tell them about a product, through campaigns, social media and research.",
    day: ["Planning a campaign with designers and writers", "Studying what customers say and buy", "Presenting ideas and results"],
    tasks: ["communicating", "designing", "analysing", "leading"], interests: ["organising_leading", "stories_media"],
    skills: ["Communication", "Creativity", "Understanding people"],
    subjects: ["business_studies", "economics", "english"], degrees: ["bba", "bcom", "bjmc"], routes: [],
    domains: ["business", "media"], workStyle: { people: 1, open_ended: 1 }, motivations: ["create", "challenge"], conditions: ["public_speaking"],
  }),
  card("entrepreneur", "Entrepreneur", "COMMERCE", "business", {
    description: "Starts and runs their own business, from a small shop to a technology start-up, and takes the risks that come with it.",
    day: ["Talking to customers about what they need", "Managing money, staff and suppliers", "Solving whatever goes wrong that day"],
    tasks: ["leading", "organising", "problem_solving", "communicating"], interests: ["organising_leading", "money_trade"],
    skills: ["Taking initiative", "Managing money", "Persuading people", "Bouncing back from setbacks"],
    subjects: ["business_studies", "economics", "accountancy"], degrees: ["bba", "bcom", "btech", "ba"], routes: ["Many entrepreneurs learn by doing, alongside or after any degree"],
    domains: ["business"], workStyle: { people: 1, open_ended: 1 }, motivations: ["independence", "challenge"], conditions: [],
  }),
  card("banking_professional", "Banking professional", "COMMERCE", "finance", {
    description: "Helps customers and businesses with loans, savings and payments, and checks that money is handled safely.",
    day: ["Meeting customers and explaining options", "Checking loan applications", "Following clear rules and procedures"],
    tasks: ["helping", "analysing", "organising"], interests: ["money_trade", "people_society"],
    skills: ["Working with numbers", "Explaining clearly", "Following rules carefully"],
    subjects: ["economics", "accountancy", "maths"], degrees: ["bcom", "bba", "any_graduate"], routes: ["Bank exams such as IBPS and SBI after graduation"],
    domains: ["finance"], workStyle: { people: 1, open_ended: -1 }, motivations: ["help_others", "challenge"], conditions: [],
  }),

  // ---- Arts / Humanities ----
  card("lawyer", "Lawyer", "ARTS", "law_policy", {
    description: "Advises people and organisations on the law and argues their case, in court or through careful writing.",
    day: ["Reading cases and laws closely", "Meeting clients to understand their problem", "Writing arguments and presenting them"],
    tasks: ["communicating", "analysing", "researching"], interests: ["debate_fairness", "people_society"],
    skills: ["Reading closely", "Arguing a case", "Writing clearly"],
    subjects: ["political_science", "english", "history"], degrees: ["ballb"], routes: [],
    domains: ["law_policy"], workStyle: { people: 1, hands_on: -1 }, motivations: ["society", "challenge"], conditions: ["public_speaking"],
  }),
  card("psychologist", "Psychologist", "ARTS", "humanities", {
    description: "Studies how people think, feel and behave, and helps them with difficulties, in clinics, schools or companies.",
    day: ["Listening carefully to people", "Using tests and observations", "Writing notes and plans to help someone"],
    tasks: ["helping", "researching", "communicating"], interests: ["people_society", "health_care"],
    skills: ["Listening", "Patience", "Understanding people"],
    subjects: ["psychology", "sociology", "biology"], degrees: ["ba_psychology"], routes: ["A master's degree is usually needed to practise"],
    domains: ["humanities", "health"], workStyle: { people: 1, open_ended: 1 }, motivations: ["help_others", "understand"], conditions: [],
  }),
  card("journalist", "Journalist", "ARTS", "media", {
    description: "Finds out what is happening and tells people about it clearly and fairly, in writing, on video or on air.",
    day: ["Researching a story and checking facts", "Interviewing people", "Writing or recording to a deadline"],
    tasks: ["communicating", "researching", "performing"], interests: ["stories_media", "debate_fairness"],
    skills: ["Writing", "Asking questions", "Checking facts"],
    subjects: ["english", "political_science", "history"], degrees: ["bjmc", "ba"], routes: [],
    domains: ["media", "law_policy"], workStyle: { people: 1, outdoors: 1 }, motivations: ["society", "challenge"], conditions: ["frequent_travel"],
  }),
  card("designer", "Designer (graphic, product or UX)", "ARTS", "design", {
    description: "Designs how things look and work, from posters and brands to apps and everyday products, starting from what users need.",
    day: ["Sketching and testing ideas", "Talking to users about what works for them", "Improving a design many times"],
    tasks: ["designing", "problem_solving", "technology"], interests: ["visual_design", "computing"],
    skills: ["Drawing and visual sense", "Understanding users", "Taking feedback"],
    subjects: ["fine_arts", "computer_science", "english"], degrees: ["bdes"], routes: ["A strong portfolio of your own work matters"],
    domains: ["design", "tech_data"], workStyle: { hands_on: -1, open_ended: 1 }, motivations: ["create", "independence"], conditions: ["long_desk_hours"],
  }),
  card("civil_servant", "Civil servant (IAS, IPS, IFS)", "ARTS", "law_policy", {
    description: "Runs government departments and public services, from a district to a ministry, and puts policies into action.",
    day: ["Meeting officials and the public", "Making decisions about local problems", "Reading reports and planning services"],
    tasks: ["leading", "organising", "helping", "analysing"], interests: ["debate_fairness", "people_society"],
    skills: ["Leadership", "Understanding society", "Decision-making"],
    subjects: ["history", "political_science", "geography"], degrees: ["any_graduate", "ba"], routes: ["UPSC Civil Services Examination after graduation"],
    domains: ["law_policy", "humanities"], workStyle: { people: 1, open_ended: -1 }, motivations: ["society", "challenge"], conditions: ["frequent_travel", "public_speaking"],
  }),
]);

export const LIBRARY_BY_ID = new Map(LIBRARY.map((c) => [c.id, c]));
export const LIBRARY_SIZE = 20;
export const PER_SHELF = 5;
export const PICK_COUNT = 5;

/**
 * For each stream, whether it keeps this career open: "open", "with_elective", "check" or
 * "closed", with the best degree route for that stream.
 */
export function streamAccess(careerId) {
  const c = LIBRARY_BY_ID.get(careerId);
  if (!c) throw new Error(`Unknown career: ${careerId}`);
  const order = ["open", "check", "with_elective", "closed"];
  return Object.fromEntries(STREAM_IDS.map((stream) => {
    const routes = c.degrees.map((d) => ({ degreeId: d, ...degreeAccess(d, stream) }))
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    return [stream, routes[0]];
  }));
}

/** Streams through which at least one of the career's degrees is open or possible. */
export function eligibleStreams(careerId) {
  return Object.entries(streamAccess(careerId)).filter(([, r]) => r.status !== "closed").map(([s]) => s);
}

/** Problems in the library. An empty list means it is valid. */
export function validateLibrary(library = LIBRARY) {
  const problems = [];
  if (library.length !== LIBRARY_SIZE) problems.push(`there are ${library.length} cards, not ${LIBRARY_SIZE}`);
  for (const stream of STREAM_IDS) {
    const n = library.filter((c) => c.shelf === stream).length;
    if (n !== PER_SHELF) problems.push(`${stream} has ${n} cards, not ${PER_SHELF}`);
  }
  const seen = new Set();
  for (const c of library) {
    const bad = (why) => problems.push(`${c.id}: ${why}`);
    if (seen.has(c.id)) bad("duplicate ID");
    seen.add(c.id);
    if (!Object.hasOwn(CLUSTERS, c.clusterId)) bad("unknown cluster");
    for (const d of c.domains) if (!Object.hasOwn(CLUSTERS, d)) bad(`unknown domain ${d}`);
    for (const t of c.tasks) if (!Object.hasOwn(TASKS, t)) bad(`unknown task ${t}`);
    for (const i of c.interests) if (!INTERESTS.includes(i)) bad(`unknown interest ${i}`);
    for (const s of c.subjects) if (!Object.hasOwn(CLASS12_SUBJECTS, s)) bad(`unknown subject ${s}`);
    for (const d of c.degrees) if (!Object.hasOwn(DEGREES, d)) bad(`unknown degree ${d}`);
    for (const [s, side] of Object.entries(c.workStyle)) if (!WORK_STYLES.includes(s) || Math.abs(side) !== 1) bad(`bad work style ${s}`);
    for (const m of c.motivations) if (!MOTIVATIONS.includes(m)) bad(`unknown motivation ${m}`);
    for (const x of c.conditions) if (!AVOID_CONDITIONS.includes(x)) bad(`unknown condition ${x}`);
    if (c.day.length < 3 || !c.description || !c.skills.length || !c.tasks.length || !c.degrees.length) bad("missing content");
    if (Object.hasOwn(DEGREES, c.degrees[0]) && !eligibleStreams(c.id).length) bad("no stream leads to it");
  }
  return problems;
}

function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") deepFreeze(child);
  return Object.freeze(value);
}

// The library card for a career a student named in the chat (careers.mjs IDs), where there is one.
export const LIBRARY_FOR_CAREER = Object.freeze({
  software_developer: "software_engineer", independent_web_developer: "software_engineer", mechanical_engineer: "mechanical_robotics_engineer",
  engineering_technician: "mechanical_robotics_engineer", civil_engineer: "civil_engineer", architect: "architect", data_analyst: "data_scientist",
  doctor: "doctor", nurse: "nurse", physiotherapist: "physiotherapist", medical_laboratory_technologist: "biotechnologist",
  laboratory_researcher: "biotechnologist", accountant: "chartered_accountant", accounts_assistant: "chartered_accountant",
  insurance_analyst: "financial_analyst", bank_officer: "banking_professional", marketing_executive: "marketing_manager",
  small_business_owner: "entrepreneur", lawyer: "lawyer", paralegal: "lawyer", civil_servant: "civil_servant", policy_researcher: "civil_servant",
  psychologist: "psychologist", journalist: "journalist", content_writer: "journalist", graphic_designer: "designer", game_artist: "designer",
});
