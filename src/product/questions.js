// Questions asked once per product: screen states (once per screen) and conditions (spec: "Candidates").
import { extAnswers } from "./candidates.js";
import { mainSteps, extSteps, screensOf } from "./scenarios.js";
import { ruleMatches } from "./status.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

/** { "screen:<sc>:<st>": status } for each state of a screen some main step shows that no main scenario shows. */
export function screenQuestions(model, { raw = false } = {}) {
  const pair = (sc, ss) => `${sc}\u0000${ss || model.defaultState(sc)}`;
  const mainShown = new Set(), extShown = new Set(), used = new Set();
  for (const u of model.ucs.values()) {
    for (const st of mainSteps(u)) for (const [sc, ss] of screensOf(st)) { mainShown.add(pair(sc, ss)); used.add(sc); }
    for (const e of u.extensions || []) if (isObj(e)) for (const st of extSteps(e)) for (const [sc, ss] of screensOf(st)) extShown.add(pair(sc, ss));
  }
  for (const e of model.productExtensions) for (const st of extSteps(e)) for (const [sc, ss] of screensOf(st)) extShown.add(pair(sc, ss));
  const dec = raw ? {} : (model.project.decisions || {});
  const out = {};
  for (const sc of [...used].sort()) {
    const scr = model.screens[sc] || {};
    if (scr.external) continue;
    for (const [k, v0] of Object.entries(scr.states || {})) {
      const v = v0 || {};
      if (v.default || v.ask === false || v.when || mainShown.has(`${sc}\u0000${k}`)) continue;
      const key = `screen:${sc}:${k}`;
      out[key] = key in dec ? dec[key].decision : (extShown.has(`${sc}\u0000${k}`) ? "handled" : "open");
    }
  }
  return out;
}

/**
 * { "condition:<c>[=<v>]": status } for every scoped condition not asked per use case.
 * Answered by a decision in project.json, then a product-wide extension, then a rule with no appliesTo.
 */
export function conditionQuestions(model, { raw = false } = {}) {
  const dec = raw ? {} : (model.project.decisions || {});
  const on = new Set();
  for (const e of model.productExtensions) for (const k of extAnswers(model, null, e)) if (k.startsWith("condition:")) on.add(k);
  const out = {};
  for (const [c, cd] of Object.entries(model.conditions)) {
    if (cd.ask === "per-use-case" || !(cd.surfaces || cd.everywhere || cd.concerns)) continue;
    const keys = (cd.values || []).slice(1).map((v) => `condition:${c}=${v}`);
    for (const k of keys.length ? keys : [`condition:${c}`]) {
      const ruled = !raw && Object.values(model.rules).some((r) => ruleMatches(r, k) && !r.appliesTo);
      out[k] = k in dec ? dec[k].decision : on.has(k) ? "handled" : ruled ? "rule" : "open";
    }
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
