// The whole tutorial in a browser: every step of the four chapters, from an empty project to the full todo example,
// with the scripted Claude. Each do step is checked to start with Next off, then done with "Do this step for me",
// which works the explorer the way a learner does (the same clicks and typing). Quizzes try each answer until the
// coach says it is right. It fails when a change to the explorer breaks a step, so the tutorial cannot drift from
// the product. A second test checks the lock and the exact-text rule by hand.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { createTutorialServer } from "../src/product/tutorial.js";
import { CHAPTERS } from "../src/app/tutorial-script.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;
before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

/** True once the coach is idle on a loaded page and Next can be pressed (Do this step for me reloads the page). */
const NEXT_ON = () => {
  const b = document.querySelector(".ja-coach-foot .ja-btn-primary");
  return Boolean(b && !b.disabled && document.querySelector("aside.ja-coach")?.getAttribute("aria-busy") === "false");
};

/** A tutorial server in a temp folder, and a page on it. */
async function open() {
  const work = await mkdtemp(join(tmpdir(), "journeys-tutorial-e2e-"));
  const t = await createTutorialServer(work, { thinkMs: 300, pollMs: 200 });
  const server = createServer(t.handle);
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  const coach = p.locator("aside.ja-coach");
  await coach.locator(".ja-coach-h").waitFor();
  const close = async () => {
    await p.close();
    await new Promise((ok) => server.close(ok));
    await t.close();
    await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  return { p, coach, errs, close, next: coach.locator(".ja-coach-foot .ja-btn-primary"), title: () => coach.locator(".ja-coach-h").innerText() };
}

test("the tutorial plays from the first step to the last, and each step from its start", { skip, timeout: 600_000 }, async () => {
  const { p, coach, errs, close, next, title } = await open();
  const byTitle = new Map(CHAPTERS.flatMap((c) => c.steps).map((s) => [s.title, s]));
  const seen = [];
  const total = CHAPTERS.reduce((n, c) => n + c.steps.length, 0);
  try {
    for (let guard = 0; guard < 200; guard++) {
      const ready = coach.getByRole("button", { name: /^(Load the|Start from)/ });
      if (await ready.count()) { await ready.click(); await coach.locator(".ja-coach-ready").waitFor({ state: "detached", timeout: 15_000 }).catch(() => {}); await p.waitForTimeout(500); }
      const t = await title();
      seen.push(t);
      const st = [...byTitle.entries()].find(([k]) => typeof k === "string" && t.startsWith(k))?.[1];
      if (await coach.locator(".ja-quiz-choice").count()) {
        assert.equal(await next.isEnabled(), false, `${t}: Next is off before the answer`);
        const c = coach.locator(".ja-quiz-choice");
        for (let i = 0, k = await c.count(); i < k && !(await next.isEnabled()); i++) if (!(await c.nth(i).isDisabled())) await c.nth(i).click();
      }
      const doit = coach.getByRole("button", { name: "Do this step for me" });
      if (st && st.doIt) {
        assert.equal(await next.isEnabled(), false, `${t}: Next is off before the step is done`);
        await doit.click();
      }
      await p.waitForFunction(NEXT_ON, null, { timeout: 25_000 })
        .catch(async () => { throw new Error(`stuck at ${t}: ${(await coach.locator(".ja-coach-bad").allInnerTexts()).join(" ")}`); });
      if (seen.length === total) break;
      await next.click();
      await p.waitForFunction((old) => document.querySelector(".ja-coach-h")?.textContent !== old, t, { timeout: 5_000 });
    }
    const all = CHAPTERS.flatMap((c) => c.steps.map((s) => s.title)).filter((x) => typeof x === "string");
    assert.deepEqual(seen, all, "every step, in order");

    // Every step again, alone, from its saved start state, with the page opened somewhere else: what Back, Reset this
    // step, the chapter menu and a restart give. Do this step for me must still finish it.
    const post = (b) => p.evaluate(async (body) => (await fetch("/__tutorial__", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json(), b);
    const failed = [];
    for (const [ci, ch] of CHAPTERS.entries()) for (const [si, st] of ch.steps.entries()) {
      if (!st.doIt) continue;
      await post({ action: "progress", chapter: ci, step: si });
      const r = await post({ action: "restore", key: `${ch.id}-${st.id}` });
      if (!r.ok) { failed.push(`${st.id}: no snapshot of its start`); continue; }
      await p.evaluate(() => { location.hash = "#/history"; });
      await p.reload();
      await coach.locator(".ja-coach-h").waitFor();
      await p.waitForTimeout(800);
      const doit = coach.getByRole("button", { name: "Do this step for me" });
      if (await doit.count()) await doit.click();
      await p.waitForFunction(NEXT_ON, null, { timeout: 25_000 })
        .catch(async () => failed.push(`${st.id}: ${(await coach.locator(".ja-coach-bad").allInnerTexts()).join(" ")}`));
    }
    assert.deepEqual(failed, [], "every step can be done from its start");
    assert.deepEqual(errs, []);
  } finally { await close(); }
});

test("a step locks the rest of the explorer and waits for the exact text", { skip, timeout: 60_000 }, async () => {
  const { p, coach, errs, close, next, title } = await open();
  try {
    for (const want of ["Say who and what"]) {
      await next.click();
      await p.waitForFunction((w) => document.querySelector(".ja-coach-h")?.textContent === w, want, { timeout: 10_000 });
    }
    await p.waitForFunction(() => document.querySelector("aside.ja-coach")?.getAttribute("aria-busy") === "false");
    await p.locator("#ja-start-who").type("S");
    await p.waitForTimeout(400);
    assert.equal(await next.isEnabled(), false, "one letter does not finish the step");
    const hash = await p.evaluate(() => location.hash);
    await p.locator("nav.ja-rail a", { hasText: "Coverage" }).click({ force: true });
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => location.hash), hash, "the rail is locked");
    await p.locator("#ja-start-who").fill("Sam");
    await p.locator("input[placeholder^='A goal']").fill("Stay on top of what I’ve promised people.");
    await p.waitForTimeout(400);
    assert.equal(await next.isEnabled(), true, "the exact text (quotes and a final stop aside) finishes it");
    assert.equal(await title(), "Say who and what", "and nothing moves on by itself");
    await coach.getByRole("button", { name: "Reset this step" }).click();
    await p.waitForFunction(() => document.querySelector("#ja-start-who") && document.querySelector("#ja-start-who").value === "", null, { timeout: 10_000 });
    await coach.locator(".ja-coach-h").waitFor();
    assert.equal(await title(), "Say who and what");
    // Half done, then Do this step for me: it starts the step over and finishes it.
    await p.locator("#ja-start-who").type("Sx");
    await coach.getByRole("button", { name: "Do this step for me" }).click();
    await p.waitForFunction(NEXT_ON, null, { timeout: 20_000 });
    assert.equal(await p.locator("#ja-start-who").inputValue(), "Sam");
    assert.deepEqual(errs, []);
  } finally { await close(); }
});

test("Back shows the previous step done, Reset its start, and the menu fills in steps not visited", { skip, timeout: 120_000 }, async () => {
  const { p, coach, errs, close, next, title } = await open();
  const settle = async () => {
    await p.waitForTimeout(500);
    await p.waitForFunction(() => document.querySelector("aside.ja-coach")?.getAttribute("aria-busy") === "false", null, { timeout: 60_000 });
    await coach.locator(".ja-coach-h").waitFor();
    await p.waitForTimeout(500);
  };
  const hash = () => p.evaluate(() => location.hash);
  try {
    await coach.locator(".ja-coach-chapter").click();
    await coach.getByRole("button", { name: "Let the model ask" }).first().click();
    await settle();
    assert.equal(await title(), "Predict: an empty list", "the jump replays the steps before it");
    assert.equal(await next.isEnabled(), false, "a prediction waits for an answer");
    const resp = () => p.locator("main").getByText("The add sheet slides up with the keyboard.").count();
    await coach.getByRole("button", { name: "Back" }).click();
    await settle();
    assert.equal(await title(), "What the app does back");
    assert.equal(await resp(), 1, "Back opens the previous step's end state");
    assert.equal(await next.isEnabled(), true);
    await coach.getByRole("button", { name: "Reset this step" }).click();
    await settle();
    assert.equal(await title(), "What the app does back");
    assert.equal(await resp(), 0, "Reset goes back to the step's start");
    assert.equal(await next.isEnabled(), false);
    await coach.getByRole("button", { name: "Do this step for me" }).click();
    await settle();
    assert.equal(await next.isEnabled(), true, "Do this step for me reaches its end state");
    assert.equal(await coach.locator(".ja-coach-ready").count(), 0, "no banner asks to start again");
    assert.deepEqual(errs, []);
  } finally { await close(); }
});
