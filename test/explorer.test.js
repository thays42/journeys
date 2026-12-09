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

test("explorer: batch section, Before and After keep the matching step, diff marks", { skip }, async () => {
  const after = doc();
  const before = doc();
  before.journeys[0].steps.push({ actor: "user", action: "Old last step.", surface: "phone", screen: "Today" });
  after.journeys[0].steps[1].action = "Type, pick a date and save.";
  after.journeys.push({ ...structuredClone(after.journeys[0]), id: "j-add-02", title: "Snooze" });
  const extras = { batch: { name: "feature", base: "main", short: "abc1234", journeys: { "j-add-01": "changed", "j-add-02": "new" }, screens: {}, before, beforeUrl: url + "/before/" } };
  const page = await openExplorer("batch", after, extras, "#/");
  assert.match(await page.textContent(".je-batch"), /Batch · feature.*2 journeys · vs main @ abc1234/s);
  assert.match(await page.textContent(".je-batch"), /1 changed, -1 steps/);
  await page.click('.je-batch [data-id="j-add-01"]');
  assert.match(await page.textContent(".je-def"), /Removed in this batch/);
  // Walkthrough on step 2 (changed), then Before: still step 2.
  await page.evaluate(() => { location.hash = "#/j-add-01/phone/2"; });
  await page.waitForSelector('.je-rail [aria-current="step"]');
  await page.keyboard.press("b");
  await page.waitForFunction(() => location.hash === "#/j-add-01@before/phone/2");
  assert.match(await page.textContent(".je-detail .action"), /Type and save/);
  assert.equal(await page.locator('[data-act="version"][data-v="before"][aria-pressed="true"]').count(), 1);
  // A new journey has no Before.
  await page.evaluate(() => { location.hash = "#/j-add-02"; });
  await page.waitForSelector('[data-act="version"][data-v="before"][disabled]');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: comment on an element of the preview, reply and resolve (static page keeps them in the browser)", { skip }, async () => {
  pages["/today.html"] = `<!doctype html><body style="margin:0"><h1>Today</h1><div data-je-anchor="fab" style="position:absolute;right:20px;bottom:40px;width:56px;height:56px;background:#268bd2">+</div>`;
  const d = doc();
  d.screens.Today.preview = "today.html";
  const page = await openExplorer("comments", d, { review: { batch: "feature", comments: [] } }, "#/j-add-01/phone/1");
  await page.waitForSelector(".je-device iframe");
  await page.frameLocator(".je-device iframe").locator('[data-je-anchor="fab"]').waitFor();
  const fab = await page.frameLocator(".je-device iframe").locator('[data-je-anchor="fab"]').boundingBox();
  await page.keyboard.press("c");
  await page.waitForSelector(".je-device.commenting");
  await page.mouse.click(fab.x + fab.width / 2, fab.y + fab.height / 2);
  assert.match(await page.textContent(".je-float .el"), /On fab “\+”/);
  await page.fill('[data-in="draftText"]', "Make it bigger");
  await page.keyboard.press("Control+Enter");
  await page.waitForSelector(".je-pin.open");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("journeys-review:Fixture:feature")));
  const c = saved.comments[0];
  assert.equal(c.journey, "j-add-01");
  assert.equal(c.step, 1);
  assert.equal(c.source, "mock");
  assert.equal(c.element.anchor, "fab");
  assert.equal(c.element.text, "+");
  assert.ok(Number.isInteger(c.beat));
  // Reply, then resolve.
  await page.click(`[data-act="replyC"][data-cid="${c.id}"]`);
  await page.fill('[data-in="replyText"]', "Agreed");
  await page.click('[data-act="sendReply"]');
  await page.click(`[data-act="statusC"][data-cid="${c.id}"][data-v="resolved"]`);
  await page.waitForSelector(".je-pin.resolved");
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("journeys-review:Fixture:feature")).comments[0]);
  assert.equal(after.status, "resolved");
  assert.deepEqual(after.replies.map((r) => r.text), ["Agreed", ""]);
  // Static page: offers the copy for Claude. Home shows the open count chip only for open comments.
  assert.equal(await page.locator('[data-act="copyComments"]').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: a screen beat changes the screen within a step; the message carries screen and fixtures; response and trigger list show", { skip }, async () => {
  pages["/scr.html"] = `<!doctype html><body><script>
    const show = (m) => { document.body.textContent = [m.screen, JSON.stringify(m.state), m.fixtures ? m.fixtures.books.join(",") : "none"].join("|"); };
    const h = /je=([^&]*)/.exec(location.hash); if (h) show(JSON.parse(decodeURIComponent(h[1])));
    addEventListener("message", (e) => { if (e.data && e.data.type === "journeys:step") show(e.data); });
  </script>`;
  const d = doc();
  d.fixtures = { books: ["Dune", "Piranesi"] };
  d.screens.Today.preview = "scr.html?s=today";
  d.screens.Add.preview = "scr.html?s=add";
  const j = d.journeys[0];
  j.trigger = [{ text: "Saw it in a shop.", frequency: { rate: { per: "month", times: 0.5 } }, evidence: "\"I take a photo and forget.\"" }, { text: "Heard it on a podcast.", frequency: { cadence: "monthly" } }];
  delete j.frequency;
  j.steps = [{ actor: "user", action: "Tap add.", response: "The add sheet opens.", surface: "phone", screen: "Today", state: { n: 1 },
    beats: [{ hold: 300 }, { screen: "Add", state: { draft: "" } }, { hold: 400 }] }];
  const page = await openExplorer("screenbeat", d, {}, "#/j-add-01/phone/1");
  const body = page.frameLocator(".je-device iframe").locator("body");
  // Autoplay reaches the screen beat: the preview is now Add, started from the beat's state.
  await body.filter({ hasText: 'Add|{"draft":""}|Dune,Piranesi' }).waitFor();
  assert.match(await page.getAttribute(".je-device iframe", "src"), /scr\.html\?s=add#je=/);
  // Back to the first beat: the step's own screen and state.
  await page.click('.je-beats [data-b="0"]');
  await body.filter({ hasText: 'Today|{"n":1}|Dune,Piranesi' }).waitFor();
  assert.match(await page.textContent(".je-detail"), /Tap add\.\s*→ The add sheet opens\./);
  assert.match(await page.textContent(".je-rail"), /→ The add sheet opens\..*→ Add/s);
  assert.match(await page.textContent(".je-beats"), /go to Add/);
  // Definition: every trigger with its own frequency and quote, and the total.
  await page.keyboard.press("1");
  const def = await page.textContent(".je-def");
  assert.match(def, /Triggers.*Saw it in a shop\..*Every other month.*I take a photo and forget.*Heard it on a podcast\..*Monthly/s);
  assert.match(def, /Frequency\s*About 1\.5 × a month, across 2 triggers/);
  await page.keyboard.press("Escape");
  assert.match(await page.textContent(".je-home"), /Exists · About 1\.5 × a month · Phone/);
  await page.fill('[data-in="q"]', "podcast");
  assert.equal(await page.locator('.je-row[data-id="j-add-01"]').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});
