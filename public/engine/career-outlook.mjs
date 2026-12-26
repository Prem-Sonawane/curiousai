// The career outlook on page 2 of the report: what each chosen career is, where it is heading,
// where people do it, the skills it needs, and a balanced view of who may enjoy it.
//
// The AI model writes it through the server (lib/conversation-server.mjs, action "outlook"). Shared by
// the browser and the server, so both apply the same checks:
//   - only the career's ID and fixed facts from the library are sent, never anything about the student
//   - every field has a word limit. Longer text is condensed at sentence or clause boundaries
//   - text with numbers, money, promises, links, named exams or stream advice is refused, so the
//     outlook can never contradict the engine's eligibility rules or make unsupported claims
//   - anything refused or missing is filled from the local text below, field by field
// The local text is general and deliberately free of figures. It needs a counsellor's review.

import { LIBRARY_BY_ID } from "./career-library.mjs";
import { DEGREES } from "./pathways.mjs";
import { TASKS } from "./tasks.mjs";

/** Word limits per field, and list lengths. They keep five careers on one A4 page. */
export const OUTLOOK_LIMITS = Object.freeze({
  overview: 20, opportunity: 6, opportunities: 3, india: 16, international: 14,
  industry: 3, industries: 4, skill: 3, skills: 4, outlook: 20, whoMayEnjoy: 13,
});
// Characters too, because long words take more room than short ones.
export const OUTLOOK_CHARS = Object.freeze({
  overview: 125, opportunity: 36, india: 105, international: 95, industry: 22, skill: 24, outlook: 125, whoMayEnjoy: 85,
});
export const OUTLOOK_FIELDS = Object.freeze(["overview", "opportunities", "india", "international", "industries", "skills", "outlook", "whoMayEnjoy"]);

// Figures, money, promises, links and stream or exam advice are not allowed in an outlook.
const REFUSED = /\d|%|₹|\$|\brs\.?\s|\b(lakhs?|crores?|salary|salaries|package|lpa|ctc|guarantee\w*|assured|certain(ly)? (job|success)|best career|highest[- ]paid|highest[- ]paying|top \d|recession[- ]proof|always in demand|never (run out|unemployed)|(high|huge|great|massive|strong) demand|booming|lucrative|well[- ]paid|high[- ]paying)\b|https?[:]|www\.|@|\b(pcm|pcb|stream|eligib\w*|entrance|jee|neet|clat|cuet|nata|uceed|upsc)\b/i;

const sentenceCase = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const words = (text) => String(text).trim().split(/\s+/).filter(Boolean);

/**
 * Shortens text to at most `limit` words without cutting a sentence in half: whole sentences first,
 * then the first clause of a long sentence. Never adds words of its own.
 */
export function condense(text, limit, maxChars = Infinity) {
  const clean = String(text ?? "").replace(/\s+/g, " ").replace(/([.!?])\1+/g, "$1").trim();
  if (!clean) return "";
  const fits = (t) => words(t).length <= limit && t.length <= maxChars;
  const end = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
  if (fits(end(clean))) return end(clean);
  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [clean];
  let out = "";
  for (const s of sentences) {
    const next = `${out} ${s.trim()}`.trim();
    if (!fits(next)) break;
    out = next;
  }
  // A long first sentence: keep its first clauses, split only at punctuation, if that says enough.
  if (!out) {
    for (const c of sentences[0].split(/(?<=[,;:])\s+/)) {
      const next = `${out} ${c}`.trim().replace(/[,;:]$/, "");
      if (!fits(`${next}.`)) break;
      out = next;
    }
    if (out) out = `${out.replace(/[,;:.!?]+$/, "")}.`;
  }
  if (out && words(out).length >= Math.min(6, limit / 2)) return out;
  // Otherwise cut at a word and say so with an ellipsis, never with a broken full sentence.
  out = "";
  for (const w of words(clean)) { const next = `${out} ${w}`.trim(); if (!fits(`${next}…`)) break; out = next; }
  return `${out.replace(/[,;:.]$/, "")}…`;
}
// A short item in a list: a phrase, never a sentence, so it is cut by words, without a full stop.
// An item that is too long is dropped, never cut, so a list never shows half a phrase.
const phrase = (text, limit, maxChars = Infinity) => {
  const clean = words(String(text ?? "").replace(/[.;:]+$/g, "")).join(" ");
  return words(clean).length <= limit && clean.length <= maxChars ? sentenceCase(clean) : "";
};

// ---- Local text: used when the AI model is unavailable, and for anything it gets wrong ----
const local = (overview, opportunities, india, international, industries, outlook, whoMayEnjoy, skills) =>
  ({ overview, opportunities, india, international, industries, outlook, whoMayEnjoy, ...(skills ? { skills } : {}) });

export const LOCAL_OUTLOOK = Object.freeze({
  software_engineer: local("Designs, builds and tests the software behind apps, websites and machines, usually in a team.",
    ["AI and machine learning engineer", "Cloud and platform engineer", "Cybersecurity engineer"],
    "India has a large software industry, from service firms to start-ups in many cities.",
    "Software work is international, and many teams work across countries.",
    ["Technology", "Finance", "Healthcare", "E-commerce"],
    "A wide field that keeps changing, so learning never stops. Strong competition rewards real projects and problem-solving.",
    "Students who enjoy logic, building things on a computer and fixing errors patiently."),
  mechanical_robotics_engineer: local("Designs and improves machines, vehicles and robots, from drawings and calculations to testing real parts.",
    ["Robotics and automation engineer", "Electric vehicle engineer", "Design and simulation engineer"],
    "India's factories, carmakers and energy firms employ mechanical engineers widely.",
    "Engineering skills are used worldwide in manufacturing, research and design.",
    ["Manufacturing", "Automobiles", "Energy", "Aerospace"],
    "Automation and electric vehicles are opening new roles. Work can mean factory or site time, not only a desk.",
    "Students who like taking things apart, practical problems and seeing a design work."),
  civil_engineer: local("Plans and checks roads, bridges, buildings and water systems so they are safe and last.",
    ["Smart city and urban planner", "Water and environmental engineer", "Structural design engineer"],
    "India's roads, railways and city projects need civil engineers, public and private.",
    "Infrastructure is needed in every country, and many projects are international.",
    ["Construction", "Transport", "Water and utilities", "Government"],
    "Infrastructure is built in every region, with real responsibility for safety. Site work and travel are common.",
    "Students who enjoy planning, numbers and seeing big projects take shape."),
  architect: local("Designs buildings and spaces that are useful, safe and pleasant, balancing creative ideas with many rules.",
    ["Sustainable building designer", "Urban designer", "Digital modelling specialist"],
    "Growing cities and housing projects in India need architects, in firms or their own practice.",
    "Architecture is practised worldwide, and design styles travel across borders.",
    ["Construction", "Real estate", "Urban planning", "Interior design"],
    "Creative and respected, but training is long and early years can be demanding. Green building is a growing area.",
    "Students who love drawing and imagining spaces, and do not mind detailed rules."),
  data_scientist: local("Uses numbers, code and statistics to find patterns in data and answer real questions.",
    ["Machine learning engineer", "Data analyst for business", "AI product specialist"],
    "Indian companies in technology, banking, retail and healthcare increasingly rely on data teams.",
    "Data skills are in use across industries in many countries.",
    ["Technology", "Banking", "Retail", "Healthcare"],
    "A fast-growing field as organisations use more data. It needs steady maths and coding practice.",
    "Students who enjoy patterns, puzzles and turning numbers into answers."),
  doctor: local("Finds out what is making people unwell and treats them, with long training and great responsibility.",
    ["Specialist doctor", "Telemedicine doctor", "Public health doctor"],
    "India needs doctors in cities and even more in towns and villages.",
    "Medical skills are valued everywhere, with local licensing rules.",
    ["Hospitals", "Public health", "Research", "Health technology"],
    "Deeply meaningful and respected, but the path is long, competitive and demanding. Patient care is at the heart of it.",
    "Students who care about people, stay calm and accept long years of study.",
    ["Listening", "Decision-making", "Calm under pressure", "Biology knowledge"]),
  nurse: local("Cares for patients, gives treatment and supports families, often as the person patients see most.",
    ["Specialist nurse", "Community health nurse", "Nurse educator"],
    "Hospitals and clinics across India need trained nurses, and the role is gaining recognition.",
    "Nursing skills are needed in many countries, with local rules.",
    ["Hospitals", "Community health", "Elder care", "Health education"],
    "Strong need for skilled nurses, with real impact. Shifts can be long and physically tiring.",
    "Students who are caring, patient and comfortable in medical settings."),
  pharmacist: local("Knows how medicines work and makes sure people get the right ones safely.",
    ["Clinical pharmacist", "Drug safety specialist", "Pharmaceutical researcher"],
    "India has a large medicine-making industry, alongside hospital and community pharmacies.",
    "Medicines are made and checked worldwide, so pharmacy skills travel well.",
    ["Pharmaceuticals", "Hospitals", "Research", "Quality control"],
    "A stable, science-based career with several paths, from patient-facing work to laboratories.",
    "Students who like chemistry, accuracy and helping people use medicines safely."),
  physiotherapist: local("Helps people move better after an injury, illness or surgery, using exercise and hands-on treatment.",
    ["Sports physiotherapist", "Rehabilitation specialist", "Tele-rehabilitation therapist"],
    "Interest in sport, fitness and elder care in India is widening the need for physiotherapists.",
    "Physiotherapy is practised worldwide, with local registration rules.",
    ["Hospitals", "Sports", "Elder care", "Fitness"],
    "Rewarding work where progress can be slow. Many build their own practice over time.",
    "Students who enjoy the human body, encouraging people and active, hands-on work."),
  biotechnologist: local("Uses living cells and biology to develop medicines, better crops or cleaner processes.",
    ["Genetic research scientist", "Bioprocess engineer", "Agricultural biotechnologist"],
    "India's medicine, vaccine and farming industries use biotechnology in research and production.",
    "Biotechnology research happens worldwide, often in international teams.",
    ["Pharmaceuticals", "Agriculture", "Healthcare", "Environment"],
    "A field with big possibilities, though research roles often need further study and patience.",
    "Students curious about how living things work who enjoy careful experiments."),
  chartered_accountant: local("Checks and manages the money records of companies and people, and advises on tax and rules.",
    ["Forensic accountant", "Tax advisor", "Financial controller"],
    "Every business in India needs accounts, audits and tax advice.",
    "Accounting skills are useful globally, especially in international firms.",
    ["Audit firms", "Banking", "Corporate finance", "Consulting"],
    "A respected and steady profession. The qualification is demanding and takes persistence.",
    "Students who enjoy numbers, rules, detail and giving careful advice."),
  financial_analyst: local("Studies companies, markets and numbers to help people and businesses decide where to put money.",
    ["Investment analyst", "Risk analyst", "Financial data analyst"],
    "Indian banks, investment firms and growing companies need people who read finances well.",
    "Finance is international, and analysis skills are used in markets worldwide.",
    ["Banking", "Investment", "Insurance", "Corporate finance"],
    "Interesting and fast-moving, with pressure around deadlines and markets. Data skills are increasingly valued.",
    "Students who like numbers, the news about businesses and careful reasoning."),
  marketing_manager: local("Works out what people want and how to tell them about a product, through campaigns and research.",
    ["Digital marketing specialist", "Brand strategist", "Marketing data analyst"],
    "India's fast-growing consumer brands, start-ups and online businesses all need marketing teams.",
    "Marketing is needed everywhere, and digital campaigns cross borders.",
    ["Consumer brands", "Digital media", "E-commerce", "Advertising"],
    "Creative and varied, with results that can be measured. It rewards people who keep up with change.",
    "Students who enjoy ideas, people, persuasion and a mix of creativity and data."),
  entrepreneur: local("Starts and runs their own business, from a small shop to a technology start-up, taking the risks.",
    ["Start-up founder", "Social entrepreneur", "Online business owner"],
    "India has a lively start-up culture, with support programmes and growing online markets.",
    "Businesses can sell beyond borders, especially online.",
    ["Technology", "Retail", "Food", "Social enterprise"],
    "Freedom and the chance to build something, with real uncertainty and hard work. Many succeed after early failures.",
    "Students who take initiative, handle setbacks and enjoy solving problems for others."),
  banking_professional: local("Helps customers and businesses with loans, savings and payments, and keeps money handled safely.",
    ["Digital banking specialist", "Credit analyst", "Relationship manager"],
    "Banks across India recruit regularly, and banking reaches more people each year.",
    "Banking skills are used worldwide, though roles depend on each country's rules.",
    ["Public sector banks", "Private banks", "Fintech", "Insurance"],
    "A stable path with clear structures. Technology is changing how banks work, so digital skills help.",
    "Students who like numbers, clear procedures and helping people with money matters.",
    ["Working with numbers", "Explaining clearly", "Following rules", "Customer care"]),
  lawyer: local("Advises people and organisations on the law and argues their case, in court or through careful writing.",
    ["Corporate lawyer", "Technology and data privacy lawyer", "Human rights lawyer"],
    "India's courts and companies offer many paths, from court work to advice.",
    "International law and global firms offer work across borders for some lawyers.",
    ["Law firms", "Companies", "Courts", "Government"],
    "Influential and intellectually demanding. Early years can be hard work before a practice grows.",
    "Students who enjoy reading closely, debating and standing up for fairness."),
  psychologist: local("Studies how people think, feel and behave, and helps them with difficulties.",
    ["Clinical psychologist", "School counsellor", "Workplace wellbeing specialist"],
    "Awareness of mental health is rising in India, in schools, hospitals and workplaces.",
    "Psychology is a global field, with local rules for clinical practice.",
    ["Healthcare", "Education", "Corporate", "Research"],
    "Meaningful and growing, usually needing further study after a first degree to practise.",
    "Students who listen well, are patient and want to understand people."),
  journalist: local("Finds out what is happening and tells people about it clearly and fairly, in writing, video or audio.",
    ["Digital news reporter", "Data journalist", "Podcast and video producer"],
    "India has a large news and media world in many languages, increasingly online.",
    "Stories travel worldwide, and some journalists work for international outlets.",
    ["News media", "Digital platforms", "Broadcasting", "Publishing"],
    "Exciting and important, but competitive and fast-paced. Digital skills open new formats.",
    "Students who are curious, write well and want to tell true stories."),
  designer: local("Designs how things look and work, from posters and brands to apps and products.",
    ["UX and interaction designer", "Product designer", "Motion and visual designer"],
    "India's technology, media and consumer brands increasingly need skilled designers.",
    "Design work is international, and many designers work with clients abroad.",
    ["Technology", "Advertising", "Fashion", "Product design"],
    "Creative work with more roles appearing in digital products. A strong portfolio matters more than marks.",
    "Students with a good visual sense who enjoy improving things for people.",
    ["Visual sense", "Understanding users", "Taking feedback", "Prototyping"]),
  civil_servant: local("Runs government departments and public services, and puts policies into action.",
    ["District administrator", "Policy officer", "Foreign service officer"],
    "Central and state governments recruit officers to run public services.",
    "Some roles, such as foreign service, work with other countries.",
    ["Government", "Public policy", "Diplomacy", "Public services"],
    "A chance to serve on a large scale, with very competitive selection and a demanding preparation.",
    "Students who care about society, read widely and are ready for long preparation."),
});

/** The fixed facts a model may build on. Engine data only: never anything about the student. */
export function outlookFacts(careerId) {
  const c = LIBRARY_BY_ID.get(careerId);
  if (!c) return null;
  return {
    careerId, title: c.title, description: c.description, day: [...c.day],
    tasks: c.tasks.map((t) => TASKS[t].label), skills: [...c.skills],
    degrees: c.degrees.map((d) => DEGREES[d].name),
  };
}

/** The JSON schema a model is asked to follow for one career. */
export function outlookSchema() {
  const str = (description) => ({ type: "string", description });
  const list = (description, max) => ({ type: "array", items: { type: "string" }, maxItems: max, description });
  const L = OUTLOOK_LIMITS;
  return {
    type: "object",
    properties: {
      overview: str(`what the work is, in at most ${L.overview} words`),
      opportunities: list(`${L.opportunities} emerging roles or directions, each at most ${L.opportunity} words`, L.opportunities),
      india: str(`scope in India, at most ${L.india} words, no figures`),
      international: str(`scope internationally, at most ${L.international} words, no figures`),
      industries: list(`up to ${L.industries} industries, each at most ${L.industry} words`, L.industries),
      skills: list(`${L.skills} skills to develop, each at most ${L.skill} words`, L.skills),
      outlook: str(`a balanced view: why it can be promising and what is hard, at most ${L.outlook} words`),
      whoMayEnjoy: str(`who may enjoy it, at most ${L.whoMayEnjoy} words`),
    },
    required: [...OUTLOOK_FIELDS],
  };
}

/**
 * Checks and condenses a model's outlook for one career. Anything refused or missing is filled from
 * the local text, field by field. Returns { value, source: "ai" | "local" | "mixed", replaced: [field] }.
 */
export function validateOutlook(raw, careerId) {
  const base = LOCAL_OUTLOOK[careerId];
  const card = LIBRARY_BY_ID.get(careerId);
  if (!base || !card) throw new Error(`Unknown career: ${careerId}`);
  const fallback = { ...base, skills: (base.skills ?? card.skills).filter((x) => phrase(x, OUTLOOK_LIMITS.skill, OUTLOOK_CHARS.skill)).slice(0, OUTLOOK_LIMITS.skills) };
  let reply = raw;
  if (typeof raw === "string") { try { reply = JSON.parse(raw); } catch { reply = null; } }
  const ok = reply && typeof reply === "object" && !Array.isArray(reply);
  const L = OUTLOOK_LIMITS;
  const replaced = [];
  const C = OUTLOOK_CHARS;
  const text = (field, limit) => {
    const v = ok && typeof reply[field] === "string" && !REFUSED.test(reply[field]) && words(reply[field]).length >= 4 ? condense(reply[field], limit, C[field]) : "";
    if (v && words(v).length >= 3) return sentenceCase(v);
    replaced.push(field);
    return condense(fallback[field], limit, C[field]);
  };
  const itemChars = { opportunities: C.opportunity, industries: C.industry, skills: C.skill };
  const items = (field, max, limit) => {
    const v = ok && Array.isArray(reply[field])
      ? [...new Set(reply[field].filter((x) => typeof x === "string" && x.trim() && !REFUSED.test(x)).map((x) => phrase(x, limit, itemChars[field])).filter(Boolean))].slice(0, max)
      : [];
    if (v.length >= Math.min(2, max)) return v;
    replaced.push(field);
    return fallback[field].slice(0, max).map((x) => phrase(x, limit, itemChars[field]));
  };
  const value = {
    overview: text("overview", L.overview),
    opportunities: items("opportunities", L.opportunities, L.opportunity),
    india: text("india", L.india),
    international: text("international", L.international),
    industries: items("industries", L.industries, L.industry),
    skills: items("skills", L.skills, L.skill),
    outlook: text("outlook", L.outlook),
    whoMayEnjoy: text("whoMayEnjoy", L.whoMayEnjoy),
  };
  const source = !ok || replaced.length === OUTLOOK_FIELDS.length ? "local" : replaced.length ? "mixed" : "ai";
  return { value, source, replaced };
}

/** The local outlook for a career, in the same shape. */
export const localOutlook = (careerId) => validateOutlook(null, careerId);

/** Problems in the local text. An empty list means it is valid. */
export function validateLocalOutlook() {
  const problems = [];
  for (const id of LIBRARY_BY_ID.keys()) {
    const o = LOCAL_OUTLOOK[id];
    if (!o) { problems.push(`${id}: missing`); continue; }
    for (const f of ["overview", "india", "international", "outlook", "whoMayEnjoy"]) {
      if (REFUSED.test(o[f])) problems.push(`${id}.${f}: refused wording`);
      // Local text is written to fit, so it is never cut.
      if (words(o[f]).length > OUTLOOK_LIMITS[f] || o[f].length > OUTLOOK_CHARS[f]) problems.push(`${id}.${f}: ${words(o[f]).length} words, ${o[f].length} characters`);
    }
    if (o.opportunities.length !== OUTLOOK_LIMITS.opportunities || o.opportunities.some((x) => !phrase(x, OUTLOOK_LIMITS.opportunity, OUTLOOK_CHARS.opportunity) || REFUSED.test(x))) problems.push(`${id}: opportunities`);
    if (o.industries.length > OUTLOOK_LIMITS.industries || o.industries.some((x) => !phrase(x, OUTLOOK_LIMITS.industry, OUTLOOK_CHARS.industry) || REFUSED.test(x))) problems.push(`${id}: industries`);
    if ((o.skills ?? LIBRARY_BY_ID.get(id).skills).filter((x) => phrase(x, OUTLOOK_LIMITS.skill, OUTLOOK_CHARS.skill)).length < 3) problems.push(`${id}: fewer than three library skills fit the card`);
  }
  return problems;
}
