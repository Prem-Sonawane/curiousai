// The six-section discovery journey (public/engine/journey.mjs, journey-evidence.mjs).
// Synthetic students only: nothing here has been checked with real students.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createInterview, MAX_TOTAL } from "../../public/engine/interview.mjs";
import { CORE_QUESTIONS } from "../../public/engine/questions.mjs";
import {
  COMBINATION_CARDS, FIELDS, FIELD_GROUPS, HOBBIES, HOBBY_NONE, JOURNEY_ORDER, LENS_IDS, MAX_FIELDS, MAX_HOBBIES, MOTIVATION_CARDS,
  PERSONALITIES, SCENARIOS, SECTIONS, SECTION_IDS, STREAM_REASON_CARDS, SUBJECT_CARDS, chooseScenario, hobbyAnswer, readExtras, readFieldsAnswer, readScenarioAnswer,
} from "../../public/engine/journey.mjs";
import { buildEvidenceLayer, fieldsFromText, scenarioFromText } from "../../public/engine/journey-evidence.mjs";
import { FIGURES, QUALITIES } from "../../public/engine/aspirations.mjs";
import { STREAM_REASONS } from "../../public/engine/discovery.mjs";
import { answerFingerprint } from "../../public/engine/profile.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { decideStream } from "../../public/engine/stream-decision.mjs";
import { cardArt, PEOPLE } from "../../public/visuals/manifest.mjs";
import { STUDENTS } from "./students.mjs";

const UNSURE = { selected: { unsure: true } };
const pick = (selected, text = "") => ({ selected, text });
const journey = (value) => ({ journey: value });
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** Runs an interview. `plan` maps a question ID to an answer, or to a function of the question. */
function run(plan = {}, sessionId = "j") {
  const interview = createInterview({ sessionId });
  const sections = [];
  for (let i = 0; interview.current(); i++) {
    assert.ok(i < 30, "the interview never ended");
    const q = interview.current();
    sections.push(interview.progress().section);
    const answer = typeof plan[q.id] === "function" ? plan[q.id](q) : plan[q.id] ?? UNSURE;
    const r = interview.answer(answer);
    if (r.type !== "accepted") assert.equal(interview.answer(UNSURE).type, "accepted", q.id);
  }
  const result = interview.result();
  return { ...result, interview, ids: interview.askedIds(), sections, d: result.profile.discovery };
}
const decision = (r, picks = []) => decideStream(r.profile, { ruledOut: r.ruledOut, picks });

// ---- Structure ----

test("six sections, in order, and every planned step belongs to one", () => {
  assert.deepEqual(SECTION_IDS, ["discover", "inspired", "imagine", "decide", "explore", "envision"]);
  for (const s of SECTIONS) assert.ok(s.title && s.tagline && s.intro.length > 40, s.id);
  for (const id of CORE_QUESTIONS.map((q) => q.id)) assert.ok(JOURNEY_ORDER.includes(id), `${id} is not in the journey`);
  assert.ok(JOURNEY_ORDER.includes("PROBE") && JOURNEY_ORDER.includes("JX-FIELDS") && JOURNEY_ORDER.includes("JX-SCENARIO"));
  // The probe stays after Q09, where it was before, so it is chosen from the same scored evidence.
  assert.ok(JOURNEY_ORDER.indexOf("PROBE") > JOURNEY_ORDER.indexOf("Q09"));
});

test("every student moves through all six sections in order, never back", () => {
  for (const [name, plan] of [["unsure", {}], ...Object.entries(STUDENTS).map(([n, s]) => [n, s.script])]) {
    const r = run(plan);
    assert.deepEqual([...new Set(r.sections)], SECTION_IDS, name);
    const order = r.sections.map((s) => SECTION_IDS.indexOf(s));
    for (let i = 1; i < order.length; i++) assert.ok(order[i] >= order[i - 1], `${name}: went back at ${r.ids[i]}`);
  }
});

test("about 16 to 20 questions, never more than 20, with no question repeated", () => {
  const lengths = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const texts = ["", "not sure", "I love coding", "my parents want PCM", "drawing and business", "I want commerce", "doctor", "idk"];
  for (let i = 0; i < 1500; i++) {
    const interview = createInterview({ sessionId: `r${i}` });
    while (interview.current()) {
      const q = interview.current();
      const selected = {};
      for (const part of q.parts) if (rnd() < 0.7) selected[part.key] = part.options.filter(() => rnd() < 0.3).map((o) => o.id);
      const extra = q.id === "JX-FIELDS" ? { journey: { fields: FIELDS.filter(() => rnd() < 0.1).map((f) => f.id), lenses: {} } }
        : q.id === "JX-SCENARIO" ? { journey: { choices: [{ scenarioId: q.scenarioId, approach: "x" }] } } : {};
      const r = interview.answer({ selected, text: texts[Math.floor(rnd() * texts.length)], ...extra });
      if (r.type === "empty") interview.answer(UNSURE);
    }
    const ids = interview.askedIds();
    assert.ok(ids.length <= MAX_TOTAL, `${ids.length}`);
    assert.equal(new Set(ids).size, ids.length, `repeated: ${ids}`);
    lengths.push(ids.length);
  }
  const mean = lengths.reduce((a, b) => a + b) / lengths.length;
  assert.ok(Math.min(...lengths) >= 15 && mean >= 16 && mean <= 20, `lengths ${Math.min(...lengths)} to ${Math.max(...lengths)}, mean ${mean}`);
});

// ---- Choosing ----

test("several cards can be chosen, up to each limit, and tampered choices are dropped", () => {
  assert.deepEqual(hobbyAnswer(["coding", "gaming", "music"]), { pick: ["screen", "stories"], hobbies: ["coding", "gaming", "music"], words: "" });
  assert.equal(hobbyAnswer(["coding", "gaming", "music", "dance", "nature"]).hobbies.length, MAX_HOBBIES);
  assert.deepEqual(hobbyAnswer(["reading"]), { pick: [], hobbies: ["reading"], words: "reading books and finding out about things" });
  assert.deepEqual(hobbyAnswer(["coding", "rest"]), { pick: ["rest"], hobbies: [], words: "" });
  assert.deepEqual(hobbyAnswer(["recommend_pcm", "__proto__"]).hobbies, []);
  const f = readFieldsAnswer({ fields: ["ai", "ai", "law", "fintech", "space", "hack"], lenses: { ai: "domain", law: "x", fintech: "technology" }, depth: { fintech: "code", ai: "maths" } });
  assert.deepEqual(f, { fields: ["ai", "law", "fintech"], lenses: { ai: "domain", fintech: "technology" }, depth: { fintech: "code" } });
  assert.equal(readFieldsAnswer({ fields: FIELDS.map((x) => x.id) }).fields.length, MAX_FIELDS);
  const allowed = ["startup", "lake"];
  assert.deepEqual(readScenarioAnswer({ choices: [{ scenarioId: "startup", approach: "brand", reason: "enjoy" }, { scenarioId: "robot", approach: "trace" }, { scenarioId: "lake", approach: "nope" }] }, allowed),
    [{ scenarioId: "startup", approach: "brand", reason: "enjoy" }]);
  assert.deepEqual(readExtras("Q03", { learning: ["reading", "making", "problems"], difficulty: "persist" }), { learning: ["reading", "making"] });
  assert.deepEqual(readExtras("Q04", { difficulty: "persist", learning: ["reading"] }), { difficulty: "persist" });
  assert.deepEqual(readExtras("Q14", { combinations: { PCM: "explore", ARTS: "hate", XYZ: "explore" } }), { combinations: { PCM: "explore" } });
  assert.deepEqual(readExtras("Q02", { learning: ["reading"], hobbies: ["coding"] }), {});
});

test("the first choices count when more are tapped than an answer key allows", () => {
  const r = run({ Q01: pick({ pick: ["news", "screen", "make"] }) });
  assert.deepEqual(r.interview.answers().find((a) => a.questionId === "Q01").options.map((o) => o.id), ["news", "screen"]);
});

test("'none', 'I don't know these people' and 'not sure' are always accepted", () => {
  const r = run({
    Q01: pick({ pick: ["rest"] }), Q12: pick({ people: ["dont_know"] }), "JX-FIELDS": UNSURE, "JX-SCENARIO": UNSURE,
    Q13: pick({ want: ["UNDECIDED"], family: ["NONE"] }),
  });
  assert.ok(!r.ids.includes("FU-ASPIRE"), "nobody chosen, so nothing to ask about");
  assert.deepEqual(r.profile.aspirations, []);
  assert.equal(r.d.stream.status, "undecided");
  assert.deepEqual(r.d.journey.unsure, ["JX-FIELDS", "JX-SCENARIO"]);
  assert.equal(r.profile.interviewStatus, "complete");
});

test("choosing people from the cards leads to the seven reasons and a question about similar work", () => {
  const interview = createInterview({ sessionId: "p" });
  while (interview.current().id !== "Q12") interview.answer(UNSURE);
  interview.answer(pick({ people: ["sundar_pichai", "kiran_mazumdar_shaw"] }));
  const q = interview.current();
  assert.equal(q.id, "FU-ASPIRE");
  assert.equal(q.text, "What inspires you most about Sundar Pichai and Kiran Mazumdar-Shaw, and would you like to do something similar one day?");
  assert.deepEqual(q.parts.find((p) => p.key === "admire").options.map((o) => o.id), MOTIVATION_CARDS.map((m) => m.quality));
  interview.answer(pick({ admire: ["contribution", "overcoming"], similar: ["no"] }));
  const people = interview.result().profile.aspirations;
  assert.deepEqual(people.map((a) => [a.figureId, a.qualities, a.similarWork]), [
    ["sundar_pichai", ["contribution", "overcoming"], "no"], ["kiran_mazumdar_shaw", ["contribution", "overcoming"], "no"]]);
});

test("a challenge is chosen from what the student said, and open challenges are used otherwise", () => {
  const scenario = (plan) => { let seen; run({ ...plan, "JX-SCENARIO": (q) => { seen = [q.scenarioId, q.secondScenarioId]; return UNSURE; } }); return seen; };
  assert.equal(scenario({ "JX-FIELDS": journey({ fields: ["ai"], lenses: { ai: "domain" } }) })[0], "hospital_ai"); // AI used in medicine
  assert.equal(scenario({ "JX-FIELDS": journey({ fields: ["ai"], lenses: { ai: "creative" } }) })[0], "animation"); // AI in creative work
  assert.equal(scenario({ "JX-FIELDS": journey({ fields: ["robotics"], lenses: { robotics: "technology" } }) })[0], "robot");
  assert.equal(scenario({ "JX-FIELDS": journey({ fields: ["fintech"], lenses: { fintech: "domain" } }) })[0], "loans");
  assert.ok(["wellbeing", "reading"].includes(scenario({ "JX-FIELDS": journey({ fields: ["psychology"], lenses: { psychology: "domain" } }) })[0])); // both are about people
  const [first, second] = scenario({});
  assert.ok(["startup", "pollution", "reading", "animation", "wellbeing", "lake"].includes(first) && second && second !== first);
  // Ties are settled by the answers, not by the order of the list.
  const seen = new Set(Array.from({ length: 40 }, (_, i) => chooseScenario({}, `seed${i}`)));
  assert.ok(seen.size >= 4, `${[...seen]}`);
});

test("typed answers on journey questions are read for the fields and approach they name", () => {
  assert.deepEqual(fieldsFromText("I like robots and AI because they could help doctors in hospitals"), [{ fieldId: "ai", lens: "domain" }, { fieldId: "robotics", lens: "domain" }]);
  assert.deepEqual(fieldsFromText("not sure"), []);
  assert.equal(scenarioFromText("hospital_ai", "I would investigate the medical problem and talk to patients about their conditions"), "medical");
  assert.equal(scenarioFromText("startup", "maybe"), null);
  const r = run({ "JX-FIELDS": { text: "space and rockets, I want to build them" } });
  assert.deepEqual(r.d.journey.fields, [{ fieldId: "space", lens: "technology", depth: null, from: "words" }]);
});

// ---- Content: balanced, accurate in form, and never steering ----

const STEERING = /\b(PCM|PCB|JEE|NEET|stream|salary|salaries|lakh|crore|guarantee\w*|best career|highest paid|coaching|admission)\b/i;

test("no card names a stream, an exam, pay or a promise", () => {
  const text = JSON.stringify([HOBBIES, FIELDS, SCENARIOS, PERSONALITIES, MOTIVATION_CARDS, SUBJECT_CARDS, SECTIONS, STREAM_REASON_CARDS]);
  assert.doesNotMatch(text, STEERING);
});

test("the four kinds of field are equally represented, and each field has all its parts", () => {
  for (const g of FIELD_GROUPS) {
    const n = FIELDS.filter((f) => f.group === g.id).length;
    assert.ok(n >= 6 && n <= 7, `${g.id}: ${n}`);
  }
  for (const f of FIELDS) {
    for (const key of ["label", "about", "example", "problems", "art"]) assert.ok(f[key], `${f.id}.${key}`);
    assert.deepEqual(Object.keys(f.lenses).sort(), [...LENS_IDS].sort(), f.id);
    // A field is never only about technology: its lenses point to at least three themes.
    assert.ok(new Set(Object.values(f.lenses).map((l) => l.theme)).size >= 3, f.id);
  }
});

test("every challenge has a technical or scientific, an organising, and a people, creative or policy way in", () => {
  for (const s of SCENARIOS) {
    const styles = new Set(s.approaches.map((a) => a.style));
    assert.ok(s.approaches.length >= 4 && s.approaches.length <= 6, s.id);
    assert.ok(styles.has("technical") || styles.has("scientific"), s.id);
    assert.ok(styles.has("organising"), `${s.id} has no business or organising option`);
    assert.ok(["people", "creative", "policy"].some((x) => styles.has(x)), `${s.id} has no people or creative option`);
    assert.equal(s.story.match(/\?/g)?.length, 1, s.id);
  }
  assert.ok(SCENARIOS.length >= 11);
  // Healthcare and engineering are not the only settings.
  const themes = new Set(SCENARIOS.flatMap((s) => s.themes));
  for (const t of ["business", "finance", "education", "environment", "creative", "agriculture", "space", "society"]) assert.ok(themes.has(t), t);
});

test("hobbies span every Q01 option, and none favours a stream", () => {
  const q01 = CORE_QUESTIONS.find((q) => q.id === "Q01").parts[0].options.map((o) => o.id);
  const used = new Set([...HOBBIES.map((h) => h.option).filter(Boolean), HOBBY_NONE.option]);
  assert.deepEqual([...used].sort(), [...q01].sort());
  for (const h of HOBBIES) if (h.option) assert.ok(q01.includes(h.option), h.id);
  assert.ok(HOBBIES.length >= 12);
});

test("the six people are real figures with checked facts, a role and what they are known for", () => {
  assert.deepEqual(PERSONALITIES.map((p) => p.name), ["Sundar Pichai", "Satya Nadella", "Ashneer Grover", "Dr. A. P. J. Abdul Kalam", "Kiran Mazumdar-Shaw", "Dr. Devi Shetty"]);
  for (const p of PERSONALITIES) {
    assert.ok(FIGURES[p.figureId], p.id);
    assert.ok(p.bio.length > 40 && p.bio.length < 220 && p.knownFor.length > 30 && p.role, p.id);
  }
  for (const m of MOTIVATION_CARDS) assert.ok(QUALITIES[m.quality], m.quality);
  // The reasons offered for them never point to a field of work.
  for (const id of ["expertise", "problem_solving", "contribution"]) assert.deepEqual(QUALITIES[id].areas, {});
  for (const id of Object.keys(STREAM_REASON_CARDS)) assert.ok(STREAM_REASONS[id], id);
});

// ---- Pictures ----

test("every card has a local picture, and people without a licensed photo show initials", () => {
  const files = new Set(readdirSync(new URL("../../public/assets/cards/", import.meta.url)));
  const keys = [
    ...HOBBIES.map((h) => h.art), ...FIELDS.map((f) => f.art), ...SCENARIOS.map((s) => s.art), ...MOTIVATION_CARDS.map((m) => m.art),
    ...Object.values(SUBJECT_CARDS).map((s) => s.art), ...COMBINATION_CARDS.map((c) => c.art), ...SECTION_IDS.map((id) => `section-${id}`),
    "scenario-school-fair", ...Object.keys(STUDENT_AREAS).map((id) => `area-${id}`), ...WORTH.map((id) => `worth-${id}`),
  ];
  for (const key of keys) assert.ok(files.has(`${key}.svg`), `missing picture: ${key}`);
  for (const p of PERSONALITIES) {
    const info = PEOPLE[p.id];
    assert.ok(info, p.id);
    if (info.photo) {
      assert.ok(existsSync(new URL(`../../public/${info.photo}`, import.meta.url)), info.photo);
      assert.match(info.credit, /^Photo: .+\. (CC BY(-SA)? [\d.]+|GODL-India)$/, p.id);
    }
  }
  assert.equal(PEOPLE.ashneer_grover.photo, null); // no photograph with a checked licence
  const credits = read("../../public/assets/CREDITS.md");
  for (const p of PERSONALITIES.filter((x) => PEOPLE[x.id].photo)) assert.ok(credits.includes(PEOPLE[p.id].photo.split("/").pop()), p.id);
  assert.equal(cardArt("../secret"), null);
  assert.equal(cardArt("hobby-coding"), "assets/cards/hobby-coding.svg");
  // Pictures are original line drawings: no embedded images, links or scripts.
  for (const name of files) assert.doesNotMatch(read(`../../public/assets/cards/${name}`).replace('xmlns="http://www.w3.org/2000/svg"', ""), /<image|<script|href|https?:|on\w+=/i, name);
});
const STUDENT_AREAS = { engineering: 1, tech_data: 1, natural_sci: 1, health: 1, design: 1, media: 1, business: 1, finance: 1, humanities: 1, law_policy: 1, skilled: 1, sport: 1 };
const WORTH = ["help_others", "create", "understand", "make_things_work", "independence", "society", "challenge", "income"];

test("the engine never reads a picture: no engine file names an image, an asset or the picture list", () => {
  for (const name of readdirSync(new URL("../../public/engine/", import.meta.url))) {
    const code = read(`../../public/engine/${name}`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); // comments may mention them
    assert.doesNotMatch(code, /visuals\/|assets\/|\.svg\b|\.jpe?g\b|\.png\b|<img/i, name);
  }
});

// ---- Protecting the engine ----

const scoresOf = (r) => JSON.stringify({ streams: scoreStreams(r.profile), clusters: scoreClusters(r.profile), evidence: r.profile.evidence, fingerprint: answerFingerprint(r.profile) });

test("choosing any person, for any reason, never changes evidence, scores or the stream decision", () => {
  for (const [name, { script }] of Object.entries(STUDENTS)) {
    const base = run({ ...script, Q12: pick({ who: ["nobody"] }) });
    for (const p of PERSONALITIES) {
      for (const similar of ["yes", "no"]) {
        const r = run({ ...script, Q12: pick({ people: [p.id] }), "FU-ASPIRE": pick({ admire: ["contribution", "expertise"], similar: [similar] }) });
        assert.equal(scoresOf(r), scoresOf(base), `${name} ${p.id} ${similar}`);
        assert.equal(decision(r).primary, decision(base).primary, `${name} ${p.id} ${similar}`);
      }
    }
  }
});

test("journey answers never change evidence, scores, the fingerprint or the stream decision", () => {
  const busy = {
    "JX-FIELDS": journey({ fields: ["ai", "biotechnology", "law"], lenses: { ai: "domain", law: "business" }, depth: {} }),
    "JX-SCENARIO": (q) => journey({ choices: [{ scenarioId: q.scenarioId, approach: SCENARIOS.find((s) => s.id === q.scenarioId).approaches[0].id, reason: "enjoy" }] }),
  };
  for (const [name, { script }] of Object.entries(STUDENTS)) {
    const quiet = run(script);
    const withJourney = run({
      ...script, ...busy,
      Q03: { ...script.Q03, journey: { learning: ["experiments", "reading"] } },
      Q04: { ...script.Q04, journey: { difficulty: "lose_confidence" } },
      Q14: journey({ combinations: { PCM: "explore", PCB: "explore", COMMERCE: "not_for_me", ARTS: "not_for_me" } }),
    });
    assert.equal(scoresOf(withJourney), scoresOf(quiet), name);
    assert.equal(decision(withJourney).primary, decision(quiet).primary, name);
    assert.ok(withJourney.d.journey.fields.length === 3 && withJourney.d.journey.learning.length === 2, name);
    // Journey answers stay out of everything the stream decision reads.
    for (const key of ["tasks", "subjects", "stream", "future", "experiments", "goal"]) assert.deepEqual(withJourney.d[key], quiet.d[key], `${name}: ${key}`);
  }
});

test("a journey answer sent with a scored question adds nothing to the answer key", () => {
  const plain = run({ ...STUDENTS.design.script });
  const extra = run({ ...STUDENTS.design.script, Q02: { ...STUDENTS.design.script.Q02, journey: { fields: ["ai"], hobbies: ["coding"], learning: ["reading"] } } });
  assert.equal(scoresOf(extra), scoresOf(plain));
  assert.deepEqual(extra.d.journey.fields, []);
});

test("an AI reading cannot answer a journey question or change a score through one", () => {
  const interview = createInterview({ sessionId: "ai" });
  while (interview.current().id !== "JX-FIELDS") interview.answer(UNSURE);
  const before = JSON.stringify(interview.result().profile.evidence);
  interview.answer({ text: "not sure", interpretation: { quality: "useful", concern: false, evidence: [{ group: "interest", trait: "computing", polarity: "positive", certainty: "clear", owner: "student", quote: "not sure" }] } });
  assert.equal(JSON.stringify(interview.result().profile.evidence), before);
});

// ---- Ten synthetic students, from different directions ----

const card = (fields, lenses, approach) => ({
  "JX-FIELDS": journey({ fields, lenses }),
  "JX-SCENARIO": (q) => {
    const s = SCENARIOS.find((x) => x.id === q.scenarioId);
    return journey({ choices: [{ scenarioId: s.id, approach: (s.approaches.find((a) => a.style === approach) ?? s.approaches[0]).id, reason: "enjoy" }] });
  },
});
const PROFILES = {
  engineeringRobotics: { script: { ...STUDENTS.pcm.script, Q01: pick({ pick: ["make", "screen"] }), ...card(["robotics", "electronics"], { robotics: "technology" }, "technical") }, stream: "PCM" },
  medicineHealthcare: { script: { ...STUDENTS.health.script, Q12: pick({ people: ["devi_shetty"] }), ...card(["medical_research"], { medical_research: "domain" }, "scientific") }, stream: "PCB" },
  entrepreneurFinance: { script: { ...STUDENTS.business.script, Q12: pick({ people: ["ashneer_grover"] }), ...card(["entrepreneurship", "finance"], { finance: "domain" }, "organising") }, stream: "COMMERCE" },
  artsDesign: { script: { ...STUDENTS.design.script, ...card(["design", "architecture"], { design: "creative" }, "creative") }, stream: "ARTS" },
  psychologySociety: {
    script: {
      Q01: pick({ pick: ["people", "news"] }), Q02: pick({ try: ["people_society", "debate_fairness"], skip: ["making_fixing"] }),
      Q03: pick({ like: ["social_science", "languages"], dislike: ["physical_science"] }), Q04: pick({ comfortable: ["social_science", "languages"] }),
      Q05: pick({ pick: ["friend", "spoke"] }), Q06: pick({ pick: ["ask"] }), Q07: pick({ people: ["a"] }), Q08: pick({ pick: ["help_others", "society"] }),
      Q09: pick({ area: ["humanities", "law_policy"] }), "Q10-HUM": pick({ pick: ["people"] }), Q11: pick({ area: ["finance"] }),
      ...card(["psychology", "public_policy"], { psychology: "domain" }, "people"),
    },
    stream: "ARTS",
  },
  techInMedicine: { script: { ...STUDENTS.health.script, Q02: pick({ try: ["health_care", "computing", "living_world"] }), ...card(["ai", "health_tech"], { ai: "domain", health_tech: "technology" }, "scientific") }, stream: "PCB" },
  techInBusiness: { script: { ...STUDENTS.business.script, Q02: pick({ try: ["money_trade", "computing", "organising_leading"] }), ...card(["fintech", "ai"], { ai: "business", fintech: "business" }, "organising") }, stream: "COMMERCE" },
  aiCreative: { script: { ...STUDENTS.design.script, Q02: pick({ try: ["visual_design", "computing", "stories_media"] }), ...card(["ai", "media"], { ai: "creative" }, "creative") }, stream: "ARTS" },
  manyUnrelated: {
    script: {
      Q01: pick({ pick: ["active", "screen"] }), Q02: pick({ try: ["sport_movement", "money_trade", "living_world"] }), Q03: pick({ like: ["biology", "economics_money", "art_music"] }),
      Q05: pick({ pick: ["trained", "sold"] }), Q08: pick({ pick: ["challenge", "create"] }), Q09: pick({ area: ["sport", "business", "natural_sci"] }),
      ...card(["space", "marketing", "law"], {}, "people"),
    },
    stream: null,
  },
  noCareerYet: { script: { Q09: pick({ sure: ["open"] }), Q13: pick({ want: ["UNDECIDED"] }) }, stream: null },
};

test("ten students from different directions each reach a stream that fits them, and the cards connect", () => {
  for (const [name, { script, stream }] of Object.entries(PROFILES)) {
    const r = run(script, name);
    const d = decision(r);
    assert.ok(["PCM", "PCB", "COMMERCE", "ARTS"].includes(d.primary), name);
    if (stream) assert.equal(d.primary, stream, `${name}: ${d.primary} (${d.decidedBy})`);
    // The same scored answers without the journey cards give the same stream.
    const scoredOnly = Object.fromEntries(Object.entries(script).filter(([k]) => !k.startsWith("JX-")));
    assert.equal(decision(run(scoredOnly, name)).primary, d.primary, `${name}: the journey changed the stream`);
    assert.ok(r.ids.length >= 15 && r.ids.length <= MAX_TOTAL, `${name}: ${r.ids.length}`);
  }
  // Interest in AI is read through the reason given, never as one thing.
  const layer = (name) => run(PROFILES[name].script, name).journey;
  assert.ok(layer("techInMedicine").bridges.some((b) => b.fieldId === "ai" && b.theme === "health"));
  assert.ok(layer("techInBusiness").bridges.some((b) => b.fieldId === "ai" && b.theme === "business"));
  assert.ok(layer("aiCreative").bridges.some((b) => b.fieldId === "ai" && b.theme === "creative"));
  assert.ok(layer("medicineHealthcare").connections.some((c) => c.theme === "health"));
  assert.ok(layer("entrepreneurFinance").connections.some((c) => ["business", "finance"].includes(c.theme)));
  assert.equal(layer("noCareerYet").connections.length, 0);
});

test("every stream can be recommended from the conversation: nothing leans towards Science", () => {
  const reached = new Set(Object.values(PROFILES).filter((p) => p.stream).map((p) => decision(run(p.script)).primary));
  assert.deepEqual([...reached].sort(), ["ARTS", "COMMERCE", "PCB", "PCM"]);
});

// ---- The connected evidence layer ----

test("the evidence layer keeps aspiration, interest, influence and uncertainty apart", () => {
  const r = run({
    ...STUDENTS.health.script,
    Q12: pick({ people: ["sundar_pichai"] }), "FU-ASPIRE": pick({ admire: ["expertise"], similar: ["no"] }),
    Q04: { ...STUDENTS.health.script.Q04, journey: { difficulty: "lose_confidence" } },
    Q13: pick({ want: ["PCB"], family: ["PCM"] }),
  });
  const { categories } = r.journey;
  assert.deepEqual(Object.keys(categories), ["aspiration", "interest", "problemSolving", "subjectCuriosity", "academic", "goals", "externalInfluence", "uncertainty"]);
  const pichai = categories.aspiration.find((a) => a.detail.startsWith("Sundar Pichai"));
  assert.ok(pichai && pichai.themes.length === 0, "admiring someone is not a theme unless they want similar work");
  assert.ok(categories.externalInfluence.some((x) => x.detail === "family hopes for Science (PCM)"));
  assert.ok(!categories.goals.some((x) => /PCM/.test(x.detail)) && categories.goals.some((x) => /PCB/.test(x.detail)));
  assert.ok(categories.academic.some((x) => x.detail.startsWith("when it gets hard")));
  assert.ok(!categories.uncertainty.some((x) => /hard|confiden/.test(x.detail)), "finding something hard is never uncertainty or weakness");
  for (const list of Object.values(categories)) for (const item of list) assert.ok(item.sources.length && item.section, JSON.stringify(item));
});

test("saying the same thing twice in one section is counted once, and a connection needs three sections", () => {
  const p = (extra) => ({ evidence: [], aspirations: [], subjects: {}, motivations: {}, statedAspirations: [], answerIds: [], contradictions: [], discovery: { journey: { hobbies: [], fields: [], scenarios: [] }, stream: {}, subjects: {} }, ...extra });
  const twice = buildEvidenceLayer(p({ discovery: { journey: { hobbies: ["coding", "gaming"], fields: [], scenarios: [] }, stream: {}, subjects: {} } }));
  assert.deepEqual(twice.themes.technology, { sections: ["discover"], sources: ["Q01"] });
  assert.equal(twice.connections.length, 0);
  const three = buildEvidenceLayer(p({
    discovery: { journey: { hobbies: ["coding"], fields: [{ fieldId: "cybersecurity", lens: "technology" }], scenarios: [] }, stream: {}, subjects: {} },
    subjects: { computers: { liking: 1, confidence: 0, affinity: 0.7 } },
  }));
  assert.deepEqual(three.connections.map((c) => [c.theme, c.sections]), [["technology", ["discover", "imagine", "explore"]]]);
  assert.equal(buildEvidenceLayer(p({})).note, "There is not enough yet to see a pattern, and that is fine.");
  // A role model's field counts only when the student wants similar work.
  const want = (similarWork) => buildEvidenceLayer(p({ aspirations: [{ type: "person", figureId: "devi_shetty", field: "health", qualities: [], similarWork, influence: "own" }] })).themes.health;
  assert.equal(want("no"), undefined);
  assert.deepEqual(want("yes"), { sections: ["inspired"], sources: ["Q12"] });
});
