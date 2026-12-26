// Who may use the protected server endpoints: /api/conversation, /api/stt and /api/tts.
//
// Students: a Firebase account signed in with phone OTP, and one of that account's student
// registrations (session requests), which an admin has approved. Several students may share one
// phone, and so one Firebase account, so the page names the registration it is using in the
// X-Registration-Id header. The server checks that the registration belongs to the signed-in
// phone account and reads its own decision; one student's approval never admits another. Admins: a Firebase account with a document at admins/{uid}. Nothing the browser
// says about itself is trusted: the user ID comes from the verified sign-in token, and the
// approval comes from Firestore.
//
// Approval is read from Firestore's REST API with the student's own sign-in token, so the
// Firestore security rules decide what may be read and no service-account key is needed:
//   sessionRequests/{id}               one student's registration. {id} is 20 random letters and
//                                       digits, or, for registrations made before several students
//                                       could share a phone, the uid itself.
//   sessionRequests/{id}.uid           the phone account that made it; must be the caller's
//   sessionRequests/{id}.status        "pending" | "approved" | "rejected"   (set only by an admin)
//   sessionRequests/{id}.autoAdmitted  true if the request was made while "Allow all students"
//                                       (settings/access) was on. The rules accept it only then,
//                                       and nobody can add it later.
//   admins/{uid}                        exists for an admin
// A student may enter if an admin approved them, or if they were admitted by "Allow all
// students" and no admin has rejected them since. Turning the setting off stops new admissions;
// it does not undo admissions already made, and turning it on does not admit anyone already waiting.
// The meaning is the one the page and firestore.rules already use. Any doubt (a document that
// cannot be read, a network error) means no access: it fails closed.

const PROJECT_ID = /^[a-z0-9-]{4,40}$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;
const PHONE = /^\+[1-9]\d{7,14}$/;
const REGISTRATION_ID = /^[A-Za-z0-9]{20}$/; // the format firestore.rules requires
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const APPROVED_CACHE_MS = 60 * 1000;   // an approval is rechecked at least once a minute
const DENIED_CACHE_MS = 5 * 1000;      // a refusal is rechecked soon, so a new approval takes effect quickly
const CLOCK_SKEW_S = 300;

export const DEFAULT_PROJECT_ID = "curiousai-2bc47";

/** The Firebase project the server checks tokens against. Never taken from a request. */
export function projectIdFrom(env = {}) {
  const id = env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
  if (!PROJECT_ID.test(id)) throw new Error("FIREBASE_PROJECT_ID is not a valid project ID");
  return id;
}

/**
 * Verifies a Firebase sign-in token with Google's published keys: the signature (RS256), the
 * issuer and audience for this project, expiry and the time of sign-in. No secret is needed.
 * Resolves to { uid, phone, provider }; rejects for any token that fails.
 */
export async function firebaseTokenVerifier(projectId, { now = Date.now, keys } = {}) {
  const { createRemoteJWKSet, jwtVerify } = await import("jose");
  // Google's published signing keys. Tests pass their own.
  const keySet = keys ?? createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
  return async (token) => {
    const { payload } = await jwtVerify(token, keySet, {
      issuer: `https://securetoken.google.com/${projectId}`, audience: projectId, algorithms: ["RS256"],
      requiredClaims: ["sub", "exp", "iat", "auth_time"], clockTolerance: 60, currentDate: new Date(now()),
    });
    return claimsFrom(payload, now);
  };
}

/** The checks Firebase documents for an ID token beyond the signature. Exported for tests. */
export function claimsFrom(payload, now = Date.now) {
  const t = Math.floor(now() / 1000);
  if (typeof payload?.sub !== "string" || !UID.test(payload.sub)) throw new Error("bad subject");
  if (!(payload.auth_time <= t + CLOCK_SKEW_S) || !(payload.iat <= t + CLOCK_SKEW_S)) throw new Error("token from the future");
  if (!(payload.exp > t)) throw new Error("expired");
  return {
    uid: payload.sub,
    phone: typeof payload.phone_number === "string" && PHONE.test(payload.phone_number) ? payload.phone_number : null,
    provider: typeof payload.firebase?.sign_in_provider === "string" ? payload.firebase.sign_in_provider : null,
  };
}

/**
 * Reads one Firestore document as the signed-in user, through the REST API, so the security
 * rules apply. Resolves to { state: "found", fields } | { state: "missing" } | { state: "denied" }.
 * Rejects on a network error or an unexpected reply, which callers treat as "unavailable".
 */
export function firestoreReader(projectId, { fetchImpl = globalThis.fetch, timeoutMs = 4000, origin = "https://firestore.googleapis.com" } = {}) {
  // `origin` is for the local emulator in tests.
  const base = `${origin}/v1/projects/${projectId}/databases/(default)/documents/`;
  return async (path, token) => {
    if (!/^(sessionRequests|admins)\/[A-Za-z0-9_-]{1,128}$/.test(path)) throw new Error("path not allowed");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(base + path, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
      if (res.status === 404) return { state: "missing" };
      if (res.status === 401 || res.status === 403) return { state: "denied" };
      if (!res.ok) throw new Error(`firestore ${res.status}`);
      const doc = await res.json();
      return { state: "found", fields: doc?.fields ?? {} };
    } finally {
      clearTimeout(timer);
    }
  };
}

const text = (fields, key) => (typeof fields?.[key]?.stringValue === "string" ? fields[key].stringValue : null);
const flag = (fields, key) => fields?.[key]?.booleanValue === true;

/**
 * Decides access. All outside services are passed in, so tests need no network.
 *   verifyToken  (token) -> Promise<{ uid, phone, provider }>
 *   readDoc      (path, token) -> Promise<{ state, fields }>
 *   env          for the local-only switch (DEVELOPMENT.md)
 * Each check resolves to { ok: true, uid, key } or { ok: false, status, error, code }.
 * `error` is a short code safe to show a browser; `code` is for the logs.
 */
export function createAuthorizer({ verifyToken, readDoc, env = {}, now = Date.now } = {}) {
  const approvals = new Map(); // uid -> { ok, until, result }

  const refuse = (status, error, code) => ({ ok: false, status, error, code });

  // Only on the developer's own computer, with the switch on, outside Vercel production and preview.
  function localTester(req) {
    const host = String(req.headers?.host ?? "").replace(/:\d+$/, "");
    return env.CONVERSATION_LOCAL_NO_AUTH === "1" && !["production", "preview"].includes(env.VERCEL_ENV)
      && ["localhost", "127.0.0.1"].includes(host) && LOOPBACK.has(req.socket?.remoteAddress ?? "");
  }

  async function signedIn(req) {
    const header = String(req.headers?.authorization ?? "");
    if (!header.startsWith("Bearer ") || typeof verifyToken !== "function") return { refused: refuse(401, "sign_in_required", "no_token") };
    const token = header.slice(7).trim();
    if (!token || token.length > 4096) return { refused: refuse(401, "sign_in_required", "no_token") };
    try {
      return { token, claims: await verifyToken(token) };
    } catch {
      return { refused: refuse(401, "sign_in_required", "token_invalid") };
    }
  }

  /**
   * A student: phone sign-in, and the registration named in X-Registration-Id, which must belong
   * to that phone account and be approved (or admitted by "Allow all students" and not rejected).
   * Without the header nobody is let in: the server never picks a registration for the caller.
   */
  async function student(req) {
    if (localTester(req)) return { ok: true, uid: "local", registrationId: "local", key: "local" };
    const { token, claims, refused } = await signedIn(req);
    if (refused) return refused;
    if (claims.provider !== "phone" || !claims.phone) return refuse(403, "phone_sign_in_required", "not_phone");
    const header = req.headers?.["x-registration-id"];
    const id = typeof header === "string" ? header.trim() : "";
    if (!id) return refuse(403, "registration_required", "no_registration");
    // A new registration's random ID, or an older registration stored under the uid.
    const legacy = id === claims.uid;
    if (!legacy && !REGISTRATION_ID.test(id)) return refuse(403, "registration_required", "bad_registration");
    const cacheKey = `${claims.uid}/${id}`;
    const cached = approvals.get(cacheKey);
    if (cached && cached.until > now()) return cached.result;
    // Rate limits stay per phone account, so sharing a phone does not multiply them.
    const admitted = { ok: true, uid: claims.uid, registrationId: id, key: `uid:${claims.uid}` };
    let result;
    try {
      const doc = await readDoc(`sessionRequests/${id}`, token);
      const field = (key) => (doc.state === "found" ? text(doc.fields, key) : null);
      const status = field("status");
      result = doc.state === "denied" ? refuse(403, "not_approved", "request_unreadable")
        : doc.state === "missing" ? refuse(403, "approval_pending", "no_request")
        // The rules already hide other phones' registrations; checked again here.
        : field("uid") !== claims.uid ? refuse(403, "not_approved", "request_mismatch")
        : !legacy && field("registrationId") !== id ? refuse(403, "not_approved", "request_mismatch")
        : status === "approved" ? admitted
        : status === "rejected" ? refuse(403, "not_approved", "rejected")
        : status === "pending" && flag(doc.fields, "autoAdmitted") ? admitted
        : refuse(403, "approval_pending", status === "pending" ? "pending" : "unknown_status");
    } catch {
      return refuse(503, "auth_unavailable", "approval_unavailable"); // never cached, never allowed
    }
    approvals.set(cacheKey, { until: now() + (result.ok ? APPROVED_CACHE_MS : DENIED_CACHE_MS), result });
    if (approvals.size > 5000) approvals.delete(approvals.keys().next().value);
    return result;
  }

  /** An admin: any sign-in method, and a document at admins/{uid}. Checked on its own, never cached. */
  async function admin(req) {
    const { token, claims, refused } = await signedIn(req);
    if (refused) return refused;
    try {
      const doc = await readDoc(`admins/${claims.uid}`, token);
      return doc.state === "found" ? { ok: true, uid: claims.uid, key: `admin:${claims.uid}` } : refuse(403, "admin_only", "not_admin");
    } catch {
      return refuse(503, "auth_unavailable", "admin_unavailable");
    }
  }

  return { student, admin };
}

/** Per-user rate limit, kept in memory on each server instance. */
export function createRateLimiter({ windowMs, max, now = Date.now }) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((at) => t - at < windowMs);
    recent.push(t);
    hits.set(key, recent);
    if (hits.size > 5000) hits.delete(hits.keys().next().value);
    return recent.length > max;
  };
}

/** The authorizer for the deployed endpoints, from environment variables. */
export async function authorizerFromEnv(env = process.env) {
  const projectId = projectIdFrom(env);
  return createAuthorizer({ verifyToken: await firebaseTokenVerifier(projectId), readDoc: firestoreReader(projectId), env });
}
