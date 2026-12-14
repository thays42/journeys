// Browser smoke tests for the explorer (src/explorer.js). Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, extname } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { stepKey, journeyHash } from "../src/model.js";
import { locate, load } from "../src/store.js";
import { dwellFor, DWELL } from "../src/explorer.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let server, url, browser, videoDir, videoFile;
const pages = {};   // path -> html, for each test

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    if (pages[p]) { const send = () => { res.writeHead(200, { "content-type": "text/html" }); res.end(pages[p]); }; if (p.startsWith("/slow")) setTimeout(send, 500); else send(); return; }
    // The recording made in before(), with byte ranges so the browser can seek in it.
    if (p === "/video.webm" && videoFile) {
      const body = await readFile(videoFile), m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
      const from = m ? +m[1] : 0, to = m && m[2] ? Math.min(+m[2], body.length - 1) : body.length - 1;
      res.writeHead(m ? 206 : 200, { "content-type": "video/webm", "accept-ranges": "bytes", "content-length": to - from + 1, ...(m ? { "content-range": `bytes ${from}-${to}/${body.length}` } : {}) });
      res.end(body.subarray(from, to + 1));
      return;
    }
    try {
      const body = await readFile(join(ROOT, p));
      res.writeHead(200, { "content-type": { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" }[extname(p)] || "text/plain" });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}`;
  browser = await playwright.chromium.launch();
  // A 3 s recording of a phone-sized page with a button where the evidence below says the run tapped.
  videoDir = await mkdtemp(join(tmpdir(), "journeys-video-"));
  const ctx = await browser.newContext({ viewport: VIEW, recordVideo: { dir: videoDir, size: VIEW } });
  const pg = await ctx.newPage();
  await pg.setContent(`<body style="margin:0;background:#fdf6e3"><style>@keyframes spin { to { transform: rotate(360deg) } }</style>
    <div style="position:absolute;left:20px;top:20px;width:24px;height:24px;background:#657b83;animation:spin 1s linear infinite"></div>
    <div style="position:absolute;left:${FAB[0]}px;top:${FAB[1]}px;width:${FAB[2]}px;height:${FAB[3]}px;border-radius:16px;background:#268bd2"></div>`);
  await pg.waitForTimeout(3000);
  await ctx.close();
  videoFile = await pg.video().path();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); if (videoDir) await rm(videoDir, { recursive: true, force: true }); });
const VIEW = { width: 390, height: 844 }, FAB = [300, 700, 56, 56];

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
export async function openExplorer(name, data, extras, hash, init, base = "/") {
  pages[`/${name}.html`] = `<!doctype html><link rel="stylesheet" href="/src/tokens.css"><link rel="stylesheet" href="/src/explorer.css"><div id="app"></div>
<script type="module">import { mount } from "/src/explorer.js"; window.__je = mount(document.getElementById("app"), ${JSON.stringify({ data, extras, baseUrl: url + base })});</script>`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(`${url}/${name}.html${hash || ""}`);
  await page.waitForSelector(".je-header");
  return page;
}

test("explorer: the full beat reference wraps and the copy button uses the same text", { skip }, async () => {
  const d = doc();
  const label = "Save the draft after reviewing every change in the task details";
  d.journeys[0].steps[0].beats = [{ hold: 200 }, { tap: "fab", label }];
  const page = await openExplorer("beat-reference", d, {}, "#/j-add-01/phone/1");
  try {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator('.je-beats [data-b="1"]').click();
    const ref = page.getByLabel("Reference to this moment");
    const display = await ref.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return { text: el.value ?? el.textContent, lines: range.getClientRects().length };
    });
    assert.ok(display.text.includes(label));
    assert.ok(display.lines > 1, "the entire long reference should wrap across visible lines");
    const copy = page.getByRole("button", { name: "Copy reference" });
    const button = await copy.boundingBox();
    const panel = await page.locator(".je-ref").boundingBox();
    assert.equal(button.y, panel.y + 6, "the copy button aligns with the first line of the reference");
    await copy.click();
    await page.locator(".je-copied").getByText("Copied.", { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), display.text);
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
});

test("explorer: unlabelled hold beats are muted and remain seekable", { skip }, async () => {
  const d = doc();
  d.journeys[0].steps[0].beats = [{ hold: 200 }, { tap: "fab" }, { hold: 300, label: "Read the result" }];
  const page = await openExplorer("pacing-beats", d, {}, "#/j-add-01/phone/1");
  try {
    const beats = page.locator(".je-beats [data-b]");
    const colors = await beats.locator(".name").evaluateAll((labels) => labels.map((el) => getComputedStyle(el).color));
    assert.notEqual(colors[0], colors[1], "a pacing hold should be visually quieter than a tap");
    assert.equal(colors[2], colors[1], "a labelled hold should keep the regular style");
    await beats.nth(0).click();
    assert.equal(await beats.nth(0).getAttribute("aria-current"), "true");
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
});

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

test("explorer: batch journeys are rows marked in the Batch column, Before and After keep the matching step, diff marks", { skip }, async () => {
  const after = doc();
  const before = doc();
  before.journeys[0].steps.push({ actor: "user", action: "Old last step.", surface: "phone", screen: "Today" });
  after.journeys[0].steps[1].action = "Type, pick a date and save.";
  after.journeys.push({ ...structuredClone(after.journeys[0]), id: "j-add-02", title: "Snooze" });
  const extras = { batch: { name: "feature", base: "main", short: "abc1234", journeys: { "j-add-01": "changed", "j-add-02": "new" }, screens: {}, before, beforeUrl: url + "/before/" } };
  const page = await openExplorer("batch", after, extras, "#/");
  // No section of its own: each journey is listed once, with its mark and what changed in the last column.
  assert.equal(await page.locator(".je-batch").count(), 0);
  assert.equal(await page.locator('.list tr.je-row[data-id="j-add-01"]').count(), 1);
  assert.equal((await page.textContent('.list tr[data-id="j-add-01"] td:last-child')).trim(), "Changed");   // the chip alone; what changed is its tooltip
  assert.match(await page.getAttribute('.list tr[data-id="j-add-01"] td:last-child .je-chip', "title"), /Changed in batch feature: 1 changed, -1 steps/);
  assert.match(await page.textContent('.list tr[data-id="j-add-02"] td:last-child'), /New/);
  assert.match(await page.textContent(".je-facets .je-prov"), /Batch feature · vs main @ abc1234/);
  assert.match(await page.textContent('[data-tok="batch:any"]'), /Batch\s*2/);
  await page.click('.list tr[data-id="j-add-01"]');
  await page.keyboard.press("1");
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
  const body = page.frameLocator(".je-device iframe:not(.pending)").locator("body");
  // Autoplay reaches the screen beat: the preview is now Add, started from the beat's state.
  await body.filter({ hasText: 'Add|{"draft":""}|Dune,Piranesi' }).waitFor();
  assert.match(await page.getAttribute(".je-device iframe:not(.pending)", "src"), /scr\.html\?s=add#je=/);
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
  assert.match(await page.textContent('.list tr[data-id="j-add-01"]'), /Exists\s*Monthly\s*Phone/);   // one of five values; the rate is in the tooltip
  assert.match(await page.getAttribute('.list tr[data-id="j-add-01"] td.c-freq', "title"), /About 1\.5 × a month/);
  await setFilter(page, "podcast");
  assert.equal(await page.locator('.je-row[data-id="j-add-01"]').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("dwellFor: one short pause per step boundary, none after a step that ends on a hold", () => {
  assert.equal(dwellFor({ beats: [{ hold: 400 }, { tap: "save" }] }), DWELL.beats);
  assert.equal(dwellFor({ beats: [{ hold: 400 }, { tap: "save" }, { hold: 300 }] }), 0);
  assert.equal(dwellFor({ beats: [{ hold: 400 }, { tap: "save" }, { hold: 0, label: "x" }] }), 0);
  assert.equal(dwellFor({ kind: "preview" }), DWELL.still);
  assert.equal(dwellFor({ kind: "preview", beats: [] }), DWELL.still);
  assert.equal(dwellFor({ kind: "gap" }), DWELL.gap);
  assert.ok(DWELL.beats <= 400 && DWELL.beats > 0);
});

const twoGroups = () => {
  const d = doc();
  d.groups = [{ id: "a", label: "Adding" }, { id: "b", label: "Saving books" }];
  d.screens.Later = { status: "missing", surface: "phone" };
  d.journeys[0].group = "a";
  d.journeys.push({ ...structuredClone(d.journeys[0]), id: "j-save-01", title: "Save a book", group: "b" });
  d.journeys.push({ id: "j-save-02", title: "Lend a book", group: "b", status: "wanted", trigger: "t", outcome: "o", frequency: { cadence: "rarely" },
    steps: [{ actor: "user", action: "Open Later.", surface: "phone", screen: "Later" }] });
  return d;
};
/** Replace the list's filter: remove what is in force, type, Enter. */
const setFilter = async (page, q) => { if (await page.locator('[data-act="clearQ"]').count()) await page.click('[data-act="clearQ"]'); await page.fill('[data-in="q"]', q); if (q) await page.keyboard.press("Enter"); };
/** The filter in force, as one string. */
const filterText = (page) => page.getAttribute(".je-search", "data-q");
const crumbs = async (page) => (await page.locator(".je-crumbs button").allTextContents()).join(" › ");

test("explorer: the list shows its group as a crumb, and Journeys clears every filter", { skip }, async () => {
  const page = await openExplorer("crumbs", twoGroups(), {}, "#/");
  assert.equal(await crumbs(page), "Fixture › Journeys");
  await page.selectOption('[data-in="group"]', "b");
  assert.equal(await crumbs(page), "Fixture › Journeys › Saving books");
  assert.equal(await page.locator('.je-crumbs [aria-current="page"]').textContent(), "Saving books");
  assert.equal(await page.locator(".list .je-row").count(), 2);
  // Open a journey and come back with Journeys: every journey, not the group.
  await page.click('.je-row[data-id="j-save-01"]');
  assert.equal(await crumbs(page), "Fixture › Journeys › Saving books › Save a book");
  await page.click('.je-crumbs [data-act="home"]:not(.project)');
  assert.equal(await crumbs(page), "Fixture › Journeys");
  assert.equal(await page.locator(".list .je-row").count(), 3);
  assert.equal(await page.inputValue('[data-in="group"]'), "all");
  // The whole filter goes: words, the group and Gaps. The project crumb does the same.
  await setFilter(page, "lend");
  await page.selectOption('[data-in="group"]', "b");
  await page.click('[data-tok="screens:gaps"]');
  assert.equal(await filterText(page), "lend group:b screens:gaps");
  assert.equal(await page.locator(".list .je-row").count(), 1);
  await page.click(".je-crumbs .project");
  assert.equal(await page.locator(".list .je-row").count(), 3);
  assert.equal(await filterText(page), "");
  assert.equal(await page.getAttribute('[data-tok="screens:gaps"]', "aria-pressed"), "false");
  // The group crumb of an open journey goes to the filtered list; Esc goes back to the list as it was.
  await page.click('.je-row[data-id="j-save-01"]');
  await page.click('.je-crumbs [data-act="group"]');
  assert.equal(await crumbs(page), "Fixture › Journeys › Saving books");
  assert.equal(await page.locator(".list .je-row").count(), 2);
  await page.click('.je-row[data-id="j-save-02"]');
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".list .je-row").count(), 2);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: a journey opens on Walkthrough once a screen is built, on Definition before; an explicit view wins", { skip }, async () => {
  const page = await openExplorer("defaulttab", twoGroups(), {}, "#/");
  await page.click('.je-row[data-id="j-save-01"]');
  await page.waitForSelector(".je-walk");
  assert.equal(await page.evaluate(() => location.hash), "#/j-save-01/phone/1");
  await page.keyboard.press("Escape");
  await page.click('.je-row[data-id="j-save-02"]');    // only a missing screen
  await page.waitForSelector(".je-def");
  assert.equal(await page.evaluate(() => location.hash), "#/j-save-02/def");
  // A link without a view opens the default one; a link that names Definition opens it.
  await page.evaluate(() => { location.hash = "#/j-save-01"; });
  await page.waitForSelector(".je-walk");
  await page.evaluate(() => { location.hash = "#/j-save-01/def"; });
  await page.waitForSelector(".je-def");
  await page.reload();
  await page.waitForSelector(".je-def");
  // Chosen Definition: the next journey stays on it.
  await page.keyboard.press("]");
  await page.waitForFunction(() => location.hash === "#/j-save-02/def");
  await page.keyboard.press("[");
  await page.waitForFunction(() => location.hash === "#/j-save-01/def");
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: the walkthrough shows triggers, outcome, frequency and evidence above the steps, collapsible for the session", { skip }, async () => {
  const d = twoGroups();
  const j = d.journeys[0];
  j.trigger = [{ text: "Saw it in a shop.", frequency: { rate: { per: "month", times: 0.5 } }, evidence: "\"I take a photo and forget.\"" }, { text: "Heard it on a podcast.", frequency: { cadence: "monthly" } }];
  delete j.frequency;
  j.outcome = "The book is on the list.";
  j.steps[0].response = "The add sheet opens.";
  d.journeys[1].evidence = "\"I always lose the note.\"";
  const page = await openExplorer("about", d, {}, "#/j-add-01");
  await page.waitForSelector(".je-rail .je-about dl");
  const about = await page.textContent(".je-about");
  assert.match(about, /Triggers.*Saw it in a shop\..*Every other month.*I take a photo and forget.*Heard it on a podcast\..*Monthly/s);
  assert.match(about, /Outcome\s*The book is on the list\./);
  assert.match(about, /Frequency\s*About 1\.5 × a month, across 2 triggers/);
  assert.equal(await page.textContent(".je-rail .resp"), "→ The add sheet opens.");
  assert.equal(await page.locator(".je-detail .je-dl").count(), 0);
  // Collapse: the heading only. It stays collapsed on the next journey and after a reload.
  await page.click('[data-act="about"]');
  assert.equal(await page.locator(".je-about dl").count(), 0);
  assert.equal((await page.textContent(".je-about")).replace(/[▸\s]+/g, " ").trim(), "Why this journey");
  await page.keyboard.press("]");
  await page.waitForFunction(() => location.hash.startsWith("#/j-save-01/"));
  assert.equal(await page.locator(".je-about dl").count(), 0);
  await page.reload();
  await page.waitForSelector(".je-about");
  assert.equal(await page.getAttribute('[data-act="about"]', "aria-expanded"), "false");
  await page.click('[data-act="about"]');
  assert.match(await page.textContent(".je-about"), /Trigger\s*t\s*Outcome.*Evidence\s*"I always lose the note\."/s);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: the todo example keeps one preview document across steps and screen beats; the callout shows on the step's own screen only", { skip }, async () => {
  const { doc: d } = await load(await locate(join(ROOT, "examples/todo")));
  const page = await openExplorer("todo", d, {}, "#/j-tasks-01/phone/1", null, "/examples/todo/.journeys/");
  const frame = page.frameLocator(".je-device iframe");
  await frame.locator("header h1").waitFor();                       // Today
  assert.equal(await page.locator(".je-device iframe").count(), 1);
  await page.evaluate(() => { const f = document.querySelector(".je-device iframe"); f.dataset.mark = "1"; f.contentWindow.__mark = 1; window.__loads = 0; f.addEventListener("load", () => window.__loads++); });
  const same = () => page.evaluate(() => { const fs = document.querySelectorAll(".je-device iframe"); return fs.length === 1 && fs[0].dataset.mark === "1" && fs[0].contentWindow.__mark === 1 && window.__loads === 0; });
  // The screen beat inside step 1: Quick add is drawn by the same document.
  await frame.locator(".sheet").waitFor();
  assert.equal(await page.getAttribute(".je-device iframe", "title"), "Quick add preview");
  assert.ok(await same(), "a screen beat must not reload the preview");
  // Step 2 starts on Quick add (another screen than step 1 started on) and goes back to Today.
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector(".je-device [data-hl]");
  await frame.locator(".sheet").waitFor();
  assert.ok(await same(), "a step boundary must not reload the preview");
  await page.locator(".je-beats > button").last().click();
  await frame.locator('[data-je-anchor="row:new"]').waitFor();
  await page.waitForFunction(() => !document.querySelector(".je-device [data-hl]"));
  assert.equal(await frame.locator(".sheet").count(), 0);
  assert.ok(await same());
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: a different preview page loads behind the one on show, then swaps", { skip }, async () => {
  const pg = (name) => `<!doctype html><body style="margin:0"><h1>${name}</h1><script type="module">import { onJourneyStep } from "/src/screen-client.js"; onJourneyStep(() => {});</script>`;
  pages["/fast.html"] = pg("Fast page");
  pages["/slow.html"] = pg("Slow page");
  const d = doc();
  d.screens.Today.preview = "fast.html";
  d.screens.Add.preview = "slow.html";
  const page = await openExplorer("swap", d, {}, "#/j-add-01/phone/1");
  await page.frameLocator(".je-device iframe").locator("h1").waitFor();
  await page.keyboard.press("ArrowRight");
  // While the slow page loads, the old one is still on show and the new one is hidden.
  await page.waitForSelector(".je-device iframe.pending", { state: "attached" });
  assert.equal(await page.frameLocator(".je-device iframe:not(.pending)").locator("h1").textContent(), "Fast page");
  await page.waitForFunction(() => document.querySelectorAll(".je-device iframe").length === 1 && !document.querySelector(".je-device iframe.pending"));
  assert.equal(await page.frameLocator(".je-device iframe").locator("h1").textContent(), "Slow page");
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: a preview that throws shows its error over the screen, on load and on a later step, until a render succeeds", { skip }, async () => {
  const d = doc();
  d.screens.Today.preview = "test/fixtures/throwing.html";
  d.screens.Add.preview = "test/fixtures/throwing.html";
  d.journeys[0].steps = [
    { actor: "user", action: "Open Today.", surface: "phone", screen: "Today", state: { boom: true } },
    { actor: "user", action: "Open Add.", surface: "phone", screen: "Add" },
    { actor: "user", action: "Break it.", surface: "phone", screen: "Add", state: { boom: true } },
  ];
  const page = await openExplorer("error", d, {}, "#/j-add-01/phone/1");
  const logs = [];
  page.on("console", (m) => { if (m.type() === "error") logs.push(m.text()); });
  // From the hash, on load.
  await page.waitForSelector(".je-stage-err:not([hidden])");
  assert.match(await page.textContent(".je-stage-err"), /Preview error.*Today failed to render.*items is not iterable/s);
  // A render that succeeds clears it.
  await page.keyboard.press("ArrowRight");
  await page.frameLocator(".je-device iframe").locator("h1", { hasText: "Add" }).waitFor();
  await page.waitForSelector(".je-stage-err", { state: "hidden" });
  // From a message, on a later step.
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector(".je-stage-err:not([hidden])");
  assert.match(await page.textContent(".je-stage-err"), /Add failed to render.*items is not iterable/s);
  assert.ok(logs.some((l) => /journeys: render failed/.test(l)), "the page logs the render error");
  assert.ok(!logs.some((l) => /bad state in hash/.test(l)));
  assert.deepEqual(page.errors, []);
  await page.close();
});

/** Evidence for doc(): a passing run with a video. Step 1 spans 0 to 2.5 s of it and taps the fab at 1.5 s. */
const videoEvidence = (d, over = {}) => {
  const j = d.journeys[0];
  const rec = { status: "passed", hash: journeyHash(j), source: "playwright", at: "2026-12-09T00:00:00Z", run: "r1", video: "video.webm", ...over,
    steps: [
      { n: 1, key: stepKey(j.steps[0]), status: "passed", startShot: PNG, shot: PNG, beats: { 1: PNG }, boxes: { 1: FAB }, taps: { 1: 1500 }, start: 0, end: 2500 },
      { n: 2, key: stepKey(j.steps[1]), status: "passed", startShot: PNG, shot: PNG, beats: {}, start: 2500, end: 2900 },
    ] };
  return { evidence: { runs: [{ id: "r1", source: "playwright", at: rec.at }], journeys: { [j.id]: rec }, tested: [j.id] } };
};
const store = (kv) => `(${(o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }})(${JSON.stringify(kv)})`;
const liveTag = async (page) => { await page.waitForSelector(".je-live"); return page.evaluate(() => document.querySelector(".je-live").tagName); };

test("explorer: Frames | Video is in the bar beside Mock | Live whenever the run has a video, greyed out unless Live is on; V toggles and the choice is kept", { skip }, async () => {
  const page = await openExplorer("vswitch", doc(), videoEvidence(doc()), "#/j-add-01/phone/1");
  // It is the group right after Mock | Live, and not in the right panel. Mock: there, and disabled.
  assert.equal(await page.locator('.je-header [aria-label="Source"] + [aria-label="Live view"] [data-act="liveVideo"]:disabled').count(), 2);
  // Each switch shows its own key; there is no separate list of keys.
  assert.equal(await page.locator(".je-keys").count(), 0);
  assert.equal(await page.textContent('.je-header [aria-label="Source"] > kbd'), "L");
  assert.equal(await page.textContent('.je-header [aria-label="Live view"] > kbd'), "V");
  await page.keyboard.press("l");
  assert.equal(await liveTag(page), "IMG");                      // an unpaced run opens on Frames
  assert.equal(await page.locator('.je-header [aria-label="Source"] + [aria-label="Live view"] [data-act="liveVideo"]:enabled').count(), 2);
  assert.equal(await page.locator('.je-detail [data-act="liveVideo"]').count(), 0);
  assert.match(await page.textContent(".je-evidence"), /Screenshots from the run.*V shows the video\./s);
  assert.equal(await page.evaluate(() => localStorage.getItem("journeys-live-video")), null);
  await page.keyboard.press("v");
  await page.waitForSelector("video.je-live");
  assert.equal(await page.getAttribute('[data-act="liveVideo"][data-v="1"]', "aria-pressed"), "true");
  assert.equal(await page.evaluate(() => localStorage.getItem("journeys-live-video")), "1");
  assert.match(await page.textContent(".je-evidence"), /The recording of this step, at the app's real speed\./);
  await page.click('[data-act="liveVideo"][data-v="0"]');
  await page.waitForSelector("img.je-live");
  assert.equal(await page.evaluate(() => localStorage.getItem("journeys-live-video")), "0");
  // Definition has no stage: the switch stays, disabled, and V does nothing.
  await page.keyboard.press("1");
  assert.equal(await page.locator('[data-act="liveVideo"]:disabled').count(), 2);
  assert.equal(await page.locator('[data-act="source"]:disabled').count(), 2);
  await page.keyboard.press("v");
  assert.equal(await page.evaluate(() => localStorage.getItem("journeys-live-video")), "0");
  assert.deepEqual(page.errors, []);
  await page.close();
  // A run with no video: no switch, and V does nothing.
  const none = await openExplorer("vswitch-none", doc(), videoEvidence(doc(), { video: null }), "#/j-add-01/phone/1", store({ "journeys-source": "live" }));
  assert.equal(await liveTag(none), "IMG");
  assert.equal(await none.locator('[data-act="liveVideo"]').count(), 0);
  await none.keyboard.press("v");
  assert.equal(await none.evaluate(() => localStorage.getItem("journeys-live-video")), null);
  assert.deepEqual(none.errors, []);
  await none.close();
});

test("explorer: Live opens on Video for a paced run and on Frames for an unpaced one; a stored choice wins", { skip }, async () => {
  const open = async (name, over, stored) => {
    const page = await openExplorer(name, doc(), videoEvidence(doc(), over), "#/j-add-01/phone/1", store({ "journeys-source": "live", ...stored }));
    const tag = await liveTag(page);
    assert.equal(await page.getAttribute('[data-act="liveVideo"][data-v="1"]', "aria-pressed"), String(tag === "VIDEO"));
    assert.deepEqual(page.errors, []);
    await page.close();
    return tag;
  };
  assert.equal(await open("vdef-paced", { paced: true }), "VIDEO");
  assert.equal(await open("vdef-unpaced", { paced: false }), "IMG");
  assert.equal(await open("vdef-old", {}), "IMG");                                      // a run from before pacing
  assert.equal(await open("vdef-paced-frames", { paced: true }, { "journeys-live-video": "0" }), "IMG");
  assert.equal(await open("vdef-unpaced-video", { paced: false }, { "journeys-live-video": "1" }), "VIDEO");
});

test("explorer: Live video draws the tap marker on the recorded box for the beat's length before the click, and not otherwise", { skip }, async () => {
  const page = await openExplorer("vtap", doc(), videoEvidence(doc(), { paced: true }), "#/j-add-01/phone/1", store({ "journeys-source": "live" }));
  await page.waitForFunction(() => { const v = document.querySelector("video.je-live"); return v && v.readyState >= 2; });
  const mark = () => page.evaluate(() => {
    const css = (q) => { const el = document.querySelector(q), s = el.style; return { on: s.display === "block", left: parseFloat(s.left), top: parseFloat(s.top), width: parseFloat(s.width), height: parseFloat(s.height), opacity: parseFloat(s.opacity) }; };
    return { t: document.querySelector("video.je-live").currentTime * 1000, press: css(".je-press"), tap: css(".je-tap") };
  });
  // Playing: sample every frame. The marker shows only while the video is within 360 ms before the click at 1500 ms.
  const samples = await page.evaluate(() => new Promise((done) => {
    const v = document.querySelector("video.je-live"), out = [];
    const loop = () => { out.push([v.currentTime * 1000, document.querySelector(".je-press").style.display === "block"]); if (v.currentTime < 1.9 && out.length < 2000) requestAnimationFrame(loop); else done(out); };
    loop();
  }));
  const shown = samples.filter((x) => x[1]).map((x) => x[0]);
  assert.ok(shown.length > 3, "the marker shows while the video plays");
  assert.ok(Math.min(...shown) >= 1140 - 60 && Math.max(...shown) <= 1500 + 60, `shown from ${Math.min(...shown)} to ${Math.max(...shown)}`);
  assert.ok(samples.some((x) => !x[1] && x[0] < 1000) && samples.some((x) => !x[1] && x[0] > 1600));
  // Paused and scrubbed on the player bar: inside the window it is on the fab, at the progress the video time gives.
  const bar = await page.locator(".je-player .seg").boundingBox();
  const scrub = async (ms) => { await page.mouse.click(bar.x + bar.width * ms / 2500, bar.y + bar.height / 2); return mark(); };
  const mid = await scrub(1350);
  assert.ok(Math.abs(mid.t - 1350) < 30, `video at ${mid.t}`);
  assert.deepEqual([mid.press.on, mid.press.left, mid.press.top, mid.press.width, mid.press.height], [true, ...FAB]);
  assert.deepEqual([mid.tap.on, mid.tap.left, mid.tap.top], [true, FAB[0] + FAB[2] / 2 - 24, FAB[1] + FAB[3] / 2 - 24]);
  assert.ok(Math.abs(mid.tap.opacity - 0.9 * (1 - (mid.t - 1140) / 360)) < 0.02);
  // The marker is drawn in viewport px inside the scaled screen, so it sits on the button in the video.
  const geo = await page.evaluate(() => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }; return { v: r("video.je-live"), p: r(".je-press") }; });
  const sc = geo.v[2] / VIEW.width;
  assert.ok(sc < 1, "the screen is scaled down at this window size");
  [0, 1].forEach((k) => assert.ok(Math.abs(geo.p[k] - (geo.v[k] + FAB[k] * sc)) < 1.5));
  assert.ok(Math.abs(geo.p[2] - FAB[2] * sc) < 1.5);
  for (const ms of [500, 1100, 1520, 2200]) assert.equal((await scrub(ms)).press.on, false, `no marker at ${ms} ms`);
  assert.equal((await scrub(1160)).press.on, true);
  // Step 2 has no taps: nothing drawn anywhere in it.
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => /Step 2 of 2/.test(document.querySelector(".je-detail").textContent));
  await page.keyboard.press(" ");
  assert.equal((await mark()).press.on, false);
  assert.deepEqual(page.errors, []);
  await page.close();
  // A run from before tap times: the video plays with no marker, even where the beats would tap.
  const ev = videoEvidence(doc());
  delete ev.evidence.journeys["j-add-01"].steps[0].taps;
  const old = await openExplorer("vtap-old", doc(), ev, "#/j-add-01/phone/1", store({ "journeys-source": "live", "journeys-live-video": "1" }));
  await old.waitForFunction(() => { const v = document.querySelector("video.je-live"); return v && v.readyState >= 2; });
  const obar = await old.locator(".je-player .seg").boundingBox();
  for (const ms of [300, 1350, 2400]) {
    await old.mouse.click(obar.x + obar.width * ms / 2500, obar.y + obar.height / 2);
    assert.equal(await old.evaluate(() => document.querySelector(".je-press").style.display), "none");
  }
  // Frames still draws it, from the beats.
  await old.keyboard.press("v");
  await old.waitForSelector("img.je-live");
  await old.keyboard.press(".");
  assert.equal(await old.evaluate(() => document.querySelector(".je-press").style.display), "block");
  assert.deepEqual(old.errors, []);
  await old.close();
});

test("explorer: a journey's start shows as Starts from in the Why panel and the Definition; nothing without one", { skip }, async () => {
  const d = twoGroups();
  d.journeys[0].start = { params: { id: "burning" }, seed: "reading-02", storage: { books: [{ id: "burning", title: "Burning Chrome" }], theme: "dark" } };
  const page = await openExplorer("start", d, {}, "#/j-add-01");
  await page.waitForSelector(".je-about .je-start");
  const want = /Starts from\s*Seed reading-02\s*Route id = burning\s*Storage books, theme/;
  assert.match(await page.textContent(".je-about"), want);
  assert.doesNotMatch(await page.textContent(".je-about"), /Burning Chrome/);        // the payload is in the tooltip
  assert.match(await page.getAttribute('.je-about .je-start code[title*="Burning"]', "title"), /"title": "Burning Chrome"/);
  await page.keyboard.press("1");
  assert.match(await page.textContent(".je-def .je-dl"), want);
  await page.keyboard.press("]");
  await page.waitForFunction(() => location.hash.startsWith("#/j-save-01/"));
  assert.doesNotMatch(await page.textContent(".je-def"), /Starts from/);
  await page.keyboard.press("2");
  await page.waitForSelector(".je-about");
  assert.doesNotMatch(await page.textContent(".je-about"), /Starts from/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

// ---------- the two-row bar ----------

test("explorer: the bar has a global row (breadcrumb, search, theme) and the page's rows; the list's filter field and buttons are in it and typing keeps the caret and waits for Enter", { skip }, async () => {
  const page = await openExplorer("bar", twoGroups(), {}, "#/");
  const rows = async () => page.evaluate(() => [...document.querySelectorAll(".je-header > .je-bar")].map((r) => ({ h: r.getBoundingClientRect().height, kids: [...r.children].map((c) => c.dataset.act || c.dataset.in || c.getAttribute("aria-label")) })));
  let r = await rows();
  assert.deepEqual(r.map((x) => x.kids), [["Breadcrumb", "pal", "theme"], ["focusQ", null, null], ["Status", "Screens", "Tests", "group"]]);
  assert.equal(await page.locator(".je-filters [data-in='q']").count(), 1);
  assert.equal(await page.locator(".je-home [data-in], .je-home [data-tok]").count(), 0);   // the filter is in the bar, not in the list
  // Search is an icon button the size of the theme button, and opens the same palette as Ctrl + K.
  const box = (sel) => page.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.width, b.height]; }, sel);
  assert.deepEqual(await box('[data-act="pal"]'), [30, 30]);
  assert.deepEqual(await box('[data-act="theme"]'), [30, 30]);
  assert.equal(await page.locator('[data-act="pal"] svg').count(), 1);
  assert.equal(await page.getAttribute('[data-act="pal"]', "title"), "Open a journey (⌘K or Ctrl+K)");
  assert.ok(await page.getAttribute('[data-act="pal"]', "aria-label"));
  assert.doesNotMatch(await page.textContent(".je-header"), /Open|⌘K/);
  await page.click('[data-act="pal"]');
  await page.waitForSelector(".je-pal input");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.waitForSelector(".je-pal input");
  await page.keyboard.press("Escape");
  // Typing in the filter: the field is the same element, focused, with the caret where it was left, and the table does not change.
  await page.click('[data-in="q"]');
  await page.evaluate(() => { window.__q = document.querySelector('[data-in="q"]'); });
  await page.keyboard.type("book");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("X");
  assert.deepEqual(await page.evaluate(() => { const i = document.activeElement; return [i === window.__q, i.value, i.selectionStart]; }), [true, "boXok", 3]);
  assert.equal(await page.locator(".list .je-row").count(), 3);
  // Enter applies it: the text becomes a chip, the field is empty and still has the focus.
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".list .je-row").count(), 0);
  assert.deepEqual(await page.locator(".je-tok").evaluateAll((t) => t.map((x) => x.firstChild.textContent)), ["boXok"]);
  assert.deepEqual(await page.evaluate(() => [document.activeElement.dataset.in, document.activeElement.value]), ["q", ""]);
  await setFilter(page, "book");
  assert.equal(await page.locator(".list .je-row").count(), 2);
  // A filter button redraws the bar: focus stays on it, and the chip joins the one already there.
  await page.focus('[data-tok="screens:gaps"]');
  await page.keyboard.press("Enter");
  assert.deepEqual(await page.evaluate(() => [document.activeElement.dataset.tok, document.activeElement.getAttribute("aria-pressed")]), ["screens:gaps", "true"]);
  assert.equal(await filterText(page), "book screens:gaps");
  assert.equal(await page.locator(".list .je-row").count(), 1);
  // The global row is the same on a journey; the list has one more row than a journey does.
  const top = () => page.evaluate(() => document.querySelector(".je-body").getBoundingClientRect().top);
  const homeTop = await top();
  await page.click(".list .je-row");
  await page.waitForSelector('.je-header [aria-label="View"]');
  r = await rows();
  assert.equal(r.length, 2);
  assert.deepEqual(r[0].kids, ["Breadcrumb", "pal", "theme"]);
  assert.equal(await top(), homeTop - 34);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: the list is one table; keywords and their buttons filter it, a removed journey is a row, and the keyboard moves through it", { skip }, async () => {
  const after = twoGroups(), before = twoGroups();
  before.journeys.push({ ...structuredClone(before.journeys[1]), id: "j-save-09", title: "Print the shelf" });
  const extras = { batch: { name: "feature", base: "main", short: "abc1234", journeys: { "j-save-02": "new", "j-save-09": "removed" }, screens: {}, before, beforeUrl: url + "/before/" },
    evidence: { runs: [], journeys: {}, tested: ["j-add-01"] } };
  const page = await openExplorer("table", after, extras, "#/");
  const ids = () => page.locator(".list tr.je-row").evaluateAll((trs) => trs.map((t) => t.dataset.id));
  const type = async (q) => { await setFilter(page, q); return ids(); };
  // One table, no side panel: column heads, a heading per group, and the removed journey in the group it had.
  assert.equal(await page.locator(".je-home .side, .je-stats, .je-batch").count(), 0);
  assert.deepEqual(await page.locator(".je-journeys thead th").allTextContents(), ["ID", "Journey", "Status", "Frequency", "Surfaces", "Screens", "Tests", "Batch"]);
  assert.deepEqual(await page.locator(".je-group-row .g").allTextContents(), ["Adding", "Saving books"]);
  assert.deepEqual(await ids(), ["j-add-01", "j-save-01", "j-save-02", "j-save-09"]);
  assert.match(await page.textContent('tr[data-id="j-save-09"] td:last-child'), /Removed/);
  assert.equal(await page.textContent(".je-count"), "4 journeys");
  // The numbers are on the buttons.
  const n = async (tok) => (await page.textContent(`[data-tok="${tok}"] .n`)).trim();
  assert.deepEqual([await n("status:exists"), await n("status:wanted"), await n("screens:gaps"), await n("test:none"), await n("batch:any")], ["3", "1", "1", "1", "2"]);
  // Screens to build is a second table.
  assert.match(await page.textContent(".je-build"), /Screens to build.*Later.*1 journey, 1 step.*save-02/s);
  // Keywords: kinds narrow, one kind widens, - turns one around, words each have to match.
  assert.deepEqual(await type("status:wanted"), ["j-save-02"]);
  assert.equal(await page.textContent(".je-count"), "1 of 4 journeys");
  assert.equal(await page.getAttribute('[data-tok="status:wanted"]', "aria-pressed"), "true");
  assert.deepEqual(await type("Screens:Gaps"), ["j-save-02"]);
  assert.equal(await page.getAttribute('[data-tok="screens:gaps"]', "aria-pressed"), "true");
  assert.deepEqual(await type("-screens:gaps group:b"), ["j-save-01", "j-save-09"]);
  assert.equal(await crumbs(page), "Fixture › Journeys › Saving books");
  assert.equal(await page.inputValue('[data-in="group"]'), "b");
  assert.deepEqual(await type("group:adding group:saving-books status:exists"), ["j-add-01", "j-save-01", "j-save-09"]);
  assert.deepEqual(await type("batch:removed"), ["j-save-09"]);
  assert.deepEqual(await type("batch:new batch:removed"), ["j-save-02", "j-save-09"]);
  assert.deepEqual(await type("surface:phone lend book"), ["j-save-02"]);
  assert.deepEqual(await type("-surface:phone"), []);
  assert.deepEqual(await type("test:passing"), []);
  assert.deepEqual(await type("freq:rarely"), ["j-save-02"]);
  assert.deepEqual(await type("-freq:rarely group:b"), ["j-save-01", "j-save-09"]);
  // A keyword the list does not know (its value, its kind, or no value at all) is a chip marked unknown, and filters nothing.
  assert.equal((await type("status:nonsense gaps:only status: lend")).length, 1);
  assert.deepEqual(await page.locator(".je-tok.bad").evaluateAll((t) => t.map((x) => x.firstChild.textContent)), ["status:nonsense", "gaps:only", "status:"]);
  assert.equal((await type("10:30")).length, 0);   // not shaped like a keyword: a plain word, which nothing matches
  assert.equal(await page.locator(".je-tok.bad").count(), 0);
  await type("lend");
  // The Journey column is the title alone, and Frequency one of five values.
  assert.equal(await page.textContent('tr[data-id="j-save-02"] td.title'), "Lend a book");
  assert.equal(await page.textContent('tr[data-id="j-save-02"] td.c-freq'), "Rarely");
  // A button writes its keyword and takes it out again; its neighbour in the same switch replaces it.
  await type("save");
  await page.click('[data-tok="status:exists"]');
  assert.equal(await filterText(page), "save status:exists");
  await page.click('[data-tok="status:wanted"]');
  assert.equal(await filterText(page), "save status:wanted");
  await page.click('[data-tok="status:wanted"]');
  assert.equal(await filterText(page), "save");
  // With the focus left on a filter button, the arrows still move through the rows and Enter does not press the button again.
  await setFilter(page, "");
  await page.click('[data-tok="status:exists"]');
  await page.keyboard.press("ArrowDown");
  assert.deepEqual(await page.locator('.list tr.je-row[aria-selected="true"]').evaluateAll((t) => t.map((x) => x.dataset.id)), ["j-add-01"]);
  assert.notEqual(await page.evaluate(() => document.activeElement.tagName), "BUTTON");
  assert.equal(await filterText(page), "status:exists");
  // Chips: the × removes one, Backspace in the empty field the last one.
  await setFilter(page, "save status:exists book");
  await page.click('.je-tok:nth-child(2) [data-act="untok"]');
  assert.equal(await filterText(page), "save book");
  await page.click('[data-in="q"]');
  await page.keyboard.press("Backspace");
  assert.equal(await filterText(page), "save");
  await page.keyboard.press("Backspace");
  assert.equal(await filterText(page), "");
  // The menu: kinds in the empty field; a kind is written into the field, a value becomes a chip. The table waits.
  await page.click(".je-count");
  await page.keyboard.press("/");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.in), "q");
  const menu = () => page.locator(".je-menu code").allTextContents();
  assert.deepEqual(await menu(), ["status:", "screens:", "test:", "comments:", "batch:", "freq:", "group:", "surface:"]);
  for (let k = 0; k < 6; k++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert.equal(await page.inputValue('[data-in="q"]'), "freq:");
  assert.deepEqual(await menu(), ["freq:daily", "freq:weekly", "freq:monthly", "freq:rarely", "freq:unknown"]);
  assert.equal((await ids()).length, 4);
  await page.keyboard.type("r");
  assert.deepEqual(await menu(), ["freq:rarely"]);
  assert.equal((await page.textContent(".je-menu .n")).trim(), "1");
  await page.keyboard.press("Tab");
  assert.equal(await filterText(page), "freq:rarely");
  assert.deepEqual([await page.inputValue('[data-in="q"]'), await page.locator(".je-menu").count()], ["", 0]);
  assert.deepEqual(await ids(), ["j-save-02"]);
  // A few letters of a value find its keyword, a - in front carries over, and a click takes a suggestion.
  await setFilter(page, "");
  await page.keyboard.type("-wan");
  assert.deepEqual(await menu(), ["-status:wanted"]);
  assert.equal((await page.textContent(".je-menu .n")).trim(), "3");
  await page.click('.je-menu [data-act="sug"]');
  assert.equal(await filterText(page), "-status:wanted");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.in), "q");
  // Esc closes the menu, then clears text that was not applied. With the menu closed the arrows move through the rows.
  await page.keyboard.type("exi");
  assert.deepEqual(await menu(), ["status:exists"]);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".je-menu").count(), 0);
  assert.equal(await page.inputValue('[data-in="q"]'), "exi");
  await page.keyboard.press("Escape");
  assert.equal(await page.inputValue('[data-in="q"]'), "");
  assert.equal(await filterText(page), "-status:wanted");
  await setFilter(page, "print");
  await page.keyboard.press("ArrowDown");
  assert.deepEqual(await page.locator('.list tr.je-row[aria-selected="true"]').evaluateAll((t) => t.map((x) => x.dataset.id)), ["j-save-09"]);
  await page.keyboard.press("Enter");
  await page.waitForSelector('.je-header [aria-label="View"]');
  assert.match(await page.evaluate(() => location.hash), /^#\/j-save-09@before\//);   // the removed journey, as the base has it
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: a group or surface id with capitals or spaces filters as one keyword; a surface only the base has is known", { skip }, async () => {
  const after = twoGroups(), before = twoGroups();
  for (const d of [after, before]) { d.groups[1].id = "My Lists"; d.journeys.forEach((j) => { if (j.group === "b") j.group = "My Lists"; }); }
  before.surfaces.Old = { label: "Old Watch", viewport: { width: 200, height: 200 } };
  before.screens.Face = { status: "built", surface: "Old" };
  before.journeys.push({ id: "j-old-01", title: "Glance", group: "My Lists", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" }, steps: [{ actor: "user", action: "Look.", surface: "Old", screen: "Face" }] });
  const extras = { batch: { name: "feature", base: "main", short: "abc1234", journeys: { "j-old-01": "removed" }, screens: {}, before, beforeUrl: url + "/before/" } };
  const page = await openExplorer("ids", after, extras, "#/");
  const ids = () => page.locator(".list tr.je-row").evaluateAll((trs) => trs.map((t) => t.dataset.id));
  // The group menu writes one word, the crumb and the menu follow it, and another pick replaces it.
  await page.selectOption('[data-in="group"]', "My Lists");
  assert.equal(await filterText(page), "group:my-lists");
  assert.deepEqual(await ids(), ["j-save-01", "j-save-02", "j-old-01"]);
  assert.equal(await crumbs(page), "Fixture › Journeys › Saving books");
  assert.equal(await page.inputValue('[data-in="group"]'), "My Lists");
  assert.equal(await page.locator(".je-tok.bad").count(), 0);
  await page.selectOption('[data-in="group"]', "a");
  assert.equal(await filterText(page), "group:a");
  // The suggestion menu finds it from lowercase letters.
  await setFilter(page, "");
  await page.keyboard.type("group:m");
  assert.deepEqual(await page.locator(".je-menu code").allTextContents(), ["group:my-lists"]);
  await page.keyboard.press("Tab");
  assert.equal((await ids()).length, 3);
  // The removed journey's surface is one only the base has: it shows its label and its keyword works.
  await setFilter(page, "surface:old");
  assert.deepEqual(await ids(), ["j-old-01"]);
  assert.equal(await page.locator(".je-tok.bad").count(), 0);
  assert.equal(await page.textContent('tr[data-id="j-old-01"] td:nth-child(5)'), "Old Watch");
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("explorer: the list's filter stays in view while the table scrolls, wide and narrow", { skip }, async () => {
  const d = twoGroups();
  for (let k = 3; k < 60; k++) d.journeys.push({ ...structuredClone(d.journeys[1]), id: `j-save-${k}`, title: `Save book ${k}` });
  const page = await openExplorer("sticky", d, {}, "#/");
  const tops = () => page.evaluate(() => ["[data-in='q']", "[data-tok='screens:gaps']", ".je-journeys thead th"].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top)));
  const before = await tops();
  await page.evaluate(() => { document.querySelector(".je-home .list").scrollTop = 900; });
  assert.deepEqual(await tops(), before);
  assert.ok(await page.evaluate(() => document.querySelector(".list tr.je-row").getBoundingClientRect().top < 0));
  assert.equal(await page.evaluate(() => document.querySelector(".list tr.je-row").offsetHeight), 32);
  // Narrow: the page scrolls, and the bar is pinned to its top.
  await page.setViewportSize({ width: 600, height: 700 });
  await page.evaluate(() => window.scrollTo(0, 900));
  assert.ok(await page.evaluate(() => window.scrollY > 0));
  const pinned = (await tops()).slice(0, 2);
  await page.evaluate(() => window.scrollTo(0, 1500));
  assert.deepEqual((await tops()).slice(0, 2), pinned);
  assert.ok(pinned[0] >= 40 && pinned[1] < 120, String(pinned));
  assert.deepEqual(page.errors, []);
  await page.close();
});

/** Two surfaces, previews, a run with a video and a batch: a journey with every switch the bar can hold. */
const fullBar = () => {
  pages["/scr.html"] = pages["/scr.html"] || `<!doctype html><body><script type="module">import { onJourneyStep } from "/src/screen-client.js"; onJourneyStep((m) => { document.body.textContent = m.screen; });</script>`;
  const d = doc();
  d.surfaces.desk = { label: "Desk", viewport: { width: 1280, height: 800 } };
  d.screens.Today.preview = "scr.html?s=today";
  d.screens.Add.preview = "scr.html?s=add";
  d.screens.Board = { status: "built", surface: "desk", preview: "scr.html?s=board" };
  d.journeys[0].steps.push({ actor: "user", action: "See it on the board.", surface: "desk", screen: "Board" });
  d.journeys.push({ ...structuredClone(d.journeys[0]), id: "j-add-02", title: "Snooze" });
  const before = structuredClone(d);
  before.journeys.pop();
  before.journeys[0].steps[1].action = "Type it.";
  const j = d.journeys[0];
  const rec = { status: "passed", hash: journeyHash(j), source: "playwright", at: "2026-12-09T00:00:00Z", run: "r1", video: "video.webm", paced: true,
    steps: j.steps.map((s, k) => ({ n: k + 1, key: stepKey(s), status: "passed", startShot: PNG, shot: PNG, beats: {}, start: k * 900, end: k * 900 + 800 })) };
  return { d, extras: { evidence: { runs: [{ id: "r1", source: "playwright", at: rec.at }], journeys: { [j.id]: rec }, tested: [j.id] },
    batch: { name: "feature", base: "main", short: "abc1234", journeys: { "j-add-01": "changed", "j-add-02": "new" }, screens: {}, before, beforeUrl: url + "/" } } };
};

test("explorer: a journey's switches keep one order and do not move or resize when one is used; one that does not apply is disabled in place", { skip }, async () => {
  const { d, extras } = fullBar();
  const page = await openExplorer("still", d, extras, "#/j-add-01/def");
  await page.waitForSelector('.je-header [aria-label="View"]');
  /** Every control of the bar: [label, x, width], left to right in each row. */
  const layout = () => page.evaluate(() => [...document.querySelectorAll(".je-header > .je-bar > *")].filter((el) => !el.matches(".je-crumbs")).map((el) => {
    const b = el.getBoundingClientRect();
    return [el.getAttribute("aria-label").replace(/^Theme.*/, "Theme"), b.x, b.width];
  }));
  const disabled = () => page.evaluate(() => [...document.querySelectorAll(".je-bar-local [role=group]")].filter((g) => [...g.querySelectorAll("button")].every((b) => b.disabled)).map((g) => g.getAttribute("aria-label")));
  const first = await layout();
  assert.deepEqual(first.map((x) => x[0]), ["Open a journey", "Theme", "View", "Surface", "Source", "Live view", "Version", "Journey"]);
  assert.ok(first.every((x) => x[2] > 0));
  // Previous and Next are at the right end of the row, under the theme button.
  assert.ok(Math.abs(first.at(-1)[1] + first.at(-1)[2] - (first[1][1] + first[1][2])) < 1, JSON.stringify(first));
  assert.deepEqual(await disabled(), ["Surface", "Source", "Live view"]);            // Definition
  const same = async (what) => assert.deepEqual(await layout(), first, `the bar moved after ${what}`);
  const click = async (sel, what, off) => {
    await page.click(sel);
    assert.equal(await page.getAttribute(sel, "aria-pressed"), "true", what);
    await same(what);
    if (off) assert.deepEqual(await disabled(), off, what);
  };
  await click('[data-act="view"][data-v="walk"]', "Walkthrough", ["Live view"]);        // Mock is on: Frames | Video waits
  await click('[data-act="source"][data-v="live"]', "Live", []);
  await click('[data-act="liveVideo"][data-v="0"]', "Frames", []);
  await click('[data-act="liveVideo"][data-v="1"]', "Video", []);
  await click('[data-act="surface"][data-frame="desk"]', "the Desk surface", []);
  await click('[data-act="surface"][data-frame="phone"]', "the Phone surface", []);
  await click('[data-act="version"][data-v="before"]', "Before", []);
  await click('[data-act="version"][data-v="after"]', "After", []);
  await click('[data-act="source"][data-v="mock"]', "Mock", ["Live view"]);
  for (const mode of ["light", "dark", "auto"]) { await page.click('[data-act="theme"]'); await same(`theme ${mode}`); }
  await click('[data-act="surface"][data-frame="desk"]', "the Desk surface in Mock", ["Live view"]);
  await click('[data-act="view"][data-v="def"]', "Definition", ["Surface", "Source", "Live view"]);
  // Definition keeps the surface Walkthrough goes back to.
  assert.equal(await page.getAttribute('[data-act="surface"][data-frame="desk"]', "aria-pressed"), "true");
  await click('[data-act="view"][data-v="walk"]', "Walkthrough again", ["Live view"]);
  assert.match(await page.evaluate(() => location.hash), /^#\/j-add-01\/desk\//);
  // The keys do the same and move nothing.
  for (const k of ["l", "v", "s", "b", "b", "1", "2"]) { await page.keyboard.press(k); await same(`key ${k}`); }
  // A journey with no run has no Mock | Live and no Frames | Video; the others keep their order.
  await page.keyboard.press("]");
  await page.waitForFunction(() => location.hash.startsWith("#/j-add-02/"));
  assert.deepEqual((await layout()).map((x) => x[0]), ["Open a journey", "Theme", "View", "Surface", "Version", "Journey"]);
  assert.equal(await page.locator('[data-act="prevJ"]').isVisible(), true);
  // Narrower than 1200 px, Previous and Next stay.
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.keyboard.press("[");
  await page.waitForFunction(() => location.hash.startsWith("#/j-add-01/"));
  assert.equal(await page.locator('[data-act="prevJ"]').isVisible(), true);
  assert.deepEqual(page.errors, []);
  await page.close();
  // One surface, no run, no batch: the surface is a plain label, greyed out in Definition, and nothing else is added.
  const one = await openExplorer("still-one", doc(), {}, "#/j-add-01/def");
  await one.waitForSelector('.je-header [aria-label="View"]');
  const labels = () => one.evaluate(() => [...document.querySelectorAll(".je-bar-local > *")].map((el) => [el.getAttribute("aria-label"), el.getBoundingClientRect().x, el.getBoundingClientRect().width]));
  const def = await labels();
  assert.deepEqual(def.map((x) => x[0]), ["View", "Surface", "Journey"]);
  assert.equal(await one.locator(".je-surface-label.off").textContent(), "Phone");
  await one.keyboard.press("2");
  await one.waitForSelector(".je-stage");
  assert.deepEqual(await labels(), def);
  assert.equal(await one.locator(".je-surface-label.off").count(), 0);
  assert.deepEqual(one.errors, []);
  await one.close();
});

// ---------- the device's size ----------

test("explorer: the device keeps one size for a window and surface: Mock or Live, Frames or Video, each step, and across a screen beat", { skip }, async () => {
  const { d, extras } = fullBar();
  delete extras.batch;
  d.journeys.pop();
  const j = d.journeys[0];
  j.steps[0].beats = [{ hold: 300 }, { screen: "Add" }, { hold: 3000 }];
  extras.evidence.journeys[j.id].steps[0].key = stepKey(j.steps[0]);
  extras.evidence.journeys[j.id].hash = journeyHash(j);
  const page = await openExplorer("size", d, extras, "#/j-add-01/phone/1");
  await page.setViewportSize({ width: 1440, height: 900 });
  const size = async () => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return page.evaluate(() => {
      const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.width, r.height]; };
      const p = document.querySelector(".je-player"), c = document.querySelector(".je-caption");
      // Nothing in the caption or the player may stick out of its fixed height.
      const fits = [p, c].every((box) => [...box.querySelectorAll("*")].every((el) => { const r = el.getBoundingClientRect(), o = box.getBoundingClientRect(); return r.top >= o.top - 0.5 && r.bottom <= o.bottom + 0.5; }));
      return { device: b(".je-device"), slot: b(".je-device-slot"), player: b(".je-player")[1], caption: b(".je-caption")[1], fits };
    });
  };
  const shown = () => page.frameLocator(".je-device iframe:not(.pending)").locator("body");
  await shown().filter({ hasText: "Today" }).waitFor();
  const first = await size();
  assert.ok(first.device[1] > 400 && first.fits, JSON.stringify(first));
  assert.equal(first.player, 78);
  const same = async (what) => assert.deepEqual(await size(), first, what);
  await shown().filter({ hasText: "Add" }).waitFor();                                 // the screen beat has played
  await same("after the screen beat");
  await page.keyboard.press("l");
  await page.waitForSelector("video.je-live");
  await same("Live, Video");
  await page.keyboard.press("v");
  await page.waitForSelector("img.je-live");
  await same("Live, Frames");
  await page.keyboard.press("ArrowRight");                                              // a step with no beats
  await page.waitForFunction(() => /#\/j-add-01\/phone\/2$/.test(location.hash));
  await same("step 2 in Live");
  await page.keyboard.press("l");
  await shown().filter({ hasText: "Add" }).waitFor();
  await same("step 2 in Mock");
  await page.keyboard.press("ArrowLeft");
  await shown().filter({ hasText: "Today" }).waitFor();
  await same("back on step 1");
  await page.click('[data-act="theme"]');
  await same("another explorer theme");
  // Another surface has its own size; coming back gives the first one again.
  await page.keyboard.press("s");
  await page.waitForFunction(() => /\/desk\//.test(location.hash));
  assert.notDeepEqual((await size()).device, first.device);
  await page.keyboard.press("s");
  await shown().filter({ hasText: "Today" }).waitFor();
  await same("back on the phone");
  assert.deepEqual(page.errors, []);
  await page.close();
});

// ---------- the device's color scheme, and start ----------

test("explorer: previews get their surface's colorScheme as chrome.theme, not the explorer's theme, and the journey's start", { skip }, async () => {
  pages["/msg.html"] = `<!doctype html><body><script>
    window.n = 0;
    const show = (m) => { window.n++; document.body.textContent = [m.screen, m.chrome.theme, "start" in m ? JSON.stringify(m.start) : "no start"].join("|"); };
    const h = /je=([^&]*)/.exec(location.hash); if (h) show(JSON.parse(decodeURIComponent(h[1])));
    addEventListener("message", (e) => { if (e.data && e.data.type === "journeys:step") show(e.data); });
  </script>`;
  const d = doc();
  d.surfaces.desk = { label: "Desk", viewport: { width: 1280, height: 800 }, colorScheme: "dark" };
  d.screens.Today.preview = "msg.html?s=today";
  d.screens.Add.preview = "msg.html?s=add";
  d.screens.Board = { status: "built", surface: "desk", preview: "msg.html?s=board" };
  const start = { params: { id: "burning" }, seed: "reading-02", storage: { theme: "dark" } };
  d.journeys[0].start = start;
  d.journeys[0].steps = [{ actor: "user", action: "Open Today.", surface: "phone", screen: "Today" }, { actor: "user", action: "See the board.", surface: "desk", screen: "Board" }];
  d.journeys.push({ ...structuredClone(d.journeys[0]), id: "j-add-02", title: "No start" });
  delete d.journeys[1].start;
  // The explorer is dark; the phone surface states no scheme, so its previews are light.
  const page = await openExplorer("scheme", d, {}, "#/j-add-01/phone/1", store({ "journeys-theme": "dark" }));
  const frame = page.frameLocator(".je-device iframe:not(.pending)"), body = frame.locator("body");
  await body.filter({ hasText: `Today|light|${JSON.stringify(start)}` }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.jeTheme), "dark");
  // The hash carries the same message.
  const hash = JSON.parse(decodeURIComponent((await page.getAttribute(".je-device iframe:not(.pending)", "src")).split("#je=")[1]));
  assert.deepEqual([hash.start, hash.chrome.theme], [start, "light"]);
  // The theme button restyles the explorer and sends the preview nothing.
  const sent = await frame.locator("body").evaluate(() => window.n);
  await page.click('[data-act="theme"]');   // dark -> auto (light in this browser)
  assert.equal(await page.evaluate(() => document.documentElement.dataset.jeTheme), "light");
  await page.click('[data-act="theme"]');   // auto -> light
  await page.waitForTimeout(100);
  assert.equal(await frame.locator("body").evaluate(() => window.n), sent);
  await body.filter({ hasText: "Today|light|" }).waitFor();
  // A surface with colorScheme dark: dark, with the explorer light.
  await page.keyboard.press("s");
  await body.filter({ hasText: `Board|dark|${JSON.stringify(start)}` }).waitFor();
  // A journey with no start: the message has no start key.
  await page.keyboard.press("]");
  await body.filter({ hasText: "Board|dark|no start" }).waitFor();
  assert.deepEqual(page.errors, []);
  await page.close();
});

test("screen-client: chrome.theme sets color-scheme and makes the page's prefers-color-scheme rules follow it, either way and back", { skip }, async () => {
  pages["/sheet.css"] = "";
  pages["/pcs.html"] = `<!doctype html><style>
      body { background: rgb(255, 255, 255); color: rgb(1, 1, 1); }
      @media (prefers-color-scheme: dark) { body { background: rgb(0, 0, 0); } }
      @supports (display: block) { @media screen and (prefers-color-scheme: dark) and (min-width: 10px) { body { color: rgb(200, 200, 200); } } }
      @media (prefers-color-scheme: light) { p { margin-left: 7px; } }
      @media not all and (prefers-color-scheme: dark) { p { margin-right: 9px; } }
      @media (min-width: 100000px), (prefers-color-scheme: dark) { p { padding-top: 3px; } }
      @media (min-width: 100000px) and (prefers-color-scheme: dark) { p { padding-left: 5px; } }
    </style>
    <style media="(prefers-color-scheme: dark)">p { padding-bottom: 4px; }</style>
    <body><p>x</p><script type="module">
      import { onJourneyStep, applyColorScheme } from "/src/screen-client.js";
      window.calls = [];
      window.applyColorScheme = applyColorScheme;
      onJourneyStep((m) => { window.calls.push(getComputedStyle(document.body).backgroundColor); });
      window.ready = true;
    </script>`;
  const look = (page) => page.evaluate(() => { const b = getComputedStyle(document.body), p = getComputedStyle(document.querySelector("p"));
    return { bg: b.backgroundColor, color: b.color, ml: p.marginLeft, mr: p.marginRight, pt: p.paddingTop, pl: p.paddingLeft, pb: p.paddingBottom, scheme: document.documentElement.style.colorScheme, sys: matchMedia("(prefers-color-scheme: dark)").matches }; });
  const DARK = { bg: "rgb(0, 0, 0)", color: "rgb(200, 200, 200)", ml: "0px", mr: "0px", pt: "3px", pl: "0px", pb: "4px", scheme: "dark" };
  const LIGHT = { bg: "rgb(255, 255, 255)", color: "rgb(1, 1, 1)", ml: "7px", mr: "9px", pt: "0px", pl: "0px", pb: "0px", scheme: "light" };
  const msg = (theme, step = 1) => ({ type: "journeys:step", journey: "j", step, screen: "S", state: {}, ext: {}, chrome: { keyboard: 0, ...(theme ? { theme } : {}) } });
  const send = (page, m) => page.evaluate((x) => new Promise((r) => { addEventListener("message", () => r(), { once: true }); postMessage(x, "*"); }), m);
  for (const sys of ["light", "dark"]) {
    const other = sys === "light" ? "dark" : "light", want = { light: LIGHT, dark: DARK };
    const ctx = await browser.newContext({ colorScheme: sys });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // No chrome.theme: the page is left as the system has it.
    await page.goto(`${url}/pcs.html#je=${encodeURIComponent(JSON.stringify(msg(null)))}`);
    await page.waitForFunction(() => window.ready);
    assert.deepEqual(await look(page), { ...want[sys], scheme: "", sys: sys === "dark" }, `${sys} system, no theme`);
    // The theme the system does not have, then back, then again: each is applied before the render callback runs.
    for (const [k, theme] of [other, sys, other, other].entries()) {
      await send(page, msg(theme, k + 2));
      assert.deepEqual(await look(page), { ...want[theme], sys: sys === "dark" }, `${sys} system, theme ${theme}`);
      assert.equal(await page.evaluate(() => window.calls.at(-1)), want[theme].bg, "applied before the callback");
    }
    // A stylesheet added later is picked up by the next message, or by calling applyColorScheme.
    await page.evaluate(() => { const st = document.createElement("style"); st.textContent = "@media (prefers-color-scheme: dark) { p { text-indent: 11px; } } @media (prefers-color-scheme: light) { p { text-indent: 12px; } }"; document.head.append(st); });
    await send(page, msg(other, 9));
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("p")).textIndent), other === "dark" ? "11px" : "12px");
    await page.evaluate((t) => window.applyColorScheme(t), sys);
    assert.deepEqual(await look(page), { ...want[sys], sys: sys === "dark" });
    await page.evaluate(() => window.applyColorScheme("sepia"));   // not a scheme: nothing changes
    assert.deepEqual(await look(page), { ...want[sys], sys: sys === "dark" });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
