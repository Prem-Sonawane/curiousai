// Fixed IDs shared by every engine module (CAREER_ENGINE_SPEC.md section 2.1).
// Nothing outside these lists can affect a score.

const ids = (...list) => Object.freeze(list);

export const ENGINE_VERSION = "0.1.0";

export const INTERESTS = ids(
  "making_fixing", "computing", "maths_puzzles", "physical_science", "living_world",
  "health_care", "visual_design", "stories_media", "people_society", "debate_fairness",
  "money_trade", "organising_leading", "sport_movement",
);

export const SUBJECTS = ids(
  "maths", "physical_science", "biology", "computers", "social_science",
  "economics_money", "languages", "art_music", "physical_education",
);

// Each style is a pair. +1 is the named side, -1 is the opposite side.
export const WORK_STYLES = ids("hands_on", "people", "open_ended", "outdoors");

export const MOTIVATIONS = ids(
  "help_others", "create", "understand", "make_things_work",
  "independence", "society", "challenge",
);

export const APTITUDES = ids(
  "quantitative", "logical", "verbal", "spatial", "scientific", "practical",
);

export const STREAMS = ids("PCM", "PCB", "COMMERCE", "ARTS");

export const AVOID_CONDITIONS = ids(
  "medical_settings", "public_speaking", "long_desk_hours", "frequent_travel", "physical_risk",
);

export const ROUTE_TYPES = ids("degree", "diploma_or_practical", "self_directed");

export const CONFIDENCE_LABELS = ids("strong", "moderate", "early", "none");

export const OUTCOMES = ids("leaning", "two_open", "pcmb_combined", "still_exploring");
