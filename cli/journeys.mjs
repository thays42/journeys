#!/usr/bin/env node
// journeys CLI. Node 18+, no dependencies.
import { createServer } from "node:http";
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { resolve, dirname, join, extname, basename, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, buildModel, testState } from "../src/model.js";
import { loadReview, saveReview, applyReview, importComments, reviewFile, STATUSES } from "../src/review.js";
import { locate, load, withFiles, rebasePreviews, FOLDER_NAMES } from "../src/store.js";
import { planJourney, toPlaywrightSpec, DEFAULT_ANCHOR_ATTR } from "../src/e2e.js";
import { drift as runDrift, driftReport, loadPlaywright } from "../src/drift.js";
import { check as runCheck, checkReport, planCheck, planStates } from "../src/check.js";
import { ingestPlaywright, saveRun, loadEvidence, pruneRuns, findReport, gitInfo, rebaseEvidence, RUNS_DIR } from "../src/runs.js";
import { isProductDir, loadProduct, derive, coverage as coverageOf, createModel } from "../src/product/index.js";
import { legacyDoc, reachedStates } from "../src/product/legacy.js";
import { numbers } from "../src/app/numbers.js";
import { createAppServer } from "../src/product/app-server.js";
import { validateProduct } from "../src/product/validate.js";
import { readFiles, readHistory, ensureIgnore, toText } from "../src/product/workspace.js";
import { readDraft, draftState, previewAccept } from "../src/product/drafts.js";
import { listRequests, claimNext, finish, fail, ask, sweep, startHeartbeat } from "../src/product/queue.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = `Usage: journeys <command> [path] [options]

path is a journeys folder (.journeys/, or any folder with project.json), or a
project folder that contains one. Default: the current folder, looking for
.journeys/, then journeys/. export, drift, results and check run on each use
case's main scenario.

  init     [dir] [--name NAME]           Create .journeys/project.json and use-cases/ (the product model)
  status   [path]                        Summary: journeys, gaps, tests, screens to build
  validate [path]                        Check everything; errors name the file to fix
  coverage [path] [use case] [--raw] [--json]  Open questions and unpredicted extensions (product model)
  history  [path] [--json] [-n N]        What changed: accepted and rejected drafts, edits, undos, replies
  draft check <folder>                   Check a draft folder (.journeys/drafts/<id>/) before marking a request done
  queue    list|next|done|fail|ask ...   Requests to Claude: list them, claim the next, answer one (journeys queue --help)
  serve    [path] [--port 4321] [--host 127.0.0.1] [--theme theme.css] [--root DIR]
  check    [path] [--use-case ID,...] [--shots DIR] [--timeout 1000] [--root DIR] [--json]
  build    [path] [-o journeys.html] [--theme theme.css] [--base-url URL] [--evidence link|embed|none]
  export   [path] --playwright [-o DIR] [--use-case ID,...] [--force] [--no-link] [--fixme]
  results  [path] [--report FILE] [--keep 10]   Read a Playwright JSON report into runs/
  comments [path] [--all] [--json]       Review comments (open and addressed), in review/comments.json
  comments add <use case> <text> [--step ID] [--author NAME] [path]
  comments reply <id> <text> [--status addressed|open|resolved] [--author NAME] [path]
  comments resolve <id> [--author NAME] [path]
  comments import <file> [path]          Add comments copied from a shared page
  drift    [path] [--url URL] [--use-case ID,...] [--timeout 3000] [--headed] [--wanted] [--json] [--no-capture] [--no-pace]

journeys <command> --help (or journeys help <command>) explains one command and its options.`;

// Per-command help: [usage lines, what it does, options]. Printed by --help, -h and "journeys help <command>".
const HELP = {
  init: [["init [dir] [--name NAME]"],
    "Creates .journeys/ in dir (default: the current folder) with a minimal project.json, an empty use-cases/\nand a .gitignore for what serve and the queue write.",
    { "--name NAME": "Project name. Default: the folder's name." }],
  history: [["history [path] [--json] [-n N]"],
    "Prints the product model's History (.journeys/history.jsonl), newest first, one line each: accepted,\nrejected and undone drafts, direct edits, replies read and discarded drafts.",
    { "--json": "Print the entries as JSON.",
      "-n N": "Show the newest N entries. Default 20." }],
  status: [["status [path]"],
    "Prints every journey by group with its status, frequency, gaps and test result, then test coverage and the\nscreens to build, ranked by how often the journeys that need them happen.", {}],
  coverage: [["coverage [path] [use case] [--raw] [--json]"],
    "Prints open questions and unpredicted extensions for the product model (use-cases/), for one use case or all,\nthen the product-level questions that are open.",
    { "--raw": "Ignore decisions and rules: open means asked and no extension answers it.",
      "--json": "Print everything derived from the model as JSON." }],
  draft: [["draft check <folder>"],
    `Checks a draft folder (.journeys/drafts/<id>/) against the product model it sits in: prints each group as
ready or stale (with the reasons), the items it closes and the count changes, and any validation errors the
draft would add. Exits 1 when the draft is invalid, stale or adds errors. Run it before journeys queue done.`, {}],
  queue: [["queue list", "queue next [--wait] [--timeout S] [--pid PID]", "queue done <id> [--draft DIR] [--reply TEXT] [--pid PID]",
    "queue fail <id> <message> [--pid PID]", "queue ask <id> <question> [--pid PID]"],
    `The request queue in .journeys/requests/ (product model), found from the current folder or --dir. list prints
each request with its status, kind, scope and age. next re-queues stalled requests, keeps a heartbeat for PID,
claims the oldest queued request and prints it as JSON ({} when there is none, or none before the timeout).
done, fail and ask answer a request you hold; done with --draft checks the draft as journeys draft check does
and refuses a stale or invalid one. A request you no longer hold is refused and its draft is discarded.`,
    { "--wait": "Wait until a request is queued (polls every second).",
      "--timeout S": "With --wait, stop waiting after S seconds and print {}.",
      "--pid PID": "The Claude session's process: it holds the claim and the heartbeat runs while it runs. Default: the parent process.",
      "--draft DIR": "The draft folder (or its id under .journeys/drafts/) that answers the request.",
      "--reply TEXT": "A reply to the request, with or without a draft.",
      "--dir PATH": "The product folder. Default: the current folder." }],
  validate: [["validate [path]"],
    "Checks the project and every journey. Errors name the file to fix and exit 1; warnings do not.\nIt reads files only: to check that previews render and taps have their anchors, use journeys check.", {}],
  serve: [["serve [path] [--port 4321] [--host 127.0.0.1] [--theme theme.css] [--root DIR]"],
    `Starts the explorer on a local server and prints its URL. Journey files are re-read on every page load.
Serves --root at /data/, so relative preview URLs work, and the explorer's files at /src/
(previews can import /src/screen-client.js).
For a product model (a .journeys folder with use-cases/) it serves the product explorer instead, with the
model's API (edits, drafts, requests to Claude, the Inbox) at /__product__ and live updates; --port and --host apply.`,
    { "--port N, -p N": "Port. Default 4321. 0 picks a free one.",
      "--host HOST": "Address to listen on. Default 127.0.0.1: this machine only. 0.0.0.0 listens on every interface, so other machines on the network can open it.",
      "--theme FILE": "A CSS file of --je-* tokens.",
      "--root DIR": "Folder served at /data/. Default: the current folder, or the journeys folder's parent if it is outside it." }],
  check: [["check [path] [--use-case ID,...] [--shots DIR] [--timeout 1000] [--root DIR] [--json]"],
    `Checks the mock previews in a headless browser, the way the explorer shows them. For every step of each
use case's main scenario on a screen with a preview, on every frame it applies to, it loads the preview with
the step's screen state, then sends the state at each beat. Each frame is loaded in its surface's colorScheme (light by default).
It fails when:
  a preview does not load (HTTP error),
  the page throws, reports a render error, or logs a console error or warning,
  a tap's anchor is not on the screen current at that beat exactly once (reported by the page with
  data-je-anchor, or fixed in screens.<name>.anchors). Taps on a point need no anchor.
Each failure names the use case, step, beat and screen. Exits 1 on any failure.
It starts its own server on a free local port, as serve does (previews do not run over file://), and
stops it when done. Needs the playwright package in the project or globally.`,
    { "--use-case ID,...": "Only these use cases (--journey also works).",
      "--shots DIR": "Load each screen state some scenario reaches once and write its screenshot: <screen>-<state>-<frame>.png.",
      "--timeout MS": "How long to wait for a tap's anchor to appear. Default 1000.",
      "--root DIR": "Folder served at /data/, as for serve.",
      "--json": "Print the results as JSON." }],
  build: [["build [path] [-o journeys.html] [--theme theme.css] [--base-url URL] [--evidence link|embed|none]"],
    "Writes one self-contained HTML file.",
    { "-o FILE, --out FILE": "Output file. Default journeys.html.",
      "--theme FILE": "A CSS file of --je-* tokens.",
      "--base-url URL": "Where the previews are hosted. Without it, relative preview URLs are rewritten to work from the output file's folder.",
      "--evidence MODE": "Live evidence (runs/): link (default), embed (screenshots and video in the file; large) or none." }],
  export: [["export [path] --playwright [-o DIR] [--use-case ID,...] [--force] [--no-link] [--fixme]"],
    `Writes one Playwright spec per use case, from its main scenario (an included use case's steps in place of
the include step): one test.step per step, beats as clicks and typing, checks as assertions. A use case's
"test" path is used when set. Every use case is a plain test, so use cases the app does not support yet fail. Specs capture a screenshot per step and action, when and where each tap landed,
and video. They run at the mock's pace: the times of each tap, typed character and step end are written
from the journey's beats, so export again (--force) after changing beats. JOURNEYS_PACE=0 in the
environment runs a spec without the waits. The first screen opens from the use case's "start".`,
    { "--playwright": "The format. Required; the only one so far.",
      "-o DIR, --out DIR": "Folder for specs of use cases with no \"test\" path. Default: e2e/journeys/ in the project.",
      "--use-case ID,...": "Only these use cases (--journey also works).",
      "--force": "Overwrite existing specs. Without it they are kept.",
      "--no-link": "Do not set \"test\" in the use case file.",
      "--fixme": "Export wanted use cases and use cases on missing screens as test.fixme (skipped) instead of failing." }],
  results: [["results [path] [--report FILE] [--keep 10]"],
    `Reads Playwright's JSON report (reporter ["json", { outputFile: "test-results/journeys.json" }]) and saves
results, screenshots and video as a run in the journeys folder's runs/. A test whose title starts with a use
case id ("uc-lists-01: ...", as export writes it) is that use case's main scenario.`,
    { "--report FILE": "The report. Default: test-results/journeys.json in the project or the current folder.",
      "--keep N": "Keep the newest N runs. Default 10." }],
  comments: [["comments [path] [--all] [--json]",
    "comments add <use case> <text> [--step ID] [--author NAME] [path]",
    "comments reply <id> <text> [--status addressed|open|resolved] [--author NAME] [path]",
    "comments resolve <id> [--author NAME] [path]",
    "comments import <file> [path]"],
    `Review comments live in one file, the journeys folder's review/comments.json; the explorer writes them under
serve. A comment is on a use case and one of its steps (a main or an extension step, by id), or on the use
case as a whole. Lists open and addressed comments. Reply to each with --status addressed once acted on; the
reviewer resolves it. import adds comments copied from a shared page ("-" reads stdin).`,
    { "--all": "Include resolved comments.",
      "--json": "Print as JSON.",
      "--step ID": "With add: the step the comment is on, by id (main or extension). Without it, the use case.",
      "--status S": "With reply: set the comment to addressed, open or resolved.",
      "--author NAME": "With add, reply and resolve: who is writing. Default Claude." }],
  drift: [["drift [path] [--url URL] [--use-case ID,...] [--timeout 3000] [--headed] [--wanted] [--json] [--no-capture] [--no-pace]"],
    `Walks each use case's main scenario on the running app with Playwright and reports screens, anchors and checks that no
longer match. Each use case starts from its "start" (route parameters, seed, storage). Saves screenshots
and video as a run, recorded at the mock's pace: each tap and each step waits for its time in the step's
beats, so the video plays like the walkthrough. Exits 1 on drift.
Needs the playwright package in the project or globally. To check mock previews instead, use journeys check.`,
    { "--url URL": "The running app. Default: app.url in project.json.",
      "--use-case ID,...": "Only these use cases (--journey also works).",
      "--timeout MS": "How long to wait for each anchor, URL and check. Default 3000.",
      "--headed": "Show the browser.",
      "--wanted": "Walk wanted use cases too.",
      "--json": "Print the results as JSON.",
      "--no-capture": "Do not save screenshots and video. The walk is then never paced.",
      "--no-pace": "Walk at full speed and still save the run. JOURNEYS_PACE=0 in the environment does the same.",
      "--keep N": "Keep the newest N runs. Default 10." }],
};
const PATH_HELP = "path: a journeys folder (.journeys/), or a project folder that contains one. Default: the current folder.";
function helpFor(name) {
  const [usage, what, options] = HELP[name];
  const w = Math.max(0, ...Object.keys(options).map((k) => k.length));
  return [usage.map((u, i) => `${i ? "       " : "Usage: "}journeys ${u}`).join("\n"), "", what,
    ...(Object.keys(options).length ? ["", "Options:", ...Object.entries(options).map(([k, v]) => `  ${k.padEnd(w)}  ${v}`)] : []),
    ...(usage.some((u) => u.includes("[path]")) ? ["", PATH_HELP] : [])].join("\n");
}

const args = process.argv.slice(2);
const cmd = args.shift();
// journeys <command> --help, journeys help <command>
if (cmd === "help" && HELP[args[0]]) { console.log(helpFor(args[0])); process.exit(0); }
if (HELP[cmd] && (args.includes("--help") || args.includes("-h"))) { console.log(helpFor(cmd)); process.exit(0); }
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

/** The project folder: the parent of .journeys/ (or journeys/), else where the journeys are. */
const projectRootOf = (loc) => (loc.kind === "folder" && FOLDER_NAMES.includes(basename(loc.dir)) ? dirname(loc.dir) : loc.base);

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

// ---- the product model: a .journeys folder with use-cases/

/** The located folder when it holds the product model, else null. */
async function productDir(arg) {
  let loc;
  try { loc = await locate(arg); } catch (e) { die(e.message); }
  return loc.kind === "folder" && (await isProductDir(loc.dir)) ? loc.dir : null;
}

/**
 * What export, drift, results, check and comments run on: an old-format journeys folder (validated as before),
 * or the product model as the old document (src/product/legacy.js: each use case's main scenario), with
 * product: { dir, project, useCases }. Exits 1 on validation errors.
 */
async function openRun(arg) {
  const dir = await productDir(arg);
  if (!dir) {
    const o = await open(arg);
    if (!report(o, { quiet: true })) process.exit(1);
    return o;
  }
  const { project, useCases, problems } = await loadProduct(dir);
  const { errors } = validateProduct(project, useCases);
  for (const p of problems) console.error(`error    ${p}`);
  for (const e of errors) console.error(`error    ${e}`);
  if (problems.length || errors.length) die(`${rel(dir)}: ${problems.length + errors.length} error(s).`);
  return { loc: { kind: "folder", dir, base: dir }, doc: legacyDoc(project, useCases), problems: [],
    sources: Object.fromEntries(useCases.map((u) => [u.id, join(dir, "use-cases", `${u.id}.json`)])),
    product: { dir, project, useCases } };
}

/** The value of --use-case ID,... (or the old --journey), read before the path. */
const idsOpt = () => opt("use-case") ?? opt("journey");
/** Those ids, after checking each names a journey of o (a use case in the product model). */
function onlyIds(o, raw) {
  const only = ids(raw);
  const unknown = only.filter((id) => !o.doc.journeys.some((j) => j.id === id));
  if (unknown.length) die(`Unknown ${o.product ? "use case" : "journey"}: ${unknown.join(", ")}`);
  return only;
}

async function productValidate(dir) {
  const { project, useCases, problems } = await loadProduct(dir);
  const { errors, warnings } = validateProduct(project, useCases);
  for (const w of warnings) console.warn(`warning  ${w}`);
  for (const p of problems) console.error(`error    ${p}`);
  for (const e of errors) console.error(`error    ${e}`);
  console.log(`${useCases.length} use cases, ${errors.length + problems.length} errors, ${warnings.length} warnings`);
  return !errors.length && !problems.length;
}

async function productStatus(dir) {
  const { project, useCases, problems } = await loadProduct(dir);
  for (const p of problems) console.error(`error    ${p}`);
  const d = derive(project, useCases);
  const goals = project.goals || {};
  const groups = new Map();
  for (const u of useCases) {
    const h = u.level === "subfunction" ? "Sub-functions" : u.goal ? (goals[u.goal] || {}).title || u.goal : "No goal";
    if (!groups.has(h)) groups.set(h, []);
    groups.get(h).push(u);
  }
  const order = [...groups.keys()].sort((a, b) => (a === "Sub-functions") - (b === "Sub-functions"));
  const w = Math.max(4, ...useCases.map((u) => u.id.length));
  for (const h of order) {
    console.log(h);
    for (const u of groups.get(h)) {
      const c = coverageOf(d, u.id);
      console.log(`  ${u.id.padEnd(w)}  ${(u.status || "wanted").padEnd(7)} ${d.useCases[u.id].layers.slice(1).join("+") || "sketch"}  ext ${c.extensions}  open ${c.open}  unpredicted ${c.unpredicted}  ${u.title || ""}`);
    }
  }
  const t = coverageOf(d);
  const openOf = (q) => Object.values(q).filter((s) => s === "open").length;
  console.log(`\nTotal: ${t.extensions} extensions, ${t.open} open, ${t.dismissed} dismissed, ${t.unpredicted} unpredicted`);
  console.log(`Screen questions: ${openOf(d.screenQuestions)} open of ${Object.keys(d.screenQuestions).length}`);
  console.log(`Condition questions: ${openOf(d.conditionQuestions)} open of ${Object.keys(d.conditionQuestions).length}`);
  return !problems.length;
}

async function coverageCmd() {
  const raw = flag("raw"), json = flag("json");
  const dir = await productDir(args[0]);
  if (!dir) die("journeys coverage needs the product model: a .journeys folder with use-cases/.");
  const { project, useCases, problems } = await loadProduct(dir);
  for (const p of problems) console.error(`error    ${p}`);
  const d = derive(project, useCases, { raw });
  if (json) { console.log(JSON.stringify(d, null, 1)); return; }
  const only = args[1];
  if (only && !d.useCases[only]) die(`No use case ${only}.`);
  const ids = only ? [only] : Object.keys(d.useCases);
  const w = Math.max(4, ...ids.map((x) => x.length));
  for (const id of ids)
    for (const c of d.useCases[id].candidates.filter((c) => c.status === "open"))
      console.log(`${id.padEnd(w)}  ${String(c.anchor).padEnd(10)} ${c.key}  ${c.question}`);
  console.log("Unpredicted:");
  const byId = new Map(useCases.map((u) => [u.id, u]));
  for (const id of ids) for (const x of d.useCases[id].unpredicted) {
    const e = (byId.get(id).extensions || []).find((e) => e.id === x) || {};
    const sug = d.useCases[id].suggestions[x];
    console.log(`  ${id} ${x}: ${e.when || ""}${sug ? `  (suggested: ${sug.join(", ")})` : ""}`);
  }
  if (!only) {
    const open = [...Object.entries(d.screenQuestions), ...Object.entries(d.conditionQuestions)].filter(([, s]) => s === "open").map(([k]) => k);
    if (open.length) { console.log("Product questions open:"); for (const k of open) console.log(`  ${k}`); }
  }
}

/** Print a draft folder's check (as journeys draft check does). Returns true when it is ready and adds no errors. */
async function checkDraft(folder, dir) {
  const d = await readDraft(folder);
  if (d.state === "invalid") { console.error(`invalid  ${d.error}`); return false; }
  const { files, problems } = await readFiles(dir);
  for (const p of problems) console.error(`error    ${p}`);
  const s = draftState(files, d);
  s.groups.forEach((g) => console.log(`${(g.ok ? "ready" : "stale").padEnd(6)} ${g.label}${g.ok ? "" : `: ${g.reasons.join("; ")}`}`));
  const ready = s.groups.map((g, i) => (g.ok ? i : -1)).filter((i) => i >= 0);
  let errors = [];
  if (ready.length) {
    const p = previewAccept(files, d, ready);
    errors = p.errors;
    if (p.counts) {
      for (const k of p.closes) console.log(`closes ${k}`);
      if (!p.closes.length && (d.answers || []).length) console.log("nothing left to close");
      const { before: b, after: a } = p.counts;
      console.log(`open ${b.open} → ${a.open}, extensions ${b.extensions} → ${a.extensions}, scenarios ${b.scenarios} → ${a.scenarios}${s.state === "stale" ? " (ready groups only)" : ""}`);
    }
  }
  for (const e of errors) console.error(`error    ${e}`);
  return s.state === "ready" && !errors.length;
}

async function draftCmd() {
  if (args[0] !== "check" || !args[1]) { console.error("Usage: journeys draft check <folder>"); process.exit(2); }
  let folder = resolve(args[1]);
  if (basename(folder) === "draft.json") folder = dirname(folder);
  let dir = dirname(folder);
  while (!(await isProductDir(dir))) {
    if (dirname(dir) === dir) die(`${rel(folder)} is not inside a product model (a .journeys folder with use-cases/).`);
    dir = dirname(dir);
  }
  process.exit((await checkDraft(folder, dir)) ? 0 : 1);
}

async function queueCmd() {
  const usage = () => { console.error(`Usage:\n${HELP.queue[0].map((u) => `  journeys ${u}`).join("\n")}`); process.exit(2); };
  const dirOpt = opt("dir");
  const pidOpt = opt("pid");
  const pid = pidOpt === undefined ? process.ppid : Number(pidOpt);
  if (!Number.isInteger(pid) || pid <= 0) die(`--pid needs a process id, not ${pidOpt}.`);
  const dir = await productDir(dirOpt);
  if (!dir) die("journeys queue needs the product model: a .journeys folder with use-cases/.");
  const [sub, id, ...rest] = args;
  const attempt = async (f) => { try { return await f(); } catch (e) { die(e.message); } };
  if (sub === "list") {
    const age = (t) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 1000));
      return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
    const scope = (sc) => (!sc ? "-" : [sc.useCase, sc.step, sc.candidates?.length ? `${sc.candidates.length} candidates` : ""].filter(Boolean).join(" ") || "-");
    const rows = (await listRequests(dir)).map((r) => [r.id, r.status + (r.note ? ` (${r.note})` : ""), r.kind || "-", scope(r.scope), r.created ? age(r.created) : "-"]);
    if (!rows.length) { console.log("No requests."); return; }
    const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
    for (const r of rows) console.log(r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i]))).join("  "));
    return;
  }
  if (sub === "next") {
    const wait = flag("wait");
    const timeoutOpt = opt("timeout");
    const timeout = timeoutOpt === undefined ? Infinity : Number(timeoutOpt);
    if (Number.isNaN(timeout) || timeout < 0) die(`--timeout needs seconds, not ${timeoutOpt}.`);
    const end = Date.now() + timeout * 1000;
    await startHeartbeat(dir, pid);
    for (;;) {
      await sweep(dir);
      const r = await claimNext(dir, { pid });
      if (r) { console.log(JSON.stringify(r, null, 2)); return; }
      if (!wait || Date.now() + 1000 > end) { console.log("{}"); return; }
      await new Promise((ok) => setTimeout(ok, 1000));
    }
  }
  if (!id) usage();
  if (sub === "done") {
    const draftOpt = opt("draft"), reply = opt("reply");
    if (draftOpt === undefined && reply === undefined) die("journeys queue done needs --draft, --reply or both.");
    let draft;
    if (draftOpt !== undefined) {
      let folder = (await exists(resolve(draftOpt))) ? resolve(draftOpt) : join(dir, "drafts", draftOpt);
      if (basename(folder) === "draft.json") folder = dirname(folder);
      if (resolve(dirname(folder)) !== resolve(dir, "drafts")) die(`${draftOpt} is not a draft folder in ${rel(join(dir, "drafts"))}/.`);
      if (!(await checkDraft(folder, dir))) die(`Not marked done: the draft is not ready. Fix it and run this again, or journeys queue fail ${id} <message>.`);
      draft = basename(folder);
    }
    const r = await attempt(() => finish(dir, id, { pid, draft, reply }));
    console.log(r.discarded ? `Request ${id} was cancelled; ${draft ? "the draft was" : "it was"} discarded to History.` : `done ${id}`);
    return;
  }
  if (sub === "fail" || sub === "ask") {
    const text = rest.join(" ").trim();
    if (!text) usage();
    await attempt(() => (sub === "fail" ? fail(dir, id, { pid, error: text }) : ask(dir, id, { pid, question: text })));
    console.log(`${sub === "fail" ? "failed" : "question"} ${id}`);
    return;
  }
  usage();
}

async function init() {
  const nameOpt = opt("name");
  const dir = resolve(args[0] || ".", ".journeys");
  if (await exists(join(dir, "project.json"))) die(`${rel(dir)}/project.json already exists.`);
  const name = nameOpt || basename(resolve(args[0] || "."));
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), toText({ project: { name } }));
  await ensureIgnore(dir);
  console.log(`Created ${rel(join(dir, "project.json"))} and ${rel(join(dir, "use-cases"))}/.
Next: add personas and goals to project.json, then use cases in use-cases/<id>.json (or ask Claude for a draft).`);
}

/** One History line's "what". */
function historyWhat(e) {
  const draftId = (d) => (d && typeof d === "object" ? d.id : d) || "?";
  switch (e.type) {
    case "edit": return `edit ${e.file || e.op?.file || "?"} ${e.op?.path || ""}`.trimEnd();
    case "accept": return `accept draft ${draftId(e.draft)} (${(e.writes || []).length} files)`;
    case "reject": return `reject draft ${draftId(e.draft)}${e.reason ? `: ${e.reason}` : ""}`;
    case "undo": return `undo ${e.of}`;
    case "reply": return `reply ${e.request}`;
    case "discard": return `discard ${e.request}`;
    default: return e.type || "?";
  }
}

async function historyCmd() {
  const json = flag("json");
  const nOpt = opt("n", "n");
  const n = nOpt === undefined ? 20 : Number(nOpt);
  if (!Number.isInteger(n) || n < 1) die(`-n needs a count, not ${nOpt}.`);
  const dir = await productDir(args[0]);
  if (!dir) die("journeys history needs the product model: a .journeys folder with use-cases/.");
  const entries = (await readHistory(dir)).reverse().slice(0, n);
  if (json) { console.log(JSON.stringify(entries, null, 2)); return; }
  if (!entries.length) { console.log("No history yet."); return; }
  const pad = (x) => String(x).padStart(2, "0");
  const when = (at) => { const d = new Date(at);
    return Number.isNaN(d.getTime()) ? "?".padEnd(16) : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const w = Math.max(...entries.map((e) => (e.type || "?").length));
  for (const e of entries) console.log(`${when(e.at)}  ${(e.type || "?").padEnd(w)}  ${historyWhat(e)}`);
}

async function status() {
  const dir = await productDir(args[0]);
  if (dir) process.exit((await productStatus(dir)) ? 0 : 1);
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
  const idsArg = idsOpt();
  if (!playwright) die("Usage: journeys export [path] --playwright [-o DIR] [--use-case ID,...] [--force] [--no-link]\nPlaywright is the only format so far.");
  const o = await openRun(args[0]);
  const { doc, loc, sources } = o;
  const only = onlyIds(o, idsArg);
  const projectRoot = projectRootOf(loc);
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
  const o = await openRun(args[0]);
  const projectRoot = projectRootOf(o.loc);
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
  if (unmatched.length) console.log(`  Not ${o.product ? "use cases (title does not start with a use case id)" : "journeys (title does not start with a journey id)"}: ${unmatched.length}`);
}

async function driftCmd() {
  const url = opt("url");
  const idsArg = idsOpt();
  const timeout = Number(opt("timeout") || 3000);
  const headed = flag("headed");
  const asJson = flag("json");
  const includeWanted = flag("wanted");
  const noCapture = flag("no-capture");
  const noPace = flag("no-pace");
  const keep = Number(opt("keep") || 10);
  const o = await openRun(args[0]);
  const { doc } = o;
  const only = onlyIds(o, idsArg);
  const appUrl = url || (doc.app && doc.app.url);
  if (!appUrl) die("No app URL. Pass --url http://localhost:3000 or set app.url in project.json.");
  const playwright = loadPlaywright([process.cwd(), projectRootOf(o.loc)]);
  if (!playwright) die("drift needs Playwright. Install it in the project:\n  npm i -D playwright && npx playwright install chromium\nOr walk the journey with Playwright MCP (see the test skill).");
  let results;
  try {
    const capture = noCapture ? null : { base: o.loc.base, at: new Date(), git: await gitInfo(o.loc.base) };
    results = await runDrift(doc, { playwright, url: appUrl, anchorAttr: (doc.app && doc.app.anchorAttr) || DEFAULT_ANCHOR_ATTR, ids: only, timeout, headed, includeWanted, capture, pace: !noPace });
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

/** Extra data for the explorer: evidence (latest run per journey), which journeys have a test file, review comments. */
async function extrasFor(o, { review, writable = false } = {}) {
  const evidence = await loadEvidence(o.loc.base);
  evidence.tested = (await testCoverage(o)).with;
  const out = { evidence };
  if (review) out.review = { ...review, writable, endpoint: writable ? "/__review__" : null };
  return out;
}

const W = (n, s) => String(s).padEnd(n);
/** A comment's place, and the step it is on (or null): "uc-lists-01 · step 2a.1 (o1)", or the old "j-x-01 · step 2". */
function placeOf(c, o) {
  if (!c.useCase) {
    const j = o.doc.journeys.find((x) => x.id === c.journey);
    return { head: [c.journey, c.step ? `step ${c.step}` : "journey"], st: j && c.step ? j.steps[c.step - 1] : null };
  }
  const p = o.product;
  const u = p && (o.model ||= createModel(p.project, p.useCases)).ucs.get(c.useCase);
  if (!c.step) return { head: [c.useCase, "use case"], st: null };
  const label = u && numbers(u).step.get(c.step);
  const st = u && [...(u.steps || []), ...(u.extensions || []).flatMap((e) => (e && e.steps) || [])].find((x) => x && x.id === c.step);
  return { head: [c.useCase, `step ${label ? `${label} (${c.step})` : c.step}`], st: st || null };
}

function printComment(c, o) {
  const { head, st } = placeOf(c, o);
  const where = [...head, c.beat != null && st && st.beats && st.beats[c.beat] ? `beat ${c.beat + 1} (${Object.keys(st.beats[c.beat]).filter((k) => k !== "label" && k !== "ms")[0]})` : null, c.source === "live" ? "live" : null].filter(Boolean).join(" · ");
  console.log(`${W(9, c.id)} ${W(10, c.status)} ${where}`);
  if (st) console.log(`          step: ${st.actor}: ${st.action || ""}${st.response ? ` -> ${st.response}` : ""}${st.screen ? ` [${st.screen}]` : ""}`);
  if (c.element && (c.element.anchor || c.element.text || c.element.selector)) console.log(`          element: ${[c.element.anchor && `anchor "${c.element.anchor}"`, c.element.text && `"${c.element.text}"`, !c.element.anchor && c.element.selector].filter(Boolean).join(" ")}`);
  else if (c.point) console.log(`          point: ${c.point.join(", ")}`);
  console.log(`          ${c.author}: ${c.text.replace(/\n/g, "\n          ")}`);
  for (const r of c.replies) console.log(`            ${r.author}${r.status ? ` [${r.status}]` : ""}${r.text ? `: ${r.text.replace(/\n/g, " ")}` : ""}`);
}

async function commentsCmd() {
  const sub = ["add", "reply", "resolve", "import"].includes(args[0]) ? args.shift() : null;
  const all = flag("all"), asJson = flag("json");
  const statusOpt = opt("status"), stepOpt = opt("step"), author = opt("author") || "Claude";
  const usage = (u) => die(`Usage: journeys ${HELP.comments[0].find((x) => x.startsWith(`comments ${u}`))}`);
  let id, text, file, uc;
  if (sub === "add") { uc = args.shift(); text = args.shift(); if (!uc || !text) usage("add"); }
  if (sub === "reply") { id = args.shift(); text = args.shift(); if (!id || !text) usage("reply"); }
  if (sub === "resolve") { id = args.shift(); if (!id) usage("resolve"); }
  if (sub === "import") { file = args.shift(); if (!file) usage("import"); }
  if (statusOpt && !STATUSES.includes(statusOpt)) die(`--status must be ${STATUSES.join(", ")}`);
  const o = await openRun(args[0]);
  const base = o.loc.base, where = rel(reviewFile(base));
  let review = await loadReview(base);
  const save = async (r) => { try { review = r(); } catch (e) { die(e.message); } await saveReview(base, review); };
  if (sub === "add") {
    if (!o.product) die("journeys comments add needs the product model: a .journeys folder with use-cases/.");
    const u = createModel(o.product.project, o.product.useCases).ucs.get(uc);
    if (!u) die(`No use case ${uc}.`);
    const label = stepOpt ? numbers(u).step.get(stepOpt) : null;
    if (stepOpt && !label) die(`No step ${stepOpt} in ${uc}.`);
    await save(() => applyReview(review, { op: "add", comment: { useCase: uc, step: stepOpt || null, text, author } }));
    console.log(`Added ${review.comments.at(-1).id} on ${uc}${label ? ` step ${label} (${stepOpt})` : ""}. ${where}`);
    return;
  }
  if (sub === "reply") {
    await save(() => applyReview(review, { op: "reply", id, text, author, status: statusOpt }));
    console.log(`Replied to ${id}${statusOpt ? ` and marked it ${statusOpt}` : ""}. ${where}`);
    return;
  }
  if (sub === "resolve") {
    await save(() => applyReview(review, { op: "status", id, status: "resolved", author }));
    console.log(`Resolved ${id}. ${where}`);
    return;
  }
  if (sub === "import") {
    let incoming;
    try { const raw = JSON.parse(await readFile(file === "-" ? 0 : file, "utf8")); incoming = raw.comments || raw; } catch (e) { die(`Cannot read ${file}: ${e.message}`); }
    let r;
    await save(() => (r = importComments(review, incoming)).review);
    console.log(`Imported ${r.added} comment${r.added === 1 ? "" : "s"} and ${r.replies} repl${r.replies === 1 ? "y" : "ies"} into ${where}.`);
    return;
  }
  const list = review.comments.filter((c) => all || c.status !== "resolved");
  if (asJson) { console.log(JSON.stringify({ comments: list }, null, 2)); return; }
  const n = (st) => review.comments.filter((c) => c.status === st).length;
  console.log(`${n("open")} open, ${n("addressed")} addressed, ${n("resolved")} resolved. ${where}`);
  for (const c of list) { console.log(""); printComment(c, o); }
}

/** The URL a server listening on host:port is reachable at from this machine. */
function reachableUrl(host, port) {
  const h = !host || host === "0.0.0.0" || host === "::" ? "localhost" : host.includes(":") ? `[${host}]` : host;
  return `http://${h}:${port}/`;
}

/**
 * Start the explorer's server. Used by serve and, on a free loopback port, by check.
 * Returns { server, url, dataUrl (path of the journeys data, which relative previews resolve against), root }.
 */
async function startServer(o, { port = 4321, host = "127.0.0.1", theme, rootOpt } = {}) {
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
  const server = createServer(async (req, res) => {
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
            const next = applyReview(await loadReview(o.loc.base), action);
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
      res.end(JSON.stringify(await extrasFor(cur, { review: await loadReview(o.loc.base), writable: true })));
    }
    else if (p === "/_theme.css" && themePath) { res.writeHead(200, { "content-type": "text/css", "cache-control": "no-store" }); res.end(await readFile(themePath)); }
    else if (p.startsWith("/src/")) await sendFile(res, join(ROOT, "src"), p.slice(5), req);
    else if (p.startsWith("/data/")) await sendFile(res, root, p.slice(6), req);
    else { res.writeHead(404).end("Not found"); }
  });
  try {
    await new Promise((ok, no) => { server.once("error", no); server.listen(port, host, ok); });
  } catch (e) {
    die(e.code === "EADDRINUSE" ? `Port ${port} on ${host} is in use. Pass --port.` : `Cannot listen on ${host}:${port}: ${e.message}`);
  }
  return { server, url: reachableUrl(host, server.address().port), dataUrl, root };
}

/** serve for a product folder: the explorer, the product API and live updates (src/product/app-server.js). */
async function productServe(dir, { port, host }) {
  const server = createServer(createAppServer(dir).handle);
  try {
    await new Promise((ok, no) => { server.once("error", no); server.listen(port, host, ok); });
  } catch (e) {
    die(e.code === "EADDRINUSE" ? `Port ${port} on ${host} is in use. Pass --port.` : `Cannot listen on ${host}:${port}: ${e.message}`);
  }
  const every = host === "0.0.0.0" || host === "::";
  console.log(`Journeys: ${reachableUrl(host, server.address().port)}  (${every ? "listening on every interface, " : ""}product model: ${rel(dir)})`);
}

async function serve() {
  const portOpt = opt("port", "p");
  const port = portOpt === undefined ? 4321 : Number(portOpt);
  const host = opt("host") || "127.0.0.1";
  const theme = opt("theme");
  const rootOpt = opt("root");
  if (!Number.isInteger(port) || port < 0 || port > 65535) die("--port must be a number from 0 to 65535.");
  const pdir = await productDir(args[0]);
  if (pdir) return productServe(pdir, { port, host });
  const o = await open(args[0]);
  report(o);
  const { url, root } = await startServer(o, { port, host, theme, rootOpt });
  const every = host === "0.0.0.0" || host === "::";
  console.log(`Journeys: ${url}  (${every ? "listening on every interface, " : ""}data: ${rel(o.loc.kind === "folder" ? o.loc.dir : o.loc.file)}, root: ${rel(root)})`);
}

async function checkCmd() {
  const idsArg = idsOpt();
  const shotsOpt = opt("shots");
  const timeout = Number(opt("timeout") || 1000);
  if (!(timeout >= 0)) die("--timeout must be a number of milliseconds.");
  const rootOpt = opt("root");
  const asJson = flag("json");
  const o = await openRun(args[0]);
  const { doc } = o;
  const only = onlyIds(o, idsArg);
  const playwright = loadPlaywright([process.cwd(), projectRootOf(o.loc)]);
  if (!playwright) die("check needs Playwright. Install it in the project:\n  npm i -D playwright && npx playwright install chromium\nWithout it, play the journeys in the explorer (journeys serve) and watch each tap.");
  // The product model: each use case's main scenario; --shots loads each reached screen state once, not each step.
  const plan = o.product && shotsOpt
    ? [...planCheck(doc, { ids: only }).map((st) => ({ ...st, shot: false })), ...planStates(doc, reachedStates(o.product.project, o.product.useCases, { ids: only }))]
    : undefined;
  const { server, url, dataUrl } = await startServer(o, { port: 0, host: "127.0.0.1", rootOpt });
  let results;
  try {
    results = await runCheck(doc, { playwright, baseUrl: new URL(dataUrl, url).href, ids: only, plan, shots: shotsOpt ? resolve(shotsOpt) : null, timeout });
  } catch (e) { server.close(); die(`check: ${e.message.split("\n")[0]}`); }
  server.close();
  if (asJson) console.log(JSON.stringify(results, null, 2));
  else {
    for (const l of checkReport(results)) console.log(l);
    if (shotsOpt) console.log(`Screenshots: ${rel(resolve(shotsOpt)).startsWith("..") ? resolve(shotsOpt) : rel(resolve(shotsOpt))}/`);
  }
  process.exit(results.some((r) => r.status === "failed") ? 1 : 0);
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
  if (!["link", "embed", "none"].includes(evMode)) die("--evidence must be link, embed or none");
  const o = await open(args[0]);
  if (!report(o)) process.exit(1);
  const data = { ...o.doc, screens: baseUrl ? o.doc.screens : rebasePreviews(o.doc.screens, o.loc.base, dirname(out)) };
  const review = await loadReview(o.loc.base);
  const extras = evMode === "none" ? await extrasFor(o, { review }).then(({ evidence, ...rest }) => rest) : await extrasFor(o, { review });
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
  case "validate": {
    const dir = await productDir(args[0]);
    if (dir) process.exit((await productValidate(dir)) ? 0 : 1);
    const o = await open(args[0]); process.exit(report(o) ? 0 : 1);
  }
  case "coverage": await coverageCmd(); break;
  case "history": await historyCmd(); break;
  case "draft": await draftCmd(); break;
  case "queue": await queueCmd(); break;
  case "serve": await serve(); break;
  case "check": await checkCmd(); break;
  case "build": await build(); break;
  case "export": await exportCmd(); break;
  case "drift": await driftCmd(); break;
  case "results": await resultsCmd(); break;
  case "comments": await commentsCmd(); break;
  default:
    if (cmd && !["help", "--help", "-h"].includes(cmd)) { console.error(`Unknown command: ${cmd}\n\n${USAGE}`); process.exit(2); }
    console.log(USAGE);
}
