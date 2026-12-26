// Saving a student's report (lib/report-server.mjs, lib/service-firestore.mjs). Sign-in and
// Firestore are replaced here, so nothing reaches Google. The report is a real one, built by
// the engine exactly as the page builds it.
import test from "node:test";
import assert from "node:assert/strict";
import { exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { createAuthorizer } from "../../lib/auth.mjs";
import { LIMITS, createReportHandler, readReport, reportSummary } from "../../lib/report-server.mjs";
import { serviceAccountFrom, serviceAccountProblem, serviceFirestore, serviceTokenSource, storageReason, toFirestore } from "../../lib/service-firestore.mjs";
import { buildReport } from "../../public/engine/report.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { STUDENTS } from "../engine/students.mjs";

function realReport(name = "pcm", picks = ["doctor", "software_engineer", "designer", "lawyer", "entrepreneur"]) {
  const interview = createInterview({ sessionId: name });
  while (interview.current()) interview.answer(STUDENTS[name].script[interview.current().id] ?? { selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  const activity = createActivity();
  for (const item of ITEMS) { activity.choose(item.answer); activity.next(); }
  return buildReport({ profile: addAptitude(profile, activity.results()), ruledOut, picks });
}
const REPORT = realReport();
const ASHA = "AshaRegistration0001";
const RAVI = "RaviRegistration0002";

// One phone account (u1) with two students; another phone (u2).
const tokens = { phone1: { uid: "u1", phone: "+919999999999", provider: "phone" }, phone2: { uid: "u2", phone: "+919999999998", provider: "phone" }, email: { uid: "a1", phone: null, provider: "password" } };
const registration = (id, uid, status, extra = {}) => ({ uid, registrationId: id, name: id.slice(0, 4), age: "15", city: "Pune", email: "s@example.invalid", phone: uid === "u1" ? "9999999999" : "9999999998", status, ...extra });
const encode = (doc) => Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, typeof v === "boolean" ? { booleanValue: v } : { stringValue: v }]));

function setup({ registrations = {}, storeFails = false } = {}) {
  const regs = { [ASHA]: registration(ASHA, "u1", "approved"), [RAVI]: registration(RAVI, "u1", "pending"), ...registrations };
  const saved = new Map();
  const authorize = createAuthorizer({
    verifyToken: async (t) => { if (!tokens[t]) throw new Error("bad"); return tokens[t]; },
    // As the user: the rules let a phone account read only its own registrations.
    readDoc: async (path, t) => {
      const doc = regs[path.split("/")[1]];
      if (!doc) return { state: "missing" };
      return doc.uid === tokens[t].uid ? { state: "found", fields: encode(doc) } : { state: "denied" };
    },
  });
  const store = {
    get: async (path) => { const doc = regs[path.split("/")[1]]; return doc ? { state: "found", fields: { ...encode(doc), createdAt: { timestampValue: "2026-12-01T10:00:00Z" } } } : { state: "missing" }; },
    createOrUpdate: async (path, fields) => {
      if (storeFails) throw new Error("down");
      const before = saved.get(path);
      saved.set(path, { ...fields, saveCount: (before?.saveCount ?? 0) + 1, createdAt: before?.createdAt ?? "first" });
      return before ? "updated" : "created";
    },
  };
  const logs = [];
  return { regs, saved, logs, handler: createReportHandler({ authorize, store, log: (r) => logs.push(r) }) };
}

function call(handler, body, { token = "phone1", registration = ASHA, method = "POST", type = "application/json", headers = {} } = {}) {
  const json = JSON.stringify(body);
  const req = { method, body, socket: { remoteAddress: "203.0.113.9" }, headers: { "content-type": type, "content-length": String(json.length), host: "curious.example",
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(registration ? { "x-registration-id": registration } : {}), ...headers } };
  return new Promise((resolve) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(value) { resolve({ status: this.code, body: value, headers: this.headers }); return this; } };
    handler(req, res);
  });
}
const value = (fields, key) => Object.values(fields[key])[0];

test("an approved student's report is saved under their registration ID, exactly as built", async () => {
  const { handler, saved, logs } = setup();
  const r = await call(handler, { report: REPORT });
  assert.deepEqual([r.status, r.body], [200, { saved: true }]);
  assert.equal(r.headers["Cache-Control"], "no-store");
  const doc = saved.get(`studentReports/${ASHA}`);
  assert.ok(doc, "saved at studentReports/{registrationId}");
  assert.deepEqual(JSON.parse(value(doc, "report")), REPORT, "the report must be stored unchanged");
  assert.equal(value(doc, "registrationId"), ASHA);
  assert.equal(value(doc, "uid"), "u1");
  // Details come from the stored registration, never from the browser.
  assert.deepEqual(["name", "age", "city", "phone"].map((k) => value(doc, k)), ["Asha", "15", "Pune", "+919999999999"]);
  assert.deepEqual(doc.registrationCreatedAt, { timestampValue: "2026-12-01T10:00:00Z" });
  assert.deepEqual([value(doc, "stream"), value(doc, "streamId"), value(doc, "confidence")], ["Science (PCM)", "PCM", "medium"]);
  assert.equal(doc.careers.arrayValue.values.length, 5);
  // Logs hold the outcome only: no report, no names.
  assert.deepEqual(logs.map((l) => l.code), ["created"]);
  assert.doesNotMatch(JSON.stringify(logs), /Asha|Science|Pune/);
});

test("two students on one phone: each report is saved separately, and one's approval never saves the other's", async () => {
  const { handler, saved } = setup({ registrations: { [RAVI]: registration(RAVI, "u1", "pending", { autoAdmitted: true }) } });
  const commerce = realReport("business", ["entrepreneur", "lawyer", "designer", "doctor", "software_engineer"]);
  assert.equal((await call(handler, { report: REPORT }, { registration: ASHA })).status, 200);
  assert.equal((await call(handler, { report: commerce }, { registration: RAVI })).status, 200);
  assert.deepEqual([...saved.keys()].sort(), [`studentReports/${ASHA}`, `studentReports/${RAVI}`]);
  assert.deepEqual(JSON.parse(value(saved.get(`studentReports/${ASHA}`), "report")), REPORT);
  assert.deepEqual(JSON.parse(value(saved.get(`studentReports/${RAVI}`), "report")), commerce);
  assert.equal(value(saved.get(`studentReports/${RAVI}`), "name"), "Ravi");
  // Ravi still waiting (Allow All off when he registered): his report is refused, Asha's is unaffected.
  const waiting = setup();
  const r = await call(waiting.handler, { report: REPORT }, { registration: RAVI });
  assert.deepEqual([r.status, r.body.error], [403, "approval_pending"]);
  assert.equal(waiting.saved.size, 0);
});

test("saving again, or a repeated submission, updates the one report for that registration", async () => {
  const { handler, saved, logs } = setup();
  await call(handler, { report: REPORT });
  await call(handler, { report: REPORT });
  const changed = realReport("pcm", ["software_engineer", "doctor", "designer", "lawyer", "entrepreneur"]);
  await call(handler, { report: changed });
  assert.equal(saved.size, 1);
  assert.deepEqual(JSON.parse(value(saved.get(`studentReports/${ASHA}`), "report")), changed, "the latest report is kept");
  assert.equal(saved.get(`studentReports/${ASHA}`).saveCount, 3);
  assert.deepEqual(logs.map((l) => l.code), ["created", "updated", "updated"]);
});

test("no sign-in, another phone, a forged or missing registration, or a rejected student: nothing is saved", async () => {
  const { handler, saved } = setup({ registrations: { RejectedRegistratn03: registration("RejectedRegistratn03", "u1", "rejected") } });
  const refused = async (options, body = { report: REPORT }) => { const r = await call(handler, body, options); return [r.status, r.body.error]; };
  assert.deepEqual(await refused({ token: null }), [401, "sign_in_required"]);
  assert.deepEqual(await refused({ token: "forged" }), [401, "sign_in_required"]);
  assert.deepEqual(await refused({ token: "email" }), [403, "phone_sign_in_required"]);
  assert.deepEqual(await refused({ token: "phone2", registration: ASHA }), [403, "not_approved"]); // another phone's registration
  assert.deepEqual(await refused({ registration: null }), [403, "registration_required"]);
  assert.deepEqual(await refused({ registration: "../admins/a1" }), [403, "registration_required"]);
  assert.deepEqual(await refused({ registration: "MissingRegistration4" }), [403, "approval_pending"]);
  assert.deepEqual(await refused({ registration: "RejectedRegistratn03" }), [403, "not_approved"]);
  // Fields the browser adds about itself are refused, not stored.
  assert.deepEqual(await refused({}, { report: REPORT, registrationId: RAVI }), [400, "invalid_request"]);
  assert.deepEqual(await refused({}, { report: REPORT, name: "Someone else" }), [400, "invalid_request"]);
  assert.equal(saved.size, 0);
});

test("only well-formed reports of a sensible size are accepted", async () => {
  const { handler, saved } = setup();
  const copy = () => JSON.parse(JSON.stringify(REPORT));
  const bad = {
    "not an object": "report", "a list": [REPORT], "missing pages": { ...copy(), pages: undefined }, "no pages": { ...copy(), pages: [] },
    "extra top-level field": { ...copy(), studentName: "x" }, "title not text": { ...copy(), title: 5 },
    "unknown section kind": (() => { const r = copy(); r.pages[0].sections[0].kind = "script"; return r; })(),
    "too many pages": { ...copy(), pages: Array(LIMITS.pages + 1).fill(copy().pages[0]) },
    "a very long text": (() => { const r = copy(); r.intro = "x".repeat(LIMITS.text + 1); return r; })(),
    "a strange key": (() => { const r = copy(); r.pages[0].sections[0]["__proto__x"] = 1; r.pages[0].sections[0]["a b"] = 1; return r; })(),
    "too deep": (() => { const r = copy(); let o = r.pages[0].sections[0]; for (let i = 0; i < 20; i++) o = (o.n = {}); return r; })(),
  };
  for (const [why, report] of Object.entries(bad)) {
    const r = await call(handler, { report });
    assert.equal(r.status, 400, why);
  }
  assert.equal((await call(handler, { report: REPORT }, { method: "PUT" })).status, 405);
  assert.equal((await call(handler, { report: REPORT }, { type: "text/plain" })).status, 415);
  assert.equal((await call(handler, { report: REPORT }, { headers: { "content-length": String(LIMITS.bodyBytes + 1) } })).status, 413);
  assert.equal(saved.size, 0);
  assert.equal(readReport(REPORT) === REPORT, false, "a copy is stored, never the object the browser sent");
  assert.deepEqual(reportSummary(REPORT).careers.length, 5);
});

test("storage problems, a missing service account and the local test student are refused plainly", async () => {
  assert.deepEqual((await call(setup({ storeFails: true }).handler, { report: REPORT })).body, { error: "unavailable" });
  const noStore = createReportHandler({ authorize: { student: async () => ({ ok: true, uid: "u1", registrationId: ASHA, key: "uid:u1" }) }, store: null });
  assert.deepEqual((await call(noStore, { report: REPORT })).body, { error: "not_configured" });
  const local = createReportHandler({ authorize: { student: async () => ({ ok: true, uid: "local", registrationId: "local", key: "local" }) }, store: { createOrUpdate: () => assert.fail("stored") } });
  assert.equal((await call(local, { report: REPORT })).status, 503);
  // Rate limit per phone account.
  const { handler } = setup();
  const codes = [];
  for (let i = 0; i < 22; i++) codes.push((await call(handler, { report: REPORT })).status);
  assert.equal(codes.filter((c) => c === 429).length, 2);
});

// ---- The service account ----

test("the service account key is read from the environment, and a bad one is ignored", () => {
  assert.equal(serviceAccountFrom({}), null);
  assert.equal(serviceAccountFrom({ FIREBASE_SERVICE_ACCOUNT: "not json" }), null);
  assert.equal(serviceAccountFrom({ FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "x" }) }), null);
  assert.deepEqual(serviceAccountFrom({ FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "a@b", private_key: "k", other: 1 }) }), { clientEmail: "a@b", privateKey: "k", projectId: null });
});

test("the service account signs a short-lived request for a Firestore token, which is reused until near expiry", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const account = { clientEmail: "reports@demo.iam.gserviceaccount.com", privateKey: await exportPKCS8(privateKey) };
  let t = Date.UTC(2026, 11, 26);
  const calls = [];
  const fetchImpl = async (url, options) => { calls.push({ url, body: new URLSearchParams(options.body) }); return { ok: true, json: async () => ({ access_token: `token-${calls.length}`, expires_in: 3600 }) }; };
  const source = serviceTokenSource(account, { fetchImpl, now: () => t });
  assert.equal(await source(), "token-1");
  const { payload } = await jwtVerify(calls[0].body.get("assertion"), publicKey, { audience: "https://oauth2.googleapis.com/token", issuer: account.clientEmail, currentDate: new Date(t) });
  assert.equal(payload.scope, "https://www.googleapis.com/auth/datastore");
  assert.equal(calls[0].url, "https://oauth2.googleapis.com/token");
  assert.equal(await source(), "token-1");
  t += 56 * 60 * 1000; // within five minutes of expiry
  assert.equal(await source(), "token-2");
  const failing = serviceTokenSource(account, { fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: "secret detail" }) }), now: () => t });
  await assert.rejects(failing(), (e) => !/secret detail/.test(e.message));
});

test("Firestore writes: one document per path, created once and then updated in place", async () => {
  const calls = [];
  let exists = false;
  const fetchImpl = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url, method: options.method ?? "GET", body, auth: options.headers.Authorization });
    if (url.endsWith(":commit")) {
      const want = body.writes[0].currentDocument.exists;
      if (want === exists) { exists = true; return { ok: true, status: 200, json: async () => ({}) }; }
      return { ok: false, status: want ? 404 : 409, json: async () => ({}) };
    }
    return exists ? { ok: true, status: 200, json: async () => ({ fields: { a: { stringValue: "b" } } }) } : { ok: false, status: 404 };
  };
  const db = serviceFirestore("demo-p", async () => "svc-token", { fetchImpl });
  assert.deepEqual(await db.get(`studentReports/${ASHA}`), { state: "missing" });
  assert.equal(await db.createOrUpdate(`studentReports/${ASHA}`, { report: toFirestore("{}") }), "created");
  assert.equal(await db.createOrUpdate(`studentReports/${ASHA}`, { report: toFirestore("{}") }), "updated");
  const commits = calls.filter((c) => c.url.endsWith(":commit")).map((c) => c.body.writes[0]);
  assert.deepEqual(commits.map((w) => w.currentDocument), [{ exists: false }, { exists: false }, { exists: true }]);
  assert.ok(commits[0].updateTransforms.some((t) => t.fieldPath === "createdAt"), "createdAt set on the first save");
  assert.ok(!commits[2].updateTransforms.some((t) => t.fieldPath === "createdAt") && commits[2].updateMask.fieldPaths.join() === "report", "createdAt kept on later saves");
  assert.ok(calls.every((c) => c.auth === "Bearer svc-token"));
  await assert.rejects(db.get("admins/x"));
  await assert.rejects(db.createOrUpdate("sessionRequests/../admins/x", {}));
});

// ---- Telling an admin whether reports can be stored ----

const adminAuthorize = (extra = {}) => ({
  student: async () => ({ ok: true, uid: "u1", registrationId: ASHA, key: "uid:u1" }),
  admin: async (req) => (req.headers.authorization === "Bearer admin" ? { ok: true, uid: "a1", key: "admin:a1" } : { ok: false, status: 403, error: "admin_only", code: "not_admin" }),
  ...extra,
});
const check = (handler, token = "admin") => call(handler, {}, { method: "GET", token, registration: null });

test("an admin can ask whether reports can be stored; nobody else can", async () => {
  const logs = [];
  const ready = createReportHandler({ authorize: adminAuthorize(), store: { get: async (path) => { assert.equal(path, "studentReports/storage-check"); return { state: "missing" }; } }, log: (r) => logs.push(r) });
  assert.deepEqual((await check(ready)).body, { storage: "ready" });
  for (const token of [null, "phone1", "forged"]) assert.equal((await check(ready, token)).status, 403, `token ${token}`);
  assert.deepEqual((await check(createReportHandler({ authorize: adminAuthorize(), store: null, storeProblem: "missing" }))).body, { storage: "not_configured", reason: "missing" });
  assert.deepEqual((await check(createReportHandler({ authorize: adminAuthorize(), store: null, storeProblem: "invalid" }))).body, { storage: "not_configured", reason: "invalid" });
  const refused = createReportHandler({ authorize: adminAuthorize(), store: { get: async () => { throw new Error("firestore 403"); } } });
  assert.deepEqual((await check(refused)).body, { storage: "unavailable", reason: "firestore 403" });
  // An authorizer without an admin check refuses.
  assert.equal((await check(createReportHandler({ authorize: { student: async () => ({ ok: true }) }, store: null }))).status, 403);
  assert.ok(logs.every((l) => !("report" in l)));
});

test("a failed save is logged with a short, safe reason, never the reply text or a key", async () => {
  const logs = [];
  const secret = "-----BEGIN PRIVATE KEY----- leaked";
  for (const [err, reason] of [[new Error("firestore 403"), "firestore 403"], [new Error("token 400"), "token 400"], [new Error(secret), "error"],
    [Object.assign(new Error("aborted"), { name: "AbortError" }), "timeout"], [new TypeError("fetch failed"), "network"]]) {
    const handler = createReportHandler({ authorize: adminAuthorize(), store: { get: async () => ({ state: "found", fields: { uid: { stringValue: "u1" } } }), createOrUpdate: async () => { throw err; } }, log: (r) => logs.push(r) });
    const r = await call(handler, { report: REPORT });
    assert.deepEqual([r.status, r.body], [503, { error: "unavailable" }]);
    assert.equal(logs.at(-1).reason, reason);
  }
  const missing = createReportHandler({ authorize: adminAuthorize(), store: null, storeProblem: "missing", log: (r) => logs.push(r) });
  await call(missing, { report: REPORT });
  assert.deepEqual([logs.at(-1).code, logs.at(-1).reason], ["no_service_account", "missing"]);
  assert.doesNotMatch(JSON.stringify(logs), /PRIVATE KEY|leaked/);
});

test("the service account setting: missing, unusable, or a key pasted with its line breaks written as \\n", () => {
  const key = "-----BEGIN PRIVATE KEY-----\nAAA\n-----END PRIVATE KEY-----\n";
  assert.equal(serviceAccountProblem({}), "missing");
  assert.equal(serviceAccountProblem({ FIREBASE_SERVICE_ACCOUNT: "  " }), "missing");
  assert.equal(serviceAccountProblem({ FIREBASE_SERVICE_ACCOUNT: "{not json" }), "invalid");
  assert.equal(serviceAccountProblem({ FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ private_key: key }) }), "invalid");
  assert.equal(serviceAccountProblem({ FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "a@b", private_key: key }) }), null);
  assert.equal(serviceAccountFrom({ FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "a@b", private_key: key }) }).privateKey, key);
  const pasted = JSON.stringify({ client_email: "a@b", private_key: key.replace(/\n/g, "\\n") });
  assert.equal(serviceAccountFrom({ FIREBASE_SERVICE_ACCOUNT: pasted }).privateKey, key);
  assert.equal(storageReason({ code: "ERR_JWK_INVALID", message: "secret" }), "ERR_JWK_INVALID");
  assert.equal(storageReason({ code: "something else", message: "x" }), "error");
});

test("a key file exactly as Firebase downloads it is read, signs, and must be for this project", async () => {
  const { privateKey } = await generateKeyPair("RS256", { extractable: true });
  const pem = await exportPKCS8(privateKey);
  // The shape of a Firebase Admin SDK key file, pretty-printed as downloaded. Made up here.
  const file = JSON.stringify({
    type: "service_account", project_id: "curiousai-2bc47", private_key_id: "0123abcd", private_key: pem,
    client_email: "firebase-adminsdk-test@curiousai-2bc47.iam.gserviceaccount.com", client_id: "1", auth_uri: "https://accounts.google.com/o/oauth2/auth",
    token_uri: "https://oauth2.googleapis.com/token", auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
    client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/x", universe_domain: "googleapis.com",
  }, null, 2);
  const env = { FIREBASE_SERVICE_ACCOUNT: file };
  assert.equal(serviceAccountProblem(env, "curiousai-2bc47"), null);
  assert.equal(serviceAccountProblem(env, "another-project"), "wrong_project");
  const account = serviceAccountFrom(env);
  assert.deepEqual([account.clientEmail, account.projectId, account.privateKey], ["firebase-adminsdk-test@curiousai-2bc47.iam.gserviceaccount.com", "curiousai-2bc47", pem]);
  let asked = null;
  const source = serviceTokenSource(account, { fetchImpl: async (url, options) => { asked = new URLSearchParams(options.body).get("assertion"); return { ok: true, json: async () => ({ access_token: "t", expires_in: 3600 }) }; } });
  assert.equal(await source(), "t");
  assert.match(asked, /^[\w-]+\.[\w-]+\.[\w-]+$/, "a signed request was sent");
  // A private key that cannot be read is named as such, without any of its text.
  const broken = serviceTokenSource({ ...account, privateKey: "-----BEGIN PRIVATE KEY-----\nnot a key\n-----END PRIVATE KEY-----\n" }, { fetchImpl: async () => assert.fail("no request with a broken key") });
  await assert.rejects(broken(), (err) => storageReason(err) === "key unreadable" && !/BEGIN|not a key/.test(err.message));
});
