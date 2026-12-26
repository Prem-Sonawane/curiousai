// The admin panel's layout, in an installed Chrome, at a laptop and a phone window size.
// Offline, with Firebase stubbed (stubs.js); the checks run in the page (admin-layout.js).
// Set CHROME_PATH if Chrome is not in a usual place. Without Chrome this test is SKIPPED.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].find((path) => path && existsSync(path));

const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const page = () => file("../../public/index.html")
  .replace(/<script src="https:[^>]*><\/script>/g, "")
  .replace(/<link[^>]+https:[^>]*>/g, "")
  .replace('<script src="script.js"></script>', '<script src="stubs.js"></script><script src="script.js"></script><script src="admin-layout.js"></script>');

// The page runs in a frame of exactly the size under test: headless Chrome will not make a
// window narrower than 500px, and a frame's width is what the page's CSS responds to.
async function inChrome([width, height]) {
  const files = {
    "/": ["text/html", `<!DOCTYPE html><body style="margin:0"><iframe src="/app" style="border:0;width:${width}px;height:${height}px"></iframe></body>`],
    "/app": ["text/html", page()],
    "/stubs.js": ["text/javascript", file("./stubs.js")],
    "/admin-layout.js": ["text/javascript", file("./admin-layout.js")],
    "/script.js": ["text/javascript", file("../../public/script.js")],
    "/style.css": ["text/css", file("../../public/style.css")],
    "/visuals/manifest.mjs": ["text/javascript", file("../../public/visuals/manifest.mjs")],
  };
  for (const name of readdirSync(new URL("../../public/engine/", import.meta.url))) files[`/engine/${name}`] = ["text/javascript", file(`../../public/engine/${name}`)];
  let finish;
  const finished = new Promise((resolve) => { finish = resolve; });
  const server = createServer((req, res) => {
    if (req.url === "/result") {
      let body = "";
      req.on("data", (d) => { body += d; }).on("end", () => { res.end(); finish(JSON.parse(body)); });
      return;
    }
    const [type, content] = files[req.url] ?? [];
    res.writeHead(content === undefined ? 404 : 200, { "Content-Type": `${type ?? "text/plain"}; charset=utf-8` });
    res.end(content);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const profile = mkdtempSync(join(tmpdir(), "curious-layout-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars", `--window-size=${Math.max(width, 500) + 40},${height + 40}`, `--user-data-dir=${profile}`,
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", `http://127.0.0.1:${server.address().port}/`,
  ], { stdio: "ignore" });
  const exited = new Promise((resolve) => chrome.on("exit", resolve));
  const timer = setTimeout(() => finish({ failures: ["The page did not report a result"], measured: [] }), 30_000);
  try {
    return await finished;
  } finally {
    clearTimeout(timer);
    chrome.kill();
    await exited;
    server.close();
    server.closeAllConnections();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

for (const [name, size] of [["laptop, 1440 × 900", [1440, 900]], ["phone, 390 × 844", [390, 844]]]) {
  test(`admin panel layout: ${name}`, { skip: CHROME ? false : "Chrome not found. Set CHROME_PATH to run the browser checks", timeout: 60_000 }, async () => {
    const { failures, measured, width } = await inChrome(size);
    assert.deepEqual(failures, []);
    assert.equal(width, size[0], "the window was not the requested size");
    assert.deepEqual(measured, ["home", "history", "reports", "2026 folder", "2027 folder", "report"]);
  });
}
