// The Career Conversation is open-ended: students answer in their own words, and the engine
// still turns those words into the same kinds of structured evidence as before.
import test from "node:test";
import assert from "node:assert/strict";
import { createInterview } from "../../public/engine/interview.mjs";
import { CORE_QUESTIONS, PROBES, aspirationQuestion, clarifyQuestion, contradictionQuestion, gapQuestion, reasonQuestion } from "../../public/engine/questions.mjs";
import { aspiration } from "../../public/engine/aspirations.mjs";
import { optionsFromText } from "../../public/engine/signals.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { answerFingerprint } from "../../public/engine/profile.mjs";

// Students who only ever type. Anything not listed gets "not sure".
const WORDS = {
  design: {
    Q01: "I draw and edit videos for my friends", Q02: "maybe make a short film or design clothes",
    Q03: "I love art and computers but maths is not for me", Q04: "art is easy, maths is hard",
    Q05: "I designed the posters for our school fest", Q06: "make better posters and post them on instagram",
    Q12: "I really look up to Sabyasachi", "FU-ASPIRE": "his creativity, and yes I want to do similar work",
    Q07: "making things with my hands in a small team, in my own way, not stuck at a desk",
    Q08: "creating something new and having freedom", Q09: "design or fashion, but I am not sure yet",
    Q11: "no blood please, and not banking", "FU-REASON": "I just enjoy it",
  },
  pcm: {
    Q01: "I code small games in Scratch and solve puzzles", Q02: "build a robot or try coding an app",
    Q03: "maths, physics and computers", Q04: "maths and computers are easy for me",
    Q05: "I built a website for my school club", Q06: "set up an online order page on whatsapp",
    Q12: "no one in particular", Q07: "working on my own at a laptop, with clear steps",
    Q08: "understanding how things work and solving problems", Q09: "software or engineering",
    "Q10-SCI": "how software and data work", Q11: "I don't want to speak in public",
  },
  health: {
    Q01: "watching videos about animals and how bodies heal", Q02: "learn first aid or look after animals",
    Q03: "I like biology a lot", Q04: "biology is easy but maths is hard", Q05: "I helped my grandmother when she was sick",
    Q06: "offer healthy food and a first aid corner", Q12: "I want to become a doctor", "FU-ASPIRE": "helping people, and it is my own idea",
    Q07: "with people, helping them, moving around", Q08: "helping people", Q09: "doctor or nurse",
    "Q10-SCI": "how bodies and diseases work", Q11: "nothing really",
  },
  business: {
    Q01: "I help at my uncle's shop and sell things", Q02: "run a stall and organise an event",
    Q03: "I like economics and english", Q04: "economics is easy", Q05: "I organised our class trip and sold snacks",
    Q06: "check the prices and offer a deal", Q12: "Ratan Tata", "FU-ASPIRE": "how he built a business, but I want my own path",
    Q07: "meeting people, travelling, every day is different", Q08: "making my own decisions and challenges, and a good salary",
    Q09: "business or banking", "Q10-COM": "starting it and leading the team", Q11: "I hate blood",
  },
};

function talk(words) {
  const interview = createInterview({ sessionId: "s" });
  const asked = [];
  while (interview.current()) {
    const q = interview.current();
    asked.push(q);
    const r = interview.answer({ text: words[q.id] ?? "I'm not sure" });
    assert.equal(r.type, "accepted", q.id);
  }
  return { asked, ...interview.result() };
}
const topArea = (profile) => scoreClusters({ ...profile, sessionId: answerFingerprint(profile) })[0].clusterId;

// --- No suggested answers ---

const allQuestions = () => {
  const people = [aspiration({ type: "person", figureId: "ratan_tata", field: "business" }), aspiration({ type: "known_person" })];
  return [...CORE_QUESTIONS, ...PROBES, ...["Q02", "Q03", "Q05"].map((id) => clarifyQuestion(CORE_QUESTIONS.find((q) => q.id === id))),
    contradictionQuestion("computing"), reasonQuestion("design"), gapQuestion("design", "business"),
    aspirationQuestion(people), aspirationQuestion([aspiration({ type: "profession" })]), aspirationQuestion([aspiration({ type: "profession", clusterId: "health" })])];
};

test("no question lists answers or asks the student to pick from them", () => {
  for (const q of allQuestions()) {
    assert.doesNotMatch(q.text, /which of these|which side|which one|pick|choose|select|tap|options?\b|one of the following|either .* or/i, q.id);
    assert.equal((q.text.match(/\?/g) ?? []).length, 1, `${q.id}: one question at a time`);
    assert.match(q.text, /\?$/, q.id);
  }
});

test("no question names a study stream or pushes a career", () => {
  for (const q of allQuestions()) assert.doesNotMatch(q.text, /\b(PCM|PCB|commerce|arts stream|science stream|humanities|stream|you should|best career)\b/i, q.id);
});

// --- Free text still gives structured evidence ---

const CASES = { design: "design", pcm: "tech_data", health: "health", business: "business" };
for (const [name, area] of Object.entries(CASES)) {
  test(`typed answers only: the ${name} student's top area is ${area}`, () => {
    const { profile, asked } = talk(WORDS[name]);
    assert.equal(topArea(profile), area);
    assert.ok(profile.evidence.length >= 8, `${profile.evidence.length} signals`);
    assert.ok(profile.evidence.every((e) => ["free_text", "followup"].includes(e.kind)), "every signal came from the student's words");
    assert.ok(profile.evidence.every((e) => !e.quote || e.quote.split(" ").length <= 4), "only the matched words are kept");
    const scored = asked.map((q) => q.id).filter((id) => !/^(Q13|Q14|DS-.+)$/.test(id)); // discovery questions are never scored
    assert.ok(scored.length >= 12 && scored.length <= 16, `${asked}`);
  });
}

test("typed answers fill work style, strengths, motivations, avoidance and aspirations", () => {
  const design = talk(WORDS.design);
  const style = Object.fromEntries(Object.entries(design.profile.workStyle).map(([id, t]) => [id, t.value]));
  assert.deepEqual(style, { hands_on: 1, people: 1, open_ended: 1 }); // "not stuck at a desk" says nothing about being outdoors
  assert.deepEqual(design.profile.observedStrengths.map((s) => s.strength), ["creating"]);
  assert.deepEqual(design.ruledOut.clusterIds, ["finance"]);
  assert.deepEqual(design.profile.constraints.avoidConditions, ["medical_settings"]);
  assert.deepEqual(design.profile.aspirations.map((a) => [a.figureId, a.qualities, a.similarWork]), [["sabyasachi_mukherjee", ["creativity"], "yes"]]);
  assert.match(design.summary.unclear.join(" "), /future plan is still open/);

  const pcm = talk(WORDS.pcm);
  assert.deepEqual([pcm.profile.workStyle.people.value, pcm.profile.workStyle.hands_on.value, pcm.profile.workStyle.open_ended.value], [-1, -1, -1]);
  assert.deepEqual(pcm.profile.constraints.avoidConditions, ["public_speaking"]);
  assert.equal(pcm.profile.aspirations.length, 0);

  const business = talk(WORDS.business);
  assert.equal(business.profile.lifestyle.steadyIncomeImportant, true);
  assert.equal(business.profile.aspirations[0].similarWork, "no");
  assert.ok(business.profile.motivations.independence.value > 0 && business.profile.motivations.challenge.value > 0);
});

test("the stream engine still works on typed answers", () => {
  const pcm = talk(WORDS.pcm).profile;
  const { streamScores } = scoreStreams({ ...pcm, sessionId: answerFingerprint(pcm) });
  assert.equal(streamScores[0].streamId, "PCM");
});

test("an unsure student is never pushed: every answer is accepted and nothing is guessed", () => {
  const { profile, asked, summary } = talk({});
  assert.equal(profile.evidence.length, 0);
  assert.equal(profile.interviewStatus, "complete");
  assert.ok(!asked.some((q) => q.id.startsWith("FU-CLARIFY-Q02") || q.id.startsWith("FU-CLARIFY-Q03")), "'not sure' was asked again");
  assert.ok(profile.answerIds.some((id) => id.endsWith(".unsure")));
  assert.ok(summary.unclear.length > 0);
});

test("follow-ups adapt to what was actually said", () => {
  const curious = talk({ ...WORDS.design, Q09: "law, maybe" });
  assert.ok(curious.asked.some((q) => q.id === "FU-REASON" && /law and government/i.test(q.text)));
  const inspired = talk({ ...WORDS.business, Q12: "Mary Kom" });
  assert.match(inspired.asked.find((q) => q.id === "FU-ASPIRE").text, /^What inspires you most about Mary Kom,/);
});

test("negative sentences are read the right way round", () => {
  const q07 = CORE_QUESTIONS.find((q) => q.id === "Q07");
  const meaning = (text) => optionsFromText(q07, text).map(({ part, option }) => `${part}.${option.id}`).sort();
  assert.deepEqual(meaning("I don't want to work alone"), ["people.a"]);
  assert.deepEqual(meaning("I'd hate sitting at a desk all day"), ["hands_on.a"]);
  assert.deepEqual(meaning("outdoors with a team"), ["outdoors.a", "people.a"]);
  const contra = contradictionQuestion("computing");
  const said = (text) => optionsFromText(contra, text).map(({ option }) => option.id);
  assert.deepEqual(said("not always"), ["sometimes"]);
  assert.deepEqual(said("I don't really enjoy it"), ["no"]);
  assert.deepEqual(said("yes, I love it"), ["yes"]);
});

test("a family's wish typed in a follow-up is recorded but never scored", () => {
  const { profile } = talk({ ...WORDS.design, Q09: "law", "FU-REASON": "my parents suggested it" });
  assert.ok(profile.statedAspirations.some((a) => a.clusterId === "law_policy" && a.source === "family_expectation"));
  assert.ok(!profile.statedAspirations.some((a) => a.clusterId === "law_policy" && a.source === "own_choice"));
});
