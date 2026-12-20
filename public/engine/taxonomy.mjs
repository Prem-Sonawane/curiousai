// Clusters, weights and stream relevance (CAREER_ENGINE_SPEC.md sections 5.1, 5.2, 5.3, 6.1).
// Weights are reasoned starting points, not validated on students.
// Relevance values are for scoring only. They are not eligibility advice.

import {
  INTERESTS, SUBJECTS, WORK_STYLES, MOTIVATIONS, APTITUDES, STREAMS, AVOID_CONDITIONS,
} from "./vocabulary.mjs";

// Scoring group -> allowed trait IDs.
export const GROUPS = Object.freeze({
  interest: INTERESTS,
  subject: SUBJECTS,
  style: WORK_STYLES,
  motivation: MOTIVATIONS,
  aptitude: APTITUDES,
});

export const PART_WEIGHTS = Object.freeze({
  interest: 0.40, subject: 0.20, style: 0.15, motivation: 0.15, aptitude: 0.10,
});

export const CLUSTERS = deepFreeze({
  engineering: {
    name: "Engineering and built world",
    neighbours: ["skilled", "tech_data", "design"],
    streams: { PCM: 1, PCB: 0.3, COMMERCE: 0, ARTS: 0 },
    weights: {
      interest: { making_fixing: 0.6, physical_science: 0.4 },
      subject: { physical_science: 0.5, maths: 0.5 },
      style: { hands_on: 0.6, open_ended: 0.4 },
      motivation: { make_things_work: 0.6, understand: 0.4 },
      aptitude: { practical: 0.3, quantitative: 0.3, spatial: 0.2, scientific: 0.2 },
    },
  },
  tech_data: {
    name: "Technology and data",
    neighbours: ["engineering", "finance", "design"],
    streams: { PCM: 1, PCB: 0.3, COMMERCE: 0.6, ARTS: 0.3 },
    weights: {
      interest: { computing: 0.6, maths_puzzles: 0.4 },
      subject: { computers: 0.6, maths: 0.4 },
      style: { hands_on: -0.5, people: -0.5 },
      motivation: { make_things_work: 0.5, understand: 0.5 },
      aptitude: { logical: 0.5, quantitative: 0.25, practical: 0.25 },
    },
  },
  natural_sci: {
    name: "Natural sciences and environment",
    neighbours: ["health", "engineering", "tech_data"],
    streams: { PCM: 0.6, PCB: 1, COMMERCE: 0, ARTS: 0.3 },
    weights: {
      interest: { living_world: 0.5, physical_science: 0.5 },
      subject: { biology: 0.5, physical_science: 0.5 },
      style: { outdoors: 0.6, open_ended: 0.4 },
      motivation: { understand: 0.7, society: 0.3 },
      aptitude: { scientific: 0.7, quantitative: 0.3 },
    },
  },
  health: {
    name: "Health and life sciences",
    neighbours: ["natural_sci", "sport", "humanities"],
    streams: { PCM: 0.3, PCB: 1, COMMERCE: 0, ARTS: 0.3 },
    weights: {
      interest: { health_care: 0.6, living_world: 0.4 },
      subject: { biology: 0.7, physical_science: 0.3 },
      style: { people: 0.6, hands_on: 0.4 },
      motivation: { help_others: 0.7, understand: 0.3 },
      aptitude: { scientific: 0.6, verbal: 0.4 },
    },
  },
  design: {
    name: "Design and creative",
    neighbours: ["media", "skilled", "tech_data"],
    streams: { PCM: 0.6, PCB: 0.3, COMMERCE: 0.3, ARTS: 1 },
    weights: {
      interest: { visual_design: 0.7, making_fixing: 0.3 },
      subject: { art_music: 0.7, computers: 0.3 },
      style: { open_ended: 0.6, hands_on: 0.4 },
      motivation: { create: 0.7, independence: 0.3 },
      aptitude: { spatial: 0.7, verbal: 0.3 },
    },
  },
  media: {
    name: "Media and communication",
    neighbours: ["design", "humanities", "law_policy"],
    streams: { PCM: 0.3, PCB: 0.3, COMMERCE: 0.3, ARTS: 1 },
    weights: {
      interest: { stories_media: 0.7, visual_design: 0.3 },
      subject: { languages: 0.6, art_music: 0.4 },
      style: { open_ended: 0.5, people: 0.5 },
      motivation: { create: 0.6, challenge: 0.4 },
      aptitude: { verbal: 0.7, logical: 0.3 },
    },
  },
  business: {
    name: "Business and entrepreneurship",
    neighbours: ["finance", "media", "skilled"],
    streams: { PCM: 0.3, PCB: 0.3, COMMERCE: 1, ARTS: 0.6 },
    weights: {
      interest: { organising_leading: 0.6, money_trade: 0.4 },
      subject: { economics_money: 0.6, languages: 0.4 },
      style: { people: 0.5, open_ended: 0.5 },
      motivation: { independence: 0.5, challenge: 0.5 },
      aptitude: { quantitative: 0.4, verbal: 0.3, practical: 0.3 },
    },
  },
  finance: {
    name: "Commerce and finance",
    neighbours: ["business", "tech_data", "law_policy"],
    streams: { PCM: 0.6, PCB: 0.3, COMMERCE: 1, ARTS: 0.3 },
    weights: {
      interest: { money_trade: 0.7, maths_puzzles: 0.3 },
      subject: { economics_money: 0.6, maths: 0.4 },
      style: { open_ended: -0.6, hands_on: -0.4 },
      motivation: { challenge: 0.5, understand: 0.5 },
      aptitude: { quantitative: 0.6, logical: 0.4 },
    },
  },
  humanities: {
    name: "Humanities and social sciences",
    neighbours: ["law_policy", "media", "health"],
    streams: { PCM: 0.3, PCB: 0.3, COMMERCE: 0.3, ARTS: 1 },
    weights: {
      interest: { people_society: 0.7, stories_media: 0.3 },
      subject: { social_science: 0.6, languages: 0.4 },
      style: { people: 0.6, hands_on: -0.4 },
      motivation: { help_others: 0.5, society: 0.5 },
      aptitude: { verbal: 0.6, scientific: 0.4 },
    },
  },
  law_policy: {
    name: "Law and public policy",
    neighbours: ["humanities", "business", "media"],
    streams: { PCM: 0.3, PCB: 0.3, COMMERCE: 0.6, ARTS: 1 },
    weights: {
      interest: { debate_fairness: 0.7, people_society: 0.3 },
      subject: { social_science: 0.6, languages: 0.4 },
      style: { people: 0.5, open_ended: -0.5 },
      motivation: { society: 0.7, challenge: 0.3 },
      aptitude: { verbal: 0.5, logical: 0.5 },
    },
  },
  skilled: {
    name: "Skilled and practical",
    neighbours: ["engineering", "design", "business"],
    streams: { PCM: 0.6, PCB: 0.3, COMMERCE: 0.3, ARTS: 0.3 },
    weights: {
      interest: { making_fixing: 0.7, organising_leading: 0.3 },
      subject: { art_music: 0.3, computers: 0.3, physical_science: 0.4 },
      style: { hands_on: 0.7, open_ended: -0.3 },
      motivation: { make_things_work: 0.6, independence: 0.4 },
      aptitude: { practical: 0.6, spatial: 0.4 },
    },
  },
  sport: {
    name: "Sport and wellbeing",
    neighbours: ["health", "business", "media"],
    streams: { PCM: 0.3, PCB: 0.6, COMMERCE: 0.3, ARTS: 0.6 },
    weights: {
      interest: { sport_movement: 0.7, health_care: 0.3 },
      subject: { physical_education: 0.7, biology: 0.3 },
      style: { hands_on: 0.4, outdoors: 0.6 },
      motivation: { challenge: 0.6, help_others: 0.4 },
      aptitude: { verbal: 0.4, scientific: 0.3, practical: 0.3 },
    },
  },
});

export const CLUSTER_IDS = Object.freeze(Object.keys(CLUSTERS));

export const STREAM_SUBJECT_WEIGHTS = deepFreeze({
  PCM: { maths: 0.5, physical_science: 0.5 },
  PCB: { biology: 0.6, physical_science: 0.4 },
  COMMERCE: { economics_money: 0.7, maths: 0.3 },
  ARTS: { social_science: 0.5, languages: 0.3, art_music: 0.2 },
});

// Disliking maths never counts against Commerce, which is often offered without it.
export const POSITIVE_ONLY_SUBJECTS = deepFreeze({ COMMERCE: ["maths"] });

// Working conditions a student wants to avoid -> clusters that lose fit.
// Frequent travel and physical risk affect individual careers, never a whole cluster.
export const CONSTRAINT_CLUSTERS = deepFreeze({
  medical_settings: ["health"],
  public_speaking: ["law_policy", "media"],
  long_desk_hours: ["tech_data", "finance"],
  frequent_travel: [],
  physical_risk: [],
});
export const CONSTRAINT_STEP = 0.10;
export const CONSTRAINT_MAX = 0.15;

/** Returns a list of problems in the tables. An empty list means they are valid. */
export function validateTaxonomy(clusters = CLUSTERS, subjectWeights = STREAM_SUBJECT_WEIGHTS) {
  const problems = [];
  const checkWeights = (label, weights, allowed) => {
    const total = Object.values(weights ?? {}).reduce((sum, w) => sum + Math.abs(w), 0);
    if (!(Math.abs(total - 1) < 1e-9)) problems.push(`${label}: weights add to ${total}, not 1`);
    for (const id of Object.keys(weights ?? {})) {
      if (!allowed.includes(id)) problems.push(`${label}: unknown ID "${id}"`);
    }
  };

  checkWeights("parts", PART_WEIGHTS, Object.keys(GROUPS));
  for (const [id, cluster] of Object.entries(clusters)) {
    for (const [group, allowed] of Object.entries(GROUPS)) {
      checkWeights(`${id}.${group}`, cluster.weights[group], allowed);
    }
    for (const stream of STREAMS) {
      if (![0, 0.3, 0.6, 1].includes(cluster.streams[stream])) {
        problems.push(`${id}: invalid relevance for ${stream}`);
      }
    }
    for (const other of cluster.neighbours) {
      if (other === id || !Object.hasOwn(clusters, other)) {
        problems.push(`${id}: invalid neighbour "${other}"`);
      }
    }
  }
  for (const stream of STREAMS) checkWeights(`stream ${stream}`, subjectWeights[stream], SUBJECTS);
  for (const condition of AVOID_CONDITIONS) {
    for (const id of CONSTRAINT_CLUSTERS[condition] ?? [undefined]) {
      if (!Object.hasOwn(clusters, id)) problems.push(`${condition}: invalid cluster "${id}"`);
    }
  }
  return problems;
}

function deepFreeze(value) {
  for (const child of Object.values(value)) {
    if (child && typeof child === "object") deepFreeze(child);
  }
  return Object.freeze(value);
}
