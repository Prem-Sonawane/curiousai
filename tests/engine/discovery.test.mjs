// The discovery conversation: goals, stream plans, Class 11 subjects, the future self, the work
// behind a title, and career experiments. None of it may ever become scoring evidence.
import test from "node:test";
import assert from "node:assert/strict";
import { createInterview } from "../../public/engine/interview.mjs";
import { DISCOVERY_QUESTIONS, experimentQuestion, goalQuestion, reflectQuestion, streamReasonQuestion, subjectQuestion } from "../../public/engine/questions.mjs";
import { readFutureSelf, readReflection, readStreamPreference, readSubjectViews } from "../../public/engine/discovery.mjs";
import { tasksFromText } from "../../public/engine/tasks.mjs";
import { validateInterpretation } from "../../public/engine/interpretation.mjs";
import { answerFingerprint } from "../../public/engine/profile.mjs";
import { scoreClusters } from "../../public/engine/score-clusters.mjs";
import { scoreStreams } from "../../public/engine/score-streams.mjs";
import { STUDENTS } from "./students.mjs";
import { THIN } from "./scenario-profiles.mjs";

const type = (text) => ({ text });
const UNSURE = { selected: { unsure: true } };

function run(script = {}, sessionId = "d") {
  const interview = createInterview({ sessionId });
  for (let i = 0; interview.current(); i++) {
    assert.ok(i < 40, "interview never ended");
    const q = interview.current();
    const answer = typeof script[q.id] === "function" ? script[q.id](q) : script[q.id];
    assert.equal(interview.answer(answer ?? UNSURE).type, "accepted", q.id);
  }
  return { interview, ids: interview.askedIds(), ...interview.result() };
}
const d = (r) => r.profile.discovery;

// --- Questions ---

test("discovery questions ask one thing, are shown in the engine's own words, and offer no answers", () => {
  const all = [...DISCOVERY_QUESTIONS, streamReasonQuestion("PCM"), streamReasonQuestion("SEVERAL"), goalQuestion({ careerId: "doctor" }),
    subjectQuestion("maths"), experimentQuestion("business"), reflectQuestion("business")];
  for (const q of all) {
    assert.equal(q.text.match(/\?/g).length, 1, q.id);
    assert.ok(q.fixedWording && q.isDiscovery && q.parts.length === 0, q.id);
  }
  assert.equal(DISCOVERY_QUESTIONS[0].text, "Have you already thought about which stream you would like to choose after Class 10?");
  assert.match(experimentQuestion("business").text, /Rs 50,000 to launch a product for students/);
});

// --- Goals ---

test("a student with an established goal is asked what the work involves, not only the title", () => {
  const r = run({ ...STUDENTS.health.script, Q12: type("I want to become a doctor since childhood"), "DS-GOAL": type("I would examine patients, help people get better and solve what is wrong with them") });
  assert.ok(r.ids.includes("DS-GOAL"), `${r.ids}`);
  assert.equal(d(r).goalStatus, "specific");
  assert.ok(d(r).goal.describesTasks);
  assert.ok(d(r).goal.tasks.includes("helping") && d(r).goal.attraction === "work");
});

test("a goal valued for its title is noted, without being treated as a dislike", () => {
  const r = run({ Q12: type("I want to become a doctor"), "DS-GOAL": type("Doctors get a lot of respect and money") });
  assert.equal(d(r).goal.attraction, "prestige");
  assert.equal(d(r).goal.describesTasks, false);
  assert.equal(r.profile.evidence.length, 0);
});

test("a student without a goal is not pushed to name one", () => {
  const r = run({ Q12: type("No one in particular"), Q09: type("I have no idea yet") });
  assert.equal(d(r).goalStatus, "none");
  assert.ok(!r.ids.includes("DS-GOAL"));
});

test("a student with several goals is recorded as having several", () => {
  const r = run({ Q12: type("I want to become a lawyer"), Q09: type("I am also curious about being a designer or a journalist") });
  assert.equal(d(r).goalStatus, "multiple");
});

// --- Stream plans ---

test("a student who has decided is asked why only if they have not said", () => {
  const decided = run({ Q13: type("PCM, because I love maths and physics") });
  assert.equal(d(decided).stream.status, "decided");
  assert.deepEqual(d(decided).stream.want, ["PCM"]);
  assert.ok(d(decided).stream.reasons.includes("own_interest"));
  assert.ok(!decided.ids.includes("DS-STREAM-WHY"));

  const unexplained = run({ Q13: type("PCB"), "DS-STREAM-WHY": type("My friends are all taking it and it has the most scope") });
  assert.ok(unexplained.ids.includes("DS-STREAM-WHY"));
  assert.deepEqual(d(unexplained).stream.reasons.sort(), ["peers", "prestige"]);
});

test("an uncertain student is accepted as undecided and never asked to justify a choice", () => {
  const r = run({ Q13: type("I have not decided yet, not sure") });
  assert.equal(d(r).stream.status, "undecided");
  assert.ok(!r.ids.includes("DS-STREAM-WHY"));
});

test("a student confused between streams is recorded as such", () => {
  const r = run({ Q13: type("I am confused between commerce and arts") });
  assert.equal(d(r).stream.status, "confused");
  assert.deepEqual(d(r).stream.want.sort(), ["ARTS", "COMMERCE"]);
});

test("a stream named earlier is not asked about again", () => {
  const r = run({ Q09: type("I want to take commerce and become a CA because I enjoy accounts") });
  assert.ok(!r.ids.includes("Q13"), `${r.ids}`);
  assert.deepEqual(d(r).stream.want, ["COMMERCE"]);
});

test("a family's wish for a stream is never the student's own preference", () => {
  const r = run({ Q13: type("Papa chahte hain PCB lu, mujhe pata nahi") });
  assert.deepEqual(d(r).stream.want, []);
  assert.deepEqual(d(r).stream.family, ["PCB"]);
  assert.ok(d(r).stream.reasons.includes("parents"));
});

test("doubt about Science is not a rejection of Science", () => {
  const r = run({ Q13: type("Maybe science, but I am not confident I am good enough") });
  assert.equal(r.ruledOut.science, false);
  assert.deepEqual(d(r).stream.avoid, []);
  assert.equal(d(r).stream.status, "considering_science");
});

test("a change of plan during the chat is kept as history", () => {
  // Q14 comes before Q09 in the journey, so the first plan is said in Q14 and the change in Q09.
  const r = run({ Q14: type("I want PCM because I like maths"), Q09: type("Actually I want to take commerce now, accountancy sounds interesting") });
  assert.deepEqual(d(r).stream.want, ["COMMERCE"]);
  assert.deepEqual(d(r).stream.history.map((h) => [h.from, h.to]), [["PCM", "COMMERCE"]]);
});

test("Hinglish answers about streams and subjects are understood", () => {
  const r = run({ Q13: type("Mujhe commerce lena hai kyunki business pasand hai"), Q14: type("Accounts accha lagta hai, biology pasand nahi") });
  assert.deepEqual(d(r).stream.want, ["COMMERCE"]);
  assert.ok(d(r).stream.reasons.includes("own_interest"));
  assert.ok(d(r).subjects.accountancy.views.includes("like"));
  assert.ok(d(r).subjects.biology.views.includes("dislike"));
});

// --- Subjects and contradictions ---

test("a subject disliked earlier but enjoyed now is explored, and exam pressure is told apart from dislike", () => {
  const r = run({
    Q03: type("Maths is not for me"),
    Q14: type("I actually enjoy solving maths problems, and physics is interesting"),
    "DS-SUBJECT": type("It is the exams and marks I hate, not maths itself"),
  });
  assert.ok(r.ids.includes("DS-SUBJECT"), `${r.ids}`);
  assert.deepEqual(d(r).subjectNotes.map((n) => [n.subject, n.reason]), [["maths", "exam_pressure"]]);
});

test("unusual wording still gives subject views", () => {
  assert.deepEqual(readSubjectViews("Geography? Total snooze. Psychology though, sounds interesting").map((v) => [v.subject, v.view]),
    [["psychology", "curious"]]);
  assert.deepEqual(readSubjectViews("I am fine with chemistry and I don't mind economics").map((v) => [v.subject, v.view]),
    [["chemistry", "willing"], ["economics", "willing"]]);
});

// --- Future self and tasks ---

test("the future self is asked about during the main conversation, with one follow-up only if it is thin", () => {
  const thin = run({ Q07: type("At a desk") });
  assert.ok(thin.ids.indexOf("Q07") < thin.ids.indexOf("DS-FUTURE") && thin.ids.indexOf("DS-FUTURE") < thin.ids.indexOf("Q08"), `${thin.ids}`);
  const full = run({ Q07: type("Running my own startup in an office, leading a small team, building apps that help farmers") });
  assert.ok(!full.ids.includes("DS-FUTURE"));
  assert.deepEqual([d(full).future.independence, d(full).future.leads], ["own", true]);
  assert.ok(d(full).future.impact.includes("help_people") && d(full).future.industries.includes("tech_data"));
});

test("task preferences are kept as positive, negative or uncertain, and a family's wish is not one", () => {
  const read = Object.fromEntries(tasksFromText("I love explaining things to my brother. I hate organising events. Maybe coding. My parents want me to help patients.").map((t) => [t.task, t.polarity]));
  assert.deepEqual(read, { teaching: "positive", organising: "negative", technology: "uncertain" });
});

// --- Experiments ---

test("a career activity is offered only when the evidence is thin, and always followed by a reflection", () => {
  const thin = run({ ...THIN, "DS-EXPERIMENT": type("I would make a cheap stationery kit and sell it on WhatsApp groups to students"), "DS-REFLECT": type("It was fun, I would do this again often") });
  assert.ok(thin.ids.includes("DS-EXPERIMENT") && thin.ids.indexOf("DS-REFLECT") === thin.ids.indexOf("DS-EXPERIMENT") + 1, `${thin.ids}`);
  const [e] = d(thin).experiments;
  assert.ok(e.engaged && e.tasks.length > 0 && ["supports", "unclear"].includes(e.signal), JSON.stringify(e));
  // A student whose evidence is already clear is not given an activity.
  assert.ok(!run(STUDENTS.pcm.script).ids.includes("DS-EXPERIMENT"));
  // Nor is a student who has been unsure most of the time: it would only add length.
  assert.ok(!run({}).ids.includes("DS-EXPERIMENT"));
});

test("an activity the student did not enjoy counts against, and one never becomes scoring evidence", () => {
  const r = run({ ...THIN, "DS-EXPERIMENT": type("I would think about it and then try something"), "DS-REFLECT": type("Not really, it felt boring") });
  if (!r.ids.includes("DS-EXPERIMENT")) return;
  assert.equal(d(r).experiments[0].signal, "against");
  assert.ok(r.profile.evidence.every((e) => !e.questionId.startsWith("DS-")));
});

test("an activity is never set in an area the student wants to avoid", () => {
  for (const area of ["business", "finance"]) {
    const r = run({ Q11: { selected: { area: [area] } } });
    for (const e of d(r).experiments) assert.notEqual(e.clusterId, area);
  }
});

// --- Scoring stays untouched ---

test("discovery answers never change scoring evidence, the fingerprint, or any fit", () => {
  for (const { script } of Object.values(STUDENTS)) {
    const quiet = run(script);
    const talkative = run({
      ...script,
      Q13: type("I want PCB because I love biology and want to be a doctor"), Q14: type("I love biology, chemistry is hard, I hate accountancy"),
      "DS-FUTURE": type("Leading a team in a hospital and helping people"), "DS-STREAM-WHY": type("I enjoy it"),
      "DS-EXPERIMENT": type("I would test it carefully and compare results over a week"), "DS-REFLECT": type("Yes I enjoyed it, again often"),
    });
    assert.deepEqual(talkative.profile.evidence, quiet.profile.evidence);
    assert.equal(answerFingerprint(talkative.profile), answerFingerprint(quiet.profile));
    assert.deepEqual(scoreClusters(talkative.profile), scoreClusters(quiet.profile));
    assert.deepEqual(scoreStreams(talkative.profile).streamScores, scoreStreams(quiet.profile).streamScores);
  }
});

// --- AI readings of discovery answers are checked like any other ---

test("an AI reading of a discovery answer is checked: no invented quotes, family stays family", () => {
  const q = DISCOVERY_QUESTIONS[0];
  const answer = "My mother wants PCB but I want commerce because I like business";
  const { ok, value } = validateInterpretation({
    quality: "useful", concern: false, evidence: [{ group: "interest", trait: "money_trade", polarity: "positive", certainty: "clear", owner: "student", quote: "business" }],
    streamPreference: { want: ["COMMERCE", "PCB", "HACKED"], avoid: [], family: ["PCB"] }, streamReasons: ["own_interest", "made_up"],
    tasks: [{ task: "leading", polarity: "positive", quote: "I lead my school" }, { task: "communicating", polarity: "positive", quote: "like business" }],
    subjectViews: [{ subject: "maths", view: "like" }],
  }, q, answer);
  assert.ok(ok);
  assert.deepEqual(value.evidence, []); // a discovery question never yields scoring evidence
  assert.deepEqual(value.streamPreference.want, ["COMMERCE", "PCB"]);
  assert.deepEqual(value.streamPreference.family, ["PCB"]);
  assert.deepEqual(value.streamReasons, ["own_interest"]);
  assert.deepEqual(value.tasks.map((t) => t.task), ["communicating"]); // the invented quote was dropped
  assert.equal(value.subjectViews, undefined); // not a question about subjects
});

test("a family stream from the AI reading is kept apart in the interview too", () => {
  const interview = createInterview({ sessionId: "ai" });
  while (interview.current()?.id !== "Q13") interview.answer(UNSURE);
  const answer = "Mummy says PCB, I want arts because I love history";
  const reading = { quality: "useful", concern: false, evidence: [], streamPreference: { want: ["ARTS", "PCB"], avoid: [], family: ["PCB"] }, streamReasons: ["own_interest", "parents"] };
  assert.equal(interview.answer({ text: answer, interpretation: reading }).readBy, "ai");
  const s = interview.result().profile.discovery.stream;
  assert.ok(s.want.includes("ARTS") && s.family.includes("PCB"));
});

test("readers on their own", () => {
  assert.deepEqual(readStreamPreference("Not commerce. Arts maybe.").avoid, ["COMMERCE"]);
  assert.equal(readReflection("thoda thoda, some parts were fun").enjoyed, "mixed");
  assert.equal(readFutureSelf("in a hospital helping patients").environments[0], "hospital");
});
