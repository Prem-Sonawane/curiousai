// Source checks for F-01. These always run, even where no browser is installed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../public/${path}`, import.meta.url), "utf8");

test("no page script uses an API that turns a string into HTML or code", () => {
  const banned = [
    /\b(inner|outer)HTML\b/, /\binsertAdjacentHTML\b/, /\bsetHTML(Unsafe)?\b/, /\bdocument\.write(ln)?\b/,
    /\bDOMParser\b/, /\bcreateContextualFragment\b/, /\bsrcdoc\b/, /\beval\s*\(/, /\bnew\s+Function\b/,
    /setAttribute\(\s*["'`]on/i, /javascript:/i, /\bset(Timeout|Interval)\(\s*["'`]/,
  ];
  const engine = readdirSync(new URL("../../public/engine/", import.meta.url)).map((f) => `engine/${f}`);
  for (const path of ["script.js", ...engine]) {
    read(path).split("\n").forEach((line, i) => {
      for (const pattern of banned) assert.doesNotMatch(line, pattern, `public/${path}:${i + 1}`);
    });
  }
});

test("inline CSS never contains data", () => {
  const code = read("script.js");
  assert.equal([...code.matchAll(/cssText/g)].length, 1, "only styledEl() may set cssText");
  // Every styledEl() call passes its CSS as a fixed string, so no data can reach a style.
  const calls = [...code.matchAll(/styledEl\(/g)].map((m) => code.slice(m.index + 9, m.index + 200)).filter((args) => !args.startsWith("tag,"));
  assert.ok(calls.length > 0);
  for (const args of calls) assert.match(args, /^"[^"]*", "[^"]*", "[^"`$]*"/, `styledEl CSS must be a fixed string: ${args}`);
});

test("no page code can reach Gemini, and voice uses only the speech endpoints", () => {
  const code = read("script.js");
  assert.doesNotMatch(code, /\/api\/gemini|GEMINI_URL|\bgemini\s*\(/);
  // Speech, the one server endpoint for the AI conversation (which holds the key itself), report saving,
  // the PDF's two poster images (REPORT_COVERS, from the site itself), and the admins' report storage check.
  assert.deepEqual([...code.matchAll(/\bfetch\(([^,)]+)/g)].map((m) => m[1]), ["CONFIG.STT_URL", "CONFIG.TTS_URL", '"/api/conversation"', '"/api/report"', "path", '"/api/report"']);
  assert.doesNotMatch(code, /XMLHttpRequest|sendBeacon|WebSocket/);
  const voice = code.slice(code.indexOf("const VOICE = {"), code.indexOf("\n};", code.indexOf("const VOICE = {")));
  assert.doesNotMatch(voice, /console\.\w+\([^)]*transcript/i, "transcripts must not be logged");
});

test("the old report, its adverts and its Science default are gone", () => {
  const all = read("script.js") + read("index.html") + read("style.css");
  assert.doesNotMatch(all, /generateReport|saveSessionToAdmin|showDashboard|jspdf|one-month AI course|Curious Minds Coaching|study-and-skills|CM\.png|EL\.jpg|\|\| "Science"|keeps every door open/i);
  // The page writes to Firestore only to create a registration (with its counter), or as an admin.
  // Both student writes are in one transaction, in createSessionRequest().
  const code = read("script.js");
  const writes = [...code.matchAll(/(\w+)\.(set|add|update)\(/g)].filter((m) => !["classList", "seen"].includes(m[1]));
  const where = (i) => code.slice(0, i).match(/(?:async )?function (\w+)/g).at(-1);
  assert.deepEqual(writes.map((m) => `${where(m.index)}: ${m[1]}.${m[2]}`),
    ["async function createSessionRequest: t.set", "async function createSessionRequest: t.set", "async function saveAccessSetting: t.set"]);
});

// Guards against restoring the old public endpoint or exposing Gemini in the browser.
// A future server-only, signed-in Gemini endpoint is allowed and is not checked here.
test("the old public Gemini route stays deleted", () => {
  const api = readdirSync(new URL("../../api/", import.meta.url));
  assert.deepEqual(api.filter((name) => /^gemini(\.|$)/i.test(name)), [], "api/gemini.js (the old public route) must not come back");
});

test("browser code never calls or exposes Gemini", () => {
  const files = (dir) => readdirSync(new URL(`../../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}${e.name}/`) : [`${dir}${e.name}`]);
  const browser = files("public/").filter((f) => /\.(m?js|html)$/.test(f));
  assert.ok(browser.includes("public/script.js") && browser.some((f) => f.startsWith("public/engine/")));
  const banned = {
    "the old /api/gemini route": /\/api\/gemini/i,
    "a direct Google Gemini address": /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com|ai\.google\.dev/i,
    // Key values cannot be told apart from Firebase's public web key, so key names are checked.
    "a Gemini key": /GEMINI_[A-Z_]*KEY|GOOGLE_API_KEY|GEMINI_API/i,
    "a Gemini model name": /gemini-\d/i,
    "a call to a gemini() function": /\bgemini\s*\(/i,
  };
  for (const path of browser) {
    const code = readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
    for (const [what, pattern] of Object.entries(banned)) assert.doesNotMatch(code, pattern, `${path} contains ${what}`);
  }
});

test("vercel.json does not route to the deleted Gemini endpoint", () => {
  const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
  const routes = ["rewrites", "redirects", "routes", "headers"].flatMap((key) => config[key] ?? []);
  for (const route of routes) assert.doesNotMatch(JSON.stringify(route), /gemini/i, JSON.stringify(route));
  assert.doesNotMatch(JSON.stringify(config.functions ?? {}), /gemini/i);
});

test("index.html has no inline event handlers or javascript: links", () => {
  const html = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
});
