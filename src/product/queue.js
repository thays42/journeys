// The request queue (spec: "Requests", "Claude's side"): requests/<id>.json files, claimed by renaming to
// <id>.working.json, a heartbeat in requests/.worker, a stalled request re-queued at most twice, then failed.
// Every change takes the file first by renaming it to a private name, so two writers never change one request.
import { readFile, writeFile, readdir, rename, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic, toText, appendHistory, readHistory, ensureIgnore, safeId } from "./workspace.js";
import { readDraft } from "./drafts.js";

const REQ = "requests";
const WORKER = ".worker";
const STALL_MS = 120_000;
const BEAT_MS = 30_000;
const MAX_REQUEUES = 3;
const STOPPED = "The Claude session stopped 3 times while working on this.";
const SELF = fileURLToPath(import.meta.url);

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const iso = (now) => new Date(now ?? Date.now()).toISOString();
const ms = (t) => new Date(t ?? Date.now()).getTime();
const reqDir = (dir) => join(dir, REQ);
const queued = (id) => `${id}.json`;
const working = (id) => `${id}.working.json`;
const readJson = async (f) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return null; } };
const lost = (id) => new Error(`You no longer hold request ${id}`);

/** Whether a process is running (EPERM: running, not ours). */
export function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

/** rq-YYYYMMDD-NNNN: the next number for now's day (UTC) among existing ids. */
export function newRequestId(now, existing = []) {
  const day = iso(now).slice(0, 10).replace(/-/g, "");
  const n = Math.max(0, ...existing.map((id) => {
    const m = /^rq-(\d{8})-(\d+)$/.exec(id || "");
    return m && m[1] === day ? Number(m[2]) : 0;
  }));
  return `rq-${day}-${String(n + 1).padStart(4, "0")}`;
}

// ---- holding a request file: rename to a private name, change it there, rename to its new name

let holds = 0;
/** Take requests/<name> under a private name, or null when it is not there (someone else has it). */
async function take(dir, name) {
  if (!safeId(name)) return null;
  const held = join(reqDir(dir), `${name}.held-${process.pid}-${++holds}`);
  try { await rename(join(reqDir(dir), name), held); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
  return { held, request: await readJson(held) };
}

/** Put a held file back as requests/<name>, with request written into it (null: unchanged). */
async function put(dir, h, request, name) {
  if (request) await writeFile(h.held, toText(request));
  await rename(h.held, join(reqDir(dir), name));
}

/** The working file of id when pid holds the claim, else null (and the file is left as it was). */
async function holdClaim(dir, id, pid) {
  const h = await take(dir, working(id));
  if (h && h.request?.claimedBy === pid) return h;
  if (h) await put(dir, h, null, working(id));
  return null;
}

/** An owner's change to requests/<id>.json (not working): change(request) returns the new request or throws. */
async function ownerChange(dir, id, change) {
  const h = await take(dir, queued(id));
  if (!h) {
    const w = (await listRequests(dir)).find((x) => x.id === id);
    if (!w) throw new Error(`No request ${id}`);
    change(w); // throws the reason this status cannot change
    throw new Error(`Request ${id} is ${w.status}`);
  }
  let r;
  try {
    if (!isObject(h.request)) throw new Error(`requests/${id}.json is not valid JSON`);
    r = change(h.request);
  } catch (e) { await put(dir, h, null, queued(id)); throw e; }
  await put(dir, h, r, queued(id));
  return r;
}

const byCreated = (a, b) => String(a.created).localeCompare(String(b.created)) || String(a.id).localeCompare(String(b.id));

/** Every request, oldest first; a working file reads as status "working". Unreadable files are skipped. */
export async function listRequests(dir) {
  let names;
  try { names = await readdir(reqDir(dir)); } catch { return []; }
  const out = [];
  for (const f of names) {
    const m = /^(.+?)(\.working)?\.json$/.exec(f);
    if (!m || f.startsWith(".")) continue;
    const r = await readJson(join(reqDir(dir), f));
    if (isObject(r)) out.push({ ...r, id: r.id || m[1], ...(m[2] ? { status: "working" } : {}) });
  }
  return out.sort(byCreated);
}

/** A new queued request. Ids already used in History are not reused. */
export async function createRequest(dir, { scope, kind, text }, { now } = {}) {
  const used = [...(await listRequests(dir)).map((r) => r.id), ...(await readHistory(dir)).map((e) => e.request)];
  const r = { id: newRequestId(now, used), created: iso(now), scope, kind, text, status: "queued", requeues: 0 };
  await ensureIgnore(dir);
  await writeAtomic(join(reqDir(dir), queued(r.id)), toText(r));
  return r;
}

/** Claim the oldest queued request for pid by renaming it to <id>.working.json; null when none is left. */
export async function claimNext(dir, { pid, now } = {}) {
  for (const r of (await listRequests(dir)).filter((x) => x.status === "queued")) {
    const h = await take(dir, queued(r.id));
    if (!h) continue; // another worker won
    if (h.request?.status !== "queued") { await put(dir, h, null, queued(r.id)); continue; }
    const { note, ...rest } = h.request;
    const c = { ...rest, status: "working", claimedBy: pid, claimed: iso(now) };
    await put(dir, h, c, working(r.id));
    return c;
  }
  return null;
}

/** A discarded draft as History stores it (draft.json without folder), its folder removed. */
async function discardDraft(dir, draftId) {
  if (!safeId(draftId)) return { id: draftId };
  const folder = join(dir, "drafts", draftId);
  const { folder: _, ...d } = await readDraft(folder);
  await rm(folder, { recursive: true, force: true });
  return d;
}

/**
 * Mark a request done (with a draft id, a reply, or both). Refused unless pid holds the claim; a draft or reply sent
 * anyway is recorded in History as discarded. On a cancelled request it is discarded and { discarded: true } returned.
 */
export async function finish(dir, id, { pid, draft, reply, now } = {}) {
  if (!safeId(id)) throw new Error(`No request ${id}`);
  const h = await holdClaim(dir, id, pid);
  if (h) {
    const r = { ...h.request, status: "done", finished: iso(now), ...(draft ? { draft } : {}), ...(reply != null ? { reply } : {}) };
    await put(dir, h, r, queued(id));
    return r;
  }
  const cancelled = (await listRequests(dir)).find((r) => r.id === id)?.status === "cancelled";
  if (cancelled || draft || reply != null)
    await appendHistory(dir, { type: "discard", request: id, ...(draft ? { draft: await discardDraft(dir, draft) } : {}), ...(reply != null ? { reply } : {}) });
  if (cancelled) return { discarded: true };
  throw lost(id);
}

/** A worker's change to the request it holds; the request leaves the working file. */
async function workerChange(dir, id, pid, fields) {
  const h = await holdClaim(dir, id, pid);
  if (!h) throw lost(id);
  const r = { ...h.request, ...fields };
  await put(dir, h, r, queued(id));
  return r;
}

/** The worker gives up: status failed with error. */
export const fail = (dir, id, { pid, error, now } = {}) => workerChange(dir, id, pid, { status: "failed", error, finished: iso(now) });

/** The worker asks the owner: status question. */
export const ask = (dir, id, { pid, question, now } = {}) => workerChange(dir, id, pid, { status: "question", question, asked: iso(now) });

/** The owner answers a question: the answer is appended to answers and the request is queued again. */
export const answer = (dir, id, text, { now } = {}) => ownerChange(dir, id, (r) => {
  if (r.status !== "question") throw new Error(`Request ${id} is not asking a question`);
  const { question, ...rest } = r;
  return { ...rest, status: "queued", answers: [...(r.answers || []), { question, text, at: iso(now) }] };
});

/** The owner cancels: a working request is taken back from the worker first. A done request cannot be cancelled. */
export async function cancel(dir, id, { now } = {}) {
  const h = await take(dir, working(id));
  if (h) {
    const r = { ...h.request, status: "cancelled", cancelled: iso(now) };
    await put(dir, h, r, queued(id));
    return r;
  }
  return ownerChange(dir, id, (r) => {
    if (r.status === "done") throw new Error(`Request ${id} is done`);
    return r.status === "cancelled" ? r : { ...r, status: "cancelled", cancelled: iso(now) };
  });
}

/** The owner retries a failed request: queued again, with a fresh re-queue count. */
export const retry = (dir, id) => ownerChange(dir, id, (r) => {
  if (r.status !== "failed") throw new Error(`Request ${id} is not failed`);
  const { error, finished, ...rest } = r;
  return { ...rest, status: "queued", requeues: 0 };
});

/** The owner has read a done request: its reply moves to History ({ type: "reply" }) and the file is removed. */
export async function markRead(dir, id) {
  const h = await take(dir, queued(id));
  if (!h) throw new Error((await listRequests(dir)).some((x) => x.id === id) ? `Request ${id} is not done` : `No request ${id}`);
  const r = h.request;
  if (r?.status !== "done") { await put(dir, h, null, queued(id)); throw new Error(`Request ${id} is not done`); }
  const entry = await appendHistory(dir, {
    type: "reply", request: id, kind: r.kind, scope: r.scope, text: r.text,
    ...(r.reply != null ? { reply: r.reply } : {}), ...(r.draft ? { draft: r.draft } : {}),
  });
  await rm(h.held, { force: true });
  return entry;
}

// ---- the heartbeat

const readWorker = async (dir) => {
  const w = await readJson(join(reqDir(dir), WORKER));
  return isObject(w) && Number.isInteger(w.pid) ? w : null;
};
const writeWorker = (dir, w) => writeAtomic(join(reqDir(dir), WORKER), toText(w));
const fresh = (w, now, alive) => !!w && ms(now) - ms(w.at) <= STALL_MS && alive(w.pid);

/**
 * Re-queue working requests whose worker stopped: the heartbeat is missing, older than 120 s, or its process (or
 * the claiming process) is gone. The third stall makes the request failed. Files left held by a dead process are
 * put back first.
 */
export async function sweep(dir, { now, isAlive: alive = isAlive } = {}) {
  const out = { requeued: [], failed: [] };
  let names;
  try { names = await readdir(reqDir(dir)); } catch { return out; }
  for (const f of names) {
    const m = /^(.+\.json)\.held-(\d+)-\d+$/.exec(f);
    if (!m || Number(m[2]) === process.pid || alive(Number(m[2]))) continue;
    try { await rename(join(reqDir(dir), f), join(reqDir(dir), m[1])); } catch { /* gone meanwhile */ }
  }
  const beat = fresh(await readWorker(dir), now, alive);
  for (const r of (await listRequests(dir)).filter((x) => x.status === "working")) {
    if (beat && !(Number.isInteger(r.claimedBy) && !alive(r.claimedBy))) continue;
    const h = await take(dir, working(r.id));
    if (!h) continue;
    const { claimedBy, claimed, status, ...rest } = isObject(h.request) ? h.request : { id: r.id };
    const requeues = (rest.requeues || 0) + 1;
    const next = requeues >= MAX_REQUEUES
      ? { ...rest, status: "failed", requeues, error: STOPPED }
      : { ...rest, status: "queued", requeues, note: "stalled, re-queued" };
    await put(dir, h, next, queued(r.id));
    out[requeues >= MAX_REQUEUES ? "failed" : "requeued"].push(r.id);
  }
  return out;
}

/** Whether a Claude session is listening (a heartbeat within 120 s from a running process) and how many are working. */
export async function workerStatus(dir, { now, isAlive: alive = isAlive } = {}) {
  const w = await readWorker(dir);
  const n = (await listRequests(dir)).filter((r) => r.status === "working").length;
  return { listening: fresh(w, now, alive), working: n, ...(w ? { pid: w.pid, at: w.at } : {}) };
}

/**
 * Keep requests/.worker fresh for pid: writes it now, then a detached node process rewrites it every 30 s while pid
 * is running. A heartbeat already running for pid is reused. Returns the heartbeat's pid, or null when pid is not running.
 */
export async function startHeartbeat(dir, pid) {
  await ensureIgnore(dir);
  const w = await readWorker(dir);
  if (w && w.pid === pid && isAlive(w.hb)) { await writeWorker(dir, { ...w, at: iso() }); return w.hb; }
  if (!isAlive(pid)) return null;
  await writeWorker(dir, { pid, at: iso() });
  const child = spawn(process.execPath, [SELF, "--heartbeat", dir, String(pid)], { detached: true, stdio: "ignore" });
  child.unref();
  await writeWorker(dir, { pid, at: iso(), hb: child.pid });
  return child.pid;
}

/** The heartbeat process: write .worker every 30 s; stop when pid ends or a newer heartbeat for pid took over. */
async function beat(dir, pid) {
  const tick = async () => {
    const w = await readWorker(dir);
    if (!isAlive(pid) || (w && w.pid === pid && w.hb && w.hb !== process.pid && isAlive(w.hb))) process.exit(0);
    await writeWorker(dir, { pid, at: iso(), hb: process.pid });
  };
  await tick();
  setInterval(() => tick().catch(() => process.exit(1)), BEAT_MS);
}

if (process.argv[2] === "--heartbeat" && process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  beat(process.argv[3], Number(process.argv[4]));
