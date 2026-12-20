// Plain-English names for engine IDs. These are the only words about a student that
// may be shown in the summary or passed to the conversation adapter.

export const INTEREST_LABELS = Object.freeze({
  making_fixing: "making things",
  computing: "working with computers",
  maths_puzzles: "solving puzzles",
  physical_science: "doing experiments",
  living_world: "learning about nature",
  health_care: "learning about health",
  visual_design: "designing",
  stories_media: "telling stories",
  people_society: "understanding people",
  debate_fairness: "debating",
  money_trade: "running a small business",
  organising_leading: "organising events",
  sport_movement: "sport",
});

export const SUBJECT_LABELS = Object.freeze({
  maths: "Maths",
  physical_science: "Physics and Chemistry",
  biology: "Biology",
  computers: "Computers",
  social_science: "History, Geography and Civics",
  economics_money: "Economics and money topics",
  languages: "Languages",
  art_music: "Art or Music",
  physical_education: "Sports and PE",
});

export const STYLE_LABELS = Object.freeze({
  hands_on: ["working with your hands", "working at a desk"],
  people: ["working with people", "working mostly on your own"],
  open_ended: ["finding your own way", "having clear steps"],
  outdoors: ["being outdoors or moving about", "working indoors"],
});

export const MOTIVATION_LABELS = Object.freeze({
  help_others: "helping people",
  create: "creating something new",
  understand: "understanding how things work",
  make_things_work: "solving practical problems",
  independence: "making your own decisions",
  society: "making society fairer",
  challenge: "taking on challenges",
});

export const STRENGTH_LABELS = Object.freeze({
  persistence: "improving through practice",
  explaining: "explaining things",
  organising: "organising",
  caring: "caring for others",
  making: "making and fixing",
  problem_solving: "solving problems",
  creating: "creating",
  teamwork: "working in a team",
  observing: "observing carefully",
  leading: "speaking up and leading",
});

// Areas of work a student can be curious about or want to avoid. Each is one cluster.
export const AREA_LABELS = Object.freeze({
  engineering: "Engineering and building",
  tech_data: "Computers and data",
  natural_sci: "Nature and environment",
  health: "Healthcare",
  design: "Design",
  media: "Media, writing and film",
  business: "Running a business",
  finance: "Banking and finance",
  humanities: "Teaching and social work",
  law_policy: "Law and government",
  skilled: "Skilled trades and repair",
  sport: "Sport and fitness",
});

export const CONDITION_LABELS = Object.freeze({
  medical_settings: "Hospitals or blood",
  public_speaking: "Speaking in public often",
  long_desk_hours: "Long hours at a desk",
  frequent_travel: "Travelling a lot",
  physical_risk: "Physical risk",
});
