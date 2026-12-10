// What no scenario reaches, references that point nowhere, and a use case's layers.
import { normState, objType, causesOf } from "./model.js";
import { mainSteps, extSteps, resolveAt, scenarios, screensOf, walk } from "./scenarios.js";
import { insideOf } from "./steps.js";
import { ucSurfaces } from "./candidates.js";
import { ruleApplies } from "./status.js";

/** The product-wide extensions that apply to a use case; a not-applicable decision on extension:<id> turns one off (not in raw). */
export function productExtensionsFor(model, uc, { raw = false } = {}) {
  const dec = raw ? {} : uc.decisions || {};
  return model.productExtensions.filter((e) => ruleApplies(e, uc, ucSurfaces(uc)) && (dec[`extension:${e.id}`] || {}).decision !== "not-applicable");
}

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

/** unreached: "<screen>:<state>" no scenario shows; uncaused: "<object>:<from>><to>" actor transitions no scenario takes. */
export function reach(model, { raw = false } = {}) {
  const shown = new Set(), taken = [];
  const show = (st) => { for (const [sc, ss] of screensOf(st)) shown.add(`${sc}\u0000${ss || model.defaultState(sc)}`); };
  for (const u of model.ucs.values())
    for (const s of scenarios(u, { productExtensions: productExtensionsFor(model, u, { raw }) })) {
      for (const st of s.steps) show(st);
      walk(model, u, s.steps, (st, inst, f, to) => taken.push([objType(inst), f, to]));
    }
  for (const e of model.productExtensions) for (const st of extSteps(e)) show(st);
  const unreached = [];
  for (const [sc, scr] of Object.entries(model.screens)) {
    if (scr.external) continue;
    for (const [k, v] of Object.entries(scr.states || {}))
      if (!shown.has(`${sc}\u0000${k}`) && (v || {}).ask !== false) unreached.push(`${sc}:${k}`);
  }
  const uncaused = [];
  for (const [o, obj] of Object.entries(model.objects))
    for (const tr of obj.transitions || []) {
      const f = normState(tr.from), to = normState(tr.to);
      const cs = causesOf(tr);
      if (cs.has("timer") || cs.has("external") || cs.has("derived")) continue;
      const ok = taken.some(([oo, ff, tt]) => oo === o && tt === to && (ff === f || (f === "*" && ff !== undefined && ff !== "none")));
      if (!ok) uncaused.push(`${o}:${f}>${to}`);
    }
  return { unreached, uncaused };
}

/** True when following includes from `from` leads back to `home`. */
function includeCycle(model, from, home, seen = new Set()) {
  if (from === home) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  const inc = model.ucs.get(from);
  return !!inc && mainSteps(inc).some((st) => st.include && includeCycle(model, st.include, home, seen));
}

/** References the derivation cannot follow: at, rejoin, screens, objects, actors. */
export function refErrors(model) {
  const errs = [];
  const hasScreens = Object.keys(model.screens).length > 0;
  for (const u of model.ucs.values()) {
    const exts = (u.extensions || []).filter(isObj);
    for (const e of exts) {
      const refs = Array.isArray(e.at) ? e.at : typeof e.at === "string" && e.at.includes("..") ? e.at.split("..") : [e.at];
      if (!refs.length) errs.push(`${u.id} ${e.id}: at ${e.at} unknown`);
      for (const a of refs) if (resolveAt(u, a) === null) errs.push(`${u.id} ${e.id}: at ${a} unknown`);
      const r = (e.end || {}).rejoin;
      if (r && !["resume", "next", "retry"].includes(r)) {
        const loc = resolveAt(u, r);
        if (loc === null) errs.push(`${u.id} ${e.id}: rejoin ${r} unknown`);
        else if (insideOf(u, loc, e)) errs.push(`${u.id} ${e.id}: rejoin ${r} is inside its own extension`);
      }
    }
    for (const st of [...mainSteps(u), ...exts.flatMap(extSteps)]) {
      if (hasScreens && st.screen && !(st.screen in model.screens)) errs.push(`${u.id} ${st.id}: screen ${st.screen} not declared`);
      for (const t of st.transitions || []) if (!(objType(t.object) in model.objects)) errs.push(`${u.id} ${st.id}: object ${t.object} not declared`);
      if (model.kindOf(st.actor) === "unknown") errs.push(`${u.id} ${st.id}: actor ${st.actor} unknown`);
      for (const x of st.uses || []) if (model.kindOf(x) === "unknown") errs.push(`${u.id} ${st.id}: uses ${x} unknown`);
      if (st.viewer && model.kindOf(st.viewer) === "unknown") errs.push(`${u.id} ${st.id}: viewer ${st.viewer} unknown`);
      if (st.include && includeCycle(model, st.include, u.id)) errs.push(`${u.id} ${st.id}: include ${st.include} is a cycle`);
    }
  }
  return errs;
}

/** Layers a use case has, read from what it contains (spec: "Layers"). */
export function layersOf(model, uc) {
  const steps = mainSteps(uc);
  const L = ["sketch"];
  if (steps.some((st) => st.screen)) L.push("screens");
  if ((uc.personas || []).length > 1 || steps.some((st) => !["persona", "system"].includes(model.kindOf(st.actor))
    || (st.uses && st.uses.length) || st.requires || (st.inputs && st.inputs.length) || st.optional || (st.checks || []).some((c) => typeof c === "string"))) L.push("people");
  if (steps.some((st) => st.transitions && st.transitions.length) || Object.keys((uc.start || {}).objects || {}).length) L.push("objects");
  const sc = (uc.start || {}).conditions;
  // Only what the use case itself holds: a condition asked per use case is a question here, not a layer it has.
  if ((sc && (Array.isArray(sc) ? sc.length : Object.keys(sc).length)) || (uc.extensions || []).some((e) => isObj(e) && String(e.on || "").startsWith("condition:"))) L.push("conditions");
  return L;
}
