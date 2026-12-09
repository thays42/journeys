#!/usr/bin/env node
// journeys CLI. Node 18+, no dependencies.
import { createServer } from "node:http";
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { resolve, dirname, join, extname, basename, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, buildModel, testState, diffDocs, diffSteps } from "../src/model.js";
import { resolveBase, loadAtRef, refUrl, showFile, listFiles } from "../src/git.js";
import { loadReview, saveReview, applyReview, importComments, reviewFile, STATUSES } from "../src/review.js";
import { locate, load, writeFolder, writeFile1, starterProject, withFiles, rebasePreviews, FOLDER_NAMES } from "../src/store.js";
import { planJourney, toPlaywrightSpec, DEFAULT_ANCHOR_ATTR } from "../src/e2e.js";
import { drift as runDrift, driftReport, loadPlaywright } from "../src/drift.js";
import { ingestPlaywright, saveRun, loadEvidence, pruneRuns, findReport, gitInfo, rebaseEvidence, RUNS_DIR } from "../src/runs.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = `Usage: journeys <command> [path] [options]

path is a journeys folder (.journeys/, or any folder with project.json), a
journeys.json file, or a project folder that contains one. Default: the current
folder, looking for .journeys/, then journeys/, then journeys.json.

  init     [dir] [--name NAME]           Create .journeys/project.json, journeys/ and notes/
  status   [path]                        Summary: journeys, gaps, tests, screens to build
  validate [path]                        Check everything; errors name the file to fix
  serve    [path] [--port 4321] [--theme theme.css] [--root DIR] [--base REF] [--no-compare]
  build    [path] [-o journeys.html] [--theme theme.css] [--base-url URL] [--evidence link|embed|none] [--compare [REF]]
  split    <journeys.json> [--out DIR]   Convert one file to a folder (default .journeys/ beside it)
  join     [path] [-o journeys.json]     Convert a folder to one file
  export   [path] --playwright [-o DIR] [--journey ID,...] [--force] [--no-link] [--fixme]
  results  [path] [--report FILE] [--keep 10]   Read a Playwright JSON report into runs/
  batch    [path] [--base REF] [--json]  New, changed and removed journeys on this branch
  comments [path] [--all] [--json] [--batch NAME]        Review comments for this batch (open and addressed)
  comments reply <id> <text> [--status addressed|open|resolved] [--author NAME] [path]
  comments import <file> [path]          Add comments copied from a shared page
  drift    [path] [--url URL] [--journey ID,...] [--timeout 3000] [--headed] [--wanted] [--json] [--no-capture]

serve   Serves --root (default: the current folder, or the journeys folder's
        parent if it is outside it) at /data/, so relative preview URLs work.
        The explorer's files are at /src/ (previews can import /src/screen-client.js).
        Journey files are re-read on every page load. On a git branch, the explorer
        compares with the branch point from --base (default main): a batch of new,
        changed and removed journeys, each with Before and After versions.
build   Writes one self-contained HTML file. Relative preview URLs are rewritten
        to work from the output file's folder, or pass --base-url where they are hosted.
        Live evidence (runs/) is linked by default; --evidence embed puts screenshots
        and video in the file (large), none leaves it out. --compare adds the batch
        (Before and After, vs REF or main); Before previews are copied from git into
        <out>.before/ beside the file.
export  Writes one Playwright spec per journey: one test.step per step, beats as clicks
        and typing, checks as assertions. A journey's "test" path is used when set;
        otherwise DIR/<id>.spec.ts (default: e2e/journeys/ in the project) and, in the
        folder format, "test" is set in the journey file (--no-link to skip).
        Existing specs are kept unless --force. Every journey is a plain test, so
        journeys the app does not support yet fail; --fixme skips wanted journeys and
        journeys with gaps instead. Specs capture a screenshot per step and action, and video.
results Reads Playwright's JSON report (reporter ["json", { outputFile:
        "test-results/journeys.json" }]) and saves results, screenshots and video as a
        run in the journeys folder's runs/. status and the explorer show the latest
        result per journey. Keeps the newest --keep runs.
batch   The journeys this branch adds, changes or removes, compared with where it
        left --base (default main, then origin/main, master). Uncommitted changes count.
comments Review comments live in the journeys folder's review/<batch>.json; the
        explorer writes them under serve. Reply to each with --status addressed once
        acted on; the reviewer resolves it in the explorer.
drift   Walks each journey on the running app (app.url in project.json, or --url) with
        Playwright and reports screens, anchors and checks that no longer match.
        Saves screenshots and video as a run (--no-capture to skip).
        Exits 1 on drift. Needs the playwright package in the project or globally.`;

const args = process.argv.slice(2);
const cmd = args.shift();
const opt = (name, short) => {
  const i = args.findIndex((a) => a === `--${name}` || (short && a === `-${short}`));
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};
const ids = (v) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
const exists = (p) => stat(p).then(() => true, () => false);
const rel = (p) => relative(process.cwd(), p) || ".";
const die = (m) => { console.error(m); process.exit(1); };

async function open(arg) {
  let loc;
  try { loc = await locate(arg); } catch (e) { die(e.message); }
  const { doc, sources, problems } = await load(loc);
  return { loc, doc, sources, problems };
}

/** Validate and print. Returns true when there are no errors. */
function report({ loc, doc, sources, problems }, { quiet = false } = {}) {
  const where = rel(loc.kind === "folder" ? loc.dir : loc.file);
  for (const p of problems) console.error(`error    ${rel(p.split(": ")[0])}: ${p.split(": ").slice(1).join(": ")}`);
  if (!doc) return false;
  const { errors, warnings } = validate(doc);
  for (const w of withFiles(warnings, doc, sources, process.cwd())) console.warn(`warning  ${w}`);
  for (const e of withFiles(errors, doc, sources, process.cwd())) console.error(`error    ${e}`);
  const ok = !errors.length && !problems.length;
  if (ok && !quiet) {
    const s = buildModel(doc).stats;
    console.log(`${where}: ok. ${s.total} journeys, ${s.withGaps} with gaps (${s.gapSteps} gap steps), ${s.walkable} walkable.`);
  }
  if (!ok) console.error(`${where}: ${errors.length + problems.length} error(s).`);
  return ok;
}

async function init() {
  const nameOpt = opt("name");
  const dir = resolve(args[0] || ".", ".journeys");
  if (await stat(join(dir, "project.json")).then(() => true, () => false)) die(`${rel(dir)}/project.json already exists.`);
  const name = nameOpt || basename(resolve(args[0] || "."));
  await writeFolder(starterProject(name), dir);
  await mkdir(join(dir, "notes"), { recursive: true });
  await writeFile(join(dir, ".gitignore"), `# Captured test evidence (screenshots, video). Remove this line to commit it.\n${RUNS_DIR}/\n`);
  console.log(`Created ${rel(join(dir, "project.json"))}, ${rel(join(dir, "journeys"))}/ and ${rel(join(dir, "notes"))}/ (interview notes).
Next: set surfaces, actors and groups in project.json, then add journeys/<id>.json files.`);
}

async function status() {
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const m = buildModel(o.doc), s = m.stats;
  console.log(`${o.doc.project.name}: ${s.total} journeys (${s.exists} exist, ${s.wanted} wanted), ${s.withGaps} with gaps, ${s.walkable} walkable.\n`);
  const t = await testCoverage(o);
  const ev = await loadEvidence(o.loc.base);
  const states = Object.fromEntries(o.doc.journeys.map((j) => [j.id, testState(j, ev.journeys[j.id], { tested: t.with.includes(j.id) })]));
  const w = Math.max(4, ...m.journeys.map((j) => j.id.length));
  const tw = Math.max(7, ...Object.values(states).map((x) => x.label.length));
  const fw = Math.max(8, ...m.journeys.map((j) => j.freq.label.length));
  for (const g of m.groups) {
    const js = m.journeys.filter((j) => j.group === g.id);
    if (!js.length) continue;
    console.log(g.label);
    for (const j of js) console.log(`  ${j.id.padEnd(w)}  ${j.status.padEnd(7)} ${j.freq.label.toLowerCase().padEnd(fw)} ${(j.gaps ? j.gaps + " gap" + (j.gaps > 1 ? "s" : "") : j.walkable ? "walkable" : "").padEnd(9)} ${states[j.id].label.padEnd(tw)}  ${j.title}`);
  }
  const by = (r) => Object.values(states).filter((x) => x.tested && x.result === r).length;
  console.log(`\nTests: ${t.with.length} of ${m.journeys.length} journeys have a Playwright spec. ${by("passing")} passing, ${by("failing")} failing, ${by("stale")} stale (journey changed since the run), ${by("not run")} not run.`);
  if (t.without.length) console.log(`  No test: ${t.without.join(", ")}`);
  for (const x of t.broken) console.log(`  Test file not found: ${x.id} -> ${x.test}`);
  if (ev.runs.length) console.log(`  Latest run: ${ev.runs[0].id}${ev.runs[0].commit ? ` (${ev.runs[0].branch || "?"} @ ${ev.runs[0].commit})` : ""}`);
  if (m.toBuild.length) {
    console.log("\nScreens to build (by how often the journeys that need them happen):");
    for (const t of m.toBuild) console.log(`  ${t.name}  (${t.journeys.length} journey${t.journeys.length > 1 ? "s" : ""}: ${t.journeys.join(", ")})`);
  }
}

/** Which journeys have a test file. "test" paths resolve against the journeys folder. */
async function testCoverage(o) {
  const out = { with: [], without: [], broken: [] };
  for (const j of o.doc.journeys) {
    if (!j.test) out.without.push(j.id);
    else if (await exists(resolve(o.loc.base, j.test))) out.with.push(j.id);
    else out.broken.push({ id: j.id, test: j.test });
  }
  return out;
}

async function exportCmd() {
  const playwright = flag("playwright");
  const force = flag("force");
  const noLink = flag("no-link");
  const fixme = flag("fixme");
  const outOpt = opt("out", "o");
  const only = ids(opt("journey"));
  if (!playwright) die("Usage: journeys export [path] --playwright [-o DIR] [--journey ID,...] [--force] [--no-link]\nPlaywright is the only format so far.");
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const { doc, loc, sources } = o;
  const unknown = only.filter((id) => !doc.journeys.some((j) => j.id === id));
  if (unknown.length) die(`Unknown journey: ${unknown.join(", ")}`);
  const projectRoot = loc.kind === "folder" && FOLDER_NAMES.includes(basename(loc.dir)) ? dirname(loc.dir) : loc.base;
  const outDir = resolve(outOpt || join(projectRoot, "e2e", "journeys"));
  const anchorAttr = (doc.app && doc.app.anchorAttr) || DEFAULT_ANCHOR_ATTR;
  let wrote = 0, kept = 0, linked = 0;
  for (const j of doc.journeys) {
    if (only.length && !only.includes(j.id)) continue;
    const file = j.test ? resolve(loc.base, j.test) : join(outDir, `${j.id}.spec.ts`);
    if (!force && await exists(file)) { console.log(`kept     ${rel(file)} (exists; --force to overwrite)`); kept++; }
    else {
      const spec = toPlaywrightSpec(planJourney(doc, j.id), { anchorAttr, fixme, source: sources[j.id] && relative(dirname(file), sources[j.id]).split(sep).join("/") });
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, spec);
      console.log(`wrote    ${rel(file)}`);
      wrote++;
    }
    if (!j.test && !noLink && loc.kind === "folder") {
      const jf = sources[j.id];
      const raw = JSON.parse(await readFile(jf, "utf8"));
      const testPath = relative(loc.base, file).split(sep).join("/");
      const { steps, ...rest } = raw;   // "test" goes just before steps
      await writeFile(jf, JSON.stringify({ ...rest, test: testPath, steps }, null, 2) + "\n");
      console.log(`linked   ${rel(jf)} test: ${testPath}`);
      linked++;
    }
  }
  console.log(`${wrote} written, ${kept} kept, ${linked} linked.${loc.kind === "file" && !noLink ? ' Single-file format: set "test" on each journey by hand.' : ""}`);
}

async function resultsCmd() {
  const reportOpt = opt("report");
  const keep = Number(opt("keep") || 10);
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const projectRoot = o.loc.kind === "folder" && FOLDER_NAMES.includes(basename(o.loc.dir)) ? dirname(o.loc.dir) : o.loc.base;
  const file = reportOpt ? resolve(reportOpt) : await findReport(projectRoot) || await findReport(process.cwd());
  if (!file) die('No Playwright JSON report found. Add ["json", { outputFile: "test-results/journeys.json" }] to the reporters in playwright.config, run the tests, then pass --report if it is elsewhere.');
  let data;
  try { data = JSON.parse(await readFile(file, "utf8")); } catch (e) { die(`Cannot read ${rel(file)}: ${e.message}`); }
  const { run, dir, unmatched } = await ingestPlaywright(data, o.doc, { base: o.loc.base, git: await gitInfo(o.loc.base), app: (o.doc.app && o.doc.app.url) || null, reportDir: dirname(file) });
  await pruneRuns(o.loc.base, keep);
  const ids = Object.keys(run.journeys);
  console.log(`Read ${rel(file)}: ${ids.length} journey test${ids.length === 1 ? "" : "s"}. Saved ${rel(dir)}/`);
  const w = Math.max(4, ...ids.map((x) => x.length));
  for (const id of ids) {
    const r = run.journeys[id], ok = r.steps.filter((x) => x.status === "passed").length;
    console.log(`  ${id.padEnd(w)}  ${r.status.padEnd(7)} ${ok}/${r.steps.length} steps${r.error ? `  ${r.error.slice(0, 100)}` : ""}`);
  }
  if (unmatched.length) console.log(`  Not journeys (title does not start with a journey id): ${unmatched.length}`);
}

async function driftCmd() {
  const url = opt("url");
  const only = ids(opt("journey"));
  const timeout = Number(opt("timeout") || 3000);
  const headed = flag("headed");
  const asJson = flag("json");
  const includeWanted = flag("wanted");
  const noCapture = flag("no-capture");
  const keep = Number(opt("keep") || 10);
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const { doc } = o;
  const unknown = only.filter((id) => !doc.journeys.some((j) => j.id === id));
  if (unknown.length) die(`Unknown journey: ${unknown.join(", ")}`);
  const appUrl = url || (doc.app && doc.app.url);
  if (!appUrl) die("No app URL. Pass --url http://localhost:3000 or set app.url in project.json.");
  const playwright = loadPlaywright();
  if (!playwright) die("drift needs Playwright. Install it in the project:\n  npm i -D playwright && npx playwright install chromium\nOr walk the journey with Playwright MCP (see the test skill).");
  let results;
  try {
    const capture = noCapture ? null : { base: o.loc.base, at: new Date(), git: await gitInfo(o.loc.base) };
    results = await runDrift(doc, { playwright, url: appUrl, anchorAttr: (doc.app && doc.app.anchorAttr) || DEFAULT_ANCHOR_ATTR, ids: only, timeout, headed, includeWanted, capture });
  } catch (e) { die(`drift: ${e.message.split("\n")[0]}`); }
  if (results.run) { await saveRun(results.run, o.loc.base); await pruneRuns(o.loc.base, keep); }
  if (asJson) console.log(JSON.stringify(results, null, 2));
  else {
    console.log(`Drift check against ${appUrl}\n`);
    for (const l of driftReport(results)) console.log(l);
    if (results.run) console.log(`Saved run ${rel(join(o.loc.base, RUNS_DIR, results.run.id))}/`);
  }
  process.exit(results.some((r) => r.result === "drift") ? 1 : 0);
}

async function split() {
  const outOpt = opt("out");
  if (!args[0]) die("Usage: journeys split <journeys.json> [--out DIR]");
  const file = resolve(args[0]);
  const out = resolve(outOpt || join(dirname(file), ".journeys"));
  let doc;
  try { doc = JSON.parse(await readFile(file, "utf8")); } catch (e) { die(`Cannot read ${args[0]}: ${e.message}`); }
  const { errors } = validate(doc);
  if (errors.length) { errors.forEach((e) => console.error(`error    ${e}`)); die("Fix these before splitting."); }
  if (await stat(join(out, "project.json")).then(() => true, () => false)) die(`${rel(out)}/project.json already exists.`);
  const w = await writeFolder(doc, out, { fromDir: dirname(file) });
  console.log(`Wrote ${rel(w.project)} and ${w.journeys.length} files in ${rel(join(out, "journeys"))}/. You can delete ${rel(file)} after checking.`);
}

async function join_() {
  const out = opt("out", "o");
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const file = resolve(out || "journeys.json");
  await writeFile1(o.doc, file, { fromDir: o.loc.base });
  console.log(`Wrote ${rel(file)}.`);
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".woff2": "font/woff2" };

// Serves a file under base. Supports Range requests, which browsers need to seek in video.
async function sendFile(res, base, rel, req) {
  const full = resolve(base, "." + sep + rel);
  if (full !== base && !full.startsWith(base + sep)) { res.writeHead(403).end(); return; }
  try {
    const st = await stat(full);
    if (!st.isFile()) throw new Error("not a file");
    const head = { "content-type": MIME[extname(full).toLowerCase()] || "application/octet-stream", "cache-control": "no-store", "accept-ranges": "bytes" };
    const body = await readFile(full);
    const m = req && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (m && (m[1] || m[2])) {
      const start = m[1] ? +m[1] : Math.max(0, body.length - +m[2]);
      const end = m[1] && m[2] ? Math.min(+m[2], body.length - 1) : body.length - 1;
      if (start > end || start >= body.length) { res.writeHead(416, { "content-range": `bytes */${body.length}` }).end(); return; }
      res.writeHead(206, { ...head, "content-range": `bytes ${start}-${end}/${body.length}`, "content-length": end - start + 1 });
      res.end(body.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, { ...head, "content-length": body.length });
    res.end(body);
  } catch { res.writeHead(404).end("Not found"); }
}

/**
 * The batch: journeys at the base (before) and what changed. Returns null outside git.
 * beforeUrl is where serve shows the journeys folder at the base, so relative previews resolve there.
 */
async function batchFor(o, baseName) {
  const base = await resolveBase(o.loc.base, baseName);
  if (!base) return null;
  const at = await loadAtRef(o.loc, base);
  const before = at ? at.doc : null;
  const d = diffDocs(before, o.doc);
  const anchor = o.loc.kind === "folder" ? join(o.loc.dir, "__journeys__.json") : o.loc.file;
  return { name: base.branch, base: base.name, sha: base.sha, short: base.short, root: base.root,
    journeys: d.journeys, screens: d.screens, before, beforeUrl: refUrl(base.sha, base.root, anchor) };
}

/** Extra data for the explorer: evidence (latest run per journey), which journeys have a test file, the batch. */
async function extrasFor(o, { batch, review, writable = false } = {}) {
  const evidence = await loadEvidence(o.loc.base);
  evidence.tested = (await testCoverage(o)).with;
  const out = { evidence };
  if (batch) { const { root, ...b } = batch; out.batch = b; }
  if (review) out.review = { ...review, writable, endpoint: writable ? "/__review__" : null };
  return out;
}

/** The batch name comments are filed under: the git branch, or "default". */
async function reviewBatch(o, baseName) {
  if (baseName === false) return "default";
  const b = await resolveBase(o.loc.base, baseName || "");
  return (b && b.branch && b.branch !== "HEAD" && b.branch) || (await gitInfo(o.loc.base)).branch || "default";
}

const W = (n, s) => String(s).padEnd(n);
function printComment(c, docs) {
  const d = docs[c.version] || docs.after;
  const j = d && d.journeys.find((x) => x.id === c.journey);
  const st = j && c.step ? j.steps[c.step - 1] : null;
  const where = [c.journey + (c.version === "before" ? " (before)" : ""), c.step ? `step ${c.step}` : "journey", c.beat != null && st && st.beats && st.beats[c.beat] ? `beat ${c.beat + 1} (${Object.keys(st.beats[c.beat]).filter((k) => k !== "label" && k !== "ms")[0]})` : null, c.source === "live" ? "live" : null].filter(Boolean).join(" · ");
  console.log(`${W(9, c.id)} ${W(10, c.status)} ${where}`);
  if (st) console.log(`          step: ${st.actor}: ${st.action}${st.response ? ` -> ${st.response}` : ""}${st.screen ? ` [${st.screen}]` : ""}`);
  if (c.element && (c.element.anchor || c.element.text || c.element.selector)) console.log(`          element: ${[c.element.anchor && `anchor "${c.element.anchor}"`, c.element.text && `"${c.element.text}"`, !c.element.anchor && c.element.selector].filter(Boolean).join(" ")}`);
  else if (c.point) console.log(`          point: ${c.point.join(", ")}`);
  console.log(`          ${c.author}: ${c.text.replace(/\n/g, "\n          ")}`);
  for (const r of c.replies) console.log(`            ${r.author}${r.status ? ` [${r.status}]` : ""}${r.text ? `: ${r.text.replace(/\n/g, " ")}` : ""}`);
}

async function commentsCmd() {
  const sub = args[0] === "reply" || args[0] === "import" ? args.shift() : null;
  const all = flag("all"), asJson = flag("json");
  const batchOpt = opt("batch"), statusOpt = opt("status"), author = opt("author") || "Claude";
  let id, text, file;
  if (sub === "reply") { id = args.shift(); text = args.shift(); if (!id || !text) die("Usage: journeys comments reply <id> <text> [--status addressed] [--author NAME] [path]"); }
  if (sub === "import") { file = args.shift(); if (!file) die("Usage: journeys comments import <file> [path]"); }
  if (statusOpt && !STATUSES.includes(statusOpt)) die(`--status must be ${STATUSES.join(", ")}`);
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const batch = batchOpt || await reviewBatch(o);
  let review = await loadReview(o.loc.base, batch);
  if (sub === "reply") {
    try { review = applyReview(review, { op: "reply", id, text, author, status: statusOpt }); } catch (e) { die(e.message); }
    await saveReview(o.loc.base, review);
    console.log(`Replied to ${id}${statusOpt ? ` and marked it ${statusOpt}` : ""}. ${rel(reviewFile(o.loc.base, batch))}`);
    return;
  }
  if (sub === "import") {
    let incoming;
    try { const raw = JSON.parse(await readFile(file === "-" ? 0 : file, "utf8")); incoming = raw.comments || raw; } catch (e) { die(`Cannot read ${file}: ${e.message}`); }
    const r = importComments(review, incoming);
    await saveReview(o.loc.base, r.review);
    console.log(`Imported ${r.added} comment${r.added === 1 ? "" : "s"} and ${r.replies} repl${r.replies === 1 ? "y" : "ies"} into ${rel(reviewFile(o.loc.base, batch))}.`);
    return;
  }
  const list = review.comments.filter((c) => all || c.status !== "resolved");
  if (asJson) { console.log(JSON.stringify({ batch: review.batch, comments: list }, null, 2)); return; }
  const n = (s) => review.comments.filter((c) => c.status === s).length;
  console.log(`Review ${review.batch}: ${n("open")} open, ${n("addressed")} addressed, ${n("resolved")} resolved. ${rel(reviewFile(o.loc.base, batch))}`);
  const docs = { after: o.doc };
  if (list.some((c) => c.version === "before")) { const b = await batchFor(o, ""); if (b && b.before) docs.before = b.before; }
  for (const c of list) { console.log(""); printComment(c, docs); }
}

async function batchCmd() {
  const baseOpt = opt("base");
  const asJson = flag("json");
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const b = await batchFor(o, baseOpt);
  if (!b) die(`Not a git repository, or no base branch found${baseOpt ? ` (${baseOpt})` : " (tried main, origin/main, master, origin/master)"}. Pass --base REF.`);
  const ids = Object.keys(b.journeys);
  if (asJson) { console.log(JSON.stringify({ name: b.name, base: b.base, sha: b.sha, journeys: b.journeys, screens: b.screens }, null, 2)); return; }
  console.log(`Batch ${b.name} vs ${b.base} (branch point ${b.short}): ${ids.length ? ids.length + " journey" + (ids.length > 1 ? "s" : "") : "no journey changes"}.`);
  const byId = (doc, id) => doc && doc.journeys.find((j) => j.id === id);
  const w = Math.max(4, ...ids.map((x) => x.length));
  for (const id of ids) {
    const kind = b.journeys[id], aj = byId(o.doc, id), bj = byId(b.before, id);
    let detail = "";
    if (kind === "changed") {
      const rows = diffSteps(bj, aj), c = (k) => rows.filter((r) => r.kind === k).length;
      detail = `steps: ${[c("added") && `+${c("added")}`, c("changed") && `~${c("changed")}`, c("removed") && `-${c("removed")}`].filter(Boolean).join(" ") || "same (text or notes changed)"}`;
    } else detail = `${(aj || bj).steps.length} steps`;
    console.log(`  ${kind.padEnd(8)} ${id.padEnd(w)}  ${(aj || bj).title}  (${detail})`);
  }
  const sc = Object.entries(b.screens);
  if (sc.length) console.log(`Screens: ${sc.map(([k, v]) => `${k} (${v})`).join(", ")}`);
}

async function serve() {
  const port = Number(opt("port", "p") || 4321);
  const theme = opt("theme");
  const rootOpt = opt("root");
  const baseOpt = opt("base");
  const noCompare = flag("no-compare");
  const o = await open(args[0]);
  report(o);
  const gitBase = noCompare ? null : await resolveBase(o.loc.base, baseOpt);
  const base = o.loc.base;
  const cwd = process.cwd();
  const root = resolve(rootOpt || ((base + sep).startsWith(cwd + sep) ? cwd : dirname(base)));
  if (!(base + sep).startsWith(root + sep)) die(`The journeys folder must be inside --root (${rel(root)}).`);
  const dataUrl = ("/data/" + relative(root, base).split(sep).map(encodeURIComponent).join("/") + "/__journeys__.json").replace("//", "/");
  const extrasUrl = dataUrl.replace(/__journeys__\.json$/, "__extras__.json");
  const themePath = theme ? resolve(theme) : null;
  const page = (await readFile(join(ROOT, "index.html"), "utf8")).replace("<!--JE:SCRIPT-->",
    `<script>window.JOURNEYS=${JSON.stringify({ dataUrl, extrasUrl, themeUrl: themePath ? "/_theme.css" : undefined })}</script>`)
    .replace(/href="src\//g, 'href="/src/').replace('from "./src/', 'from "/src/');
  let reviewQueue = Promise.resolve();
  createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    if (p === "/__review__" && req.method === "POST") {
      // Only this page may write: JSON content type (a cross-site form cannot send it without a preflight we never answer)
      // and, when the browser sends one, an Origin that matches this server.
      const origin = req.headers.origin;
      if (!/^application\/json\b/.test(req.headers["content-type"] || "") || (origin && origin !== `http://${req.headers.host}`)) {
        res.writeHead(403, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "Comments can only be saved from this page." })); return;
      }
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 1e6) req.destroy(); });
      req.on("end", async () => {
        // One write at a time, so two quick changes cannot overwrite each other.
        reviewQueue = reviewQueue.then(async () => {
          try {
            const action = JSON.parse(body);
            const batch = await reviewBatch(o, gitBase ? baseOpt : false);
            const next = applyReview(await loadReview(o.loc.base, batch), action);
            await saveReview(o.loc.base, next);
            res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(next));
          } catch (e) { res.writeHead(400, { "content-type": "application/json" }); res.end(JSON.stringify({ error: e.message })); }
        });
      });
      return;
    }
    if (p === "/" || p === "/index.html") { res.writeHead(200, { "content-type": "text/html" }); res.end(page); }
    else if (p.endsWith("/__journeys__.json")) {
      const { doc, problems } = await load(o.loc);   // re-read on every load
      if (!doc || problems.length) { res.writeHead(500, { "content-type": "text/plain" }); res.end(problems.join("\n") || "Cannot read journeys"); return; }
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(doc));
    }
    else if (p === extrasUrl) {
      const { doc, sources, problems } = await load(o.loc);
      if (!doc || problems.length) { res.writeHead(500).end(); return; }
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      const cur = { ...o, doc, sources };
      const review = await loadReview(o.loc.base, await reviewBatch(cur, gitBase ? baseOpt : false));
      res.end(JSON.stringify(await extrasFor(cur, { batch: gitBase ? await batchFor(cur, baseOpt) : null, review, writable: true })));
    }
    else if (gitBase && p.startsWith(`/git/${gitBase.sha}/`)) {
      // Files as they were at the batch's base, for Before previews.
      const path = p.slice(`/git/${gitBase.sha}/`.length);
      const body = path && !path.split("/").includes("..") ? await showFile(gitBase.root, gitBase.sha, path, { buffer: true }) : null;
      if (!body) { res.writeHead(404).end("Not found"); return; }
      res.writeHead(200, { "content-type": MIME[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
      res.end(body);
    }
    else if (p === "/_theme.css" && themePath) { res.writeHead(200, { "content-type": "text/css", "cache-control": "no-store" }); res.end(await readFile(themePath)); }
    else if (p.startsWith("/src/")) await sendFile(res, join(ROOT, "src"), p.slice(5), req);
    else if (p.startsWith("/data/")) await sendFile(res, root, p.slice(6), req);
    else { res.writeHead(404).end("Not found"); }
  }).listen(port, () => console.log(`Journeys: http://localhost:${port}/  (data: ${rel(o.loc.kind === "folder" ? o.loc.dir : o.loc.file)}, root: ${rel(root)}${gitBase ? `, batch: ${gitBase.branch} vs ${gitBase.name} @ ${gitBase.short}` : ""})`));
}

/**
 * Copy the folders of Before previews, as they were at the batch's base, to <out>.before/ (repo layout).
 * Returns the URL (relative to the output file) the Before version's previews resolve against.
 */
async function writeBeforePreviews(batch, o, out) {
  const folder = basename(out).replace(/\.html?$/i, "") + ".before";
  const dest = join(dirname(out), folder);
  const anchor = o.loc.kind === "folder" ? join(o.loc.dir, "__journeys__.json") : o.loc.file;
  const anchorRel = relative(batch.root, anchor).split(sep).join("/");
  const dirs = new Set();
  for (const sc of Object.values((batch.before && batch.before.screens) || {})) {
    if (!sc.preview || /^[a-z][a-z0-9+.-]*:|^\/|^#/i.test(sc.preview)) continue;
    const abs = resolve(dirname(anchor), sc.preview.split(/[?#]/)[0]);
    const r = relative(batch.root, abs);
    if (!r.startsWith("..")) dirs.add(dirname(r).split(sep).join("/"));
  }
  let n = 0;
  for (const d of dirs) for (const f of await listFiles(batch.root, batch.sha, d)) {
    const body = await showFile(batch.root, batch.sha, f, { buffer: true });
    if (!body) continue;
    await mkdir(dirname(join(dest, f)), { recursive: true });
    await writeFile(join(dest, f), body);
    n++;
  }
  if (n) console.log(`Wrote ${n} Before preview file${n > 1 ? "s" : ""} to ${rel(dest)}/`);
  return `./${folder}/${anchorRel}`;
}

/** Replace evidence file paths with data: URLs. */
async function embedEvidence(ev, base) {
  const cache = {};
  const data = async (p) => {
    if (!p) return p;
    if (!(p in cache)) {
      try { cache[p] = `data:${p.endsWith(".webm") ? "video/webm" : "image/png"};base64,${(await readFile(resolve(base, p))).toString("base64")}`; }
      catch { cache[p] = null; }
    }
    return cache[p];
  };
  const journeys = {};
  for (const [id, r] of Object.entries(ev.journeys)) {
    const steps = [];
    for (const st of r.steps) {
      const beats = {};
      for (const [k, v] of Object.entries(st.beats || {})) beats[k] = await data(v);
      steps.push({ ...st, shot: await data(st.shot), startShot: await data(st.startShot), beats });
    }
    journeys[id] = { ...r, video: await data(r.video), steps };
  }
  return { ...ev, journeys };
}

async function build() {
  const out = resolve(opt("out", "o") || "journeys.html");
  const theme = opt("theme");
  const baseUrl = opt("base-url");
  const evMode = opt("evidence") || "link";
  // --compare takes an optional ref. A following argument that is an existing path is the journeys path instead.
  const ci = args.indexOf("--compare");
  let compare = null;
  if (ci >= 0) {
    const v = args[ci + 1];
    const ref = v && !v.startsWith("-") && !(await exists(v)) ? v : "";
    args.splice(ci, ref ? 2 : 1);
    compare = { ref };
  }
  if (!["link", "embed", "none"].includes(evMode)) die("--evidence must be link, embed or none");
  const o = await open(args[0]);
  if (!report(o)) process.exit(1);
  const data = { ...o.doc, screens: baseUrl ? o.doc.screens : rebasePreviews(o.doc.screens, o.loc.base, dirname(out)) };
  const batch = compare ? await batchFor(o, compare.ref) : null;
  if (compare && !batch) die("--compare: not a git repository, or no base branch found. Pass a ref: --compare main");
  const review = await loadReview(o.loc.base, await reviewBatch(o, compare ? compare.ref : undefined));
  const extras = evMode === "none" ? await extrasFor(o, { batch, review }).then(({ evidence, ...rest }) => rest) : await extrasFor(o, { batch, review });
  if (batch && extras.batch) extras.batch.beforeUrl = await writeBeforePreviews(batch, o, out);
  if (extras.evidence) {
    if (evMode === "embed") extras.evidence = await embedEvidence(extras.evidence, o.loc.base);
    else if (!baseUrl) extras.evidence = { ...rebaseEvidence(extras.evidence, o.loc.base, dirname(out)), tested: extras.evidence.tested };
  }
  const [tokens, css, beats, model, comments, explorer, html] = await Promise.all(
    ["src/tokens.css", "src/explorer.css", "src/beats.js", "src/model.js", "src/comments.js", "src/explorer.js", "index.html"].map((f) => readFile(join(ROOT, f), "utf8")));
  const themeCss = theme ? await readFile(resolve(theme), "utf8") : "";
  // Bundle the modules (in dependency order) into one inline module.
  // Each module gets its own scope; imports become destructuring.
  const wrap = (name, src) => {
    const names = [...src.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
    const body = src.replace(/^import \{([^}]*)\} from "\.\/(\w+)\.js";$/gm, (_, ids, mod) => `const {${ids}} = __je_${mod};`).replace(/^export /gm, "");
    return `const __je_${name} = (() => {\n${body}\nreturn { ${names.join(", ")} };\n})();`;
  };
  const js = [wrap("beats", beats), wrap("model", model), wrap("comments", comments), wrap("explorer", explorer)].join("\n") + "\nconst { mount } = __je_explorer;";
  const safe = (s) => s.replace(/<\/(script|style)/gi, "<\\/$1");
  const boot = `const data = ${JSON.stringify(data)};
document.title = (data.project && data.project.name ? data.project.name + " · " : "") + "Journeys";
const extras = ${JSON.stringify(extras)};
mount(document.getElementById("app"), { data, extras, baseUrl: ${JSON.stringify(baseUrl || "")} || location.href });`;
  const page = html
    .replace(/<!--JE:STYLES-->[\s\S]*<!--\/JE:STYLES-->/, () => `<style>\n${safe(tokens)}\n${safe(css)}\n${safe(themeCss)}\n</style>`)
    .replace(/<!--JE:SCRIPT-->[\s\S]*<!--\/JE:SCRIPT-->/, () => `<script type="module">\n${safe(js)}\n${safe(boot)}\n</script>`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, page);
  console.log(`Wrote ${rel(out)}`);
}

switch (cmd) {
  case "init": await init(); break;
  case "status": await status(); break;
  case "validate": { const o = await open(args[0]); process.exit(report(o) ? 0 : 1); }
  case "serve": await serve(); break;
  case "build": await build(); break;
  case "split": await split(); break;
  case "join": await join_(); break;
  case "export": await exportCmd(); break;
  case "drift": await driftCmd(); break;
  case "results": await resultsCmd(); break;
  case "batch": await batchCmd(); break;
  case "comments": await commentsCmd(); break;
  default: console.log(USAGE); process.exit(cmd && cmd !== "help" && cmd !== "--help" ? 2 : 0);
}
