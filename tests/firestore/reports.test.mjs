// End to end in the local Firestore emulator: the page's own registration code, firestore.rules,
// the server's approval check (reading Firestore as the student, so the rules apply), the report
// endpoint and its service-account writes. Never contacts a real project ("demo-" IDs cannot).
// Only the token signature check is replaced: the emulator accepts unsigned test tokens.
// Run from the repository root with: npm run test:rules
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import "firebase/compat/firestore";
import { createAuthorizer, firestoreReader } from "../../lib/auth.mjs";
import { createReportHandler } from "../../lib/report-server.mjs";
import { serviceFirestore } from "../../lib/service-firestore.mjs";
import { buildReport } from "../../public/engine/report.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { STUDENTS } from "../engine/students.mjs";

firebase.setLogLevel("silent");

const PROJECT = "demo-curious-minds";
const ORIGIN = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8085"}`;
const RULES = process.env.RULES_UNDER_TEST ?? new URL("../../firestore.rules", import.meta.url);
const PHONE = "9000000001";

// Two students, Asha and Ravi, register on the same phone (account u1). u2 is another phone.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function tokenFor(uid, phone) {
  const t = Math.floor(Date.now() / 1000);
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: uid, user_id: uid, phone_number: phone, iat: t, exp: t + 3600, auth_time: t,
    aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, firebase: { sign_in_provider: "phone", identities: {} } })}.`;
}
const PHONE_1 = tokenFor("u1", `+91${PHONE}`);
const PHONE_2 = tokenFor("u2", "+919000000002");
const CLAIMS = { [PHONE_1]: { uid: "u1", phone: `+91${PHONE}`, provider: "phone" }, [PHONE_2]: { uid: "u2", phone: "+919000000002", provider: "phone" } };

function realReport(name, picks) {
  const interview = createInterview({ sessionId: name });
  while (interview.current()) interview.answer(STUDENTS[name].script[interview.current().id] ?? { selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  const activity = createActivity();
  for (const item of ITEMS) { activity.choose(item.answer); activity.next(); }
  return buildReport({ profile: addAptitude(profile, activity.results()), ruledOut, picks });
}
const ASHA_REPORT = realReport("pcm", ["doctor", "software_engineer", "designer", "lawyer", "entrepreneur"]);
const RAVI_REPORT = realReport("business", ["entrepreneur", "lawyer", "designer", "doctor", "software_engineer"]);

let env, phone1, phone2, admin, handler;
let clock = Date.now();
const later = (seconds) => { clock += seconds * 1000; };

before(async () => {
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules: readFileSync(RULES, "utf8") } });
  phone1 = env.authenticatedContext("u1", { phone_number: `+91${PHONE}` }).firestore();
  phone2 = env.authenticatedContext("u2", { phone_number: "+919000000002" }).firestore();
  admin = env.authenticatedContext("admin", { email: "someone@example.invalid" }).firestore();
  const authorize = createAuthorizer({
    verifyToken: async (token) => { if (!CLAIMS[token]) throw new Error("bad token"); return CLAIMS[token]; },
    readDoc: firestoreReader(PROJECT, { origin: ORIGIN }), // as the student: the rules decide
    now: () => clock,
  });
  // "owner" is the emulator's stand-in for a service account: not limited by the rules.
  handler = createReportHandler({ authorize, store: serviceFirestore(PROJECT, async () => "owner", { origin: ORIGIN }), now: () => clock });
});

beforeEach(async () => {
  later(120); // no approval or refusal cached from an earlier test
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("admins/admin").set({ note: "made up" }));
});

after(() => env?.cleanup());

const setAccess = (allowAll) => env.withSecurityRulesDisabled((c) => c.firestore().doc("settings/access").set({ allowAll, updatedAt: new Date(), updatedBy: "admin", version: 1 }));

// The page's own registration code, run as phone account u1.
function page(db) {
  const script = readFileSync(new URL("../../public/script.js", import.meta.url), "utf8");
  const fn = (name) => script.match(new RegExp(`^(?:async )?function ${name}\\([^)]*\\) \\{[\\s\\S]*?^\\}`, "m"))[0];
  const limit = Number(script.match(/^const MAX_REGISTRATIONS_PER_PHONE = (\d+);/m)[1]);
  const S = {};
  const waiting = [];
  const problems = [];
  const make = new Function("fbDb", "firebase", "S", "showWaitingScreen", "console", "alert", "MAX_REGISTRATIONS_PER_PHONE",
    `${fn("newRegistrationId")}\n${fn("createSessionRequest")}\n${fn("afterPhoneVerified")}\nreturn { afterPhoneVerified };`);
  const { afterPhoneVerified } = make(db, firebase, S, (id) => waiting.push(id), { error: (...e) => problems.push(e.join(" ")) }, (m) => problems.push(m), limit);
  // Types the student's details, then verifies the OTP. Resolves to the new registration ID.
  return async (name, city) => {
    Object.assign(S, { name, age: "15", phone: PHONE, email: `${name.toLowerCase()}@example.invalid`, city });
    await afterPhoneVerified("u1");
    assert.deepEqual(problems, []);
    return S.registrationId;
  };
}

function save(registrationId, report, token = PHONE_1) {
  const body = { report };
  const req = { method: "POST", body, socket: { remoteAddress: "203.0.113.9" }, headers: { "content-type": "application/json",
    "content-length": String(JSON.stringify(body).length), host: "curious.example", authorization: `Bearer ${token}`, "x-registration-id": registrationId } };
  return new Promise((resolve) => {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(value) { resolve({ status: this.code, body: value }); return this; } };
    handler(req, res);
  });
}

test("two students on one phone: separate registrations, separate decisions, separate saved reports", async () => {
  const register = page(phone1);
  // Allow All OFF: Asha waits, and her report cannot be saved until an admin approves her.
  await setAccess(false);
  const asha = await register("Asha", "Pune");
  assert.deepEqual((await save(asha, ASHA_REPORT)).body, { error: "approval_pending" });
  await assertSucceeds(admin.doc(`sessionRequests/${asha}`).update({ status: "approved" }));
  later(6); // the server rechecks a refusal after 5 seconds
  assert.equal((await save(asha, ASHA_REPORT)).status, 200);

  // Allow All ON: Ravi verifies the same phone. He gets a new registration, admitted on its own.
  await setAccess(true);
  const ravi = await register("Ravi", "Nashik");
  assert.notEqual(ravi, asha);
  const stored = async (id) => (await admin.doc(`sessionRequests/${id}`).get()).data();
  assert.deepEqual([(await stored(ravi)).name, (await stored(ravi)).status, (await stored(ravi)).autoAdmitted], ["Ravi", "pending", true]);
  assert.deepEqual([(await stored(asha)).name, (await stored(asha)).status, (await stored(asha)).autoAdmitted], ["Asha", "approved", undefined]);
  assert.equal((await save(ravi, RAVI_REPORT)).status, 200);

  // The admin sees both, each with the report for its own registration ID.
  const reports = await assertSucceeds(admin.collection("studentReports").orderBy("updatedAt", "desc").get());
  assert.deepEqual(reports.docs.map((d) => d.id).sort(), [asha, ravi].sort());
  const report = async (id) => (await admin.doc(`studentReports/${id}`).get()).data();
  const a = await report(asha), r = await report(ravi);
  assert.deepEqual([a.registrationId, a.uid, a.name, a.city, a.phone, a.stream], [asha, "u1", "Asha", "Pune", `+91${PHONE}`, "Science (PCM)"]);
  assert.deepEqual([r.registrationId, r.name, r.city, r.stream], [ravi, "Ravi", "Nashik", "Commerce"]);
  assert.deepEqual(JSON.parse(a.report), ASHA_REPORT);
  assert.deepEqual(JSON.parse(r.report), RAVI_REPORT);
  assert.ok(a.createdAt instanceof firebase.firestore.Timestamp && a.registrationCreatedAt instanceof firebase.firestore.Timestamp);
});

test("saving again or repeating the submission keeps one report per registration", async () => {
  await setAccess(true);
  const asha = await page(phone1)("Asha", "Pune");
  assert.equal((await save(asha, ASHA_REPORT)).status, 200);
  const first = (await admin.doc(`studentReports/${asha}`).get()).data();
  const results = await Promise.all([save(asha, ASHA_REPORT), save(asha, ASHA_REPORT)]); // a double tap
  assert.deepEqual(results.map((x) => x.status), [200, 200]);
  const changed = realReport("pcm", ["software_engineer", "doctor", "designer", "lawyer", "entrepreneur"]);
  assert.equal((await save(asha, changed)).status, 200);
  const all = await admin.collection("studentReports").get();
  assert.equal(all.size, 1);
  const last = all.docs[0].data();
  assert.equal(last.saveCount, 4);
  assert.ok(last.createdAt.isEqual(first.createdAt), "createdAt kept");
  assert.deepEqual(JSON.parse(last.report), changed, "the latest report is kept");
});

test("students cannot read, list or write reports, their own or anyone's; only admins can read them", async () => {
  await setAccess(true);
  const asha = await page(phone1)("Asha", "Pune");
  await save(asha, ASHA_REPORT);
  for (const db of [phone1, phone2]) {
    await assertFails(db.doc(`studentReports/${asha}`).get());
    await assertFails(db.collection("studentReports").get());
    await assertFails(db.collection("studentReports").where("uid", "==", "u1").get());
    await assertFails(db.doc(`studentReports/${asha}`).set({ report: "{}" }));
    await assertFails(db.doc(`studentReports/${asha}`).update({ name: "x" }));
    await assertFails(db.doc(`studentReports/${asha}`).delete());
    await assertFails(db.doc("studentReports/NewRegistration00001").set({ report: "{}" }));
  }
  // Admins read; nobody writes from a browser, not even an admin.
  await assertSucceeds(admin.doc(`studentReports/${asha}`).get());
  await assertFails(admin.doc(`studentReports/${asha}`).update({ name: "x" }));
  await assertFails(admin.doc(`studentReports/${asha}`).delete());
  await assertFails(admin.doc("studentReports/NewRegistration00001").set({ report: "{}" }));
  // Another phone cannot save a report against this phone's registration.
  assert.deepEqual((await save(asha, RAVI_REPORT, PHONE_2)).body, { error: "not_approved" });
  assert.deepEqual(JSON.parse((await admin.doc(`studentReports/${asha}`).get()).data().report), ASHA_REPORT);
  // Phone accounts cannot list registrations any more, not even their own.
  await assertFails(phone1.collection("sessionRequests").where("uid", "==", "u1").limit(50).get());
});

test("existing registrations are kept; an older approved one can still have a report saved", async () => {
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("sessionRequests/u1").set({
    uid: "u1", name: "Older", age: "15", phone: PHONE, email: "o@example.invalid", city: "Pune", status: "approved", createdAt: new Date(), rejectionReason: "" }));
  await setAccess(false);
  const fresh = await page(phone1)("Meera", "Pune"); // a new OTP: a new registration, never the older one
  assert.notEqual(fresh, "u1");
  assert.equal((await admin.doc("sessionRequests/u1").get()).data().name, "Older");
  assert.equal((await save("u1", ASHA_REPORT)).status, 200);
  assert.deepEqual((await save(fresh, ASHA_REPORT)).body, { error: "approval_pending" });
  assert.equal((await admin.doc("studentReports/u1").get()).data().name, "Older");
});
