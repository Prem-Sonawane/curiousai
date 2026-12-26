// Local development only: serves public/ on this computer, plus the conversation endpoint.
// Run with `npm run dev`. `npx vercel dev` does the same with Vercel's own tools.
//
// Files are sent with "no-store", because a browser that keeps one old engine file and loads
// the rest new cannot start the app. Settings, including GEMINI_API_KEY, are read from
// .env.local if it exists. Their values are never printed.
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../public", import.meta.url));
const ENV_FILE = fileURLToPath(new URL("../.env.local", import.meta.url));
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
process.env.VERCEL_ENV ??= "development";
const { default: conversation } = await import("../api/conversation.mjs");
const speech = { "/api/stt": (await import("../api/stt.mjs")).default, "/api/tts": (await import("../api/tts.mjs")).default, "/api/report": (await import("../api/report.mjs")).default };

const PORT = Number(process.env.PORT) || 8010;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const MAX_BODY = 1_100_000; // each endpoint applies its own, smaller limit too

// Just enough of Vercel's request and response helpers for api/conversation.mjs.
async function api(req, res, endpoint = conversation) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) { res.writeHead(413, { "Content-Type": "application/json" }); res.end('{"error":"too_large"}'); return; }
    chunks.push(chunk);
  }
  try { req.body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; } catch { req.body = null; }
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (value) => { if (!res.hasHeader("Content-Type")) res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(value)); return res; };
  await endpoint(req, res);
}

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path === "/api/conversation") return await api(req, res);
    if (speech[path]) return await api(req, res, speech[path]);
    const file = normalize(join(ROOT, path.endsWith("/") ? `${path}index.html` : path));
    if (!file.startsWith(ROOT + sep)) throw new Error("outside public/");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": `${TYPES[extname(file)] ?? "application/octet-stream"}; charset=utf-8`, "Cache-Control": "no-store" });
    res.end(body);
  } catch {
    if (res.headersSent) return;
    res.writeHead(404, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
    res.end("Not found");
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Curious Minds is running at http://localhost:${PORT} (press Ctrl+C to stop)`);
  console.log(`AI conversation: ${process.env.GEMINI_API_KEY ? "key found in the environment" : "no GEMINI_API_KEY, so the engine's own wording is used"}`);
});
