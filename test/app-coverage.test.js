// Browser tests for Coverage (src/app/coverage.js), including the bank fixture's speed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { cp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const BANK = fileURLToPath(new URL("./fixtures/stress/bank/.journeys", import.meta.url));
const cand = (page, uc, key) => page.locator(`[data-cand="${uc}:${key}"]`);
const readUc = async (dir, id) => JSON.parse(await readFile(join(dir, "use-cases", `${id}.json`), "utf8"));
const product = async (t) => (await fetch(t.url + "__product__")).json();
const openCount = (d) => Object.values(d.useCases).reduce((n, u) => n + u.candidates.filter((c) => c.status === "open").length, 0);

test("Coverage shows the four numbers, open rows grouped by use case, and the Unpredicted tab", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/coverage");
    await t.page.getByRole("heading", { name: "Coverage", level: 1 }).waitFor();
    const nums = t.page.getByRole("region", { name: "Coverage numbers" });
    const text = await nums.innerText();
    assert.match(text, /53[\s\S]*Extensions/);
    assert.match(text, /\d+[\s\S]*Open/);
    assert.match(text, /0[\s\S]*Dismissed/);
    assert.match(text, /28[\s\S]*Unpredicted/);
    assert.doesNotMatch(text, /%/);
    // Grouped by use case, open by default; layer chips per use case.
    const group = t.page.getByRole("region", { name: /^Pay for parking time/ });
    assert.equal(await group.locator("[data-cand]").count(), 4);
    assert.match(await group.innerText(), /Screens[\s\S]*People[\s\S]*Objects[\s\S]*Conditions/);
    // By question: one key across use cases.
    await t.page.getByRole("group", { name: "Group by" }).getByRole("button", { name: "By question" }).click();
    const key = t.page.getByRole("region", { name: /^edit:session/ });
    assert.equal(await key.locator("[data-cand]").count(), 3);
    // Keywords narrow the list.
    await t.page.getByRole("textbox", { name: "Filter questions" }).fill("decision:open kind:input uc:uc-park-04");
    await t.page.waitForFunction(() => document.querySelectorAll("[data-cand]").length === 3);
    // The Unpredicted tab lists extensions no question foresaw.
    await t.page.getByRole("tab", { name: /Unpredicted extensions 28/ }).click();
    const un = t.page.getByRole("tabpanel", { name: /Unpredicted/ });
    assert.match(await un.innerText(), /Pay for parking time[\s\S]*bank-check/);
    assert.match(await un.innerText(), /\d+ unpredicted extensions?\b/);
    assert.doesNotMatch(await un.innerText(), /unpredicteds/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("multi-select decides each row together with one reason, writing each file; Reopen undoes one", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/coverage");
    const a = cand(t.page, "uc-pay-01", "backout@review"), b = cand(t.page, "uc-park-01", "input:zone-number@zone");
    await a.getByRole("checkbox").check();
    await b.getByRole("checkbox").check();
    const sel = t.page.getByRole("region", { name: "Selection" });
    assert.match(await sel.innerText(), /2 selected/);
    await sel.getByRole("button", { name: "Not applicable…" }).click();
    await sel.getByRole("textbox", { name: "Why they do not apply" }).fill("The kiosk handles this.");
    await sel.getByRole("button", { name: "Save decisions" }).click();
    await t.page.getByRole("status").getByText(/Decided 2/).waitFor();
    const pay = await readUc(t.dir, "uc-pay-01"), park = await readUc(t.dir, "uc-park-01");
    assert.equal(pay.decisions["backout@review"].decision, "not-applicable");
    assert.equal(pay.decisions["backout@review"].reason, "The kiosk handles this.");
    assert.equal(park.decisions["input:zone-number@zone"].decision, "not-applicable");
    // Decided rows leave the open list; with decision:not-applicable they show with Reopen.
    await a.waitFor({ state: "detached" });
    await t.page.getByRole("textbox", { name: "Filter questions" }).fill("decision:not-applicable");
    await cand(t.page, "uc-pay-01", "backout@review").getByRole("button", { name: "Reopen" }).click();
    await t.page.waitForFunction(async () => {
      const r = await (await fetch("/__product__")).json();
      return !(r.useCases.find((u) => u.id === "uc-pay-01").decisions || {})["backout@review"];
    });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Make a rule previews what it closes, and the count matches derive after saving", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/coverage");
    await cand(t.page, "uc-park-01", "external:city@started").getByRole("checkbox").check();
    await cand(t.page, "uc-park-03", "external:city@confirm").getByRole("checkbox").check();
    const sel = t.page.getByRole("region", { name: "Selection" });
    await sel.getByRole("button", { name: "Make a rule…" }).click();
    const form = t.page.getByRole("group", { name: "New rule from the selection" });
    await form.getByRole("textbox", { name: "Rule text" }).fill("When the city is down, the session starts and is reported later.");
    assert.match(await form.innerText(), /external:city@\*/);
    const said = /Would close (\d+) branch(?:es)? in (\d+) use cases?/.exec(await form.innerText());
    assert.ok(said, "the preview says what it closes");
    const before = openCount((await product(t)).derived);
    await form.getByRole("button", { name: "Save rule" }).click();
    await t.page.getByRole("status").getByText(/Saved rule/).waitFor();
    const after = openCount((await product(t)).derived);
    assert.equal(before - after, Number(said[1]));
    assert.ok(Number(said[1]) >= 2);
    const p = JSON.parse(await readFile(join(t.dir, "project.json"), "utf8"));
    assert.equal(Object.values(p.rules)[0].decides, "external:city@*");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("the bank fixture renders", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await rm(dir, { recursive: true, force: true });
    await cp(BANK, dir, { recursive: true });
  } });
  try {
    // The largest use case, by extensions.
    let big = null, most = -1;
    for (const f of await readdir(join(t.dir, "use-cases"))) {
      const u = JSON.parse(await readFile(join(t.dir, "use-cases", f), "utf8"));
      if ((u.extensions || []).length > most) { most = u.extensions.length; big = u.id; }
    }
    await t.page.goto(t.url + "#/use-cases");
    await t.page.getByRole("heading", { name: "Use cases", level: 1 }).waitFor();
    const time = async (hash, ready) => {
      const t0 = Date.now();
      await t.page.evaluate((h) => { location.hash = h; }, hash);
      await t.page.locator(ready).first().waitFor();
      return Date.now() - t0;
    };
    const cov = await time("#/coverage", "[data-cand]");
    assert.ok(cov < 1000, `Coverage took ${cov} ms`);
    const map = await time(`#/uc/${big}/map`, "[data-map-step]");
    assert.ok(map < 1000, `the Map of ${big} took ${map} ms`);
    // Lanes collapse at a busy step.
    assert.ok(await t.page.getByRole("button", { name: /^Expand/ }).count() > 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a kept-open row offers Stop keeping open, not Reopen", { skip }, async () => {
  const { writeFile } = await import("node:fs/promises");
  const t = await startApp(browser, { setup: async (root, dir) => {
    const f = join(dir, "use-cases", "uc-pay-01.json");
    const uc = JSON.parse(await readFile(f, "utf8"));
    uc.decisions = { ...(uc.decisions || {}), "backout@review": { decision: "open", reason: "Ask the city first.", by: "owner" } };
    await writeFile(f, JSON.stringify(uc, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/coverage");
    const row = cand(t.page, "uc-pay-01", "backout@review");
    await row.getByText("Kept open").waitFor();
    assert.equal(await row.getByRole("button", { name: "Reopen" }).count(), 0);
    await row.getByRole("button", { name: "Stop keeping open" }).click();
    await t.page.getByRole("status").getByText(/no longer kept open/i).waitFor();
    assert.equal(((await readUc(t.dir, "uc-pay-01")).decisions || {})["backout@review"], undefined);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
