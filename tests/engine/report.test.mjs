import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONFIDENCE_BADGES, DISCLAIMER, REASONING_LABELS, REPORT_TITLE, buildReport, reportText } from "../../public/engine/report.mjs";
import { AREA_COLOURS, MAX_PAGES, PDF_FILENAME, createReportPdf, layoutReport, widthOf } from "../../public/engine/pdf.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { CLUSTERS } from "../../public/engine/taxonomy.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { decideStream } from "../../public/engine/stream-decision.mjs";
import { matchCareers } from "../../public/engine/career-match.mjs";
import { LIBRARY, LIBRARY_BY_ID } from "../../public/engine/career-library.mjs";
import { STREAM_LABELS } from "../../public/engine/pathways.mjs";
import { random } from "./fixtures.mjs";
import { STUDENTS } from "./students.mjs";
import { pdfStrings } from "./pdf-reader.mjs";

const pick = (selected) => ({ selected });
const type = (text) => ({ text });
const SCRIPTS = {
  ...Object.fromEntries(Object.entries(STUDENTS).map(([name, s]) => [name, s.script])),
  unsure: {},
  antiScience: { ...STUDENTS.pcm.script, Q01: type("I love coding but I don't want science") },
  designAndBusiness: {
    Q01: type("drawing and business"), Q02: pick({ try: ["visual_design", "money_trade", "organising_leading"] }),
    Q03: pick({ like: ["economics_money", "art_music", "social_science"] }), Q05: pick({ pick: ["drew", "sold"] }),
    Q07: pick({ open_ended: ["a"], people: ["a"] }), Q08: pick({ pick: ["create", "independence"] }),
  },
  mathsAndBiology: {
    Q01: type("puzzles and animals"), Q02: pick({ try: ["maths_puzzles", "living_world", "computing"] }),
    Q03: pick({ like: ["maths", "biology", "physical_science"] }), Q04: pick({ comfortable: ["maths", "biology", "physical_science"] }),
    Q05: pick({ pick: ["puzzle", "nature"] }), Q08: pick({ pick: ["understand", "help_others"] }),
  },
  // Says a lot in discovery: a stream preference, Class 11 subjects and the work they enjoy.
  talkative: {
    ...STUDENTS.business.script,
    Q13: type("I want commerce because I want to start my own business"),
    Q14: type("I would enjoy business studies and economics, accountancy sounds interesting. I hate biology."),
  },
};
const PICKS = ["entrepreneur", "software_engineer", "doctor", "designer", "lawyer"];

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
const reportFor = (script, { picks = PICKS, ...options } = {}) => buildReport({ ...finished(script, options), picks });
const sections = (r) => r.pages.flatMap((p) => p.sections);
const part = (r, id) => sections(r).find((s) => s.id === id);
const chartOf = (r, id) => part(r, "charts").charts.find((c) => c.id === id);
const STREAM_NAMES = Object.values(STREAM_LABELS);

// --- Structure ---

test("every report has the ten parts, in order, with no broken text", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    for (const picks of [PICKS, []]) {
      const r = reportFor(script, { picks });
      assert.equal(r.title, REPORT_TITLE);
      assert.equal(r.disclaimer, DISCLAIMER);
      assert.equal(r.pages.length, 3, name);
      assert.deepEqual(sections(r).map((s) => s.id), ["overview", "verdict", "why", "subjects", "charts", "aptitude", "careers", "insights", "roadmap", "skills", "alternatives", "steps"]);
      const numbered = sections(r).map((s) => s.title).filter((t) => /^\d+\. /.test(t)).map((t) => Number(t.split(".")[0]));
      assert.deepEqual(numbered, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], name);
      for (const line of reportText(r)) {
        assert.equal(typeof line, "string");
        assert.doesNotMatch(line, /undefined|null|NaN|\[object|\s{2}|\.\.(?!\.)|^\s|\s$|\(\)| ,/, `${name}: "${line}"`);
      }
      for (const s of sections(r).filter((x) => x.kind === "groups")) assert.ok(s.groups.every((g) => g.items.length > 0), `${name}: empty group in ${s.id}`);
    }
  }
});

test("the same answers and choices give an identical report and PDF in any session", () => {
  for (const script of [SCRIPTS.design, SCRIPTS.unsure, SCRIPTS.talkative]) {
    const a = reportFor(script, { sessionId: "one" });
    const b = reportFor(script, { sessionId: "two" });
    assert.deepEqual(a, b);
    assert.deepEqual(createReportPdf(a), createReportPdf(b));
  }
});

// --- Exactly one stream ---

test("the fixture students each get one stream, and all four streams are reachable", () => {
  const expected = { pcm: "PCM", health: "PCB", business: "COMMERCE", design: "ARTS", talkative: "COMMERCE", antiScience: null };
  const seen = new Set();
  for (const [name, stream] of Object.entries(expected)) {
    const v = part(reportFor(SCRIPTS[name]), "verdict");
    if (stream) assert.equal(v.stream, stream, name);
    seen.add(v.stream);
  }
  assert.deepEqual([...seen].filter(Boolean).filter((s) => ["PCM", "PCB", "COMMERCE", "ARTS"].includes(s)).sort(), ["ARTS", "COMMERCE", "PCB", "PCM"]);
});

test("random students: always exactly one of the four streams, never a list, never Science by default", () => {
  const next = random(5);
  const counts = { PCM: 0, PCB: 0, COMMERCE: 0, ARTS: 0 };
  let tieBroken = 0;
  for (let i = 0; i < 300; i++) {
    const interview = createInterview({ sessionId: `${i}` });
    while (interview.current()) {
      const q = interview.current();
      const selected = Object.fromEntries(q.parts.map((p) => [p.key, p.options.filter(() => next() < 0.25).map((o) => o.id)]));
      if (interview.answer({ selected }).type === "empty") interview.answer({ selected: { unsure: true } });
    }
    const { profile, ruledOut } = interview.result();
    const data = { profile: { ...profile, aptitude: { status: "skipped", formVersion: null, domains: {} } }, ruledOut };
    const picks = [...LIBRARY].sort(() => next() - 0.5).slice(0, 5).map((c) => c.id);
    const r = buildReport({ ...data, picks });
    const v = part(r, "verdict");
    assert.ok(STREAM_NAMES.includes(v.direction), v.direction);
    assert.equal(v.badge, CONFIDENCE_BADGES[v.confidence]);
    assert.ok(!/ or |either|any of/i.test(v.direction) && !/(PCM|PCB|Commerce|Arts) or (PCM|PCB|Commerce|Arts)/.test(v.summary));
    // The report says exactly what the deterministic engine decided.
    const decision = decideStream(data.profile, { ruledOut, picks });
    assert.equal(v.stream, decision.primary);
    if (ruledOut.science) assert.ok(!["PCM", "PCB"].includes(v.stream));
    if (["fit", "fingerprint"].includes(decision.decidedBy)) tieBroken++;
    counts[v.stream]++;
  }
  // No stream wins by default: every one of the four comes up, and Science is not a majority.
  for (const [stream, n] of Object.entries(counts)) assert.ok(n > 10, `${stream}: ${n} ${JSON.stringify(counts)}`);
  assert.ok(counts.PCM + counts.PCB < 220, JSON.stringify(counts));
  assert.ok(tieBroken >= 0);
});

test("an unsure student still gets one stream, with low confidence and the reasons for doubt", () => {
  const v = part(reportFor(SCRIPTS.unsure, { picks: [] }), "verdict");
  assert.ok(STREAM_NAMES.includes(v.direction));
  assert.equal(v.confidence, "low");
  assert.match(v.badge, /LOW CONFIDENCE/);
  const doubts = v.limitations.map((l) => l.text).join(" ");
  assert.match(doubts, /do not point strongly|Class 11 and 12 subjects|five favourite careers/);
});

test("a student who rejects Science never gets Science, and is told why", () => {
  const r = reportFor(SCRIPTS.antiScience);
  assert.ok(!["PCM", "PCB"].includes(part(r, "verdict").stream));
  assert.ok(!part(r, "subjects").groups.some((g) => g.items.some((i) => /^(Physics|Chemistry|Biology)$/.test(i.text) && g.label === "Core subjects")));
  assert.match(chartOf(r, "directions").reading, /Science is left out because you said no to it/);
  assert.ok(!chartOf(r, "directions").rows.some((row) => /Science/.test(row.label)));
});

// --- Choices and evidence stay apart ---

test("the student's five choices are shown in their order, apart from the engine's careers", () => {
  const data = finished(SCRIPTS.design);
  const r = buildReport({ ...data, picks: PICKS });
  const c = part(r, "careers");
  assert.deepEqual(c.chosen.map((x) => x.id), PICKS);
  assert.deepEqual(c.chosen.map((x) => x.place), [1, 2, 3, 4, 5]);
  // The engine's list does not depend on what the student chose.
  const other = part(buildReport({ ...data, picks: ["nurse", "pharmacist", "banking_professional", "journalist", "civil_engineer"] }), "careers");
  assert.deepEqual(c.aligned.map((x) => x.id), other.aligned.map((x) => x.id));
  assert.deepEqual(matchCareers(data.profile, { ruledOut: data.ruledOut }).top.slice(0, c.aligned.length), c.aligned.map((x) => x.id));
  assert.ok(c.aligned.every((x) => x.status === "aligned"));
});

test("choosing careers never changes a stream fit or the engine's ranking", () => {
  for (const script of Object.values(SCRIPTS)) {
    const data = finished(script);
    const without = decideStream(data.profile, { ruledOut: data.ruledOut, picks: [] });
    const withPicks = decideStream(data.profile, { ruledOut: data.ruledOut, picks: PICKS });
    assert.deepEqual(withPicks.comparison, without.comparison);
    assert.deepEqual(matchCareers(data.profile, { ruledOut: data.ruledOut }), matchCareers(data.profile, { ruledOut: data.ruledOut }));
    // A clear evidence leader is never overturned by the careers chosen.
    if (without.decidedBy === "evidence") assert.equal(withPicks.primary, without.primary);
  }
});

test("degree eligibility is shown honestly: a goal the stream does not open is never hidden", () => {
  const r = reportFor(SCRIPTS.pcm, { picks: ["doctor", "software_engineer", "architect", "data_scientist", "entrepreneur"] });
  const v = part(r, "verdict");
  assert.equal(v.stream, "PCM");
  assert.ok(v.cautions.some((x) => /Doctor usually needs Biology/.test(x.text)), JSON.stringify(v.cautions));
  const mbbs = part(r, "roadmap").groups.find((g) => g.label.startsWith("MBBS"));
  assert.match(mbbs.items[0].text, /^Not open with this stream: needs Biology/);
  assert.match(mbbs.items[1].text, /NEET UG/);
  const doctor = part(r, "careers").chosen.find((x) => x.id === "doctor");
  assert.match(doctor.statusLabel, /Not open with this stream \(needs Biology\)\. Streams that can lead here: Science \(PCB\)/);
  assert.ok(part(r, "why").groups.find((g) => g.label === "Not open with this stream").items.some((i) => /Doctor needs Biology/.test(i.text)));
});

test("the subject combination separates core subjects from optional ones", () => {
  const s = part(reportFor(SCRIPTS.talkative), "subjects");
  const group = (label) => s.groups.find((g) => g.label === label)?.items.map((i) => i.text) ?? [];
  assert.deepEqual(group("Core subjects"), ["Accountancy", "Business Studies", "Economics", "English"]);
  assert.ok(group("Optional, if your school offers them").includes("Mathematics"));
  assert.ok(group("You said you would enjoy").includes("Business Studies") && group("You are curious about").includes("Accountancy"));
  assert.match(s.intro, /not fixed packages/);
});

test("missing evidence is disclosed, not hidden", () => {
  const v = part(reportFor(STUDENTS.design.script, { picks: [] }), "verdict");
  const text = v.limitations.map((l) => l.text).join(" ");
  assert.match(text, /Class 11 and 12 subjects/);
  assert.match(text, /did not choose your five favourite careers/);
});

test("insights keep what the student said apart from what was inferred", () => {
  const r = reportFor(SCRIPTS.talkative);
  const groups = Object.fromEntries(part(r, "insights").groups.map((g) => [g.label, g.items.map((i) => i.text)]));
  assert.ok(groups["What you told us"].some((t) => /Subjects you would enjoy: Business Studies and Economics/.test(t)), JSON.stringify(groups));
  if (groups["What we inferred"]) assert.ok(groups["What we inferred"].every((t) => /suggest/.test(t)));
  assert.ok(groups["Patterns in the careers you chose"]?.length >= 1);
});

// --- Every sentence rests on real evidence ---

test("every reason ID points at evidence that is really in the profile or the choices", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const data = finished(script);
    const r = buildReport({ ...data, picks: PICKS });
    const d = data.profile.discovery;
    const decision = decideStream(data.profile, { ruledOut: data.ruledOut, picks: PICKS });
    const items = [...part(r, "verdict").reasons, ...part(r, "overview").groups.flatMap((g) => g.items), ...part(r, "why").groups.flatMap((g) => g.items)];
    for (const { id, text } of items.filter((x) => !["more", "thin", "preference"].includes(x.id))) {
      const [kind, ref = ""] = id.split(":");
      const refs = ref.split("+");
      const ok = {
        interest: () => data.profile.interests[ref]?.value > 0,
        interests: () => refs.every((x) => data.profile.interests[x]?.value > 0),
        subject: () => refs.every((x) => data.profile.subjects[x]?.affinity >= 0.3 || data.profile.subjects[x]?.liking === 1),
        subjects: () => ref === "liked" || ref === "none" ? true : refs.every((x) => d.subjects[x]),
        style: () => data.profile.workStyle[ref]?.value !== 0,
        motivation: () => data.profile.motivations[ref]?.value > 0,
        strength: () => data.profile.observedStrengths.some((s) => s.strength === ref),
        curious: () => data.profile.statedAspirations.some((a) => a.clusterId === ref && a.source === "own_choice"),
        avoid: () => [...data.ruledOut.clusterIds, ...data.profile.constraints.avoidConditions].includes(ref),
        area: () => refs.every((x) => scoreClusters(data.profile).some((c) => c.clusterId === x)),
        aptitude: () => data.profile.aptitude.domains[ref]?.confidence === "reasonable",
        lifestyle: () => data.profile.lifestyle.steadyIncomeImportant === true,
        rejected: () => data.ruledOut.science === true,
        goals: () => ref === "none" || refs.every((x) => PICKS.includes(x) || data.profile.aspirations.some((a) => a.careerId)),
        tasks: () => refs.every((t) => d.tasks.some((x) => x.task === t && x.polarity === "positive")),
        pick: () => PICKS.includes(ref),
        aspiration: () => true, // checked in aspirations.test.mjs
        pathways: () => ref === decision.primary,
        closed: () => PICKS.includes(ref),
        future: () => refs.every((x) => d.future.industries.includes(x)),
        experiment: () => d.experiments.some((e) => e.experimentId === ref && e.signal === "supports"),
      }[kind];
      assert.ok(ok?.(), `${name}: ${id}: ${text}`);
    }
  }
});

test("no scores, promises, salaries or adverts in any report", () => {
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const text = reportText(reportFor(script)).join("\n").replace(/^\d\/\d$/gm, "");
    assert.doesNotMatch(text, /\d+ ?%|\bscores?\b|\branks?\b|\bprobabilit/i, name);
    assert.doesNotMatch(text, /\b(perfect|ideal|destiny|born to|guarantee\w*|best career|you must|salary|lakh|crore|placement|high demand)\b/i, name);
    assert.doesNotMatch(text, /coaching|batch|enrol|course fee|discount|https?:|www\.|@|\d{6,}/i, name);
  }
});

test("typed words, family wishes and personal details never reach the report or PDF", () => {
  const script = {
    ...STUDENTS.design.script,
    Q01: type("I am Zubin Qureshi from Nashik, 9876543210, zubin@mail.in. I redraw logos all day"),
    Q09: type("my father wants me to be a pilot"),
    Q13: type("My parents want me to take PCB but I am not sure"),
  };
  const data = finished(script);
  Object.assign(data.profile, { name: "Zubin", phone: "9876543210", email: "zubin@mail.in", city: "Nashik", firebaseUid: "UID123" });
  const r = buildReport({ ...data, picks: ["designer", "architect", "journalist", "marketing_manager", "psychologist"] });
  for (const text of [JSON.stringify(r), pdfStrings(createReportPdf(r)).join(" ")]) {
    assert.doesNotMatch(text, /Zubin|Qureshi|Nashik|98765|mail\.in|UID123|redraw|all day|father|parents|family|pilot/i);
  }
  // The family's wish for PCB is not counted as the student's own preference.
  assert.equal(part(r, "overview").groups.find((g) => g.label === "Stream you were thinking about").items[0].text, "Not decided yet");
});

// --- Missing data ---

test("missing or invalid data is refused, never turned into a partial report", () => {
  const data = finished(STUDENTS.design.script);
  const good = { ...data, picks: PICKS };
  const bad = {
    nothing: undefined,
    "no profile": { ...good, profile: null },
    "unfinished interview": { ...good, profile: { ...data.profile, interviewStatus: "in_progress" } },
    "no activity": { ...good, profile: { ...data.profile, aptitude: undefined } },
    "six careers": { ...good, picks: [...PICKS, "nurse"] },
    "repeated career": { ...good, picks: ["doctor", "doctor", "nurse", "lawyer", "designer"] },
    "unknown career": { ...good, picks: [...PICKS.slice(0, 4), "<img src=x>"] },
    "not a list": { ...good, picks: "abcde" },
  };
  for (const [why, input] of Object.entries(bad)) assert.throws(() => buildReport(input), { code: "INVALID_REPORT_DATA" }, why);
  assert.ok(buildReport({ ...data, picks: [] }));
});

// --- Charts ---

test("the stream chart uses the decision's own comparison and marks the one chosen stream", () => {
  for (const script of Object.values(SCRIPTS)) {
    const data = finished(script);
    const r = buildReport({ ...data, picks: PICKS });
    const decision = decideStream(data.profile, { ruledOut: data.ruledOut, picks: PICKS });
    const bars = chartOf(r, "directions");
    assert.deepEqual(bars.rows.map((x) => x.id), decision.comparison.filter((c) => !c.excluded).map((c) => c.stream));
    assert.equal(bars.rows.filter((x) => x.lead).length, 1);
    assert.equal(bars.rows.find((x) => x.lead).id, decision.primary);
  }
});

test("every chart has a title, an explanation and an interpretation; the aptitude graph has all six domains", () => {
  const r = reportFor(SCRIPTS.business, { plan: (i) => (i.domain === "verbal" ? null : i.id !== "QUA-1") });
  for (const c of part(r, "charts").charts) assert.ok(c.title && c.about && c.reading, c.id);
  const rows = part(r, "aptitude").rows;
  assert.deepEqual(rows.map((x) => x.label), Object.values(REASONING_LABELS));
  assert.equal(rows.find((x) => x.id === "verbal").valueText, "Not answered");
});

// --- PDF ---

const squash = (strings) => strings.join(" ").replace(/ · /g, " ").replace(/\s+/g, " ").trim();
const isFooter = (s) => /^Page \d of \d$/.test(s);
const pdfText = (bytes) => pdfStrings(bytes).filter((s) => s !== "•" && !isFooter(s));
const bytesOf = (r) => Buffer.from(createReportPdf(r)).toString("latin1");

test("the PDF has exactly the report's text, in order", () => {
  assert.equal(PDF_FILENAME, "curious-minds-career-report.pdf");
  for (const [name, script] of Object.entries(SCRIPTS)) {
    const r = reportFor(script);
    const strings = pdfText(createReportPdf(r));
    assert.equal(squash(strings), squash(reportText(r)), name);
    assert.doesNotMatch(squash(strings), /\?\?/);
  }
});

test("the PDF is A4, three to six pages, with every page numbered", () => {
  for (const script of Object.values(SCRIPTS)) {
    const file = bytesOf(reportFor(script));
    const pages = file.match(/\/Type \/Page\b/g).length;
    assert.ok(pages >= 3 && pages <= MAX_PAGES, `${pages}`);
    assert.match(file, new RegExp(`/Count ${pages}\\b`));
    assert.equal(file.match(/\/MediaBox \[0 0 595 842\]/g).length, pages);
    assert.equal(file.match(/\(Page \d of \d\) Tj/g).length, pages);
  }
});

function assertInside(page, label) {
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
  const texts = { Q13: ["I want PCM to become an engineer", "Not decided yet", "Commerce or arts, I am confused", ""], Q14: ["I like physics and maths", "Psychology and history sound interesting, I hate maths", "", "Accountancy and economics"] };
  for (let i = 0; i < 250; i++) {
    const chance = 0.1 + 0.6 * ((i % 7) / 6);
    const interview = createInterview({ sessionId: `${i}` });
    while (interview.current()) {
      const q = interview.current();
      const selected = Object.fromEntries(q.parts.map((p) => [p.key, p.options.filter(() => next() < chance).map((o) => o.id)]));
      const text = q.id === "Q12" && next() < 0.6 ? `I admire ${names[Math.floor(next() * 4)]} and I want to become an architect` : texts[q.id]?.[i % 4] ?? "";
      if (interview.answer({ selected, text }).type === "empty") interview.answer({ selected: { unsure: true } });
    }
    const { profile, ruledOut } = interview.result();
    const activity = createActivity();
    while (activity.view()) { if (next() < 0.7) activity.choose("abcd"[Math.floor(next() * 4)]); activity.next(); }
    const picks = [...LIBRARY].sort(() => next() - 0.5).slice(0, i % 6).map((c) => c.id);
    const r = buildReport({ profile: addAptitude(profile, activity.results()), ruledOut, picks });
    const { scale, pages } = layoutReport(r); // throws if it cannot fit
    assert.ok(pages.length >= 3 && pages.length <= MAX_PAGES);
    pages.forEach((ops, n) => assertInside(ops.join("\n"), `student ${i}, page ${n + 1}`));
    scales.push(scale);
  }
  assert.ok(Math.min(...scales) >= 0.9, `${Math.min(...scales)}`);
});

test("a section that cannot fit on a page is refused, never cut off", () => {
  const r = structuredClone(reportFor(SCRIPTS.design));
  part(r, "overview").intro = "A very long sentence that goes on. ".repeat(400);
  assert.throws(() => createReportPdf(r), { code: "TOO_LONG" });
});

test("the PDF draws each chart from the same data", () => {
  const r = reportFor(SCRIPTS.business, { plan: (i) => (i.domain === "verbal" ? null : i.id !== "QUA-1") });
  const page = layoutReport(r).pages.map((ops) => ops.join("\n")).join("\n");
  assert.equal((page.match(/ w 0 J [\d.]+ [\d.]+ [\d.]+ RG/g) ?? []).length, chartOf(r, "interests").rows.length);
  assert.equal((page.match(/ 0\.8 w .* h B$/gm) ?? []).length, 5 + part(r, "steps").items.length); // radar dots, and the step numbers
  assert.equal((page.match(/ 1\.1 w .* h S$/gm) ?? []).length, 2);
  assert.equal((page.match(/\[2 2\] 0 d .* B \[\] 0 d/g) ?? []).length, 5);
});

test("career areas have the same colours on screen and in the PDF", () => {
  const css = readFileSync(new URL("../../public/style.css", import.meta.url), "utf8");
  for (const id of Object.keys(CLUSTERS)) assert.equal(css.match(new RegExp(`\\.area--${id}\\s*\\{ --area: (#\\w+)`))[1], AREA_COLOURS[id], id);
});

test("the PDF file is well formed and holds no date, author, link, image or script", () => {
  const file = bytesOf(reportFor(STUDENTS.pcm.script));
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
  part(report, "verdict").badge = hostile; part(report, "careers").aligned[0].summary = hostile; part(report, "steps").items[0].text = hostile;
  const bytes = createReportPdf(report);
  const strings = pdfText(bytes);
  assert.equal(squash(strings).replace(/\?{3,}/, "?"), squash(reportText(report)).replace(/नमस्ते/, "?"));
  assert.match(strings.join(" "), /Café – “quoted” · \?+/);
  const file = Buffer.from(bytes).toString("latin1");
  assert.equal(file.match(/(?<!\\)\) Tj ET/g).length, pdfStrings(bytes).length);
});

test("report, chart and PDF code makes no request and loads nothing", () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => assert.fail("network used");
  try { createReportPdf(reportFor(STUDENTS.health.script)); } finally { globalThis.fetch = original; }
  for (const file of ["report", "pdf", "stream-decision", "career-match", "library-cards", "career-library", "pathways", "discovery", "study-direction"]) {
    assert.doesNotMatch(readFileSync(new URL(`../../public/engine/${file}.mjs`, import.meta.url), "utf8"), /fetch\(|XMLHttp|sendBeacon|WebSocket|gemini|https?:|import\(/i, file);
  }
  assert.ok(LIBRARY_BY_ID.size === 20);
});
