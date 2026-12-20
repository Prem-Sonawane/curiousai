// Made-up profiles only. No personal data.

/**
 * Builds a full profile from simple answers.
 *   interests: { traitId: { Q01: 0.5, Q02: 0.5 } }   contributions by question
 *   subjects:  { subjectId: [liking, confidence] }
 *   styles, motives: { traitId: value }
 *   aptitude: correct answers out of 4, by domain
 */
export function build({ interests = {}, subjects = {}, styles = {}, motives = {}, aptitude, ...rest } = {}) {
  const evidence = [];
  const add = (questionId, traitId, contribution, kind = "tap") => {
    const id = `ev_${evidence.length + 1}`;
    evidence.push({ id, questionId, kind, traitId, contribution, quote: null, extractedBy: "rule", certainty: "clear" });
    return id;
  };
  const trait = (value, evidenceIds) => ({ value, certainty: "clear", evidenceIds });
  const profile = {
    schemaVersion: "1.0", sessionId: "test-session", language: "en", interviewStatus: "complete",
    interests: {}, subjects: {}, workStyle: {}, motivations: {},
    statedAspirations: [], constraints: {}, contradictions: [], evidence,
    aptitude: { status: "not_started", formVersion: null, domains: {} },
  };
  for (const [id, byQuestion] of Object.entries(interests)) {
    const links = Object.entries(byQuestion).map(([q, c]) => add(q, id, c));
    const sum = Object.values(byQuestion).reduce((a, b) => a + b, 0);
    profile.interests[id] = trait(Math.max(-1, Math.min(1, sum)), links);
  }
  for (const [id, [liking, confidence]] of Object.entries(subjects)) {
    const links = [add("Q03", id, 0.7 * liking)];
    if (confidence) links.push(add("Q04", id, 0.3 * confidence));
    profile.subjects[id] = { liking, confidence, affinity: 0.7 * liking + 0.3 * confidence, evidenceIds: links };
  }
  for (const [id, value] of Object.entries(styles)) profile.workStyle[id] = trait(value, [add("Q07", id, value)]);
  for (const [id, value] of Object.entries(motives)) profile.motivations[id] = trait(value, [add("Q08", id, value)]);
  if (aptitude) {
    profile.aptitude.status = "complete";
    for (const [id, correct] of Object.entries(aptitude)) {
      profile.aptitude.domains[id] = { correct, attempted: 4, total: 4 };
    }
  }
  return { ...profile, ...rest };
}

export const apt = (quantitative, logical, verbal, practical, scientific, spatial) =>
  ({ quantitative, logical, verbal, practical, scientific, spatial });

const both = { Q01: 0.5, Q02: 0.5 };
const tap = { Q02: 0.5 };

const technology = {
  interests: { computing: { ...both, Q06: 0.3 }, maths_puzzles: both, making_fixing: tap },
  subjects: { maths: [1, 1], computers: [1, 1], physical_science: [1, 0] },
  styles: { people: -1, open_ended: 1 },
  motives: { make_things_work: 1, understand: 1 },
};

// The section 9.1 profiles, written as interview answers.
export const PROFILES = {
  design: {
    answers: {
      interests: { visual_design: { ...both, Q06: 0.3 }, making_fixing: tap, stories_media: tap, maths_puzzles: { Q02: -0.7 } },
      subjects: { art_music: [1, 1], computers: [1, 0], languages: [0, 1], maths: [-1, -1], social_science: [0, 0] },
      styles: { open_ended: 1, hands_on: 1 },
      motives: { create: 1, independence: 1 },
      aptitude: apt(2, 2, 3, 2, 2, 4),
    },
    top: "design", outcome: "leaning", streams: ["ARTS"],
  },
  biology: {
    answers: {
      interests: { living_world: both, health_care: { ...both, Q06: 0.3 }, people_society: tap },
      subjects: { biology: [1, 1], physical_science: [0, 1], maths: [0, -1], languages: [0, 0] },
      styles: { people: 1, hands_on: 1 },
      motives: { help_others: 1, understand: 1 },
      aptitude: apt(2, 3, 3, 2, 4, 2),
    },
    top: "health", outcome: "leaning", streams: ["PCB"],
  },
  technology: {
    answers: { ...technology, aptitude: apt(4, 4, 2, 3, 3, 3) },
    top: "tech_data", outcome: "leaning", streams: ["PCM"],
  },
  technologyPoorAptitude: {
    answers: { ...technology, aptitude: apt(0, 0, 0, 0, 0, 0) },
    top: "tech_data", outcome: "leaning", streams: ["PCM"],
  },
  business: {
    answers: {
      interests: { money_trade: { ...both, Q06: 0.3 }, organising_leading: both },
      subjects: { economics_money: [1, 1], maths: [0, 1], languages: [0, 1] },
      styles: { people: 1 },
      motives: { independence: 1, challenge: 1 },
      aptitude: apt(3, 3, 3, 4, 2, 2),
    },
    top: "business", outcome: "leaning", streams: ["COMMERCE"],
  },
  debate: {
    answers: {
      interests: { debate_fairness: both, people_society: { Q02: 0.5, Q06: 0.3 }, stories_media: tap },
      subjects: { social_science: [1, 1], languages: [1, 0], maths: [-1, 0] },
      styles: { people: 1 },
      motives: { society: 1, help_others: 1 },
      aptitude: apt(1, 3, 4, 2, 2, 2),
    },
    top: "law_policy", outcome: "leaning", streams: ["ARTS"],
  },
  mathsAndBiology: {
    answers: {
      interests: { living_world: both, maths_puzzles: both, computing: tap },
      subjects: { biology: [1, 1], maths: [1, 1], physical_science: [1, 1] },
      styles: { people: 0 },
      motives: { understand: 1, help_others: 1 },
      aptitude: apt(4, 3, 3, 4, 4, 3),
    },
    outcome: "pcmb_combined", streams: ["PCB", "PCM"],
  },
  undecided: {
    answers: {
      interests: { stories_media: tap, sport_movement: tap },
      subjects: { languages: [0, 1], maths: [0, 0], biology: [0, 0] },
      styles: { people: 0, hands_on: 0 },
      motives: { independence: 1 },
      aptitude: apt(3, 2, 3, 2, 2, 2),
    },
    outcome: "still_exploring", streams: [],
  },
  practical: {
    answers: {
      interests: { making_fixing: both, organising_leading: tap },
      subjects: { maths: [0, -1], languages: [-1, 0], physical_science: [0, 1], computers: [0, 1] },
      styles: { hands_on: 1 },
      motives: { make_things_work: 1, independence: 1 },
      aptitude: apt(2, 2, 1, 2, 2, 3),
    },
    top: "skilled", outcome: "still_exploring", streams: [],
  },
  sport: {
    answers: {
      interests: { sport_movement: both, health_care: tap },
      subjects: { physical_education: [1, 1], biology: [0, 1] },
      styles: { hands_on: 1, outdoors: 1 },
      motives: { challenge: 1, help_others: 1 },
    },
    top: "sport", outcome: "still_exploring", streams: [],
  },
  perfectAptitudeOnly: {
    answers: { aptitude: apt(4, 4, 4, 4, 4, 4) },
    outcome: "still_exploring", streams: [],
  },
  strongAptitudeLovesHistory: {
    answers: {
      interests: { people_society: both, stories_media: both },
      subjects: { social_science: [1, 1], languages: [1, 0], maths: [0, 1] },
      styles: { people: 1 },
      motives: { society: 1, create: 1 },
      aptitude: apt(4, 4, 2, 4, 4, 4),
    },
    top: "humanities", outcome: "leaning", streams: ["ARTS"],
  },
  empty: { answers: {}, outcome: "still_exploring", streams: [] },
};

export const profileOf = (name) => build(PROFILES[name].answers);

/** Repeatable random numbers for bulk tests (mulberry32). */
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
