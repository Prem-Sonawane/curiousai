// Runs firestore.rules in the local Firestore emulator. Never contacts a real project:
// IDs starting with "demo-" cannot reach live Firebase. All data here is made up.
// Run from the repository root with: npm run test:rules
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/firestore";

firebase.setLogLevel("silent"); // denied requests are expected here

const RULES = process.env.RULES_UNDER_TEST ?? new URL("../../firestore.rules", import.meta.url);
const PHONE = "9000000001";
const now = () => firebase.firestore.FieldValue.serverTimestamp();

let env;
let anonymous, student, sibling, outsider, admin;

// Exactly what createSessionRequest() in public/script.js writes.
const request = (uid, change = {}) => ({
  uid, name: "Test Student", age: "15", phone: PHONE, email: "student@example.invalid",
  city: "Test City", status: "pending", createdAt: now(), rejectionReason: "", ...change,
});
const without = (field) => { const r = request("student"); delete r[field]; return r; };

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-curious-minds",
    firestore: { rules: readFileSync(RULES, "utf8") },
  });
  const db = (uid, token) => env.authenticatedContext(uid, token).firestore();
  anonymous = env.unauthenticatedContext().firestore();
  student = db("student", { phone_number: `+91${PHONE}` });
  sibling = db("sibling", { phone_number: `+91${PHONE}` }); // valid phone, different account
  // Signed in with an email that looks like an admin's, but not on the allowlist.
  outsider = db("outsider", { email: "admin@example.invalid", email_verified: true, admin: true });
  admin = db("admin", { email: "someone@example.invalid" });
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await db.doc("admins/admin").set({ note: "made up" });
    await db.doc("sessionRequests/other").set(request("other", { phone: "9000000002" }));
    await db.doc("completedSessions/report-1").set({ uid: "student", name: "Test Student" });
    await db.doc("settings/global").set({ autoApprove: true });
  });
});

after(() => env?.cleanup());

const addOwnRequest = () => student.doc("sessionRequests/student").set(request("student"));
const everything = ["admins/admin", "sessionRequests/other", "completedSessions/report-1", "settings/global", "unlisted/doc"];

async function deniedEverywhere(db) {
  for (const path of everything) {
    const collection = path.split("/")[0];
    await assertFails(db.doc(path).get());
    await assertFails(db.collection(collection).get());
    await assertFails(db.doc(path).set({ a: 1 }));
    await assertFails(db.doc(path).update({ a: 1 }));
    await assertFails(db.doc(path).delete());
    await assertFails(db.collection(collection).add({ a: 1 }));
  }
}

test("anonymous visitors are denied everywhere", async () => {
  await deniedEverywhere(anonymous);
  await assertFails(anonymous.doc("sessionRequests/student").set(request("student")));
});

test("a signed-in user who is not on the allowlist cannot reach admin data", async () => {
  // An admin-looking email and an "admin" token claim must make no difference.
  await deniedEverywhere(outsider);
});

// --- Student requests ---

// Older page: one request stored under the uid. Kept for existing records, and accepted during
// the switch to one registration per student (firestore.rules, TRANSITION ONLY).
test("a student can create and read their own pending request", async () => {
  await assertSucceeds(student.doc("sessionRequests/student").get()); // allowed before it exists
  await assertSucceeds(addOwnRequest());
  await assertSucceeds(student.doc("sessionRequests/student").get());
});

test("a student cannot approve, change, replace or delete their request", async () => {
  await addOwnRequest();
  const own = student.doc("sessionRequests/student");
  await assertFails(own.update({ status: "approved" }));
  await assertFails(own.update({ status: "rejected" }));
  await assertFails(own.update({ name: "New Name" }));
  await assertFails(own.update({ uid: "other" }));
  await assertFails(own.set(request("student")));
  await assertFails(own.set({ status: "approved" }, { merge: true }));
  await assertFails(own.delete());
});

test("a student cannot reach another student's request, or list any", async () => {
  await assertFails(sibling.doc("sessionRequests/student").set(request("student")));
  await assertFails(sibling.doc("sessionRequests/student").set(request("sibling")));
  await assertFails(student.doc("sessionRequests/other").get());
  await assertFails(student.doc("sessionRequests/other").update({ status: "approved" }));
  await assertFails(student.doc("sessionRequests/other").delete());
  await assertFails(student.collection("sessionRequests").get());
  await assertFails(student.collection("sessionRequests").where("uid", "==", "student").get());
});

const badRequests = {
  "already approved": request("student", { status: "approved" }),
  "already rejected": request("student", { status: "rejected" }),
  "unknown status": request("student", { status: "PENDING" }),
  "another owner": request("other"),
  "extra field": request("student", { isAdmin: true }),
  "forged id field": request("student", { id: "other" }),
  "rejection reason filled in": request("student", { rejectionReason: "x" }),
  "time chosen by the student": request("student", { createdAt: new Date(0) }),
  "phone not verified by OTP": request("student", { phone: "9000000002" }),
  "phone with letters": request("student", { phone: "90000abc01" }),
  "age as a number": request("student", { age: 15 }),
  "age out of range": request("student", { age: "21" }),
  "age below range": request("student", { age: "9" }),
  "empty name": request("student", { name: "" }),
  "long name": request("student", { name: "x".repeat(101) }),
  "name as a map": request("student", { name: { a: 1 } }),
  "long city": request("student", { city: "x".repeat(151) }),
  "city as a list": request("student", { city: ["x"] }),
  "invalid email": request("student", { email: "not an email" }),
  "long email": request("student", { email: `${"x".repeat(250)}@a.in` }),
};
for (const field of Object.keys(request("student"))) badRequests[`missing ${field}`] = without(field);

test("a student cannot create a malformed request", async () => {
  for (const [why, data] of Object.entries(badRequests)) {
    await assertFails(student.doc("sessionRequests/student").set(data)).catch((e) => {
      throw new Error(`accepted: ${why}`, { cause: e });
    });
  }
});

test("requests at the limits, and in Hindi, are accepted", async () => {
  for (const change of [
    { name: "x".repeat(100), city: "x".repeat(150), email: `${"x".repeat(249)}@a.in`.slice(-254) },
    { name: "प्रिया शर्मा", city: "पुणे", age: "10" },
    { age: "20" },
  ]) {
    await assertSucceeds(student.doc("sessionRequests/student").set(request("student", change)));
    await env.withSecurityRulesDisabled((c) => c.firestore().doc("sessionRequests/student").delete());
  }
});

test("a user without a verified phone number cannot create a request", async () => {
  await assertFails(outsider.doc("sessionRequests/outsider").set(request("outsider")));
});

// --- Several students sharing one verified phone ---
// "student" and "sibling" are two Firebase accounts. Asha and Ravi are two students who both
// registered with the "student" phone, so they share its account. Each has her or his own
// registration document, ID and decision.

const ASHA = "AshaRegistration0001";
const RAVI = "RaviRegistration0002";
const registration = (id, change = {}) => ({ ...request("student", change), registrationId: id, ...(change.registrationId ? { registrationId: change.registrationId } : {}) });
// What the page does: the registration and the phone's counter, in one write.
async function register(db, id, data, count) {
  const batch = db.batch();
  if (count !== undefined) batch.set(db.doc("registrationCounts/student"), { count });
  batch.set(db.doc(`sessionRequests/${id}`), data);
  return batch.commit();
}
const asha = () => register(student, ASHA, registration(ASHA, { name: "Asha" }), 1);
const ravi = () => register(student, RAVI, registration(RAVI, { name: "Ravi" }), 2);

test("shared phone: two students each get their own registration", async () => {
  await assertSucceeds(asha());
  await assertSucceeds(ravi());
  const names = async (id) => (await student.doc(`sessionRequests/${id}`).get()).data().name;
  assert.deepEqual([await names(ASHA), await names(RAVI)], ["Asha", "Ravi"]);
  // The phone can list its own registrations, so a returning student can choose theirs.
  const own = await student.collection("sessionRequests").where("uid", "==", "student").limit(50).get();
  assert.deepEqual(own.docs.map((d) => d.id).sort(), [ASHA, RAVI]);
});

test("shared phone: no registration can be overwritten, changed or deleted by the phone", async () => {
  await asha();
  await ravi();
  const a = student.doc(`sessionRequests/${ASHA}`);
  // Ravi's session cannot replace or edit Asha's details or decision, with or without a counter step.
  await assertFails(a.set(registration(ASHA, { name: "Ravi" })));
  await assertFails(register(student, ASHA, registration(ASHA, { name: "Ravi" }), 3));
  await assertFails(a.update({ name: "Ravi" }));
  await assertFails(a.update({ status: "approved" }));
  await assertFails(a.update({ autoAdmitted: true }));
  await assertFails(a.delete());
  assert.equal((await a.get()).data().name, "Asha");
});

test("shared phone: an admin decides each registration on its own", async () => {
  await asha();
  await ravi();
  await assertSucceeds(admin.doc(`sessionRequests/${ASHA}`).update({ status: "approved" }));
  const status = async (id) => (await admin.doc(`sessionRequests/${id}`).get()).data().status;
  assert.deepEqual([await status(ASHA), await status(RAVI)], ["approved", "pending"]);
  await assertSucceeds(admin.doc(`sessionRequests/${RAVI}`).update({ status: "rejected", rejectionReason: "" }));
  assert.deepEqual([await status(ASHA), await status(RAVI)], ["approved", "rejected"]);
  // The dashboard's queries see both, as separate requests.
  const approved = await admin.collection("sessionRequests").where("status", "==", "approved").orderBy("createdAt", "desc").get();
  assert.deepEqual(approved.docs.map((d) => d.id), [ASHA]);
});

test("another phone cannot see, list, create or change these registrations", async () => {
  await asha();
  await assertFails(sibling.doc(`sessionRequests/${ASHA}`).get());
  await assertFails(sibling.collection("sessionRequests").where("uid", "==", "student").limit(50).get());
  await assertFails(sibling.collection("sessionRequests").limit(50).get());
  await assertFails(sibling.doc(`sessionRequests/${ASHA}`).update({ status: "approved" }));
  await assertFails(sibling.doc("registrationCounts/student").get());
  await assertFails(sibling.doc("registrationCounts/student").set({ count: 2 }));
  // Nor create one claiming the student's phone account, or with the student's number.
  const batch = sibling.batch();
  batch.set(sibling.doc("registrationCounts/sibling"), { count: 1 });
  batch.set(sibling.doc(`sessionRequests/${RAVI}`), registration(RAVI));
  await assertFails(batch.commit());
  // Listing is only for the phone's own registrations, and never unbounded.
  await assertFails(student.collection("sessionRequests").limit(50).get());
  await assertFails(student.collection("sessionRequests").where("uid", "==", "student").get());
  await assertFails(student.collection("sessionRequests").where("uid", "==", "student").limit(51).get());
});

test("a new registration needs a proper ID, the verified phone, and one step of the counter", async () => {
  await assertFails(register(student, ASHA, registration(ASHA))); // no counter step
  await assertFails(register(student, ASHA, registration(ASHA), 2)); // skipped a step
  await assertFails(register(student, ASHA, registration(RAVI), 1)); // ID field does not match
  await assertFails(register(student, ASHA, request("student"), 1)); // no registrationId
  await assertFails(register(student, "short-id", registration("short-id"), 1));
  await assertFails(register(student, "AshaRegistration000!", registration("AshaRegistration000!"), 1));
  await assertFails(register(student, ASHA, registration(ASHA, { phone: "9000000002" }), 1)); // not the OTP number
  await assertFails(register(student, ASHA, registration(ASHA, { status: "approved" }), 1));
  await assertFails(register(student, ASHA, { ...registration(ASHA), uid: "sibling" }, 1));
  for (const [why, data] of Object.entries(badRequests)) {
    await assertFails(register(student, ASHA, { ...data, registrationId: ASHA }, 1)).catch((e) => { throw new Error(`accepted: ${why}`, { cause: e }); });
  }
  await assertSucceeds(asha());
});

test("the counter only goes up by one, to at most 50, and an admin can reset it", async () => {
  await assertFails(student.doc("registrationCounts/student").set({ count: 0 }));
  await assertFails(student.doc("registrationCounts/student").set({ count: 1, extra: true }));
  await asha();
  await assertFails(student.doc("registrationCounts/student").set({ count: 0 }));
  await assertFails(student.doc("registrationCounts/student").set({ count: 5 }));
  await assertFails(student.doc("registrationCounts/student").delete());
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("registrationCounts/student").set({ count: 49 }));
  await assertSucceeds(register(student, RAVI, registration(RAVI), 50));
  await assertFails(register(student, "ThirdRegistration003", registration("ThirdRegistration003"), 51));
  await assertSucceeds(admin.doc("registrationCounts/student").delete());
  await assertSucceeds(register(student, "ThirdRegistration003", registration("ThirdRegistration003"), 1));
});

test("allow all: the mark is accepted on a new registration only while the setting is on", async () => {
  await assertFails(register(student, ASHA, registration(ASHA, { autoAdmitted: true }), 1));
  await setAccess(true);
  await assertSucceeds(register(student, ASHA, registration(ASHA, { autoAdmitted: true }), 1));
  // An earlier registration on the same phone is not admitted by it.
  await setAccess(false);
  await assertSucceeds(ravi());
  await setAccess(true);
  await assertFails(student.doc(`sessionRequests/${RAVI}`).update({ autoAdmitted: true }));
  assert.equal((await student.doc(`sessionRequests/${RAVI}`).get()).data().autoAdmitted, undefined);
});

test("existing registrations stored under the uid stay readable, decidable and listable", async () => {
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("sessionRequests/student").set(request("student", { status: "approved" })));
  await assertSucceeds(student.doc("sessionRequests/student").get());
  await asha();
  const own = await student.collection("sessionRequests").where("uid", "==", "student").limit(50).get();
  assert.deepEqual(own.docs.map((d) => d.id).sort(), [ASHA, "student"]);
  await assertSucceeds(admin.doc("sessionRequests/student").update({ status: "rejected" }));
});

// --- The page's own registration code, run under these rules ---

function pageFunctions(db, S, extra = {}) {
  const script = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  const fn = (name) => script.match(new RegExp(`^(?:async )?function ${name}\\([^)]*\\) \\{[\\s\\S]*?^\\}`, "m"))[0];
  const limit = Number(script.match(/^const MAX_REGISTRATIONS_PER_PHONE = (\d+);/m)[1]);
  const problems = [];
  const waiting = [];
  const chooser = [];
  const make = new Function("fbDb", "firebase", "S", "plain", "showWaitingScreen", "showRegistrationChoice", "console", "alert", "MAX_REGISTRATIONS_PER_PHONE",
    `${fn("newRegistrationId")}\n${fn("createSessionRequest")}\n${fn("afterPhoneVerified")}\n${fn("continueRegistration")}\n
     return { createSessionRequest, afterPhoneVerified, continueRegistration, newRegistrationId };`);
  const page = make(db, firebase, S, String, (id) => waiting.push(id), (uid, list) => chooser.push(list),
    { error: (...e) => problems.push(e.join(" ")) }, (m) => problems.push(m), limit);
  return { ...page, problems, waiting, chooser, ...extra };
}
const typed = (name) => ({ name, age: "15", phone: PHONE, email: "student@example.invalid", city: "Test City" });

test("the page: a second student on the same phone gets a new registration, never the first one", async () => {
  const S = typed("Asha");
  const page = pageFunctions(student, S);
  await page.afterPhoneVerified("student"); // first time: registered at once
  assert.deepEqual(page.problems, []);
  assert.equal(page.waiting.length, 1);
  const ashaId = page.waiting[0];
  assert.match(ashaId, /^[A-Za-z0-9]{20}$/);
  // Ravi now types his own details and verifies the same phone.
  Object.assign(S, typed("Ravi"));
  await page.afterPhoneVerified("student");
  assert.equal(page.waiting.length, 1, "must not enter Asha's registration by itself");
  assert.equal(page.chooser.length, 1);
  assert.deepEqual(page.chooser[0].map((r) => r.name), ["Asha"]);
  assert.equal(S.name, "Ravi", "Ravi's typed details must not be replaced");
  assert.equal(S.registrationId, null);
  // He chooses "Register as a new student".
  assert.equal(await page.createSessionRequest("student"), true);
  const raviId = page.waiting[1];
  assert.notEqual(raviId, ashaId);
  const saved = async (id) => (await student.doc(`sessionRequests/${id}`).get()).data();
  assert.deepEqual([(await saved(ashaId)).name, (await saved(raviId)).name], ["Asha", "Ravi"]);
  assert.equal((await saved(raviId)).uid, "student");
  assert.equal((await student.doc("registrationCounts/student").get()).data().count, 2);
  assert.deepEqual(page.problems, []);
});

test("the page: a returning student continues their own registration only when they choose it", async () => {
  const S = typed("Asha");
  const page = pageFunctions(student, S);
  await page.afterPhoneVerified("student");
  const ashaId = page.waiting[0];
  await admin.doc(`sessionRequests/${ashaId}`).update({ status: "approved" });
  // Asha comes back another day; the form had different text typed in it.
  Object.assign(S, typed("someone else"), { registrationId: null });
  await page.afterPhoneVerified("student");
  const [listed] = page.chooser.at(-1);
  assert.equal(listed.status, "approved");
  page.continueRegistration(listed);
  assert.deepEqual([S.name, S.registrationId, page.waiting.at(-1)], ["Asha", ashaId, ashaId]);
  assert.equal(page.waiting.length, 2);
});

test("the page: with allow all on, only the new registration is marked admitted", async () => {
  await setAccess(true);
  const S = typed("Asha");
  const page = pageFunctions(student, S);
  await page.createSessionRequest("student");
  const saved = (await student.doc(`sessionRequests/${page.waiting[0]}`).get()).data();
  assert.deepEqual([saved.status, saved.autoAdmitted], ["pending", true]);
  await setAccess(false);
  await page.createSessionRequest("student");
  const second = (await student.doc(`sessionRequests/${page.waiting[1]}`).get()).data();
  assert.deepEqual([second.status, second.autoAdmitted], ["pending", undefined]);
  assert.deepEqual(page.problems, []);
});

test("the page: the registration limit gives a clear message and saves nothing", async () => {
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("registrationCounts/student").set({ count: 50 }));
  const page = pageFunctions(student, typed("Asha"));
  assert.equal(await page.createSessionRequest("student"), false);
  assert.equal(page.waiting.length, 0);
  assert.match(page.problems.at(-1), /most registrations allowed/);
  assert.equal((await student.collection("sessionRequests").where("uid", "==", "student").limit(50).get()).size, 0);
});

test("the page's registration IDs are random and in the format the rules require", () => {
  const page = pageFunctions(student, typed("x"));
  const ids = new Set(Array.from({ length: 500 }, () => page.newRegistrationId()));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9]{20}$/);
});

// --- Reports and settings ---

test("a student cannot read or write any completed session, even their own", async () => {
  await assertFails(student.doc("completedSessions/report-1").get());
  await assertFails(student.collection("completedSessions").get());
  await assertFails(student.collection("completedSessions").where("uid", "==", "student").get());
  await assertFails(student.collection("completedSessions").add({ uid: "student" }));
  await assertFails(student.doc("completedSessions/student").set({ uid: "student" }));
  await assertFails(student.doc("completedSessions/report-1").update({ name: "x" }));
  await assertFails(student.doc("completedSessions/report-1").delete());
});

test("a student cannot read or write settings", async () => {
  await assertFails(student.doc("settings/global").get());
  await assertFails(student.collection("settings").get());
  await assertFails(student.doc("settings/global").set({ autoApprove: true }));
});

// --- Admins ---

test("an allowlisted admin can review requests with the dashboard's own queries", async () => {
  await addOwnRequest();
  for (const status of ["pending", "approved", "rejected"]) {
    await assertSucceeds(admin.collection("sessionRequests").where("status", "==", status).orderBy("createdAt", "desc").get());
  }
  const ref = admin.doc("sessionRequests/student");
  await assertSucceeds(ref.get());
  await assertSucceeds(ref.update({ status: "approved" }));
  await assertSucceeds(ref.update({ status: "rejected", rejectionReason: "Please contact us" }));
  await assertSucceeds(ref.delete());
});

test("an admin decision cannot change the owner or the student's details", async () => {
  await addOwnRequest();
  const ref = admin.doc("sessionRequests/student");
  await assertFails(ref.update({ status: "approved", uid: "other" }));
  await assertFails(ref.update({ uid: firebase.firestore.FieldValue.delete() }));
  await assertFails(ref.set({ status: "approved" })); // would erase the owner
  await assertFails(ref.update({ name: "New Name" }));
  await assertFails(ref.update({ status: "anything" }));
  await assertFails(ref.update({ status: "approved", rejectionReason: "x".repeat(501) }));
});

test("an admin can read and delete reports, but no browser can create or change one", async () => {
  await assertSucceeds(admin.collection("completedSessions").orderBy("completedAt", "desc").get());
  await assertSucceeds(admin.doc("completedSessions/report-1").get());
  await assertFails(admin.collection("completedSessions").add({ uid: "student" }));
  await assertFails(admin.doc("completedSessions/report-1").update({ name: "x" }));
  await assertSucceeds(admin.doc("completedSessions/report-1").delete());
});

test("an admin can read and write settings", async () => {
  await assertSucceeds(admin.doc("settings/global").get());
  await assertSucceeds(admin.doc("settings/global").set({ example: 1 }));
});

// --- Allowlist ---

test("no browser user, including an admin, can change the allowlist", async () => {
  for (const [uid, db] of Object.entries({ student, outsider, admin })) {
    await assertFails(db.doc(`admins/${uid}`).set({ note: "x" }));
    await assertFails(db.doc("admins/new-person").set({ note: "x" }));
    await assertFails(db.collection("admins").add({ note: "x" }));
    await assertFails(db.doc("admins/admin").update({ note: "x" }));
    await assertFails(db.doc("admins/admin").delete());
  }
});

test("a user can check only their own allowlist entry", async () => {
  await assertSucceeds(admin.doc("admins/admin").get());
  await assertSucceeds(student.doc("admins/student").get()); // allowed, and does not exist
  await assertFails(student.doc("admins/admin").get());
  await assertFails(admin.doc("admins/student").get());
  await assertFails(admin.collection("admins").get());
});

test("deleting the allowlist entry removes access at once", async () => {
  await assertSucceeds(admin.doc("completedSessions/report-1").get());
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("admins/admin").delete());
  await assertFails(admin.doc("completedSessions/report-1").get());
  await assertFails(admin.collection("sessionRequests").get());
});

// --- "Allow all students" (settings/access) ---

const access = (allowAll, version, by = "admin") => ({ allowAll, updatedAt: now(), updatedBy: by, version });
const setAccess = (allowAll) => env.withSecurityRulesDisabled((c) => c.firestore().doc("settings/access").set({ allowAll, updatedAt: new Date(), updatedBy: "admin", version: 1 }));
const autoRequest = () => student.doc("sessionRequests/student").set(request("student", { autoAdmitted: true }));

test("only an allowlisted admin can turn 'Allow all students' on or off, and the change is recorded", async () => {
  for (const db of [student, outsider, anonymous]) await assertFails(db.doc("settings/access").set(access(true, 1, db === student ? "student" : "outsider")));
  await assertSucceeds(admin.doc("settings/access").set(access(true, 1)));
  await assertSucceeds(admin.doc("settings/access").set(access(false, 2)));
  // Who and when must be true, and nothing else may be stored.
  await assertFails(admin.doc("settings/access").set(access(true, 3, "someone-else")));
  await assertFails(admin.doc("settings/access").set({ ...access(true, 3), updatedAt: new Date(0) }));
  await assertFails(admin.doc("settings/access").set({ ...access(true, 3), approveEveryone: true }));
  await assertFails(admin.doc("settings/access").set({ ...access("yes", 3) }));
  await assertFails(admin.doc("settings/access").delete());
  // The general settings rule cannot be used to get around these checks.
  await assertSucceeds(admin.doc("settings/other").set({ any: 1 }));
  await assertFails(admin.doc("settings/access").set({ allowAll: true }));
});

test("two admins changing the setting at the same time: the second, stale change is refused", async () => {
  await assertSucceeds(admin.doc("settings/access").set(access(true, 1)));
  // Both read version 1. The first saves version 2; the second also tries version 2.
  await assertSucceeds(admin.doc("settings/access").set(access(false, 2)));
  await assertFails(admin.doc("settings/access").set(access(true, 2)));
  await assertFails(admin.doc("settings/access").set(access(true, 5))); // nor can it skip ahead
  assert.equal((await admin.doc("settings/access").get()).data().allowAll, false);
  // Inside a transaction, the second admin simply retries from the new version.
  await admin.runTransaction(async (t) => {
    const ref = admin.doc("settings/access");
    const current = await t.get(ref);
    t.set(ref, access(true, current.data().version + 1));
  });
  assert.equal((await admin.doc("settings/access").get()).data().version, 3);
});

test("any signed-in user can read the setting; nobody can list settings", async () => {
  await setAccess(true);
  await assertSucceeds(student.doc("settings/access").get());
  await assertFails(anonymous.doc("settings/access").get());
  await assertFails(student.collection("settings").get());
  await assertFails(student.doc("settings/global").get());
});

test("allow all ON: a new student may mark their request as admitted; it stays pending", async () => {
  await setAccess(true);
  await assertSucceeds(autoRequest());
  const saved = (await student.doc("sessionRequests/student").get()).data();
  assert.equal(saved.status, "pending");
  assert.equal(saved.autoAdmitted, true);
});

test("allow all OFF, or never set: the mark is refused, and a normal pending request still works", async () => {
  await assertFails(autoRequest()); // no setting at all
  await setAccess(false);
  await assertFails(autoRequest());
  await assertFails(student.doc("sessionRequests/student").set(request("student", { autoAdmitted: false })));
  await assertFails(student.doc("sessionRequests/student").set(request("student", { autoAdmitted: "true" })));
  await assertSucceeds(addOwnRequest());
});

test("the mark cannot be added, changed or removed later, by the student or an admin", async () => {
  await setAccess(false);
  await addOwnRequest();
  await setAccess(true);
  // Turning the setting on later does not admit a student who is already waiting.
  await assertFails(student.doc("sessionRequests/student").update({ autoAdmitted: true }));
  await assertFails(student.doc("sessionRequests/student").set(request("student", { autoAdmitted: true })));
  await assertFails(admin.doc("sessionRequests/student").update({ autoAdmitted: true }));
  // An admin's explicit decision still works on any request.
  await assertSucceeds(admin.doc("sessionRequests/other").update({ status: "rejected", rejectionReason: "" }));
});

test("existing approvals and rejections are untouched when the setting changes", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    await c.firestore().doc("sessionRequests/approved1").set(request("approved1", { status: "approved" }));
    await c.firestore().doc("sessionRequests/rejected1").set(request("rejected1", { status: "rejected" }));
  });
  await assertSucceeds(admin.doc("settings/access").set(access(true, 1)));
  await assertSucceeds(admin.doc("settings/access").set(access(false, 2)));
  const status = async (id) => (await admin.doc(`sessionRequests/${id}`).get()).data().status;
  assert.deepEqual([await status("approved1"), await status("rejected1"), await status("other")], ["approved", "rejected", "pending"]);
});
