// Browser tests for the product explorer (src/app/), served through plan 2's handler. Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { cp, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlaywright } from "../src/drift.js";
import { createAppServer } from "../src/product/app-server.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
const FIXTURE = fileURLToPath(new URL("./fixtures/stress/parking/.journeys", import.meta.url));
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

/** Serve a temp copy of the parking fixture on port (0: any free one). */
async function listen(dir, port = 0) {
  const app = createAppServer(dir);
  const server = createServer(app.handle);
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  const stop = async () => { app.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok)); };
  return { port: server.address().port, stop };
}

async function start() {
  const root = await mkdtemp(join(tmpdir(), "journeys-app-"));
  const dir = join(root, ".journeys");
  await cp(FIXTURE, dir, { recursive: true });
  let s = await listen(dir);
  const url = `http://127.0.0.1:${s.port}/`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return {
    root, dir, url, page, errors,
    stopServer: async () => { await s.stop(); s = null; },
    restartServer: async () => { s = await listen(dir, Number(new URL(url).port)); },
    close: async () => { await page.close(); if (s) await s.stop(); await rm(root, { recursive: true, force: true }); },
  };
}

const rail = (page) => page.getByRole("navigation", { name: "Lenses" });

test("the page loads with the rail split in Work and Model, with counts", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url);
    const r = rail(t.page);
    await r.getByRole("link", { name: /Inbox/ }).waitFor();
    assert.match(await r.innerText(), /Work[\s\S]*Inbox[\s\S]*Coverage[\s\S]*History[\s\S]*Model[\s\S]*Use cases[\s\S]*Screens[\s\S]*Objects[\s\S]*Conditions/i);
    const data = await (await fetch(t.url + "__product__")).json();
    assert.match(await r.getByRole("link", { name: /Inbox/ }).innerText(), new RegExp(String(data.inbox.items.length)));
    assert.match(await r.getByRole("link", { name: /Use cases/ }).innerText(), /6/);
    assert.match(await r.getByRole("link", { name: /Coverage/ }).innerText(), /\d+ open/);
    assert.equal(await r.getByRole("link", { name: /History/ }).innerText(), "History");
    // Empty route goes to the Inbox; the breadcrumb starts with the project name.
    assert.match(t.page.url(), /#\/inbox$/);
    const crumbs = t.page.getByRole("navigation", { name: "Breadcrumb" });
    assert.match(await crumbs.innerText(), /Street parking[\s\S]*Inbox/);
    assert.match(await t.page.locator("header").innerText(), /No Claude session[\s\S]*\/journeys:work/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Go to anything (⌘K) finds a use case and navigates to it", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/inbox");
    await rail(t.page).waitFor();
    await t.page.keyboard.press("Control+k");
    const dialog = t.page.getByRole("dialog", { name: "Go to anything" });
    await dialog.waitFor();
    await dialog.getByRole("combobox").fill("extend");
    await dialog.getByRole("option", { name: /Extend a session/ }).first().waitFor();
    await t.page.keyboard.press("Enter");
    await t.page.waitForURL(/#\/uc\/uc-park-02\/definition$/);
    await t.page.getByRole("navigation", { name: "Breadcrumb" }).getByText("Extend a session").waitFor();
    assert.match(await t.page.getByRole("navigation", { name: "Breadcrumb" }).innerText(), /Street parking[\s\S]*Use cases[\s\S]*Extend a session/);
    assert.equal(await dialog.count(), 0);
  } finally { await t.close(); }
});

test("a deep link to #/use-cases opens that lens", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/use-cases");
    await t.page.getByRole("heading", { name: "Use cases", level: 1 }).waitFor();
    assert.equal(await rail(t.page).getByRole("link", { name: /Use cases/ }).getAttribute("aria-current"), "page");
  } finally { await t.close(); }
});

test("a live update keeps a half-typed field", { skip }, async () => {
  const t = await start();
  try {
    const file = join(t.dir, "use-cases", "uc-park-01.json");
    await t.page.goto(t.url + "#/uc/uc-park-01/definition");
    await t.page.getByRole("button", { name: "Edit title" }).click();
    const box = t.page.getByRole("textbox", { name: "Title" });
    await box.fill("Start parking, half typ");
    assert.match(await t.page.getByText(/Saves to \.journeys\/use-cases\/uc-park-01\.json/).innerText(), /uc-park-01/);
    // Claude's draft lands (here: the file changes on disk) while the owner is typing.
    const doc = JSON.parse(await readFile(file, "utf8"));
    await writeFile(file, JSON.stringify({ ...doc, title: "Start a session (Claude)" }, null, 2) + "\n");
    await t.page.getByText("Changed since you started").waitFor();
    assert.equal(await box.inputValue(), "Start parking, half typ");
    const conflict = await t.page.getByRole("group", { name: "Changed since you started" }).innerText();
    assert.match(conflict, /Start a session \(Claude\)/);
    assert.match(conflict, /Start parking, half typ/);
    // Use mine: saving now replaces Claude's value, not the one the page first loaded.
    await t.page.getByRole("button", { name: "Use mine" }).click();
    await box.press("Enter");
    await t.page.getByRole("status").getByText(/Saved/).waitFor();
    assert.equal(JSON.parse(await readFile(file, "utf8")).title, "Start parking, half typ");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("disconnect makes the page read-only, and it recovers when serve is back", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/definition");
    const pencil = t.page.getByRole("button", { name: "Edit title" });
    await pencil.waitFor();
    await t.stopServer();
    await t.page.getByText("Disconnected from serve; read-only until it is back").waitFor();
    assert.equal(await pencil.count(), 0);
    await t.restartServer();
    await t.page.getByText("Disconnected from serve").waitFor({ state: "detached", timeout: 10_000 });
    await pencil.waitFor();
  } finally { await t.close(); }
});

test("the header and rail stay in place while the page scrolls", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/use-cases");
    const r = rail(t.page);
    await r.waitFor();
    await t.page.evaluate(() => { const d = document.createElement("div"); d.style.height = "3000px"; document.querySelector("main").append(d); });
    const before = await r.boundingBox(), head = await t.page.locator("header").boundingBox();
    await t.page.mouse.wheel(0, 1500);
    await t.page.waitForFunction(() => window.scrollY > 1000);
    assert.deepEqual(await r.boundingBox(), before);
    assert.deepEqual(await t.page.locator("header").boundingBox(), head);
  } finally { await t.close(); }
});
