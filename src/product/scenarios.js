// Scenarios (the main path plus one per extension) and the object walk (spec: "Scenarios").
import { normState } from "./model.js";
import { mainSteps, extSteps, resolveAt, insideOf } from "./steps.js";

export { mainSteps, extSteps, resolveAt };

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const MAX_DEPTH = 8; // stops rejoin cycles

/** Steps from container[index] to the container's end, following an extension's end. */
function tail(uc, container, index, depth = 0) {
  if (depth > MAX_DEPTH) return [];
  if (container === "main") return mainSteps(uc).slice(index);
  return [...extSteps(container).slice(index), ...followEnd(uc, container, depth + 1)];
}

function followEnd(uc, ext, depth = 0) {
  const end = ext.end || {};
  if (!("rejoin" in end)) return [];
  const r = end.rejoin;
  if (r === "retry" || r === "next" || r === "resume") {
    const loc = resolveAt(uc, ext.at);
    if (!loc) return [];
    return tail(uc, loc.container, loc.index + (r === "retry" ? 0 : 1), depth);
  }
  const loc = resolveAt(uc, r);
  return loc && !insideOf(uc, loc, ext) ? tail(uc, loc.container, loc.index, depth) : [];
}

function prefix(uc, ext, depth = 0) {
  const loc = resolveAt(uc, ext.at);
  if (!loc || depth > MAX_DEPTH) return [];
  const cut = ext.mode === "after" || ext.mode === "alter" ? loc.index + 1 : loc.index;
  if (loc.container === "main") return mainSteps(uc).slice(0, cut);
  return [...prefix(uc, loc.container, depth + 1), ...extSteps(loc.container).slice(0, cut)];
}

function pathOf(uc, e) {
  const set = (e.start || {}).objects;
  return [...prefix(uc, e), ...(set ? [{ _set: set }] : []), ...extSteps(e), ...followEnd(uc, e)];
}

/**
 * [{ id, steps }]: "main" first, then one per extension ("<ext>@<step>" for each member of a list `at`),
 * then one per product-wide extension passed in ("*<id>", leaving at the first step).
 * The caller passes only the product-wide extensions that apply to this use case.
 * A { _set } marker step carries an extension's start.objects.
 */
export function scenarios(uc, { productExtensions = [] } = {}) {
  const out = [{ id: "main", steps: mainSteps(uc) }];
  for (const e of uc.extensions || []) {
    if (!isObj(e)) continue;
    if (Array.isArray(e.at)) for (const member of e.at) out.push({ id: `${e.id}@${member}`, steps: pathOf(uc, { ...e, at: member }) });
    else out.push({ id: e.id, steps: pathOf(uc, e) });
  }
  for (const e of productExtensions) out.push({ id: `*${e.id}`, steps: pathOf(uc, { ...e, at: "*" }) });
  return out;
}

/** The screens a step shows: [screen, state | null] for where it acts, where it ends, and (optionally) its views. */
export function screensOf(st, { views = true } = {}) {
  const out = [];
  if (st.screen) out.push([st.screen, st.screenState ?? null]);
  const en = st.ends || {};
  if (en.screen) out.push([en.screen, en.screenState ?? null]);
  if (views) for (const v of st.views || []) if (v && v.screen) out.push([v.screen, v.screenState ?? null]);
  return out;
}

/**
 * Walk steps from the use case's start.objects. onTrans(step, instance, from, to) sees every transition,
 * those of an included main scenario too. Returns each instance's final state.
 */
export function walk(model, uc, steps, onTrans) {
  const state = {};
  for (const [k, v] of Object.entries((uc.start || {}).objects || {})) state[k] = normState(v);
  const seen = new Set();
  let replay = false;
  for (const st of steps) {
    if (st.id !== undefined) { if (seen.has(st.id)) replay = true; seen.add(st.id); }
    if (st._set) {
      for (const [k, v] of Object.entries(st._set)) state[k] = normState(v);
      continue;
    }
    if (st.include) {
      const inc = model.ucs.get(st.include);
      if (inc) {
        const isteps = mainSteps(inc);
        const ids = isteps.map((s) => s.id);
        const a = ids.includes(st.from) ? ids.indexOf(st.from) : 0;
        const b = ids.includes(st.to) ? ids.indexOf(st.to) + 1 : isteps.length;
        for (const s2 of isteps.slice(a, b)) for (const t of s2.transitions || []) {
          const inst = t.object;
          const f = "from" in t ? normState(t.from) : state[inst];
          if (onTrans) onTrans(st, inst, f, normState(t.to));
          state[inst] = normState(t.to);
        }
      }
    }
    for (const t of st.transitions || []) {
      const inst = t.object;
      const cur = state[inst];
      let f;
      if ("from" in t) {
        f = normState(t.from);
        if (f === "*") f = cur;
        else if (cur !== undefined && cur !== f && !(replay && f === "none")) model.warnings.push(`${uc.id} ${st.id}: ${inst} is ${cur}, step says from ${f}`);
      } else f = cur;
      const to = normState(t.to);
      if (onTrans) onTrans(st, inst, f, to);
      state[inst] = to;
    }
  }
  return state;
}

