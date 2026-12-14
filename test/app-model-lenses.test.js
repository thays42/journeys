// Browser tests for the Screens, Objects and Conditions lenses (src/app/screens.js, objects.js, conditions.js).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const rail = (page) => page.getByRole("navigation", { name: "Lenses" });
const readProject = async (dir) => JSON.parse(await readFile(join(dir, "project.json"), "utf8"));
/** Change project.json in the temp copy before it is served. */
const withProject = (f) => async (root, dir) => {
  const p = await readProject(dir);
  f(p);
  await writeFile(join(dir, "project.json"), JSON.stringify(p, null, 1));
};

test("Screens: unreached first with reached counts; an unreached state shows Unreached and Mark as mode writes ask: false", { skip }, async () => {
  const t = await startApp(browser, { setup: withProject((p) => { p.screens.Session.states.paused = { label: "Paused by the city" }; }) });
  try {
    await t.page.goto(t.url + "#/screens");
    await t.page.getByRole("heading", { name: "Screens", level: 1 }).waitFor();
    const row = t.page.locator('tr[data-screen="Session"]');
    assert.match(await row.innerText(), /5 of 6 reached[\s\S]*1 unreached/);
    // Screens with an unreached state come first.
    const names = await t.page.locator("tr[data-screen]").evaluateAll((rs) => rs.map((r) => r.dataset.screen));
    assert.ok(names.indexOf("Session") < names.indexOf("Bank check"));
    await row.getByRole("link", { name: "Session" }).click();
    await t.page.waitForURL(/#\/screen\/Session$/);
    await t.page.getByRole("heading", { name: "Session", level: 1 }).waitFor();
    const tile = t.page.locator('[data-state="paused"]');
    assert.match(await tile.innerText(), /Paused by the city[\s\S]*Unreached/);
    assert.match(await tile.innerText(), /can show Paused by the city, and no step shows it yet\. What does the person see and do then\?[\s\S]*Asked once for this screen/);
    // A reached state names the scenarios that reach it.
    assert.match(await t.page.locator('[data-state="running"]').innerText(), /Reached by/);
    await tile.getByRole("button", { name: "Mark as mode" }).click();
    await t.page.getByRole("status").getByText(/Marked as a mode/).waitFor();
    const p = await readProject(t.dir);
    assert.equal(p.screens.Session.states.paused.ask, false);
    await tile.getByText("Mode", { exact: true }).waitFor();
    assert.doesNotMatch(await tile.innerText(), /Unreached/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Screens: the header and the Unreached states filter count the same states; modes are named, not dropped", { skip }, async () => {
  const t = await startApp(browser, { setup: withProject((p) => {
    p.screens.Session.states.paused = { label: "Paused by the city" };
    p.screens.Session.states.frozen = { label: "Frozen" };
    p.screens.Session.states.dimmed = { label: "Dimmed", ask: false };
  }) });
  try {
    await t.page.goto(t.url + "#/screens");
    await t.page.getByRole("heading", { name: "Screens", level: 1 }).waitFor();
    assert.match(await t.page.locator(".ja-lede").innerText(), /2 states no scenario reaches/);
    assert.equal(await t.page.getByRole("button", { name: "Unreached states 2" }).count(), 1);
    assert.match(await t.page.locator('tr[data-screen="Session"]').innerText(), /5 of 7 reached · 2 unreached · 2 from objects or conditions · 1 mode/);
    assert.doesNotMatch(await t.page.locator("tbody").innerText(), /never unreached/);
    await t.page.goto(t.url + "#/screen/Session");
    await t.page.getByRole("heading", { name: "Session", level: 1 }).waitFor();
    assert.match(await t.page.locator(".ja-lede").innerText(), /8 states, 1 of them a mode · 2 reached by no scenario/);
    assert.doesNotMatch(await t.page.locator('[data-state="dimmed"]').innerText(), /never unreached/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Screen: state labels edit in place and a state is added directly", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/screen/Receipt");
    await t.page.getByRole("heading", { name: "Receipt", level: 1 }).waitFor();
    await t.page.getByRole("button", { name: "Edit state paid label" }).click();
    await t.page.getByRole("textbox", { name: "State paid label" }).fill("Paid, receipt sent");
    await t.page.keyboard.press("Enter");
    await t.page.getByRole("status").getByText(/Saved state paid label/).waitFor();
    await t.page.getByRole("textbox", { name: "New state" }).fill("Emailed");
    await t.page.getByRole("button", { name: "Add state" }).click();
    await t.page.locator('[data-state="emailed"]').waitFor();
    const p = await readProject(t.dir);
    assert.equal(p.screens.Receipt.states.paid.label, "Paid, receipt sent");
    assert.deepEqual(p.screens.Receipt.states.emailed, { label: "Emailed" });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Objects: an uncaused transition is marked, and Set its cause → timer writes cause", { skip }, async () => {
  const t = await startApp(browser, { setup: withProject((p) => { p.objects.payment.transitions.push({ from: "declined", to: "charged" }); }) });
  try {
    await t.page.goto(t.url + "#/objects");
    await t.page.getByRole("heading", { name: "Objects", level: 1 }).waitFor();
    assert.match(await t.page.locator('tr[data-object="payment"]').innerText(), /5[\s\S]*1 uncaused/);
    assert.match(await rail(t.page).getByRole("link", { name: /Objects/ }).innerText(), /1 uncaused/);
    await t.page.locator('tr[data-object="payment"]').getByRole("link", { name: "Payment" }).click();
    await t.page.waitForURL(/#\/object\/payment$/);
    const tr = t.page.locator('[data-transition="declined>charged"]');
    await tr.waitFor();
    assert.match(await tr.innerText(), /Uncaused/);
    // A transition a step takes names the step.
    assert.match(await t.page.locator('[data-transition="none>charged"]').innerText(), /step/i);
    await tr.getByRole("button", { name: "Set its cause…" }).click();
    await tr.getByRole("combobox", { name: "Cause" }).selectOption("timer");
    await tr.getByRole("button", { name: "Save cause" }).click();
    await t.page.getByRole("status").getByText(/Saved: caused by a timer/).waitFor();
    const p = await readProject(t.dir);
    assert.deepEqual(p.objects.payment.transitions.find((x) => x.from === "declined"), { from: "declined", to: "charged", cause: "timer" });
    await t.page.waitForFunction(() => !/Uncaused/.test(document.querySelector('[data-transition="declined>charged"]').innerText));
    assert.match(await tr.innerText(), /timer/i);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Conditions: changing a condition's scope writes project.json and the Coverage counts change", { skip }, async () => {
  const t = await startApp(browser, { setup: withProject((p) => { p.conditions.offline = { label: "No mobile data", surfaces: ["sms"], ask: "per-use-case" }; }) });
  try {
    await t.page.goto(t.url + "#/conditions");
    await t.page.getByRole("heading", { name: "Conditions", level: 1 }).waitFor();
    const row = t.page.locator('tr[data-condition="offline"]');
    assert.match(await row.innerText(), /Text messages[\s\S]*Per use case/);
    const coverage = rail(t.page).getByRole("link", { name: /Coverage/ });
    assert.match(await coverage.innerText(), /46 open/);
    await row.getByRole("link", { name: "No mobile data" }).click();
    await t.page.waitForURL(/#\/conditions\?c=offline$/);
    const detail = t.page.getByRole("region", { name: "No mobile data" });
    await detail.getByRole("button", { name: "Edit scope" }).click();
    const form = detail.getByRole("group", { name: "Scope of No mobile data" });
    await form.getByRole("checkbox", { name: "Text messages" }).uncheck();
    await form.getByRole("checkbox", { name: "Phone app" }).check();
    await form.getByRole("button", { name: "Save scope" }).click();
    await t.page.getByRole("status").getByText(/Saved scope/).waitFor();
    const p = await readProject(t.dir);
    assert.deepEqual(p.conditions.offline.surfaces, ["app"]);
    assert.equal(p.conditions.offline.ask, "per-use-case");
    await t.page.waitForFunction(() => /48 open/.test(document.querySelector('nav[aria-label="Lenses"]').innerText));
    // The use cases now in scope are listed with their status.
    assert.match(await detail.innerText(), /Use cases in scope[\s\S]*Open/i);
    await t.page.goto(t.url + "#/coverage");
    const nums = t.page.getByRole("region", { name: "Coverage numbers" });
    await nums.waitFor();
    assert.match(await nums.innerText(), /48\s*Open/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Conditions: add a condition and rename it in place", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/conditions");
    await t.page.getByRole("heading", { name: "Conditions", level: 1 }).waitFor();
    await t.page.getByRole("button", { name: "+ Condition" }).click();
    await t.page.getByRole("textbox", { name: "New condition" }).fill("Low battery");
    await t.page.getByRole("button", { name: "Add condition" }).click();
    await t.page.locator('tr[data-condition="low-battery"]').waitFor();
    assert.match(await t.page.locator('tr[data-condition="low-battery"]').innerText(), /No scope/);
    let p = await readProject(t.dir);
    assert.deepEqual(p.conditions["low-battery"], { label: "Low battery" });
    await t.page.goto(t.url + "#/conditions?c=low-battery");
    const detail = t.page.getByRole("region", { name: "Low battery" });
    await detail.getByRole("button", { name: "Edit condition low-battery label" }).click();
    await t.page.getByRole("textbox", { name: "Condition low-battery label" }).fill("Battery saver on");
    await t.page.keyboard.press("Enter");
    await t.page.getByRole("status").getByText(/Saved condition low-battery label/).waitFor();
    p = await readProject(t.dir);
    assert.equal(p.conditions["low-battery"].label, "Battery saver on");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
