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

// Runs the real function from public/script.js, so the page and the rules cannot drift apart.
test("the page's own createSessionRequest() works under these rules", async () => {
  const script = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  const source = script.match(/^async function createSessionRequest\(uid\) \{[\s\S]*?^\}/m)[0];
  const submit = async (typed) => {
    const S = { name: typed, age: "15", phone: PHONE, email: "student@example.invalid", city: "Test City" };
    const problems = [];
    const waiting = [];
    const run = new Function("fbDb", "firebase", "S", "plain", "showWaitingScreen", "console", "alert", `return ${source}`)(
      student, firebase, S, String, (uid) => waiting.push(uid), { error: (...e) => problems.push(e.join(" ")) }, (m) => problems.push(m));
    await run("student");
    assert.deepEqual(problems, []);
    assert.deepEqual(waiting, ["student"]);
    return S.name;
  };
  assert.equal(await submit("First"), "First");
  assert.equal(await submit("Second"), "First"); // a returning student keeps the stored request
  assert.equal((await student.doc("sessionRequests/student").get()).data().status, "pending");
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

test("the page's own createSessionRequest() marks the request only while the setting is on", async () => {
  const script = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  const source = script.match(/^async function createSessionRequest\(uid\) \{[\s\S]*?^\}/m)[0];
  const submit = async () => {
    const S = { name: "Student", age: "15", phone: PHONE, email: "student@example.invalid", city: "Test City" };
    const problems = [];
    const run = new Function("fbDb", "firebase", "S", "plain", "showWaitingScreen", "console", "alert", `return ${source}`)(
      student, firebase, S, String, () => {}, { error: (...e) => problems.push(e.join(" ")) }, (m) => problems.push(m));
    await run("student");
    assert.deepEqual(problems, []);
    return (await student.doc("sessionRequests/student").get()).data();
  };
  await setAccess(true);
  const on = await submit();
  assert.deepEqual([on.status, on.autoAdmitted], ["pending", true]);
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("sessionRequests/student").delete());
  await setAccess(false);
  const off = await submit();
  assert.deepEqual([off.status, off.autoAdmitted], ["pending", undefined]);
});
