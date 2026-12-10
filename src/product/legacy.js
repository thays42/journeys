// The product model as the old journeys document ({ version, project, actors, surfaces, screens, journeys }),
// one journey per use case: its main scenario. export --playwright, drift, results and check read it through
// planJourney, toPlaywrightSpec, drift, planCheck and ingestPlaywright unchanged (spec: "CLI and skills").
import { createModel } from "./model.js";
import { mainSteps, extSteps, scenarios, screensOf } from "./scenarios.js";
import { productExtensionsFor } from "./reach.js";

/** The explorer's stage size for a surface that gives none (src/app/player.js DEFAULT_VIEWPORT). */
export const DEFAULT_VIEWPORT = { width: 390, height: 844 };

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const START_KEYS = ["params", "seed", "storage"];
// Step fields the old document reads; the rest (transitions, uses, views, …) mean nothing to a test.
const STEP_KEYS = ["response", "surface", "screen", "screenState", "ends", "beats", "checks", "highlight", "note", "state", "ext"];
const MAX_INCLUDE = 8;

/** legacyDoc(project, useCases) → the old journeys document, one journey per use case (its main scenario). */
export function legacyDoc(project, useCases) {
  const p = project || {};
  const m = createModel(p, useCases);
  const actors = { system: { label: "System" } };
  for (const [id, x] of Object.entries(m.personas)) actors[id] = { label: (x && x.label) || id };
  for (const [id, x] of Object.entries(m.actors)) actors[id] = { label: (x && x.label) || id };
  const surfaces = {};
  for (const [id, s0] of Object.entries(p.surfaces || {})) {
    const s = { ...(isObj(s0) ? s0 : {}), label: (s0 && s0.label) || id };
    const frame = s.frame && (p.surfaces || {})[s.frame];
    if (!s.viewport && !(isObj(frame) && frame.viewport)) { s.viewport = DEFAULT_VIEWPORT; delete s.frame; }
    surfaces[id] = s;
  }
  const screens = {};
  for (const [name, s0] of Object.entries(m.screens)) {
    const s = isObj(s0) ? s0 : {};
    screens[name] = { ...s, status: ["built", "missing"].includes(s.status) ? s.status : s.preview || s.external ? "built" : "missing" };
  }

  const step = (st, id) => {
    const out = { id, actor: st.actor == null ? "system" : String(st.actor), action: st.action || st.response || "" };
    for (const k of STEP_KEYS) if (st[k] !== undefined && st[k] !== null) out[k] = structuredClone(st[k]);
    // A limit id in checks is a model fact (spec: "Limits"), not a test check.
    if (Array.isArray(out.checks)) { out.checks = out.checks.filter(isObj); if (!out.checks.length) delete out.checks; }
    if (!actors[out.actor]) actors[out.actor] = { label: out.actor };
    for (const sc of [out.screen, out.ends && out.ends.screen]) if (sc && !screens[sc]) screens[sc] = { status: "missing" };
    // Where the step leaves the viewer, as a screen beat at its end, so a test checks the route and check loads it.
    const en = out.ends || {};
    if (en.screen) {
      const beats = Array.isArray(out.beats) ? out.beats : [];
      const last = beats.filter((b) => isObj(b) && typeof b.screen === "string").map((b) => b.screen).pop() || out.screen;
      if (en.screen !== last || (en.screenState !== undefined && en.screenState !== out.screenState)) out.beats = [...beats, { screen: en.screen }];
    }
    return out;
  };
  // An include step stands for the included main scenario (from..to); its steps get ids "<include step>/<step>".
  const expand = (list, depth, seen) => list.flatMap((st) => {
    if (!st.include) return [step(st, String(st.id))];
    const inc = m.ucs.get(st.include);
    if (!inc || depth >= MAX_INCLUDE || seen.has(inc.id)) return [step({ ...st, action: st.action || `Include ${st.include}.` }, String(st.id))];
    const all = mainSteps(inc), ids = all.map((s) => s.id);
    const a = ids.includes(st.from) ? ids.indexOf(st.from) : 0;
    const b = ids.includes(st.to) ? ids.indexOf(st.to) + 1 : all.length;
    return expand(all.slice(a, b), depth + 1, new Set([...seen, inc.id])).map((x) => ({ ...x, id: `${st.id}/${x.id}` }));
  });

  const journeys = [...m.ucs.values()].map((u) => {
    const start = isObj(u.start) ? Object.fromEntries(Object.entries(u.start).filter(([k]) => START_KEYS.includes(k))) : {};
    return {
      id: u.id, title: u.title || u.id, status: u.status === "exists" ? "exists" : "wanted",
      trigger: u.trigger === undefined ? "" : u.trigger, outcome: u.outcome || "",
      frequency: isObj(u.frequency) ? u.frequency : { cadence: "unknown" },
      ...(u.evidence ? { evidence: u.evidence } : {}),
      ...(Object.keys(start).length ? { start } : {}),
      ...(typeof u.test === "string" ? { test: u.test } : {}),
      steps: expand(mainSteps(u), 0, new Set([u.id])),
    };
  });
  return {
    version: 1, project: isObj(p.project) && p.project.name ? p.project : { ...(p.project || {}), name: "Project" },
    ...(isObj(p.app) ? { app: p.app } : {}), ...(isObj(p.fixtures) ? { fixtures: p.fixtures } : {}),
    actors, surfaces, screens, journeys,
  };
}

/**
 * Every screen state some scenario shows (main, extensions, product-wide extensions, views): [{ screen, state }],
 * once each, in the order first shown. state is the state shown (the screen's default when a step names none),
 * or null for a screen with no states. External screens are left out.
 */
export function reachedStates(project, useCases, { ids = [] } = {}) {
  const m = createModel(project || {}, useCases);
  const out = new Map();
  const show = (st) => {
    for (const [sc, ss] of screensOf(st)) {
      const scr = m.screens[sc];
      if (isObj(scr) && scr.external) continue;
      const state = ss || m.defaultState(sc) || null;
      const k = `${sc}\u0000${state}`;
      if (!out.has(k)) out.set(k, { screen: sc, state });
    }
  };
  for (const u of m.ucs.values()) {
    if (ids.length && !ids.includes(u.id)) continue;
    for (const s of scenarios(u, { productExtensions: productExtensionsFor(m, u) })) for (const st of s.steps) if (!st._set) show(st);
  }
  if (!ids.length) for (const e of m.productExtensions) for (const st of extSteps(e)) show(st);
  return [...out.values()];
}
