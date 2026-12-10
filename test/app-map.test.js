// Browser tests for the Map tab of a use case (src/app/map.js).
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

const row = (page, step) => page.locator(`[data-map-step="${step}"]`);
const lane = (page, ext) => page.locator(`[data-ext="${ext}"]`);
const readUc = async (dir, id) => JSON.parse(await readFile(join(dir, "use-cases", `${id}.json`), "utf8"));

test("uc-pay-01 draws one lane per extension beside the step where it starts", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/uc/uc-pay-01/map");
    await row(t.page, "review").waitFor();
    // Main steps down the left, in order, numbered.
    const main = t.page.getByRole("region", { name: "Main scenario" });
    assert.match(await main.innerText(), /1[\s\S]*Check the price[\s\S]*2[\s\S]*Charge the saved card/);
    // Each extension is one lane in its step's row, labelled with its derived number.
    for (const [step, exts] of [["review", ["no-method", "other-method", "cancel"]], ["charge", ["declined", "slow", "bank-check"]]]) {
      for (const e of exts) assert.equal(await row(t.page, step).locator(`[data-ext="${e}"]`).count(), 1, `${e} at ${step}`);
    }
    assert.equal(await t.page.locator("[data-ext]").count(), 6);
    assert.match(await lane(t.page, "no-method").innerText(), /1a[\s\S]*No card or wallet is saved/);
    assert.match(await lane(t.page, "declined").innerText(), /2a[\s\S]*The card is declined/);
    // How each ends.
    assert.match(await lane(t.page, "cancel").innerText(), /Ends · failure: Not paid\./);
    // Open branches are lanes at their step, red dashed, with the word Open.
    const open = row(t.page, "charge").locator('[data-open="external:payments@charge"]');
    assert.equal(await open.count(), 1);
    assert.match(await open.innerText(), /Open/);
    // The product-wide extension sits in the band above step 1.
    const band = t.page.getByRole("region", { name: "At any step" });
    assert.match(await band.innerText(), /\*signed-out/);
    const [bandY, stepY] = await Promise.all([band.boundingBox(), row(t.page, "review").boundingBox()]);
    assert.ok(bandY.y < stepY.y, "the band is above step 1");
    // Steps and lanes take keyboard focus; steps have pencils.
    assert.equal(await row(t.page, "review").locator(".ja-map-step").getAttribute("tabindex"), "0");
    assert.equal(await lane(t.page, "cancel").getAttribute("tabindex"), "0");
    assert.equal(await t.page.getByRole("button", { name: "Edit step 1 action" }).count(), 1);
    assert.equal(await t.page.getByRole("button", { name: "Edit extension 1c when" }).count(), 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("past three lanes at one step the group starts collapsed and expands", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/uc/uc-pay-01/map");
    const group = t.page.getByRole("group", { name: "Branches at step 2" });
    await group.waitFor();
    const slowSteps = lane(t.page, "slow").locator(".ja-lane-steps");
    // Six lanes at step 2 (three extensions, three open branches): collapsed, headers only.
    assert.equal(await slowSteps.count(), 0);
    const toggle = group.getByRole("button", { name: /Expand all/ });
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await toggle.click();
    await slowSteps.waitFor();
    assert.match(await slowSteps.innerText(), /Keep asking for a minute/);
    assert.equal(await group.getByRole("button", { name: /Collapse all/ }).getAttribute("aria-expanded"), "true");
    // One lane on its own: its chevron collapses it.
    await lane(t.page, "slow").getByRole("button", { name: "Collapse 2b" }).click();
    assert.equal(await slowSteps.count(), 0);
    await lane(t.page, "slow").getByRole("button", { name: "Expand 2b" }).click();
    await slowSteps.waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Yes on a position suggestion adds the key to the extension's answers; No hides it", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/uc/uc-pay-01/map");
    const sug = lane(t.page, "cancel").getByRole("group", { name: /^Suggestion/ });
    await sug.waitFor();
    assert.match(await sug.innerText(), /Does 1c answer[\s\S]*backout@review/);
    await sug.getByRole("button", { name: "Yes" }).click();
    await t.page.getByText(/^Saved: 1c answers backout@review/).waitFor();
    const uc = await readUc(t.dir, "uc-pay-01");
    assert.deepEqual(uc.extensions.find((e) => e.id === "cancel").answers, ["backout@review"]);
    // Now handled: the suggestion is gone, here and on the other lanes at that step.
    await t.page.waitForFunction(() => !document.querySelector('[data-ext="cancel"] [role="group"][aria-label^="Suggestion"]'));
    assert.equal(await lane(t.page, "other-method").getByRole("group", { name: /^Suggestion/ }).count(), 0);
    // No on another suggestion stores nothing and hides it.
    const before = await readFile(join(t.dir, "use-cases", "uc-pay-01.json"), "utf8");
    const slow = lane(t.page, "slow").getByRole("group", { name: /^Suggestion/ });
    await slow.getByRole("button", { name: "No" }).click();
    assert.equal(await slow.count(), 0);
    assert.equal(await readFile(join(t.dir, "use-cases", "uc-pay-01.json"), "utf8"), before);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a backward rejoin and a repeat show back arrows; an include is one step linking to the sub-function", { skip }, async () => {
  const t = await startApp(browser, {
    setup: async (root, dir) => {
      const f = join(dir, "use-cases", "uc-park-03.json");
      const u = JSON.parse(await readFile(f, "utf8"));
      u.repeat = [{ from: u.steps[0].id, to: u.steps[1].id, until: "The driver is sure." }];
      await writeFile(f, JSON.stringify(u, null, 1));
    },
  });
  try {
    await t.page.goto(t.url + "#/uc/uc-pay-01/map");
    const back = lane(t.page, "declined").locator(".ja-map-back");
    await back.waitFor();
    assert.match(await back.innerText(), /Back to step 1/);
    assert.match(await lane(t.page, "no-method").locator(".ja-map-back").innerText(), /step 1 again/);
    assert.match(await lane(t.page, "cancel").innerText(), /Ends · failure/);
    assert.equal(await lane(t.page, "cancel").locator(".ja-map-back").count(), 0);

    // A repeat: a back arrow beside the step where it goes back.
    await t.page.goto(t.url + "#/uc/uc-park-03/map");
    const repeat = t.page.locator(".ja-map-repeat");
    await repeat.waitFor();
    assert.match(await repeat.innerText(), /Repeats from step 1[\s\S]*The driver is sure/);
    // A use case that includes the sub-function: one collapsed step that links to it.
    await t.page.goto(t.url + "#/uc/uc-park-01/map");
    const link = t.page.locator(".ja-map-include a");
    await link.first().waitFor();
    assert.match(await link.first().getAttribute("href"), /#\/uc\/uc-pay-01\/map/);
    assert.match(await link.first().innerText(), /Pay for parking time/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a draft lane sits at its step in blue with Accept, Revise and Reject; an open branch asks Claude", { skip }, async () => {
  const t = await startApp(browser, {
    setup: async (root, dir) => {
      const { mkdir } = await import("node:fs/promises");
      const ddir = join(dir, "drafts", "d-wallet");
      await mkdir(ddir, { recursive: true });
      await writeFile(join(ddir, "draft.json"), JSON.stringify({
        id: "d-wallet", created: "2026-12-10T10:00:00Z", summary: "Extension wallet-expired",
        groups: [{ label: "Extension wallet-expired", ops: [{ op: "add", file: "use-cases/uc-pay-01.json", path: "/extensions/-",
          value: { id: "wallet-expired", at: "charge", when: "The wallet has expired.", steps: [{ id: "we1", action: "Refuse the wallet.", response: "\"Your wallet has expired.\"", actor: "system", screen: "Pay sheet" }],
            end: { rejoin: "review" } } }] }],
      }, null, 1));
    },
  });
  try {
    await t.page.goto(t.url + "#/uc/uc-pay-01/map");
    const d = lane(t.page, "draft:d-wallet:wallet-expired");
    await d.waitFor();
    assert.equal(await row(t.page, "charge").locator('[data-ext="draft:d-wallet:wallet-expired"]').count(), 1);
    assert.match(await d.innerText(), /Claude's draft[\s\S]*The wallet has expired/);
    await t.page.getByRole("group", { name: "Branches at step 2" }).getByRole("button", { name: /Expand all/ }).click();
    const box = d.getByRole("group", { name: "Claude's draft" });
    for (const name of ["Accept…", "Revise", "Reject"]) assert.equal(await box.getByRole("button", { name }).count(), 1, name);
    assert.match(await d.getByRole("link", { name: /Play draft/ }).getAttribute("href"), /walkthrough\?s=draft/);

    // An open branch: Draft an extension sends a request scoped to the step and the key.
    const open = row(t.page, "review").locator('[data-open="backout@review"]');
    await t.page.getByRole("group", { name: "Branches at step 1" }).getByRole("button", { name: /Expand all/ }).click();
    await open.getByRole("button", { name: "Draft an extension" }).click();
    await t.page.getByText("Sent to Claude").waitFor();
    const { readdir } = await import("node:fs/promises");
    const files = (await readdir(join(t.dir, "requests"))).filter((f) => f.endsWith(".json"));
    const reqs = await Promise.all(files.map(async (f) => JSON.parse(await readFile(join(t.dir, "requests", f), "utf8"))));
    const r = reqs.find((x) => x.kind === "draft-extension");
    assert.deepEqual(r.scope, { useCase: "uc-pay-01", step: "review", candidates: ["backout@review"] });
    // Not applicable… decides it with a reason.
    await open.getByRole("button", { name: "Not applicable…" }).click();
    await open.getByRole("textbox", { name: "Why it does not apply" }).fill("Closing the sheet is the only way out.");
    await open.getByRole("button", { name: "Save decision" }).click();
    await t.page.waitForFunction(() => !document.querySelector('[data-open="backout@review"]'));
    const uc = await readUc(t.dir, "uc-pay-01");
    assert.equal(uc.decisions["backout@review"].decision, "not-applicable");
    assert.equal(uc.decisions["backout@review"].reason, "Closing the sheet is the only way out.");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
