// Runs the real page in an installed Chrome, offline, with Firebase, charts and PDF stubbed.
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

const SCRIPT = process.env.SCRIPT_UNDER_TEST ?? new URL("../../public/script.js", import.meta.url);
const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function page() {
  return file("../../public/index.html")
    .replace(/<script src="https:[^>]*><\/script>/g, "")
    .replace(/<link[^>]+https:[^>]*>/g, "")
    .replace('<script src="script.js"></script>',
      '<script src="stubs.js"></script><script src="script.js"></script><script src="driver.js"></script>');
}

test("page behaviour in Chrome: hostile values stay text, admin access is guarded", {
  skip: CHROME ? false : "Chrome not found. Set CHROME_PATH to run the browser checks",
  timeout: 90_000,
}, async () => {
  const files = {
    "/": ["text/html", page()],
    "/stubs.js": ["text/javascript", file("./stubs.js")],
    "/driver.js": ["text/javascript", file("./driver.js")],
    "/script.js": ["text/javascript", readFileSync(SCRIPT, "utf8")],
    "/style.css": ["text/css", file("../../public/style.css")],
  };
  files["/pdf-reader.mjs"] = ["text/javascript", file("../engine/pdf-reader.mjs")];
  for (const name of readdirSync(new URL("../../public/engine/", import.meta.url))) {
    files[`/engine/${name}`] = ["text/javascript", file(`../../public/engine/${name}`)];
  }
  files["/visuals/manifest.mjs"] = ["text/javascript", file("../../public/visuals/manifest.mjs")];
  for (const name of ["curious-minds-front-cover.png", "curious-minds-back-cover.png"]) {
    files[`/assets/${name}`] = ["image/png", readFileSync(new URL(`../../public/assets/${name}`, import.meta.url))];
  }
  // Pictures. A few are left out on purpose, so the page is also checked with pictures that fail to load.
  for (const name of readdirSync(new URL("../../public/assets/cards/", import.meta.url)).filter((n) => !n.startsWith("field-ai"))) {
    files[`/assets/cards/${name}`] = ["image/svg+xml", file(`../../public/assets/cards/${name}`)];
  }
  for (const name of readdirSync(new URL("../../public/assets/people/", import.meta.url)).filter((n) => !n.startsWith("satya"))) {
    files[`/assets/people/${name}`] = ["image/jpeg", readFileSync(new URL(`../../public/assets/people/${name}`, import.meta.url))];
  }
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

  const profile = mkdtempSync(join(tmpdir(), "curious-xss-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`,
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", // no outside network
    `http://127.0.0.1:${server.address().port}/`,
  ], { stdio: "ignore" });
  const exited = new Promise((resolve) => chrome.on("exit", resolve));
  const timer = setTimeout(() => finish({ results: [], failures: ["The page did not report a result"], xss: null }), 35_000);

  try {
    const { results, failures, xss } = await finished;
    assert.deepEqual(failures, []);
    assert.equal(xss, null);
    assert.ok(results.length >= 42, `only ${results.length} checks ran`);
  } finally {
    clearTimeout(timer);
    chrome.kill();
    await exited;
    server.close();
    server.closeAllConnections();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
