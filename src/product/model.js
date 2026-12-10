// The product model: project.json plus use cases, with defaults filled (spec: "Defaults and what is required").
import { mainSteps, extSteps, resolveAt } from "./steps.js";

export const normState = (s) => (s === undefined || s === null ? "none" : s);
export const objType = (ref) => (ref ? String(ref).split("#")[0] : ref);
export function causesOf(tr) {
  const c = tr.cause === undefined ? "actor" : tr.cause;
  return new Set(Array.isArray(c) ? c : [c]);
}

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

/** Build the model. Use cases are deep-cloned, then defaults are filled. */
export function createModel(project, useCases) {
  const p = project || {};
  const m = {
    project: p,
    ucs: new Map(),
    personas: p.personas || {},
    actors: p.actors || {},
    screens: p.screens || {},
    objects: p.objects || {},
    conditions: p.conditions || {},
    rules: p.rules || {},
    goals: p.goals || {},
    surfaces: Object.keys(p.surfaces || {}),
    productExtensions: p.extensions || [],
    takers: new Map(),
    warnings: [],
    kindOf(a) {
      const id = typeof a === "string" ? a.split("#")[0] : a;
      if (id === undefined || id === null || id === "system") return "system";
      if (id in this.personas) return "persona";
      const act = this.actors[id];
      return act ? act.kind || "system" : "unknown";
    },
    defaultState(sc) {
      const states = (this.screens[sc] || {}).states || {};
      for (const [k, v] of Object.entries(states)) if (v && v.default) return k;
      return null;
    },
  };
  for (const u0 of useCases) {
    const u = structuredClone(u0);
    applyDefaults(m, u);
    m.ucs.set(u.id, u);
  }
  for (const u of m.ucs.values()) {
    const all = [...mainSteps(u), ...(u.extensions || []).filter(isObj).flatMap(extSteps)];
    for (const st of all) for (const t of st.transitions || []) {
      const k = `${objType(t.object)}:${normState(t.to)}`;
      if (!m.takers.has(k)) m.takers.set(k, new Set());
      m.takers.get(k).add(String(st.actor || "").split("#")[0]);
    }
  }
  return m;
}

/** Write default step ids in place: `s<n>` for main steps, `<ext id>.<n>` for extension steps (1-based position). */
export function fillIds(u) {
  const fill = (steps, prefix) => steps.forEach((st, i) => {
    if (isObj(st) && st.id === undefined) st.id = `${prefix}${i + 1}`;
  });
  fill(u.steps || [], "s");
  for (const e of u.extensions || []) if (isObj(e)) fill(e.steps || [], `${e.id}.`);
  return u;
}

function applyDefaults(m, u) {
  fillIds(u);
  const names = Object.keys(m.personas);
  const only = names.length === 1 ? names[0] : null;
  const personas = (u.personas && u.personas.length ? u.personas : null)
    || ((m.goals[u.goal] || {}).personas && (m.goals[u.goal] || {}).personas.length ? m.goals[u.goal].personas : null)
    || (only ? [only] : []);
  u.personas = personas;
  const fill = (steps, prev) => {
    let [pa, ps, psc] = prev;
    steps.forEach((st, i) => {
      if (!isObj(st)) return;
      if (!st.actor) st.actor = pa || (personas[0] !== undefined ? personas[0] : only);
      if (!st.screen && !st.include) st.screen = psc;
      if (!st.surface) st.surface = (m.screens[st.screen] || {}).surface || (m.surfaces.length === 1 ? m.surfaces[0] : ps);
      pa = st.actor; ps = st.surface;
      psc = (st.ends || {}).screen || st.screen;
    });
  };
  fill(u.steps || [], [null, null, null]);
  for (const e of u.extensions || []) {
    if (!isObj(e)) continue;
    const loc = resolveAt(u, e.at);
    let prev = [null, null, null];
    if (loc) {
      const arr = loc.container === "main" ? mainSteps(u) : extSteps(loc.container);
      const a = arr[loc.index];
      if (a) prev = [a.actor, a.surface, e.mode !== "after" ? a.screen : ((a.ends || {}).screen || a.screen)];
    }
    fill(e.steps || [], prev);
  }
}
