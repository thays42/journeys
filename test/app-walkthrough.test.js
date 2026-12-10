// Browser tests for the Walkthrough tab and the player (src/app/walkthrough.js, src/app/player.js).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";
import { dwellFor, DWELL } from "../src/app/player.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const steps = (page) => page.getByRole("region", { name: "Steps" });
const scenarioSwitch = (page) => page.getByRole("group", { name: "Scenario" });
const current = (page) => steps(page).locator('[aria-current="step"]');

/** A preview page for "Zone map" that records each message and declares the states it draws. */
const PREVIEW = (states) => `<!doctype html><meta charset="utf-8"><body><h1 id="t">Zone map</h1>
<script type="module">
import { onJourneyStep } from "/src/screen-client.js";
window.got = [];
onJourneyStep((m) => { window.got.push(m); document.getElementById("t").textContent = m.screen + " / " + (m.screenState || "default"); },
  { states: ${JSON.stringify(states)} });
</script>`;

async function withPreview(root, dir, states) {
  await mkdir(join(root, "screens"));
  await writeFile(join(root, "screens", "zone.html"), PREVIEW(states));
  const p = JSON.parse(await readFile(join(dir, "project.json"), "utf8"));
  p.screens["Zone map"].preview = "../screens/zone.html";
  await writeFile(join(dir, "project.json"), JSON.stringify(p, null, 1));
}

test("choosing scenario 2a shows its steps and marks where it leaves and rejoins the main scenario", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    const sw = scenarioSwitch(t.page);
    await sw.getByRole("button", { name: /^Main/ }).waitFor();
    assert.equal(await sw.getByRole("button", { name: /^Main/ }).getAttribute("aria-pressed"), "true");
    // Main: six steps, numbered 1 to 6, ending with the use case's outcome.
    assert.match(await steps(t.page).innerText(), /1[\s\S]*Open the app[\s\S]*6[\s\S]*Start the session/);
    assert.match(await steps(t.page).innerText(), /Outcome[\s\S]*countdown/);
    // 2a: the zone number is not found, retry.
    await sw.getByRole("button", { name: /^2a / }).click();
    await t.page.waitForURL(/\?s=not-found/);
    await steps(t.page).getByText(/Leaves main at step 2/).waitFor();
    const text = await steps(t.page).innerText();
    assert.match(text, /Leaves main at step 2[\s\S]*2a\.1[\s\S]*Type the number[\s\S]*Rejoins main at step 2[\s\S]*Pick the zone/);
    assert.doesNotMatch(text.split("Leaves main")[0], /Pick the zone/, "step 2 itself is replaced before the extension");
    assert.match(await t.page.getByText(/Main scenario with 2a/).innerText(), /leaves at step 2, rejoins at step 2/);
    // An extension that ends: the end says so.
    await sw.getByRole("button", { name: /^2c / }).click();
    await steps(t.page).getByText(/Ends · failure/).waitFor();
    assert.match(await steps(t.page).innerText(), /Ends · failure[\s\S]*No session/);
    // A product-wide extension is a scenario too.
    assert.equal(await sw.getByRole("button", { name: /^\*signed-out/ }).count(), 1);
    // The "Why this use case" panel.
    const why = t.page.getByRole("region", { name: "Why this use case" });
    assert.match(await why.innerText(), /Dana has just parked[\s\S]*countdown[\s\S]*Park without a ticket/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("arrow keys step through the scenario; Play advances steps; with reduced motion nothing animates", { skip }, async () => {
  const t = await startApp(browser, { page: { reducedMotion: "reduce" } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    await current(t.page).waitFor();
    assert.match(await current(t.page).innerText(), /^1\b/);
    await t.page.keyboard.press("ArrowRight");
    await t.page.waitForFunction(() => /^2\b/.test(document.querySelector('[aria-current="step"]').innerText));
    await t.page.keyboard.press("ArrowLeft");
    await t.page.waitForFunction(() => /^1\b/.test(document.querySelector('[aria-current="step"]').innerText));
    // Space plays the scenario: steps advance on their own.
    await t.page.keyboard.press(" ");
    await t.page.getByRole("button", { name: /^Pause/ }).waitFor();
    await t.page.waitForFunction(() => /^2\b/.test(document.querySelector('[aria-current="step"]').innerText), null, { timeout: 6000 });
    // Reduced motion: the screen does not fade or slide in, and no tap marker animates.
    const motion = await t.page.evaluate(() => {
      const layer = document.querySelector(".ja-device .ja-layer");
      return { opacity: layer.style.opacity || "1", transform: layer.style.transform || "none", reduced: document.querySelector(".ja-stage").dataset.motion };
    });
    assert.deepEqual(motion, { opacity: "1", transform: "none", reduced: "reduced" });
    await t.page.keyboard.press(" ");
    await t.page.getByRole("button", { name: /^Play/ }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("choosing another scenario while playing stops the player, and Play then plays the new one", { skip }, async () => {
  const t = await startApp(browser, { page: { reducedMotion: "reduce" } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    await current(t.page).waitFor();
    await t.page.getByRole("button", { name: /^Play/ }).click();
    await t.page.getByRole("button", { name: /^Pause/ }).waitFor();
    await scenarioSwitch(t.page).getByRole("button", { name: /^2a / }).click();
    await t.page.waitForURL(/\?s=not-found/);
    await t.page.getByRole("button", { name: /^Play/ }).waitFor();
    // The player is stopped too: the step does not move on its own.
    const first = await current(t.page).innerText();
    await t.page.waitForTimeout(2500);
    assert.equal(await current(t.page).innerText(), first);
    await t.page.getByRole("button", { name: /^Play/ }).click();
    await t.page.getByRole("button", { name: /^Pause/ }).waitFor();
    await t.page.waitForFunction((f) => document.querySelector('[aria-current="step"]').innerText !== f, first, { timeout: 6000 });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a preview that focuses its own field does not take the walkthrough keys", { skip }, async () => {
  const FOCUSING = `<!doctype html><meta charset="utf-8"><body><input id="f" aria-label="Field">
<script type="module">
import { onJourneyStep } from "/src/screen-client.js";
onJourneyStep(() => { document.getElementById("f").focus(); });
</script>`;
  const t = await startApp(browser, { page: { reducedMotion: "reduce" }, setup: async (root, dir) => {
    await withPreview(root, dir, []);
    await writeFile(join(root, "screens", "zone.html"), FOCUSING);
  } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    await current(t.page).waitFor();
    await t.page.locator(".ja-device iframe").first().waitFor();
    await t.page.waitForTimeout(500);
    for (const n of [2, 3]) {
      await t.page.keyboard.press("ArrowRight");
      await t.page.waitForFunction((k) => new RegExp(`^${k}\\b`).test(document.querySelector('[aria-current="step"]').innerText), n, { timeout: 3000 });
      await t.page.waitForTimeout(400);
    }
    assert.notEqual(await t.page.evaluate(() => document.activeElement && document.activeElement.tagName), "IFRAME");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a deeply nested step number fits its column and does not run into the step text", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    const f = join(dir, "use-cases", "uc-park-01.json");
    const uc = JSON.parse(await readFile(f, "utf8"));
    uc.extensions.push({ id: "deep1", at: "nf1", when: "Deeper.", steps: [{ id: "d1", action: "One.", screen: "Zone map" }], end: { rejoin: "next" } });
    uc.extensions.push({ id: "deep2", at: "d1", when: "Deeper still.", steps: [{ id: "d2", actor: "dana", action: "Two. " + "A long action that fills the whole column of the step list and wraps. ".repeat(3), screen: "Zone map" }], end: { rejoin: "next" } });
    await writeFile(f, JSON.stringify(uc, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough?s=deep2");
    await steps(t.page).getByText(/Two\./).waitFor();
    const fit = await t.page.locator(".ja-wstep-n").evaluateAll((ns) => ns.map((n) => ({ text: n.textContent, over: n.scrollWidth > n.clientWidth })));
    assert.ok(fit.some((x) => x.text.length >= 8), JSON.stringify(fit));
    assert.deepEqual(fit.filter((x) => x.over), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("the preview receives screenState with each step, and a state it does not draw is marked", { skip }, async () => {
  const t = await startApp(browser, { setup: (root, dir) => withPreview(root, dir, ["nearby"]) });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough?s=not-found");
    await current(t.page).waitFor();
    const frame = () => t.page.frames().find((f) => f.url().includes("/screens/zone.html"));
    await t.page.waitForFunction(() => document.querySelector(".ja-device iframe"));
    await t.page.waitForTimeout(300);
    assert.ok(frame(), "the stage loads the preview");
    // Step 2a.1 acts on the map and leaves it showing "not found".
    await steps(t.page).getByRole("button", { name: /2a\.1/ }).click();
    await t.page.waitForFunction(() => {
      const f = document.querySelector(".ja-device iframe");
      const got = f && f.contentWindow.got;
      return got && got.some((m) => m.screenState === "not-found");
    }, null, { timeout: 5000 });
    const got = await frame().evaluate(() => window.got);
    const last = got[got.length - 1];
    assert.equal(last.type, "journeys:step");
    assert.equal(last.screen, "Zone map");
    assert.equal(last.screenState, "not-found");
    assert.equal(last.useCase, "uc-park-01");
    assert.equal(last.step, "2a.1");
    // The preview said it draws only "nearby": the stage says this state is not drawn.
    await t.page.getByText(/Not drawn by the preview: Zone number not found/).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

const DRAFT = {
  id: "d-lost", created: "2026-12-10T10:00:00Z", summary: "The phone dies while paying",
  groups: [{ label: "Extension lost-phone", ops: [{ op: "add", file: "use-cases/uc-park-01.json", path: "/extensions/-", value: {
    id: "lost-phone", at: "pay", when: "The phone dies while paying.",
    steps: [{ id: "lp1", action: "The screen goes dark.", response: "Nothing is charged; no session starts.", screen: "Pay sheet" }],
    end: { outcome: "failure", text: "No session." },
  } }] }],
};

test("a draft scenario shows in blue with Accept, Revise and Reject; Accept goes through /__draft__", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await mkdir(join(dir, "drafts", "d-lost"), { recursive: true });
    await writeFile(join(dir, "drafts", "d-lost", "draft.json"), JSON.stringify(DRAFT, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    const btn = scenarioSwitch(t.page).getByRole("button", { name: /^Draft 5a The phone dies while paying/ });
    await btn.waitFor();
    assert.match(await btn.getAttribute("class"), /ja-scn-draft/);
    await btn.click();
    const box = t.page.getByRole("group", { name: "Claude's draft" });
    await box.getByText("Claude's draft · not in the spec yet").waitFor();
    assert.match(await steps(t.page).innerText(), /Leaves main at step 5[\s\S]*The screen goes dark[\s\S]*Ends · failure[\s\S]*No session/);
    await box.getByRole("button", { name: "Revise" }).waitFor();
    await box.getByRole("button", { name: "Reject" }).waitFor();
    const posts = [];
    t.page.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/__draft__")) posts.push(JSON.parse(r.postData())); });
    await box.getByRole("button", { name: /^Accept/ }).click();
    // The confirmation says what accepting writes, then Accept applies it.
    const confirm = t.page.getByRole("group", { name: "Accept this draft" });
    await confirm.getByText(/use-cases\/uc-park-01\.json/).waitFor();
    await confirm.getByRole("button", { name: /^Accept/ }).click();
    await t.page.getByRole("status").getByText(/Accepted/).waitFor();
    assert.deepEqual(posts.map((p) => [p.action, p.id]), [["preview", "d-lost"], ["accept", "d-lost"]]);
    const doc = JSON.parse(await readFile(join(t.dir, "use-cases", "uc-park-01.json"), "utf8"));
    assert.ok(doc.extensions.some((e) => e.id === "lost-phone"));
    // Accepted: the scenario is now an extension in the spec, chosen as before.
    await scenarioSwitch(t.page).getByRole("button", { name: /^5a The phone dies/ }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a use case with no screens shows a text walkthrough and no stage", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await writeFile(join(dir, "use-cases", "uc-sketch-01.json"), JSON.stringify({
      id: "uc-sketch-01", title: "Find a free street", goal: "legal", trigger: "Dana is driving to town.", outcome: "Dana parks on a free street.",
      steps: [
        { id: "ask", action: "Ask where parking is free now.", response: "The free streets nearby are listed." },
        { id: "go", action: "Drive to the nearest one.", response: "Dana parks." },
      ],
      extensions: [{ id: "none", at: "ask", when: "Nothing is free nearby.", steps: [{ id: "n1", action: "Widen the search.", response: "Streets further away are listed." }], end: { rejoin: "next" } }],
    }, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/uc/uc-sketch-01/walkthrough");
    await t.page.getByRole("heading", { name: "Text walkthrough" }).waitFor();
    assert.equal(await t.page.locator(".ja-stage").count(), 0);
    assert.equal(await t.page.locator("iframe").count(), 0);
    const card = t.page.getByRole("region", { name: "Current step" });
    assert.match(await card.innerText(), /Step 1 of 2[\s\S]*Ask where parking is free now[\s\S]*free streets nearby/);
    await t.page.keyboard.press("ArrowRight");
    await card.getByText("Drive to the nearest one.").waitFor();
    await scenarioSwitch(t.page).getByRole("button", { name: /^1a / }).click();
    await steps(t.page).getByText(/Leaves main/).waitFor();
    assert.match(await steps(t.page).innerText(), /Leaves main at step 1[\s\S]*Widen the search[\s\S]*Rejoins main at step 2[\s\S]*Drive/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a step with views offers a viewer switch that shows that viewer's screen", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    const file = join(dir, "use-cases", "uc-park-01.json");
    const doc = JSON.parse(await readFile(file, "utf8"));
    doc.steps.find((s) => s.id === "started").views = [{ viewer: "officer", surface: "handheld", screen: "Handheld" }];
    await writeFile(file, JSON.stringify(doc, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    await steps(t.page).getByRole("button", { name: /Start the session/ }).click();
    const viewer = t.page.getByRole("group", { name: "Viewer" });
    await viewer.waitFor();
    assert.equal(await viewer.getByRole("button", { name: /^Dana/ }).getAttribute("aria-pressed"), "true");
    await t.page.locator(".ja-stage-caption").getByText("Session", { exact: true }).waitFor();
    await viewer.getByRole("button", { name: /^Omar/ }).click();
    await t.page.locator(".ja-stage-caption").getByText("Handheld", { exact: true }).waitFor();
    // Other steps have no views: no switch.
    await t.page.keyboard.press("ArrowLeft");
    await viewer.waitFor({ state: "detached" });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("dwellFor: one short pause per step boundary, none after a step that ends on a hold, a still pause without beats", () => {
  assert.equal(dwellFor({ beats: [{ hold: 400 }, { tap: "save" }] }), DWELL.beats);
  assert.equal(dwellFor({ beats: [{ hold: 400 }, { tap: "save" }, { hold: 300 }] }), 0);
  assert.equal(dwellFor({ beats: [{ hold: 400 }, { tap: "save" }, { hold: 0, label: "x" }] }), 0);
  assert.equal(dwellFor({}), DWELL.still);
  assert.equal(dwellFor({ beats: [] }), DWELL.still);
  assert.ok(DWELL.beats <= 400 && DWELL.beats > 0);
});

test("Space on a focused button presses that button and does not toggle the player", { skip }, async () => {
  const t = await startApp(browser, { page: { reducedMotion: "reduce" } });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/walkthrough");
    const sw = scenarioSwitch(t.page);
    const chip = sw.getByRole("button", { name: /^2a / });
    await chip.waitFor();
    await chip.focus();
    await t.page.keyboard.press(" ");
    await t.page.waitForURL(/\?s=not-found/);
    assert.equal(await t.page.getByRole("button", { name: "Pause" }).count(), 0, "the player did not start");
    // Space on Next steps once; the player stays paused.
    await steps(t.page).getByText(/Leaves main at step 2/).waitFor();
    await current(t.page).waitFor();
    const first = await current(t.page).innerText();
    const next = t.page.getByRole("button", { name: /^Next/ });
    await next.focus();
    await t.page.keyboard.press(" ");
    await t.page.waitForFunction((f) => document.querySelector('[aria-current="step"]').innerText !== f, first);
    assert.equal(await t.page.getByRole("button", { name: "Pause" }).count(), 0);
    // With the focus on the page itself, Space still plays.
    await t.page.evaluate(() => document.activeElement.blur());
    await t.page.keyboard.press(" ");
    await t.page.getByRole("button", { name: /^Pause/ }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
