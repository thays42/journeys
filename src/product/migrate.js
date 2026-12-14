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
import { candidates, extAnswers, shownKeys, ucSurfaces, wildMoveKey } from "./candidates.js";
import { ruleApplies } from "./status.js";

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

/** Old field names: an extension's candidates/candidate are answers; confirmed is reviewed; limit ids in checks are limits. Returns the number of changes. */
export function renameAliases(u) {
  let n = 0;
  for (const e of u.extensions || []) {
    if (!isObj(e)) continue;
    for (const k of ["candidates", "candidate"]) {
      if (e[k] === undefined) continue;
      const add = typeof e[k] === "string" ? [e[k]] : e[k] || [];
      const cur = typeof e.answers === "string" ? [e.answers] : e.answers || [];
      e.answers = [...new Set([...cur, ...add])];
      delete e[k]; n++;
    }
  }
  // A step's limit ids used to sit in checks beside its test checks; they are its limits now.
  const steps = [...(u.steps || []), ...(u.extensions || []).filter(isObj).flatMap((e) => e.steps || [])].filter(isObj);
  for (const st of steps) {
    if (!Array.isArray(st.checks) || !st.checks.some((c) => typeof c === "string")) continue;
    st.limits = [...new Set([...(st.limits || []), ...st.checks.filter((c) => typeof c === "string")])];
    st.checks = st.checks.filter(isObj);
    if (!st.checks.length) delete st.checks;
    n++;
  }
  for (const x of [u.frequency, ...Object.values(isObj(u.decisions) ? u.decisions : {})])
    if (isObj(x) && "confirmed" in x) { if (!("reviewed" in x)) x.reviewed = x.confirmed; delete x.confirmed; n++; }
  return n;
}

/** Rewrite one use case in place. Returns the number of changes. */
export function migrateUseCase(u, { map, keys }) {
  let n = renameAliases(u);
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

const keysIn = (answers, keys) => [...keys].filter((k) => answers.has(k) || answers.has(wildMoveKey(k)));

/**
 * The keys each extension answered by what its first step showed and does not list: { ucId: { extId: [keys] } },
 * and for product-wide extensions { "*": { extId: [keys] } } over every use case they apply to.
 */
export function shownAnswers(project, useCases) {
  const m = createModel(project, useCases);
  const out = { "*": {} };
  const pw = new Map(); // product-wide: ext id -> { shown: Map<key, n>, asked: Map<key, n> }
  for (const u of m.ucs.values()) {
    const keys = new Set(candidates(m, u).keys());
    const surfaces = ucSurfaces(u);
    for (const e of (u.extensions || []).filter(isObj)) {
      const has = new Set(keysIn(extAnswers(m, u, e), keys));
      const add = keysIn(shownKeys(m, u, e), keys).filter((k) => !has.has(k));
      if (add.length) (out[u.id] ||= {})[e.id] = add.sort();
    }
    for (const e of m.productExtensions.filter((e) => isObj(e) && ruleApplies(e, u, surfaces))) {
      const t = pw.get(e.id) || { shown: new Map(), asked: new Map() };
      pw.set(e.id, t);
      const inc = (mp, k) => mp.set(k, (mp.get(k) || 0) + 1);
      for (const k of keys) inc(t.asked, k);
      for (const k of keysIn(shownKeys(m, u, e), keys)) inc(t.shown, k);
    }
  }
  // A product-wide extension's answers hold for every use case it applies to: list a key only where it was
  // shown in every use case that asks it.
  for (const [id, t] of pw) {
    const ks = [...t.shown].filter(([k, n]) => t.asked.get(k) === n).map(([k]) => k).sort();
    if (ks.length) out["*"][id] = ks;
  }
  return out;
}

/** Append keys to an extension's answers. Returns true when it changed. */
function addAnswers(e, keys) {
  if (!keys || !keys.length) return false;
  const cur = typeof e.answers === "string" ? [e.answers] : (e.answers || []);
  const next = [...new Set([...cur, ...keys])];
  if (next.length === cur.length) return false;
  e.answers = next;
  return true;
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

  // Keys first, against the files as they are; then answers, against the migrated model.
  const migrated = [];
  for (const u0 of useCases) {
    const file = sources[u0.id];
    const raw = await readJson(file);
    const n = migrateUseCase(raw, byUc.get(u0.id) || { map: new Map(), keys: new Set() });
    migrated.push({ file, raw, n });
  }
  const pj = await readJson(sources.project);
  const shown = shownAnswers(pj, migrated.map((x) => x.raw));
  let pn = 0;
  for (const e of pj.extensions || []) if (isObj(e) && addAnswers(e, shown["*"][e.id])) pn++;
  if (pn) await save(sources.project, pj);
  for (const { file, raw, n } of migrated) {
    let a = 0;
    for (const e of raw.extensions || []) if (isObj(e) && addAnswers(e, (shown[raw.id] || {})[e.id])) a++;
    if (n || a) await save(file, raw);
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
      if (isObj(op.value) && /^\/extensions\//.test(op.path || "") && op.value.id) {
        if (op.value.answers !== undefined && migrateUseCase({ extensions: [op.value] }, e)) n++;
        // What its first step shows, as the use case would be with the extension added.
        const base = migrated.find((x) => x.raw.id === mm[1]);
        if (base) {
          const u = structuredClone(base.raw);
          u.extensions = [...(u.extensions || []).filter((x) => !isObj(x) || x.id !== op.value.id), structuredClone(op.value)];
          const sh = shownAnswers(pj, migrated.map((x) => (x === base ? u : x.raw)));
          if (addAnswers(op.value, (sh[u.id] || {})[op.value.id])) n++;
        }
      }
    }
    if (n) await save(file, dr);
  }
  return { changed };
}
