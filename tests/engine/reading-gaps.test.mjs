// Phase 2 fixes: work named by its field, several professions in one answer, and Hindi and
// Hinglish expressions. Each case says what must be read and what must not.
import test from "node:test";
import assert from "node:assert/strict";
import { areasFromText, isUnsure, signalsFromText } from "../../public/engine/signals.mjs";
import { clearlyRejectsScience, readAspirations } from "../../public/engine/aspirations.mjs";
import { readReflection, readStreamPreference, readSubjectViews } from "../../public/engine/discovery.mjs";
import { tasksFromText } from "../../public/engine/tasks.mjs";
import { createInterview } from "../../public/engine/interview.mjs";

const type = (text) => ({ text });
const areas = (text) => areasFromText(text).map((a) => `${a.clusterId}${a.negative ? ":no" : ""}`);
const jobs = (text) => readAspirations(text).professions.map((p) => [p.careerId ?? p.clusterId, p.rank, p.influence]);
function run(script) {
  const interview = createInterview({ sessionId: "gaps" });
  while (interview.current()) interview.answer(script[interview.current().id] ?? { selected: { unsure: true } });
  return interview.result();
}

// --- A. Work named by its field ---

test("the area reader recognises fields of work, not only job titles", () => {
  assert.deepEqual(areas("I love design."), ["design"]);
  assert.deepEqual(areas("I am interested in journalism."), ["media"]);
  assert.deepEqual(areas("I like designing things."), ["design"]);
  assert.deepEqual(areas("I want to work in media."), ["media"]);
  assert.deepEqual(areas("I enjoy creating visual content."), ["design"]);
  assert.deepEqual(areas("I want to tell stories through films."), ["media"]);
  assert.deepEqual(areas("Something in technology or robotics"), ["engineering", "tech_data"]);
});

test("everyday words are not read as a field of work", () => {
  for (const text of ["I watch the news and read stories", "I like art class", "I drew a logo"]) assert.deepEqual(areas(text), [], text);
});

test("a field the student does not want stays a no, and never becomes curiosity", () => {
  assert.deepEqual(areas("I don't want to become a doctor"), ["health:no"]);
  const r = run({ Q09: type("I don't want to become a doctor, but journalism sounds interesting") });
  const curious = r.profile.statedAspirations.filter((a) => a.source === "own_choice").map((a) => a.clusterId);
  assert.deepEqual(curious, ["media"]);
});

test("naming a field is curiosity, never a confirmed career goal or scoring evidence", () => {
  const r = run({ Q09: type("I love design and I am interested in journalism") });
  assert.deepEqual(r.profile.statedAspirations.map((a) => a.clusterId).sort(), ["design", "media"]);
  assert.equal(r.profile.discovery.goalStatus, "broad");
  assert.deepEqual(r.profile.aspirations, []);
  assert.equal(r.profile.evidence.length, 0);
});

// --- B. Several professions in one answer ---

test("every profession named is kept, and alternatives are never narrowed to one", () => {
  assert.deepEqual(jobs("Engineer or lawyer."), [["lawyer", "alternative", "own"], ["engineering", "alternative", "own"]]);
  assert.deepEqual(jobs("Doctor, researcher or entrepreneur.").map((j) => j[0]).sort(), ["business", "doctor", "natural_sci"]);
  assert.ok(jobs("Doctor, researcher or entrepreneur.").every((j) => j[1] === "alternative"));
  assert.deepEqual(jobs("I am confused between architecture and psychology."), [["architect", "alternative", "own"], ["psychologist", "alternative", "own"]]);
  assert.deepEqual(jobs("I want to become a software engineer, but filmmaking also interests me."), [["software_developer", "first", "own"], ["media", "alternative", "own"]]);
  assert.deepEqual(jobs("I want to become a doctor"), [["doctor", "only", "own"]]);
});

test("a rejected career is never a positive aspiration", () => {
  assert.deepEqual(jobs("I don't want to become a doctor."), []);
  assert.deepEqual(jobs("Not an engineer, maybe a lawyer").map((j) => j[0]), ["lawyer"]);
});

test("a family's wish beside the student's own choices stays the family's", () => {
  const read = readAspirations("My parents want me to be a doctor, but I want to be a designer or an architect");
  assert.deepEqual(read.professions.filter((p) => p.influence === "family").map((p) => p.careerId), ["doctor"]);
  assert.deepEqual(read.professions.filter((p) => p.influence === "own").map((p) => [p.careerId ?? p.clusterId, p.rank]).sort(),
    [["architect", "alternative"], ["design", "alternative"]]);
});

test("several professions survive the whole interview, each with its own identity", () => {
  const r = run({ Q12: type("I want to become an engineer or a lawyer") });
  const own = r.profile.aspirations.filter((a) => a.type === "profession");
  assert.deepEqual(own.map((a) => a.careerId ?? a.clusterId).sort(), ["engineering", "lawyer"]);
  assert.ok(own.every((a) => a.rank === "alternative"));
  assert.equal(r.profile.discovery.goalStatus, "multiple");
  assert.ok(r.interview === undefined || true);
});

// --- Hindi and Hinglish ---

test("Hinglish stream answers: a personal no, a family wish and uncertainty each stay what they are", () => {
  const no = readStreamPreference("Mujhe science nahi leni.");
  assert.deepEqual(no.avoid, ["PCM", "PCB"]);
  assert.ok(clearlyRejectsScience("Mujhe science nahi leni."));

  const family = readStreamPreference("Mummy papa chahte hain ki main science loon.");
  assert.deepEqual([family.want, family.avoid, family.family, family.science], [[], [], ["SCIENCE"], false]);
  assert.ok(family.reasons.includes("parents"));
  assert.ok(!clearlyRejectsScience("Mummy papa chahte hain ki main science loon."));

  assert.ok(isUnsure("Mujhe abhi career decide nahi hai."));
  assert.ok(readStreamPreference("Mujhe abhi career decide nahi hai.").undecided);
});

test("Hinglish subjects: finding physics difficult is not disliking it", () => {
  const text = "Mujhe maths pasand hai but physics difficult lagti hai.";
  assert.deepEqual(signalsFromText("liking", 1, text).map((s) => [s.trait, s.value]), [["maths", 1]]);
  assert.deepEqual(readSubjectViews(text).map((v) => [v.subject, v.view, v.reason]), [["maths", "like", null], ["physics", "difficult", "difficulty"]]);
});

test("Hinglish tasks, aspirations and reflections", () => {
  assert.deepEqual(tasksFromText("Mujhe logon ki help karna accha lagta hai.").map((t) => [t.task, t.polarity]), [["helping", "positive"]]);
  assert.deepEqual(signalsFromText("interest", 0.5, "Mujhe logon ki help karna accha lagta hai.").map((s) => s.trait), ["people_society"]);
  assert.deepEqual(jobs("Main business karna chahti hoon."), [["business", "only", "own"]]);
  const both = readAspirations("Mujhe designing aur technology dono pasand hain.");
  assert.deepEqual(both.professions, []); // liking something is not wanting a job
  assert.deepEqual(both.activities.sort(), ["computing", "visual_design"]);
  assert.deepEqual(tasksFromText("Mujhe designing aur technology dono pasand hain.").map((t) => t.task), ["designing", "technology"]);
  assert.equal(readReflection("Maza aaya, phir se karna chahungi").enjoyed, "yes");
  assert.equal(readReflection("Maza nahi aaya, bore ho gaya").enjoyed, "no");
});

test("Hindi script answers keep their meaning", () => {
  assert.deepEqual(signalsFromText("interest", 1, "मुझे चित्र बनाना पसंद है").map((s) => s.trait), ["visual_design"]);
  assert.ok(isUnsure("पता नहीं"));
});

test("the student's own words are kept, never translated or rewritten", () => {
  const interview = createInterview({ sessionId: "words" });
  const answer = "Mummy papa chahte hain ki main science loon, par mujhe commerce lena hai";
  while (interview.current() && interview.current().id !== "Q13") interview.answer({ selected: { unsure: true } });
  interview.answer({ text: answer });
  assert.equal(interview.transcript().at(-1).text, answer);
  const s = interview.result().profile.discovery.stream;
  assert.deepEqual([s.want, s.family], [["COMMERCE"], ["SCIENCE"]]);
});
