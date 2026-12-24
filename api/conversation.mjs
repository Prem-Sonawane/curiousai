// POST /api/conversation: the only route to the AI conversation. See lib/conversation-server.mjs.
// It needs a signed-in student (a Firebase ID token), or the local-only switch described in DEVELOPMENT.md.
import { handlerFromEnv } from "../lib/conversation-server.mjs";

let ready;
export default async function handler(req, res) {
  ready ??= handlerFromEnv(process.env);
  try {
    return await (await ready)(req, res);
  } catch {
    ready = undefined; // try setting up again next time
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({ error: "unavailable" });
  }
}
