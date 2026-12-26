import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FORM_IDS, FORM_PLAN, FORM_VERSION, ITEMS, ITEM_BANK, validateForm, validateItems } from "../../public/engine/aptitude-items.mjs";
import { DOMAIN_LABELS, addAptitude, createActivity, feedbackFor, scoreAnswers } from "../../public/engine/aptitude.mjs";
import { APTITUDES } from "../../public/engine/vocabulary.mjs";
import { CLUSTER_IDS, PART_WEIGHTS } from "../../public/engine/taxonomy.mjs";
import { MIN_APTITUDE_ANSWERS, aptitudeValue, minimumAnswers, toEngineInput } from "../../public/engine/profile.mjs";
import { CLUSTERS } from "../../public/engine/taxonomy.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { selectCards } from "../../public/engine/select-cards.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { PROFILES, build, profileOf } from "./fixtures.mjs";

const byId = Object.fromEntries(ITEM_BANK.map((i) => [i.id, i]));
const answerOf = (id) => byId[id].options.find((o) => o.id === byId[id].answer);
const wrongFor = (item) => item.options.find((o) => o.id !== item.answer).id;

/** plan(item, positionInDomain) returns "right", "wrong", "skip" or "stop". */
function run(plan) {
  const activity = createActivity();
  const seen = {};
  for (let view = activity.view(); view; view = activity.view()) {
    const item = byId[view.item.id];
    const n = (seen[item.domain] = (seen[item.domain] ?? 0) + 1);
    const what = plan(item, n);
    if (what === "stop") break;
    if (what !== "skip") activity.choose(what === "right" ? item.answer : wrongFor(item));
    activity.next();
  }
  return activity.results();
}
const allOf = (what) => run(() => what);
const withoutAptitude = (name) => build({ ...PROFILES[name].answers, aptitude: undefined });

// --- Content ---

test("the bank keeps 24 unique items in 6 domains of 4, each with 1 easy, 2 medium and 1 hard", () => {
  assert.equal(ITEM_BANK.length, 24);
  assert.equal(new Set(ITEM_BANK.map((i) => i.id)).size, 24);
  assert.equal(new Set(ITEM_BANK.map((i) => i.question)).size, 24);
  assert.deepEqual([...new Set(ITEM_BANK.map((i) => i.domain))].sort(), [...APTITUDES].sort());
  for (const d of APTITUDES) assert.equal(ITEM_BANK.filter((i) => i.domain === d).length, 4, d);
  assert.deepEqual(validateItems(), []);
});

test("students see exactly 10 questions, covering all six domains as planned", () => {
  assert.equal(ITEMS.length, 10);
  assert.equal(FORM_VERSION, "form-2-draft");
  assert.deepEqual(ITEMS.map((i) => i.id), FORM_IDS);
  assert.deepEqual(validateForm(), []);
  assert.equal(Object.values(FORM_PLAN).reduce((a, b) => a + b, 0), 10);
  for (const d of APTITUDES) {
    assert.ok(FORM_PLAN[d] >= 1, d);
    assert.equal(ITEMS.filter((i) => i.domain === d).length, FORM_PLAN[d], d);
  }
  // Every form item is a bank item, unchanged.
  for (const i of ITEMS) assert.equal(i, byId[i.id]);
  // The form check catches a form that is too long, unbalanced or missing a domain.
  assert.match(validateForm([...ITEMS, byId["QUA-2"]]).join(), /exactly 10/);
  assert.match(validateForm(ITEMS.filter((i) => i.domain !== "spatial").concat(byId["QUA-2"])).join(), /spatial: not assessed/);
  // The first questions are the easier ones, and no domain comes twice in a row.
  assert.deepEqual(ITEMS.slice(0, 2).map((i) => i.difficulty), ["easy", "easy"]);
  for (let n = 1; n < ITEMS.length; n++) assert.notEqual(ITEMS[n].domain, ITEMS[n - 1].domain, ITEMS[n].id);
});

test("every item has 4 different options, one answer, a rationale and full metadata", () => {
  for (const i of ITEMS) {
    assert.deepEqual(Object.keys(i).sort(), ["answer", "difficulty", "domain", "figure", "id", "options", "question", "rationale", "review"], i.id);
    assert.deepEqual(i.options.map((o) => o.id), ["a", "b", "c", "d"], i.id);
    assert.equal(new Set(i.options.map((o) => o.label)).size, 4, i.id);
    assert.ok(answerOf(i.id), i.id);
    assert.ok(i.rationale.length >= 30 && i.question.length <= 320, i.id);
  }
});

test("validation catches broken items and approval without two reviewers", () => {
  const broken = structuredClone(ITEMS);
  broken[0].answer = "e";
  broken[1].options[1].label = broken[1].options[0].label;
  broken[2].id = broken[3].id;
  broken[4].review = { status: "approved", reviewers: ["AB", "AB"] };
  broken[5].options.pop();
  const problems = validateItems(broken).join("\n");
  for (const p of ["exactly one correct", "duplicate option text", "duplicate ID", "without two reviewers", "needs 4 options"]) assert.match(problems, new RegExp(p));
});

test("correct answers are spread evenly over the four positions", () => {
  for (const id of "abcd") assert.equal(ITEM_BANK.filter((i) => i.answer === id).length, 6, id);
  const form = [..."abcd"].map((id) => ITEMS.filter((i) => i.answer === id).length);
  assert.ok(Math.max(...form) - Math.min(...form) <= 1, String(form));
});

test("the answer key matches a separate written key", () => {
  const key = {
    "QUA-1": "5", "QUA-2": "₹300", "QUA-3": "Shop B, by ₹1 each", "QUA-4": "₹198",
    "LOG-1": "I", "LOG-2": "It is not from the top shelf", "LOG-3": "Chirag", "LOG-4": "−3",
    "VER-1": "The closing time on weekdays", "VER-2": "Birds travel far for different reasons", "VER-3": "Even so", "VER-4": "People who tried the soap tended to like it",
    "SPA-1": "East", "SPA-2": "Top row filled, and the middle-left square", "SPA-3": "4", "SPA-4": "1",
    "SCI-1": "The amount of water they get", "SCI-2": "Their average distance is equal, but A is steadier", "SCI-3": "Hot weather increases both", "SCI-4": "Similar plants without the food grew just as tall",
    "PRA-1": "If the batteries are the right way round", "PRA-2": "Clockwise", "PRA-3": "The 30 cm handle", "PRA-4": "10 minutes",
  };
  assert.equal(Object.keys(key).length, 24);
  for (const [id, label] of Object.entries(key)) assert.equal(answerOf(id).label, label, id);
});

test("answers that can be worked out are worked out, not taken from the key", () => {
  const number = (id) => Number(answerOf(id).label.replace(/[₹, ]|minutes/g, "").replace("−", "-"));
  assert.equal(number("QUA-1"), (2 / 4) * 10);
  assert.equal(number("QUA-2"), 400 * 0.75);
  assert.equal(75 / 3 - 120 / 5, 1);
  assert.equal(number("QUA-4"), Math.round(200 * 1.1 * 0.9));
  assert.equal(answerOf("LOG-1").label.charCodeAt(0), "G".charCodeAt(0) + 2);
  assert.equal(number("PRA-4"), Math.max(10, 6 + 4));

  // LOG-4: swap the signs as the question says, then let JavaScript work it out.
  const swap = { "+": "/", "×": "-", "÷": "*", "−": "+" };
  const sum = byId["LOG-4"].question.match(/Work out ([\d +×÷−]+)\./)[1].replace(/[+×÷−]/g, (c) => swap[c]);
  assert.equal(sum, "8 / 4 - 3 * 2 + 1");
  assert.equal(Function(`return ${sum}`)(), -3);
  assert.equal(number("LOG-4"), -3);
  assert.ok(byId["LOG-4"].options.some((o) => o.label === "5" && o.id !== byId["LOG-4"].answer));

  let facing = 0; // north, then right, right, left
  for (const turn of [1, 1, -1]) facing = (facing + turn + 4) % 4;
  assert.equal(answerOf("SPA-1").label, ["North", "East", "South", "West"][facing]);
  assert.equal(number("SPA-3"), 2 * 2);
  assert.equal(number("SPA-4"), (3 - 2) ** 3);

  const [a, b] = [[4, 6, 5], [9, 2, 4]];
  const mean = (x) => x.reduce((m, n) => m + n) / x.length;
  const range = (x) => Math.max(...x) - Math.min(...x);
  assert.equal(mean(a), mean(b));
  assert.ok(range(a) < range(b));
});

test("the rotation question has exactly one picture that is the turned shape", () => {
  const { figure, options, answer } = byId["SPA-2"];
  const clockwise = (g) => g.map((_, r) => g.map((_, c) => g[g.length - 1 - c][r]).join(""));
  const turned = clockwise(figure.rows).join();
  assert.deepEqual(options.filter((o) => o.figure.join() === turned).map((o) => o.id), [answer]);
  // The words a screen reader hears must describe the pictures.
  const words = { "Top row": ["00", "01", "02"], "Bottom row": ["20", "21", "22"], "Left column": ["00", "10", "20"], "Right column": ["02", "12", "22"], "middle-right": ["12"], "middle-left": ["10"], "top-middle": ["01"], "bottom-middle": ["21"] };
  for (const { label, rows } of [{ label: figure.label, rows: figure.rows }, ...options.map((o) => ({ label: o.label, rows: o.figure }))]) {
    const described = new Set(Object.entries(words).filter(([w]) => label.includes(w)).flatMap(([, cells]) => cells));
    const drawn = rows.flatMap((row, r) => [...row].flatMap((c, i) => (c === "X" ? [`${r}${i}`] : [])));
    assert.deepEqual([...described].sort(), drawn.sort(), label);
  }
});

test("no item or message uses exam, ranking or negative language", () => {
  const text = [...ITEM_BANK.flatMap((i) => [i.question, i.rationale]), ...["right", "wrong", "skip"].flatMap((w) => feedbackFor(allOf(w)))].join(" ");
  assert.doesNotMatch(text, /\b(fail|failed|weak\w*|poor|below average|rank|score|percent\b|IQ|marks|JEE|NEET|PCM|PCB|stream)\b/i);
});

test("APTITUDE_CONTENT_REVIEW.md matches the items and asks for two reviewers", () => {
  const doc = readFileSync(new URL("../../APTITUDE_CONTENT_REVIEW.md", import.meta.url), "utf8");
  assert.match(doc, /Two qualified people must validate all 24 items/);
  assert.ok(doc.includes(`The student form (${FORM_VERSION}) uses these 10: ${FORM_IDS.join(", ")}.`), "the review sheet must list the 10-question form");
  for (const i of ITEM_BANK) {
    for (const part of [`**${i.id}** · ${i.difficulty} · review: ${i.review.status}`, i.question, i.rationale, `Answer: **${i.answer}) ${answerOf(i.id).label}**`, `| ${i.id} |`, ...i.options.map((o) => `- ${o.id}) ${o.label}`)]) {
      assert.ok(doc.includes(part), `${i.id} is out of date in the review sheet: ${part}`);
    }
  }
});

// --- Running the activity ---

test("one question at a time, with back, change, clear and skip", () => {
  const a = createActivity();
  assert.equal(a.view().number, 1);
  assert.equal(a.view().total, 10);
  assert.equal(a.view().isFirst, true);
  a.back(); // nothing before the first
  assert.equal(a.view().number, 1);
  a.choose("a"); a.next(); a.next(); // answer 1, skip 2
  assert.deepEqual(a.progress().slice(0, 4), ["answered", "skipped", "new", "new"]);
  a.back(); a.back();
  assert.equal(a.view().chosen, "a");
  a.choose("b");
  assert.equal(a.view().chosen, "b");
  a.choose("b"); // clears it
  assert.equal(a.view().chosen, null);
  a.choose("recommend_pcm"); // unknown options are ignored
  assert.equal(a.view().chosen, null);
  a.choose("c"); a.next(); a.next();
  assert.equal(a.view().number, 3);
  while (a.view()) a.next();
  a.choose("a"); a.back(); a.next(); // nothing changes after the end
  assert.equal(a.view(), null);
  assert.equal(a.progress().filter((s) => s === "answered").length, 1);
});

test("the display never receives the answer or rationale", () => {
  const { item } = createActivity().view();
  assert.deepEqual(Object.keys(item).sort(), ["difficulty", "domain", "figure", "id", "options", "question"]);
});

// --- Scoring ---

const domain = (total, extra) => ({ correct: 0, attempted: 0, skipped: 0, total, coverage: 0, confidence: "limited", band: "limited_evidence", ...extra });

test("all correct, all wrong and all skipped", () => {
  for (const what of ["right", "wrong", "skip"]) {
    const r = allOf(what);
    assert.equal(r.status, "complete");
    assert.deepEqual(Object.keys(r.domains), APTITUDES.slice());
    for (const d of APTITUDES) {
      const n = FORM_PLAN[d];
      const expected = {
        right: domain(n, { correct: n, attempted: n, coverage: 1, confidence: "indicative", band: "comfortable" }),
        wrong: domain(n, { attempted: n, coverage: 1, confidence: "indicative", band: "not_shown_here" }),
        skip: domain(n, { skipped: n }),
      }[what];
      assert.deepEqual(r.domains[d], expected, `${what} ${d}`);
    }
    assert.ok(!("total" in r) && !("percent" in r), "there must be no overall score");
  }
});

test("mixed answers are scored per domain", () => {
  const right = { quantitative: 2, logical: 1, verbal: 0, spatial: 1, scientific: 0, practical: 0 };
  const r = run((item, n) => (n <= right[item.domain] ? "right" : "wrong"));
  const bands = { quantitative: "comfortable", logical: "mixed", verbal: "not_shown_here", spatial: "comfortable", scientific: "not_shown_here", practical: "not_shown_here" };
  for (const d of APTITUDES) {
    assert.equal(r.domains[d].correct, right[d]);
    assert.equal(r.domains[d].band, bands[d]);
  }
  assert.deepEqual(toEngineInput(addAptitude(build(), r)).values.aptitude, { quantitative: 0.5, logical: 0, verbal: -0.25, spatial: 0.25, scientific: -0.25, practical: -0.125 });
});

test("the scoring table: fewer questions count for less, and the first form reads as before", () => {
  // Two questions: half the first form's values. One question: a quarter.
  assert.deepEqual([0, 1, 2].map((correct) => aptitudeValue({ correct, attempted: 2, total: 2 })), [-0.25, 0, 0.5]);
  assert.deepEqual([0, 1].map((correct) => aptitudeValue({ correct, attempted: 1, total: 1 })), [-0.125, 0.25]);
  // A domain is read only when all of its one or two questions were answered.
  assert.equal(aptitudeValue({ correct: 1, attempted: 1, total: 2 }), undefined);
  assert.equal(aptitudeValue({ correct: 0, attempted: 0, total: 1 }), undefined);
  assert.deepEqual([1, 2, 4].map(minimumAnswers), [1, 2, 3]);
  // Results stored from the first form (no total, or a total of 4) keep their old values.
  assert.deepEqual([0, 1, 2, 3, 4].map((correct) => aptitudeValue({ correct, attempted: 4 })), [-0.5, -0.5, 0, 0.5, 1]);
  assert.deepEqual([0, 1, 2, 3, 4].map((correct) => aptitudeValue({ correct, attempted: 4, total: 4 })), [-0.5, -0.5, 0, 0.5, 1]);
  assert.equal(aptitudeValue({ correct: 2, attempted: 2, total: 4 }), undefined);
  // No result is ever stronger than the first form's best, or weaker than its worst.
  for (const total of [1, 2]) for (let correct = 0; correct <= total; correct++) {
    const v = aptitudeValue({ correct, attempted: total, total });
    assert.ok(v >= -0.5 && v <= 1, `${correct}/${total}`);
  }
});

test("stored results with impossible numbers are ignored, never scored", () => {
  for (const bad of [{ correct: 3, attempted: 2, total: 2 }, { correct: 1, attempted: 3, total: 2 }, { correct: 1, attempted: 1, total: 0 }, { correct: 1, attempted: 1, total: 9 }, { correct: 1, attempted: 1, total: "2" }]) {
    const p = { ...build(), aptitude: { status: "complete", formVersion: FORM_VERSION, domains: { verbal: bad } } };
    assert.deepEqual(toEngineInput(p).ignored, ["aptitude.domains.verbal"], JSON.stringify(bad));
    assert.equal(toEngineInput(p).values.aptitude.verbal, undefined);
  }
});

test("an unfinished activity is marked partial, and unseen questions are not 'skipped'", () => {
  let n = 0;
  const r = run(() => (++n > 8 ? "stop" : "right"));
  assert.equal(r.status, "partial");
  assert.equal(Object.values(r.domains).reduce((s, d) => s + d.attempted, 0), 8);
  assert.equal(Object.values(r.domains).reduce((s, d) => s + d.skipped, 0), 0);
  assert.equal(scoreAnswers(new Map()).domains.verbal.confidence, "limited");
});

test("too few answers is limited evidence, never a weakness", () => {
  assert.equal(MIN_APTITUDE_ANSWERS, 3); // still the rule for results from the first form
  // Answer the first `attempts` questions of each domain wrongly and skip the rest.
  for (const attempts of [0, 1, 2]) {
    const r = run((_, n) => (n <= attempts ? "wrong" : "skip"));
    const profile = addAptitude(build(), r);
    const read = APTITUDES.filter((d) => attempts >= FORM_PLAN[d]);
    for (const d of APTITUDES) assert.equal(r.domains[d].confidence, read.includes(d) ? "indicative" : "limited", `${attempts} ${d}`);
    assert.equal(profile.evidence.length, read.length, `${attempts}`);
    // Each cluster moves only by its own weights on the domains that were read.
    for (const c of scoreClusters(profile)) {
      const part = read.reduce((sum, d) => sum + (CLUSTERS[c.clusterId].weights.aptitude[d] ?? 0) * aptitudeValue({ correct: 0, attempted: FORM_PLAN[d], total: FORM_PLAN[d] }), 0);
      assert.ok(Math.abs(c.fit - (50 + 50 * PART_WEIGHTS.aptitude * part)) < 1e-9, `${attempts} answered, ${c.clusterId}`);
      assert.ok(c.fit >= 50 - 50 * PART_WEIGHTS.aptitude * 0.25 - 1e-9, "all wrong costs at most a quarter of the old maximum");
    }
  }
});

test("skipping never lowers a fit compared with not doing the activity", () => {
  const base = withoutAptitude("biology");
  assert.deepEqual(scoreClusters(addAptitude(base, allOf("skip"))), scoreClusters(base));
});

// --- Influence on careers and streams ---

const OUTCOMES = Array.from({ length: 5 }, (_, i) => i);
// Every combination of 0 to 4 correct across six domains: 15,625.
function* everyResult() {
  for (let code = 0; code < 5 ** 6; code++) {
    const domains = {};
    let rest = code;
    for (const d of APTITUDES) { domains[d] = { correct: OUTCOMES[rest % 5], attempted: 4, skipped: 0, total: 4 }; rest = Math.floor(rest / 5); }
    yield { status: "complete", formVersion: "x", domains };
  }
}

test("no possible result can name a stream or a career match without interview evidence", () => {
  const subjectsOnly = build({ subjects: { maths: [1, 1], physical_science: [1, 1], biology: [1, 1] } });
  const unsure = createInterview({ sessionId: "u" });
  while (unsure.current()) unsure.answer({ selected: { unsure: true } });
  const profiles = [build(), subjectsOnly, unsure.result().profile];
  for (const results of everyResult()) {
    for (const p of profiles) assert.equal(scoreStreams(addAptitude(p, results)).streamOutcome.type, "still_exploring");
  }
  assert.equal(selectCards(addAptitude(build(), allOf("right"))).mode, "exploring");
});

test("aptitude is at most 10% of a cluster: +5 or -2.5 points, for every profile", () => {
  // With the 10-question form the most it can move is smaller still: +2.5 or -1.25 points.
  assert.ok(PART_WEIGHTS.aptitude <= 0.10);
  for (const name of Object.keys(PROFILES)) {
    const fits = (p) => Object.fromEntries(scoreClusters(p).map((c) => [c.clusterId, c.fit]));
    const none = fits(withoutAptitude(name));
    for (const what of ["right", "wrong"]) {
      const after = fits(addAptitude(withoutAptitude(name), allOf(what)));
      for (const id of CLUSTER_IDS) {
        const change = after[id] - none[id];
        assert.ok(change <= 2.5 + 1e-6 && change >= -1.25 - 1e-6, `${name} ${id} ${change}`);
      }
    }
  }
});

test("a low result in any domain, or all of them, never rules out a career", () => {
  for (const name of ["design", "biology", "technology", "business", "debate"]) {
    const base = withoutAptitude(name);
    const before = scoreClusters(base)[0];
    for (const low of [...APTITUDES.map((d) => [d]), APTITUDES]) {
      const p = addAptitude(base, run((item) => (low.includes(item.domain) ? "wrong" : "skip")));
      assert.equal(scoreClusters(p)[0].clusterId, before.clusterId, `${name} ${low}`);
      assert.deepEqual(scoreStreams(p).streamOutcome, scoreStreams(base).streamOutcome, `${name} ${low}`);
      assert.equal(selectCards(p).cards[0].clusterId, before.clusterId);
    }
  }
});

test("interests outweigh aptitude four to one", () => {
  assert.equal(PART_WEIGHTS.interest / PART_WEIGHTS.aptitude, 4);
  // Perfect reasoning does not move a student who loves history towards engineering.
  assert.equal(scoreClusters(addAptitude(withoutAptitude("strongAptitudeLovesHistory"), allOf("right")))[0].clusterId, "humanities");
});

// --- Profile ---

test("results join the interview profile without changing anything else", () => {
  const before = profileOf("design");
  const copy = structuredClone(before);
  const results = run((item, n) => (item.domain === "verbal" && n === 2 ? "skip" : "right"));
  const after = addAptitude(before, results);
  assert.deepEqual(before, copy); // the original is not modified
  const { aptitude, evidence, ...rest } = after;
  const { aptitude: _a, evidence: _e, ...restBefore } = before;
  assert.deepEqual(rest, restBefore);
  assert.deepEqual(aptitude, results);
  assert.equal(evidence.length, before.evidence.length + 5); // verbal, half skipped, adds nothing
  assert.deepEqual(toEngineInput(after).ignored, []);
  assert.ok(!toEngineInput(after).answered.has("APT")); // never counts as an interview answer
  assert.deepEqual(addAptitude(after, results), after); // repeating it does not add twice
});

test("feedback is neutral and honest about limits", () => {
  const all = feedbackFor(allOf("right")).join(" ");
  for (const label of Object.values(DOMAIN_LABELS)) assert.ok(all.includes(label.toLowerCase()));
  assert.match(feedbackFor(allOf("skip")).join(" "), /will not read anything into them/);
  assert.match(feedbackFor(allOf("wrong")).join(" "), /mixed picture/);
  for (const w of ["right", "wrong", "skip"]) {
    const text = feedbackFor(allOf(w)).join(" ");
    assert.match(text, /does not decide anything/);
    assert.doesNotMatch(text, /\d|correct|wrong|undefined/i);
  }
});
