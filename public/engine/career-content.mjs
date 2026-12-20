// What students read about each career. Plain descriptions only.
//
// NOT READY FOR STUDENTS. Every entry is an unreviewed draft and needs a qualified
// career counsellor's approval. It deliberately makes no claim about eligibility,
// exams, fees, salaries, colleges or job demand.
//
// Each entry: description, skills, one thing to try now, and working conditions a
// student may have asked to avoid (IDs from AVOID_CONDITIONS).

import { CAREERS } from "./careers.mjs";
import { AVOID_CONDITIONS } from "./vocabulary.mjs";

const DESK = "long_desk_hours";
const TALK = "public_speaking";
const TRAVEL = "frequent_travel";
const RISK = "physical_risk";
const MEDICAL = "medical_settings";

const entry = (description, skills, tryNow, conditions = []) => Object.freeze({
  description, skills: Object.freeze(skills), tryNow, conditions: Object.freeze(conditions),
  review: Object.freeze({ status: "pending", reviewer: null }),
});

export const CAREER_CONTENT = Object.freeze({
  mechanical_engineer: entry("Designs and improves machines and moving parts. Much of the work is planning, testing and fixing problems, not only building.",
    ["Problem-solving", "Technical drawing", "Careful testing"], "Take apart a broken household item, with permission, and sketch how it works."),
  civil_engineer: entry("Plans and checks structures such as roads, bridges and buildings. Days are split between plans, calculations and visits to building sites.",
    ["Planning", "Working with numbers", "Teamwork"], "Build a small bridge from paper or sticks and see how much it holds.", [TRAVEL, RISK]),
  architect: entry("Designs buildings that are useful, safe and pleasant to be in. It mixes creative ideas with many practical rules and changes.",
    ["Drawing", "Imagining spaces", "Explaining ideas"], "Draw a plan of your classroom, then redesign it to work better.", [DESK]),
  engineering_technician: entry("Sets up, tests and repairs equipment, often alongside engineers. The work is hands-on and follows clear steps.",
    ["Using tools safely", "Finding faults", "Following instructions"], "Ask someone who repairs equipment to show you how they find a fault.", [RISK]),

  software_developer: entry("Writes and improves the code behind apps and websites. A lot of time goes into finding mistakes and working with a team.",
    ["Logical thinking", "Patience with errors", "Teamwork"], "Make a small game or animation with a free tool such as Scratch.", [DESK]),
  data_analyst: entry("Studies numbers and records to answer questions and spot patterns. Much of the job is cleaning up messy information.",
    ["Working with numbers", "Asking good questions", "Explaining results"], "Record something for two weeks, such as your sleep, and make a chart.", [DESK]),
  network_technician: entry("Sets up and repairs the equipment that keeps computers and phones connected. It often means visiting places and solving urgent problems.",
    ["Finding faults", "Following steps", "Helping users"], "Find out how the internet connection at home or school is set up."),
  independent_web_developer: entry("Builds websites for clients while working for themselves. They also have to find clients, agree on prices and meet deadlines.",
    ["Building websites", "Managing time", "Talking to clients"], "Plan a simple website for a local shop on paper, page by page.", [DESK]),

  environmental_scientist: entry("Studies air, water, soil or wildlife to understand environmental problems. Work can include field visits, lab tests and report writing.",
    ["Observing carefully", "Recording data", "Writing clearly"], "Note the plants, birds or litter in one place every week for a month.", [TRAVEL]),
  agriculture_specialist: entry("Helps farmers grow better crops and care for soil and animals. It combines time outdoors with science and practical advice.",
    ["Understanding nature", "Practical problem-solving", "Talking to people"], "Grow the same plant in two kinds of soil and compare them."),
  laboratory_researcher: entry("Runs careful experiments to answer scientific questions. Many tests do not work the first time, so patience matters.",
    ["Accuracy", "Patience", "Careful note-taking"], "Design a fair test at home, such as which paper soaks up the most water."),
  field_conservation_assistant: entry("Helps protect forests, wetlands or wildlife by monitoring areas and recording what they find. Most of the work is outdoors.",
    ["Observation", "Working outdoors", "Keeping records"], "Join or start a small clean-up or tree-care activity nearby.", [TRAVEL, RISK]),

  doctor: entry("Finds out what is making people unwell and helps treat them. It means long training, big responsibility and listening closely.",
    ["Listening", "Careful decision-making", "Staying calm"], "Learn basic first aid from a trusted course or teacher.", [MEDICAL]),
  nurse: entry("Cares for patients, gives treatment and supports families. Nurses are often the people patients see most, and shifts can be long.",
    ["Caring for others", "Teamwork", "Paying attention to detail"], "Talk to a nurse about what a normal shift is like.", [MEDICAL]),
  physiotherapist: entry("Helps people move better after an injury or illness, using exercises and hands-on treatment. Progress can be slow.",
    ["Encouraging people", "Understanding the body", "Patience"], "Learn which muscles you use in a sport or exercise you like.", [MEDICAL]),
  medical_laboratory_technologist: entry("Tests samples such as blood so that doctors can understand an illness. The work is quiet, careful and follows exact steps.",
    ["Accuracy", "Following steps", "Using equipment"], "Find out what happens to a blood sample after it is taken.", [MEDICAL]),

  fashion_designer: entry("Creates clothes and accessories, from first sketch to finished piece. It involves fabric, fitting, costs and many changes.",
    ["Sketching", "Understanding materials", "Noticing trends"], "Redesign an old piece of clothing into something new."),
  game_artist: entry("Creates the characters, places and objects in games. Artists work to a brief and redo their work many times.",
    ["Digital drawing", "Imagination", "Taking feedback"], "Design one character and draw them from three sides.", [DESK]),
  interior_designer: entry("Plans how rooms look and work for the people using them. It includes listening to clients, budgets and working with suppliers.",
    ["Using colour and space", "Listening", "Planning"], "Rearrange or redraw one room so that it is easier to use."),
  graphic_designer: entry("Uses images, words and layout to share a message, such as posters, logos or app screens. Clients often ask for changes.",
    ["Layout and colour", "Clear communication", "Taking feedback"], "Redesign a poster you have seen so that its message is clearer.", [DESK]),

  journalist: entry("Finds out what is happening, checks facts and tells the story. It can mean tight deadlines and talking to many people.",
    ["Asking questions", "Checking facts", "Clear writing"], "Interview someone in your community and write one page about them.", [TALK, TRAVEL]),
  film_editor: entry("Chooses and joins video clips so that a story makes sense and feels right. It takes long, focused hours at a screen.",
    ["Storytelling", "Attention to detail", "Patience"], "Edit a one-minute video on a phone to tell a simple story.", [DESK]),
  content_writer: entry("Writes articles, scripts or posts that people find useful or enjoyable. Much of the work is researching and rewriting.",
    ["Clear writing", "Research", "Understanding readers"], "Explain something you know well in 200 simple words.", [DESK]),
  sound_technician: entry("Sets up microphones and equipment and makes sure events or recordings sound clear. Work often happens in the evening.",
    ["Careful listening", "Setting up equipment", "Staying calm"], "Help with the sound at a school event."),

  marketing_executive: entry("Helps people find out about a product or service. It mixes creative ideas with checking what actually worked.",
    ["Creative thinking", "Understanding people", "Presenting ideas"], "Plan how you would tell people about a school event.", [TALK]),
  hotel_manager: entry("Makes sure guests are looked after and staff work well together. Hours can be long and include weekends.",
    ["Organising", "Helping people", "Solving problems quickly"], "Notice what makes a shop, hotel or restaurant feel well run."),
  event_manager: entry("Plans events such as weddings, fairs or conferences. There is a lot of checking, bargaining and last-minute fixing.",
    ["Planning", "Working with many people", "Staying calm"], "Plan a small event with a budget and a checklist.", [TRAVEL]),
  small_business_owner: entry("Runs their own shop or service and makes the decisions. Income can go up and down, and they do many jobs themselves.",
    ["Managing money", "Dealing with customers", "Making decisions"], "Track the costs and sales of a small stall for a day."),

  accountant: entry("Keeps track of money for people or businesses and checks that records are correct. Accuracy and deadlines matter.",
    ["Accuracy", "Working with numbers", "Being organised"], "Keep a record of your own spending for a month.", [DESK]),
  bank_officer: entry("Helps customers with accounts, payments and loans. The job combines rules and paperwork with talking to people.",
    ["Helping customers", "Following rules", "Working with numbers"], "Ask an adult to show you how a bank account works.", [DESK]),
  insurance_analyst: entry("Studies risks to help decide how insurance works. It involves comparing information and explaining decisions.",
    ["Comparing information", "Working with numbers", "Careful thinking"], "List five risks a small shop faces and which matter most.", [DESK]),
  accounts_assistant: entry("Records bills and payments and helps keep a business's accounts in order. The work is steady and needs care.",
    ["Accuracy", "Using spreadsheets", "Being organised"], "Make a simple table of income and costs for a class event.", [DESK]),

  psychologist: entry("Studies how people think, feel and behave, and may help them through difficulties. It needs patience and respect for privacy.",
    ["Listening", "Understanding people", "Careful thinking"], "Read about one simple study of how memory or habits work."),
  teacher: entry("Helps students understand and enjoy learning. Teachers also plan lessons, check work and support students.",
    ["Explaining clearly", "Patience", "Planning"], "Teach a younger student one topic and see what helps them.", [TALK]),
  historian: entry("Uses documents, objects and stories to understand the past. Much of the work is reading, comparing and writing.",
    ["Research", "Comparing sources", "Clear writing"], "Record an older person's memory of how your area has changed.", [DESK]),
  community_outreach_worker: entry("Works with local people to share information and improve services. It involves listening, visits and slow, steady change.",
    ["Listening", "Building trust", "Organising"], "Find out what one local group does and how it helps.", [TRAVEL]),

  lawyer: entry("Advises people about the law and may speak for them in court. Much of the work is reading, writing and preparing.",
    ["Clear arguments", "Careful reading", "Speaking"], "Take the side you disagree with in a friendly debate.", [TALK, DESK]),
  civil_servant: entry("Works for the government to run services and carry out decisions. It involves rules, public needs and teamwork.",
    ["Fair decision-making", "Organising", "Communicating"], "Find out which local office handles one problem in your area.", [TALK]),
  policy_researcher: entry("Studies social problems and suggests how rules or services could improve. It is mostly reading, data and writing.",
    ["Research", "Comparing evidence", "Clear writing"], "Pick one school rule and write how it could be fairer, with reasons.", [DESK]),
  paralegal: entry("Supports lawyers by finding information and preparing documents. Being organised and exact is important.",
    ["Being organised", "Careful reading", "Writing"], "Read a simple agreement, such as app terms, and list its main points.", [DESK]),

  electrician: entry("Installs and repairs wiring and electrical equipment. Safety rules matter every day, and the work is practical.",
    ["Working safely", "Finding faults", "Using tools"], "Learn from an adult how the electrical safety switch at home works.", [RISK]),
  automobile_technician: entry("Finds and fixes problems in cars, bikes or other vehicles. It combines hands-on work with using testing tools.",
    ["Finding faults", "Using tools", "Careful checking"], "Ask to watch a basic bicycle or vehicle service.", [RISK]),
  chef: entry("Plans and cooks food, often in a busy kitchen. It is creative, but also fast, hot and physically tiring.",
    ["Cooking", "Working under pressure", "Teamwork"], "Plan and cook a simple meal within a small budget, with an adult."),
  repair_workshop_owner: entry("Runs a small business repairing items such as phones, appliances or vehicles. It mixes technical work with customers and costs.",
    ["Repairing things", "Dealing with customers", "Managing money"], "Talk to a local repair shop owner about their day."),

  physical_education_teacher: entry("Teaches sport and healthy habits at a school. The job includes planning and helping students of every ability.",
    ["Encouraging others", "Planning", "Communicating"], "Help run a warm-up or game for younger students.", [TALK]),
  sports_nutritionist: entry("Helps active people plan what to eat and drink. It uses science and a lot of listening to people's habits.",
    ["Understanding food", "Listening", "Explaining clearly"], "Keep a simple food and energy diary for a week, without judging it."),
  sports_coach: entry("Trains players and helps them improve. Coaches plan sessions, give feedback and support people when they lose.",
    ["Motivating people", "Planning", "Observing carefully"], "Help a friend improve one sports skill over two weeks."),
  fitness_trainer: entry("Guides people through safe exercise. Many trainers work for themselves and need to find and keep clients.",
    ["Encouraging people", "Knowing safe exercise", "Managing time"], "Plan a safe 15-minute beginner routine and try it."),
});

// General next steps by the kind of route a career usually has. Neutral on purpose.
const ROUTE_NOTES = Object.freeze({
  degree: "People often study further for this. Ask a teacher which Class 11 subjects keep it open.",
  diploma_or_practical: "Look for diploma or skills courses near you, and compare them with Class 11.",
  self_directed: "People reach this in different ways, so build a few small projects while you study.",
});

export function afterClass10(career) {
  return [CAREER_CONTENT[career.id].tryNow, ROUTE_NOTES[career.routeType]];
}

/** Returns a list of problems. An empty list means the content is complete, not approved. */
export function validateContent(content = CAREER_CONTENT) {
  const problems = [];
  for (const { id } of CAREERS) {
    const c = content[id];
    if (!c) { problems.push(`${id}: no content`); continue; }
    if (c.description.length < 60 || c.description.length > 180) problems.push(`${id}: description length ${c.description.length}`);
    if (c.skills.length !== 3 || new Set(c.skills).size !== 3) problems.push(`${id}: needs 3 skills`);
    if (!c.tryNow) problems.push(`${id}: needs something to try`);
    for (const x of c.conditions) if (!AVOID_CONDITIONS.includes(x)) problems.push(`${id}: unknown condition ${x}`);
    if (!["pending", "approved"].includes(c.review.status) || (c.review.status === "approved" && !c.review.reviewer)) problems.push(`${id}: invalid review`);
  }
  for (const id of Object.keys(content)) if (!CAREERS.some((c) => c.id === id)) problems.push(`${id}: not in the catalogue`);
  return problems;
}
