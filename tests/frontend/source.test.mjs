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

test("no voice code can reach Gemini", () => {
  const code = read("script.js");
  // gemini() is the only function that knows the endpoint, and only the old report calls it.
  assert.equal([...code.matchAll(/GEMINI_URL/g)].length, 2, "the setting and its one use inside gemini()");
  assert.equal([...code.matchAll(/["'`]\/api\/gemini/g)].length, 1);
  const calls = [...code.matchAll(/(?<!function )\bgemini\(/g)];
  const callers = calls.map((call) => [...code.slice(0, call.index).matchAll(/^(?:async )?function (\w+)|^const (\w+) = \{/gm)].at(-1)).map((m) => m[1] ?? m[2]);
  assert.deepEqual(callers, ["generateReport"]);

  const voice = code.slice(code.indexOf("const VOICE = {"), code.indexOf("\n};", code.indexOf("const VOICE = {")));
  assert.doesNotMatch(voice, /gemini|correct(ed|or)/i);
  assert.deepEqual([...voice.matchAll(/fetch\(([^,]+),/g)].map((m) => m[1]), ["CONFIG.STT_URL", "CONFIG.TTS_URL"]);
  assert.doesNotMatch(voice, /console\.\w+\([^)]*transcript/i, "transcripts must not be logged");
});

test("index.html has no inline event handlers or javascript: links", () => {
  const html = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /javascript:/i);
});
