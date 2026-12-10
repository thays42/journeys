// serve for product folders (spec: "Editing and the queue", "Live updates"): the JSON API over the .journeys folder,
// one write at a time, the write checks, and Server-Sent Events when anything under the folder changes.
import { watch } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { loadProduct } from "./load.js";
import { derive } from "./index.js";
import { applyEdit, decide, decideMany, review, undoEntry } from "./edits.js";
import { readDrafts, draftState, groupPlan, previewAccept, acceptDraft, rejectDraft, undoAccept } from "./drafts.js";
import { listRequests, createRequest, cancel, answer, retry, markRead, sweep, workerStatus } from "./queue.js";
import { inbox, openKeys } from "./inbox.js";
import {
  readFiles, writeFiles, hashFiles, loadState, saveState, markWritten, outsideChanges, readHistory, appendHistory,
  readLater, writeLater, ensureIgnore,
} from "./workspace.js";

const DEBOUNCE_MS = 150;
const PING_MS = 25_000;
const HISTORY_SHOWN = 200;
const WRITES = new Set(["/__edit__", "/__draft__", "/__undo__", "/__request__", "/__later__", "/__seen__"]);
const READS = new Set(["/", "/index.html", "/__product__", "/__events__"]);
/** Files whose changes are not news: serve's own state, temp files of atomic writes, request files being changed. */
const QUIET = /(^|\/)\.serve-state\.json$|\.tmp-\d+$|\.held-\d+-\d+$/;

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const isDir = async (p) => { try { return (await stat(p)).isDirectory(); } catch { return false; } };
const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** An HTTP error: thrown inside a handler, answered with its status and body. */
class Answer extends Error {
  constructor(status, body) { super(body.error || "error"); this.status = status; this.body = body; }
}
const fail = (status, error) => { throw new Answer(status, { ok: false, error }); };

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((ok, no) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (c) => { body += c; if (body.length > 5e6) { req.destroy(); no(new Answer(413, { ok: false, error: "Request too large" })); } });
    req.on("end", () => ok(body));
    req.on("error", no);
  });
}

/**
 * Is the request addressed to this machine? The Host must be localhost, an IP address or a .local name. A page on
 * another site that points its own name at this machine (DNS rebinding) sends that name as Host, and is refused.
 */
export function hostAllowed(req) {
  const host = String(req.headers.host || "").toLowerCase();
  const name = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.replace(/:\d+$/, "");
  return name === "localhost" || name === "[::1]" || /^\d{1,3}(\.\d{1,3}){3}$/.test(name) || /^\[[0-9a-f:.]+\]$/.test(name)
    || /^[a-z0-9-]+\.local$/.test(name);
}

/** The decoded path of a request, or null when it cannot be decoded. */
export function pathOf(req) {
  try { return decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return null; }
}

/** Only this page may write: JSON content type (a cross-site form cannot send it) and, when sent, a matching Origin. */
const allowed = (req) => req.method === "POST" && /^application\/json\b/.test(req.headers["content-type"] || "")
  && (!req.headers.origin || req.headers.origin === `http://${req.headers.host}`);

/** The model as GET /__product__ carries it: { project, useCases, sources (relative to dir), problems, derived }. */
async function readModel(dir) {
  const { project, useCases, sources, problems } = await loadProduct(dir);
  let derived = null;
  try { derived = derive(project, useCases); } catch (e) { problems.push(`The model cannot be derived: ${e.message}`); }
  const rel = Object.fromEntries(Object.entries(sources).map(([k, f]) => [k, relative(dir, f).split(sep).join("/")]));
  return { project, useCases, sources: rel, problems, derived };
}

/**
 * GET /__product__'s JSON for the .journeys folder dir, reading only (journeys build calls it too): the model, drafts
 * with their state, requests, the worker, the newest History, the Inbox and the review comments. state: serve's state
 * (outside changes, seen keys); without it nothing is "changed outside" and every open question counts as seen.
 */
export async function productData(dir, { state = { outside: [], seenKeys: null } } = {}) {
  const m = await readModel(dir);
  const { files } = await readFiles(dir);
  const drafts = (await readDrafts(dir)).map((d) => {
    const s = draftState(files, d);
    const plan = groupPlan(files, d);
    const { folder, ...rest } = d;
    return { ...rest, state: s.state, groupStates: s.groups.map((g, i) => ({ ...g, ...(plan[i] || {}) })) };
  });
  const requests = await listRequests(dir);
  const all = await readHistory(dir);
  const later = await readLater(dir);
  const out = {
    ...m, drafts, requests, worker: await workerStatus(dir),
    history: all.slice(-HISTORY_SHOWN).reverse(),
    inbox: m.derived
      ? inbox({ model: m, derived: m.derived, drafts, requests, history: all, later, outside: state.outside, seenKeys: state.seenKeys })
      : null,
  };
  try { out.comments = JSON.parse(await readFile(join(dir, "review", "comments.json"), "utf8")); } catch { /* none */ }
  return out;
}

/**
 * The product handler for the .journeys folder dir. handle(req, res) answers the product routes and resolves true, or
 * false for any other path. Every read and write runs on one queue, so writes happen one at a time and each sees the last.
 * page: an async function that returns the HTML for / (the explorer); without it / answers a placeholder.
 */
export function createProductHandler(dir, { now, page: pageHtml } = {}) {
  const nowIso = () => new Date((typeof now === "function" ? now() : now) ?? Date.now()).toISOString();
  let chain = Promise.resolve();
  /** Run f after every earlier job; the queue goes on when f fails. */
  const serial = (f) => { const p = chain.then(f); chain = p.catch(() => {}); return p; };

  // ---- serve state: hashes of the model files, changes made outside, seen open questions

  /** Re-queue stalled requests and note model files changed outside Journeys. */
  async function refresh() {
    try { await sweep(dir); } catch { /* the queue folder is optional */ }
    const state = await loadState(dir);
    const { state: next } = outsideChanges(state, await hashFiles(dir), nowIso());
    if (JSON.stringify(next) !== JSON.stringify(state)) { await ensureIgnore(dir); await saveState(dir, next); }
    return next;
  }

  /** Write a file map, recording the new hashes first-hand so the watcher does not take them for outside changes. */
  async function writeModel(before, after) {
    await ensureIgnore(dir);
    const names = await writeFiles(dir, before, after);
    const s = await loadState(dir);
    if (s.hashes) await saveState(dir, markWritten(s, after, names));
    return names;
  }

  const model = () => readModel(dir);

  const ready = serial(async () => {
    const state = await refresh();
    if (!state.seenKeys) {
      const m = await model();
      if (m.derived) { await ensureIgnore(dir); await saveState(dir, { ...state, seenKeys: openKeys({ model: m, derived: m.derived }) }); }
    }
    await arm();
  });

  // ---- GET /__product__

  async function product() {
    const state = await refresh();
    return productData(dir, { state });
  }

  // ---- writes

  /** Record History entries for applied edits; answer with the documents they wrote. */
  async function edited(files, after, entries, extra = {}) {
    const writes = await writeModel(files, after);
    const history = [];
    for (const e of entries) history.push(await appendHistory(dir, { ...e, writes: writes.filter((w) => w === e.file) }));
    const docs = Object.fromEntries(writes.filter((w) => w in after).map((w) => [w, after[w]]));
    return { ok: true, writes, history, docs, ...extra };
  }

  function refused(r) {
    if (r.conflict) throw new Answer(409, { ok: false, conflict: r.conflict });
    if (r.refused) throw new Answer(422, { ok: false, refused: r.refused });
    fail(400, r.error);
  }

  async function edit(body) {
    const { files } = await readFiles(dir);
    if (Array.isArray(body.decideMany)) {
      const r = decideMany(files, body.decideMany);
      const out = await edited(files, r.files, r.entries, { failed: r.failed });
      return { ...out, ok: !r.failed.length };
    }
    let r;
    if (isObj(body.edit)) r = applyEdit(files, body.edit);
    else if (isObj(body.decide)) r = decide(files, body.decide);
    else if (isObj(body.review)) r = review(files, body.review);
    else fail(400, "Send edit, decide, decideMany or review.");
    if (!r.ok) refused(r);
    const out = await edited(files, r.files, [r.entry]);
    return { ...out, file: r.entry.file, doc: r.files[r.entry.file], history: out.history[0] };
  }

  async function undo(body) {
    const id = body.history;
    const history = await readHistory(dir);
    const entry = history.find((e) => e.id === id);
    if (!entry) fail(404, `${id} is not in History`);
    if (history.some((e) => e.type === "undo" && e.of === id)) fail(409, `${id} is already undone`);
    if (entry.type === "accept") {
      const r = await undoAccept(dir, id);
      if (!r.ok) fail(409, r.error);
      return { ok: true, writes: r.writes, history: r.historyEntry };
    }
    if (entry.type !== "edit") fail(400, `${id} (${entry.type}) cannot be undone`);
    const { files } = await readFiles(dir);
    const r = undoEntry(files, entry);
    if (!r.ok) fail(409, r.error);
    const writes = await writeModel(files, r.files);
    return { ok: true, writes, history: await appendHistory(dir, { ...r.entry, writes }) };
  }

  async function draft(body) {
    const { action, id } = body;
    const notFound = (e) => /not found/.test(e) ? 404 : 422;
    if (action === "accept") {
      const r = await acceptDraft(dir, id, { groups: body.groups, rest: body.rest === true });
      if (!r.ok) throw new Answer(notFound(r.errors.join(" ")), { ok: false, errors: r.errors });
      return { ok: true, writes: r.writes, closes: r.closes, counts: r.counts, history: r.historyEntry };
    }
    if (action === "reject") {
      const r = await rejectDraft(dir, id, body.reason);
      if (!r.ok) fail(notFound(r.error), r.error);
      return { ok: true, history: r.historyEntry };
    }
    if (action === "preview") {
      const d = (await readDrafts(dir)).find((x) => x.id === id);
      if (!d) fail(404, `draft ${id} not found`);
      const { files } = await readFiles(dir);
      const p = previewAccept(files, d, body.groups);
      return { ok: p.ok, writes: p.writes, closes: p.closes, counts: p.counts, errors: p.errors };
    }
    fail(400, "action must be accept, reject or preview");
  }

  async function request(body) {
    const { action, id } = body;
    const status = (e) => (/^No request/.test(e.message) ? 404 : 409);
    try {
      if (action === "create") {
        if (typeof body.text !== "string" || !body.text.trim()) fail(400, "A request needs text.");
        return { ok: true, request: await createRequest(dir, { scope: body.scope, kind: body.kind, text: body.text }, { now: nowIso() }) };
      }
      if (action === "cancel") return { ok: true, request: await cancel(dir, id, { now: nowIso() }) };
      if (action === "answer") return { ok: true, request: await answer(dir, id, body.text, { now: nowIso() }) };
      if (action === "retry") return { ok: true, request: await retry(dir, id) };
      if (action === "read") return { ok: true, history: await markRead(dir, id) };
    } catch (e) { if (e instanceof Answer) throw e; fail(status(e), e.message); }
    fail(400, "action must be create, cancel, answer, retry or read");
  }

  async function later(body) {
    if (typeof body.key !== "string" || !body.key) fail(400, "Later needs an item key.");
    const l = await readLater(dir);
    if (body.back) delete l.items[body.key];
    else l.items[body.key] = { at: nowIso(), sig: body.sig };
    await writeLater(dir, l);
    const s = await loadState(dir);
    if (s.hashes) await saveState(dir, markWritten(s, { "later.json": l }, ["later.json"]));
    return { ok: true, later: l };
  }

  async function seen(body) {
    const s = await loadState(dir);
    if (body.outside === "all") s.outside = [];
    else if (typeof body.outside === "string") s.outside = s.outside.filter((o) => o.file !== body.outside);
    else if (body.newKeys === true) {
      const m = await model();
      if (m.derived) s.seenKeys = [...new Set([...(s.seenKeys || []), ...openKeys({ model: m, derived: m.derived })])].sort();
    } else fail(400, "Send outside (a file or \"all\") or newKeys: true.");
    await ensureIgnore(dir);
    await saveState(dir, s);
    return { ok: true };
  }

  const POSTS = { "/__edit__": edit, "/__undo__": undo, "/__draft__": draft, "/__request__": request, "/__later__": later, "/__seen__": seen };

  // ---- live updates

  const clients = new Set();
  const watchers = new Map();
  const pending = new Set();
  let timer = null, closed = false;
  const ping = setInterval(() => { for (const c of clients) c.write(": ping\n\n"); }, PING_MS);
  ping.unref?.();

  /** Watch .journeys/, use-cases/, drafts/ and each draft folder, requests/; folders that appear are picked up, gone ones dropped. */
  async function arm() {
    if (closed) return;
    let draftDirs = [];
    try { draftDirs = (await readdir(join(dir, "drafts"), { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => `drafts/${e.name}`); } catch { /* none */ }
    const want = ["", "use-cases", "drafts", "requests", ...draftDirs];
    for (const [rel, w] of watchers) if (!want.includes(rel) || !(await isDir(join(dir, rel)))) { w.close(); watchers.delete(rel); }
    for (const rel of want) {
      if (closed || watchers.has(rel) || !(await isDir(join(dir, rel)))) continue;
      try {
        const w = watch(join(dir, rel), (_, name) => changed(rel, name));
        w.on("error", () => { w.close(); watchers.delete(rel); });
        watchers.set(rel, w);
      } catch { /* gone meanwhile */ }
    }
  }

  function changed(folder, name) {
    if (closed) return;
    const rel = [folder, name ? String(name) : ""].filter(Boolean).join("/") || ".";
    if (QUIET.test(rel)) return;
    pending.add(rel);
    clearTimeout(timer);
    timer = setTimeout(flush, DEBOUNCE_MS);
  }

  function flush() {
    const files = [...pending].sort();
    pending.clear();
    serial(async () => { await arm(); await refresh(); })
      .catch(() => {})
      .then(() => { if (!closed) for (const c of clients) c.write(`event: change\ndata: ${JSON.stringify({ files })}\n\n`); });
  }

  function events(req, res) {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    res.write(": connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
  }

  // ---- the handler

  async function page(res) {
    if (pageHtml) { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); res.end(await pageHtml()); return; }
    const { project } = await loadProduct(dir);
    const name = project.project?.name || project.title || project.name || "This product";
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><meta charset="utf-8"><title>${html(name)}</title>
<h1>${html(name)}</h1>
<p>The explorer for this model arrives in plan 3; the API is at <a href="/__product__">/__product__</a>.</p>\n`);
  }

  async function handle(req, res) {
    const p = pathOf(req);
    if (!WRITES.has(p) && !READS.has(p)) return false;
    if (!hostAllowed(req)) { json(res, 403, { ok: false, error: "This page answers only on this machine's own address." }); return true; }
    try {
      await ready;
      if (WRITES.has(p)) {
        if (!allowed(req)) { json(res, 403, { ok: false, error: "Changes can only be saved from this page." }); return true; }
        const text = await readBody(req);
        let body;
        try { body = JSON.parse(text); } catch { fail(400, "The body is not JSON."); }
        if (!isObj(body)) fail(400, "The body must be a JSON object.");
        json(res, 200, await serial(() => POSTS[p](body)));
        return true;
      }
      if (req.method !== "GET") { json(res, 403, { ok: false, error: "Changes can only be saved from this page." }); return true; }
      if (p === "/__events__") events(req, res);
      else if (p === "/__product__") json(res, 200, await serial(product));
      else await page(res);
    } catch (e) {
      if (res.headersSent) res.end();
      else if (e instanceof Answer) json(res, e.status, e.body);
      else json(res, 500, { ok: false, error: e.message });
    }
    return true;
  }

  function close() {
    closed = true;
    clearTimeout(timer);
    clearInterval(ping);
    for (const w of watchers.values()) w.close();
    watchers.clear();
    for (const c of clients) c.end();
    clients.clear();
  }

  return { handle, close, ready };
}
