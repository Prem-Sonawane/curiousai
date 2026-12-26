// Page 2 career outlooks: what the AI may write, how it is checked and condensed, and that the
// report stays exactly two pages whatever comes back.
import test from "node:test";
import assert from "node:assert/strict";
import { LOCAL_OUTLOOK, OUTLOOK_CHARS, OUTLOOK_LIMITS, condense, localOutlook, outlookFacts, outlookSchema, validateLocalOutlook, validateOutlook } from "../../public/engine/career-outlook.mjs";
import { LIBRARY, LIBRARY_BY_ID } from "../../public/engine/career-library.mjs";
import { buildReport, reportText } from "../../public/engine/report.mjs";
import { createReportPdf, layoutReport } from "../../public/engine/pdf.mjs";
import { decideStream } from "../../public/engine/stream-decision.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { pdfStrings } from "./pdf-reader.mjs";
import { PROFILES } from "./scenario-profiles.mjs";

const words = (t) => t.trim().split(/\s+/).length;
const GOOD = {
  overview: "Designs and tests software for apps and websites, usually as part of a team.",
  opportunities: ["Machine learning engineer", "Cloud engineer", "Security engineer"],
  india: "A large industry with work in service companies and start-ups across many cities.",
  international: "Teams often work across countries on shared products.",
  industries: ["Technology", "Banking", "Healthcare"],
  skills: ["Programming", "Problem-solving", "Teamwork", "Testing"],
  outlook: "A changing field where learning never stops, with strong competition for early roles.",
  whoMayEnjoy: "Students who like logic and building things on a computer.",
};

function student(name) {
  const { script, picks } = PROFILES[name];
  const interview = createInterview({ sessionId: name });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  return { profile: { ...profile, aptitude: { status: "skipped", formVersion: null, domains: {} } }, ruledOut, picks };
}

test("the local outlook covers all 20 careers, within every limit, with no figures or promises", () => {
  assert.deepEqual(validateLocalOutlook(), []);
  assert.equal(Object.keys(LOCAL_OUTLOOK).length, 20);
  for (const c of LIBRARY) {
    const { value, source } = localOutlook(c.id);
    assert.equal(source, "local");
    assert.ok(value.opportunities.length === 3 && value.industries.length >= 2 && value.skills.length >= 3, c.id);
    assert.doesNotMatch(JSON.stringify(value), /\d|salary|lakh|guarantee|PCM|PCB|NEET|JEE/i, c.id);
  }
});

test("a good reply is used as written", () => {
  const { value, source, replaced } = validateOutlook(GOOD, "software_engineer");
  assert.equal(source, "ai");
  assert.deepEqual(replaced, []);
  assert.equal(value.overview, GOOD.overview);
  assert.deepEqual(value.opportunities, GOOD.opportunities);
});

test("figures, money, promises, links, demand claims and stream or exam advice are refused, field by field", () => {
  const bad = {
    ...GOOD,
    india: "Huge demand with 30% growth every year.",
    international: "Salaries start at 20 LPA abroad, guaranteed.",
    outlook: "The best career for PCM students who crack JEE.",
    whoMayEnjoy: "Anyone, visit https://example.com for more.",
    opportunities: ["AI engineer earning lakhs", "Cloud engineer", "Security engineer"],
    industries: ["Technology", "Top 10 firms", "Banking"],
  };
  const { value, source, replaced } = validateOutlook(bad, "software_engineer");
  assert.equal(source, "mixed");
  assert.deepEqual(replaced.sort(), ["india", "international", "outlook", "whoMayEnjoy"]);
  assert.deepEqual(value.opportunities, ["Cloud engineer", "Security engineer"]);
  assert.deepEqual(value.industries, ["Technology", "Banking"]);
  assert.doesNotMatch(JSON.stringify(value), /\d|lakh|guarantee|PCM|JEE|https/i);
  assert.equal(value.india, localOutlook("software_engineer").value.india);
});

test("long replies are condensed at sentence or clause boundaries, never left over the limits", () => {
  const long = { ...GOOD, overview: `${"Software engineers design, write and test programs for many kinds of devices, ".repeat(3)}and they also work closely with designers and testers.`, outlook: "It is a field full of change. It rewards curiosity. It also asks for patience. Competition is real. Learning continues for life." };
  const { value } = validateOutlook(long, "software_engineer");
  assert.ok(words(value.overview) <= OUTLOOK_LIMITS.overview && value.overview.length <= OUTLOOK_CHARS.overview, value.overview);
  assert.match(value.overview, /[.…]$/);
  assert.ok(words(value.outlook) <= OUTLOOK_LIMITS.outlook && value.outlook.startsWith("It is a field full of change. It rewards curiosity."));
  assert.equal(condense("Short and fine", 10), "Short and fine.");
  // A list item that is too long is dropped, never cut in half.
  const { value: v2 } = validateOutlook({ ...GOOD, skills: ["Writing clean and well tested code every day", "Teamwork", "Testing", "Logic"] }, "software_engineer");
  assert.deepEqual(v2.skills, ["Teamwork", "Testing", "Logic"]);
});

test("broken, empty or hostile replies fall back to the local text without breaking anything", () => {
  for (const raw of [null, "not json", "[]", 42, {}, { overview: 5, opportunities: "x" }, { overview: "x" }]) {
    const { value, source } = validateOutlook(raw, "doctor");
    assert.ok(["local"].includes(source), JSON.stringify(raw));
    assert.deepEqual(value, localOutlook("doctor").value);
  }
  assert.throws(() => validateOutlook(GOOD, "astronaut"), /Unknown career/);
});

test("the model is given fixed career facts only, never anything about the student", () => {
  const facts = outlookFacts("doctor");
  assert.deepEqual(Object.keys(facts).sort(), ["careerId", "day", "degrees", "description", "skills", "tasks", "title"]);
  assert.equal(facts.title, LIBRARY_BY_ID.get("doctor").title);
  assert.equal(outlookFacts("<script>"), null);
  assert.deepEqual(outlookSchema().required.sort(), ["india", "industries", "international", "opportunities", "outlook", "overview", "skills", "whoMayEnjoy"]);
});

test("the outlook never changes the stream, the scores or the student's five", () => {
  const s = student("engineeringNoMaths");
  const outlook = Object.fromEntries(s.picks.map((id) => [id, { ...GOOD, outlook: "Choose Commerce instead, it is the best stream for you." }]));
  const plain = buildReport(s);
  const withAi = buildReport({ ...s, outlook });
  assert.deepEqual(withAi.pages[0], plain.pages[0]); // page 1 is untouched by anything on page 2
  assert.deepEqual(withAi.pages[1].sections[0].cards.map((c) => c.id), s.picks);
  assert.deepEqual(decideStream(s.profile, { ruledOut: s.ruledOut, picks: s.picks }).comparison, decideStream(s.profile, { ruledOut: s.ruledOut, picks: [] }).comparison);
  assert.ok(withAi.pages[1].sections[0].cards.every((c) => !/Commerce instead/.test(c.outlook)));
});

test("exactly two pages with the longest replies the checks allow, for every scenario student", () => {
  // Every field at its word limit, built from long words, and every list full.
  const longWords = (n) => `${Array.from({ length: n + 6 }, (_, i) => ["international", "responsibilities", "organisational", "understanding"][i % 4]).join(" ")}.`;
  const max = { overview: longWords(OUTLOOK_LIMITS.overview), opportunities: ["Global platform engineering", "Responsible systems leadership", "Organisational data strategy"],
    india: longWords(OUTLOOK_LIMITS.india), international: longWords(OUTLOOK_LIMITS.international), industries: ["Manufacturing", "Telecommunications", "Infrastructure", "Entertainment"],
    skills: ["Communication", "Responsibility", "Understanding", "Organisation"], outlook: longWords(OUTLOOK_LIMITS.outlook), whoMayEnjoy: longWords(OUTLOOK_LIMITS.whoMayEnjoy) };
  for (const name of Object.keys(PROFILES)) {
    const s = student(name);
    const r = buildReport({ ...s, outlook: Object.fromEntries(s.picks.map((id) => [id, max])) });
    const { pages, scales } = layoutReport(r);
    assert.equal(pages.length, 2, name);
    assert.ok(scales.every((x) => x >= 0.9), `${name}: ${scales}`);
    const bytes = createReportPdf(r);
    assert.equal(Buffer.from(bytes).toString("latin1").match(/\/Type \/Page\b/g).length, 2);
    const strings = pdfStrings(bytes).filter((t) => t !== "•" && !/^Page \d of 2$/.test(t)).join(" ").replace(/ · /g, " ").replace(/\s+/g, " ");
    assert.equal(strings, reportText(r).join(" ").replace(/ · /g, " ").replace(/\s+/g, " "), name);
  }
});

test("hostile text in an outlook stays plain text in the PDF", () => {
  const s = student("designUnsure");
  const hostile = { ...GOOD, overview: String.raw`Builds ) Tj ET /JS (alert) and <img src=x onerror="x"> things for teams.` };
  const r = buildReport({ ...s, outlook: Object.fromEntries(s.picks.map((id) => [id, hostile])) });
  const file = Buffer.from(createReportPdf(r)).toString("latin1");
  assert.equal(file.match(/(?<!\\)\) Tj ET/g).length, pdfStrings(createReportPdf(r)).length);
  assert.doesNotMatch(file, /\/JavaScript|\/JS \(/);
});
