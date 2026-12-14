// Moves a model's stored question keys to the current key shapes (journeys migrate).
//
// Move questions ("while it is <from>, it may become <to>") used to share the key object:<type>:<to> with
// start-state questions, so the first one found hid the rest and one decision closed them all. They now
// have their own key, object:<type>:<from>><to>. This rewrites what refers to the old keys so every
// question keeps the status it had: decisions, extension answers, request scopes and draft answers.
// Rules need no change: a rule that names a state also decides every move into it. It is safe to run more than once.
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { loadProduct } from "./load.js";
import { createModel } from "./model.js";
import { candidates } from "./candidates.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const OLD = /^object:([^:]+):([^:>*]+)$/;

/** For each use case: Map<old key, [new move keys]> for the move questions that used to share that key. */
export function moveKeyMap(project, useCases) {
  const m = createModel(project, useCases);
  const out = new Map();
  for (const u of m.ucs.values()) {
    const cands = candidates(m, u);
    const map = new Map();
    for (const c of cands.values()) {
      if (c.kind !== "object" || !String(c.key).includes(">")) continue;
      const old = `object:${c.type}:${c.to}`;
      if (!map.has(old)) map.set(old, []);
      map.get(old).push(c.key);
    }
    out.set(u.id, { map, keys: new Set(cands.keys()) });
  }
  return out;
}

/** Rewrite one use case in place. Returns the number of changes. */
export function migrateUseCase(u, { map, keys }) {
  let n = 0;
  if (isObj(u.decisions)) {
    for (const [k, d] of Object.entries({ ...u.decisions })) {
      const to = map.get(k);
      if (!to) continue;
      for (const nk of to) if (!(nk in u.decisions)) { u.decisions[nk] = structuredClone(d); n++; }
      if (!keys.has(k)) { delete u.decisions[k]; n++; }
    }
  }
  for (const e of u.extensions || []) {
    if (!isObj(e) || e.answers === undefined) continue;
    const list = typeof e.answers === "string" ? [e.answers] : [...e.answers];
    const next = [];
    for (const k of list) {
      const to = map.get(k);
      if (to && !keys.has(k)) next.push(...to);
      else { next.push(k); if (to) next.push(...to); }
    }
    const uniq = [...new Set(next)];
    if (JSON.stringify(uniq) !== JSON.stringify(list)) { e.answers = uniq; n++; }
  }
  return n;
}

/** A "<use case>:<key>" reference, rewritten. */
function migrateRef(ref, byUc) {
  const i = String(ref).indexOf(":");
  if (i < 0) return [ref];
  const uc = ref.slice(0, i), k = ref.slice(i + 1);
  const e = byUc.get(uc);
  const to = e && e.map.get(k);
  if (!to) return [ref];
  return [...(e.keys.has(k) ? [ref] : []), ...to.map((x) => `${uc}:${x}`)];
}

const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));
const writeJson = (f, v) => writeFile(f, JSON.stringify(v, null, 2) + "\n");
const list = async (d) => { try { return await readdir(d); } catch { return []; } };

/** Migrate the model in dir (a .journeys folder). With dryRun, nothing is written. Returns { changed: [files] }. */
export async function migrateProduct(dir, { dryRun = false } = {}) {
  const { project, useCases, sources } = await loadProduct(dir);
  const byUc = moveKeyMap(project, useCases);
  const changed = [];
  const save = async (file, value) => { changed.push(file); if (!dryRun) await writeJson(file, value); };

  for (const u0 of useCases) {
    const file = sources[u0.id];
    const raw = await readJson(file);
    if (migrateUseCase(raw, byUc.get(u0.id) || { map: new Map(), keys: new Set() })) await save(file, raw);
  }

  for (const f of (await list(join(dir, "requests"))).filter((x) => x.endsWith(".json"))) {
    const file = join(dir, "requests", f);
    const r = await readJson(file);
    const s = r.scope || {};
    const e = byUc.get(s.useCase);
    if (!e || !Array.isArray(s.candidates)) continue;
    const next = [...new Set(s.candidates.flatMap((k) => { const to = e.map.get(k); return to ? [...(e.keys.has(k) ? [k] : []), ...to] : [k]; }))];
    if (JSON.stringify(next) !== JSON.stringify(s.candidates)) { s.candidates = next; await save(file, r); }
  }

  for (const d of await list(join(dir, "drafts"))) {
    const file = join(dir, "drafts", d, "draft.json");
    let dr;
    try { dr = await readJson(file); } catch { continue; }
    let n = 0;
    if (Array.isArray(dr.answers)) {
      const next = [...new Set(dr.answers.flatMap((a) => migrateRef(a, byUc)))];
      if (JSON.stringify(next) !== JSON.stringify(dr.answers)) { dr.answers = next; n++; }
    }
    for (const g of dr.groups || []) for (const op of g.ops || []) {
      const mm = /^use-cases\/(.+)\.json$/.exec(op.file || "");
      const e = mm && byUc.get(mm[1]);
      if (!e) continue;
      const pm = /^\/decisions\/([^/]+)$/.exec(op.path || "");
      if (pm) {
        const to = e.map.get(pm[1].replace(/~1/g, "/").replace(/~0/g, "~"));
        if (to && to.length) { op.path = `/decisions/${to[0]}`; n++; }
      }
      if (isObj(op.value) && op.value.answers !== undefined && /^\/extensions\//.test(op.path || "")) {
        const fake = { extensions: [op.value] };
        if (migrateUseCase(fake, e)) n++;
      }
    }
    if (n) await save(file, dr);
  }
  return { changed };
}
