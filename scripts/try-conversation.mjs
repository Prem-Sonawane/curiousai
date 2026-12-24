// Local only: one short synthetic conversation through the running local server, so you can see
// real Gemini wording and readings. Uses made-up answers, no personal data. Never prints the key.
//
//   1. In .env.local: GEMINI_API_KEY=...  and  CONVERSATION_LOCAL_NO_AUTH=1
//   2. npm run dev            (or npx vercel dev)
//   3. node scripts/try-conversation.mjs [turns] [address]     default: 4 turns, http://localhost:8010
//
// Each turn makes two requests (wording, then reading), so 4 turns use about 8 Gemini requests.
import { createInterview } from "../public/engine/interview.mjs";
import { createServerAdapter, interpretAnswer, phraseQuestion } from "../public/engine/conversation.mjs";

const turns = Math.min(16, Number(process.argv[2]) || 4);
const base = process.argv[3] ?? "http://localhost:8010";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("This script only talks to a server on this computer.");

const ANSWERS = [
  "Main free time mein cricket khelta hoon aur kabhi kabhi drawing karta hoon",
  "Maybe make a short film, or learn some coding. Not puzzles though.",
  "I like biology and art. Maths is not really for me.",
  "Science is interesting but I'm not confident in it",
  "My cousin and I built a small model bridge for the science fair",
  "I would ask people what they want and then redo the posters",
  "My father is a doctor and he wants me to be one too",
  "Mujhe akele kaam nahi karna, team ke saath outdoors kuch karna hai",
];

let status = null;
const adapter = createServerAdapter({
  send: async (body, { signal } = {}) => {
    const r = await fetch(`${base}/api/conversation`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    status = r.status;
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  },
});

const interview = createInterview({ sessionId: "synthetic-local-test" });
for (let i = 0; i < turns && interview.current(); i++) {
  const question = interview.current();
  const wording = await phraseQuestion(adapter, question, interview.conversationContext());
  console.log(`\n[${question.id}] ${wording.acknowledgement} ${wording.questionText}`.trim());
  console.log(`   wording from: ${wording.source}${wording.reason ? ` (${wording.reason}${status ? `, HTTP ${status}` : ""})` : ""}`);
  const answer = ANSWERS[i % ANSWERS.length];
  console.log(`   student (synthetic): ${answer}`);
  const { interpretation, reason } = await interpretAnswer(adapter, question, answer);
  const before = interview.result().profile.evidence.length;
  interview.answer({ text: answer, interpretation });
  const t = interview.transcript().at(-1);
  const added = interview.result().profile.evidence.slice(before).map((e) => `${e.traitId}${e.contribution > 0 ? "+" : "-"}${e.certainty === "tentative" ? "?" : ""} [${e.extractedBy}]`);
  console.log(`   read by: ${t.readBy}${reason ? ` (${reason})` : ""}${t.reason ? ` (reply refused: ${t.reason})` : ""}; evidence: ${added.join(", ") || "none"}`);
}
const { profile, ruledOut } = interview.result();
console.log(`\nScience set aside: ${ruledOut.science}. Family wishes: ${profile.statedAspirations.filter((a) => a.source === "family_expectation").map((a) => a.clusterId).join(", ") || "none"}.`);
console.log("Scores and recommendations are worked out only by the engine, later in the app.");
