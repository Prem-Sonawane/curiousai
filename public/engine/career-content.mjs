// What students read about each career. Plain descriptions only.
//
// NOT READY FOR STUDENTS. Every entry is an unreviewed draft and needs a qualified
// career counsellor's approval. It deliberately makes no claim about eligibility,
// exams, fees, salaries, colleges or job demand.
//
// CAREER_BRIEFS holds the one-line description on the discovery cards and where people work.
// Each CAREER_CONTENT entry: description, skills, one thing to try now, and working conditions a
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

const brief = (summary, workplaces) => Object.freeze({ summary, workplaces: Object.freeze(workplaces) });

/** summary: 12 to 18 words, for the card. workplaces: three kinds of place this work happens. */
export const CAREER_BRIEFS = Object.freeze({
  mechanical_engineer: brief("Design and improve machines and moving parts, then test them until they work safely and well.", ["Factories and workshops", "Vehicle and machine companies", "Product design teams"]),
  civil_engineer: brief("Plan and check roads, bridges and buildings, working between drawings, numbers and visits to building sites.", ["Construction companies", "Government departments", "Planning and design offices"]),
  architect: brief("Design buildings that are useful, safe and pleasant to be in, mixing creative ideas with practical rules.", ["Architecture studios", "Building companies", "City planning teams"]),
  engineering_technician: brief("Set up, test and repair equipment alongside engineers, using your hands and following clear, careful steps.", ["Factories", "Power and water services", "Repair and service centres"]),
  software_developer: brief("Build the apps and websites people use every day, solving puzzles in code with a team.", ["Technology companies", "Banks, hospitals and shops with their own software", "New small companies"]),
  data_analyst: brief("Look for patterns in numbers and records to help people answer questions and make clear decisions.", ["Businesses of many kinds", "Sports, health and research teams", "Government offices"]),
  network_technician: brief("Keep computers and phones connected by setting up equipment, finding faults and helping people on site.", ["Internet and phone companies", "Schools, offices and hospitals", "Repair and support services"]),
  independent_web_developer: brief("Build websites for your own clients, choosing projects, agreeing on prices and managing your own time.", ["Working for yourself", "Small local businesses", "Design and marketing studios"]),
  environmental_scientist: brief("Study air, water, soil or wildlife to understand environmental problems and find ways to reduce them.", ["Environmental organisations", "Government departments", "Research centres"]),
  agriculture_specialist: brief("Help farmers grow healthier crops and care for soil and animals, using science outdoors every season.", ["Farms and farmer groups", "Seed and food companies", "Agriculture departments"]),
  laboratory_researcher: brief("Run careful experiments to answer scientific questions, learning from every test, including the ones that fail.", ["Research centres", "Universities", "Medicine and food companies"]),
  field_conservation_assistant: brief("Help protect forests, wetlands and wildlife by watching over natural places and recording what you find.", ["Forest and wildlife areas", "Conservation groups", "Nature education centres"]),
  doctor: brief("Find out what is making people unwell, help treat them, and listen closely when it matters most.", ["Hospitals", "Local clinics", "Public health programmes"]),
  nurse: brief("Care for patients through treatment and recovery, and support their families during some very difficult days.", ["Hospitals", "Community health centres", "Care at home"]),
  physiotherapist: brief("Help people move again after an injury or illness, using exercise, hands-on treatment and steady encouragement.", ["Hospitals and clinics", "Sports teams", "Working for yourself"]),
  medical_laboratory_technologist: brief("Test samples such as blood with great care, so doctors can understand what is causing an illness.", ["Hospital laboratories", "Testing centres", "Blood banks"]),
  fashion_designer: brief("Turn sketches into clothes and accessories people love to wear, working with fabric, colour and fit.", ["Fashion brands", "Film and theatre costume teams", "Your own label"]),
  game_artist: brief("Create the characters, places and objects that bring a game to life, improving them with feedback.", ["Game studios", "Animation companies", "Working for yourself"]),
  interior_designer: brief("Plan rooms that look good and work well, balancing what people want with space and budget.", ["Interior design studios", "Furniture and home companies", "Working for yourself"]),
  graphic_designer: brief("Use images, words and layout to share a message, from posters and logos to app screens.", ["Design studios", "Publishing and advertising teams", "Working for yourself"]),
  journalist: brief("Find out what is happening, check the facts, and tell the story clearly so people understand.", ["News websites and papers", "Television and radio", "Magazines and podcasts"]),
  film_editor: brief("Shape hours of video into a story that makes sense and feels right, one cut at a time.", ["Film and television companies", "Online video teams", "Working for yourself"]),
  content_writer: brief("Write articles, scripts and posts that people find useful, after plenty of research and careful rewriting.", ["Websites and publishers", "Marketing teams", "Working for yourself"]),
  sound_technician: brief("Make events and recordings sound clear by setting up microphones, balancing sound and fixing problems quickly.", ["Recording studios", "Live events and theatres", "Film and television teams"]),
  marketing_executive: brief("Help people discover a product or service by mixing creative ideas with checking what actually worked.", ["Companies of many kinds", "Advertising agencies", "Charities and events"]),
  hotel_manager: brief("Lead a team that looks after guests, keeping everything running smoothly from breakfast to late at night.", ["Hotels and resorts", "Restaurants", "Travel companies"]),
  event_manager: brief("Bring weddings, fairs and conferences to life through planning, teamwork and quick thinking on the day.", ["Event companies", "Hotels and venues", "Your own event service"]),
  small_business_owner: brief("Run your own shop or service, making the decisions, looking after customers and learning every day.", ["Shops and food stalls", "Online selling", "Local services"]),
  accountant: brief("Keep track of money for people or businesses, making sure that records are clear, correct and on time.", ["Accounting firms", "Companies of many kinds", "Working for yourself"]),
  bank_officer: brief("Help customers with accounts, payments and loans, following careful rules while talking to many different people.", ["Bank branches", "Cooperative banks", "Loan and finance companies"]),
  insurance_analyst: brief("Study risks and compare information to help decide how insurance can protect people when things go wrong.", ["Insurance companies", "Banks and finance companies", "Research and advice firms"]),
  accounts_assistant: brief("Record bills and payments accurately and help keep the accounts of a business in good order.", ["Small businesses", "Accounting firms", "Schools and hospitals"]),
  psychologist: brief("Study how people think, feel and behave, and help them find a way through difficult times.", ["Schools and colleges", "Hospitals and clinics", "Research centres"]),
  teacher: brief("Help students understand and enjoy learning by planning lessons, explaining clearly and supporting each one of them.", ["Schools", "Coaching and learning centres", "Online learning"]),
  historian: brief("Use documents, objects and stories to understand the past and explain why it still matters today.", ["Museums and archives", "Universities", "Books, films and heritage sites"]),
  community_outreach_worker: brief("Work with local people to share information, build trust and improve services through steady, patient change.", ["Community organisations", "Health and education programmes", "Local government projects"]),
  lawyer: brief("Advise people about the law and speak up for them, after careful reading, writing and preparation.", ["Law firms", "Courts", "Company legal teams"]),
  civil_servant: brief("Help run public services and carry out decisions that affect the daily lives of many people.", ["Government departments", "District offices", "Public service projects"]),
  policy_researcher: brief("Study social problems and suggest how rules or services could work better, using evidence and clear writing.", ["Research organisations", "Government teams", "Community and campaign groups"]),
  paralegal: brief("Support lawyers by finding information, organising papers and preparing documents where every small detail matters.", ["Law firms", "Legal aid centres", "Company legal teams"]),
  electrician: brief("Install and repair wiring and electrical equipment, keeping homes and workplaces safe, lit and running well.", ["Homes and building sites", "Factories", "Your own service"]),
  automobile_technician: brief("Find and fix problems in cars, bikes and other vehicles, using your hands and modern testing tools.", ["Service centres", "Vehicle companies", "Your own garage"]),
  chef: brief("Plan and cook food people remember, working creatively with a team in a fast, busy kitchen.", ["Restaurants and hotels", "Catering and events", "Your own food business"]),
  repair_workshop_owner: brief("Run your own workshop repairing phones, appliances or vehicles, mixing technical skill with looking after customers.", ["Your own workshop", "Mobile repair services", "Working with local shops"]),
  physical_education_teacher: brief("Teach sport and healthy habits at a school, helping students of every ability enjoy being active.", ["Schools", "Sports academies", "Community sports programmes"]),
  sports_nutritionist: brief("Help active people plan what to eat and drink, using science and listening closely to their habits.", ["Sports teams and academies", "Gyms and clinics", "Working for yourself"]),
  sports_coach: brief("Train players and help them improve, planning sessions, giving feedback and lifting them after a loss.", ["Schools and academies", "Local sports clubs", "Professional teams"]),
  fitness_trainer: brief("Guide people through safe exercise, helping them build strength and confidence at a pace that suits them.", ["Gyms and studios", "Sports centres", "Working for yourself"]),
});

// General next steps by the kind of route a career usually has. Neutral on purpose.
const ROUTE_NOTES = Object.freeze({
  degree: "People often study further for this. Ask a teacher which Class 11 subjects keep it open.",
  diploma_or_practical: "Look for diploma or skills courses near you, and compare them with Class 11.",
  self_directed: "People reach this in different ways, so build a few small projects while you study.",
});

// How people often move towards this work. General on purpose: no exams, colleges or eligibility.
const PATHWAYS = Object.freeze({
  degree: ["Finish Class 11 and 12 with subjects that connect to this work.", "Then study further, often through a college degree.", "Learn on the job as a trainee or beginner."],
  diploma_or_practical: ["Compare a diploma or skills course with Class 11 and 12.", "Learn through practice, workshops or an apprenticeship.", "Add more training later if you want to move up or specialise."],
  self_directed: ["Keep studying in Class 11 and 12, or in a course that builds the skill.", "Make small projects and keep them to show others.", "Begin with small paid work, then grow through experience."],
});
export const pathwayFor = (career) => [...PATHWAYS[career.routeType]];

export function afterClass10(career) {
  return [CAREER_CONTENT[career.id].tryNow, ROUTE_NOTES[career.routeType]];
}

/** Returns a list of problems. An empty list means the content is complete, not approved. */
export function validateContent(content = CAREER_CONTENT, briefs = CAREER_BRIEFS) {
  const problems = [];
  for (const { id } of CAREERS) {
    const c = content[id];
    if (!c) { problems.push(`${id}: no content`); continue; }
    if (c.description.length < 60 || c.description.length > 180) problems.push(`${id}: description length ${c.description.length}`);
    const words = briefs[id]?.summary.split(/\s+/).length ?? 0;
    if (words < 12 || words > 18) problems.push(`${id}: card description has ${words} words`);
    if (briefs[id]?.workplaces.length !== 3) problems.push(`${id}: needs 3 workplaces`);
    if (c.skills.length !== 3 || new Set(c.skills).size !== 3) problems.push(`${id}: needs 3 skills`);
    if (!c.tryNow) problems.push(`${id}: needs something to try`);
    for (const x of c.conditions) if (!AVOID_CONDITIONS.includes(x)) problems.push(`${id}: unknown condition ${x}`);
    if (!["pending", "approved"].includes(c.review.status) || (c.review.status === "approved" && !c.review.reviewer)) problems.push(`${id}: invalid review`);
  }
  for (const id of Object.keys(content)) if (!CAREERS.some((c) => c.id === id)) problems.push(`${id}: not in the catalogue`);
  return problems;
}
