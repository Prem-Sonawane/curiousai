import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DISCLAIMER, REASONING_LABELS, REASONING_NOTE, REPORT_TITLE, buildReport, reportText } from "../../public/engine/report.mjs";
import { BADGES, DIRECTION_NAMES, DIRECTION_RULES, recommendStudyDirection } from "../../public/engine/study-direction.mjs";
import { AREA_COLOURS, PDF_FILENAME, createReportPdf, layoutReport, widthOf } from "../../public/engine/pdf.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { buildExploration } from "../../public/engine/exploration.mjs";
import { selectCards } from "../../public/engine/select-cards.mjs";
import { CAREER_BY_ID } from "../../public/engine/careers.mjs";
import { CLUSTERS } from "../../public/engine/taxonomy.mjs";
import { createSaved } from "../../public/engine/ranking.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { answerFingerprint } from "../../public/engine/profile.mjs";
import { random } from "./fixtures.mjs";
import { STUDENTS } from "./students.mjs";
import { pdfStrings } from "./pdf-reader.mjs";

const pick = (selected) => ({ selected });
const SCRIPTS = {
  ...Object.fromEntries(Object.entries(STUDENTS).map(([name, s]) => [name, s.script])),
  unsure: {},
  antiScience: { ...STUDENTS.pcm.script, Q01: { text: "I love coding but I don't want science" } },
  // Equally drawn to design and to running a business.
  designAndBusiness: {
    Q01: { text: "drawing and business" }, Q02: pick({ try: ["visual_design", "money_trade", "organising_leading"] }),
    Q03: pick({ like: ["economics_money", "art_music", "social_science"] }), Q05: pick({ pick: ["drew", "sold"] }),
    Q07: pick({ open_ended: ["a"], people: ["a"] }), Q08: pick({ pick: ["create", "independence"] }),
  },
  mathsAndBiology: {
    Q01: { text: "puzzles and animals" }, Q02: pick({ try: ["maths_puzzles", "living_world", "computing"] }),
    Q03: pick({ like: ["maths", "biology", "physical_science"] }), Q04: pick({ comfortable: ["maths", "biology", "physical_science"] }),
    Q05: pick({ pick: ["puzzle", "nature"] }), Q08: pick({ pick: ["understand", "help_others"] }),
  },
};

/** plan(item) is true for a right answer, false for a wrong one, null to skip. */
function finished(script, { plan = () => true, sessionId = "s" } = {}) {
  const interview = createInterview({ sessionId });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  const activity = createActivity();
  for (const item of ITEMS) {
    const right = plan(item);
    if (right !== null) activity.choose(right ? item.answer : item.options.find((o) => o.id !== item.answer).id);
    activity.next();
  }
  return { profile: addAptitude(profile, activity.results()), ruledOut };
}
// The most relevant five, unless a ranking is given.
const topFive = (data) => selectCards(data.profile, { ruledOut: data.ruledOut }).cards.slice(0, 5).map((c) => c.careerId);
const allCards = (data) => { const e = buildExploration(data.profile, { ruledOut: data.ruledOut }); return [...e.cards, ...e.more]; };
const cardIds = (data) => allCards(data).map((c) => c.id);
function reportFor(script, options = {}) {
  const data = finished(script, options);
  return buildReport({ ...data, rankedIds: options.rankedIds ?? topFive(data) });
}
const verdictOf = (report) => report.pages[0].verdict;
const badgeOf = (report) => [verdictOf(report).direction, verdictOf(report).badge];
const aptitudeOf = (report) => Object.fromEntries(report.pages[0].aptitude.rows.map((r) => [r.id, r]));
const chartOf = (report, id) => report.pages[0].charts.find((c) => c.id === id);
const itemsOf = (r) => [...verdictOf(r).reasons, ...r.pages[1].profile.groups.flatMap((g) => g.items), ...(r.pages[1].aspirations?.groups.flatMap((g) => g.items) ?? [])];
const interviewOnly = (data) => ({ ...data.profile, aptitude: undefined, sessionId: answerFingerprint(data.profile) });
const textOf = (part) => JSON.stringify(part);
const SCIENCE = /PCM|PCB|Science with/;

// --- Structure ---

test("every report has two pages with every part, and no broken text", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const r = reportFor(script);
    assert.equal(r.title, REPORT_TITLE);
    assert.match(r.intro, /not a final career decision/);
    assert.equal(r.pages.length, 2);
    assert.deepEqual(Object.keys(r.pages[0]), ["title", "verdict", "aptitude", "charts"]);
    assert.deepEqual(Object.keys(r.pages[1]), ["title", "profile", "aspirations", "careers", "steps"]);
    assert.equal(r.disclaimer, DISCLAIMER);
    for (const text of reportText(r)) assert.ok(typeof text === "string" && text.trim() && !/undefined|null|NaN|Infinity|\[object/.test(text), `${name}: ${text}`);
  }
});

test("the same answers and ranking give an identical report and PDF in any session", () => {
  for (const script of Object.values(SCRIPTS)) {
    const [a, b] = ["one", "two"].map((sessionId) => reportFor(script, { sessionId }));
    assert.deepEqual(a, b);
    assert.deepEqual(createReportPdf(a), createReportPdf(b));
  }
});

test("recommendation rules live in the engine, not the display code", () => {
  assert.deepEqual(Object.keys(DIRECTION_RULES).sort(), ["alternativeWithin", "likedSubject", "linkedRelevance", "rankedAligned", "rankedRelevance", "strongLead"]);
  assert.throws(() => { DIRECTION_RULES.strongLead = 0; }, TypeError);
  const script = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  assert.doesNotMatch(script, /Strongly Suggested|Moderately Suggested|STRONGLY|MODERATELY|strongLead|alternativeWithin|recommendStudyDirection/);
});

// --- Badges ---

const BADGE_CASES = {
  pcm: ["Science with Maths (PCM)", "Strongly Suggested"],
  health: ["Science with Biology (PCB)", "Strongly Suggested"],
  business: ["Commerce", "Strongly Suggested"],
  design: ["Arts and Humanities", "Strongly Suggested"],
  designAndBusiness: ["Arts and Humanities", "Moderately Suggested"],
  mathsAndBiology: ["Science with Biology (PCB)", "Moderately Suggested"],
};
for (const [name, [direction, badge]] of Object.entries(BADGE_CASES)) {
  test(`${name}: ${direction}, ${badge}`, () => {
    const v = verdictOf(reportFor(SCRIPTS[name]));
    assert.deepEqual([v.direction, v.badge], [direction, badge.toUpperCase()]);
    assert.ok(v.summary.includes(direction) && v.summary.includes("strongest direction to explore"));
    assert.match(v.summary, /^Your (interest in|liking for) /); // from this student's evidence, not a stock line
    assert.equal(v.reasonsTitle, "Why this matches your answers");
    assert.ok(v.reasons.length >= 2 && v.reasons.every((x) => /^(area|subject|style|ranked|aptitude|aspiration):/.test(x.id) && x.text));
  });
}

test("different students read different verdicts", () => {
  const texts = Object.keys(BADGE_CASES).map((name) => verdictOf(reportFor(SCRIPTS[name])).summary);
  assert.equal(new Set(texts).size, texts.length);
});

test("a strong badge needs every kind of support: weakening one gives a moderate badge", () => {
  const data = finished(SCRIPTS.pcm);
  const best = topFive(data);
  assert.equal(recommendStudyDirection(data.profile, { ruledOut: data.ruledOut, rankedIds: best }).state, "strong");
  // Choosing careers that do not connect to Maths and Science keeps the direction but not the strong badge.
  const unrelated = cardIds(data).filter((id) => !["engineering", "tech_data"].includes(CAREER_BY_ID.get(id).clusterId)).slice(0, 5);
  const weaker = buildReport({ ...data, rankedIds: [...unrelated, ...best].slice(0, 5) });
  assert.deepEqual(badgeOf(weaker), ["Science with Maths (PCM)", "MODERATELY SUGGESTED"]);
  // An unresolved contradiction also keeps the badge moderate.
  const mixed = { ...data.profile, contradictions: [{ traitIds: ["computing"], evidenceIds: [], status: "open" }] };
  assert.notEqual(recommendStudyDirection(mixed, { ruledOut: data.ruledOut, rankedIds: best }).state, "strong");
});

test("choosing careers is optional, and never replaced by the engine's own cards", () => {
  const data = finished(SCRIPTS.pcm);
  const best = topFive(data);
  for (const rankedIds of [undefined, null, [], best.slice(0, 1), best.slice(0, 3), best]) {
    const r = buildReport({ ...data, rankedIds });
    assert.equal(r.pages[1].careers.cards.length, 6);
    assert.equal(verdictOf(r).direction, "Science with Maths (PCM)");
    // The existing rule: two connected careers, chosen by the student.
    assert.equal(verdictOf(r).badge, (rankedIds ?? []).length >= 2 ? "STRONGLY SUGGESTED" : "MODERATELY SUGGESTED");
    assert.equal(Boolean(r.pages[1].careers.choices), (rankedIds ?? []).length > 0);
  }
  assert.match(verdictOf(buildReport({ ...data, rankedIds: [] })).meaning, /Choosing careers you like/);
  assert.match(textOf(buildReport({ ...data, rankedIds: best.slice(0, 3) })), /3 of the three careers you chose/);
  assert.match(textOf(buildReport({ ...data, rankedIds: best.slice(0, 1) })), /The career you chose connects/);
});

test("saved careers have no way into the report", () => {
  const data = finished(SCRIPTS.pcm);
  const saved = createSaved(cardIds(data));
  const before = buildReport(data);
  saved.toggle(cardIds(data)[0]);
  assert.deepEqual(buildReport({ ...data, savedCareerIds: saved.ids() }), before);
  const source = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  assert.doesNotMatch(source.match(/interviewEngine\.buildReport\(\{[\s\S]*?\}\)/)[0], /saved/i);
});

test("an alternative appears only when the engine supports one", () => {
  for (const [name, alternative] of [["designAndBusiness", "Commerce"], ["mathsAndBiology", "Science with Maths (PCM)"]]) {
    const { also } = verdictOf(reportFor(SCRIPTS[name]));
    assert.equal(also.title, `Also worth considering: ${alternative}`, name);
    assert.match(also.text, /^Your .* also connects with this direction\..*Compare both before you decide\.$/);
    assert.match(reportFor(SCRIPTS[name]).pages[1].steps.items[0].title, /Compare your two directions/);
  }
  for (const name of ["pcm", "health", "business", "design"]) assert.equal(verdictOf(reportFor(SCRIPTS[name])).also, null, name);
  for (const name of ["unsure", "sport"]) assert.doesNotMatch(textOf(verdictOf(reportFor(SCRIPTS[name]))), /Also worth considering/);
});

test("mixed evidence is shown as still exploring, with the student's own mix", () => {
  for (const [name, plan] of [["unsure", () => true], ["unsure", () => null], ["sport", () => true], ["antiScience", () => false]]) {
    const r = reportFor(SCRIPTS[name], { plan });
    const v = verdictOf(r);
    assert.deepEqual([v.state, v.badge, v.direction], ["mixed", "STILL EXPLORING", "Your direction is still open"], name);
    assert.match(v.summary, /^Your responses currently (show|keep).*Explore these directions before making a final stream choice\.$/);
    assert.ok(v.reasons.length >= 1 && v.also.text);
    assert.ok(chartOf(r, "directions").rows.every((row) => !row.lead && row.valueText !== "Clear evidence"));
    assert.doesNotMatch(textOf(r), /not enough evidence|insufficient|no recommendation/i);
  }
  assert.match(verdictOf(reportFor(SCRIPTS.sport)).summary, /a mix of active and caring interests/);
});

// --- Science is never pushed ---

test("a student who rejects Science never gets Science suggested anywhere", () => {
  const health = STUDENTS.health.script;
  for (const script of [
    SCRIPTS.antiScience,
    { ...STUDENTS.pcm.script, Q03: pick({ like: ["maths", "computers"], dislike: ["physical_science", "biology"] }) },
    { ...health, Q05: { text: "science nahi chahiye" } },
  ]) {
    const r = reportFor(script);
    assert.doesNotMatch(textOf(r), SCIENCE);
    assert.ok(!chartOf(r, "directions").rows.some((row) => ["PCM", "PCB"].includes(row.id)), "Science left in the chart");
    assert.match(chartOf(r, "directions").reading, /Science is left out because you said no/);
    assert.ok(!chartOf(r, "interests").rows.some((row) => ["engineering", "health", "natural_sci"].includes(row.id)));
    assert.match(textOf(verdictOf(r)), /rejected:science/);
  }
});

test("an unsure student never gets a Science, or any, direction by default", () => {
  for (const plan of [() => true, () => false, () => null]) {
    const r = reportFor(SCRIPTS.unsure, { plan });
    assert.equal(verdictOf(r).state, "mixed");
    // The comparison lists every direction with no evidence, even after perfect reasoning results.
    assert.ok(chartOf(r, "directions").rows.length === 4 && chartOf(r, "directions").rows.every((row) => row.value === 0 && row.valueText === "No clear evidence yet"));
    assert.doesNotMatch(textOf([verdictOf(r), r.pages[1]]), SCIENCE);
  }
});

test("random students: never more than two directions, Science only with evidence", () => {
  const next = random(5);
  const seen = { strong: 0, moderate: 0, mixed: 0 };
  for (let i = 0; i < 900; i++) {
    const interview = createInterview({ sessionId: `${i}` });
    while (interview.current()) {
      const selected = {};
      for (const part of interview.current().parts) selected[part.key] = part.options.filter(() => next() < 0.25).map((o) => o.id);
      if (interview.answer({ selected }).type === "empty") interview.answer({ selected: { unsure: true } });
    }
    const { profile, ruledOut } = interview.result();
    const activity = createActivity();
    while (activity.view()) { if (next() < 0.8) activity.choose("abcd"[Math.floor(next() * 4)]); activity.next(); }
    const data = { profile: addAptitude(profile, activity.results()), ruledOut };
    let ids;
    try { ids = cardIds(data); } catch (e) { assert.equal(e.code, "TOO_FEW"); continue; }
    const rankedIds = ids.slice(-5);
    const d = recommendStudyDirection(data.profile, { ruledOut, rankedIds });
    seen[d.state]++;
    if (d.state === "mixed") assert.equal(d.primary, null);
    else assert.ok(Object.keys(DIRECTION_NAMES).includes(d.primary) && d.alternative !== d.primary);
    if (ruledOut.science) assert.ok(![d.primary, d.alternative].some((s) => ["PCM", "PCB"].includes(s)));
    if (["PCM", "PCB"].includes(d.primary)) assert.ok(["maths", "physical_science", "biology"].some((id) => profile.subjects[id]?.affinity >= 0.3));
    // Reasoning results never create a direction.
    const without = recommendStudyDirection({ ...data.profile, aptitude: { status: "skipped", domains: {} } }, { ruledOut, rankedIds });
    assert.equal(d.primary, without.primary);
  }
  assert.ok(seen.strong > 0 && seen.moderate > 0 && seen.mixed > 0, JSON.stringify(seen));
});

test("the ranked five can support a direction, but never create one", () => {
  const data = finished(SCRIPTS.unsure);
  for (let start = 0; start <= cardIds(data).length - 5; start++) {
    const rankedIds = cardIds(data).slice(start, start + 5);
    assert.equal(verdictOf(buildReport({ ...data, rankedIds })).state, "mixed");
  }
});

// --- Charts match the data ---

test("the study-direction chart uses the stream engine's own conversation scores", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const data = finished(script);
    const r = buildReport({ ...data, rankedIds: topFive(data) });
    const chart = chartOf(r, "directions");
    const fits = Object.fromEntries(scoreStreams(interviewOnly(data)).streamScores.map((s) => [s.streamId, s.fit]));
    assert.equal(chart.rows.length, data.ruledOut.science ? 2 : 4, name);
    for (const row of chart.rows) assert.ok(Math.abs(row.value - Math.max(0, (fits[row.id] - 50) / 50)) < 1e-9, `${name} ${row.id}`);
    assert.doesNotMatch(chart.rows.map((row) => row.valueText).join(" "), /\d/); // words, not percentages
    const lead = chart.rows.filter((row) => row.lead).map((row) => row.label);
    assert.deepEqual(lead, verdictOf(r).state === "mixed" ? [] : [verdictOf(r).direction], name);
  }
});

test("reasoning results change neither the direction chart nor the interest chart", () => {
  for (const name of ["pcm", "design", "unsure"]) {
    const [all, none] = [() => true, () => false].map((plan) => reportFor(SCRIPTS[name], { plan, rankedIds: [] }));
    for (const id of ["directions", "interests"]) assert.deepEqual(chartOf(all, id).rows, chartOf(none, id).rows);
    assert.equal(verdictOf(all).direction, verdictOf(none).direction);
  }
});

test("the interest chart shows supported areas from the interview, in proportion", () => {
  const data = finished(SCRIPTS.design);
  const chart = chartOf(buildReport(data), "interests");
  assert.match(chart.about, /not percentages of your interest/);
  const areas = scoreClusters(interviewOnly(data)).filter((c) => c.fit > 50 && c.confidence !== "none" && !data.ruledOut.clusterIds.includes(c.clusterId)).slice(0, 5);
  const total = areas.reduce((a, c) => a + c.fit - 50, 0);
  assert.deepEqual(chart.rows.map((r) => r.id), areas.map((c) => c.clusterId));
  chart.rows.forEach((row, i) => assert.ok(Math.abs(row.value - (areas[i].fit - 50) / total) < 1e-9));
  assert.ok(Math.abs(chart.rows.reduce((a, r) => a + r.value, 0) - 1) < 1e-9);
  assert.doesNotMatch(chart.rows.map((r) => r.valueText).join(" "), /\d/);
  assert.deepEqual(chartOf(reportFor(SCRIPTS.unsure), "interests").rows, []);
});

test("the radar uses real results and marks the thinking the top area uses most", () => {
  const data = finished(SCRIPTS.design, { plan: (i) => (i.domain === "verbal" ? null : i.id !== "SPA-1") });
  const r = buildReport(data);
  const chart = chartOf(r, "reasoning");
  const { domains } = data.profile.aptitude;
  assert.equal(chart.rows.length, 6);
  for (const row of chart.rows) assert.equal(row.value, domains[row.id].attempted >= 3 ? domains[row.id].correct / domains[row.id].attempted : null, row.id);
  const top = chartOf(r, "interests").rows[0].id;
  const used = Object.entries(CLUSTERS[top].weights.aptitude).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id);
  assert.deepEqual(chart.rows.filter((row) => row.used).map((row) => row.id).sort(), used.sort());
  assert.ok(chartOf(reportFor(SCRIPTS.unsure), "reasoning").rows.every((row) => !row.used));
});

test("every chart has a title, an explanation and an interpretation", () => {
  for (const script of Object.values(SCRIPTS)) {
    const { charts } = reportFor(script).pages[0];
    assert.deepEqual(charts.map((c) => [c.title, c.kind]), [["Interest Profile", "donut"], ["Reasoning Profile", "radar"], ["Study Direction Comparison", "bars"]]);
    for (const c of charts) assert.ok(c.about.length > 40 && c.reading.length > 20);
  }
});

test("the aptitude graph has all six domains and tells skipped from wrong", () => {
  const skip = { verbal: 4, logical: 2, scientific: 1 };
  const plan = (i) => (Number(i.id.slice(-1)) > 4 - (skip[i.domain] ?? 0) ? null : !(i.domain === "spatial" && i.id !== "SPA-1") && i.domain !== "practical");
  const r = reportFor(SCRIPTS.business, { plan });
  const rows = aptitudeOf(r);
  assert.deepEqual(r.pages[0].aptitude.rows.map((row) => row.label), Object.values(REASONING_LABELS));
  assert.equal(r.pages[0].aptitude.note, REASONING_NOTE);
  assert.equal(REASONING_NOTE, "This activity measures performance on a small set of reasoning questions. It is not an IQ test or a measure of your overall ability. Use it as one supporting signal while exploring careers.");
  const see = (id) => [rows[id].state, rows[id].valueText, rows[id].note, rows[id].value];
  assert.deepEqual(see("quantitative"), ["read", "4/4", "", 1]);
  assert.deepEqual(see("spatial"), ["read", "1/4", "", 0.25]);
  assert.deepEqual(see("scientific"), ["read", "3/3", "1 skipped", 1]);            // skipping does not lower it
  assert.deepEqual(see("logical"), ["few", "2/2", "2 skipped, too few to read", 1]);
  assert.deepEqual(see("verbal"), ["none", "Not answered", "", null]);              // not the same as
  assert.deepEqual(see("practical"), ["read", "0/4", "", 0]);                       // all wrong
  const skipped = finished(SCRIPTS.pcm);
  skipped.profile.aptitude = { status: "skipped", domains: {} };
  assert.ok(buildReport(skipped).pages[0].aptitude.rows.every((row) => row.valueText === "Not answered" && row.total === 4));
});

// --- Page two ---

test("the profile lists what the student shared, without empty groups", () => {
  const { groups } = reportFor(SCRIPTS.design).pages[1].profile;
  const of = (label) => groups.find((g) => g.label === label)?.items.map((i) => i.text);
  assert.ok(of("Your interests").includes("Designing"));
  assert.deepEqual(of("Subjects you enjoy"), ["Computers", "Art or Music"]);
  assert.deepEqual(of("Subjects that take more effort"), ["Maths"]);
  assert.ok(of("What matters to you").includes("Creating something new"));
  assert.deepEqual(of("What you would rather avoid"), ["Banking and finance"]);
  for (const script of Object.values(SCRIPTS)) assert.ok(reportFor(script).pages[1].profile.groups.every((g) => g.items.length > 0));
});

const inspired = (text, follow) => ({ ...SCRIPTS.design, Q12: { text }, "FU-ASPIRE": pick(follow) });
test("aspirations show who, what is admired and the work wanted, without assuming the job", () => {
  const admires = reportFor(inspired("I admire Shah Rukh Khan", { admire: ["business_sense"], similar: ["no"] })).pages[1].aspirations;
  assert.deepEqual(admires.groups.map((g) => [g.label, g.items.map((i) => i.text)]), [["Who inspires you", ["Shah Rukh Khan"]], ["What you admire", ["Building a business"]]]);
  assert.match(admires.note, /does not mean you want their job/);
  const wants = reportFor(inspired("I want to become an architect", { unsure: true })).pages[1].aspirations;
  assert.deepEqual(wants.groups.find((g) => g.label === "Work you would like to explore").items.map((i) => i.text), ["Architect"]);
});

test("the aspiration section disappears when there is nothing to show", () => {
  for (const script of [SCRIPTS.design, { ...SCRIPTS.design, Q12: { text: "no one" } }, { ...SCRIPTS.design, Q12: { text: "my father wants me to be a lawyer" } }]) {
    const r = reportFor(script);
    assert.equal(r.pages[1].aspirations, null);
    assert.ok(!reportText(r).includes("Your aspirations"));
    assert.equal(layoutReport(r).pages.length, 2);
  }
});

test("a profession in an area the student ruled out is not listed", () => {
  const data = finished(inspired("I want to become an architect", { unsure: true }));
  data.ruledOut.science = true;
  assert.doesNotMatch(textOf(buildReport({ ...data, rankedIds: [] }).pages[1].aspirations ?? ""), /Architect/);
});

test("the six careers are the cards the student saw, kept short", () => {
  for (const script of Object.values(SCRIPTS)) {
    const data = finished(script);
    const { cards } = buildExploration(data.profile, { ruledOut: data.ruledOut });
    const shown = buildReport({ ...data, rankedIds: cardIds(data).slice(-5) }).pages[1].careers;
    assert.deepEqual(shown.cards, cards.map(({ id, title, area, areaId, summary, reason, note }) => ({ id, title, area, areaId, summary, reason, note })));
    assert.equal(shown.cards.length, 6);
    for (const c of shown.cards) assert.ok(c.summary.split(" ").length <= 18 && c.reason && c.area);
    assert.equal(shown.choices, `The careers you chose, in your order: ${cardIds(data).slice(-5).map((id) => CAREER_BY_ID.get(id).title).join(", ")}.`);
  }
});

test("next steps are four actions tied to this student's results", () => {
  const steps = (r) => r.pages[1].steps.items;
  const all = Object.entries(SCRIPTS).map(([name, script]) => {
    const r = reportFor(script);
    assert.equal(steps(r).length, 4, name);
    if (verdictOf(r).state !== "mixed") assert.match(steps(r)[0].text, { P: /Physics or Maths|Biology/, C: /Business Studies/, A: /History/ }[/^Sci/.test(verdictOf(r).direction) ? "P" : verdictOf(r).direction[0]]);
    return textOf(steps(r));
  });
  assert.equal(new Set(all).size, all.length);
  assert.match(textOf(steps(reportFor(inspired("I admire Ratan Tata", { admire: ["leadership"], similar: ["no"] })))), /interview with Ratan Tata/);
});

// --- Honesty, privacy and traceability ---

test("no scores, promises, official claims or adverts in any report", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const text = reportText(reportFor(script)).join("\n").replace(/^\d\/\d$|\d of the five careers/gm, "").replace(REASONING_NOTE, "").replace("They are not percentages of your interest", "");
    assert.doesNotMatch(text, /\d+ ?%|\bscores?\b|\bmarks?\b|\branks?\b|\bprobabilit/i, name);
    assert.doesNotMatch(text, /\b(perfect|ideal|destiny|born to|guarantee\w*|best career|you should|you must|eligib\w*|entrance|cut.?off|JEE|NEET|salary|lakh)\b/i, name);
    assert.doesNotMatch(text, /coaching|batch|enrol|course fee|discount|free .*course|https?:|www\.|@|\d{6,}/i, name);
  }
});

test("typed words, family views and personal details never reach the report or PDF", () => {
  const script = {
    ...STUDENTS.design.script,
    Q01: { text: "I am Zubin Qureshi from Nashik, 9876543210, zubin@mail.in. I redraw logos all day" },
    Q09: { text: "my father wants me to be a lawyer" },
  };
  const data = finished(script);
  Object.assign(data.profile, { name: "Zubin", phone: "9876543210", email: "zubin@mail.in", city: "Nashik", firebaseUid: "UID123" });
  const r = buildReport({ ...data, rankedIds: topFive(data) });
  for (const text of [textOf(r), pdfStrings(createReportPdf(r)).join(" ")]) {
    assert.doesNotMatch(text, /Zubin|Qureshi|Nashik|98765|mail\.in|UID123|redraw|all day|father|family|lawyer/i);
  }
});

test("every reason ID points at evidence that is really in the profile", () => {
  for (const script of Object.values(SCRIPTS)) {
    const data = finished(script);
    const r = buildReport({ ...data, rankedIds: topFive(data) });
    const { values } = { values: data.profile };
    for (const item of itemsOf(r).filter((x) => !["more", "open"].includes(x.id))) {
      const [kind, ref] = item.id.split(":");
      const ok = {
        interest: () => data.profile.interests[ref]?.value > 0,
        subject: () => ref.split("+").every((id) => data.profile.subjects[id]?.liking === 1 || data.profile.subjects[id]?.affinity >= 0.3),
        effort: () => data.profile.subjects[ref]?.confidence === -1,
        style: () => data.profile.workStyle[ref]?.value !== 0,
        motivation: () => data.profile.motivations[ref]?.value > 0,
        strength: () => data.profile.observedStrengths.some((s) => s.strength === ref),
        curious: () => data.profile.statedAspirations.some((a) => a.clusterId === ref && a.source === "own_choice"),
        avoid: () => [...data.ruledOut.clusterIds, ...data.profile.constraints.avoidConditions].includes(ref),
        area: () => ref.split("+").every((id) => scoreClusters(data.profile).some((c) => c.clusterId === id)),
        ranked: () => Number(ref) >= 1 && Number(ref) <= 5,
        aptitude: () => data.profile.aptitude.domains[ref]?.confidence === "reasonable",
        lifestyle: () => data.profile.lifestyle.steadyIncomeImportant === true,
        rejected: () => data.ruledOut.science === true,
      }[kind];
      assert.ok(ok?.(), `${item.id}: ${item.text}`);
    }
    void values;
  }
});

// --- Missing data ---

test("missing or invalid data is refused, never turned into a partial report", () => {
  const data = finished(STUDENTS.design.script);
  const ids = cardIds(data);
  const good = { ...data, rankedIds: ids.slice(0, 5) };
  const bad = {
    nothing: undefined,
    "no profile": { ...good, profile: null },
    "unfinished interview": { ...good, profile: { ...data.profile, interviewStatus: "in_progress" } },
    "no activity": { ...good, profile: { ...data.profile, aptitude: undefined } },
    "six careers": { ...good, rankedIds: ids.slice(0, 6) },
    "repeated career": { ...good, rankedIds: [ids[0], ids[0], ids[1], ids[2], ids[3]] },
    "unknown career": { ...good, rankedIds: [...ids.slice(0, 4), "<img src=x>"] },
    "not a list": { ...good, rankedIds: "abcde" },
  };
  for (const [why, input] of Object.entries(bad)) assert.throws(() => buildReport(input), { code: "INVALID_REPORT_DATA" }, why);
});

// --- PDF ---

const squash = (strings) => strings.join(" ").replace(/ · /g, " ").replace(/\s+/g, " ").trim();
const isFooter = (s) => /^Page \d of \d$/.test(s);
const pdfText = (bytes) => pdfStrings(bytes).filter((s) => s !== "•" && !isFooter(s));

test("the PDF has exactly the report's text, in order", () => {
  assert.equal(PDF_FILENAME, "curious-minds-career-report.pdf");
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const r = reportFor(script);
    const strings = pdfText(createReportPdf(r));
    assert.equal(squash(strings), squash(reportText(r)), name);
    assert.doesNotMatch(squash(strings), /\?\?/);
  }
});

const bytesOf = (r) => Buffer.from(createReportPdf(r)).toString("latin1");
test("the PDF is exactly two A4 pages", () => {
  for (const script of [...Object.values(SCRIPTS), inspired("I admire Ratan Tata and Mary Kom", { admire: ["leadership", "discipline"] })]) {
    const file = bytesOf(reportFor(script));
    assert.equal(file.match(/\/Type \/Page\b/g).length, 2);
    assert.match(file, /\/Count 2\b/);
    assert.equal(file.match(/\/MediaBox \[0 0 595 842\]/g).length, 2);
  }
});

// Where every piece of text and every shape in a page lies.
function assertInside([page], label) {
  for (const [, font, size, x, y, value] of page.matchAll(/BT \/(F\d) ([\d.]+) Tf [\d. ]+ rg ([\d.-]+) ([\d.-]+) Td \((.*)\) Tj ET/g)) {
    const plain = value.replace(/\\(\d{3})/g, "o").replace(/\\(.)/g, "$1");
    assert.ok(Number(x) >= 34 && Number(x) + widthOf(plain, { font, size: Number(size) }) <= 595 - 34 + 0.1, `${label}: "${value}" at ${x}`);
    assert.ok(Number(y) >= 31 && Number(y) <= 820, `${label}: "${value}" at height ${y}`);
    assert.ok(Number(size) >= 7.4, `${label}: "${value}" is ${size} point`);
  }
}
test("nothing is cut off or too small, for hundreds of varied students", () => {
  const next = random(21);
  const scales = [];
  const names = ["Shah Rukh Khan", "Ratan Tata", "Mary Kom", "A. P. J. Abdul Kalam"];
  for (let i = 0; i < 350; i++) {
    const chance = 0.1 + 0.6 * ((i % 7) / 6); // from few answers to nearly everything ticked
    const interview = createInterview({ sessionId: `${i}` });
    while (interview.current()) {
      const q = interview.current();
      const selected = Object.fromEntries(q.parts.map((p) => [p.key, p.options.filter(() => next() < chance).map((o) => o.id)]));
      const text = q.id === "Q12" && next() < 0.6 ? `I admire ${names[Math.floor(next() * 4)]} and I want to become an architect` : "";
      if (interview.answer({ selected, text }).type === "empty") interview.answer({ selected: { unsure: true } });
    }
    const { profile, ruledOut } = interview.result();
    const activity = createActivity();
    while (activity.view()) { if (next() < 0.7) activity.choose("abcd"[Math.floor(next() * 4)]); activity.next(); }
    const data = { profile: addAptitude(profile, activity.results()), ruledOut };
    let ids;
    try { ids = cardIds(data); } catch (e) { assert.equal(e.code, "TOO_FEW"); continue; }
    const r = buildReport({ ...data, rankedIds: ids.slice(0, i % 6) });
    const { scale, pages } = layoutReport(r); // throws if it cannot fit
    assert.equal(pages.length, 2);
    pages.forEach((ops, n) => assertInside([ops.join("\n")], `student ${i}, page ${n + 1}`));
    scales.push(scale);
  }
  assert.ok(scales.length > 200 && Math.min(...scales) >= 0.92, `${scales.length} ${Math.min(...scales)}`);
});

test("a report that cannot fit is refused, never cut off or given a third page", () => {
  const r = structuredClone(reportFor(SCRIPTS.design));
  r.pages[1].profile.intro = "A very long sentence that goes on. ".repeat(200);
  assert.throws(() => createReportPdf(r), { code: "TOO_LONG" });
});

test("the PDF draws each chart from the same data", () => {
  const r = reportFor(SCRIPTS.business, { plan: (i) => (i.domain === "verbal" ? null : i.id !== "QUA-1") });
  const page = layoutReport(r).pages[0].join("\n");
  // The donut has one thick arc per area.
  assert.equal((page.match(/ w 0 J [\d.]+ [\d.]+ [\d.]+ RG/g) ?? []).length, chartOf(r, "interests").rows.length);
  // The radar has one dot per result and one ring per marked corner. Verbal was skipped, so it has no dot.
  assert.equal((page.match(/ 0\.8 w .* h B$/gm) ?? []).length, 5);
  assert.equal((page.match(/ 1\.1 w .* h S$/gm) ?? []).length, 2);
  // The aptitude bars and the key: dashed blocks for the four skipped questions, and one in the key.
  assert.equal((page.match(/\[2 2\] 0 d .* B \[\] 0 d/g) ?? []).length, 5);
});

test("career areas have the same colours on screen and in the PDF", () => {
  const css = readFileSync(new URL("../../public/style.css", import.meta.url), "utf8");
  for (const id of Object.keys(CLUSTERS)) assert.equal(css.match(new RegExp(`\\.area--${id}\\s*\\{ --area: (#\\w+)`))[1], AREA_COLOURS[id], id);
});

test("the PDF file is well formed and holds no date, author, link, image or script", () => {
  const file = Buffer.from(createReportPdf(reportFor(STUDENTS.pcm.script))).toString("latin1");
  assert.ok(file.startsWith("%PDF-1.4\n") && file.endsWith("%%EOF\n"));
  assert.doesNotMatch(file, /\/(Image|XObject|URI|JavaScript|JS|Launch|EmbeddedFile|CreationDate|ModDate|Author|AcroForm)\b/);
  const at = Number(file.match(/startxref\n(\d+)/)[1]);
  assert.ok(file.slice(at).startsWith("xref"));
  [...file.slice(at).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]))
    .forEach((offset, i) => assert.ok(file.slice(offset).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  for (const [, length, content] of file.matchAll(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g)) assert.equal(content.length, Number(length));
});

test("hostile text is written as plain characters in the PDF", () => {
  const hostile = String.raw`) Tj ET /JS (alert) \ <img src=x onerror="x"> (unbalanced`;
  const report = structuredClone(reportFor(SCRIPTS.design));
  report.title = hostile; report.intro = "Café – “quoted” · नमस्ते";
  report.pages[0].verdict.badge = hostile; report.pages[1].careers.cards[0].reason = hostile; report.pages[1].steps.items[0].text = hostile;
  const bytes = createReportPdf(report);
  const strings = pdfText(bytes);
  assert.equal(squash(strings).replace(/\?{3,}/, "?"), squash(reportText(report)).replace(/नमस्ते/, "?"));
  assert.match(strings.join(" "), /Café – “quoted” · \?+/); // unsupported letters become ?, never break the file
  const file = Buffer.from(bytes).toString("latin1");
  assert.equal(file.match(/(?<!\\)\) Tj ET/g).length, pdfStrings(bytes).length); // the hostile ") Tj ET" stays escaped text
});

// --- No network or chart library ---

test("report, chart and PDF code makes no request and loads nothing", () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => assert.fail("network used");
  try { createReportPdf(reportFor(STUDENTS.health.script)); } finally { globalThis.fetch = original; }
  for (const file of ["report", "pdf", "exploration", "study-direction"]) {
    assert.doesNotMatch(readFileSync(new URL(`../../public/engine/${file}.mjs`, import.meta.url), "utf8"), /fetch|XMLHttp|sendBeacon|WebSocket|gemini|https?:|import\(/i, file);
  }
  void readdirSync;
});
