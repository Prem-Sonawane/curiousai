// POST /api/report: saves an approved student's finished report for admins. See lib/report-server.mjs.
import { reportHandlerFromEnv } from "../lib/report-server.mjs";

let ready;
export default async function handler(req, res) {
  ready ??= reportHandlerFromEnv(process.env);
  try {
    return await (await ready)(req, res);
  } catch {
    ready = undefined; // try setting up again next time
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({ error: "unavailable" });
  }
}
