// What no scenario reaches, references that point nowhere, and a use case's layers.
import { normState, objType, causesOf } from "./model.js";
import { mainSteps, extSteps, resolveAt, scenarios, screensOf, walk } from "./scenarios.js";
import { ucSurfaces } from "./candidates.js";
import { ruleApplies } from "./status.js";

/** The product-wide extensions that apply to a use case. */
export const productExtensionsFor = (model, uc) => model.productExtensions.filter((e) => ruleApplies(e, uc, ucSurfaces(uc)));

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

/** unreached: "<screen>:<state>" no scenario shows; uncaused: "<object>:<from>><to>" actor transitions no scenario takes. */
export function reach(model) {
  const shown = new Set(), taken = [];
  const show = (st) => { for (const [sc, ss] of screensOf(st)) shown.add(`${sc}\u0000${ss || model.defaultState(sc)}`); };
  for (const u of model.ucs.values())
    for (const s of scenarios(u, { productExtensions: productExtensionsFor(model, u) })) {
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

/** References the derivation cannot follow: at, rejoin, screens, objects, actors. */
export function refErrors(model) {
  const errs = [];
  const hasScreens = Object.keys(model.screens).length > 0;
  for (const u of model.ucs.values()) {
    const exts = (u.extensions || []).filter(isObj);
    for (const e of exts) {
      if (resolveAt(u, e.at) === null) errs.push(`${u.id} ${e.id}: at ${e.at} unknown`);
      const r = (e.end || {}).rejoin;
      if (r && !["resume", "next", "retry"].includes(r) && resolveAt(u, r) === null) errs.push(`${u.id} ${e.id}: rejoin ${r} unknown`);
    }
    for (const st of [...mainSteps(u), ...exts.flatMap(extSteps)]) {
      if (hasScreens && st.screen && !(st.screen in model.screens)) errs.push(`${u.id} ${st.id}: screen ${st.screen} not declared`);
      for (const t of st.transitions || []) if (!(objType(t.object) in model.objects)) errs.push(`${u.id} ${st.id}: object ${t.object} not declared`);
      if (model.kindOf(st.actor) === "unknown") errs.push(`${u.id} ${st.id}: actor ${st.actor} unknown`);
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
    || (st.uses && st.uses.length) || st.requires || (st.inputs && st.inputs.length) || st.optional || (st.checks && st.checks.length))) L.push("people");
  if (steps.some((st) => st.transitions && st.transitions.length) || Object.keys((uc.start || {}).objects || {}).length) L.push("objects");
  const sc = (uc.start || {}).conditions;
  if ((sc && (Array.isArray(sc) ? sc.length : Object.keys(sc).length)) || (uc.extensions || []).some((e) => isObj(e) && String(e.on || "").startsWith("condition:"))
    || Object.values(model.conditions).some((cd) => cd.ask === "per-use-case")) L.push("conditions");
  return L;
}
