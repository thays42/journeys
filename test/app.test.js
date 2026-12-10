// Browser tests for the product explorer (src/app/), served through plan 2's handler. Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const start = () => startApp(browser);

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

// ---- Task 2: Use cases list and Definition

const ucIds = (scope) => scope.locator("tbody tr[data-uc]").evaluateAll((rows) => rows.map((r) => r.dataset.uc));

test("the Use cases list groups by persona and goal, then by product area", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/use-cases");
    const main = t.page.locator("main");
    const dana = main.getByRole("region", { name: /^Dana/ });
    await dana.waitFor();
    const goal = dana.getByRole("region", { name: /Park without a ticket and pay only for the time I use/ });
    assert.deepEqual(await ucIds(goal), ["uc-park-01", "uc-park-02", "uc-park-03", "uc-park-04"]);
    assert.deepEqual(await ucIds(main.getByRole("region", { name: /^Omar/ })), ["uc-enforce-01"]);
    // Sub-functions have their own heading; they are not listed under a goal.
    assert.deepEqual(await ucIds(main.getByRole("region", { name: /^Sub-functions/ })), ["uc-pay-01"]);
    // Columns as the spec names them; layers as chips, a missing one outlined and "not modelled".
    const row = main.locator('tr[data-uc="uc-enforce-01"]');
    assert.match(await row.innerText(), /Check whether a parked car has paid[\s\S]*uc-enforce-01[\s\S]*Wanted[\s\S]*Screens[\s\S]*People[\s\S]*Objects[\s\S]*Conditions\?[\s\S]*7[\s\S]*6 open/);
    assert.match(await row.locator(".ja-layer-missing").getAttribute("title"), /not modelled/);
    // Product area: groups read from uc-<group>-<nn>.
    await main.getByRole("group", { name: "Group by" }).getByRole("button", { name: "Product area" }).click();
    await main.getByRole("region", { name: /^Park/ }).waitFor();
    assert.deepEqual(await ucIds(main.getByRole("region", { name: /^Park/ })), ["uc-park-01", "uc-park-02", "uc-park-03", "uc-park-04"]);
    assert.deepEqual(await ucIds(main.getByRole("region", { name: /^Enforce/ })), ["uc-enforce-01"]);
    assert.equal(await main.getByRole("region", { name: /^Dana/ }).count(), 0);
    // A title goes to the use case.
    await main.getByRole("link", { name: "Extend a session" }).click();
    await t.page.waitForURL(/#\/uc\/uc-park-02\/definition$/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("the filter takes keywords: layer:objects keeps the use cases with objects", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/use-cases");
    const main = t.page.locator("main");
    await main.getByRole("region", { name: /^Dana/ }).waitFor();
    const data = await (await fetch(t.url + "__product__")).json();
    const all = await ucIds(main);
    assert.equal(all.length, 6);
    const box = main.getByRole("textbox", { name: "Filter use cases" });
    await box.fill("layer:conditions");
    const want = data.useCases.filter((u) => data.derived.useCases[u.id].layers.includes("conditions")).map((u) => u.id).sort();
    assert.ok(want.length > 0 && want.length < 6);
    await t.page.waitForFunction((n) => document.querySelectorAll("main tbody tr[data-uc]").length === n, want.length);
    assert.deepEqual((await ucIds(main)).sort(), want);
    await box.fill("-layer:conditions");
    await t.page.waitForFunction((n) => document.querySelectorAll("main tbody tr[data-uc]").length === n, 6 - want.length);
    await box.fill("layer:objects persona:omar");
    await t.page.waitForFunction(() => document.querySelectorAll("main tbody tr[data-uc]").length === 1);
    assert.deepEqual(await ucIds(main), ["uc-enforce-01"]);
    await box.fill("goal:legal extend");
    await t.page.waitForFunction(() => document.querySelectorAll("main tbody tr[data-uc]").length === 1);
    assert.deepEqual(await ucIds(main), ["uc-park-02"]);
    await box.fill("nosuch:thing");
    await main.getByText(/nosuch:thing is not a keyword/).waitFor();
    assert.equal((await ucIds(main)).length, 6);
  } finally { await t.close(); }
});

test("editing a step's action in Definition writes the use case file; Undo restores it", { skip }, async () => {
  const t = await start();
  try {
    const file = join(t.dir, "use-cases", "uc-park-01.json");
    await t.page.goto(t.url + "#/uc/uc-park-01/definition");
    const steps = t.page.getByRole("region", { name: "Main scenario" });
    await steps.waitFor();
    assert.match(await steps.innerText(), /1[\s\S]*Open the app\.[\s\S]*2[\s\S]*Pick the zone/);
    await steps.getByRole("button", { name: "Edit step 2 action" }).click();
    const box = t.page.getByRole("textbox", { name: "Step 2 action" });
    assert.match(await t.page.getByText(/Saves to \.journeys\/use-cases\/uc-park-01\.json/).innerText(), /uc-park-01/);
    await box.fill("Pick the zone on the map.");
    await box.press("Enter");
    const toast = t.page.getByRole("status");
    await toast.getByText("Saved step 2 action").waitFor();
    const after = JSON.parse(await readFile(file, "utf8"));
    assert.equal(after.steps.find((s) => s.id === "zone").action, "Pick the zone on the map.");
    await steps.getByText("Pick the zone on the map.").waitFor();
    await toast.getByRole("button", { name: "Undo" }).click();
    await toast.getByText("Undone").waitFor();
    await steps.getByText(/Pick the zone: tap it on the map/).waitFor();
    assert.match(JSON.parse(await readFile(file, "utf8")).steps.find((s) => s.id === "zone").action, /^Pick the zone: tap it/);
    // Extensions are numbered from their step and say how they end; their `when` edits in place.
    const exts = t.page.getByRole("region", { name: "Extensions" });
    assert.match(await exts.innerText(), /2a[\s\S]*Back to step 2, again/);
    assert.match(await exts.innerText(), /Continues in[\s\S]*Start a session by text message/);
    await exts.getByRole("button", { name: /^Edit extension 1a when$/ }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a stale edit is refused and shows both values", { skip }, async () => {
  const t = await start();
  try {
    const file = join(t.dir, "use-cases", "uc-park-01.json");
    await t.page.goto(t.url + "#/uc/uc-park-01/definition");
    const steps = t.page.getByRole("region", { name: "Main scenario" });
    await steps.getByRole("button", { name: "Edit step 1 action" }).click();
    const box = t.page.getByRole("textbox", { name: "Step 1 action" });
    await box.fill("Open the app on the phone.");
    // The page does not hear of the change (its reloads answer the old model), so only the save can find it.
    const stale = await (await fetch(t.url + "__product__")).json();
    await t.page.route("**/__product__", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(stale) }));
    const doc = JSON.parse(await readFile(file, "utf8"));
    doc.steps[0].action = "Open the parking app.";
    await writeFile(file, JSON.stringify(doc, null, 2) + "\n");
    await box.press("Enter");
    const conflict = t.page.getByRole("group", { name: "Changed since you started" });
    await conflict.waitFor();
    assert.match(await conflict.innerText(), /Open the parking app\.[\s\S]*Open the app on the phone\./);
    assert.equal(JSON.parse(await readFile(file, "utf8")).steps[0].action, "Open the parking app.");
    await conflict.getByRole("button", { name: "Use mine" }).click();
    await box.press("Enter");
    await t.page.getByRole("status").getByText("Saved step 1 action").waitFor();
    assert.equal(JSON.parse(await readFile(file, "utf8")).steps[0].action, "Open the app on the phone.");
  } finally { await t.close(); }
});

test("Ask Claude in Definition creates a request scoped to the use case", { skip }, async () => {
  const t = await start();
  try {
    await t.page.goto(t.url + "#/uc/uc-park-03/definition");
    const ask = t.page.getByRole("region", { name: "Ask Claude" });
    await ask.waitFor();
    await ask.getByRole("textbox", { name: "Ask Claude about this use case" }).fill("Why is the refund step open?");
    await ask.getByRole("button", { name: /Ask Claude/ }).click();
    await ask.getByText("Why is the refund step open?").waitFor();
    await ask.getByText("Queued").waitFor();
    const names = (await readdir(join(t.dir, "requests"))).filter((f) => f.endsWith(".json"));
    assert.equal(names.length, 1);
    const r = JSON.parse(await readFile(join(t.dir, "requests", names[0]), "utf8"));
    assert.equal(r.kind, "ask");
    assert.equal(r.status, "queued");
    assert.deepEqual(r.scope, { useCase: "uc-park-03" });
    assert.equal(r.text, "Why is the refund step open?");
  } finally { await t.close(); }
});

test("Definition lists decisions with Review and Reopen, and edits their reason", { skip }, async () => {
  const t = await start();
  try {
    const file = join(t.dir, "use-cases", "uc-park-03.json");
    const doc = JSON.parse(await readFile(file, "utf8"));
    const data = await (await fetch(t.url + "__product__")).json();
    const [k1, k2] = data.derived.useCases["uc-park-03"].candidates.filter((c) => c.status === "open").map((c) => c.key);
    doc.decisions = {
      [k1]: { decision: "not-applicable", reason: "Cannot happen here.", by: "claude", reviewed: false },
      [k2]: { decision: "elsewhere", useCase: "uc-park-02", by: "owner" },
    };
    await writeFile(file, JSON.stringify(doc, null, 2) + "\n");
    await t.page.goto(t.url + "#/uc/uc-park-03/definition");
    const dec = t.page.getByRole("region", { name: "Decisions" });
    await dec.getByText("Cannot happen here.").waitFor();
    assert.match(await dec.innerText(), /Not applicable[\s\S]*Unreviewed[\s\S]*Elsewhere[\s\S]*Extend a session/);
    await dec.getByRole("button", { name: "Review" }).click();
    await t.page.waitForFunction(() => !document.querySelector("main").innerText.includes("Unreviewed"));
    assert.equal(JSON.parse(await readFile(file, "utf8")).decisions[k1].reviewed, true);
    await dec.getByRole("button", { name: /Edit reason/ }).first().click();
    const box = t.page.getByRole("textbox", { name: /Reason/ });
    await box.fill("Never on this street.");
    await box.press("Enter");
    await t.page.getByRole("status").getByText(/Saved reason/).waitFor();
    assert.equal(JSON.parse(await readFile(file, "utf8")).decisions[k1].reason, "Never on this street.");
    await dec.getByRole("button", { name: "Reopen" }).nth(1).click();
    await t.page.getByRole("status").getByText("Reopened").waitFor();
    assert.deepEqual(Object.keys(JSON.parse(await readFile(file, "utf8")).decisions), [k1]);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a layer-0 product shows only what it has", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await rm(dir, { recursive: true, force: true });
    await mkdir(join(dir, "use-cases"), { recursive: true });
    await writeFile(join(dir, "project.json"), JSON.stringify({ project: { name: "Tip calculator" } }, null, 1));
    await writeFile(join(dir, "use-cases", "uc-tip-01.json"), JSON.stringify({ id: "uc-tip-01", title: "Split the bill", steps: [
      { id: "amount", action: "Type the bill" }, { id: "split", action: "Pick how many people", response: "Each share is shown" }] }, null, 1));
    await writeFile(join(dir, "use-cases", "uc-tip-02.json"), JSON.stringify({ id: "uc-tip-02", title: "Round up the tip", steps: [
      { id: "tip", action: "Pick a tip" }, { id: "round", action: "Round up", response: "The total is a whole number" }] }, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/inbox");
    const r = rail(t.page);
    await r.getByRole("link", { name: /Use cases/ }).waitFor();
    const links = await r.getByRole("link").allInnerTexts();
    assert.deepEqual(links.map((l) => l.split("\n")[0].trim()), ["Inbox", "Coverage", "History", "Use cases"]);
    await t.page.getByRole("heading", { name: "Inbox", level: 1 }).waitFor();
    await t.page.goto(t.url + "#/coverage");
    await t.page.getByRole("heading", { name: "Coverage", level: 1 }).waitFor();
    assert.match(await t.page.getByRole("region", { name: "Coverage numbers" }).innerText(), /0[\s\S]*Open/);
    await t.page.goto(t.url + "#/uc/uc-tip-01/map");
    await t.page.locator('[data-map-step="split"]').waitFor();
    await t.page.goto(t.url + "#/uc/uc-tip-01/walkthrough");
    await t.page.getByRole("heading", { name: "Text walkthrough" }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
