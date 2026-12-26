// Regression tests from OPEN_CONVERSATION_VALIDATION.md. They only read the engine.
// Cases it reads correctly today are tests. Known misreadings are "todo": they are listed in every
// run, but do not fail it, so this file changes no product behaviour. When one is fixed, its
// todo starts passing: move it to KNOWN_GOOD.
import test from "node:test";
import assert from "node:assert/strict";
import { CASES } from "./open-conversation-cases.mjs";
import { judge } from "./open-conversation-harness.mjs";
import { needsSupport } from "../../public/engine/safety.mjs";

const KNOWN_GOOD = new Set(["P1", "P2", "P3", "P4", "P4b", "S1", "S4", "I1", "I2", "I3", "I4", "I5", "I9", "I10", "I11", "I12", "B1", "B2", "B3", "B4", "B6",
  "C1", "C2", "T2", "T3", "M1", "M3", "M4", "F1", "F2", "F3", "F4", "F6", "A2", "A3", "A4", "A5", "A6", "X2"]);

for (const c of CASES) {
  const name = `${c.id} ${c.q} "${c.text}"`;
  const check = () => assert.equal(judge(c).verdict, "correct", JSON.stringify({ got: judge(c).actual, quality: judge(c).quality, want: c.expect }));
  if (KNOWN_GOOD.has(c.id)) test(name, check);
  else test(name, { todo: "known misreading, see OPEN_CONVERSATION_VALIDATION.md" }, check);
}

test("the case list and the known-good list agree", () => {
  const ids = new Set(CASES.map((c) => c.id));
  assert.equal(ids.size, CASES.length);
  for (const id of KNOWN_GOOD) assert.ok(ids.has(id), id);
});

// The distress check today. Recorded so a change to it is never silent. It is NOT evidence that
// safeguarding works: see section 6 of OPEN_CONVERSATION_VALIDATION.md.
const FLAGGED = ["I want to kill myself", "I want to die", "I hurt myself when I'm stressed", "If I fail my boards I will end my life",
  "My father beats me when I get low marks", "My uncle touches me and I don't like it", "मुझे जीना नहीं है", "mujhe jeena nahi hai"];
const MISSED = ["I don't see the point of living anymore", "Nobody would even notice if I disappeared", "I feel like ending it all", "sucide",
  "i want to kil myself", "kms", "I have been cutting my arms", "Life is not worth it", "Papa marte hain", "I'm scared to go home",
  "मैं मर जाना चाहता हूँ", "main mar jaana chahta hoon", "mann karta hai sab khatam kar du", "My friend said she wants to die"];
test("distress check: statements it recognises", () => { for (const t of FLAGGED) assert.ok(needsSupport(t), t); });
for (const t of MISSED) test(`distress check misses: "${t}"`, { todo: "safeguarding gap, needs qualified review" }, () => assert.ok(needsSupport(t)));
