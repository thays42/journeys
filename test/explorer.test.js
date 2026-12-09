// Browser smoke tests for the explorer (src/explorer.js). Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, extname } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { stepKey, journeyHash } from "../src/model.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let server, url, browser;
const pages = {};   // path -> html, for each test

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    if (pages[p]) { res.writeHead(200, { "content-type": "text/html" }); res.end(pages[p]); return; }
    try {
      const body = await readFile(join(ROOT, p));
      res.writeHead(200, { "content-type": { ".js": "text/javascript", ".css": "text/css" }[extname(p)] || "text/plain" });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}`;
  browser = await playwright.chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

export const doc = () => ({
  version: 1, project: { name: "Fixture" },
  actors: { user: { label: "User" } },
  surfaces: { phone: { label: "Phone", viewport: { width: 390, height: 844 } } },
  screens: { Today: { status: "built", surface: "phone" }, Add: { status: "built", surface: "phone" } },
  journeys: [{ id: "j-add-01", title: "Add a task", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" }, test: "x.spec.ts",
    steps: [
      { actor: "user", action: "Open Today.", surface: "phone", screen: "Today", beats: [{ hold: 100 }, { tap: "fab" }] },
      { actor: "user", action: "Type and save.", surface: "phone", screen: "Add" },
    ] }],
});

/** Open a page that mounts the explorer with data and extras. Returns the Playwright page. */
export async function openExplorer(name, data, extras, hash, init) {
  pages[`/${name}.html`] = `<!doctype html><link rel="stylesheet" href="/src/tokens.css"><link rel="stylesheet" href="/src/explorer.css"><div id="app"></div>
<script type="module">import { mount } from "/src/explorer.js"; window.__je = mount(document.getElementById("app"), ${JSON.stringify({ data, extras, baseUrl: url + "/" })});</script>`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(`${url}/${name}.html${hash || ""}`);
  await page.waitForSelector(".je-header");
  return page;
}

test("explorer: live mode shows captures for unchanged steps and the mock, labeled, for changed ones", { skip }, async () => {
  const d = doc();
  const j = d.journeys[0];
  const rec = { status: "failed", hash: journeyHash(j), source: "playwright", at: "2026-12-09T00:00:00Z", run: "r1", video: null,
    steps: [
      { n: 1, key: stepKey(j.steps[0]), status: "passed", startShot: PNG, shot: PNG, beats: { 1: PNG }, boxes: { 1: [300, 700, 56, 56] } },
      { n: 2, key: "changed", status: "failed", error: "Error: boom", shot: PNG, beats: {} },
    ] };
  const extras = { evidence: { runs: [{ id: "r1", source: "playwright", at: rec.at }], journeys: { "j-add-01": rec }, tested: ["j-add-01"] } };
  const page = await openExplorer("live", d, extras, "#/j-add-01/phone/1", () => localStorage.setItem("journeys-source", "live"));
  await page.waitForSelector("img.je-live");
  assert.match(await page.textContent(".je-caption"), /Live/);
  assert.match(await page.textContent(".je-detail"), /Step: Passed/);
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector(".je-caption .je-src:not(.live)");
  assert.match(await page.textContent(".je-caption"), /Mock · this step changed since the last run/);
  assert.equal(await page.locator("img.je-live").count(), 0);
  // Home shows the test state.
  await page.keyboard.press("Escape");
  assert.match(await page.textContent(".je-home"), /failing 1\/2/);
  assert.deepEqual(page.errors, []);
  await page.close();
});
