// The sample data the Journeys previews draw (examples/journeys/screens/explorer.html).
//
// It reads the sample product in .journeys/ beside this file (a frozen copy of the todo example, with drafts,
// requests, History and comments), and writes product.json: what GET /__product__ answers for it, once as it is
// ("base") and once per named variant. Each variant is a copy of the sample changed the way the explorer or Claude
// would change it (a request claimed, a draft accepted, a branch decided), read back with the same code serve uses.
// It also stores the answers serve would give to the previews' POSTs that show something: the Accept preview of each
// draft and group, and Undo of each History entry.
//
//   node examples/journeys/sample/snapshot.mjs           write product.json
//   node examples/journeys/sample/snapshot.mjs --check   exit 1 when product.json is out of date
import { cp, mkdtemp, readFile, rm, writeFile, readdir, rename, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { productData } from "../../../src/product/server.js";
import { readDrafts, previewAccept, acceptDraft, undoAccept } from "../../../src/product/drafts.js";
import { decideMany, applyEdit, undoEntry } from "../../../src/product/edits.js";
import { readFiles, writeFiles, readHistory } from "../../../src/product/workspace.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLE = join(HERE, ".journeys");
const OUT = join(HERE, "product.json");
const AT = "2026-12-10T10:30:00.000Z";

const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));
const writeJson = (f, v) => writeFile(f, JSON.stringify(v, null, 2) + "\n");

// ---- changes a variant can make to its copy of the sample

const rmDraft = (dir, id) => rm(join(dir, "drafts", id), { recursive: true, force: true });
const rmRequest = (dir, id) => rm(join(dir, "requests", `${id}.json`), { force: true });
async function setRequest(dir, id, patch, { working = false } = {}) {
  const f = join(dir, "requests", `${id}.json`);
  const r = { ...(await readJson(f)), ...patch };
  for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k];
  await writeJson(f, r);
  if (working) await rename(f, join(dir, "requests", `${id}.working.json`));
}
async function edit(dir, fn) {
  const { files } = await readFiles(dir);
  const r = fn(files);
  if (r.ok === false || (r.failed && r.failed.length)) throw new Error(`variant edit failed: ${JSON.stringify(r.error || r.failed || r.conflict)}`);
  await writeFiles(dir, files, r.files);
}
async function accept(dir, id, opts) {
  const r = await acceptDraft(dir, id, opts);
  if (!r.ok) throw new Error(`accept ${id}: ${r.errors.join("; ")}`);
}
async function addDraft(dir, draft) {
  await mkdir(join(dir, "drafts", draft.id), { recursive: true });
  await writeJson(join(dir, "drafts", draft.id, "draft.json"), draft);
}

/** The state of the model right after journeys init: a name, no use cases, nothing else. */
async function firstRun(dir) {
  for (const sub of ["use-cases", "drafts", "requests", "review"]) await rm(join(dir, sub), { recursive: true, force: true });
  await rm(join(dir, "history.jsonl"), { force: true });
  await mkdir(join(dir, "use-cases"));
  await writeJson(join(dir, "project.json"), { project: { name: "Todo" } });
}

/** The draft an interview ends with: the whole sample model, one group for project.json and one per use case. */
async function interviewDraft() {
  const project = await readJson(join(SAMPLE, "project.json"));
  const names = (await readdir(join(SAMPLE, "use-cases"))).sort();
  const groups = [{
    label: "Project: surfaces, personas, goals, screens, objects, conditions, rules",
    ops: [
      { op: "replace", file: "project.json", path: "/project", base: { name: "Todo" }, value: project.project },
      ...Object.keys(project).filter((k) => k !== "project" && k !== "$schema").map((k) => ({ op: "add", file: "project.json", path: `/${k}`, value: project[k] })),
    ],
  }];
  for (const n of names) {
    const u = await readJson(join(SAMPLE, "use-cases", n));
    delete u.decisions;
    groups.push({ label: `Use case ${u.id}: ${u.title}`, ops: [{ op: "create-file", file: `use-cases/${n}`, value: u }] });
  }
  return {
    id: "d-interview", created: "2026-12-08T17:20:00Z",
    summary: `First model from the interview: ${names.length} use cases, ${Object.keys(project.screens).length} screens, ${Object.keys(project.objects).length} objects.`,
    answers: [], groups,
  };
}

/** Decide every open question of the sample not applicable: what Coverage shows when nothing is open. */
function decideAll(files, derived) {
  const list = [];
  for (const [uc, d] of Object.entries(derived.useCases)) for (const c of d.candidates) if (c.status === "open") list.push({ useCase: uc, key: c.key });
  for (const [k, s] of [...Object.entries(derived.screenQuestions), ...Object.entries(derived.conditionQuestions)]) if (s === "open") list.push({ key: k });
  return decideMany(files, list.map((x) => ({ ...x, decision: "not-applicable", reason: "Not in the first release." })));
}

// ---- the variants: name -> { change(dir), worker, outside }
// worker: the Claude session as the header shows it (the heartbeat is not part of the sample): "listening" or "absent".

const DECIDE_ONE = { useCase: "uc-lists-01", key: "object:person:invited>none", reason: "Sam can only pick people already on Todo; others get a link." };
const EDIT_ONE = { file: "use-cases/uc-tasks-03.json", path: "/steps/@tick/action", base: "Tick off each task as it gets done.", value: "Tick off each task as soon as it is done." };

export const VARIANTS = {
  base: {},
  // uc-queue-01: the owner asks; Claude claims it; Claude drafts it (base) or fails.
  "before-ask": { change: async (d) => { await rmDraft(d, "d-due-gaps"); await rmRequest(d, "rq-20261210-0004"); } },
  asked: { change: async (d) => { await rmDraft(d, "d-due-gaps"); await setRequest(d, "rq-20261210-0004", { created: AT, status: "queued", draft: undefined, finished: undefined }); } },
  claimed: { change: async (d) => { await rmDraft(d, "d-due-gaps"); await setRequest(d, "rq-20261210-0004", { created: AT, status: "working", claimedBy: 4242, claimed: AT, heartbeat: AT, draft: undefined, finished: undefined }, { working: true }); } },
  failed: { change: async (d) => { await rmDraft(d, "d-due-gaps"); await setRequest(d, "rq-20261210-0004", { created: AT, status: "failed", draft: undefined, finished: AT, error: "The draft did not pass journeys draft check: done-meanwhile names the screen state Task detail: finished-elsewhere, which is not in project.json." }); } },
  // uc-review-01: the draft accepted whole, or one group of it.
  accepted: { change: (d) => accept(d, "d-due-gaps") },
  "one-group": { change: (d) => accept(d, "d-due-gaps", { groups: [2] }) },
  "rest-accepted": { change: (d) => accept(d, "d-snooze-copy", { rest: true }) },
  // A draft Accept refuses: it continues in a use case that is not written yet.
  "bad-draft": { change: (d) => addDraft(d, {
    id: "d-share-link", created: "2026-12-10T10:20:00Z", summary: "Share by link when Alex is not on Todo.", answers: [],
    groups: [{ label: "Extension link", ops: [{ op: "add", file: "use-cases/uc-lists-01.json", path: "/extensions/-", refs: ["#/steps/@pick"],
      value: { id: "link", at: "pick", when: "Sam shares a link instead.", steps: [{ id: "ln1", action: "Tap Copy link.", response: "The link is copied.", screen: "Share sheet" }],
        end: { continues: "uc-lists-04" } } }] }],
  }) },
  // uc-edit-01: a ready draft that changes the field the owner is about to edit.
  "field-draft": { change: async (d) => {
    const u = await readJson(join(d, "use-cases", "uc-tasks-03.json"));
    await addDraft(d, {
      id: "d-tick-words", created: "2026-12-10T10:25:00Z", summary: "Say what Today does when the last task is ticked.", answers: [],
      groups: [{ label: "Step tick response", ops: [{ op: "replace", file: "use-cases/uc-tasks-03.json", path: "/steps/@tick/response",
        base: u.steps.find((s) => s.id === "tick").response, value: "Each one is struck through; the last one swaps Today for the all-done screen with a short cheer." }] }],
    });
  } },
  // uc-decide-01: one branch decided not applicable; every branch decided.
  "decided-one": { change: (d) => edit(d, (files) => decideMany(files, [{ ...DECIDE_ONE, decision: "not-applicable" }])) },
  "decided-all": { change: async (d) => {
    const data = await productData(d);
    await edit(d, (files) => decideAll(files, data.derived));
  } },
  // uc-edit-01: a step action edited in place.
  edited: { change: (d) => edit(d, (files) => applyEdit(files, { op: "replace", ...EDIT_ONE })) },
  // uc-edit-03: files changed outside Journeys, one or many.
  outside: { outside: [{ file: "use-cases/uc-tasks-03.json", at: AT }] },
  "outside-git": { outside: ["project.json", "use-cases/uc-lists-01.json", "use-cases/uc-lists-02.json", "use-cases/uc-tasks-01.json", "use-cases/uc-tasks-03.json"].map((file) => ({ file, at: AT })) },
  // uc-decide-02: the unreviewed decision set aside with Later.
  later: { change: async (d) => {
    const data = await productData(d);
    const it = data.inbox.items.find((x) => x.key === "unreviewed:uc-reminders-01");
    await writeJson(join(d, "later.json"), { items: { [it.key]: { at: AT, sig: it.sig } } });
  } },
  // uc-walk-03, uc-walk-04: a cause set, a scope set.
  caused: { change: async (d) => {
    const p = await readJson(join(d, "project.json"));
    const t = p.objects.list.transitions.find((x) => x.from === "private" && x.to === "archived");
    t.cause = "timer";
    await writeJson(join(d, "project.json"), p);
  } },
  scoped: { change: (d) => edit(d, (files) => applyEdit(files, { op: "add", file: "project.json", path: "/conditions/storage-full/surfaces", value: ["phone"] })) },
  // uc-queue-02: no Claude session.
  "no-session": { worker: "absent" },
  // uc-model-01: right after journeys init; the interview's draft; after accepting it.
  "first-run": { change: firstRun, worker: "absent" },
  "interview-draft": { change: async (d) => { await firstRun(d); await addDraft(d, await interviewDraft()); } },
  "interview-project": { change: async (d) => { await firstRun(d); await addDraft(d, await interviewDraft()); await accept(d, "d-interview", { groups: [0] }); } },
  interviewed: { change: async (d) => { await firstRun(d); await addDraft(d, await interviewDraft()); await accept(d, "d-interview"); } },
};

// ---- answers to the previews' POSTs

const slim = (p) => ({ ok: p.ok, writes: p.writes, closes: p.closes, counts: p.counts, errors: p.errors });

/** Accept previews of every draft: whole, each group's set, and the groups that still apply. Keyed "<id>" or "<id>:<i,j>". */
async function previews(dir, data) {
  const out = {};
  const { files } = await readFiles(dir);
  for (const d of await readDrafts(dir)) {
    const st = (data.drafts.find((x) => x.id === d.id) || {});
    out[d.id] = slim(previewAccept(files, d));
    const sets = (st.groupStates || []).map((g) => g.with).filter(Array.isArray);
    const rest = (st.groupStates || []).map((g, i) => (g.ok ? i : -1)).filter((i) => i >= 0);
    for (const s of [...sets, rest]) if (s.length) out[`${d.id}:${[...s].sort().join(",")}`] = slim(previewAccept(files, d, s));
  }
  return out;
}

/** What Undo answers for each History entry, as serve would: { ok } or { ok: false, error }. */
async function undos(dir) {
  const out = {};
  const { files } = await readFiles(dir);
  for (const e of await readHistory(dir)) {
    if (e.type === "edit") { const r = undoEntry(files, e); out[e.id] = r.ok ? { ok: true } : { ok: false, error: r.error }; }
    if (e.type === "accept") {
      const tmp = await mkdtemp(join(tmpdir(), "journeys-undo-"));
      await cp(dir, tmp, { recursive: true });
      const r = await undoAccept(tmp, e.id);
      out[e.id] = r.ok ? { ok: true } : { ok: false, error: r.error };
      await rm(tmp, { recursive: true, force: true });
    }
  }
  return out;
}

async function variant(name, v) {
  const dir = await mkdtemp(join(tmpdir(), `journeys-sample-${name}-`));
  try {
    await cp(SAMPLE, dir, { recursive: true });
    if (v.change) await v.change(dir);
    const data = await productData(dir, { state: { outside: v.outside || [], seenKeys: null } });
    // Entries a variant adds to History get a fixed time, so the file does not change on every run.
    const known = new Set((await readHistory(SAMPLE)).map((e) => `${e.id} ${e.at}`));
    for (const e of data.history) if (!known.has(`${e.id} ${e.at}`)) e.at = AT;
    data.worker = { listening: v.worker !== "absent", working: data.requests.filter((r) => r.status === "working").length };
    data.answers = { preview: await previews(dir, data), undo: await undos(dir) };
    return data;
  } finally { await rm(dir, { recursive: true, force: true }); }
}

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

/** The JSON merge patch (RFC 7386) that turns a into b: changed keys only, null for a key b drops, lists whole. */
export function mergePatch(a, b) {
  const out = {};
  for (const k of Object.keys(a)) if (!(k in b)) out[k] = null;
  for (const [k, v] of Object.entries(b)) {
    if (JSON.stringify(a[k]) === JSON.stringify(v)) continue;
    out[k] = isObj(a[k]) && isObj(v) ? mergePatch(a[k], v) : v;
  }
  return out;
}

/** { base, variants: { name: a JSON merge patch over base } }. The previews apply the patch to get the variant. */
export async function snapshot() {
  const base = await variant("base", VARIANTS.base);
  const variants = {};
  for (const [name, v] of Object.entries(VARIANTS)) if (name !== "base") variants[name] = mergePatch(base, await variant(name, v));
  return { about: "Written by snapshot.mjs from .journeys/ beside it. Do not edit by hand.", base, variants };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = JSON.stringify(await snapshot()) + "\n";
  if (process.argv.includes("--check")) {
    let now = "";
    try { now = await readFile(OUT, "utf8"); } catch { /* none */ }
    if (now !== text) { console.error("examples/journeys/sample/product.json is out of date: run node examples/journeys/sample/snapshot.mjs"); process.exit(1); }
    console.log("product.json is up to date.");
  } else {
    await writeFile(OUT, text);
    console.log(`Wrote ${OUT} (${Math.round(text.length / 1024)} KB, ${Object.keys(VARIANTS).length} data sets).`);
  }
}
