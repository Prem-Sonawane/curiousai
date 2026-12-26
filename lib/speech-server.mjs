// Server side of voice: /api/stt (speech to text) and /api/tts (text to speech).
//
// Only an approved, phone-verified student may use them (lib/auth.mjs), within a per-student
// limit. The browser sends only what it must: a short recording and its format, or a short
// piece of text. The server builds the whole Google request itself, with a fixed language,
// model and voice, so the Google Cloud key cannot be used for anything else. The key, Google's
// replies on failure and any internal error never reach the browser or the logs.

import { authorizerFromEnv, createRateLimiter } from "./auth.mjs";

export const LIMITS = Object.freeze({
  stt: { maxBody: 1_100_000, maxAudio: 1_000_000, windowMs: 10 * 60 * 1000, max: 40, timeoutMs: 20000 }, // about a minute of speech
  tts: { maxBody: 4_000, maxText: 1_200, windowMs: 10 * 60 * 1000, max: 80, timeoutMs: 15000 },
});
const ENCODINGS = Object.freeze({ WEBM_OPUS: 48000, OGG_OPUS: 48000, MP4: null });
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// Words a student may say that a general model often mishears. Set here, never by the browser.
const PHRASES = [
  "JEE", "JEE Main", "JEE Advanced", "NEET", "BITSAT", "MHT-CET", "CUET", "NDA", "CLAT", "CA", "UPSC",
  "PCM", "PCB", "PCMB", "Science", "Commerce", "Arts", "Humanities", "Physics", "Chemistry", "Mathematics", "Biology",
  "Class 10", "Class 11", "Class 12", "SSC", "CBSE", "ICSE", "IIT", "NIT", "MBBS", "engineering", "medical", "doctor",
  "biotech", "software engineer", "data science", "machine learning", "artificial intelligence", "cybersecurity",
  "aerospace", "neuroscience", "pilot", "entrepreneur", "psychology", "design", "law",
];

// What the student is told. Short, kind, and never a provider's own words.
export const MESSAGES = Object.freeze({
  sign_in_required: "Please sign in again to use voice.",
  phone_sign_in_required: "Please sign in with your phone number to use voice.",
  approval_pending: "Voice will work once your session has been approved.",
  not_approved: "Voice is not available for this session.",
  auth_unavailable: "We could not check your session just now. Please try again in a moment.",
  slow_down: "You have used voice a lot in a short time. Please type for a few minutes, then try again.",
  too_large: "That recording is too long. Please keep each answer under a minute.",
  invalid_request: "Something went wrong with that request. Please try again.",
  not_configured: "Voice is not available right now. You can type your answer instead.",
  speech_unavailable: "Voice is not available right now. You can type your answer instead.",
  method_not_allowed: "Something went wrong with that request. Please try again.",
});

/** Checks an STT request. Returns { encoding, audio } or null. */
export function readSttRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.some((k) => !["encoding", "audio"].includes(k))) return null;
  const { encoding, audio } = body;
  if (typeof encoding !== "string" || !Object.hasOwn(ENCODINGS, encoding)) return null;
  if (typeof audio !== "string" || audio.length < 16 || audio.length > LIMITS.stt.maxAudio || audio.length % 4 !== 0 || !BASE64.test(audio)) return null;
  return { encoding, audio };
}

/** Checks a TTS request. Returns { text } or null. Text only: never SSML, voices or settings. */
export function readTtsRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  if (Object.keys(body).some((k) => k !== "text")) return null;
  if (typeof body.text !== "string") return null;
  const text = body.text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!text || text.length > LIMITS.tts.maxText) return null;
  return { text };
}

const googleRequest = {
  stt: ({ encoding, audio }) => ({
    url: "https://speech.googleapis.com/v1/speech:recognize",
    body: {
      config: {
        encoding, ...(ENCODINGS[encoding] ? { sampleRateHertz: ENCODINGS[encoding] } : {}),
        languageCode: "en-IN", model: "latest_long", enableAutomaticPunctuation: true, maxAlternatives: 1,
        speechContexts: [{ phrases: PHRASES, boost: 20 }],
      },
      audio: { content: audio },
    },
  }),
  tts: ({ text }) => ({
    url: "https://texttospeech.googleapis.com/v1/text:synthesize",
    body: {
      input: { text },
      voice: { languageCode: "en-IN", name: "en-IN-Neural2-D", ssmlGender: "FEMALE" },
      audioConfig: { audioEncoding: "MP3", speakingRate: 1.0, pitch: 0.0 },
    },
  }),
};

// Only the parts of Google's reply the page uses.
const reply = {
  stt: (data) => ({ transcript: String(data?.results?.[0]?.alternatives?.[0]?.transcript ?? "").trim().slice(0, 2000) }),
  tts: (data) => (typeof data?.audioContent === "string" && BASE64.test(data.audioContent) ? { audioContent: data.audioContent } : null),
};

/**
 * Builds one speech handler. Everything outside this file is passed in, so tests use fakes.
 *   kind       "stt" or "tts"
 *   apiKey     the Google Cloud key, or empty
 *   authorize  { student(req) } from lib/auth.mjs
 *   fetchImpl  fetch, for the Google call
 *   log        (record) -> void; codes and timings only
 */
export function createSpeechHandler({ kind, apiKey, authorize, fetchImpl = globalThis.fetch, log = () => {}, now = Date.now } = {}) {
  if (!["stt", "tts"].includes(kind)) throw new Error("kind must be stt or tts");
  const limits = LIMITS[kind];
  const limited = createRateLimiter({ windowMs: limits.windowMs, max: limits.max, now });
  const read = kind === "stt" ? readSttRequest : readTtsRequest;

  return async function handler(req, res) {
    const started = now();
    const done = (status, body, code) => {
      log({ event: "speech", kind, status, code, ms: now() - started });
      res.setHeader?.("Cache-Control", "no-store");
      return res.status(status).json(body);
    };
    const fail = (status, error, code) => done(status, { error, message: MESSAGES[error] ?? MESSAGES.invalid_request }, code);

    if (req.method !== "POST") return fail(405, "method_not_allowed", "method");
    if (!String(req.headers?.["content-type"] ?? "").startsWith("application/json")) return fail(415, "invalid_request", "content_type");
    const declared = Number(req.headers?.["content-length"]);
    if (Number.isFinite(declared) && declared > limits.maxBody) return fail(413, "too_large", "size");

    const who = await authorize.student(req);
    if (!who.ok) return fail(who.status, who.error, `auth_${who.code}`);
    if (limited(who.key)) return fail(429, "slow_down", "rate");

    let size;
    try { size = JSON.stringify(req.body ?? null).length; } catch { size = Infinity; }
    if (!(size <= limits.maxBody)) return fail(413, "too_large", "size");
    const request = read(req.body);
    if (!request) return fail(400, "invalid_request", "invalid");
    if (!apiKey) return fail(503, "not_configured", "no_key");

    const { url, body } = googleRequest[kind](request);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
    try {
      // The key goes in a header, never in the URL, so it cannot appear in a logged address.
      const response = await fetchImpl(url, {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
        body: JSON.stringify(body),
      });
      if (!response.ok) return fail(502, "speech_unavailable", `provider_${response.status}`);
      const out = reply[kind](await response.json());
      if (!out) return fail(502, "speech_unavailable", "provider_reply");
      return done(200, out, "ok");
    } catch (err) {
      return fail(err?.name === "AbortError" ? 504 : 502, "speech_unavailable", err?.name === "AbortError" ? "timeout" : "provider_error");
    } finally {
      clearTimeout(timer);
    }
  };
}

/** A handler for a deployed endpoint, from environment variables. */
export async function speechHandlerFromEnv(kind, env = process.env) {
  return createSpeechHandler({
    kind, apiKey: env.GOOGLE_API_KEY ?? "", authorize: await authorizerFromEnv(env),
    log: (record) => console.log(JSON.stringify(record)),
  });
}
