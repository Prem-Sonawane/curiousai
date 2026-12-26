// POST /api/report: saves a student's finished career report, for admins to read.
//
// Who: an approved (or "Allow all students" admitted) phone-verified student, checked by
// lib/auth.mjs exactly as for the other endpoints. The registration is the one named in
// X-Registration-Id, and the server checks that it belongs to the signed-in phone account.
// What: the report the page built and showed (public/engine/report.mjs), stored unchanged as
// JSON, with the registration's details as the server reads them from Firestore. Nothing the
// browser says about the student is stored.
// Where: studentReports/{registrationId}, one document per registration. Saving again (the
// student changed their careers, or the page retried) updates that document, never adds one.
// Only admins can read it (firestore.rules); only this server can write it.

import { authorizerFromEnv, createRateLimiter, projectIdFrom } from "./auth.mjs";
import { serviceAccountFrom, serviceAccountProblem, serviceFirestore, serviceTokenSource, storageReason, toFirestore } from "./service-firestore.mjs";

export const REPORT_VERSION = 1;
export const LIMITS = { bodyBytes: 256 * 1024, reportBytes: 200 * 1024, depth: 12, text: 6000, list: 80, keys: 40, pages: 4, sections: 10 };
const RATE = { windowMs: 10 * 60 * 1000, max: 20 }; // per phone account, per server instance
const SECTION_KINDS = new Set(["groups", "verdict", "charts", "aptitude", "outlook", "careers", "steps"]);
const REPORT_KEYS = ["brand", "title", "intro", "pages", "disclaimer"];
const KEY = /^[A-Za-z0-9_]{1,40}$/;

/** A plain copy of a report in the shape buildReport() makes, or null. Never trusts its types. */
export function readReport(report) {
  if (!report || typeof report !== "object" || Array.isArray(report)) return null;
  if (!Object.keys(report).every((k) => REPORT_KEYS.includes(k)) || !REPORT_KEYS.every((k) => k in report)) return null;
  if (!REPORT_KEYS.filter((k) => k !== "pages").every((k) => typeof report[k] === "string")) return null;
  const pages = report.pages;
  if (!Array.isArray(pages) || !pages.length || pages.length > LIMITS.pages) return null;
  for (const page of pages) {
    if (!page || typeof page.title !== "string" || !Array.isArray(page.sections) || !page.sections.length || page.sections.length > LIMITS.sections) return null;
    if (!page.sections.every((s) => s && SECTION_KINDS.has(s.kind) && typeof s.id === "string")) return null;
  }
  if (!plainData(report, 0)) return null;
  const json = JSON.stringify(report);
  return json.length <= LIMITS.reportBytes ? JSON.parse(json) : null;
}

function plainData(value, depth) {
  if (depth > LIMITS.depth) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "string") return value.length <= LIMITS.text;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= LIMITS.list && value.every((v) => plainData(v, depth + 1));
  if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const entries = Object.entries(value);
  return entries.length <= LIMITS.keys && entries.every(([k, v]) => KEY.test(k) && plainData(v, depth + 1));
}

/** The few facts the admin list shows, read from the report itself. */
export function reportSummary(report) {
  const sections = report.pages.flatMap((p) => p.sections);
  const verdict = sections.find((s) => s.kind === "verdict") ?? {};
  const careers = sections.find((s) => s.kind === "outlook" || s.kind === "careers") ?? {};
  const text = (v, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    stream: text(verdict.direction), streamId: text(verdict.stream, 40), confidence: text(verdict.confidence, 40),
    careers: (Array.isArray(careers.cards) ? careers.cards : Array.isArray(careers.chosen) ? careers.chosen : [])
      .map((c) => text(c?.title, 100)).filter(Boolean).slice(0, 10),
  };
}

const stringOf = (fields, key) => (typeof fields?.[key]?.stringValue === "string" ? fields[key].stringValue : "");

/**
 *   authorize     { student(req), admin(req) } from lib/auth.mjs
 *   store         { get(path), createOrUpdate(path, fields) } from lib/service-firestore.mjs, or
 *                 null when no service account is configured
 *   storeProblem  why there is no store: "missing", "invalid" or "wrong_project" (FIREBASE_SERVICE_ACCOUNT)
 *
 * GET, for an admin only, says whether reports can be stored: { storage: "ready" } or
 * { storage: "not_configured" | "unavailable", reason }, so the dashboard can show a problem
 * instead of an empty folder.
 */
export function createReportHandler({ authorize, store, storeProblem = null, log = () => {}, now = Date.now } = {}) {
  const limited = createRateLimiter({ ...RATE, now });

  return async function handler(req, res) {
    const started = now();
    const done = (status, body, code, reason) => {
      log({ action: "report", status, code, ...(reason ? { reason } : {}), ms: now() - started }); // never the report or any detail
      res.setHeader?.("Cache-Control", "no-store");
      return res.status(status).json(body);
    };
    if (req.method === "GET") {
      const who = typeof authorize.admin === "function" ? await authorize.admin(req) : { ok: false, status: 403, error: "admin_only", code: "no_admin_check" };
      if (!who.ok) return done(who.status, { error: who.error }, `check_auth_${who.code}`);
      if (limited(who.key)) return done(429, { error: "slow_down" }, "check_rate");
      if (!store) return done(200, { storage: "not_configured", reason: storeProblem ?? "missing" }, "check_not_configured", storeProblem ?? "missing");
      try {
        await store.get("studentReports/storage-check"); // signs in as the service account and reaches Firestore
        return done(200, { storage: "ready" }, "check_ready");
      } catch (err) {
        const reason = storageReason(err);
        return done(200, { storage: "unavailable", reason }, "check_unavailable", reason);
      }
    }
    if (req.method !== "POST") return done(405, { error: "method_not_allowed" }, "method");
    if (!String(req.headers?.["content-type"] ?? "").startsWith("application/json")) return done(415, { error: "json_only" }, "content_type");
    const size = Number(req.headers?.["content-length"] ?? JSON.stringify(req.body ?? "").length);
    if (!(size <= LIMITS.bodyBytes)) return done(413, { error: "too_large" }, "size");

    const who = await authorize.student(req);
    if (!who.ok) return done(who.status, { error: who.error }, `auth_${who.code}`);
    if (who.uid === "local") return done(503, { error: "not_configured" }, "local_tester"); // the local test student is never stored
    if (limited(who.key)) return done(429, { error: "slow_down" }, "rate");
    if (!store) return done(503, { error: "not_configured" }, "no_service_account", storeProblem ?? "missing");

    const body = req.body && typeof req.body === "object" ? req.body : {};
    if (Object.keys(body).some((k) => k !== "report")) return done(400, { error: "invalid_request" }, "fields");
    const report = readReport(body.report);
    if (!report) return done(400, { error: "invalid_request" }, "report");

    try {
      // The registration as stored, read again by the server. authorize.student() already checked
      // it belongs to this phone account and is admitted; this copy is what the admin sees.
      const registration = await store.get(`sessionRequests/${who.registrationId}`);
      if (registration.state !== "found" || stringOf(registration.fields, "uid") !== who.uid) return done(403, { error: "not_approved" }, "registration_mismatch");
      const r = registration.fields;
      const summary = reportSummary(report);
      const fields = {
        registrationId: toFirestore(who.registrationId),
        uid: toFirestore(who.uid),
        // firestore.rules accepted this number only if it was the one verified by OTP.
        phone: toFirestore(stringOf(r, "phone") ? `+91${stringOf(r, "phone")}` : ""),
        name: toFirestore(stringOf(r, "name")),
        age: toFirestore(stringOf(r, "age")),
        city: toFirestore(stringOf(r, "city")),
        email: toFirestore(stringOf(r, "email")),
        registrationCreatedAt: r.createdAt?.timestampValue ? { timestampValue: r.createdAt.timestampValue } : { nullValue: null },
        stream: toFirestore(summary.stream),
        streamId: toFirestore(summary.streamId),
        confidence: toFirestore(summary.confidence),
        careers: toFirestore(summary.careers),
        reportVersion: toFirestore(REPORT_VERSION),
        report: toFirestore(JSON.stringify(report)), // exactly what the student saw
      };
      const outcome = await store.createOrUpdate(`studentReports/${who.registrationId}`, fields);
      return done(200, { saved: true }, outcome);
    } catch (err) {
      return done(503, { error: "unavailable" }, "store_failed", storageReason(err));
    }
  };
}

/** The deployed handler. Without FIREBASE_SERVICE_ACCOUNT, every save is refused as not configured. */
export async function reportHandlerFromEnv(env = process.env) {
  const projectId = projectIdFrom(env);
  const storeProblem = serviceAccountProblem(env, projectId);
  const account = storeProblem ? null : serviceAccountFrom(env);
  // Said once, plainly, in the server logs, because students never see a failed save.
  if (storeProblem) console.error(JSON.stringify({ endpoint: "report", problem: {
    missing: "FIREBASE_SERVICE_ACCOUNT is not set: student reports cannot be saved",
    invalid: "FIREBASE_SERVICE_ACCOUNT is not a service account JSON key with client_email and private_key: student reports cannot be saved",
    wrong_project: `FIREBASE_SERVICE_ACCOUNT is a key for project ${serviceAccountFrom(env)?.projectId}, not ${projectId}: student reports cannot be saved`,
  }[storeProblem] }));
  const store = account ? serviceFirestore(projectId, serviceTokenSource(account)) : null;
  return createReportHandler({
    authorize: await authorizerFromEnv(env), store, storeProblem,
    log: (record) => console.info(JSON.stringify({ endpoint: "report", ...record })),
  });
}
