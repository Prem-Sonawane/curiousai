// Who may use the protected endpoints (lib/auth.mjs). Tokens are signed here with keys made
// for the test, so nothing reaches Google or Firestore.
import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { claimsFrom, createAuthorizer, createRateLimiter, firebaseTokenVerifier, firestoreReader, projectIdFrom } from "../../lib/auth.mjs";

const PROJECT = "curiousai-2bc47";
const NOW = Date.UTC(2026, 11, 26, 10, 0, 0);
const now = () => NOW;
const sec = Math.floor(NOW / 1000);

const google = await generateKeyPair("RS256");
const stranger = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(google.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const keys = createLocalJWKSet({ keys: [jwk] });
const verify = await firebaseTokenVerifier(PROJECT, { now, keys });

function token(claims = {}, { key = google.privateKey, alg = "RS256", kid = "k1" } = {}) {
  const body = { auth_time: sec - 60, phone_number: "+919999999999", firebase: { sign_in_provider: "phone" }, ...claims };
  return new SignJWT(body).setProtectedHeader({ alg, kid })
    .setIssuer(claims.iss ?? `https://securetoken.google.com/${PROJECT}`).setAudience(claims.aud ?? PROJECT)
    .setSubject(claims.sub ?? "student-1").setIssuedAt(claims.iat ?? sec - 60).setExpirationTime(claims.exp ?? sec + 3000)
    .sign(key);
}

test("a valid Firebase phone token gives the user ID, phone and sign-in method", async () => {
  assert.deepEqual(await verify(await token()), { uid: "student-1", phone: "+919999999999", provider: "phone" });
  assert.deepEqual(await verify(await token({ phone_number: undefined, firebase: { sign_in_provider: "password" } })), { uid: "student-1", phone: null, provider: "password" });
});

test("invalid, forged, expired and future tokens are rejected", async () => {
  const bad = {
    expired: await token({ exp: sec - 120, iat: sec - 4000, auth_time: sec - 4000 }),
    "another project (issuer)": await token({ iss: "https://securetoken.google.com/someone-else" }),
    "another project (audience)": await token({ aud: "someone-else" }),
    "signed with an unknown key": await token({}, { key: stranger.privateKey }),
    "signed in the future": await token({ auth_time: sec + 3600 }),
    "issued in the future": await token({ iat: sec + 3600, exp: sec + 7200 }),
    "not a token": "abc.def.ghi",
    "empty": "",
  };
  for (const [why, t] of Object.entries(bad)) await assert.rejects(verify(t), why);
  // A token signed with a shared secret instead of Google's key is refused.
  const hs = await new SignJWT({ auth_time: sec }).setProtectedHeader({ alg: "HS256", kid: "k1" }).setIssuer(`https://securetoken.google.com/${PROJECT}`)
    .setAudience(PROJECT).setSubject("student-1").setIssuedAt(sec).setExpirationTime(sec + 600).sign(new TextEncoder().encode("x".repeat(32)));
  await assert.rejects(verify(hs));
  assert.throws(() => claimsFrom({ sub: "a b", auth_time: sec, iat: sec, exp: sec + 10 }, now));
  assert.throws(() => projectIdFrom({ FIREBASE_PROJECT_ID: "../evil" }));
});

// ---- Students and admins ----

const docs = (map) => async (path, tokenUsed) => {
  assert.equal(tokenUsed, "t"); // Firestore is read as the user, so its rules apply
  if (!(path in map)) return { state: "missing" };
  const v = map[path];
  if (v === "denied") return { state: "denied" };
  if (v === "down") throw new Error("network");
  return { state: "found", fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "boolean" ? { booleanValue: x } : { stringValue: x }])) };
};
const claimsFor = { phone: { uid: "s1", phone: "+919999999999", provider: "phone" }, email: { uid: "a1", phone: null, provider: "password" }, anon: { uid: "x1", phone: null, provider: "anonymous" } };
// Older registrations are stored under the uid, and the page names them by it.
const req = (auth = "Bearer t", extra = {}) => ({ headers: { authorization: auth, host: "curious.example", "x-registration-id": "s1", ...extra }, socket: { remoteAddress: "203.0.113.9" } });
const authorizer = (who, map, extra = {}) => createAuthorizer({ verifyToken: async (t) => { if (t !== "t") throw new Error("bad"); return claimsFor[who]; }, readDoc: docs(map), now, ...extra });

test("students: only an approved, phone-verified account gets in", async () => {
  const approved = { "sessionRequests/s1": { uid: "s1", status: "approved" } };
  assert.deepEqual(await authorizer("phone", approved).student(req()), { ok: true, uid: "s1", registrationId: "s1", key: "uid:s1" });
  const refused = async (who, map, r = req()) => { const x = await authorizer(who, map).student(r); return [x.ok, x.status, x.error]; };
  assert.deepEqual(await refused("phone", approved, req("")), [false, 401, "sign_in_required"]);
  assert.deepEqual(await refused("phone", approved, req("Bearer forged")), [false, 401, "sign_in_required"]);
  assert.deepEqual(await refused("phone", approved, req("Basic dDp0")), [false, 401, "sign_in_required"]);
  assert.deepEqual(await refused("email", { "sessionRequests/a1": { uid: "a1", status: "approved" } }), [false, 403, "phone_sign_in_required"]);
  assert.deepEqual(await refused("anon", {}), [false, 403, "phone_sign_in_required"]);
  assert.deepEqual(await refused("phone", { "sessionRequests/s1": { uid: "s1", status: "pending" } }), [false, 403, "approval_pending"]);
  assert.deepEqual(await refused("phone", { "sessionRequests/s1": { uid: "s1", status: "rejected" } }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused("phone", {}), [false, 403, "approval_pending"]); // never asked
  assert.deepEqual(await refused("phone", { "sessionRequests/s1": { uid: "s1", status: "Approved " } }), [false, 403, "approval_pending"]);
  assert.deepEqual(await refused("phone", { "sessionRequests/s1": { uid: "s2", status: "approved" } }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused("phone", { "sessionRequests/s1": "denied" }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused("phone", { "sessionRequests/s1": "down" }), [false, 503, "auth_unavailable"]); // fails closed
});

// ---- Several students sharing one verified phone (one Firebase account, uid s1) ----

const ASHA = "AshaRegistration0001"; // 20 letters and digits, like the page's IDs
const RAVI = "RaviRegistration0002";
const reg = (id, fields) => ({ [`sessionRequests/${id}`]: { uid: "s1", registrationId: id, ...fields } });
const as = (id) => req("Bearer t", { "x-registration-id": id });

test("shared phone: each registration has its own decision; one student's approval never admits another", async () => {
  // Asha was approved earlier. Ravi registered later on the same phone and is waiting.
  const map = { ...reg(ASHA, { status: "approved" }), ...reg(RAVI, { status: "pending" }) };
  const a = authorizer("phone", map);
  assert.deepEqual(await a.student(as(ASHA)), { ok: true, uid: "s1", registrationId: ASHA, key: "uid:s1" });
  assert.equal((await a.student(as(RAVI))).error, "approval_pending");
  // Asha's cached approval is not reused for Ravi, in either order.
  assert.equal((await a.student(as(RAVI))).error, "approval_pending");
  // Rejecting Ravi does not affect Asha, and approving Ravi does not need Asha.
  map[`sessionRequests/${RAVI}`].status = "rejected";
  const b = authorizer("phone", map);
  assert.equal((await b.student(as(RAVI))).error, "not_approved");
  assert.equal((await b.student(as(ASHA))).ok, true);
  // "Allow all students" admits only the registration that carries the mark.
  const c = authorizer("phone", { ...reg(ASHA, { status: "pending", autoAdmitted: true }), ...reg(RAVI, { status: "pending" }) });
  assert.equal((await c.student(as(ASHA))).ok, true);
  assert.equal((await c.student(as(RAVI))).error, "approval_pending");
});

test("shared phone: the server never picks a registration, and checks the one it is given", async () => {
  const map = { ...reg(ASHA, { status: "approved" }), "sessionRequests/s1": { uid: "s1", status: "approved" } };
  const refused = async (r, m = map) => { const x = await authorizer("phone", m).student(r); return [x.ok, x.status, x.error]; };
  // No header: refused, even though this phone has approved registrations.
  assert.deepEqual(await refused(req("Bearer t", { "x-registration-id": undefined })), [false, 403, "registration_required"]);
  assert.deepEqual(await refused(as("")), [false, 403, "registration_required"]);
  // Not a registration ID: refused before Firestore is asked, so no other path can be read.
  for (const bad of ["../admins/a1", "short", "AshaRegistration0001x", "Asha Registration 001", "s2"]) {
    assert.deepEqual(await refused(as(bad)), [false, 403, "registration_required"], bad);
  }
  // Another phone's registration, or a record whose ID does not match, is refused.
  assert.deepEqual(await refused(as(ASHA), { [`sessionRequests/${ASHA}`]: { uid: "s2", registrationId: ASHA, status: "approved" } }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused(as(ASHA), { [`sessionRequests/${ASHA}`]: { uid: "s1", registrationId: RAVI, status: "approved" } }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused(as(ASHA), { [`sessionRequests/${ASHA}`]: { uid: "s1", status: "approved" } }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused(as(ASHA), { [`sessionRequests/${ASHA}`]: "denied" }), [false, 403, "not_approved"]);
  assert.deepEqual(await refused(as(RAVI)), [false, 403, "approval_pending"]); // does not exist
  // An older registration stored under the uid still works when the page names it.
  assert.deepEqual(await refused(as("s1")), [true, undefined, undefined]);
});

test("approval comes from Firestore only: nothing the browser sends can grant it", async () => {
  const a = authorizer("phone", { "sessionRequests/s1": { uid: "s1", status: "pending" } });
  const r = { ...req("Bearer t", { "x-approved": "true", "x-uid": "admin" }), body: { approved: true, uid: "s2", status: "approved" } };
  assert.equal((await a.student(r)).error, "approval_pending");
});

test("an approval takes effect within seconds, and a revoked one within a minute", async () => {
  let t = NOW;
  const map = { "sessionRequests/s1": { uid: "s1", status: "pending" } };
  const a = authorizer("phone", map, { now: () => t });
  assert.equal((await a.student(req())).ok, false);
  map["sessionRequests/s1"] = { uid: "s1", status: "approved" };
  t += 6_000;
  assert.equal((await a.student(req())).ok, true);
  map["sessionRequests/s1"] = { uid: "s1", status: "rejected" };
  t += 30_000;
  assert.equal((await a.student(req())).ok, true); // cached approval, at most a minute old
  t += 31_000;
  assert.equal((await a.student(req())).ok, false);
});

test("admins are checked on their own: the admins list, any sign-in method, never a student's approval", async () => {
  assert.deepEqual(await authorizer("email", { "admins/a1": {} }).admin(req()), { ok: true, uid: "a1", key: "admin:a1" });
  // An approved student is not an admin, and an admin is not a student.
  const student = authorizer("phone", { "sessionRequests/s1": { uid: "s1", status: "approved" } });
  assert.equal((await student.admin(req())).error, "admin_only");
  assert.equal((await authorizer("email", { "admins/a1": {} }).student(req())).error, "phone_sign_in_required");
  assert.equal((await authorizer("email", {}).admin(req())).error, "admin_only");
  assert.equal((await authorizer("email", { "admins/a1": "denied" }).admin(req())).error, "admin_only");
  assert.equal((await authorizer("email", { "admins/a1": "down" }).admin(req())).status, 503);
  assert.equal((await authorizer("email", { "admins/a1": {} }).admin(req(""))).status, 401);
});

test("the local tester switch works only on this computer, and never on Vercel", async () => {
  const local = (env, host = "localhost:8010", remote = "127.0.0.1") => createAuthorizer({ env, now }).student({ headers: { host }, socket: { remoteAddress: remote } });
  assert.equal((await local({ CONVERSATION_LOCAL_NO_AUTH: "1", VERCEL_ENV: "development" })).ok, true);
  for (const VERCEL_ENV of ["production", "preview"]) assert.equal((await local({ CONVERSATION_LOCAL_NO_AUTH: "1", VERCEL_ENV })).ok, false);
  assert.equal((await local({ CONVERSATION_LOCAL_NO_AUTH: "1" }, "localhost", "203.0.113.9")).ok, false);
  assert.equal((await local({ CONVERSATION_LOCAL_NO_AUTH: "1" }, "evil.example")).ok, false);
  assert.equal((await local({})).ok, false);
});

test("Firestore is read with the user's own token, and only the two allowed paths", async () => {
  const seen = [];
  const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
  const fetchImpl = async (url, options) => { seen.push([url, options.headers.Authorization]); return url.endsWith("/s1") ? reply(200, { fields: { status: { stringValue: "approved" } } }) : url.endsWith("/s2") ? reply(404, {}) : url.endsWith("/s3") ? reply(403, {}) : reply(500, {}); };
  const read = firestoreReader(PROJECT, { fetchImpl });
  assert.deepEqual(await read("sessionRequests/s1", "tok"), { state: "found", fields: { status: { stringValue: "approved" } } });
  assert.deepEqual(await read("sessionRequests/s2", "tok"), { state: "missing" });
  assert.deepEqual(await read("admins/s3", "tok"), { state: "denied" });
  await assert.rejects(read("sessionRequests/s4", "tok"));
  await assert.rejects(read("completedSessions/x", "tok"));
  await assert.rejects(read("sessionRequests/../admins/x", "tok"));
  assert.deepEqual(seen[0], [`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/sessionRequests/s1`, "Bearer tok"]);
});

test("the rate limiter counts per user, inside its window", () => {
  let t = 0;
  const limited = createRateLimiter({ windowMs: 1000, max: 2, now: () => t });
  assert.deepEqual([limited("a"), limited("a"), limited("a"), limited("b")], [false, false, true, false]);
  t = 1001;
  assert.equal(limited("a"), false);
});

test("'Allow all students': an admitted request lets the student in; an admin's rejection still wins", async () => {
  const check = async (fields) => { const r = await authorizer("phone", { "sessionRequests/s1": { uid: "s1", ...fields } }).student(req()); return r.ok ? "in" : r.error; };
  // Registered while the setting was on (the rules accept the mark only then).
  assert.equal(await check({ status: "pending", autoAdmitted: true }), "in");
  // Registered while it was off: waits, whatever the setting is now. Turning it on admits no one already waiting.
  assert.equal(await check({ status: "pending" }), "approval_pending");
  assert.equal(await check({ status: "pending", autoAdmitted: false }), "approval_pending");
  // Existing decisions keep their meaning in both modes.
  assert.equal(await check({ status: "approved" }), "in");
  assert.equal(await check({ status: "approved", autoAdmitted: true }), "in");
  assert.equal(await check({ status: "rejected", autoAdmitted: true }), "not_approved");
  assert.equal(await check({ status: "rejected" }), "not_approved");
  // Only a real true counts: a string, or a mark on a request that belongs to someone else, does not.
  assert.equal(await check({ status: "pending", autoAdmitted: "true" }), "approval_pending");
  assert.equal(await authorizer("phone", { "sessionRequests/s1": { uid: "s2", status: "pending", autoAdmitted: true } }).student(req()).then((r) => r.error), "not_approved");
  // A non-phone account gets nothing from the mark.
  assert.equal(await authorizer("email", { "sessionRequests/a1": { uid: "a1", status: "pending", autoAdmitted: true } }).student(req()).then((r) => r.error), "phone_sign_in_required");
});
