// Runs: captured evidence of journeys on the real app (Node only).
//
//   <journeys folder>/runs/<run id>/run.json        one run (Playwright results or a drift walk)
//   <journeys folder>/runs/<run id>/<journey id>/   s<n>.png after step n, s<n>.b<i>.png after beat i, video.webm
//
// run.json:
//   { id, source: "playwright" | "drift", at, commit, branch, app,
//     journeys: { <id>: { status: "passed" | "failed" | "skipped", hash, error, duration, video, paced,
//                         steps: [{ n, key, status: "passed" | "failed" | "not run", error,
//                                   startShot, shot, beats: { <i>: path }, boxes: { <i>: [x, y, w, h] },
//                                   taps: { <i>: ms }, start, end }] } } }
// paced: whether the run waited for the mock's times (true) or ran at full speed (false). Runs saved before
// pacing have no paced and no taps.
// startShot: the screen once the step arrived, before its actions. shot: at the end of the step.
// beats: after the action of beat i. boxes: the element a tap beat clicked ([x, y, 0, 0] for a tap on a point).
// taps: the moment tap beat i clicked. start, end: the step, from its arrival on its screen (where the mock
// step starts) to its end, before its checks' screenshot; a step that never arrived starts where it began.
// Paths in run.json are relative to the journeys folder, so serve and build can use them as URLs.
// Video times (start, end, taps) are ms from the start of the video: specs record when the page (and so its
// video) was created; older specs fall back to the test's start time, which is less exact.

import { readFile, writeFile, readdir, mkdir, rm, copyFile, stat } from "node:fs/promises";
import { join, resolve, relative, sep } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { journeyHash, stepKey } from "./model.js";

export const RUNS_DIR = "runs";
const run_ = promisify(execFile);
const posix = (p) => p.split(sep).join("/");
const ANSI = /\u001b\[[0-9;]*m/g;
/** First line of an error, plus the Locator line Playwright adds, if any. */
export const errorLine = (s) => {
  const lines = String(s || "").replace(ANSI, "").split("\n").map((x) => x.trim()).filter(Boolean);
  const loc = lines.find((x) => /^Locator:/.test(x));
  return (lines[0] || "") + (loc && loc !== lines[0] ? ` (${loc})` : "");
};
const firstLine = errorLine;

/** Sortable run id for a time and source. */
export const runId = (at, source) => at.toISOString().replace(/[:.]/g, "-") + "-" + source;

/** Current git commit and branch, or nulls. */
export async function gitInfo(cwd) {
  const g = async (...a) => { try { return (await run_("git", a, { cwd })).stdout.trim(); } catch { return null; } };
  return { commit: await g("rev-parse", "--short", "HEAD"), branch: await g("rev-parse", "--abbrev-ref", "HEAD") };
}

/** Every test in a Playwright JSON report, flattened: [{ title, results }]. */
function testsOf(report) {
  const out = [];
  const walk = (suite, prefix) => {
    for (const spec of suite.specs || []) for (const t of spec.tests || []) out.push({ title: spec.title, file: spec.file || suite.file, results: t.results || [] });
    for (const s of suite.suites || []) walk(s, prefix);
  };
  for (const s of report.suites || []) walk(s, "");
  return out;
}

/**
 * Turn a Playwright JSON report into a run. Copies screenshots and video into the run folder.
 * Returns { run, dir, unmatched } where unmatched lists test titles that name no journey (or use case, through legacyDoc).
 */
export async function ingestPlaywright(report, doc, { base, at = new Date(), git = {}, app = null, reportDir }) {
  const id = runId(at, "playwright");
  const dir = join(base, RUNS_DIR, id);
  const byId = Object.fromEntries(doc.journeys.map((j) => [j.id, j]));
  const run = { id, source: "playwright", at: at.toISOString(), commit: git.commit || null, branch: git.branch || null, app, journeys: {} };
  const unmatched = [];
  for (const t of testsOf(report)) {
    const m = /^([a-z][a-z0-9]*(?:-[a-z0-9]+)+):/.exec(t.title);   // a journey or use case id
    const j = m && byId[m[1]];
    if (!j) { unmatched.push(t.title); continue; }
    const r = t.results[t.results.length - 1];     // last retry
    if (!r) continue;
    const jdir = join(dir, j.id);
    await mkdir(jdir, { recursive: true });
    const save = async (a, name) => {
      const file = join(jdir, name);
      if (a.body) await writeFile(file, Buffer.from(a.body, "base64"));
      else if (a.path) await copyFile(resolve(reportDir || base, a.path), file);
      else return null;
      return posix(relative(base, file));
    };
    const shots = {}, times = {};
    let video = null, videoStart = null, paced = null;
    const json = async (a) => { try { return JSON.parse(a.body ? Buffer.from(a.body, "base64").toString("utf8") : await readFile(resolve(reportDir || base, a.path), "utf8")); } catch { return null; } };
    for (const a of r.attachments || []) {
      const m = /^journeys:s(\d+)(?:\.(start|time|b(\d+)(\.box|\.tap)?))?$/.exec(a.name);
      if (a.name === "video" && (a.path || a.body)) { video = await save(a, "video.webm").catch(() => null); continue; }
      if (a.name === "journeys:video.start") { videoStart = await json(a); continue; }
      if (a.name === "journeys:paced") { paced = (await json(a)) === true; continue; }
      if (!m) continue;
      const [, n, what, beat, extra] = m;
      const k = (shots[n] ||= { beats: {}, boxes: {}, taps: {} });
      if (what === "time") times[n] = await json(a);
      else if (extra === ".box") k.boxes[beat] = await json(a);
      else if (extra === ".tap") k.taps[beat] = await json(a);
      else if (beat !== undefined) k.beats[beat] = await save(a, `s${n}.b${beat}.png`);
      else if (what === "start") k.startShot = await save(a, `s${n}.start.png`);
      else k.shot = await save(a, `s${n}.png`);
    }
    const t0 = typeof videoStart === "number" ? videoStart : Date.parse(r.startTime);
    const fromVideo = (ms) => (typeof ms === "number" && t0 ? Math.max(0, ms - t0) : null);
    const stepRes = {};
    for (const s of r.steps || []) {
      const sm = /^(\d+)\./.exec(s.title);
      if (sm) stepRes[sm[1]] = s.error ? { status: "failed", error: firstLine(s.error.message || s.error.stack) } : { status: "passed" };
    }
    const failedAt = Object.entries(stepRes).find(([, v]) => v.status === "failed");
    const status = r.status === "passed" ? "passed" : r.status === "skipped" ? "skipped" : "failed";
    run.journeys[j.id] = {
      status, hash: journeyHash(j), duration: r.duration, video, ...(paced === null ? {} : { paced }),
      error: status === "failed" ? firstLine((r.error && (r.error.message || r.error.stack)) || (failedAt && failedAt[1].error)) : null,
      steps: j.steps.map((st, k) => {
        const n = String(k + 1), res = stepRes[n], sh = shots[n] || { beats: {}, boxes: {}, taps: {} }, tt = times[n];
        const taps = Object.fromEntries(Object.entries(sh.taps).map(([b, ms]) => [b, fromVideo(ms)]).filter(([, ms]) => ms !== null));
        return { n: k + 1, key: stepKey(st), status: res ? res.status : "not run", error: res && res.error || null,
          startShot: sh.startShot || null, shot: sh.shot || null, beats: sh.beats, boxes: sh.boxes, taps, start: tt ? fromVideo(tt[0]) : null, end: tt ? fromVideo(tt[1]) : null };
      }),
    };
  }
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "run.json"), JSON.stringify(run, null, 2) + "\n");
  return { run, dir, unmatched };
}

/** Write a run made elsewhere (drift). Screenshots must already be in its folder. */
export async function saveRun(run, base) {
  const dir = join(base, RUNS_DIR, run.id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "run.json"), JSON.stringify(run, null, 2) + "\n");
  return dir;
}

/** All runs, newest first. */
export async function listRuns(base) {
  const root = join(base, RUNS_DIR);
  let names = [];
  try { names = (await readdir(root)).filter((n) => !n.startsWith(".")).sort().reverse(); } catch { return []; }
  const out = [];
  for (const n of names) {
    try { out.push(JSON.parse(await readFile(join(root, n, "run.json"), "utf8"))); } catch { /* not a run */ }
  }
  return out;
}

/**
 * Latest evidence per journey across runs: { runs: [{ id, source, at, commit, branch, app }], journeys: { id: record + { run, source, at } } }.
 * A journey's record comes from the newest run that included it (skipped results do not count).
 */
export async function loadEvidence(base) {
  const runs = await listRuns(base);
  const journeys = {};
  for (const r of runs) for (const [id, rec] of Object.entries(r.journeys || {})) {
    if (journeys[id] || rec.status === "skipped") continue;
    journeys[id] = { ...rec, run: r.id, source: r.source, at: r.at, commit: r.commit };
  }
  return { runs: runs.map(({ journeys: _j, ...meta }) => meta), journeys };
}

/** Delete all but the newest keep runs. Returns the ids removed. */
export async function pruneRuns(base, keep) {
  const runs = await listRuns(base);
  const gone = runs.slice(keep).map((r) => r.id);
  for (const id of gone) await rm(join(base, RUNS_DIR, id), { recursive: true, force: true });
  return gone;
}

/** Rewrite evidence paths (relative to the journeys folder) for a page served from another folder. */
export function rebaseEvidence(ev, fromDir, toDir) {
  if (!ev) return ev;
  const fix = (p) => (p ? posix(relative(toDir, resolve(fromDir, p))) : p);
  const journeys = {};
  for (const [id, r] of Object.entries(ev.journeys)) {
    journeys[id] = { ...r, video: fix(r.video), steps: r.steps.map((s) => ({ ...s, shot: fix(s.shot), startShot: fix(s.startShot), beats: Object.fromEntries(Object.entries(s.beats || {}).map(([k, v]) => [k, fix(v)])) })) };
  }
  return { ...ev, journeys };
}

/** Find a Playwright JSON report from the usual places. */
export async function findReport(root) {
  for (const f of ["test-results/journeys.json", "playwright-report/results.json", "test-results/results.json", "playwright-report.json", "test-results.json"]) {
    const p = join(root, f);
    try { if ((await stat(p)).isFile()) return p; } catch { /* next */ }
  }
  return null;
}

