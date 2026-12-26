// Where each picture on the conversation cards comes from. The page reads this file; the engine
// never does. So a picture that changes, loads slowly or fails to load cannot change a question,
// an answer, a score or a recommendation: cards name an `art` key (public/engine/journey.mjs) and
// this file turns the key into a local file.
//
// Every file is local (public/assets/). The illustrations are original, built by
// scripts/build-card-art.mjs. The photographs are of real people, used under the licences in
// public/assets/CREDITS.md, cropped and resized. Never replace one with an AI-generated portrait.

/** The illustration for an art key, or null. Its label is printed next to it, so its alt text is empty. */
export function cardArt(key) {
  return typeof key === "string" && /^[a-z0-9_-]+$/.test(key) ? `assets/cards/${key}.svg` : null;
}

// Short descriptions for the challenge pictures, which sit above a story rather than a label.
export const SCENE_ALT = Object.freeze({
  "scenario-school-fair": "Illustration of a school stall with a few visitors",
  "scenario-hospital-ai": "Illustration of a hospital, an AI system and patients",
  "scenario-pollution": "Illustration of a factory, smoke and people in a city",
  "scenario-startup": "Illustration of a rocket, an idea and a small team",
  "scenario-robot": "Illustration of a robot arm, a gear and a magnifying glass",
  "scenario-reading": "Illustration of a book, a graduation cap and children",
  "scenario-farming": "Illustration of a young crop, rain clouds and the sun",
  "scenario-satellite": "Illustration of a satellite above the Earth and the sea",
  "scenario-wellbeing": "Illustration of a heart, a clock and a group of students",
  "scenario-loans": "Illustration of a small shop, coins and a phone",
  "scenario-lake": "Illustration of a lake, a water drop and caring hands",
  "scenario-animation": "Illustration of a film clapperboard, a star and the globe",
});

// Photographs of the people on the "Get inspired" cards. `photo: null` means no photograph
// with a licence we could check was found: the card shows the person's initials instead.
export const PEOPLE = Object.freeze({
  sundar_pichai: { photo: "assets/people/sundar-pichai.jpg", credit: "Photo: Lukasz Kobus, European Commission. CC BY 4.0" },
  satya_nadella: { photo: "assets/people/satya-nadella.jpg", credit: "Photo: Brian Smale and Microsoft. CC BY-SA 4.0" },
  ashneer_grover: { photo: null, credit: "" },
  apj_abdul_kalam: { photo: "assets/people/apj-abdul-kalam.jpg", credit: "Photo: Government of India. GODL-India" },
  kiran_mazumdar_shaw: { photo: "assets/people/kiran-mazumdar-shaw.jpg", credit: "Photo: Sofia Negron, Science History Institute. CC BY-SA 3.0" },
  devi_shetty: { photo: "assets/people/devi-shetty.jpg", credit: "Photo: Financial Times. CC BY 2.0" },
});
