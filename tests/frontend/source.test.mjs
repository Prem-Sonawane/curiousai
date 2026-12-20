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
  // showMessage() is the only caller that puts a value into the CSS, and it gets fixed colours.
  const colours = [...code.matchAll(/showMessage\(("[^"]*"|[^,]+),/g)].map((m) => m[1]);
  assert.deepEqual(colours, ['"var(--txt3)"', '"var(--red)"']);
});

test("no page code can reach Gemini, and voice uses only the speech endpoints", () => {
  const code = read("script.js");
  assert.doesNotMatch(code, /\/api\/gemini|GEMINI_URL|\bgemini\s*\(/);
  assert.deepEqual([...code.matchAll(/\bfetch\(([^,)]+)/g)].map((m) => m[1]), ["CONFIG.STT_URL", "CONFIG.TTS_URL"]);
  assert.doesNotMatch(code, /XMLHttpRequest|sendBeacon|WebSocket/);
  const voice = code.slice(code.indexOf("const VOICE = {"), code.indexOf("\n};", code.indexOf("const VOICE = {")));
  assert.doesNotMatch(voice, /console\.\w+\([^)]*transcript/i, "transcripts must not be logged");
});

test("the old report, its adverts and its Science default are gone", () => {
  const all = read("script.js") + read("index.html") + read("style.css");
  assert.doesNotMatch(all, /generateReport|saveSessionToAdmin|showDashboard|jspdf|one-month AI course|Curious Minds Coaching|study-and-skills|CM\.png|EL\.jpg|\|\| "Science"|keeps every door open/i);
  // The page writes to Firestore only to create a request, or as an admin.
  assert.deepEqual([...read("script.js").matchAll(/(\w+)\.(set|add|update)\(\{/g)].map((m) => `${m[1]}.${m[2]}`).filter((x) => !x.startsWith("classList")), ["ref.set"]);
});

test("index.html has no inline event handlers or javascript: links", () => {
  const html = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
});
