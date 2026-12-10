// Drift check: walk journeys on the running app with Playwright and report what no longer matches.
// Node only. Playwright is passed in (see loadPlaywright), so journeys keeps no dependencies.
//
// Each journey runs in a fresh page. A failed action (goto, click, wrong screen) stops that journey:
// the app is no longer where the journey says, so later steps are "not reached". A failed check is
// recorded and the walk goes on.
//
// A walk that captures a run is paced like an exported spec: each tap, typed character and step end waits
// for its time in the step's beats (see src/e2e.js), so the video of a step lasts as long as the mock step.

import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { mkdir, rename } from "node:fs/promises";
import { planJourney, routeRegex, DEFAULT_ANCHOR_ATTR } from "./e2e.js";
import { journeyHash } from "./model.js";
import { screenAtBeats } from "./beats.js";
import { runId, RUNS_DIR } from "./runs.js";

/**
 * Find Playwright from the given folders (default: the current one), then from this package or global paths.
 * dirs: a folder or a list of folders, tried in order. Returns null if absent.
 */
export function loadPlaywright(dirs = process.cwd()) {
  for (const from of [...[].concat(dirs).filter(Boolean).map((d) => join(d, "noop.js")), import.meta.url]) {
    for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
      try { const pw = createRequire(from)(name); if (pw && pw.chromium) return pw; } catch { /* next */ }
    }
  }
  return null;
}

const describe = (c) => c.visible !== undefined ? `text "${c.visible}" visible${c.in ? ` in ${c.in}` : ""}`
  : c.hidden !== undefined ? `text "${c.hidden}" hidden${c.in ? ` in ${c.in}` : ""}`
  : c.anchor !== undefined ? `anchor "${c.anchor}" visible`
  : c.url !== undefined ? `URL matches ${c.url}` : `note: ${c.note}`;

/**
 * Walk journeys. opts: { playwright, url, anchorAttr, ids, timeout, headed, includeWanted, capture, pace }.
 * capture: { base, at, git } to save screenshots and video as a run in <base>/runs/ (see src/runs.js).
 * Then the return value also has .run, the run record to save with saveRun().
 * A capturing walk runs at the mock's pace unless pace is false or JOURNEYS_PACE=0; without capture it never does.
 * Returns [{ id, title, result, steps: [{ n, title, screen, problems: [{ kind, message, anchor?, screen? }], reached }], skipped? }].
 * A problem with an anchor names the screen current at that point of the step, which a screen beat may have changed.
 * result: "ok", "drift", "skipped" (wanted or no screens), or "gap" (walked up to a missing screen, no drift before it).
 */
export async function drift(doc, opts) {
  const { playwright, url, anchorAttr = DEFAULT_ANCHOR_ATTR, timeout = 3000, headed = false, includeWanted = false } = opts;
  if (!url) throw new Error("No app URL. Pass --url or set app.url in project.json.");
  const ids = opts.ids && opts.ids.length ? opts.ids : doc.journeys.map((j) => j.id);
  const browser = await playwright.chromium.launch({ headless: !headed });
  const out = [];
  const cap = opts.capture ? { ...opts.capture, id: runId(opts.capture.at || new Date(), "drift") } : null;
  if (cap) cap.dir = join(cap.base, RUNS_DIR, cap.id);
  const pace = !!cap && opts.pace !== false && process.env.JOURNEYS_PACE !== "0";
  try {
    for (const id of ids) {
      const plan = planJourney(doc, id);
      if (plan.status === "wanted" && !includeWanted) { out.push({ id, title: plan.title, result: "skipped", skipped: "wanted", steps: [] }); continue; }
      if (!plan.steps.some((s) => s.ops.some((o) => o.op === "goto"))) { out.push({ id, title: plan.title, result: "skipped", skipped: "no on-screen steps", steps: [] }); continue; }
      out.push(await walk(browser, plan, { url, anchorAttr, timeout, cap, pace, journey: doc.journeys.find((x) => x.id === id) }));
    }
  } finally { await browser.close(); }
  if (cap) {
    const at = (opts.capture.at || new Date()).toISOString();
    out.run = { id: cap.id, source: "drift", at, commit: (cap.git || {}).commit || null, branch: (cap.git || {}).branch || null, app: url, journeys: {} };
    for (const r of out) {
      if (r.result === "skipped") continue;
      const j = doc.journeys.find((x) => x.id === r.id);
      out.run.journeys[r.id] = { status: r.result === "ok" ? "passed" : "failed", hash: journeyHash(j), duration: r.duration, video: r.video || null, paced: pace,
        error: r.result === "ok" ? null : (r.steps.flatMap((s) => s.problems)[0] || {}).message || null,
        steps: r.steps.map((s) => ({ n: s.n, key: s.key, status: !s.reached ? "not run" : s.problems.length ? "failed" : "passed",
          error: s.problems[0] ? s.problems[0].message : null, startShot: s.startShot || null, shot: s.shot || null, beats: s.beats || {}, boxes: s.boxes || {}, taps: s.taps || {}, start: s.start ?? null, end: s.end ?? null })) };
    }
  }
  return out;
}

const posix = (p) => p.split(sep).join("/");

// These two run in the app's page. Storage is written before the app's own scripts and once per tab, so a
// later reload or navigation keeps what the app saved. Settle resolves when the finite animations now running
// have ended, or after ms: a screenshot with animations disabled ends them, so a paced walk lets them play first.
const writeStorage = (data) => {
  try {
    if (window !== window.top || sessionStorage.getItem("journeys:start")) return;
    sessionStorage.setItem("journeys:start", "1");
    for (const k of Object.keys(data)) localStorage.setItem(k, data[k]);
  } catch { /* a page with no storage, such as about:blank */ }
};
const animationsEnd = (ms) => Promise.race([
  new Promise((done) => setTimeout(done, ms)),
  new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const finite = document.getAnimations().filter((a) => a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
    Promise.all(finite.map((a) => a.finished.catch(() => {}))).then(done);
  }))),
]);

async function walk(browser, plan, { url, anchorAttr, timeout, cap, pace, journey }) {
  const jdir = cap ? join(cap.dir, plan.id) : null;
  if (jdir) await mkdir(jdir, { recursive: true });
  const vp = plan.viewport ? { width: plan.viewport.width, height: plan.viewport.height } : null;
  // The surface's color scheme, stated even when light, so the walk does not depend on the machine's.
  const context = await browser.newContext({ ...(vp ? { viewport: vp } : {}), colorScheme: plan.colorScheme === "dark" ? "dark" : "light", ...(jdir ? { recordVideo: { dir: jdir, ...(vp ? { size: vp } : {}) } } : {}) });
  const page = await context.newPage();
  const t0 = Date.now();   // the video starts with the page
  const shoot = async (name) => {
    if (!jdir) return null;
    const file = join(jdir, name);
    try { await page.screenshot({ path: file, animations: "disabled" }); return posix(relative(cap.base, file)); } catch { return null; }
  };
  page.setDefaultTimeout(timeout);
  // The step's clock (ms since the epoch; 0 until the step has arrived on its screen) and waits against it.
  let clock = 0;
  const at = async (ms) => { const left = clock + ms - Date.now(); if (pace && clock && left > 0) await new Promise((done) => setTimeout(done, left)); };
  const settle = async (until) => { const left = clock + until - Date.now(); if (pace && clock && left > 0) await page.evaluate(animationsEnd, left).catch(() => {}); };
  const loc = (name) => page.locator(`[${anchorAttr}="${name.replace(/(["\\])/g, "\\$1")}"]`).first();
  const steps = [];
  let stopped = null, hitGap = false, videoPath = null;
  try {
    for (const s of plan.steps) {
      const st = { n: s.n, title: s.title, screen: s.screen, key: s.key, problems: [], reached: !stopped, beats: {}, boxes: {}, taps: {} };
      steps.push(st);
      if (stopped) continue;
      const began = Date.now();
      clock = 0;
      const fail = (kind, message, extra = {}) => st.problems.push({ kind, message, ...extra });
      // The screen current at each beat (a screen beat changes it within the step), and the one the step ends on.
      const current = screenAtBeats(journey && journey.steps[s.n - 1] && journey.steps[s.n - 1].beats, s.screen);
      const endScreen = current.length ? current[current.length - 1] : s.screen;
      const first = s.ops.find((o) => o.at !== undefined);
      const arrived = async () => {
        if (clock) return;
        clock = Date.now();
        if (jdir && s.kind !== "gap" && s.kind !== "background") { await settle(first ? first.at : s.total); st.startShot = await shoot(`s${s.n}.start.png`); }
      };
      // The mock shows the tap marker over the beat, then the app reacts: wait for the beat's end, then click.
      const tapped = async (o, click) => { await at(o.at + o.ms); st.taps[o.beat] = Date.now() - t0; await click(); };
      for (const o of s.ops) {
        if (!(o.op === "viewport" || o.op === "goto" || o.op === "url")) await arrived();
        try {
          if (o.op === "viewport") { await page.setViewportSize({ width: o.width, height: o.height }); if (o.colorScheme) await page.emulateMedia({ colorScheme: o.colorScheme }); }
          else if (o.op === "gap") { hitGap = true; stopped = `screen "${o.screen}" is missing`; fail("gap", `screen "${o.screen}" is not built; walk stops here`); break; }
          else if (o.op === "goto") {
            if (o.storage) await page.addInitScript(writeStorage, o.storage);
            const target = new URL(o.path.replace(/^\//, ""), url.endsWith("/") ? url : url + "/").href;
            const res = await page.goto(target, { waitUntil: "load" });
            if (res && res.status() >= 400) { stopped = "goto failed"; fail("screen", `${o.screen}: ${target} returned ${res.status()}`); break; }
          }
          else if (o.op === "url") {
            try { await page.waitForURL(routeRegex(o.route), { timeout }); }
            catch { stopped = "wrong screen"; fail("screen", `expected screen ${o.screen} (${o.route}), at ${new URL(page.url()).pathname}`); break; }
          }
          else if (o.op === "click") {
            await at(o.at);
            const el = loc(o.anchor);
            try { await el.waitFor({ state: "visible", timeout }); }
            catch {
              const on = current[o.beat] || s.screen;
              stopped = `anchor "${o.anchor}" not found`; fail("anchor", `anchor "${o.anchor}" not found${on ? ` on ${on}` : ""}`, { anchor: o.anchor, screen: on }); break;
            }
            const box = jdir ? await el.boundingBox().catch(() => null) : null;
            if (box) st.boxes[o.beat] = [box.x, box.y, box.width, box.height];
            await tapped(o, () => el.click());
          }
          else if (o.op === "clickAt") {
            await at(o.at);
            if (jdir) st.boxes[o.beat] = [o.x, o.y, 0, 0];
            await tapped(o, () => page.mouse.click(o.x, o.y));
          }
          else if (o.op === "type") {
            if (!pace || !o.delay) { await at(o.at); await page.keyboard.type(o.text); }
            else for (const [i, ch] of Array.from(o.text).entries()) { await at(o.at + o.delay * (i + 1)); await page.keyboard.type(ch); }
          }
          if (o.beat !== undefined && (o.op === "click" || o.op === "clickAt" || o.op === "type")) {
            if (o.op !== "type") await settle(o.until);
            st.beats[o.beat] = await shoot(`s${s.n}.b${o.beat}.png`);
          }
          else if (o.op === "check") {
            const c = o.check;
            if (c.note !== undefined) continue;
            const scope = c.in ? loc(c.in) : page;
            if (c.in) {
              try { await loc(c.in).waitFor({ state: "visible", timeout }); }
              catch { fail("anchor", `anchor "${c.in}" not found${endScreen ? ` on ${endScreen}` : ""} (check: ${describe(c)})`, { anchor: c.in, screen: endScreen }); continue; }
            }
            try {
              if (c.visible !== undefined) await scope.getByText(c.visible).first().waitFor({ state: "visible", timeout });
              else if (c.hidden !== undefined) await scope.getByText(c.hidden).first().waitFor({ state: "hidden", timeout });
              else if (c.anchor !== undefined) await loc(c.anchor).waitFor({ state: "visible", timeout });
              else if (c.url !== undefined) await page.waitForURL(routeRegex(c.url), { timeout });
            } catch {
              if (c.anchor !== undefined) fail("anchor", `anchor "${c.anchor}" not found${endScreen ? ` on ${endScreen}` : ""}`, { anchor: c.anchor, screen: endScreen });
              else fail("check", `check failed: ${describe(c)}${c.url !== undefined ? ` (at ${new URL(page.url()).pathname})` : ""}`);
            }
          }
        } catch (e) {
          stopped = "error"; fail("error", String(e && e.message || e).split("\n")[0]); break;
        }
      }
      // A step that stopped ends there; one that did not lasts as long as it does in the mock.
      if (!stopped) { await arrived(); await at(s.total); }
      st.start = (clock || began) - t0;
      st.end = Date.now() - t0;
      st.shot = await shoot(`s${s.n}.png`);
    }
  } finally {
    const video = page.video();
    await context.close();
    if (video && jdir) {
      try { await rename(await video.path(), join(jdir, "video.webm")); videoPath = posix(relative(cap.base, join(jdir, "video.webm"))); } catch { /* no video */ }
    }
  }
  const problems = steps.flatMap((s) => s.problems.filter((p) => p.kind !== "gap"));
  return { id: plan.id, title: plan.title, result: problems.length ? "drift" : hitGap ? "gap" : "ok", steps, duration: Date.now() - t0, video: videoPath };
}

/** Plain-text report lines. */
export function driftReport(results) {
  const lines = [];
  const w = Math.max(4, ...results.map((r) => r.id.length));
  for (const r of results) {
    const head = r.result === "skipped" ? `skipped (${r.skipped})` : r.result === "ok" ? `ok (${r.steps.length} steps)`
      : r.result === "gap" ? "ok up to a missing screen" : "DRIFT";
    lines.push(`${r.id.padEnd(w)}  ${head.padEnd(26)} ${r.title}`);
    for (const s of r.steps) {
      for (const p of s.problems) lines.push(`${"".padEnd(w)}    step ${s.n}: ${p.message}`);
    }
    const notReached = r.steps.filter((s) => !s.reached).map((s) => s.n);
    if (notReached.length && r.result === "drift") lines.push(`${"".padEnd(w)}    not reached: step${notReached.length > 1 ? "s" : ""} ${notReached.join(", ")}`);
  }
  const missing = {};
  for (const r of results) for (const s of r.steps) for (const p of s.problems) if (p.anchor) (missing[p.screen || s.screen || "(no screen)"] ||= new Set()).add(p.anchor);
  if (Object.keys(missing).length) {
    lines.push("", "Anchors not found, by screen:");
    for (const [scr, set] of Object.entries(missing)) lines.push(`  ${scr}: ${[...set].join(", ")}`);
  }
  const n = (k) => results.filter((r) => r.result === k).length;
  lines.push("", `${results.length} use case${results.length === 1 ? "" : "s"}: ${n("ok") + n("gap")} ok, ${n("drift")} drift, ${n("skipped")} skipped.`);
  return lines;
}
