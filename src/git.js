// Journeys at a git ref (Node only). A batch is the current branch's changes to the journeys,
// compared with the branch point from a base branch (default main).

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { relative, sep, dirname } from "node:path";
import { sortJourneys } from "./store.js";

const exec = promisify(execFile);
const posix = (p) => p.split(sep).join("/");

/** Run git in dir. Returns stdout (string, or Buffer with { buffer: true }), or null on error. */
export async function git(dir, args, { buffer = false } = {}) {
  try {
    const r = await exec("git", args, { cwd: dir, encoding: buffer ? "buffer" : "utf8", maxBuffer: 256 * 1024 * 1024 });
    return buffer ? r.stdout : r.stdout.trim();
  } catch { return null; }
}

export const repoRoot = (dir) => git(dir, ["rev-parse", "--show-toplevel"]);

/**
 * The batch's base: the merge-base of HEAD and the base branch.
 * base: a ref name, or empty to try main, origin/main, master, origin/master.
 * Returns { name, ref, sha, branch } or null when not in git or no base is found.
 */
export async function resolveBase(dir, base) {
  const root = await repoRoot(dir);
  if (!root) return null;
  const branch = await git(dir, ["rev-parse", "--abbrev-ref", "HEAD"]);
  for (const name of base ? [base] : ["main", "origin/main", "master", "origin/master"]) {
    if (!(await git(dir, ["rev-parse", "--verify", "--quiet", name + "^{commit}"]))) continue;
    const sha = await git(dir, ["merge-base", "HEAD", name]);
    if (sha) return { name, sha, short: sha.slice(0, 7), branch, root };
  }
  return null;
}

/** File text at a ref, or null. path is relative to the repo root. */
export const showFile = (root, sha, path, opts) => git(root, ["show", `${sha}:${path}`], opts);

/** Paths (relative to the repo root) of files under dir at a ref. */
export async function listFiles(root, sha, dir) {
  const out = await git(root, ["ls-tree", "-r", "--name-only", sha, "--", dir]);
  return out ? out.split("\n").filter(Boolean) : [];
}

/**
 * Load journeys as they were at a ref. loc is from store.locate().
 * Returns { doc, sources } (sources map ids to repo-relative paths) or null when they did not exist there.
 */
export async function loadAtRef(loc, base) {
  const root = base.root;
  const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };
  if (loc.kind === "file") {
    const path = posix(relative(root, loc.file));
    const doc = parse(await showFile(root, base.sha, path));
    if (!doc) return null;
    const sources = { project: path };
    for (const j of doc.journeys || []) sources[j.id] = path;
    return { doc, sources };
  }
  const dir = posix(relative(root, loc.dir));
  const project = parse(await showFile(root, base.sha, `${dir}/project.json`));
  if (!project) return null;
  const journeys = [], sources = { project: `${dir}/project.json` };
  for (const f of (await listFiles(root, base.sha, `${dir}/journeys`)).filter((f) => f.endsWith(".json") && dirname(f) === `${dir}/journeys`)) {
    const j = parse(await showFile(root, base.sha, f));
    if (!j || !j.id) continue;
    delete j.$schema;
    journeys.push(j);
    sources[j.id] = f;
  }
  const { $schema, journeys: _x, ...rest } = project;
  return { doc: { ...rest, journeys: sortJourneys(journeys, project.groups) }, sources };
}

/** URL path prefix under which serve shows files at a ref: /git/<sha>/<repo-relative path>. */
export const refUrl = (sha, root, abs) => `/git/${sha}/` + posix(relative(root, abs)).split("/").map(encodeURIComponent).join("/");

