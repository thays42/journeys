// The product workspace on disk: model files as a file map, atomic writes, serve state, history, later.json
// (spec: "Files", "Editing and the queue"). Keys of a file map are relative to the .journeys folder.
import { readFile, writeFile, readdir, rename, unlink, mkdir, appendFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { loadProduct } from "./load.js";
import { same } from "./ops.js";

const STATE = ".serve-state.json";
const HISTORY = "history.jsonl";
const LATER = "later.json";
const IGNORED = ["requests/", "history.jsonl", ".serve-state.json", "runs/"];

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const readText = async (f) => { try { return await readFile(f, "utf8"); } catch { return null; } };
const readJson = async (f) => { const t = await readText(f); try { return t === null ? null : JSON.parse(t); } catch { return null; } };
const useCaseNames = async (dir) => {
  try { return (await readdir(join(dir, "use-cases"))).filter((f) => f.endsWith(".json")).sort(); } catch { return []; }
};

/** The text a model file is written as: 2-space JSON and a trailing newline. */
/** An id that names one file or folder: no path separators, no "..", so a request cannot reach outside its folder. */
export const safeId = (id) => typeof id === "string" && /^[A-Za-z0-9][\w.-]*$/.test(id) && !id.includes("..");

export const toText = (doc) => JSON.stringify(doc, null, 2) + "\n";

/** sha256 hex of a text. */
export const hashOf = (text) => createHash("sha256").update(text).digest("hex");

/** Write a file atomically (<file>.tmp-<pid>, then rename), creating its folder. */
export async function writeAtomic(full, text) {
  await mkdir(dirname(full), { recursive: true });
  const tmp = `${full}.tmp-${process.pid}`;
  await writeFile(tmp, text);
  await rename(tmp, full);
}

/** project.json and every use-cases/*.json as a file map; problems as loadProduct reports them (bad files are left out). */
export async function readFiles(dir) {
  const { problems } = await loadProduct(dir);
  const files = {};
  const project = await readJson(join(dir, "project.json"));
  if (isObject(project)) files["project.json"] = project;
  for (const f of await useCaseNames(dir)) {
    const u = await readJson(join(dir, "use-cases", f));
    if (isObject(u) && u.id) files[`use-cases/${f}`] = u;
  }
  return { files, problems };
}

/** The model a file map holds: { project, useCases } (use cases by file name, $schema removed; clones). */
export function toModel(files) {
  const strip = (d) => { const c = structuredClone(d); delete c.$schema; return c; };
  const project = files["project.json"] ? strip(files["project.json"]) : {};
  const useCases = Object.keys(files).filter((k) => k.startsWith("use-cases/")).sort().map((k) => strip(files[k]));
  return { project, useCases };
}

/** Write each file of after whose JSON differs from before, delete files absent from after. Returns the names changed. */
export async function writeFiles(dir, before, after) {
  const changed = [];
  for (const [rel, doc] of Object.entries(after)) {
    if (rel in before && same(before[rel], doc)) continue;
    await writeAtomic(join(dir, rel), toText(doc));
    changed.push(rel);
  }
  for (const rel of Object.keys(before)) {
    if (rel in after) continue;
    try { await unlink(join(dir, rel)); } catch (e) { if (e.code !== "ENOENT") throw e; }
    changed.push(rel);
  }
  return changed;
}

/** Hashes of the model files on disk: project.json, use-cases/*.json, later.json (missing files are absent). */
export async function hashFiles(dir) {
  const names = ["project.json", ...(await useCaseNames(dir)).map((f) => `use-cases/${f}`), LATER];
  const hashes = {};
  for (const rel of names) {
    const t = await readText(join(dir, rel));
    if (t !== null) hashes[rel] = hashOf(t);
  }
  return hashes;
}

/** .serve-state.json; a missing or corrupt file gives a fresh state (hashes null: nothing seen yet). */
export async function loadState(dir) {
  const s = await readJson(join(dir, STATE));
  return {
    hashes: isObject(s?.hashes) ? s.hashes : null,
    outside: Array.isArray(s?.outside) ? s.outside : [],
    seenKeys: Array.isArray(s?.seenKeys) ? s.seenKeys : null,
  };
}

export const saveState = (dir, state) => writeAtomic(join(dir, STATE), toText(state));

/** A state whose hashes record what writeFiles just wrote (names from writeFiles, docs from its after map). */
export function markWritten(state, after, names) {
  const hashes = { ...(state.hashes || {}) };
  for (const rel of names) {
    if (rel in after) hashes[rel] = hashOf(toText(after[rel]));
    else delete hashes[rel];
  }
  return { ...state, hashes };
}

/**
 * Compare hashes on disk with the state: files that differ (changed, added or deleted) are "changed outside Journeys",
 * appended to state.outside (once per file) at now. The first look (state.hashes null) is the baseline and reports nothing.
 */
export function outsideChanges(state, hashes, now = new Date().toISOString()) {
  if (!state.hashes) return { state: { ...state, hashes: { ...hashes }, outside: [...state.outside] }, changed: [] };
  const names = [...new Set([...Object.keys(state.hashes), ...Object.keys(hashes)])].sort();
  const changed = names.filter((f) => state.hashes[f] !== hashes[f]);
  const outside = [...state.outside];
  for (const file of changed) if (!outside.some((o) => o.file === file)) outside.push({ file, at: now });
  return { state: { ...state, hashes: { ...hashes }, outside }, changed };
}

/** history.jsonl entries, oldest first; a bad line is skipped. */
export async function readHistory(dir) {
  const t = await readText(join(dir, HISTORY));
  if (!t) return [];
  const out = [];
  for (const line of t.split("\n")) {
    if (!line.trim()) continue;
    try { const e = JSON.parse(line); if (isObject(e)) out.push(e); } catch { /* skipped */ }
  }
  return out;
}

/** Append an entry to history.jsonl with the next id (h-<n>) and at. Returns the stored entry. */
export async function appendHistory(dir, entry) {
  const n = Math.max(0, ...(await readHistory(dir)).map((e) => Number(/^h-(\d+)$/.exec(e.id)?.[1] || 0)));
  const stored = { ...entry, id: `h-${n + 1}`, at: entry.at || new Date().toISOString() };
  const full = join(dir, HISTORY);
  const t = await readText(full);
  const sep = t && !t.endsWith("\n") ? "\n" : "";
  await appendFile(full, sep + JSON.stringify(stored) + "\n");
  return stored;
}

/** later.json: { items: { [key]: { at, sig } } }; missing or corrupt gives no items. */
export async function readLater(dir) {
  const l = await readJson(join(dir, LATER));
  return { items: isObject(l?.items) ? l.items : {} };
}

export const writeLater = (dir, later) => writeAtomic(join(dir, LATER), toText(later));

/** Create or extend <dir>/.gitignore with the git-ignored product files (each once). */
export async function ensureIgnore(dir) {
  const full = join(dir, ".gitignore");
  const t = (await readText(full)) || "";
  const have = new Set(t.split("\n").map((l) => l.trim()));
  const missing = IGNORED.filter((l) => !have.has(l));
  if (!missing.length) return;
  await writeFile(full, t + (t && !t.endsWith("\n") ? "\n" : "") + missing.join("\n") + "\n");
}
