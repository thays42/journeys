// `journeys tutorial`: the explorer on a sandbox copy of a model, with the coach panel and the scripted Claude.
// The sandbox is <work>/project/.journeys. Each chapter starts from a fixture: "empty" (a new project), "concepts"
// (where chapter 1 ends) or "todo" (the full todo example). Resetting swaps the sandbox and the explorer reconnects.
import { cp, mkdir, readFile, rm, writeFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createAppServer } from "./app-server.js";
import { hostAllowed, pathOf } from "./server.js";
import { startTutor } from "./tutor-claude.js";
import { toText, ensureIgnore, writeAtomic } from "./workspace.js";
import { SCHEMA_URLS } from "./index.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const TODO = resolve(ROOT, "examples/todo");
export const FIXTURES = ["empty", "concepts", "todo"];
const NAME = "Todo";
const DESCRIPTION = "A todo app for two people who share lists. Built step by step in the Journeys tutorial.";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };

/** The requests the todo example ships with, as committed (a local run of the example may have changed its copies). */
const TODO_REQUESTS = [
  { id: "rq-20261210-0001", created: "2026-12-10T09:30:00Z", scope: { useCase: "uc-lists-02", step: "archive", candidates: ["object:list:archived>deleted"] },
    kind: "draft-extension", text: "Draft an extension for: the archived list is deleted after 30 days. What does Alex see?", status: "queued", requeues: 0 },
  { id: "rq-20261210-0002", created: "2026-12-10T09:40:00Z", scope: { useCase: "uc-together-05", step: "tick", candidates: ["object:task:done>open"] },
    kind: "draft-extension", text: "Draft an extension for: Sam unticks a task at home while Alex, offline, has it ticked.", status: "question",
    question: "Sam unticks Eggs at home while Alex's phone, offline, still has Eggs ticked. When Alex is back online, which wins: Sam's untick (it came later) or Alex's tick (Alex has the eggs in the basket)?", requeues: 0 },
  { id: "rq-20261210-0003", created: "2026-12-10T09:50:00Z", scope: { useCase: "uc-lists-03" }, kind: "ask",
    text: "Why does Copy a list for the next trip have no open questions?", status: "done",
    reply: "It is a sketch: steps and one extension, but no screens, objects or roles yet, so the model has nothing to ask. Give its steps screens and objects and the questions start.", requeues: 0 },
];

/** Where chapter 1 ends: the persona, the goal and a first use case with a trigger, made on the start page. */
export const CONCEPTS = {
  project: {
    $schema: SCHEMA_URLS.project,
    project: { name: NAME, description: DESCRIPTION },
    personas: { sam: { label: "Sam" } },
    goals: { "stay-on-top": { title: "Stay on top of what I've promised people", personas: ["sam"] } },
  },
  useCase: {
    id: "uc-stay-01", title: "Capture a task", goal: "stay-on-top",
    steps: [
      { action: "Tap + and type the task.", id: "s1" },
      { action: "Tap Save.", id: "s2" },
    ],
    trigger: "Someone asks Sam for something in a meeting.",
    outcome: "The task is on today's list.",
  },
};

/** Fill dir (a project folder) with a fixture. */
export async function writeFixture(dir, fixture) {
  const j = join(dir, ".journeys");
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  await mkdir(join(j, "use-cases"), { recursive: true });
  if (fixture === "todo") {
    for (const f of ["README.md", "app", "screens"]) if (await exists(join(TODO, f))) await cp(join(TODO, f), join(dir, f), { recursive: true });
    const src = join(TODO, ".journeys");
    // Only the committed kinds of file: not the History, later.json or serve state a local run of the example wrote.
    for (const f of ["project.json", "use-cases", "drafts", "notes", "review"]) if (await exists(join(src, f))) await cp(join(src, f), join(j, f), { recursive: true });
    await mkdir(join(j, "requests"), { recursive: true });
    for (const r of TODO_REQUESTS) await writeFile(join(j, "requests", `${r.id}.json`), toText(r));
  } else if (fixture === "concepts") {
    await writeFile(join(j, "project.json"), toText(CONCEPTS.project));
    await writeFile(join(j, "use-cases", `${CONCEPTS.useCase.id}.json`), toText(CONCEPTS.useCase));
  } else {
    await writeFile(join(j, "project.json"), toText({ $schema: SCHEMA_URLS.project, project: { name: NAME, description: DESCRIPTION } }));
  }
  await ensureIgnore(j);
}

const readJson = async (f) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return null; } };

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

/**
 * The tutorial server for the work folder work: { handle(req, res), close, ready, dir() }.
 * Progress ({ chapter, step, fixture }) is kept in <work>/progress.json, so stopping and starting again goes on where
 * the learner was. opts.fresh starts over; opts.thinkMs is how long the scripted Claude "thinks".
 */
export async function createTutorialServer(work, { fresh = false, thinkMs = 2500, pollMs = 1000 } = {}) {
  const project = join(work, "project");
  const progressFile = join(work, "progress.json");
  await mkdir(work, { recursive: true });
  const snaps = join(work, "snaps");
  if (fresh) { await rm(progressFile, { force: true }); await rm(snaps, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
  let progress = (await readJson(progressFile)) || { chapter: 0, step: 0, fixture: "empty", done: [] };
  if (fresh || !(await exists(join(project, ".journeys", "project.json")))) {
    await writeFixture(project, progress.fixture || "empty");
  }
  // One write at a time, each atomic: two quick saves must not interleave into a broken file.
  let saving = Promise.resolve();
  const saveProgress = () => (saving = saving.then(() => writeAtomic(progressFile, toText(progress))).catch(() => {}));
  await saveProgress();

  const settings = { tutorial: "/__tutorial__" };
  let app = createAppServer(join(project, ".journeys"), { root: project, settings });
  let swapping = null;
  const tutor = startTutor(() => (swapping ? null : join(project, ".journeys")), { thinkMs, pollMs });

  /** Replace the sandbox with write(): the explorer and the scripted Claude stop, the files change, both start again. */
  async function swap(write) {
    swapping = (async () => {
      await tutor.idle();
      app.close();
      await write();
      app = createAppServer(join(project, ".journeys"), { root: project, settings });
      await app.ready;
    })();
    try { await swapping; } finally { swapping = null; }
    tutor.beatNow();
  }

  async function reset(fixture) {
    if (!FIXTURES.includes(fixture)) throw new Error(`fixture must be one of ${FIXTURES.join(", ")}`);
    await swap(() => writeFixture(project, fixture));
    progress = { ...progress, fixture };
    await saveProgress();
  }

  // Snapshots: the whole sandbox as it was when a step started, by key (chapter-step id), with the page it was on.
  // Back, Reset this step and the chapter menu restore them.
  const snapDir = (key) => {
    if (typeof key !== "string" || !/^[a-z0-9][a-z0-9-]{0,80}$/i.test(key)) throw new Error("key must be letters, digits and dashes");
    return join(snaps, key);
  };
  async function snapshot(key, hash) {
    const d = snapDir(key);
    if (swapping) await swapping.catch(() => {});
    await tutor.idle();
    await rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    await mkdir(d, { recursive: true });
    await cp(project, join(d, "project"), { recursive: true });
    await writeFile(join(d, "meta.json"), toText({ hash: typeof hash === "string" ? hash.slice(0, 300) : "", fixture: progress.fixture }));
  }
  async function restore(key) {
    const d = snapDir(key);
    const meta = await readJson(join(d, "meta.json"));
    if (!meta) return null;
    await swap(async () => {
      await rm(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      await cp(join(d, "project"), project, { recursive: true });
    });
    progress = { ...progress, fixture: meta.fixture || progress.fixture };
    await saveProgress();
    return meta;
  }
  const snapList = async () => { try { return (await readdir(snaps)).sort(); } catch { return []; } };

  async function tutorialApi(req, res) {
    if (req.method === "GET") { json(res, 200, { ok: true, progress, snaps: await snapList() }); return; }
    const okType = /^application\/json\b/.test(req.headers["content-type"] || "");
    const okOrigin = !req.headers.origin || req.headers.origin === `http://${req.headers.host}`;
    if (req.method !== "POST" || !okType || !okOrigin) { json(res, 403, { ok: false, error: "Changes can only be saved from this page." }); return; }
    let body = "";
    for await (const c of req) { body += c; if (body.length > 1e5) { json(res, 413, { ok: false, error: "Too large" }); return; } }
    let b;
    try { b = JSON.parse(body); } catch { json(res, 400, { ok: false, error: "The body is not JSON." }); return; }
    if (!isObj(b)) { json(res, 400, { ok: false, error: "The body must be a JSON object." }); return; }
    try {
      if (b.action === "progress") {
        const n = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
        progress = { ...progress, chapter: n(b.chapter), step: n(b.step), ...(Array.isArray(b.done) ? { done: b.done.filter((x) => typeof x === "string").slice(0, 200) } : {}) };
        await saveProgress();
      } else if (b.action === "reset") await reset(b.fixture);
      else if (b.action === "snapshot") await snapshot(b.key, b.hash);
      else if (b.action === "restore") {
        const meta = await restore(b.key);
        if (!meta) { json(res, 404, { ok: false, missing: true, error: `No snapshot ${b.key}` }); return; }
        json(res, 200, { ok: true, progress, hash: meta.hash }); return;
      } else if (b.action === "forget") {
        // Snapshots after a change made with the coach hidden no longer follow from it.
        await rm(snaps, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      } else { json(res, 400, { ok: false, error: "action must be progress, reset, snapshot, restore or forget" }); return; }
      json(res, 200, { ok: true, progress });
    } catch (e) { json(res, 400, { ok: false, error: e.message }); }
  }

  async function handle(req, res) {
    if (!hostAllowed(req)) { res.writeHead(403, { "content-type": "text/plain" }).end("This page answers only on this machine's own address."); return; }
    if (pathOf(req) === "/__tutorial__") { await tutorialApi(req, res); return; }
    if (swapping) await swapping.catch(() => {});
    return app.handle(req, res);
  }

  return {
    handle,
    ready: app.ready,
    dir: () => join(project, ".journeys"),
    reset,
    snapshot,
    restore,
    close: async () => { tutor.stop(); app.close(); await tutor.idle(); },
  };
}

/** The use cases folder's file names (tests). */
export const useCaseFiles = async (dir) => { try { return (await readdir(join(dir, "use-cases"))).sort(); } catch { return []; } };
