import test from "node:test";
import assert from "node:assert/strict";
import { createInterview } from "../../public/engine/interview.mjs";
import { FIGURES, QUALITIES, areasOf, aspiration, aspirationSupport, clearlyRejectsScience, readAspirations, readStored } from "../../public/engine/aspirations.mjs";
import { CLUSTER_IDS } from "../../public/engine/taxonomy.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { selectCards } from "../../public/engine/select-cards.mjs";
import { buildExploration } from "../../public/engine/exploration.mjs";
import { recommendStudyDirection } from "../../public/engine/study-direction.mjs";
import { buildReport, reportText } from "../../public/engine/report.mjs";
import { answerFingerprint, toEngineInput } from "../../public/engine/profile.mjs";
import { STUDENTS } from "./students.mjs";

const UNSURE = { selected: { unsure: true } };
const type = (text) => ({ text });
const pick = (selected) => ({ selected });

const finish = (interview, script) => {
  while (interview.current()) interview.answer(script[interview.current().id] ?? UNSURE);
  return interview.result();
};
/** A finished interview. `who` answers the aspiration question and `why` its follow-up. */
function student(base, who, why) {
  const interview = createInterview({ sessionId: "s" });
  const script = { ...base, Q12: who ?? UNSURE, ...(why ? { "FU-ASPIRE": why } : {}) };
  return { ...finish(interview, script), interview };
}
const cardsOf = ({ profile, ruledOut }) => selectCards(profile, { ruledOut }).cards;
const areasIn = (r) => cardsOf(r).map((c) => c.clusterId);
const scoresOf = ({ profile }) => ({
  clusters: scoreClusters(profile).map((c) => [c.clusterId, c.fit, c.confidence]), streams: scoreStreams(profile),
});
const { pcm, design, business, health, sport } = Object.fromEntries(Object.entries(STUDENTS).map(([k, s]) => [k, s.script]));

// --- The requested students ---

test("1. admires a celebrity but does not want that profession", () => {
  const r = student(pcm, type("I admire Shah Rukh Khan"), pick({ admire: ["business_sense"], similar: ["no"] }));
  const [a] = r.profile.aspirations;
  assert.deepEqual([a.figureId, a.similarWork, a.qualities, a.influence], ["shah_rukh_khan", "no", ["business_sense"], "own"]);
  assert.ok(!a.suggestedAreas.some((x) => x.clusterId === "media"), "acting must not be suggested");
  assert.ok(areasIn(r).some((id) => ["business", "finance"].includes(id)), "business came from the student's own reason");
  // Naming someone, with no reason given, suggests nothing at all.
  const nameOnly = student(pcm, type("Shah Rukh Khan"));
  assert.deepEqual(nameOnly.profile.aspirations[0].suggestedAreas, []);
  assert.equal(nameOnly.profile.aspirations[0].clarity, "partial");
  assert.deepEqual(cardsOf(nameOnly), cardsOf(student(pcm)));
});

test("2. admires an entrepreneur's business skills", () => {
  const r = student(design, type("Ratan Tata inspires me"), type("the way he built his business and his leadership"));
  assert.deepEqual(r.profile.aspirations[0].qualities.sort(), ["business_sense", "leadership"]);
  const { cards } = buildExploration(r.profile, { ruledOut: r.ruledOut });
  const card = cards.find((c) => c.areaId === "business");
  assert.match(card.reasons.join(" "), /You admire building a business in someone who inspires you/);
  assert.doesNotMatch(JSON.stringify(cards), /Ratan|Tata/);
});

test("3. admires a sportsperson but prefers another career", () => {
  const r = student(pcm, type("I like how Kohli never gives up, but I want to be a graphic designer"), pick({ admire: ["discipline"], similar: ["no"] }));
  assert.deepEqual(r.profile.aspirations.map((a) => [a.type, a.figureId ?? a.careerId]), [["person", "virat_kohli"], ["profession", "graphic_designer"]]);
  assert.ok(cardsOf(r).some((c) => c.careerId === "graphic_designer"), "the career they want is shown");
  assert.ok(!r.profile.aspirations.flatMap((a) => a.suggestedAreas).some((x) => x.clusterId === "sport"));
});

test("4. several role models are asked about once and never add up", () => {
  const r = student(design, type("Sundar Pichai and Dhoni"), pick({ admire: ["leadership"], similar: ["unsure"] }));
  assert.deepEqual(r.profile.aspirations.map((a) => a.figureId), ["sundar_pichai", "ms_dhoni"]);
  assert.equal(r.interview.askedIds().filter((id) => id === "FU-ASPIRE").length, 1);
  const scores = new Map(scoreClusters(r.profile).map((c) => [c.clusterId, c]));
  const list = toEngineInput(r.profile).aspirations;
  const one = aspirationSupport(list.slice(0, 1), { scores });
  assert.deepEqual([...aspirationSupport(list, { scores })], [...one], "two people with one quality count once");
});

test("5. no role model: accepted, not questioned, and nothing changes", () => {
  const without = student(pcm);
  for (const who of [pick({ who: ["nobody"] }), type("no one in particular"), type("No"), UNSURE]) {
    const r = student(pcm, who);
    assert.deepEqual(r.profile.aspirations, []);
    assert.ok(!r.interview.askedIds().includes("FU-ASPIRE"));
    assert.deepEqual(cardsOf(r), cardsOf(without));
  }
});

test("6. the student changes their aspiration", () => {
  const r = student(pcm, type("I want to be a chef"), pick({ idea: ["own"] }));
  assert.ok(cardsOf(r).some((c) => c.careerId === "chef"));
  const before = scoresOf(r);
  assert.equal(r.interview.reviseAspirations(), true);
  assert.equal(r.interview.current().id, "Q12");
  assert.equal(r.interview.reviseAspirations(), false, "not while a question is open");
  const changed = finish(r.interview, { Q12: type("I want to be a lawyer"), "FU-ASPIRE": pick({ admire: ["fairness"] }) });
  assert.deepEqual(changed.profile.aspirations.map((a) => a.careerId), ["lawyer"]);
  assert.equal(r.interview.askedIds().filter((id) => id === "Q12").length, 1);
  assert.ok(cardsOf(changed).some((c) => c.careerId === "lawyer") && !cardsOf(changed).some((c) => c.careerId === "chef"));
  assert.deepEqual(scoresOf(changed), before, "the scored answers are untouched");
  // Changing your mind inside one sentence works too.
  assert.deepEqual(readAspirations("I used to want to be a doctor but now I want to be a chef").professions.map((p) => p.careerId), ["chef"]);
});

test("7. a family expectation is kept apart from the student's own aspiration", () => {
  const r = student(pcm, type("My parents want me to be a doctor but I want to be a fashion designer"));
  assert.deepEqual(r.profile.aspirations.map((a) => [a.careerId, a.influence]), [["doctor", "family"], ["fashion_designer", "own"]]);
  assert.ok(cardsOf(r).some((c) => c.careerId === "fashion_designer") && !cardsOf(r).some((c) => c.careerId === "doctor"));
  assert.match(r.summary.unclear.join(" "), /kept that apart/);
  assert.doesNotMatch(JSON.stringify(r.summary.shared), /Doctor/);
  // An idea the student calls mostly their family's stops counting. A shared one counts half.
  const idea = (id) => toEngineInput(student(pcm, type("lawyer"), pick({ admire: ["fairness"], idea: [id] })).profile).aspirations[0];
  assert.deepEqual(["own", "shared", "family"].map((id) => areasOf(idea(id)).get("law_policy")?.support ?? 0), [1, 0.5, 0]);
  // A parent can also be a role model.
  assert.deepEqual(readAspirations("I want to be like my father").people.map((p) => p.family), [true]);
});

test("8. an aspiration never overrides an exclusion or a dislike", () => {
  const cases = {
    "area to avoid": [{ ...pcm, Q11: pick({ area: ["health"] }) }, "health"],
    "rejects Science": [{ ...design, Q03: pick({ like: ["art_music"], dislike: ["physical_science", "biology"] }) }, "health"],
    "dislikes the subject": [{ ...design, Q03: pick({ like: ["art_music"], dislike: ["biology"] }) }, "health"],
  };
  for (const [why, [base, area]] of Object.entries(cases)) {
    const r = student(base, type("I want to be a doctor"), pick({ admire: ["helping"], idea: ["own"] }));
    const { cards, more } = buildExploration(r.profile, { ruledOut: r.ruledOut });
    assert.ok(![...cards, ...more].some((c) => c.areaId === area), why);
    assert.match(r.summary.unclear.join(" "), /You mentioned Doctor, and also said no/, why);
  }
});

test("9. aspirations never change a score or create a direction, let alone a strong one", () => {
  const answers = [
    [type("I want to be a doctor"), pick({ admire: ["helping", "discovery"], idea: ["own"] })],
    [type("Sundar Pichai"), pick({ admire: ["technology", "innovation"], similar: ["yes"] })],
    [type("Ratan Tata and I want to be a lawyer"), pick({ admire: ["business_sense"], similar: ["yes"] })],
  ];
  for (const base of [{}, pcm, design, business, health, sport]) {
    const without = student(base);
    const rankedIds = cardsOf(without).slice(0, 5).map((c) => c.careerId);
    for (const [who, why] of answers) {
      const r = student(base, who, why);
      assert.deepEqual(scoresOf(r), scoresOf(without));
      const [a, b] = [r, without].map((x) => recommendStudyDirection(x.profile, { ruledOut: x.ruledOut, rankedIds }));
      assert.deepEqual([a.state, a.primary, a.alternative, a.segments], [b.state, b.primary, b.alternative, b.segments]);
      // Even with every ranked career in the area they dream of.
      if (!Object.keys(base).length) {
        const own = cardsOf(r).map((c) => c.careerId).slice(0, 5);
        assert.equal(recommendStudyDirection(r.profile, { ruledOut: r.ruledOut, rankedIds: own }).state, "mixed");
      }
    }
  }
});

test("10. different aspirations lead to different careers, for the same other answers", () => {
  const goals = { chef: "chef", lawyer: "lawyer", journalist: "journalist", bank_officer: "bank officer", nurse: "nurse", sports_coach: "sports coach" };
  for (const base of [{}, pcm]) {
    const sets = Object.entries(goals).map(([id, text]) => {
      const cards = cardsOf(student(base, type(`I want to be a ${text}`)));
      assert.ok(cards.some((c) => c.careerId === id), `${id} missing: ${cards.map((c) => c.careerId)}`);
      return cards.map((c) => c.careerId).sort().join();
    });
    assert.equal(new Set(sets).size, sets.length);
  }
});

// --- How answers are read ---

test("typed answers: people, professions, reasons and doubts", () => {
  const read = (text, options) => {
    const r = readAspirations(text, options);
    return [r.people.map((p) => p.figureId ?? (p.known ? "known" : "someone")), r.professions.map((p) => `${p.careerId ?? p.clusterId}:${p.influence}`), r.similar];
  };
  const cases = [
    ["M.S. Dhoni", [["ms_dhoni"], [], null]],
    ["My teacher inspires me", [["known"], [], null]],
    ["I don't want to be a doctor, engineer", [[], [], "no"]],
    ["I don't have a role model, I want to be a teacher", [[], ["teacher:own"], null]],
    ["software engineer", [[], ["software_developer:own"], null]],
    ["I look up to doctors", [["someone"], [], null]],
    ["my father says I should be a lawyer", [[], ["lawyer:family"], null]],
    ["I love coding", [[], [], null]],
  ];
  for (const [text, expected] of cases) assert.deepEqual(read(text), expected, text);
  assert.deepEqual(readAspirations("his acting and business journey", { explaining: true }).professions, []);
  assert.deepEqual(readAspirations("his acting and business journey", { explaining: true }).qualities, ["performance", "business_sense"]);
  assert.equal(readAspirations("I want to become a pilot").unknownWork, true);
});

test("doubt about Science here is not a rejection; a clear no is", () => {
  for (const t of ["I'm not good at science but I admire Kalam", "my brother does not want science", "I don't like maths, science is ok"]) {
    assert.equal(clearlyRejectsScience(t), false, t);
    assert.equal(student(health, type(t)).ruledOut.science, false, t);
  }
  assert.equal(student(health, type("I don't want science, I want to be a chef")).ruledOut.science, true);
});

test("the follow-up fits the person, always offers other reasons, and can be skipped", () => {
  const interview = createInterview();
  while (interview.current().id !== "Q12") interview.answer(UNSURE);
  interview.answer(type("Shah Rukh Khan"));
  const q = interview.current();
  assert.equal(q.text, "What inspires you most about Shah Rukh Khan, and would you like to do something similar one day?");
  assert.ok(q.parts[0].options.length >= 6 && ["performance", "business_sense", "creativity"].every((id) => q.parts[0].options.some((o) => o.id === id)));
  assert.equal(interview.answer(UNSURE).type, "accepted");
  assert.equal(interview.current().id, "JX-FIELDS"); // the next section of the journey
  // A reason already given in the first answer, with their own view on the job, is not asked for again.
  assert.ok(!student({}, type("I want to act like Shah Rukh Khan because of his creativity")).interview.askedIds().includes("FU-ASPIRE"));
});

test("a profession we do not know is not guessed; the student can say what kind of work it is", () => {
  const interview = createInterview();
  while (interview.current().id !== "Q12") interview.answer(UNSURE);
  interview.answer(type("I want to become a pilot"));
  assert.ok(interview.current().parts.some((p) => p.key === "work"));
  interview.answer(pick({ work: ["engineering"], idea: ["own"] }));
  assert.deepEqual(interview.result().profile.aspirations.map((a) => [a.type, a.clusterId]), [["profession", "engineering"]]);
});

// --- Privacy and integrity ---

test("names of people the student knows, and their own words, are never kept", () => {
  const r = student(design, type("My uncle Zubin Qureshi, 9876543210, is a lawyer in Nashik and inspires me"), type("Zubin helps poor people"));
  assert.doesNotMatch(JSON.stringify([r.profile, r.summary]), /Zubin|Qureshi|98765|Nashik|\buncle\b|\bpoor\b/i);
  assert.deepEqual(r.profile.aspirations.map((a) => [a.type, a.qualities]), [["known_person", ["helping"]]]);
});

test("the report names a listed public figure, but never anyone else", () => {
  const private_ = student(design, type("I admire my uncle Zubin Qureshi"), pick({ admire: ["creativity"], similar: ["no"] }));
  const other = JSON.stringify(buildReport({ profile: { ...private_.profile, aptitude: { status: "skipped", domains: {} } }, ruledOut: private_.ruledOut }));
  assert.match(other, /Someone you know/);
  assert.doesNotMatch(other, /Zubin|Qureshi|uncle/i);

  const r = student(design, type("Shah Rukh Khan"), pick({ admire: ["creativity"], similar: ["no"] }));
  const data = { profile: { ...r.profile, aptitude: { status: "skipped", domains: {} } }, ruledOut: r.ruledOut };
  const report = buildReport({ ...data, picks: ["designer", "journalist", "architect", "marketing_manager", "psychologist"] });
  assert.match(reportText(report).join("\n"), /Inspired by\nShah Rukh Khan\nCreativity/);
  assert.match(JSON.stringify(report), /aspiration:creativity/);
  assert.doesNotMatch(JSON.stringify(report), /not sure about who/i);
});

test("stored aspirations are checked, and their areas are worked out again", () => {
  const forged = [
    { type: "person", influence: "own", figureId: "constructor", qualities: ["creativity", "hacked"], activities: "x", similarWork: "definitely", suggestedAreas: [{ clusterId: "health" }] },
    { type: "profession", influence: "own", careerId: "doctor", clusterId: "design" }, { type: "boss" }, null, 5,
  ];
  const [a, b, ...rest] = readStored(forged);
  assert.deepEqual([a.figureId, a.qualities, a.activities, a.similarWork], [null, ["creativity"], [], null]);
  assert.deepEqual([...areasOf(a).keys()].sort(), ["design", "media"]);
  assert.equal(b.clusterId, "health");
  assert.equal(rest.length, 0);
  for (const bad of [undefined, null, "x", {}]) assert.deepEqual(readStored(bad), []);
});

test("aspirations never touch the fingerprint, and the same answers give the same cards", () => {
  const a = student(design, type("Virat Kohli"), pick({ admire: ["leadership"] }));
  assert.equal(answerFingerprint(a.profile), answerFingerprint(student(design).profile));
  assert.deepEqual(cardsOf(a), cardsOf(student(design, type("Virat Kohli"), pick({ admire: ["leadership"] }))));
});

test("interest already recorded for an area reduces what an aspiration adds", () => {
  const scores = (interest) => new Map(CLUSTER_IDS.map((id) => [id, { parts: { interest, subject: 0 } }]));
  const list = [aspiration({ type: "profession", clusterId: "design" })];
  const order = (interest) => aspirationSupport(list, { scores: scores(interest) }).get("design").order;
  assert.deepEqual([order(0), order(0.5), order(1)], [4, 2, 0]);
  assert.equal(aspirationSupport(list, { scores: scores(-0.1) }).size, 0);
});

test("the lists of people and qualities are valid", () => {
  for (const f of Object.values(FIGURES)) assert.ok(f.label && CLUSTER_IDS.includes(f.field) && f.aliases.length);
  for (const [id, q] of Object.entries(QUALITIES)) {
    assert.ok(q.label && q.words.length, id);
    for (const [area, w] of Object.entries(q.areas)) assert.ok(CLUSTER_IDS.includes(area) && w > 0 && w <= 1, id);
  }
});
