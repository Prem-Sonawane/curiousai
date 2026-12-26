// Server-only Firestore access as a Google service account, for writes no browser may make
// (student reports). The service account is not limited by firestore.rules, so callers must do
// their own checks first. It uses Firestore's REST API and `jose`, the same approach as
// lib/auth.mjs, so the Firebase Admin SDK is not needed.
//
// The key comes from the FIREBASE_SERVICE_ACCOUNT environment variable (the JSON key file's
// contents), set only in Vercel. It is never sent to a browser, logged or returned.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/datastore";
const PATH = /^(sessionRequests|studentReports)\/[A-Za-z0-9_-]{1,128}$/;

/** The service account from the environment, or null if it is missing or unusable. */
export function serviceAccountFrom(env = {}) {
  try {
    const key = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT ?? "");
    if (typeof key?.client_email !== "string" || typeof key?.private_key !== "string") return null;
    // A key pasted with its line breaks written as the two characters \n is read as intended.
    const privateKey = key.private_key.includes("\\n") ? key.private_key.replace(/\\n/g, "\n") : key.private_key;
    return { clientEmail: key.client_email, privateKey, projectId: typeof key.project_id === "string" ? key.project_id : null };
  } catch {
    return null;
  }
}

/**
 * Why there is no usable service account: "missing", "invalid", "wrong_project" (the key belongs
 * to a different Firebase project from the one the app uses), or null when there is one.
 */
export function serviceAccountProblem(env = {}, projectId = null) {
  if (!String(env.FIREBASE_SERVICE_ACCOUNT ?? "").trim()) return "missing";
  const account = serviceAccountFrom(env);
  if (!account) return "invalid";
  return projectId && account.projectId && account.projectId !== projectId ? "wrong_project" : null;
}

/**
 * A short reason for a storage failure, safe to log and to show an admin: only the HTTP status
 * from Google, or the kind of error. Never a message that could hold a key or a reply's text.
 */
export function storageReason(err) {
  const message = String(err?.message ?? "");
  if (/^(token|firestore) \d{3}$|^token missing$|^key unreadable$/.test(message)) return message;
  if (err?.name === "AbortError") return "timeout";
  if (typeof err?.code === "string" && /^ERR_[A-Z_]+$/.test(err.code)) return err.code; // for example a key that cannot be read
  return err?.name === "TypeError" ? "network" : "error";
}

/** A function that resolves to an access token for the service account, renewed before it expires. */
export function serviceTokenSource(account, { fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 5000 } = {}) {
  let cached = null; // { token, until }
  return async () => {
    if (cached && cached.until > now()) return cached.token;
    const { SignJWT, importPKCS8 } = await import("jose");
    let key;
    try {
      key = await importPKCS8(account.privateKey, "RS256");
    } catch {
      throw new Error("key unreadable"); // never the key, nor jose's message about it
    }
    const t = Math.floor(now() / 1000);
    const assertion = await new SignJWT({ scope: SCOPE }).setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(account.clientEmail).setSubject(account.clientEmail).setAudience(TOKEN_URL)
      .setIssuedAt(t).setExpirationTime(t + 3600).sign(key);
    const res = await timed(fetchImpl, TOKEN_URL, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
    }, timeoutMs);
    if (!res.ok) throw new Error(`token ${res.status}`); // the reply is never logged: it may echo details
    const reply = await res.json();
    if (typeof reply?.access_token !== "string") throw new Error("token missing");
    const lifetime = Number(reply.expires_in) > 0 ? Number(reply.expires_in) : 3600;
    cached = { token: reply.access_token, until: now() + (lifetime - 300) * 1000 };
    return cached.token;
  };
}

/**
 * Reads and writes the allowed documents as the service account.
 *   get(path)                     -> { state: "found", fields } | { state: "missing" }
 *   createOrUpdate(path, fields)  -> "created" | "updated"
 * createOrUpdate keeps one document per path: the first save sets createdAt; a later save
 * replaces the given fields, keeps createdAt, sets updatedAt and adds 1 to saveCount.
 * `origin` is for the local emulator in tests.
 */
export function serviceFirestore(projectId, getToken, { fetchImpl = globalThis.fetch, timeoutMs = 6000, origin = "https://firestore.googleapis.com" } = {}) {
  const root = `projects/${projectId}/databases/(default)/documents`;
  const call = async (url, options = {}) => timed(fetchImpl, `${origin}/v1/${url}`, {
    ...options, headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json", ...options.headers },
  }, timeoutMs);
  const check = (path) => { if (!PATH.test(path)) throw new Error("path not allowed"); };
  const commit = (write) => call(`${root}:commit`, { method: "POST", body: JSON.stringify({ writes: [write] }) });

  return {
    async get(path) {
      check(path);
      const res = await call(`${root}/${path}`);
      if (res.status === 404) return { state: "missing" };
      if (!res.ok) throw new Error(`firestore ${res.status}`);
      return { state: "found", fields: (await res.json())?.fields ?? {} };
    },
    async createOrUpdate(path, fields) {
      check(path);
      const name = `${root}/${path}`;
      const first = await commit({
        update: { name, fields: { ...fields, saveCount: { integerValue: "1" } } },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }, { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      });
      if (first.ok) return "created";
      if (![400, 409].includes(first.status)) throw new Error(`firestore ${first.status}`);
      // Already saved for this path: update it in place, never add a second document.
      const again = await commit({
        update: { name, fields },
        updateMask: { fieldPaths: Object.keys(fields).map(fieldPath) },
        currentDocument: { exists: true },
        updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }, { fieldPath: "saveCount", increment: { integerValue: "1" } }],
      });
      if (!again.ok) throw new Error(`firestore ${again.status}`);
      return "updated";
    },
  };
}

/** Firestore REST values for the plain data reports use. */
export function toFirestore(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestore) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toFirestore(v)])) } };
}

const fieldPath = (key) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : `\`${key.replace(/[`\\]/g, "\\$&")}\``);

async function timed(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
