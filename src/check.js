// Check mock previews headlessly: load each step's preview the way the explorer does and report
// pages that fail to load or throw, console errors and warnings, and taps whose anchor is not there.
//
// planCheck() and anchorProblem() need no browser. check() drives Chromium through Playwright,
// which is passed in (see loadPlaywright in src/drift.js), so journeys keeps no dependencies.
//
// The fold is src/beats.js, the same one the explorer plays, so a moment here is a moment there.

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { compile, screenAtBeats } from "./beats.js";
import { buildModel, colorSchemeOf, frameOf } from "./model.js";

/** Height of the explorer's on-screen keyboard in px. Keep in step with KB_H in src/app/player.js. */
export const KB_H = 300;

/** Path of the page that stands in for the explorer: it holds the preview iframe and collects its messages. */
export const HOST_PATH = "/__journeys_check__";

const HOST_PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>journeys check</title><link rel="icon" href="data:,">
<style>html, body { margin: 0; overflow: hidden; } iframe { border: 0; display: block; }</style></head><body><script>
window.__je = { anchors: null, errors: [] };
addEventListener("message", (e) => {
  const d = e.data;
  if (!d) return;
  if (d.type === "journeys:anchors" && d.anchors) window.__je.anchors = d.anchors;
  if (d.type === "journeys:error") window.__je.errors.push(String(d.message));
});
</script></body></html>`;

/**
 * What to check, with no browser involved. doc must pass validate().
 * One entry per step per frame (a surface with a viewport) the step applies to, in journey, frame, step order:
 * { journey, title, step, frame, viewport, colorScheme (the frame's surface colorScheme, light by default), screen (the step's own), moments }.
 * A moment is a point in the step's timeline where the state can change: the start, the start of every beat
 * (which is the end of the one before) and the end. Moments at the same time are one moment.
 * { t, beat (1-based: the first beat that starts at t, or the last beat at the end; 0 when the step has no beats), end, screen, preview (URL as written, or null when the
 *   screen at this moment has none), message (what the explorer sends), taps: [{ beat, anchor, screen }] }.
 * The message has the journey's start when it has one, and the frame's color scheme as chrome.theme.
 * taps are the named taps that start at this moment; screen is the screen current at that beat.
 */
export function planCheck(doc, { ids = [] } = {}) {
  const model = buildModel(doc);
  const out = [];
  for (const j of model.journeys) {
    if (ids.length && !ids.includes(j.id)) continue;
    for (const frame of j.frames) {
      const vp = doc.surfaces[frame].viewport;
      const theme = colorSchemeOf(doc, frame);
      for (const s of j.steps) {
        if (!s.frames.includes(frame)) continue;
        const start = s.screen ? s.screen.name : null;
        const tl = compile(s.beats, s.state || {}, start);
        const current = screenAtBeats(s.beats, start);
        const times = [...new Set([0, ...tl.segments.map((g) => g.start), tl.total])];
        const moments = times.map((t) => {
          const f = tl.at(t);
          const screen = f.screen && doc.screens[f.screen] ? f.screen : null;
          const scr = screen ? doc.screens[screen] : null;
          // A use case's step (product model, through legacyDoc) has an id and a screen state: the step's own,
          // or where it ends once its last screen beat has passed.
          const product = s.id !== undefined ? { useCase: j.id, stepId: s.id, screenState: screenStateAt(s, t, tl) } : {};
          return {
            t, beat: (tl.segments.find((g) => g.start === t) || { i: f.beat }).i + 1, end: t === tl.total, screen,
            preview: scr && scr.status !== "missing" && scr.preview ? scr.preview : null,
            message: { type: "journeys:step", journey: j.id, step: s.n, ...product, screen: screen || undefined, state: f.state, ext: s.ext || {},
              ...(doc.fixtures ? { fixtures: doc.fixtures } : {}), ...(j.start ? { start: j.start } : {}),
              chrome: { keyboard: vp.width < 600 ? Math.round(KB_H * f.keyboard) : 0, theme } },
            taps: tl.segments.filter((g) => g.verb === "tap" && g.start === t && typeof g.beat.tap === "string")
              .map((g) => ({ beat: g.i + 1, anchor: g.beat.tap, screen: current[g.i] })),
          };
        });
        out.push({ journey: j.id, title: j.title, step: s.n, frame, viewport: { width: vp.width, height: vp.height }, colorScheme: theme, screen: start, moments });
      }
    }
  }
  return out;
}

/** The screen state shown at time t of a step: ends.screenState once its last screen beat has started, else its own. */
function screenStateAt(s, t, tl) {
  const en = s.ends || {};
  const last = tl.segments.filter((g) => g.verb === "screen").pop();
  const state = en.screen && last && last.beat.screen === en.screen && t >= last.start ? en.screenState : s.screenState;
  return state ?? undefined;
}

const slug = (s) => String(s).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "screen";

/**
 * One entry per reached screen state ([{ screen, state }], from reachedStates in src/product/legacy.js), shaped as
 * planCheck's: a single end moment that loads the screen's preview in that state, so check --shots loads each
 * reached state once. journey is "states", step "<screen>:<state>"; shotName is "<screen>-<state>-<frame>.png".
 * The frame is the screen's surface's; a state of a screen with no preview or no frame is left out.
 */
export function planStates(doc, reached) {
  const frames = Object.keys(doc.surfaces).filter((id) => doc.surfaces[id].viewport);
  const out = [];
  for (const { screen, state } of reached) {
    const scr = doc.screens[screen];
    if (!scr || scr.status === "missing" || !scr.preview) continue;
    const frame = (scr.surface && frameOf(doc, scr.surface)) || (frames.length === 1 ? frames[0] : null);
    if (!frame) continue;
    const vp = doc.surfaces[frame].viewport;
    const theme = colorSchemeOf(doc, frame);
    out.push({ journey: "states", kind: "state", title: "Reached screen states", step: `${screen}:${state ?? "default"}`, frame,
      viewport: { width: vp.width, height: vp.height }, colorScheme: theme, screen,
      shotName: `${slug(screen)}-${slug(state ?? "default")}-${frame}.png`,
      moments: [{ t: 0, beat: 0, end: true, screen, preview: scr.preview,
        message: { type: "journeys:step", screen, ...(state ? { screenState: state } : {}), state: {}, ext: {},
          ...(doc.fixtures ? { fixtures: doc.fixtures } : {}), chrome: { keyboard: 0, theme } },
        taps: [] }] });
  }
  return out;
}

/**
 * Is a tap's anchor usable? Returns null when it is, or what is wrong.
 * found: { count: elements in the page with data-je-anchor=name, reported: the rectangle the page reported
 * (journeys:anchors) or undefined, fixed: the rectangle in screens.<name>.anchors or undefined }.
 * The explorer places a tap on the reported rectangle, then the fixed one, so one of them must exist.
 */
export function anchorProblem(name, { count = 0, reported, fixed } = {}) {
  if (count > 1) return `anchor "${name}" is on ${count} elements; it must be on exactly one`;
  if (reported) return reported[2] > 0 && reported[3] > 0 ? null : `anchor "${name}" is hidden (its size is ${reported[2]} × ${reported[3]})`;
  if (fixed) return null;
  if (count === 1) return `anchor "${name}" is in the page but was not reported to the explorer (use screen-client.js, or post journeys:anchors after each render)`;
  return `anchor "${name}" not found`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(2, "0");

/** File name of a step's screenshot. Sorts by journey, then step, then frame. */
export const shotName = (st) => `${st.journey}-s${pad(st.step)}-${st.frame}.png`;

/**
 * Run the check. opts: { playwright, baseUrl, ids, shots, timeout, plan }.
 * plan replaces planCheck(doc, { ids }): planCheck's entries and planStates' together. An entry with shot: false
 * is checked but not shot; one with shotName is shot under that name.
 * Each frame has its own page, in its surface's color scheme: the one the explorer shows the mock in.
 * baseUrl is what relative preview URLs resolve against: the URL of the journeys data on a running
 * `journeys serve` (previews import modules, so they do not run over file://).
 * shots: a folder for a screenshot of each step's end state. timeout: ms to wait for a tap's anchor.
 * Returns one result per planned step:
 * { journey, title, step, frame, screen, status: "ok" | "failed" | "skipped", failures: [{ beat, screen, message }], taps, shot }.
 * "skipped" means no moment of the step is on a screen with a preview.
 */
export async function check(doc, opts) {
  const { playwright, baseUrl, shots = null, timeout = 1000 } = opts;
  const plan = opts.plan || planCheck(doc, { ids: opts.ids || [] });
  const hostUrl = new URL(HOST_PATH, baseUrl).href;
  if (shots) await mkdir(shots, { recursive: true });
  const browser = await playwright.chromium.launch();
  const results = [];
  const pages = {};   // one page per frame
  let sink = [];      // page errors and console output, collected between moments
  try {
    for (const st of plan) {
      const res = { journey: st.journey, ...(st.kind ? { kind: st.kind } : {}), title: st.title, step: st.step, frame: st.frame, screen: st.screen, status: "ok", failures: [], taps: 0, shot: null };
      results.push(res);
      if (!st.moments.some((m) => m.preview)) { res.status = "skipped"; continue; }
      let page = pages[st.frame];
      if (!page) {
        const context = await browser.newContext({ viewport: st.viewport, colorScheme: st.colorScheme });
        page = pages[st.frame] = await context.newPage();
        page.on("pageerror", (e) => sink.push(`page error: ${String(e && e.message || e).split("\n")[0]}`));
        page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") sink.push(`console ${m.type()}: ${m.text().split("\n")[0]}`); });
        await page.route(hostUrl, (r) => r.fulfill({ contentType: "text/html", body: HOST_PAGE }));
        await page.goto(hostUrl);
      }
      const seen = new Set();
      const fail = (m, message, beat = m.beat, screen = m.screen) => {
        if (seen.has(message)) return;   // a warning logged on every render is one failure
        seen.add(message);
        res.failures.push({ beat, screen, message });
      };
      // The explorer starts a step by loading the preview with the state in the hash (a link to a step does
      // the same), sends later moments by postMessage, and loads again only when the page's URL changes.
      let bare = null, frame = null, sent = null;
      for (const m of st.moments) {
        if (!m.preview) { bare = null; continue; }
        const url = new URL(m.preview, baseUrl);
        const b = url.href.split("#")[0];
        const key = JSON.stringify(m.message);
        const post = () => page.evaluate((msg) => document.querySelector("iframe").contentWindow.postMessage(msg, "*"), m.message);
        if (b !== bare) {
          url.hash = "je=" + encodeURIComponent(key);
          sink = [];
          await page.evaluate(([w, h]) => {
            document.querySelectorAll("iframe").forEach((el) => el.remove());
            const el = document.createElement("iframe");
            el.width = w; el.height = h;
            document.body.append(el);
            window.__je.anchors = null; window.__je.errors = [];
          }, [st.viewport.width, st.viewport.height]);
          frame = await (await page.$("iframe")).contentFrame();
          let problem = null;
          try {
            const r = await frame.goto(url.href, { waitUntil: "load" });
            if (r && r.status() >= 400) problem = `preview returned HTTP ${r.status()}: ${m.preview}`;
          } catch (e) { problem = `preview did not load: ${m.preview} (${String(e && e.message || e).split("\n")[0]})`; }
          if (problem) { fail(m, problem); sink = []; break; }
          bare = b;
          await post();
        } else if (key !== sent) await post();
        sent = key;
        await settle(page, frame);
        const errors = await page.evaluate(() => window.__je.errors.splice(0));
        for (const e of errors) fail(m, `render failed: ${e}`);
        // screen-client.js also logs the error it reports; say it once.
        for (const line of sink.splice(0)) if (!errors.some((e) => e && line.includes(e))) fail(m, line);
        for (const tap of m.taps) {
          res.taps++;
          const fixed = ((doc.screens[tap.screen] || {}).anchors || {})[tap.anchor];
          const deadline = Date.now() + timeout;
          let problem;
          for (;;) {
            problem = anchorProblem(tap.anchor, { ...(await anchorsNow(page, frame, tap.anchor)), fixed });
            if (!problem || Date.now() >= deadline) break;
            await sleep(50);
          }
          if (problem) fail(m, problem, tap.beat, tap.screen);
        }
        if (m.end && shots && st.shot !== false) {
          const file = join(shots, st.shotName || shotName(st));
          try { await page.screenshot({ path: file }); res.shot = file; } catch { /* no shot */ }
        }
      }
      if (res.failures.length) res.status = "failed";
    }
  } finally { await browser.close(); }
  return results;
}

/** Wait for the preview to render and report: two animation frames in the preview, then a turn of the host's event loop. */
async function settle(page, frame) {
  try {
    await frame.evaluate(() => new Promise((r) => { setTimeout(r, 500); requestAnimationFrame(() => requestAnimationFrame(r)); }));
  } catch { /* the frame went away; the next read says so */ }
  await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
}

async function anchorsNow(page, frame, name) {
  const reported = await page.evaluate((n) => (window.__je.anchors || {})[n], name);
  let count = 0;
  try { count = await frame.evaluate((n) => [...document.querySelectorAll("[data-je-anchor]")].filter((el) => el.dataset.jeAnchor === n).length, name); } catch { /* no page */ }
  return { count, reported };
}

/** Plain-text report lines: one line per journey and frame, a line per failure, then a one-line summary. */
export function checkReport(results) {
  const lines = [];
  const groups = [];
  for (const r of results) {
    let g = groups[groups.length - 1];
    if (!g || g.journey !== r.journey || g.frame !== r.frame) groups.push(g = { journey: r.journey, frame: r.frame, title: r.title, steps: [] });
    g.steps.push(r);
  }
  const w = Math.max(4, ...groups.map((g) => g.journey.length)), fw = Math.max(5, ...groups.map((g) => g.frame.length));
  const plural = (n, s) => `${n} ${s}${n === 1 ? "" : "s"}`;
  for (const g of groups) {
    const n = (k) => g.steps.filter((s) => s.status === k).length;
    const checked = n("ok") + n("failed");
    const head = n("failed") ? "FAILED" : checked ? "ok" : "skipped";
    const state = g.steps[0].kind === "state";
    const detail = [checked ? (state ? plural(checked, "state") : `${plural(checked, "step")}, ${plural(g.steps.reduce((a, s) => a + s.taps, 0), "tap")}`) : null,
      n("skipped") ? `${n("skipped")} without a preview` : null].filter(Boolean).join(", ");
    lines.push(`${g.journey.padEnd(w)}  ${g.frame.padEnd(fw)}  ${head.padEnd(7)}  ${detail.padEnd(34)} ${g.title}`);
    for (const s of g.steps) for (const f of s.failures) {
      lines.push(`${"".padEnd(w)}    ${s.kind === "state" ? "state" : "step"} ${s.step}${f.beat ? `, beat ${f.beat}` : ""}${f.screen ? `, ${f.screen}` : ""}: ${f.message}`);
    }
  }
  const steps = results.filter((r) => r.kind !== "state"), states = results.filter((r) => r.kind === "state");
  const n = (k, list = steps) => list.filter((r) => r.status === k).length;
  const failures = results.reduce((a, r) => a + r.failures.length, 0);
  lines.push("", `${plural(new Set(steps.map((r) => r.journey)).size, "use case")}, ${plural(n("ok") + n("failed"), "step")} checked: ${n("ok")} ok, ${n("failed")} failed${failures ? ` (${plural(failures, "failure")})` : ""}${n("skipped") ? `, ${n("skipped")} skipped (no preview)` : ""}.`
    + (states.length ? ` ${plural(states.length, "screen state")} loaded once each: ${n("ok", states)} ok, ${n("failed", states)} failed.` : ""));
  return lines;
}
