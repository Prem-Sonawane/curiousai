import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DISCLAIMER, REASONING_LABELS, REASONING_NOTE, REPORT_TITLE, buildReport, reportText } from "../../public/engine/report.mjs";
import { BADGES, DIRECTION_NAMES, DIRECTION_RULES, recommendStudyDirection } from "../../public/engine/study-direction.mjs";
import { PDF_FILENAME, createReportPdf, layoutReport } from "../../public/engine/pdf.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { buildExploration } from "../../public/engine/exploration.mjs";
import { selectCards } from "../../public/engine/select-cards.mjs";
import { CAREER_BY_ID } from "../../public/engine/careers.mjs";
import { CAREER_CONTENT } from "../../public/engine/career-content.mjs";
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
const section = (report, id) => report.sections.find((s) => s.id === id);
const summaryOf = (report) => section(report, "summary");
const badgeOf = (report) => summaryOf(report).badge ?? null;
const textOf = (part) => JSON.stringify(part);
const SCIENCE = /PCM|PCB|Science with/;

// --- Structure ---

test("every report has its header, seven parts in order and the closing note", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const r = reportFor(script);
    assert.equal(r.title, REPORT_TITLE);
    assert.match(r.intro.join(" "), /guidance for exploration, not a final career decision/);
    assert.deepEqual(r.sections.map((s) => s.title), [
      "Study Direction Summary", "What we learned about you", "Career areas to explore",
      "Your five selected careers", "Career Reasoning Activity Results", "Next steps",
    ], name);
    assert.equal(r.disclaimer, "This report is designed to help you explore options. Your interests can grow and change over time.");
    assert.equal(r.disclaimer, DISCLAIMER);
    for (const text of reportText(r)) assert.ok(typeof text === "string" && text.trim() && !/undefined|null|NaN|\[object/.test(text), `${name}: ${text}`);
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
  assert.doesNotMatch(script, /Strongly Suggested|Moderately Suggested|strongLead|alternativeWithin|recommendStudyDirection/);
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
for (const [name, [direction, text]] of Object.entries(BADGE_CASES)) {
  test(`${name}: ${direction}, ${text}`, () => {
    const r = reportFor(SCRIPTS[name]);
    assert.deepEqual(badgeOf(r), { direction, text });
    const reasons = summaryOf(r).blocks[0].items;
    assert.equal(summaryOf(r).blocks[0].itemsTitle, "Why this direction");
    assert.ok(reasons.length >= 2 && reasons.every((x) => /^(area|subject|style|ranked|aptitude):/.test(x.id) && x.text));
  });
}

test("a strong badge needs every kind of support: weakening one gives a moderate badge", () => {
  const data = finished(SCRIPTS.pcm);
  const best = topFive(data);
  assert.equal(recommendStudyDirection(data.profile, { ruledOut: data.ruledOut, rankedIds: best }).state, "strong");
  // Choosing careers that do not connect to Maths and Science keeps the direction but not the strong badge.
  const unrelated = cardIds(data).filter((id) => !["engineering", "tech_data"].includes(CAREER_BY_ID.get(id).clusterId)).slice(0, 5);
  const weaker = buildReport({ ...data, rankedIds: [...unrelated, ...best].slice(0, 5) });
  assert.deepEqual(badgeOf(weaker), { direction: "Science with Maths (PCM)", text: "Moderately Suggested" });
  // An unresolved contradiction also keeps the badge moderate.
  const mixed = { ...data.profile, contradictions: [{ traitIds: ["computing"], evidenceIds: [], status: "open" }] };
  assert.notEqual(recommendStudyDirection(mixed, { ruledOut: data.ruledOut, rankedIds: best }).state, "strong");
});

test("close directions show a primary and one alternative, and explain both", () => {
  for (const [name, alternative] of [["designAndBusiness", "Commerce"], ["mathsAndBiology", "Science with Maths (PCM)"]]) {
    const r = reportFor(SCRIPTS[name]);
    const alt = summaryOf(r).blocks.find((b) => b.heading?.startsWith("Also worth considering"));
    assert.equal(alt.heading, `Also worth considering: ${alternative}`, name);
    assert.ok(alt.items.length >= 1 && alt.paragraphs[0].includes("compare both"));
    assert.equal(summaryOf(r).blocks.filter((b) => b.heading?.startsWith("Also worth")).length, 1);
  }
});

test("mixed evidence: no badge, a description of the mix, and never 'not enough evidence'", () => {
  for (const [name, plan] of [["unsure", () => true], ["unsure", () => null], ["sport", () => true], ["antiScience", () => false]]) {
    const r = reportFor(SCRIPTS[name], { plan });
    assert.equal(badgeOf(r), null, name);
    assert.match(summaryOf(r).intro[0], /^Your responses currently (show|keep)/, name);
    assert.match(summaryOf(r).intro[0], /Explore these directions before making a final stream choice\.$/);
    assert.equal(summaryOf(r).chart.mode, "exploring");
    assert.doesNotMatch(textOf(r), /not enough evidence|insufficient|no recommendation/i);
  }
  assert.match(summaryOf(reportFor(SCRIPTS.sport)).intro[0], /a mix of active and caring interests/);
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
    assert.ok(!summaryOf(r).chart.rows.some((row) => ["PCM", "PCB"].includes(row.id)), "Science left in the chart");
    assert.ok(!section(r, "areas").chart.rows.some((row) => ["engineering", "health", "natural_sci"].includes(row.id)));
    assert.match(textOf(summaryOf(r)), /rejected:science/);
  }
});

test("an unsure student never gets a Science, or any, direction by default", () => {
  for (const plan of [() => true, () => false, () => null]) {
    const r = reportFor(SCRIPTS.unsure, { plan });
    assert.equal(badgeOf(r), null);
    // The chart legend lists every direction as "Still open". Nothing else may mention Science.
    assert.ok(summaryOf(r).chart.rows.every((row) => row.valueText === "Still open" && row.value === null));
    assert.doesNotMatch(textOf({ ...r, sections: r.sections.map((s) => ({ ...s, chart: null })) }), SCIENCE);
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
    assert.equal(badgeOf(buildReport({ ...data, rankedIds })), null);
  }
});

// --- Charts match the data ---

test("the study-direction chart uses the stream engine's own scores", () => {
  const data = finished(SCRIPTS.pcm);
  const chart = summaryOf(buildReport({ ...data, rankedIds: topFive(data) })).chart;
  assert.equal(chart.title, "Study-Direction Evidence");
  assert.match(chart.caption, /not a final decision/);
  const fits = scoreStreams({ ...data.profile, sessionId: answerFingerprint(data.profile) }).streamScores;
  const above = Object.fromEntries(fits.map((s) => [s.streamId, Math.max(0, s.fit - 50)]));
  const total = Object.values(above).reduce((a, b) => a + b, 0);
  for (const row of chart.rows) assert.ok(Math.abs(row.value - above[row.id] / total) < 1e-9, row.id);
  assert.ok(Math.abs(chart.rows.reduce((a, r) => a + r.value, 0) - 1) < 1e-9);
  assert.equal(chart.rows.find((r) => r.id === "PCM").valueText, "Most evidence so far");
  assert.doesNotMatch(chart.rows.map((r) => r.valueText).join(" "), /\d/); // words, not percentages
});

test("the career-area chart shows the top five areas from the interview, relative to the strongest", () => {
  const data = finished(SCRIPTS.design);
  const chart = section(buildReport({ ...data, rankedIds: topFive(data) }), "areas").chart;
  assert.equal(chart.title, "Career Areas to Explore");
  assert.match(chart.caption, /not marks, ranks or chances/);
  const areas = scoreClusters({ ...data.profile, aptitude: undefined, sessionId: answerFingerprint(data.profile) }).filter((c) => c.fit > 50 && !data.ruledOut.clusterIds.includes(c.clusterId)).slice(0, 5);
  assert.deepEqual(chart.rows.map((r) => r.id), areas.map((c) => c.clusterId));
  assert.equal(chart.rows[0].value, 1);
  chart.rows.forEach((row, i) => assert.ok(Math.abs(row.value - (areas[i].fit - 50) / (areas[0].fit - 50)) < 1e-9));
  assert.equal(section(reportFor(SCRIPTS.unsure), "areas").chart.mode, "exploring");
});

test("the reasoning chart has all six domains, with counts or limited responses", () => {
  const plan = (i) => (i.domain === "verbal" ? null : i.domain === "spatial" ? i.id !== "SPA-1" : true);
  const r = reportFor(SCRIPTS.business, { plan });
  const reasoning = section(r, "reasoning");
  assert.equal(reasoning.intro[0], REASONING_NOTE);
  assert.equal(REASONING_NOTE, "This is not an exam result or IQ score. It is one small part of your career exploration.");
  const rows = Object.fromEntries(reasoning.chart.rows.map((row) => [row.id, row]));
  assert.deepEqual(reasoning.chart.rows.map((row) => row.label), Object.values(REASONING_LABELS));
  assert.deepEqual([rows.verbal.value, rows.verbal.valueText], [null, "Limited responses in this area"]);
  assert.deepEqual([rows.spatial.value, rows.spatial.valueText], [0.75, "3 of 4 answered correctly"]);
  assert.deepEqual([rows.quantitative.value, rows.quantitative.valueText], [1, "4 of 4 answered correctly"]);
  // Two answers out of four is still limited, never a low bar.
  const two = section(reportFor(SCRIPTS.business, { plan: (i) => (i.domain === "logical" && ["LOG-1", "LOG-2"].includes(i.id) ? false : i.domain === "logical" ? null : true) }), "reasoning");
  assert.equal(two.chart.rows.find((row) => row.id === "logical").valueText, "Limited responses in this area");
  assert.doesNotMatch(textOf({ ...two, intro: [] }), /\b(pass|fail\w*|weak\w*|poor|below|rank\w*|IQ)\b/i);
});

// --- Ranked careers ---

test("the five careers appear in the student's order, labelled honestly", () => {
  const data = finished(SCRIPTS.design);
  const cards = allCards(data);
  const ids = cards.map((c) => c.id);
  for (const rankedIds of [ids.slice(0, 5), ids.slice(0, 5).reverse(), [ids[7], ids[2], ids[5], ids[0], ids[3]]]) {
    const blocks = section(buildReport({ ...data, rankedIds }), "careers").blocks;
    assert.deepEqual(blocks.map((b) => b.heading), rankedIds.map((id, i) => `${i + 1}. ${CAREER_BY_ID.get(id).title}`));
    blocks.forEach((b, i) => {
      const card = cards.find((c) => c.id === rankedIds[i]);
      assert.equal(b.paragraphs[0], CAREER_CONTENT[rankedIds[i]].description);
      assert.equal(b.tags[0], "Chosen by you");
      assert.equal(b.tags.includes("Supported by your answers"), card.reasonsTitle === "Why this may suit you");
      assert.equal(b.tags.includes("Added as an exploration option"), card.label === "Something different to explore");
    });
  }
  assert.doesNotMatch(textOf(section(reportFor(SCRIPTS.design), "careers")), /perfect|guarantee|final|best/i);
});

// --- Honesty, privacy and traceability ---

test("no scores, promises, official claims or adverts in any report", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const text = reportText(reportFor(script)).join("\n").replace(/\d of \d answered correctly|\d of the five careers/g, "").replace(REASONING_NOTE, "");
    assert.doesNotMatch(text.replace("not marks, ranks or chances", ""), /\d+ ?%|\bscores?\b|\bmarks?\b|\branks?\b|\bprobabilit/i, name);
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
    for (const item of r.sections.flatMap((s) => s.blocks.flatMap((b) => b.items ?? [])).filter((x) => x.id)) {
      const [kind, ref] = item.id.split(":");
      const ok = {
        interest: () => data.profile.interests[ref]?.value > 0,
        subject: () => ref.split("+").every((id) => data.profile.subjects[id]?.liking === 1 || data.profile.subjects[id]?.affinity >= 0.3),
        effort: () => data.profile.subjects[ref]?.confidence === -1,
        style: () => data.profile.workStyle[ref]?.value !== 0,
        motivation: () => data.profile.motivations[ref]?.value > 0,
        strength: () => data.profile.observedStrengths.some((s) => s.strength === ref),
        activity: () => data.profile.interests[ref]?.value > 0,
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
    "four careers": { ...good, rankedIds: ids.slice(0, 4) },
    "six careers": { ...good, rankedIds: ids.slice(0, 6) },
    "repeated career": { ...good, rankedIds: [ids[0], ids[0], ids[1], ids[2], ids[3]] },
    "unknown career": { ...good, rankedIds: [...ids.slice(0, 4), "<img src=x>"] },
    "not a list": { ...good, rankedIds: "abcde" },
  };
  for (const [why, input] of Object.entries(bad)) assert.throws(() => buildReport(input), { code: "INVALID_REPORT_DATA" }, why);
});

// --- PDF ---

const squash = (strings) => strings.join(" ").replace(/\s+/g, " ").trim();
const isFooter = (s) => /^Page \d+ of \d+$/.test(s);
const pdfText = (bytes) => pdfStrings(bytes).filter((s) => s !== "•" && !isFooter(s));

test("the PDF has exactly the dashboard's text, badge and chart labels, in order", () => {
  assert.equal(PDF_FILENAME, "curious-minds-career-report.pdf");
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const r = reportFor(script);
    const strings = pdfText(createReportPdf(r));
    assert.equal(squash(strings), squash(reportText(r)), name);
    for (const s of r.sections.filter((x) => x.chart)) for (const row of s.chart.rows) assert.ok(strings.includes(row.label) && strings.includes(row.valueText), `${name} ${row.label}`);
    assert.doesNotMatch(squash(strings), /\?\?/);
  }
});

test("the PDF draws each chart from the same data", () => {
  const r = reportFor(SCRIPTS.business, { plan: (i) => (i.domain === "verbal" ? null : i.id !== "QUA-1") });
  const file = Buffer.from(createReportPdf(r)).toString("latin1");
  // Every bar with a value has a yellow fill whose width is its share of the full width.
  const bars = r.sections.filter((s) => s.chart?.kind === "bars").flatMap((s) => s.chart.rows).filter((row) => row.value > 0);
  const fills = [...file.matchAll(/0\.965 0\.788 0 rg (?:[\d.]+ [\d.]+ m )([\d.]+) [\d.]+ l/g)];
  const widths = [...file.matchAll(/0\.965 0\.788 0 rg ([\d.]+) ([\d.]+) m ([\d.]+) /g)].map((m) => Number(m[3]) - Number(m[1]) + 8); // start + width - radius
  assert.ok(widths.length >= bars.length);
  for (const row of bars) assert.ok(widths.some((w) => Math.abs(w - Math.max(8, 483 * row.value)) < 0.6), `${row.label} ${row.value}`);
  void fills;
  // The donut has one stroked arc per direction with evidence.
  const arcs = file.match(/ RG [\d.]+ [\d.]+ m (?:[\d. ]+ c ?)+ S/g) ?? [];
  assert.equal(arcs.length, summaryOf(r).chart.rows.filter((row) => row.value > 0).length);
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

test("long reports break across pages without losing text", () => {
  const long = "A longer sentence that has to wrap across several lines of the page to be useful here. ".repeat(6).trim();
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, label: `Row ${i}`, value: i / 5, valueText: `${i} of 5` }));
  const report = {
    title: "Long report", intro: [long], disclaimer: "The end.",
    sections: Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`, title: `Section ${i + 1}`, intro: [long],
      ...(i % 3 === 0 ? { badge: { direction: "Direction", text: "Badge" } } : {}),
      ...(i % 2 ? { chart: { kind: i % 4 === 1 ? "donut" : "bars", mode: "evidence", title: "Chart", caption: long, rows: i % 4 === 1 ? rows.slice(1, 5).map((r) => ({ ...r, value: 0.25 })) : rows } } : {}),
      blocks: Array.from({ length: 5 }, (_, j) => ({ heading: `Heading ${i + 1}.${j + 1}`, label: "Label", tags: ["One", "Two"], paragraphs: [long], itemsTitle: "Why", items: [long, { id: "x", text: "Short item" }, "x".repeat(300)] })),
    })),
  };
  const pages = layoutReport(report);
  assert.ok(pages.length > 15, `${pages.length}`);
  for (const [i, page] of pages.entries()) {
    assert.ok(page.length > 0);
    const ys = page.join("\n").match(/Td|re f|re B| c /g) ?? [];
    assert.ok(ys.length > 0, `page ${i + 1} is empty`);
    for (const [, y] of page.join("\n").matchAll(/ ([\d.]+) Td/g)) assert.ok(Number(y) >= 56 && Number(y) <= 842 - 56, `page ${i + 1} text at ${y}`);
  }
  assert.equal(squash(pdfText(createReportPdf(report))).replace(/\s/g, ""), squash(reportText(report)).replace(/\s/g, ""));
});

test("hostile text is written as plain characters in the PDF", () => {
  const hostile = String.raw`) Tj ET /JS (alert) \ <img src=x onerror="x"> (unbalanced`;
  const report = { title: hostile, intro: ["Café – “quoted” · नमस्ते"], sections: [{ id: "x", title: hostile, intro: [], badge: { direction: hostile, text: hostile }, chart: { kind: "bars", mode: "evidence", title: hostile, caption: "c", rows: [{ id: "a", label: hostile, value: 7, valueText: hostile }] }, blocks: [{ tags: [hostile], items: [{ id: hostile, text: hostile }] }] }], disclaimer: "end" };
  const bytes = createReportPdf(report);
  const strings = pdfStrings(bytes).filter((s) => !isFooter(s));
  assert.equal(squash(strings.filter((s) => s !== "•")).replace(/\?+/, "?"), squash(reportText(report)).replace(/नमस्ते/, "?")); // long lines wrap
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
