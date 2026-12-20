// The career catalogue used for selection. What students read is in career-content.mjs.
// Not reviewed by a career counsellor yet, so not ready for real students.
//
// streamTags: streams this career is linked to for the card-diversity rules. An empty
//   list means it is not tied to one stream. This is not eligibility information.
// workStyleTags: +1 is the named side of the pair, -1 is the opposite side.

import { CLUSTERS } from "./taxonomy.mjs";
import { ROUTE_TYPES, STREAMS, WORK_STYLES, MOTIVATIONS } from "./vocabulary.mjs";

const DEGREE = "degree";
const PRACTICAL = "diploma_or_practical";
const SELF = "self_directed";

const career = (id, title, clusterId, routeType, streamTags, workStyleTags, motivationTags) =>
  Object.freeze({
    id, title, clusterId, routeType,
    streamTags: Object.freeze(streamTags),
    workStyleTags: Object.freeze(workStyleTags),
    motivationTags: Object.freeze(motivationTags),
  });

export const CAREERS = Object.freeze([
  career("mechanical_engineer", "Mechanical engineer", "engineering", DEGREE, ["PCM"], { hands_on: 1, open_ended: 1 }, ["make_things_work", "understand"]),
  career("civil_engineer", "Civil engineer", "engineering", DEGREE, ["PCM"], { outdoors: 1, people: 1 }, ["make_things_work", "society"]),
  career("architect", "Architect", "engineering", DEGREE, ["PCM"], { hands_on: -1, open_ended: 1 }, ["create", "make_things_work"]),
  career("engineering_technician", "Engineering technician", "engineering", PRACTICAL, [], { hands_on: 1, open_ended: -1 }, ["make_things_work"]),

  career("software_developer", "Software developer", "tech_data", DEGREE, ["PCM"], { hands_on: -1, open_ended: 1 }, ["make_things_work", "create"]),
  career("data_analyst", "Data analyst", "tech_data", DEGREE, ["PCM", "COMMERCE"], { hands_on: -1, people: -1 }, ["understand"]),
  career("network_technician", "Network technician", "tech_data", PRACTICAL, [], { hands_on: 1, open_ended: -1 }, ["make_things_work"]),
  career("independent_web_developer", "Independent web developer", "tech_data", SELF, [], { people: -1, open_ended: 1 }, ["independence", "create"]),

  career("environmental_scientist", "Environmental scientist", "natural_sci", DEGREE, ["PCB"], { outdoors: 1, open_ended: 1 }, ["understand", "society"]),
  career("agriculture_specialist", "Agriculture specialist", "natural_sci", DEGREE, ["PCB"], { outdoors: 1, hands_on: 1 }, ["make_things_work", "society"]),
  career("laboratory_researcher", "Laboratory researcher", "natural_sci", DEGREE, ["PCB"], { outdoors: -1, people: -1 }, ["understand", "challenge"]),
  career("field_conservation_assistant", "Field conservation assistant", "natural_sci", PRACTICAL, [], { outdoors: 1, hands_on: 1 }, ["society"]),

  career("doctor", "Doctor", "health", DEGREE, ["PCB"], { people: 1, open_ended: 1 }, ["help_others", "challenge"]),
  career("nurse", "Nurse", "health", DEGREE, ["PCB"], { people: 1, hands_on: 1 }, ["help_others"]),
  career("physiotherapist", "Physiotherapist", "health", DEGREE, ["PCB"], { people: 1, hands_on: 1 }, ["help_others", "understand"]),
  career("medical_laboratory_technologist", "Medical laboratory technologist", "health", PRACTICAL, [], { people: -1, open_ended: -1 }, ["understand"]),

  career("fashion_designer", "Fashion designer", "design", DEGREE, ["ARTS"], { hands_on: 1, open_ended: 1 }, ["create", "challenge"]),
  career("game_artist", "Game artist", "design", DEGREE, ["ARTS"], { hands_on: -1, open_ended: 1 }, ["create"]),
  career("interior_designer", "Interior designer", "design", PRACTICAL, [], { people: 1, hands_on: 1 }, ["create", "make_things_work"]),
  career("graphic_designer", "Graphic designer", "design", SELF, [], { hands_on: -1, open_ended: 1 }, ["create", "independence"]),

  career("journalist", "Journalist", "media", DEGREE, ["ARTS"], { people: 1, outdoors: 1 }, ["society", "challenge"]),
  career("film_editor", "Film editor", "media", SELF, [], { people: -1, open_ended: 1 }, ["create"]),
  career("content_writer", "Content writer", "media", SELF, [], { people: -1, hands_on: -1 }, ["create", "independence"]),
  career("sound_technician", "Sound technician", "media", PRACTICAL, [], { hands_on: 1, people: 1 }, ["make_things_work"]),

  career("marketing_executive", "Marketing executive", "business", DEGREE, ["COMMERCE"], { people: 1, open_ended: 1 }, ["create", "challenge"]),
  career("hotel_manager", "Hotel manager", "business", DEGREE, ["COMMERCE"], { people: 1, open_ended: -1 }, ["help_others", "challenge"]),
  career("event_manager", "Event manager", "business", PRACTICAL, [], { people: 1, hands_on: 1 }, ["create", "challenge"]),
  career("small_business_owner", "Small business owner", "business", SELF, [], { people: 1, open_ended: 1 }, ["independence", "challenge"]),

  career("accountant", "Accountant", "finance", DEGREE, ["COMMERCE"], { hands_on: -1, open_ended: -1 }, ["understand"]),
  career("bank_officer", "Bank officer", "finance", DEGREE, ["COMMERCE"], { people: 1, open_ended: -1 }, ["help_others", "challenge"]),
  career("insurance_analyst", "Insurance analyst", "finance", DEGREE, ["COMMERCE"], { people: -1, hands_on: -1 }, ["understand", "challenge"]),
  career("accounts_assistant", "Accounts assistant", "finance", PRACTICAL, [], { hands_on: -1, open_ended: -1 }, ["make_things_work"]),

  career("psychologist", "Psychologist", "humanities", DEGREE, ["ARTS"], { people: 1, open_ended: 1 }, ["help_others", "understand"]),
  career("teacher", "Teacher", "humanities", DEGREE, [], { people: 1 }, ["help_others", "society"]),
  career("historian", "Historian", "humanities", DEGREE, ["ARTS"], { people: -1, hands_on: -1 }, ["understand"]),
  career("community_outreach_worker", "Community outreach worker", "humanities", PRACTICAL, [], { people: 1, outdoors: 1 }, ["help_others", "society"]),

  career("lawyer", "Lawyer", "law_policy", DEGREE, ["ARTS"], { people: 1, hands_on: -1 }, ["society", "challenge"]),
  career("civil_servant", "Civil servant", "law_policy", DEGREE, [], { people: 1, open_ended: -1 }, ["society", "challenge"]),
  career("policy_researcher", "Policy researcher", "law_policy", DEGREE, ["ARTS"], { people: -1, hands_on: -1 }, ["society", "understand"]),
  career("paralegal", "Paralegal", "law_policy", PRACTICAL, [], { hands_on: -1, open_ended: -1 }, ["help_others", "society"]),

  career("electrician", "Electrician", "skilled", PRACTICAL, [], { hands_on: 1, open_ended: -1 }, ["make_things_work"]),
  career("automobile_technician", "Automobile technician", "skilled", PRACTICAL, [], { hands_on: 1, outdoors: -1 }, ["make_things_work", "understand"]),
  career("chef", "Chef", "skilled", PRACTICAL, [], { hands_on: 1, people: 1 }, ["create", "challenge"]),
  career("repair_workshop_owner", "Repair workshop owner", "skilled", SELF, [], { hands_on: 1, people: 1 }, ["independence", "make_things_work"]),

  career("physical_education_teacher", "Physical education teacher", "sport", DEGREE, ["ARTS"], { people: 1, outdoors: 1 }, ["help_others"]),
  career("sports_nutritionist", "Sports nutritionist", "sport", DEGREE, ["PCB"], { people: 1, outdoors: -1 }, ["help_others", "understand"]),
  career("sports_coach", "Sports coach", "sport", PRACTICAL, [], { people: 1, outdoors: 1 }, ["help_others", "challenge"]),
  career("fitness_trainer", "Fitness trainer", "sport", SELF, [], { people: 1, hands_on: 1 }, ["help_others", "independence"]),
]);

export const CAREER_BY_ID = new Map(CAREERS.map((c) => [c.id, c]));

const ALLOWED_FIELDS = [
  "id", "title", "clusterId", "routeType", "streamTags", "workStyleTags", "motivationTags",
];

/** Returns a list of problems in the catalogue. An empty list means it is valid. */
export function validateCareers(careers = CAREERS) {
  const problems = [];
  const seen = new Set();
  for (const c of careers) {
    const bad = (why) => problems.push(`${c.id}: ${why}`);
    if (seen.has(c.id)) bad("duplicate ID");
    seen.add(c.id);
    for (const field of Object.keys(c)) if (!ALLOWED_FIELDS.includes(field)) bad(`field "${field}" is not allowed`);
    if (typeof c.title !== "string" || !c.title) bad("missing title");
    if (!Object.hasOwn(CLUSTERS, c.clusterId)) { bad("unknown cluster"); continue; }
    if (!ROUTE_TYPES.includes(c.routeType)) bad("unknown route type");
    for (const s of c.streamTags) {
      if (!STREAMS.includes(s)) bad(`unknown stream "${s}"`);
      else if (CLUSTERS[c.clusterId].streams[s] < 0.6) bad(`${s} is not a main or common route for its cluster`);
    }
    for (const [style, side] of Object.entries(c.workStyleTags)) {
      if (!WORK_STYLES.includes(style) || Math.abs(side) !== 1) bad(`invalid work style "${style}"`);
    }
    for (const m of c.motivationTags) if (!MOTIVATIONS.includes(m)) bad(`unknown motivation "${m}"`);
  }
  for (const id of Object.keys(CLUSTERS)) {
    const own = careers.filter((c) => c.clusterId === id);
    if (own.length < 3) problems.push(`${id}: fewer than 3 careers`);
    if (!own.some((c) => c.routeType === PRACTICAL)) problems.push(`${id}: no practical route`);
    if (new Set(own.map((c) => c.routeType)).size < 2) problems.push(`${id}: needs 2 route types`);
  }
  return problems;
}
