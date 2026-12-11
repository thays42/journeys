// Drafts: Claude's proposed changes as groups of ops; state per group, accept (whole or the rest), reject, undo
// (spec: "Drafts"). Pure functions take file maps; the async ones read and write the .journeys folder.
import { readFile, readdir, rm, stat } from "node:fs/promises";
import { join, basename } from "node:path";
import { applyOps, checkOp, applyOp, same } from "./ops.js";
import { addedErrors, undoEntry } from "./edits.js";
import { derive, coverage } from "./index.js";
import { validateProduct } from "./validate.js";
import {
  safeId,
  readFiles, toModel, writeFiles, toText, writeAtomic, appendHistory, readHistory, loadState, saveState, markWritten, ensureIgnore,
} from "./workspace.js";

const DRAFT_OPS = new Set(["replace", "add", "remove", "insert", "move", "create-file", "delete-file"]);
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
/** A model file name relative to .journeys: project.json or use-cases/<name>.json. */
const MODEL_FILE = /^(project\.json|use-cases\/[^/\\]+\.json)$/;
const isModelFile = (f) => MODEL_FILE.test(f) && !f.split("/").includes("..");
const labelOf = (g, i) => (isObj(g) && typeof g.label === "string" && g.label ? g.label : `group ${i + 1}`);

/** Why a parsed draft.json is malformed, or null. */
function malformed(d, name) {
  if (!isObj(d)) return "expected an object";
  if (d.id !== undefined && d.id !== name) return `id ${d.id} does not match the folder ${name}`;
  if (d.answers !== undefined && !(Array.isArray(d.answers) && d.answers.every((a) => typeof a === "string"))) return "answers must be a list of keys";
  if (!Array.isArray(d.groups)) return "groups must be a list";
  for (const [i, g] of d.groups.entries()) {
    if (!isObj(g) || !Array.isArray(g.ops)) return `${labelOf(g, i)} needs a list of ops`;
    for (const op of g.ops) {
      if (!isObj(op)) return `an op in ${labelOf(g, i)} is not an object`;
      if (!DRAFT_OPS.has(op.op)) return `unknown op ${op.op} in ${labelOf(g, i)}`;
      if (typeof op.file !== "string" || !op.file) return `${op.op} in ${labelOf(g, i)} needs a file`;
      if (!isModelFile(op.file)) return `${op.file} in ${labelOf(g, i)} is not a model file (project.json or use-cases/<name>.json)`;
      if (!["create-file", "delete-file"].includes(op.op) && typeof op.path !== "string") return `${op.op} in ${labelOf(g, i)} needs a path`;
      // Without the value it expects to replace, a draft would overwrite what the owner changed since it was written.
      if (["replace", "remove"].includes(op.op) && !Object.hasOwn(op, "base")) return `${op.op} in ${labelOf(g, i)} needs a base: the value it expects to find at ${op.path}`;
    }
  }
  return null;
}

/** One draft folder: its draft.json with id and folder, or { id, folder, state: "invalid", error }. */
export async function readDraft(folder) {
  const id = basename(folder);
  const where = `drafts/${id}/draft.json`;
  const invalid = (why) => ({ id, folder, state: "invalid", error: `${where}: ${why}` });
  let text;
  try { text = await readFile(join(folder, "draft.json"), "utf8"); } catch { return invalid("missing or unreadable"); }
  let d;
  try { d = JSON.parse(text); } catch (e) { return invalid(e.message); }
  const why = malformed(d, id);
  return why ? invalid(why) : { ...d, id, folder };
}

/** Every folder in <dir>/drafts, sorted by id. A malformed one is listed as invalid; it never stops the others. */
export async function readDrafts(dir) {
  let names;
  try { names = (await readdir(join(dir, "drafts"), { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort(); }
  catch { return []; }
  return Promise.all(names.map((n) => readDraft(join(dir, "drafts", n))));
}

/** The draft as History stores it (no folder). */
const stored = (d) => { const { folder, ...rest } = d; return rest; };

/** Each group's state, checked in order against the files as the earlier ready groups leave them. */
export function draftState(files, draft) {
  if (draft.state === "invalid") return { state: "invalid", error: draft.error, groups: [] };
  let cur = files;
  const groups = draft.groups.map((g, i) => {
    let next = cur;
    for (const op of g.ops) {
      const reason = checkOp(next, op);
      if (reason) return { label: labelOf(g, i), ok: false, reasons: [reason] };
      next = applyOp(next, op).files;
    }
    cur = next;
    return { label: labelOf(g, i), ok: true, reasons: [] };
  });
  return { state: groups.every((g) => g.ok) ? "ready" : "stale", groups };
}

const errorsOf = (fs) => { const { project, useCases } = toModel(fs); return validateProduct(project, useCases).errors; };

/**
 * For each group, what accepting it takes (spec: "Drafts": groups can be accepted one by one). with: the groups to
 * accept together, itself included ([i] when it goes alone): grown from [i] by the ready group that removes the most
 * errors, then shrunk while it stays acceptable. null when the group no longer applies, or when no ready group helps
 * (errors say why).
 */
export function groupPlan(files, draft) {
  if (draft.state === "invalid") return [];
  const st = draftState(files, draft);
  const ready = st.groups.map((g, i) => (g.ok ? i : -1)).filter((i) => i >= 0);
  if (draft.groups.length === 1) return st.groups.map((g) => ({ with: g.ok ? [0] : null, errors: [] }));
  const base = new Set(errorsOf(files));
  const memo = new Map();
  /** { n, errors } for accepting idx in draft order: n errors added, Infinity when an op does not apply. */
  const tryIdx = (set) => {
    const idx = [...set].sort((a, b) => a - b), k = idx.join(",");
    if (!memo.has(k)) {
      let cur = files, r;
      try {
        for (const i of idx) cur = applyOps(cur, draft.groups[i].ops).files;
        const errors = errorsOf(cur).filter((e) => !base.has(e));
        r = { n: errors.length, errors };
      } catch (e) { r = { n: Infinity, errors: [`${labelOf(draft.groups[idx[0]], idx[0])}: ${e.message}`] }; }
      memo.set(k, r);
    }
    return memo.get(k);
  };
  return st.groups.map((g, i) => {
    if (!g.ok) return { with: null, errors: [] };
    let set = [i];
    while (tryIdx(set).n) {
      let best = null;
      for (const j of ready) if (!set.includes(j) && tryIdx([...set, j]).n < (best ? best.n : tryIdx(set).n)) best = { j, n: tryIdx([...set, j]).n };
      if (!best) return { with: null, errors: tryIdx(set).errors };
      set = [...set, best.j];
    }
    for (const j of [...set].reverse()) if (j !== i && !tryIdx(set.filter((x) => x !== j)).n) set = set.filter((x) => x !== j);
    return { with: set.sort((a, b) => a - b), errors: [] };
  });
}

/** Coverage totals of a file map, plus its scenario count. */
function countsOf(d) {
  const scenarios = Object.values(d.useCases).reduce((n, u) => n + u.scenarios.length, 0);
  return { ...coverage(d), scenarios };
}

/** "<uc>:<key>" for each candidate status and "project:<key>" for each product question (screen, condition), from derived data. */
function statuses(d) {
  const m = new Map();
  for (const [id, u] of Object.entries(d.useCases)) for (const c of u.candidates) m.set(`${id}:${c.key}`, c.status);
  for (const [k, s] of Object.entries({ ...d.screenQuestions, ...d.conditionQuestions })) m.set(`project:${k}`, s);
  return m;
}

const deriveFiles = (files) => { const { project, useCases } = toModel(files); return derive(project, useCases); };

/** Names of files that differ between two file maps (changed, created or deleted), sorted. */
const changedNames = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !(k in a) || !(k in b) || !same(a[k], b[k])).sort();

/**
 * What accepting the chosen groups (default: all) would do: the files after, the files it writes, the keys it closes,
 * coverage counts before and after, and the errors that refuse it (a group that no longer applies, prefixed with its
 * label, or a validation error the draft adds). inverses undo it (undo order).
 */
export function previewAccept(files, draft, groupIdx) {
  const fail = (errors) => ({ ok: false, files, writes: [], closes: [], counts: null, errors, inverses: [] });
  if (draft.state === "invalid") return fail([draft.error]);
  const idx = groupIdx ? [...new Set(groupIdx)].sort((a, b) => a - b) : draft.groups.map((_, i) => i);
  let cur = files, inverses = [];
  const errors = [];
  for (const i of idx) {
    const g = draft.groups[i];
    if (!g) { errors.push(`draft ${draft.id} has no group ${i}`); continue; }
    try { const r = applyOps(cur, g.ops); cur = r.files; inverses = [...r.inverses, ...inverses]; }
    catch (e) { errors.push(`${labelOf(g, i)}: ${e.message}`); }
  }
  if (errors.length) return fail(errors);
  const added = addedErrors(files, cur);
  const d0 = deriveFiles(files), d1 = deriveFiles(cur);
  const s0 = statuses(d0), s1 = statuses(d1);
  const closes = [...s0].filter(([k, s]) => s === "open" && s1.has(k) && s1.get(k) !== "open").map(([k]) => k).sort();
  return { ok: !added.length, files: cur, writes: changedNames(files, cur), closes, counts: { before: countsOf(d0), after: countsOf(d1) }, errors: added, inverses };
}

/** Write files and keep serve's hashes in step (only once serve has a baseline). */
async function writeModel(dir, before, after) {
  const names = await writeFiles(dir, before, after);
  const s = await loadState(dir);
  if (s.hashes) await saveState(dir, markWritten(s, after, names));
  return names;
}

const writeDraftJson = (dir, d) => writeAtomic(join(dir, "drafts", d.id, "draft.json"), toText(d));

/** Find a draft by id in <dir>/drafts. */
async function findDraft(dir, id) {
  if (!safeId(id)) return null;
  const folder = join(dir, "drafts", id);
  try { if (!(await stat(folder)).isDirectory()) return null; } catch { return null; }
  return readDraft(folder);
}

/**
 * Accept a draft: re-check at the click, apply the chosen groups (all by default; rest: every group that still applies),
 * refuse on a group that no longer applies or an added validation error, write the files, record the accept in History,
 * and delete the folder when no group is left (else keep the remaining groups in draft.json).
 */
export async function acceptDraft(dir, draftId, { groups, rest = false } = {}) {
  const d = await findDraft(dir, draftId);
  if (!d) return { ok: false, errors: [`draft ${draftId} not found`] };
  if (d.state === "invalid") return { ok: false, errors: [d.error] };
  const { files } = await readFiles(dir);
  let idx = groups;
  if (!idx && rest) {
    idx = draftState(files, d).groups.map((g, i) => (g.ok ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return { ok: false, errors: [`no group of draft ${draftId} still applies`] };
  }
  const p = previewAccept(files, d, idx);
  if (!p.ok) return { ok: false, errors: p.errors };
  const chosen = idx ? [...new Set(idx)].sort((a, b) => a - b) : d.groups.map((_, i) => i);
  await ensureIgnore(dir);
  const writes = await writeModel(dir, files, p.files);
  const draft = stored(d);
  const left = d.groups.filter((_, i) => !chosen.includes(i));
  const historyEntry = await appendHistory(dir, { type: "accept", draft, groups: chosen, inverses: p.inverses, writes });
  // What is left stays a draft; it lists the groups accepted so far, with their History entry.
  const accepted = [...(Array.isArray(d.accepted) ? d.accepted : []), ...chosen.map((i) => ({ label: labelOf(d.groups[i], i), history: historyEntry.id }))];
  if (left.length) await writeDraftJson(dir, { ...draft, groups: left, accepted });
  else await rm(d.folder, { recursive: true, force: true });
  return { ok: true, writes, closes: p.closes, counts: p.counts, historyEntry };
}

/** Reject a draft: History gets the whole draft and the reason; the folder is deleted. */
export async function rejectDraft(dir, draftId, reason) {
  const d = await findDraft(dir, draftId);
  if (!d) return { ok: false, error: `draft ${draftId} not found` };
  await ensureIgnore(dir);
  const entry = { type: "reject", draft: stored(d) };
  if (reason) entry.reason = reason;
  const historyEntry = await appendHistory(dir, entry);
  await rm(d.folder, { recursive: true, force: true });
  return { ok: true, historyEntry };
}

/** Put an undone accept's groups back in its draft folder, beside any groups still waiting there. */
async function restoreDraft(dir, entry) {
  const draft = entry.draft;
  const back = new Set(entry.groups);
  const now = await findDraft(dir, draft.id);
  const waiting = now && now.state !== "invalid" ? now.groups : [];
  const groups = draft.groups.filter((g, i) => back.has(i) || waiting.some((w) => same(w, g)));
  for (const w of waiting) if (!groups.some((g) => same(g, w))) groups.push(w);
  const was = now && now.state !== "invalid" ? now.accepted : draft.accepted;
  const accepted = (Array.isArray(was) ? was : []).filter((a) => !(isObj(a) && a.history === entry.id));
  const { accepted: _, ...rest } = draft;
  await writeDraftJson(dir, { ...rest, groups, ...(accepted.length ? { accepted } : {}) });
}

/** Undo an accept from History: its inverses, if they still apply and add no validation error; the draft comes back ready. */
export async function undoAccept(dir, historyId) {
  const history = await readHistory(dir);
  const entry = history.find((e) => e.id === historyId);
  if (!entry || entry.type !== "accept") return { ok: false, error: `${historyId} is not an accept in History` };
  if (history.some((e) => e.type === "undo" && e.of === historyId)) return { ok: false, error: `${historyId} is already undone` };
  const { files } = await readFiles(dir);
  const r = undoEntry(files, entry);
  if (!r.ok) return { ok: false, error: r.error };
  await ensureIgnore(dir);
  const writes = await writeModel(dir, files, r.files);
  await restoreDraft(dir, entry);
  const historyEntry = await appendHistory(dir, { type: "undo", of: historyId, inverses: r.entry.inverses, writes });
  return { ok: true, writes, historyEntry };
}

/** The latest reject reason per answered key ("<uc>:<key>"), for the Inbox. */
export function rejectedReasons(history) {
  const out = {};
  for (const e of history)
    if (e && e.type === "reject" && isObj(e.draft) && Array.isArray(e.draft.answers))
      for (const k of e.draft.answers) out[k] = e.reason ?? "";
  return out;
}
