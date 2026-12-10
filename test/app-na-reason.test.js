// Browser tests: every Not applicable in the explorer needs a reason (spec: "Decisions"). Save stays disabled until a
// reason is typed, and the reason box has focus.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;
before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const setup = async (root, dir) => {
  const p = JSON.parse(await readFile(join(dir, "project.json"), "utf8"));
  p.screens.Session.states.paused = { label: "Paused by the city" };
  await writeFile(join(dir, "project.json"), JSON.stringify(p, null, 1));
  await mkdir(join(dir, "requests"), { recursive: true });
  await writeFile(join(dir, "requests", "rq-20261210-0001.json"), JSON.stringify({
    id: "rq-20261210-0001", created: "2026-12-10T09:00:00Z", kind: "draft-extension", text: "Draft an extension for the city being down",
    scope: { useCase: "uc-park-01", candidates: ["external:city@started"] }, status: "question", question: "Should the session start anyway?", requeues: 0,
  }));
};

/** Open the form with open, then check: the reason box has focus, Save is disabled while it is empty or blank, enabled with text. */
async function needsReason(page, scope, open, { box, save }) {
  await open();
  const input = scope.getByRole("textbox", { name: box });
  await input.waitFor();
  assert.equal(await input.evaluate((el) => el === document.activeElement), true, `${box} has focus`);
  const btn = scope.getByRole("button", { name: save, exact: true });
  assert.equal(await btn.isDisabled(), true, `${save} disabled when empty`);
  await input.fill("   ");
  assert.equal(await btn.isDisabled(), true, `${save} disabled when blank`);
  await input.press("Enter");
  await input.fill("It cannot happen here.");
  assert.equal(await btn.isDisabled(), false, `${save} enabled with a reason`);
}

test("every Not applicable form needs a reason: Save disabled until typed, the reason box focused", { skip }, async () => {
  const t = await startApp(browser, { setup });
  try {
    const page = t.page;
    // Coverage: one row.
    await page.goto(t.url + "#/coverage");
    const row = page.locator('[data-cand="uc-pay-01:backout@review"]');
    await needsReason(page, row, () => row.getByRole("button", { name: "Not applicable…" }).click(), { box: "Why it does not apply", save: "Save decision" });
    await row.getByRole("button", { name: "Cancel" }).click();
    // Coverage: the selection.
    await row.getByRole("checkbox").check();
    const sel = page.getByRole("region", { name: "Selection" });
    await needsReason(page, sel, () => sel.getByRole("button", { name: "Not applicable…" }).click(), { box: "Why they do not apply", save: "Save decisions" });
    await sel.getByRole("button", { name: "Clear" }).click();
    // Map: an open branch, and Not here on a product-wide extension.
    await page.goto(t.url + "#/uc/uc-pay-01/map");
    const lane = page.locator('[data-open="backout@review"]');
    await lane.waitFor();
    if (!(await lane.getByRole("button", { name: "Not applicable…" }).count())) await lane.getByRole("button", { name: /backout@review/ }).first().click();
    await needsReason(page, lane, () => lane.getByRole("button", { name: "Not applicable…" }).click(), { box: "Why it does not apply", save: "Save decision" });
    const pw = page.locator('[data-pw="signed-out"]');
    await needsReason(page, pw, () => pw.getByRole("button", { name: "Not here…" }).click(), { box: "Why *signed-out does not apply here", save: "Save decision" });
    // Screens: an open screen question on a tile.
    await page.goto(t.url + "#/screen/Session");
    const tile = page.locator('[data-state="paused"]');
    await needsReason(page, tile, () => tile.getByRole("button", { name: "Not applicable…" }).click(), { box: "Why it does not apply", save: "Save decision" });
    // Inbox: Decide on a question from Claude.
    await page.goto(t.url + "#/inbox");
    const q = page.locator('[data-item="request:rq-20261210-0001"]');
    await needsReason(page, q, () => q.getByRole("button", { name: "Decide: not applicable…" }).click(), { box: "Why it does not apply", save: "Save decision" });
    await q.getByRole("button", { name: "Save decision" }).click();
    await page.getByRole("status").getByText(/not applicable/).waitFor();
    const uc = JSON.parse(await readFile(join(t.dir, "use-cases", "uc-park-01.json"), "utf8"));
    assert.equal(uc.decisions["external:city@started"].reason, "It cannot happen here.");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Conditions: Not applicable on a condition asked once needs a reason", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/conditions?c=offline");
    const ans = t.page.locator('.ja-cond-answer[data-key="condition:offline"]');
    await ans.waitFor();
    await needsReason(t.page, ans, () => ans.getByRole("button", { name: "Not applicable…" }).click(), { box: "Why it does not apply", save: "Save decision" });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
