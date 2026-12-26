// Builds the card illustrations in public/assets/cards/ from simple line drawings.
// Run: node scripts/build-card-art.mjs
//
// Every picture is original: drawn here from lines and circles, so there is no licence to check.
// Each card has a fixed shape (16:10, challenges 2:1), a colour for its group, one large drawing
// that shows what the card is about, and two small ones. The files are committed, so the page
// never draws or downloads them at run time. Photographs of real people are separate
// (public/assets/people/, see public/assets/CREDITS.md).

import { mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";

const OUT = new URL("../public/assets/cards/", import.meta.url);

// Line drawings on a 64 x 64 grid. Stroke only, so they read at any size.
const G = {
  code: '<path d="M24 20 12 32l12 12M40 20l12 12-12 12M35 14l-6 36"/>',
  gamepad: '<path d="M18 24h28a10 10 0 0 1 10 10l2 10a6 6 0 0 1-10 5l-6-7H22l-6 7a6 6 0 0 1-10-5l2-10a10 10 0 0 1 10-10z"/><path d="M20 30v8M16 34h8"/><circle cx="42" cy="31" r="1.5"/><circle cx="47" cy="36" r="1.5"/>',
  ball: '<circle cx="32" cy="32" r="20"/><path d="M12 32h40M32 12c-8 6-8 34 0 40M32 12c8 6 8 34 0 40"/>',
  dance: '<circle cx="34" cy="11" r="5"/><path d="M34 18l-4 16 8 8-2 12M30 34l-10 10M33 22l12-8M33 22l-14 2"/>',
  music: '<path d="M26 46V16l24-6v30"/><circle cx="20" cy="46" r="6"/><circle cx="44" cy="40" r="6"/>',
  pen: '<path d="M44 10l10 10-28 28-12 2 2-12z"/><path d="M38 16l10 10M12 56h40"/>',
  camera: '<rect x="8" y="20" width="48" height="32" rx="6"/><circle cx="32" cy="36" r="9"/><path d="M22 20l4-6h12l4 6"/>',
  palette: '<path d="M32 8a24 24 0 1 0 0 48c4 0 6-3 4-7s0-7 5-7h6a9 9 0 0 0 9-9C56 18 45 8 32 8z"/><circle cx="20" cy="30" r="3"/><circle cx="26" cy="19" r="3"/><circle cx="38" cy="18" r="3"/>',
  wrench: '<path d="M42 8a12 12 0 0 0-11 16L10 45a5 5 0 0 0 7 7l21-21a12 12 0 0 0 16-11l-7 4-6-2-2-6z"/>',
  gear: '<circle cx="32" cy="32" r="7"/><circle cx="32" cy="32" r="15"/><path d="M32 9v8M32 47v8M9 32h8M47 32h8M16 16l5.5 5.5M42.5 42.5 48 48M16 48l5.5-5.5M42.5 21.5 48 16"/>',
  flask: '<path d="M26 8h12M28 8v16L14 50a4 4 0 0 0 4 6h28a4 4 0 0 0 4-6L36 24V8"/><path d="M19 42h26"/>',
  leaf: '<path d="M12 52C12 26 30 12 54 10c-2 24-16 42-42 42z"/><path d="M12 52l26-26"/>',
  tree: '<path d="M32 56V34"/><circle cx="32" cy="24" r="14"/><path d="M24 44l8-6 8 6"/>',
  book: '<path d="M32 16c-6-4-14-5-22-4v36c8-1 16 0 22 4 6-4 14-5 22-4V12c-8-1-16 0-22 4z"/><path d="M32 16v36"/>',
  magnifier: '<circle cx="27" cy="27" r="14"/><path d="M37 37l15 15"/>',
  heart: '<path d="M32 52S10 39 10 24a11 11 0 0 1 22-4 11 11 0 0 1 22 4c0 15-22 28-22 28z"/>',
  shop: '<path d="M10 24l4-12h36l4 12"/><path d="M10 24c0 4 3 7 7 7s7-3 7-7c0 4 3 7 8 7s8-3 8-7c0 4 3 7 7 7s7-3 7-7"/><path d="M14 31v21h36V31M27 52V40h10v12"/>',
  megaphone: '<path d="M10 28v8h8l22 12V16L18 28z"/><path d="M18 36l4 14h6l-3-12M48 24c3 2 3 14 0 16"/>',
  puzzle: '<path d="M14 14h12a5 5 0 1 1 10 0h12v12a5 5 0 1 0 0 10v12H36a5 5 0 1 0-10 0H14V36a5 5 0 1 1 0-10z"/>',
  atom: '<circle cx="32" cy="32" r="3"/><ellipse cx="32" cy="32" rx="22" ry="9"/><ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(60 32 32)"/><ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(120 32 32)"/>',
  microscope: '<path d="M24 10l10 6-8 14-10-6z"/><path d="M28 30l4 6M38 26a14 14 0 0 1-2 24M14 54h36M24 46h16"/>',
  dna: '<path d="M22 8c0 16 20 16 20 32s-20 12-20 16M42 8c0 16-20 16-20 32s20 12 20 16"/><path d="M25 16h14M27 24h10M27 40h10M25 48h14"/>',
  stethoscope: '<path d="M16 10v14a10 10 0 0 0 20 0V10"/><path d="M26 34v6a12 12 0 0 0 24 0v-4"/><circle cx="50" cy="31" r="5"/>',
  cross: '<path d="M26 10h12v16h16v12H38v16H26V38H10V26h16z"/>',
  brain: '<path d="M32 12c-4-4-12-2-12 4-6 0-9 7-5 11-4 4-2 11 4 12 0 6 8 9 13 5"/><path d="M32 12c4-4 12-2 12 4 6 0 9 7 5 11 4 4 2 11-4 12 0 6-8 9-13 5M32 12v40"/>',
  robot: '<rect x="14" y="20" width="36" height="28" rx="6"/><circle cx="25" cy="33" r="4"/><circle cx="39" cy="33" r="4"/><path d="M26 42h12M32 20v-8M14 32H8M50 32h6"/><circle cx="32" cy="10" r="2.5"/>',
  rocket: '<path d="M32 6c10 8 14 20 12 34H20C18 26 22 14 32 6z"/><circle cx="32" cy="22" r="5"/><path d="M20 40l-8 8 10-2M44 40l8 8-10-2M28 46l4 10 4-10"/>',
  shield: '<path d="M32 8l20 8v14c0 13-9 22-20 26-11-4-20-13-20-26V16z"/><path d="M24 32l6 6 12-12"/>',
  chip: '<rect x="18" y="18" width="28" height="28" rx="3"/><rect x="26" y="26" width="12" height="12"/><path d="M24 18v-8M32 18v-8M40 18v-8M24 46v8M32 46v8M40 46v8M18 24h-8M18 32h-8M18 40h-8M46 24h8M46 32h8M46 40h8"/>',
  turbine: '<path d="M32 30v26M24 56h16"/><circle cx="32" cy="26" r="3"/><path d="M32 23c-2-8-1-14 2-17M35 27c8 3 12 7 13 10M29 27c-6 6-11 7-14 6"/>',
  sun: '<circle cx="32" cy="32" r="10"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M15 49l6-6M43 21l6-6"/>',
  globe: '<circle cx="32" cy="32" r="22"/><path d="M10 32h44M32 10c-8 8-8 36 0 44M32 10c8 8 8 36 0 44"/>',
  chart: '<path d="M10 54h44"/><rect x="14" y="36" width="8" height="18"/><rect x="28" y="26" width="8" height="28"/><rect x="42" y="14" width="8" height="40"/>',
  trend: '<path d="M10 46l14-14 10 8 20-20"/><path d="M42 20h12v12"/>',
  coins: '<ellipse cx="26" cy="18" rx="14" ry="6"/><path d="M12 18v10c0 3 6 6 14 6s14-3 14-6V18"/><path d="M24 38c0 3 6 6 14 6s14-3 14-6V28c0-3-5-5-12-6M24 38v-4"/>',
  phone: '<rect x="20" y="8" width="24" height="48" rx="5"/><path d="M28 50h8M27 26l5 5 8-9"/>',
  bulb: '<path d="M24 40c-6-4-9-10-8-16a16 16 0 0 1 32 0c1 6-2 12-8 16v6H24z"/><path d="M26 52h12M28 58h8"/>',
  target: '<circle cx="30" cy="34" r="20"/><circle cx="30" cy="34" r="11"/><circle cx="30" cy="34" r="3"/><path d="M30 34l20-20M44 12h8v8"/>',
  scales: '<path d="M32 10v44M20 54h24M14 18h36M14 18l-8 16h16zM50 18l-8 16h16z"/>',
  columns: '<path d="M10 22 32 10l22 12zM14 26v20M24 26v20M40 26v20M50 26v20M8 50h48"/>',
  building: '<path d="M10 54V22l14-10 14 10v32M38 54V30h16v24M18 28h4M18 36h4M18 44h4M26 28h4M26 36h4M44 38h4M44 46h4M6 54h52"/>',
  pentool: '<path d="M32 8l14 26-14 22-14-22z"/><circle cx="32" cy="34" r="4"/><path d="M32 8v22"/>',
  clapper: '<rect x="10" y="26" width="44" height="26" rx="3"/><path d="M10 26l2-12 42-4 2 12M20 15l6 10M32 13l6 10M44 12l6 10"/>',
  people: '<circle cx="22" cy="22" r="7"/><circle cx="42" cy="22" r="7"/><path d="M8 50c0-9 6-15 14-15s14 6 14 15M28 50c0-9 6-15 14-15s14 6 14 15"/>',
  sprout: '<path d="M32 56V30M32 34c-12 0-18-8-18-18 12 0 18 8 18 18zM32 30c0-10 6-18 18-18 0 10-6 18-18 18zM14 56h36"/>',
  satellite: '<rect x="27" y="22" width="10" height="18" rx="2"/><rect x="5" y="25" width="17" height="12"/><rect x="42" y="25" width="17" height="12"/><path d="M22 31h5M37 31h5M32 40v6M25 52a10 10 0 0 1 14 0M13 25v12M51 25v12"/>',
  factory: '<path d="M8 54V30l12 8v-8l12 8v-8l12 8V16h8v38zM8 54h48"/><path d="M46 10c0-4 6-5 8-2 3-2 7 1 5 4"/>',
  hospital: '<rect x="12" y="18" width="40" height="36" rx="3"/><path d="M28 24h8v6h6v8h-6v6h-8v-6h-6v-8h6zM26 54v-6h12v6"/>',
  gradcap: '<path d="M6 26 32 14l26 12-26 12z"/><path d="M16 31v12c4 4 10 6 16 6s12-2 16-6V31M58 26v14"/>',
  drop: '<path d="M32 8C24 20 16 30 16 39a16 16 0 0 0 32 0c0-9-8-19-16-31z"/>',
  wave: '<path d="M6 38c6-6 10-6 16 0s10 6 16 0 10-6 16 0M6 48c6-6 10-6 16 0s10 6 16 0 10-6 16 0"/>',
  cloud: '<path d="M18 46a10 10 0 0 1 0-20 14 14 0 0 1 27-3 11 11 0 0 1 1 23z"/>',
  rain: '<path d="M18 36a10 10 0 0 1 0-20 14 14 0 0 1 27-3 11 11 0 0 1 1 23z"/><path d="M22 44l-3 8M32 44l-3 8M42 44l-3 8"/>',
  arm: '<path d="M10 54h20M20 54V44l12-16 14 6M46 34l6-4M46 34l6 4"/><circle cx="32" cy="28" r="4"/><circle cx="20" cy="44" r="4"/>',
  clipboard: '<rect x="14" y="12" width="36" height="44" rx="4"/><rect x="24" y="8" width="16" height="8" rx="2"/><path d="M22 28h20M22 36h20M22 44h12"/>',
  flag: '<path d="M6 54l18-26 10 14 8-10 16 22z"/><path d="M42 32V12l10 4-10 4"/>',
  pi: '<path d="M12 20h40M24 20v32M40 20v26c0 4 3 6 7 4"/>',
  speech: '<path d="M8 14h30v20H20l-8 7v-7H8z"/><path d="M42 26h14v18h-4v6l-7-6H30v-6"/>',
  runner: '<circle cx="38" cy="10" r="5"/><path d="M36 18l-8 14 10 6-4 16M28 32l-12 4M34 22l12 6M38 38l12 2"/>',
  star: '<path d="M32 8l7 15 16 2-12 11 3 16-14-8-14 8 3-16L9 25l16-2z"/>',
  compass: '<circle cx="32" cy="32" r="22"/><path d="M40 24l-5 11-11 5 5-11z"/>',
  mountain: '<path d="M4 54l18-28 10 14 8-10 20 24z"/>',
  calculator: '<rect x="16" y="8" width="32" height="48" rx="4"/><rect x="22" y="14" width="20" height="10"/><path d="M24 34h2M31 34h2M38 34h2M24 42h2M31 42h2M38 42h2M24 50h2M31 50h2M38 50h2"/>',
  hands: '<path d="M6 44c6 0 10-4 16-4h10a4 4 0 0 1 0 8H22M32 48l14-8a4 4 0 0 1 6 5L36 56H6"/><path d="M36 30s-10-5-10-12a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 7-10 12-10 12z"/>',
  link: '<path d="M27 37l10-10M22 30l-6 6a8 8 0 0 0 12 12l6-6M42 34l6-6a8 8 0 0 0-12-12l-6 6"/>',
  eye: '<path d="M6 32s10-16 26-16 26 16 26 16-10 16-26 16S6 32 6 32z"/><circle cx="32" cy="32" r="7"/>',
  clock: '<circle cx="32" cy="32" r="22"/><path d="M32 18v14l10 6"/>',
  bag: '<rect x="12" y="20" width="40" height="32" rx="5"/><path d="M24 20v-4a8 8 0 0 1 16 0v4M12 32h40"/>',
  road: '<path d="M22 56 28 8M42 56 36 8M32 14v6M32 28v6M32 42v6"/>',
  sign: '<path d="M32 56V8M32 12h18l6 6-6 6H32M32 30H14l-6 6 6 6h18"/>',
};

// Colour pairs for the background, by group.
const P = {
  tech: ["#364FC7", "#4DABF7"], life: ["#087F5B", "#63E6BE"], green: ["#2B8A3E", "#A9E34B"], business: ["#D9480F", "#FFC078"],
  money: ["#E67700", "#FFE066"], society: ["#A61E4D", "#FAA2C1"], arts: ["#6741D9", "#D0BFFF"], media: ["#862E9C", "#E599F7"],
  sky: ["#1864AB", "#99E9F2"], sport: ["#C92A2A", "#FFA8A8"], slate: ["#343A40", "#ADB5BD"], earth: ["#5C940D", "#FFD43B"],
};

// key: [palette, main drawing, small drawing, small drawing]
const CARDS = {
  // Discover: hobbies (Q01)
  "hobby-coding": ["tech", "code", "chip", "bulb"], "hobby-gaming": ["arts", "gamepad", "star", "puzzle"], "hobby-sports": ["sport", "ball", "runner", "flag"],
  "hobby-dance": ["media", "dance", "music", "star"], "hobby-music": ["media", "music", "speech", "star"], "hobby-writing": ["arts", "pen", "book", "speech"],
  "hobby-photography": ["arts", "camera", "clapper", "sun"], "hobby-drawing": ["arts", "palette", "pentool", "pen"], "hobby-building": ["tech", "wrench", "gear", "building"],
  "hobby-experiments": ["sky", "flask", "atom", "magnifier"], "hobby-nature": ["life", "leaf", "tree", "sun"], "hobby-reading": ["slate", "book", "magnifier", "bulb"],
  "hobby-helping": ["society", "hands", "heart", "people"], "hobby-selling": ["money", "shop", "coins", "trend"], "hobby-debating": ["business", "megaphone", "scales", "speech"],
  "hobby-rest": ["slate", "phone", "cloud", "clock"],
  // Discover: things to try (Q02)
  "act-making": ["tech", "wrench", "gear", "building"], "act-computing": ["tech", "code", "phone", "chip"], "act-puzzles": ["sky", "puzzle", "pi", "calculator"],
  "act-experiments": ["sky", "flask", "atom", "sun"], "act-nature": ["life", "leaf", "tree", "drop"], "act-health": ["life", "cross", "heart", "stethoscope"],
  "act-design": ["arts", "pentool", "palette", "building"], "act-stories": ["media", "clapper", "pen", "speech"], "act-people": ["society", "people", "speech", "heart"],
  "act-debate": ["business", "scales", "megaphone", "speech"], "act-money": ["money", "coins", "shop", "chart"], "act-organising": ["business", "clipboard", "people", "flag"],
  "act-sport": ["sport", "runner", "ball", "flag"],
  // Get inspired: what inspires them
  "motive-expertise": ["sky", "gradcap", "book", "star"], "motive-problems": ["tech", "puzzle", "bulb", "gear"], "motive-enterprise": ["money", "trend", "rocket", "coins"],
  "motive-society": ["society", "hands", "people", "heart"], "motive-innovation": ["arts", "bulb", "star", "rocket"], "motive-leadership": ["business", "flag", "people", "star"],
  "motive-journey": ["green", "road", "mountain", "star"],
  // Imagine: fields
  "field-ai": ["tech", "brain", "chip", "code"], "field-robotics": ["tech", "robot", "gear", "arm"], "field-space": ["sky", "rocket", "satellite", "star"],
  "field-cybersecurity": ["slate", "shield", "code", "eye"], "field-electronics": ["tech", "chip", "bulb", "phone"], "field-sustainable-engineering": ["green", "turbine", "sun", "leaf"],
  "field-biotechnology": ["life", "dna", "flask", "leaf"], "field-medical-research": ["life", "microscope", "cross", "flask"], "field-genetics": ["life", "dna", "magnifier", "people"],
  "field-health-tech": ["life", "stethoscope", "phone", "heart"], "field-neuroscience": ["society", "brain", "eye", "bulb"], "field-environmental-science": ["green", "globe", "leaf", "drop"],
  "field-entrepreneurship": ["money", "rocket", "bulb", "trend"], "field-fintech": ["money", "phone", "coins", "shield"], "field-finance": ["money", "trend", "coins", "chart"],
  "field-marketing": ["business", "target", "megaphone", "star"], "field-business-analytics": ["business", "chart", "magnifier", "trend"], "field-economics": ["money", "globe", "chart", "coins"],
  "field-psychology": ["society", "brain", "people", "heart"], "field-architecture": ["arts", "building", "pentool", "sun"], "field-design": ["arts", "pentool", "palette", "eye"],
  "field-law": ["slate", "scales", "book", "columns"], "field-media": ["media", "clapper", "camera", "speech"], "field-public-policy": ["slate", "columns", "people", "clipboard"],
  "field-social-innovation": ["society", "hands", "bulb", "globe"],
  // Decide: challenges (2:1)
  "scenario-school-fair": ["business", "shop", "people", "megaphone"], "scenario-hospital-ai": ["life", "hospital", "brain", "people"], "scenario-pollution": ["slate", "factory", "cloud", "people"],
  "scenario-startup": ["money", "rocket", "bulb", "people"], "scenario-robot": ["tech", "arm", "gear", "magnifier"], "scenario-reading": ["arts", "book", "gradcap", "people"],
  "scenario-farming": ["earth", "sprout", "rain", "sun"], "scenario-satellite": ["sky", "satellite", "globe", "wave"], "scenario-wellbeing": ["society", "heart", "people", "clock"],
  "scenario-loans": ["money", "shop", "coins", "phone"], "scenario-lake": ["life", "wave", "drop", "hands"], "scenario-animation": ["media", "clapper", "star", "globe"],
  // Explore: subjects (Q03, Q04) and combinations (Q14)
  "subject-maths": ["sky", "pi", "puzzle", "calculator"], "subject-physical-science": ["tech", "atom", "flask", "bulb"], "subject-biology": ["life", "dna", "leaf", "heart"],
  "subject-computers": ["tech", "code", "chip", "phone"], "subject-social-science": ["slate", "columns", "globe", "people"], "subject-economics": ["money", "chart", "coins", "shop"],
  "subject-languages": ["media", "speech", "book", "pen"], "subject-arts": ["arts", "palette", "music", "pentool"], "subject-pe": ["sport", "runner", "ball", "heart"],
  "combo-pcm": ["tech", "atom", "pi", "gear"], "combo-pcb": ["life", "dna", "flask", "heart"], "combo-pcmb": ["sky", "atom", "dna", "pi"],
  "combo-commerce": ["money", "chart", "coins", "shop"], "combo-arts": ["arts", "columns", "palette", "speech"],
  // Envision: areas of work (Q09) and what makes work worthwhile (Q08)
  "area-engineering": ["tech", "gear", "building", "wrench"], "area-tech_data": ["tech", "code", "chart", "chip"], "area-natural_sci": ["green", "leaf", "microscope", "globe"],
  "area-health": ["life", "stethoscope", "cross", "heart"], "area-design": ["arts", "pentool", "palette", "building"], "area-media": ["media", "clapper", "pen", "camera"],
  "area-business": ["business", "trend", "people", "bulb"], "area-finance": ["money", "coins", "chart", "trend"], "area-humanities": ["society", "gradcap", "people", "hands"],
  "area-law_policy": ["slate", "scales", "columns", "book"], "area-skilled": ["earth", "wrench", "gear", "hands"], "area-sport": ["sport", "runner", "ball", "flag"],
  "worth-help_others": ["society", "hands", "heart", "people"], "worth-create": ["arts", "bulb", "palette", "star"], "worth-understand": ["sky", "magnifier", "atom", "book"],
  "worth-make_things_work": ["tech", "wrench", "gear", "bulb"], "worth-independence": ["green", "compass", "road", "flag"], "worth-society": ["slate", "scales", "people", "columns"],
  "worth-challenge": ["sport", "mountain", "flag", "star"], "worth-income": ["money", "coins", "bag", "trend"],
  // The six sections (2:1)
  "section-discover": ["arts", "compass", "star", "heart"], "section-inspired": ["society", "star", "people", "bulb"], "section-imagine": ["sky", "rocket", "bulb", "globe"],
  "section-decide": ["business", "puzzle", "sign", "people"], "section-explore": ["life", "book", "atom", "palette"], "section-envision": ["green", "mountain", "flag", "sun"],
};
const WIDE = (key) => key.startsWith("scenario-") || key.startsWith("section-");

const draw = (glyph, x, y, size, width, opacity = 1) =>
  `<g transform="translate(${x} ${y}) scale(${size / 64})" stroke-width="${(width * 64) / size}" opacity="${opacity}">${G[glyph]}</g>`;

function svg(key, [palette, main, a, b]) {
  for (const g of [main, a, b]) if (!G[g]) throw new Error(`${key}: no drawing called ${g}`);
  const [from, to] = P[palette];
  const [w, h] = WIDE(key) ? [640, 320] : [320, 200];
  const id = `g-${key}`;
  const big = WIDE(key) ? 190 : 116;
  const small = WIDE(key) ? 96 : 50;
  const parts = WIDE(key)
    ? [draw(a, 70, 140, small, 3, 0.8), draw(main, w / 2 - big / 2, 64, big, 3.6), draw(b, w - 70 - small, 140, small, 3, 0.8)]
    : [draw(main, w - big - 34, (h - big) / 2 + 4, big, 3.2), draw(a, 26, 26, small, 2.6, 0.7), draw(b, 70, 116, small * 0.8, 2.4, 0.5)];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">`
    + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#${id})"/>`
    + `<circle cx="${w * 0.82}" cy="${h * 0.18}" r="${h * 0.55}" fill="#fff" opacity="0.10"/>`
    + `<circle cx="${w * 0.1}" cy="${h * 0.95}" r="${h * 0.42}" fill="#fff" opacity="0.08"/>`
    + `<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${parts.join("")}</g></svg>\n`;
}

mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(OUT)) if (name.endsWith(".svg")) rmSync(new URL(name, OUT));
for (const [key, spec] of Object.entries(CARDS)) writeFileSync(new URL(`${key}.svg`, OUT), svg(key, spec));
console.log(`Wrote ${Object.keys(CARDS).length} pictures to public/assets/cards/`);

export const ART_KEYS = Object.keys(CARDS);
