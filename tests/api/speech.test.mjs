// The voice endpoints (lib/speech-server.mjs), with a fake Google and fake sign-in checks.
// Nothing reaches the network, and the fake key exists only to prove it never leaks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { LIMITS, MESSAGES, createSpeechHandler, readSttRequest, readTtsRequest } from "../../lib/speech-server.mjs";
import { createAuthorizer } from "../../lib/auth.mjs";

const FAKE_KEY = "AIzaFAKE-speech-key-never-real-0000";
const AUDIO = Buffer.from("fake opus audio bytes for the test").toString("base64");
const STT_OK = { encoding: "WEBM_OPUS", audio: AUDIO };
const TTS_OK = { text: "If you had a free weekend, what would you like to try?" };

const approved = { "sessionRequests/s1": "approved", "sessionRequests/s2": "pending", "sessionRequests/s3": "rejected" };
const tokens = { good: { uid: "s1", phone: "+919999999999", provider: "phone" }, pending: { uid: "s2", phone: "+919999999998", provider: "phone" },
  rejected: { uid: "s3", phone: "+919999999997", provider: "phone" }, email: { uid: "a1", phone: null, provider: "password" } };
const authorize = createAuthorizer({
  verifyToken: async (t) => { if (!tokens[t]) throw new Error("invalid or expired"); return tokens[t]; },
  readDoc: async (path) => (approved[path] ? { state: "found", fields: { uid: { stringValue: path.split("/")[1] }, status: { stringValue: approved[path] } } } : { state: "missing" }),
});

function google(reply) {
  const calls = [];
  const fetchImpl = async (url, options) => { calls.push({ url, options, body: JSON.parse(options.body) }); return typeof reply === "function" ? reply() : reply; };
  return { calls, fetchImpl };
}
const okReply = (body) => ({ ok: true, status: 200, json: async () => body });
const make = (kind, reply, extra = {}) => {
  const g = google(reply ?? okReply(kind === "stt" ? { results: [{ alternatives: [{ transcript: " I love drawing ", confidence: 0.9 }] }] } : { audioContent: "SUQzBAAAAAAA" }));
  const logs = [];
  return { ...g, logs, handler: createSpeechHandler({ kind, apiKey: FAKE_KEY, authorize, fetchImpl: g.fetchImpl, log: (r) => logs.push(r), ...extra }) };
};
function call(handler, body, { token = "good", method = "POST", type = "application/json", length } = {}) {
  const json = JSON.stringify(body);
  const req = { method, body, socket: { remoteAddress: "203.0.113.9" }, headers: { "content-type": type, "content-length": String(length ?? json?.length ?? 0), host: "curious.example", ...(token ? { authorization: `Bearer ${token}`, "x-registration-id": tokens[token]?.uid ?? "s1" } : {}) } };
  return new Promise((resolve) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, json(value) { resolve({ status: this.code, body: value, headers: this.headers }); return this; } };
    handler(req, res);
  });
}

test("an approved student gets a transcript, and only the transcript", async () => {
  const { handler, calls } = make("stt");
  const r = await call(handler, STT_OK);
  assert.deepEqual([r.status, r.body], [200, { transcript: "I love drawing" }]);
  assert.equal(r.headers["Cache-Control"], "no-store");
  // The server sets everything about the Google request; the key goes in a header, not the URL.
  const [{ url, options, body }] = calls;
  assert.equal(url, "https://speech.googleapis.com/v1/speech:recognize");
  assert.equal(options.headers["X-Goog-Api-Key"], FAKE_KEY);
  assert.doesNotMatch(url, /key=/);
  assert.equal(body.config.languageCode, "en-IN");
  assert.equal(body.config.model, "latest_long");
  assert.equal(body.audio.content, AUDIO);
});

test("an approved student gets speech audio for short text, with the fixed voice", async () => {
  const { handler, calls } = make("tts");
  const r = await call(handler, TTS_OK);
  assert.deepEqual([r.status, r.body], [200, { audioContent: "SUQzBAAAAAAA" }]);
  assert.deepEqual(calls[0].body.voice, { languageCode: "en-IN", name: "en-IN-Neural2-D", ssmlGender: "FEMALE" });
  assert.deepEqual(calls[0].body.input, { text: TTS_OK.text });
});

test("unauthenticated, invalid, expired and non-phone requests are refused before Google is called", async () => {
  for (const kind of ["stt", "tts"]) {
    const { handler, calls } = make(kind);
    const body = kind === "stt" ? STT_OK : TTS_OK;
    for (const [token, status, error] of [[null, 401, "sign_in_required"], ["forged", 401, "sign_in_required"], ["expired", 401, "sign_in_required"], ["email", 403, "phone_sign_in_required"]]) {
      const r = await call(handler, body, { token });
      assert.deepEqual([r.status, r.body.error, r.body.message], [status, error, MESSAGES[error]], `${kind} ${token}`);
    }
    assert.equal(calls.length, 0, kind);
  }
});

test("pending and rejected students cannot use voice", async () => {
  for (const kind of ["stt", "tts"]) {
    const { handler, calls } = make(kind);
    assert.equal((await call(handler, kind === "stt" ? STT_OK : TTS_OK, { token: "pending" })).body.error, "approval_pending");
    assert.equal((await call(handler, kind === "stt" ? STT_OK : TTS_OK, { token: "rejected" })).body.error, "not_approved");
    assert.equal(calls.length, 0);
  }
});

test("too many requests from one student are slowed down, and others are not affected", async () => {
  let t = 0;
  const { handler, calls } = make("tts", undefined, { now: () => t });
  for (let i = 0; i < LIMITS.tts.max; i++) assert.equal((await call(handler, TTS_OK)).status, 200, `request ${i + 1}`);
  const over = await call(handler, TTS_OK);
  assert.deepEqual([over.status, over.body.error], [429, "slow_down"]);
  assert.equal(calls.length, LIMITS.tts.max);
  t += LIMITS.tts.windowMs + 1;
  assert.equal((await call(handler, TTS_OK)).status, 200);
  assert.ok(LIMITS.stt.max <= 60 && LIMITS.tts.max <= 120, "limits stay small");
});

test("invalid payloads are refused: unknown fields, settings, SSML, oversized audio or text", async () => {
  const stt = make("stt");
  const badStt = [
    null, [], {}, { audio: AUDIO }, { encoding: "LINEAR16", audio: AUDIO }, { encoding: "WEBM_OPUS", audio: "not base64!!" },
    { encoding: "WEBM_OPUS", audio: "" }, { ...STT_OK, config: { languageCode: "fr-FR" } }, { ...STT_OK, model: "video" },
    { encoding: "WEBM_OPUS", audio: "A".repeat(LIMITS.stt.maxAudio + 4) },
  ];
  for (const body of badStt) assert.ok([400, 413].includes((await call(stt.handler, body)).status), String(JSON.stringify(body)).slice(0, 60));
  assert.equal(stt.calls.length, 0);
  const tts = make("tts");
  for (const body of [{}, { text: "" }, { text: "   " }, { text: 5 }, { text: "a".repeat(LIMITS.tts.maxText + 1) }, { ...TTS_OK, voice: { name: "x" } }, { ssml: "<speak>hi</speak>" }, { input: { text: "hi" } }]) {
    assert.equal((await call(tts.handler, body)).status, 400, JSON.stringify(body).slice(0, 60));
  }
  assert.equal(tts.calls.length, 0);
  assert.equal((await call(stt.handler, STT_OK, { length: LIMITS.stt.maxBody + 1 })).status, 413);
  assert.equal((await call(stt.handler, STT_OK, { method: "GET" })).status, 405);
  assert.equal((await call(stt.handler, STT_OK, { type: "text/plain" })).status, 415);
  assert.equal(readSttRequest({ encoding: "OGG_OPUS", audio: AUDIO }).encoding, "OGG_OPUS");
  assert.equal(readTtsRequest({ text: " hello\u0000 " }).text, "hello");
});

test("provider errors, slow providers and a missing key never expose secrets or raw messages", async () => {
  const leaky = { ok: false, status: 400, json: async () => ({ error: { message: `API key not valid key=${FAKE_KEY}`, status: "INVALID_ARGUMENT" } }) };
  const failures = [leaky, { ok: false, status: 429, json: async () => ({ error: { message: "Quota exceeded for project 261946209072" } }) }, () => { throw new Error(`socket hang up ${FAKE_KEY}`); }];
  for (const [kind, reply] of [...failures.flatMap((f) => [["stt", f], ["tts", f]]), ["tts", okReply({ audioContent: "<script>" })]]) {
    const { handler, logs } = make(kind, reply);
    const r = await call(handler, kind === "stt" ? STT_OK : TTS_OK);
    assert.deepEqual([r.status, r.body], [502, { error: "speech_unavailable", message: MESSAGES.speech_unavailable }], kind);
    assert.doesNotMatch(JSON.stringify([r, logs]), /AIza|key=|valid|Quota|261946209072|socket|INVALID/);
  }
  const slow = make("tts", () => new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), 5)));
  assert.equal((await call(slow.handler, TTS_OK)).status, 504);
  const noKey = createSpeechHandler({ kind: "stt", apiKey: "", authorize, fetchImpl: async () => { throw new Error("must not be called"); } });
  assert.deepEqual((await call(noKey, STT_OK)).body, { error: "not_configured", message: MESSAGES.not_configured });
});

test("the deployed endpoints use these handlers, and the old open ones are gone", () => {
  assert.ok(!existsSync(new URL("../../api/stt.js", import.meta.url)) && !existsSync(new URL("../../api/tts.js", import.meta.url)));
  for (const kind of ["stt", "tts"]) {
    const src = readFileSync(new URL(`../../api/${kind}.mjs`, import.meta.url), "utf8");
    assert.match(src, new RegExp(`speechHandlerFromEnv\\("${kind}"`));
    assert.doesNotMatch(src, /GOOGLE_API_KEY|googleapis|error\.message/);
  }
  const server = readFileSync(new URL("../../lib/speech-server.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(server, /\?key=|err\.message|error\.message/);
});
