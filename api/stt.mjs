// POST /api/stt: voice for approved, phone-verified students only. See lib/speech-server.mjs.
import { speechHandlerFromEnv } from "../lib/speech-server.mjs";

let ready;
export default async function handler(req, res) {
  ready ??= speechHandlerFromEnv("stt", process.env);
  try {
    return await (await ready)(req, res);
  } catch {
    ready = undefined; // try setting up again next time
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({ error: "speech_unavailable", message: "Voice is not available right now. You can type your answer instead." });
  }
}
