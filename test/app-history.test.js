// Browser tests for History (src/app/history.js).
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

const post = (t, path, body) => fetch(t.url + path.slice(1), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const readUc = async (dir, id) => JSON.parse(await readFile(join(dir, "use-cases", `${id}.json`), "utf8"));

test("History lists changes newest first, says what each changed, and undoes one", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const doc = await readUc(t.dir, "uc-pay-01");
    const st = doc.steps[0];
    await post(t, "/__edit__", { decide: { useCase: "uc-pay-01", key: "backout@review", decision: "not-applicable", reason: "The kiosk handles it." } });
    await post(t, "/__edit__", { edit: { op: "replace", file: "use-cases/uc-pay-01.json", path: `/steps/@${st.id}/action`, base: st.action, value: "Check the price twice" } });
    await t.page.goto(t.url + "#/history");
    await t.page.getByRole("heading", { name: "History", level: 1 }).waitFor();
    const entries = t.page.locator("[data-history]");
    await entries.first().waitFor();
    assert.equal(await entries.count(), 2);
    const [first, second] = [entries.nth(0), entries.nth(1)];
    assert.match(await first.innerText(), /Edited step 1 action[\s\S]*Pay for parking time[\s\S]*Check the price twice/);
    assert.match(await second.innerText(), /Decided: not applicable · backout@review[\s\S]*The kiosk handles it\./);
    // Filter buttons with counts.
    const filters = t.page.getByRole("group", { name: "Filter History" });
    assert.match(await filters.innerText(), /All\s+2[\s\S]*Decisions\s+1[\s\S]*Edits\s+1/);
    await first.getByRole("button", { name: "Undo" }).click();
    await t.page.getByRole("status").getByText("Undone").waitFor();
    assert.equal((await readUc(t.dir, "uc-pay-01")).steps[0].action, st.action);
    // The undo is an entry of its own; the undone edit no longer offers Undo.
    await t.page.waitForFunction(() => document.querySelectorAll("[data-history]").length === 3);
    assert.match(await entries.nth(0).innerText(), /Undid/);
    assert.equal(await t.page.locator('[data-history="h-2"]').getByRole("button", { name: "Undo" }).count(), 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a refused undo shows the reason and offers Ask Claude to undo it", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const doc = await readUc(t.dir, "uc-pay-01");
    const st = doc.steps[0];
    await post(t, "/__edit__", { edit: { op: "replace", file: "use-cases/uc-pay-01.json", path: `/steps/@${st.id}/action`, base: st.action, value: "Check the price twice" } });
    // Changed again outside Journeys: the inverse no longer applies.
    const now = await readUc(t.dir, "uc-pay-01");
    now.steps[0].action = "Check the price three times";
    await writeFile(join(t.dir, "use-cases", "uc-pay-01.json"), JSON.stringify(now, null, 2) + "\n");
    await t.page.goto(t.url + "#/history");
    const entry = t.page.locator('[data-history="h-1"]');
    await entry.getByRole("button", { name: "Undo" }).click();
    await entry.getByRole("alert").waitFor();
    assert.match(await entry.getByRole("alert").innerText(), /changed|Could not undo/i);
    await entry.getByRole("button", { name: "Ask Claude to undo it" }).click();
    await t.page.getByRole("status").getByText("Sent to Claude").waitFor();
    const r = await (await fetch(t.url + "__product__")).json();
    assert.equal(r.requests.length, 1);
    assert.equal(r.requests[0].kind, "undo");
    assert.equal(r.requests[0].scope.history, "h-1");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("History names a use case that was created and one that was deleted", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const value = { id: "uc-new-01", title: "Find my car", steps: [{ action: "Open the map." }] };
    const made = await post(t, "/__edit__", { edit: { op: "create-file", file: "use-cases/uc-new-01.json", value } });
    assert.equal(made.ok, true, JSON.stringify(made));
    const gone = await post(t, "/__edit__", { edit: { op: "delete-file", file: "use-cases/uc-new-01.json", base: value } });
    assert.equal(gone.ok, true, JSON.stringify(gone));
    await t.page.goto(t.url + "#/history");
    const entries = t.page.locator("[data-history]");
    await entries.first().waitFor();
    assert.match(await entries.nth(0).innerText(), /Deleted the use case[\s\S]*Find my car/);
    assert.match(await entries.nth(1).innerText(), /Created the use case[\s\S]*Find my car/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
