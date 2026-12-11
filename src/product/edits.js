// Direct edits by the owner: one op, conflict checks, reference-safe removal, decisions, undo
// (spec: "What the owner edits directly"). Pure: takes and returns file maps.
import { parsePath, getAt, withIds, checkOp, applyOp, applyOps, docHash, same } from "./ops.js";
import { validateProduct } from "./validate.js";
import { toModel, safeId } from "./workspace.js";

const DIRECT = new Set(["replace", "add", "remove", "insert", "move", "create-file", "delete-file"]);
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const esc = (s) => String(s).replace(/~/g, "~0").replace(/\//g, "~1");

/** Validation errors in after that are not in before. */
export function addedErrors(before, after) {
  const { project: p0, useCases: u0 } = toModel(before);
  const { project: p1, useCases: u1 } = toModel(after);
  const old = new Set(validateProduct(p0, u0).errors);
  return validateProduct(p1, u1).errors.filter((e) => !old.has(e));
}

/** The value at op's path now (undefined when absent). */
function currentAt(files, op) {
  if (!has(files, op.file)) return undefined;
  const t = getAt(withIds(op.file, files[op.file]), parsePath(op.path));
  return t.found ? t.value : undefined;
}

/**
 * Apply one direct edit (replace, add, remove, insert, move, create-file for a new use case, or delete-file for a use
 * case, with the use case as the owner saw it as `base`). A stale target is a conflict with the value now on disk; an
 * edit that adds a validation error is refused with those errors.
 */
export function applyEdit(files, edit) {
  if (!isObj(edit) || !DIRECT.has(edit.op)) return { ok: false, error: `${isObj(edit) ? edit.op : edit} is not a direct edit` };
  if (edit.op === "create-file") {
    // The owner creates use cases only: use-cases/<id>.json, a plain name, holding the use case with that id.
    const m = /^use-cases\/([^/]+)\.json$/.exec(String(edit.file));
    if (!m || !safeId(m[1])) return { ok: false, error: `${edit.file} is not a use case file (use-cases/<id>.json)` };
    if (!isObj(edit.value) || edit.value.id !== m[1]) return { ok: false, error: `${edit.file} must hold the use case with the id ${m[1]}` };
  }
  if (edit.op === "delete-file") {
    // The owner deletes use cases only, and names the one they saw: the file as it is now must still be that one.
    const { file } = edit;
    if (!/^use-cases\/[^/]+\.json$/.test(String(file))) return { ok: false, error: `${file} is not a use case file (use-cases/<id>.json)` };
    if (!isObj(edit.base)) return { ok: false, error: `delete-file needs the use case as base (${file})` };
    if (!has(files, file)) return { ok: false, conflict: { path: "", current: undefined } };
    const plain = (d) => { const c = withIds(file, d); delete c.$schema; return c; };
    if (!same(plain(files[file]), plain(edit.base))) return { ok: false, conflict: { path: "", current: files[file] } };
    edit = { op: "delete-file", file, base: docHash(files[file]) };
  }
  const reason = checkOp(files, edit);
  if (reason) {
    if (/ (changed|is missing)( in |$)/.test(reason)) return { ok: false, conflict: { path: edit.path, current: currentAt(files, edit) } };
    return { ok: false, error: reason };
  }
  const { files: after, inverse } = applyOp(files, edit);
  const refused = addedErrors(files, after);
  if (refused.length) return { ok: false, refused };
  return { ok: true, files: after, entry: { type: "edit", file: edit.file, op: structuredClone(edit), inverse } };
}

/** The file a decision lives in: the use case's file, or project.json when no use case is named (screen, condition keys). */
function decisionFile(files, useCase) {
  if (!useCase) return has(files, "project.json") ? "project.json" : null;
  return Object.keys(files).find((k) => k.startsWith("use-cases/") && isObj(files[k]) && files[k].id === useCase) || null;
}

/** The edit that stores (or, with decision null, deletes) a decision. */
function decisionEdit(files, { useCase, key, decision, reason, useCaseElsewhere, by = "owner", reviewed }) {
  const file = decisionFile(files, useCase);
  if (!file) return { error: useCase ? `use case ${useCase} unknown` : "project.json is missing" };
  if (!key) return { error: `a decision needs a key (${file})` };
  const decisions = files[file].decisions;
  const current = isObj(decisions) && has(decisions, key) ? decisions[key] : undefined;
  const path = `/decisions/${esc(key)}`;
  if (decision === null || decision === undefined) {
    if (current === undefined) return { error: `${key} has no decision in ${file}` };
    return { op: { op: "remove", file, path, base: current } };
  }
  const why = typeof reason === "string" ? reason.trim() : "";
  if (decision === "not-applicable" && !why) return { error: `Not applicable needs a reason: say why ${key} does not apply (${useCase || "project"}).` };
  const value = { decision };
  if (why) value.reason = why;
  if (useCaseElsewhere) value.useCase = useCaseElsewhere;
  value.by = by;
  if (by === "claude") value.reviewed = reviewed === true;
  if (current !== undefined) return { op: { op: "replace", file, path, base: current, value } };
  // The first decision adds the whole object; its inverse removes only this key, so later decisions do not block it.
  if (!isObj(decisions)) return { op: { op: "add", file, path: "/decisions", value: { [key]: value } }, inverse: { op: "remove", file, path, base: value } };
  return { op: { op: "add", file, path, value } };
}

/** Decide a candidate key: add or replace /decisions/<key>; decision null (Reopen) removes it. */
export function decide(files, d) {
  const r = decisionEdit(files, d);
  if (r.error) return { ok: false, error: r.error };
  const e = applyEdit(files, r.op);
  if (e.ok && r.inverse) e.entry.inverse = r.inverse;
  return e;
}

/** One line for a failed edit. */
function failure(r) {
  if (r.error) return r.error;
  if (r.refused) return `Removing it would break: ${r.refused.join("; ")}`;
  return `${r.conflict.path} changed`;
}

/** Decide several keys in turn; each sees the one before. Failures are reported, the rest applied. */
export function decideMany(files, list) {
  let cur = files;
  const entries = [], failed = [];
  for (const d of list) {
    const r = decide(cur, d);
    if (r.ok) { cur = r.files; entries.push(r.entry); }
    else failed.push({ useCase: d.useCase, key: d.key, error: failure(r) });
  }
  return { files: cur, entries, failed };
}

/** Mark a decision Claude made as reviewed. */
export function review(files, { useCase, key }) {
  const file = decisionFile(files, useCase);
  if (!file) return { ok: false, error: useCase ? `use case ${useCase} unknown` : "project.json is missing" };
  const dec = (files[file].decisions || {})[key];
  if (!isObj(dec)) return { ok: false, error: `${key} has no decision in ${file}` };
  if (dec.by !== "claude") return { ok: false, error: `the decision on ${key} in ${file} is not by claude` };
  return applyEdit(files, { op: "replace", file, path: `/decisions/${esc(key)}`, base: dec, value: { ...dec, reviewed: true } });
}

/**
 * Undo a History entry: apply its inverse (or inverses, for an accept) if every op still applies and validation
 * gains no error. The returned entry undoes the undo.
 */
export function undoEntry(files, entry) {
  const ops = entry.inverses || (entry.inverse ? [entry.inverse] : []);
  if (!ops.length) return { ok: false, error: "nothing to undo" };
  let after, inverses;
  try { ({ files: after, inverses } = applyOps(files, ops)); } catch (e) { return { ok: false, error: e.message }; }
  const added = addedErrors(files, after);
  if (added.length) return { ok: false, error: `Undoing it would break: ${added.join("; ")}` };
  return { ok: true, files: after, entry: { type: "undo", of: entry.id, inverses } };
}
