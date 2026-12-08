// Journeys on disk (Node only). Two formats:
//
//   Folder (default):  .journeys/project.json          project, actors, surfaces, groups, screens
//                      .journeys/journeys/<id>.json     one journey per file
//   Single file:       journeys.json                    everything, with a "journeys" array
//
// Both load into the same document that src/model.js validates.

import { readFile, writeFile, readdir, stat, mkdir } from "node:fs/promises";
import { resolve, join, dirname, basename, relative, isAbsolute, sep } from "node:path";

export const FOLDER_NAMES = [".journeys", "journeys"];
export const SCHEMA_URL = "https://raw.githubusercontent.com/thays42/journeys/main/schema/";

const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };
const isDir = async (p) => { try { return (await stat(p)).isDirectory(); } catch { return false; } };

/** Find journeys from a path (folder, project.json, journeys.json) or from cwd. */
export async function locate(arg, cwd = process.cwd()) {
  const tryDir = async (d) => {
    if (await exists(join(d, "project.json"))) return { kind: "folder", dir: d, base: d };
    for (const n of FOLDER_NAMES) if (await exists(join(d, n, "project.json"))) return { kind: "folder", dir: join(d, n), base: join(d, n) };
    if (await exists(join(d, "journeys.json"))) return { kind: "file", file: join(d, "journeys.json"), base: d };
    return null;
  };
  if (!arg) {
    const r = await tryDir(cwd);
    if (r) return r;
    throw new Error(`No journeys found in ${cwd}. Expected .journeys/project.json (run "journeys init") or journeys.json.`);
  }
  const p = resolve(cwd, arg);
  if (await isDir(p)) {
    const r = await tryDir(p);
    if (r) return r;
    throw new Error(`No journeys found in ${arg}. Expected project.json, .journeys/project.json or journeys.json.`);
  }
  if (!(await exists(p))) throw new Error(`Not found: ${arg}`);
  if (basename(p) === "project.json") return { kind: "folder", dir: dirname(p), base: dirname(p) };
  return { kind: "file", file: p, base: dirname(p) };
}

const naturalId = (a, b) => a.localeCompare(b, undefined, { numeric: true });

/** Sort journeys by group order, then id. */
export function sortJourneys(journeys, groups) {
  const order = new Map((groups || []).map((g, i) => [g.id, i]));
  return journeys.slice().sort((a, b) => ((order.get(a.group) ?? 999) - (order.get(b.group) ?? 999)) || naturalId(a.id || "", b.id || ""));
}

/**
 * Load a document. Returns { doc, sources, problems }.
 * sources maps "project" and each journey id to its file. problems are file-level errors
 * (bad JSON, file name that does not match the id) to report beside validate().
 */
export async function load(loc) {
  const problems = [];
  const readJson = async (f) => {
    try { return JSON.parse(await readFile(f, "utf8")); }
    catch (e) { problems.push(`${f}: ${e.message}`); return null; }
  };
  if (loc.kind === "file") {
    const doc = await readJson(loc.file);
    const sources = { project: loc.file };
    if (doc && Array.isArray(doc.journeys)) doc.journeys.forEach((j) => { if (j && j.id) sources[j.id] = loc.file; });
    return { doc, sources, problems };
  }
  const projectFile = join(loc.dir, "project.json");
  const project = await readJson(projectFile);
  const sources = { project: projectFile };
  const jdir = join(loc.dir, "journeys");
  const files = (await isDir(jdir)) ? (await readdir(jdir)).filter((f) => f.endsWith(".json")).sort(naturalId) : [];
  const journeys = [];
  for (const f of files) {
    const full = join(jdir, f);
    const j = await readJson(full);
    if (!j) continue;
    delete j.$schema;
    if (j.id && `${j.id}.json` !== f) problems.push(`${full}: file name must be ${j.id}.json (the journey's id)`);
    if (j.id) sources[j.id] = full;
    journeys.push(j);
  }
  if (!project) return { doc: null, sources, problems };
  if (project.journeys !== undefined) problems.push(`${projectFile}: remove "journeys"; each journey goes in journeys/<id>.json`);
  const { $schema, journeys: _ignored, ...rest } = project;
  const doc = { ...rest, journeys: sortJourneys(journeys, project.groups) };
  return { doc, sources, problems };
}

/** Rewrite relative preview URLs when the base folder moves. */
export function rebasePreviews(screens, fromDir, toDir) {
  const out = {};
  for (const [name, s] of Object.entries(screens || {})) {
    const c = { ...s };
    if (c.preview && !/^[a-z][a-z0-9+.-]*:|^\/|^#/i.test(c.preview)) {
      const [path, rest = ""] = c.preview.split(/(?=[?#])/);
      let rel = relative(toDir, resolve(fromDir, path)).split(sep).join("/");
      if (!rel.startsWith(".")) rel = "./" + rel;
      c.preview = rel.replace(/^\.\/(?=\.\.)/, "") + rest;
    }
    out[name] = c;
  }
  return out;
}

const json = (v) => JSON.stringify(v, null, 2) + "\n";

/** Write a document as a folder. Existing journey files with other ids are left alone. */
export async function writeFolder(doc, dir, { fromDir } = {}) {
  await mkdir(join(dir, "journeys"), { recursive: true });
  const { journeys = [], $schema, ...project } = doc;
  if (fromDir) project.screens = rebasePreviews(project.screens, fromDir, dir);
  await writeFile(join(dir, "project.json"), json({ $schema: SCHEMA_URL + "project.schema.json", ...project }));
  for (const j of journeys) await writeFile(join(dir, "journeys", `${j.id}.json`), json({ $schema: SCHEMA_URL + "journey.schema.json", ...j }));
  return { project: join(dir, "project.json"), journeys: journeys.map((j) => join(dir, "journeys", `${j.id}.json`)) };
}

/** Write a document as one file. */
export async function writeFile1(doc, file, { fromDir } = {}) {
  const { $schema, ...rest } = doc;
  const out = { $schema: SCHEMA_URL + "journeys.schema.json", ...rest };
  if (fromDir) out.screens = rebasePreviews(out.screens, fromDir, dirname(file));
  await writeFile(file, json(out));
}

/** Starter project.json for "journeys init". */
export function starterProject(name) {
  return {
    version: 1,
    project: { name, subject: "the user" },
    actors: { user: { label: "User" }, agent: { label: "Agent" }, system: { label: "System" } },
    surfaces: {
      phone: { label: "Phone", viewport: { width: 390, height: 844 } },
      desk: { label: "Desk", viewport: { width: 1440, height: 900 } },
    },
    groups: [],
    screens: {},
  };
}

/** Map validate() paths like "journeys[3] (j-x)" to the journey's file. */
export function withFiles(messages, doc, sources, root) {
  const rel = (f) => (root && isAbsolute(f) ? relative(root, f) || f : f);
  return messages.map((m) => {
    const mm = /^journeys\[(\d+)\](?: \(([^)]+)\))?(.*)$/.exec(m);
    if (mm) {
      const j = doc.journeys[+mm[1]];
      const id = mm[2] || (j && j.id);
      const f = id && sources[id];
      if (f && sources[id] !== sources.project) return `${rel(f)}: ${mm[3].replace(/^[.:]\s*/, "")}`;
    }
    return sources.project ? `${rel(sources.project)}: ${m}` : m;
  });
}
