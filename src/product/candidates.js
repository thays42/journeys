// Candidates: the questions the model asks of each use case (spec: "Candidates").
// Only the main scenario raises them, so writing extensions never adds open items.
import { normState, objType, causesOf } from "./model.js";
import { mainSteps, extSteps, screensOf, walk } from "./scenarios.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const NON_ACTOR = ["timer", "external", "derived"];
const hasAny = (set, xs) => xs.some((x) => set.has(x));
const overlaps = (list, set) => (list || []).some((x) => set.has(x));

/** The object's transitions out of state c; "*" matches any state that is not final and not in `except`. */
export function objTransFrom(model, type, c) {
  const obj = model.objects[type] || {};
  const finals = new Set(Object.entries(obj.states || {}).filter(([, v]) => v && v.final).map(([k]) => k));
  return (obj.transitions || []).filter((tr) => {
    const f = normState(tr.from);
    return f === c || (f === "*" && c !== undefined && c !== "none" && !finals.has(c) && !(tr.except || []).includes(c));
  });
}

/** Key of a move question: while the object is `from`, it may become `to`. */
export const moveKey = (type, from, to) => `object:${type}:${from}>${to}`;
/** The key any move into `to` matches: an extension that shows the object reaching `to` answers it. */
export const anyMoveKey = (type, to) => `object:${type}:*>${to}`;
/** For a move key, the key that matches any from-state; otherwise null. */
export function wildMoveKey(key) {
  const m = /^object:([^:]+):([^:>]+)>([^:>]+)$/.exec(key);
  return m ? anyMoveKey(m[1], m[3]) : null;
}

/** Surfaces the main scenario runs on. */
export function ucSurfaces(uc) {
  const s = new Set();
  for (const st of mainSteps(uc)) {
    if (st.surface) s.add(st.surface);
    if ((st.ends || {}).surface) s.add(st.ends.surface);
  }
  return s;
}

/**
 * Map<key, { key, kind, anchor, question, ...facts }>, made once per use case at its first anchor.
 * Screen questions are asked once per screen (questions.js) unless perUseCaseScreens is set.
 *
 * Object questions come in two families, with two key shapes:
 * - a move: "while it is <from>, it may become <to>" (other way out, while held): object:<type>:<from>><to>
 * - a start state: "at the start it may be <state>" (already moved, already exists, there is none,
 *   not yet, already there, a bound screen state): object:<type>:<state>
 * Object questions also carry facts for the question card: gen, type, from, to, causes.
 */
export function candidates(model, uc, { perUseCaseScreens = false } = {}) {
  const cands = new Map();
  const add = (key, kind, anchor, question, facts) => { if (!cands.has(key)) cands.set(key, { key, kind, anchor, question, ...(facts || {}) }); };
  const steps = mainSteps(uc);
  const sids = steps.map((s) => s.id);
  const firstId = sids.length ? sids[0] : "uc";
  const start = uc.start || {};
  const startObjs = Object.entries(start.objects || {}).map(([k, v]) => [k, normState(v)]);
  const surfaces = ucSurfaces(uc);
  const isMode = (type) => !!(model.objects[type] || {}).mode;

  // ---- the object walk: other ways out, race, while held
  const held = startObjs.filter(([, c]) => c !== "none").map(([inst, c]) => [inst, c, null]);
  const takenHere = new Set();
  const tk = (inst, f, to) => `${inst}\u0000${f}\u0000${to}`;
  const created = new Set();
  const firstTouch = new Map();
  const firstTrans = new Map();
  const mainTaken = [];
  const touch = (inst, sid) => { if (!firstTouch.has(inst)) firstTouch.set(inst, sid); };
  for (const st of steps) for (const o of st.objects || []) touch(o, st.id);
  walk(model, uc, steps, (st, inst, f, to) => {
    const type = objType(inst);
    const sid = st.id;
    touch(inst, sid);
    if (f !== undefined && f === to) {
      const selfCauses = new Set(objTransFrom(model, type, f).filter((tr) => normState(tr.to) === f).flatMap((tr) => [...causesOf(tr)]));
      if (selfCauses.has("actor") && !st.include) add(`edit:${type}`, "edit", sid, `they change the ${type} again`);
      return;
    }
    if (!firstTrans.has(inst)) firstTrans.set(inst, to);
    takenHere.add(tk(inst, f, to));
    if (f === "none") created.add(inst);
    if (st.include) return;
    mainTaken.push([inst, f, to, sid]);
    if (f === undefined) {
      model.warnings.push(`${uc.id} ${sid}: state of ${inst} unknown (set start.objects)`);
      return;
    }
    for (const tr of objTransFrom(model, type, f)) {
      const cs = causesOf(tr);
      if (normState(tr.to) === to && (cs.has("timer") || cs.has("external")) && cs.has("actor"))
        add(`race:${type}:${to}`, "race", sid, `time or an outside system does it first: ${type} ${f} -> ${to}`);
    }
    for (const tr of objTransFrom(model, type, f)) {
      const s = normState(tr.to);
      if (s === to || s === f) continue;
      if (tr.surfaces && !overlaps(tr.surfaces, surfaces)) continue;
      if (isMode(type) && !hasAny(causesOf(tr), NON_ACTOR)) continue;
      add(moveKey(type, f, s), "object", sid, `other way out: ${type} ${f} -> ${s}`, { gen: "other-way-out", type, from: f, to: s, causes: [...causesOf(tr)] });
    }
    if (to !== "none") held.push([inst, to, sid]);
  });
  for (const [inst, c, anchor] of held) {
    const type = objType(inst);
    for (const tr of objTransFrom(model, type, c)) {
      const cs = causesOf(tr);
      if (normState(tr.to) === c) {
        if (cs.has("actor") && !isMode(type)) add(`edit:${type}`, "edit", anchor || firstTouch.get(inst) || firstId, `they change the ${type} again`);
        continue;
      }
      if ((anchor !== null || isMode(type)) && !hasAny(cs, NON_ACTOR)) {
        const takers = model.takers.get(`${type}:${normState(tr.to)}`) || new Set();
        const others = [...takers].filter((a) => !(uc.personas || []).includes(a) && a !== "system" && a !== "");
        if (anchor === null || isMode(type) || !others.length) continue;
      }
      if (tr.surfaces && !overlaps(tr.surfaces, surfaces)) continue;
      const s = normState(tr.to);
      if (takenHere.has(tk(inst, c, s))) continue;
      if (anchor !== null) add(moveKey(type, c, s), "object", anchor, `while held: ${type} ${c} -> ${s} (${[...cs].join("/")})`, { gen: "while-held", type, from: c, to: s, causes: [...cs] });
      else add(`object:${type}:${s}`, "object", firstTouch.get(inst) || firstId, `already moved: ${type} may be ${s}, not ${c}, at the start`, { gen: "already-moved", type, from: c, to: s, causes: [...cs] });
    }
  }

  // ---- start objects: already exists, there is none, not yet, already there
  for (const [inst, c] of startObjs) {
    const type = objType(inst);
    const obj = model.objects[type] || {};
    if (obj.mode) continue;
    const anchor = firstTouch.get(inst) || firstId;
    const trs = obj.transitions || [];
    if (c === "none") {
      if (created.has(inst)) continue;
      for (const tr of trs)
        if (normState(tr.from) === "none" && normState(tr.to) !== "none")
          add(`object:${type}:${normState(tr.to)}`, "object", anchor, `already exists: there may already be a ${type}`, { gen: "already-exists", type, from: "none", to: normState(tr.to) });
      continue;
    }
    if (trs.some((tr) => normState(tr.from) === "none" && normState(tr.to) === c)) add(`object:${type}:none`, "object", anchor, `there is none: no ${type} yet`, { gen: "there-is-none", type, from: c, to: "none" });
    for (const tr of trs) {
      const f0 = normState(tr.from);
      const cs = causesOf(tr);
      if (normState(tr.to) === c && !["*", "none", c].includes(f0) && !cs.has("actor") && hasAny(cs, NON_ACTOR))
        add(`object:${type}:${f0}`, "object", anchor, `not yet: ${type} may still be ${f0}, not ${c}`, { gen: "not-yet", type, from: c, to: f0, causes: [...cs] });
    }
    if (firstTrans.has(inst) && ![c, "none"].includes(firstTrans.get(inst)))
      add(`object:${type}:${firstTrans.get(inst)}`, "object", anchor, `already there: already ${firstTrans.get(inst)}`, { gen: "already-there", type, from: c, to: firstTrans.get(inst) });
  }

  // ---- take it back
  mainTaken.forEach(([inst, f, to, sid], i) => {
    if (f === undefined || f === to || to === "none") return;
    const type = objType(inst);
    if (isMode(type)) return;
    const later = new Set(mainTaken.slice(i + 1).map(([a, b, c]) => tk(a, b, c)));
    for (const tr of objTransFrom(model, type, to))
      if (normState(tr.to) === f && causesOf(tr).has("actor") && !later.has(tk(inst, to, f)) && !cands.has(moveKey(type, to, f)) && !cands.has(`object:${type}:${f}`))
        add(`reverse:${type}:${to}>${f}`, "reverse", sid, `they take it back: ${type} ${to} -> ${f}`);
  });

  // ---- afterwards
  const lastId = sids.length ? sids[sids.length - 1] : "uc";
  for (const [inst, c] of Object.entries(walk(model, uc, steps))) {
    const type = objType(inst);
    if (c === undefined || c === "none" || isMode(type)) continue;
    if (!mainTaken.some(([i2]) => i2 === inst)) continue;
    for (const tr of objTransFrom(model, type, c)) {
      const s2 = normState(tr.to);
      if (causesOf(tr).has("actor") && s2 !== c && !cands.has(moveKey(type, c, s2)) && !cands.has(`object:${type}:${s2}`))
        add(`after:${type}:${s2}`, "after", lastId, `afterwards they change it: ${type} ${c} -> ${s2}`);
    }
  }

  // ---- conditions asked per use case (only with ask: "per-use-case"), variants
  const assumed = start.conditions || [];
  const assumedVals = isObj(assumed) ? assumed : {};
  const assumedSet = new Set(Array.isArray(assumed) ? assumed : Object.keys(assumed));
  const touchedObjs = new Set([
    ...steps.flatMap((st) => [...(st.objects || []), ...(st.transitions || []).map((t) => t.object)]).map(objType),
    ...startObjs.map(([k]) => objType(k))]);
  const changedObjs = new Set(steps.flatMap((st) => (st.transitions || []).map((t) => objType(t.object))));
  const shownScreens = new Set(steps.flatMap((st) => screensOf(st, { views: false }).map(([sc]) => sc)));
  const actorsUsed = new Set([...steps.map((st) => st.actor), ...steps.flatMap((st) => st.uses || [])]);
  for (const [c, cd] of Object.entries(model.conditions)) {
    const sf = cd.surfaces, conc = cd.concerns;
    if (!sf && !conc && !cd.everywhere) continue;
    if (sf && !overlaps(sf, surfaces)) continue;
    if (cd.ask !== "per-use-case") continue;
    if (conc) {
      const hit = conc.some((x) => {
        const i = x.indexOf(":");
        const k = x.slice(0, i), n = x.slice(i + 1);
        return (k === "object" && changedObjs.has(n)) || (k === "screen" && shownScreens.has(n)) || (k === "actor" && actorsUsed.has(n))
          || (k === "group" && (uc.group === n || String(uc.id).startsWith(`uc-${n}-`)));
      });
      if (!hit) continue;
    }
    let anchor = "uc";
    if (sf) { const st = steps.find((s) => sf.includes(s.surface)); if (st) anchor = st.id; }
    if (cd.values && cd.values.length) {
      const base = c in assumedVals ? assumedVals[c] : cd.values[0];
      for (const v of cd.values) if (v !== base) add(`condition:${c}=${v}`, "condition", anchor, `${cd.label || c} = ${v}`);
    } else if (!assumedSet.has(c)) add(`condition:${c}`, "condition", anchor, cd.label || c);
  }
  for (const [name, vals] of Object.entries(uc.variants || {}))
    for (const v of vals.slice(1)) add(`variant:${name}:${v}`, "variant", "uc", `${name} = ${v}`);

  // ---- actor-driven
  let prev = null, prevViewer = null, lastParty = null;
  const askedOnce = new Set();
  for (const st of steps) {
    const sid = st.id;
    if (st.include) { prev = st; continue; }
    const a = st.actor, k = model.kindOf(a);
    const viewer = k === "persona" ? a : (st.viewer || prevViewer);
    if (k === "persona" && prev !== null && prev.actor !== a && lastParty !== null && lastParty !== a)
      add(`silent:${a}@${sid}`, "silent", sid, `${a} never acts, or acts late`);
    if (k === "agent" && !(prev !== null && prev.actor === a)) add(`agent:${a}@${sid}`, "agent", sid, `${a} refuses, is wrong, partial, or silent`);
    const extKey = (x) => {
      if ((model.actors[x] || {}).askOnce) {
        if (askedOnce.has(x)) return;
        askedOnce.add(x);
        add(`external:${x}`, "external", sid, `${x} slow, fails or disagrees (asked once)`);
      } else add(`external:${x}@${sid}`, "external", sid, `${x} slow, fails or disagrees`);
    };
    if (k === "external") extKey(a);
    for (const x of st.uses || []) {
      const xk = model.kindOf(x);
      if (xk === "external") extKey(x);
      else if (xk === "agent") add(`agent:${x}@${sid}`, "agent", sid, `${x} refuses, is wrong, partial, or silent`);
    }
    const req = st.requires;
    if (req) {
      const scrReq = (model.screens[st.screen] || {}).requires;
      const gp = new Set([...((model.goals[uc.goal] || {}).personas || []), ...(uc.personas || [])]);
      if (scrReq !== req && [...gp].some((p) => p in model.personas && !((model.personas[p] || {}).roles || []).includes(req)))
        add(`permission:${req}@${sid}`, "permission", sid, `someone without ${req}`);
    }
    const scr = model.screens[st.screen] || {};
    const extRun = scr.external && prev !== null && prev.screen === st.screen;
    if (k === "persona" && (st.optional || (scr.external && !extRun) || ["confirm", "prompt", "sign-in"].includes(scr.kind)))
      add(`backout@${sid}`, "backout", sid, "they back out or skip");
    // checks also holds the step's test checks (objects, read by export, drift and check); only names are limits.
    for (const lim of (st.checks || []).filter((c) => typeof c === "string"))
      add(`limit:${lim}@${sid}`, "limit", sid, `${((model.project.limits || {})[lim] || {}).label || lim} is reached`);
    for (const f of st.inputs || []) add(`input:${f}@${sid}`, "input", sid, `${f} empty, out of range or malformed`);
    prev = st;
    prevViewer = viewer;
    if (k !== "system") lastParty = a;
  }

  // ---- screen states: bound states ask their key where the object is touched
  const mainShown = new Set();
  for (const st of steps) for (const [sc, ss] of screensOf(st, { views: false })) mainShown.add(`${sc}\u0000${ss || model.defaultState(sc)}`);
  for (const st of steps) for (const [sc] of screensOf(st, { views: false })) {
    const scr = model.screens[sc];
    if (!scr || scr.external) continue;
    for (const [k, v0] of Object.entries(scr.states || {})) {
      const v = v0 || {};
      if (v.default || v.ask === false || mainShown.has(`${sc}\u0000${k}`)) continue;
      if (v.when) {
        const i = v.when.indexOf(":");
        const [k2, rest] = i < 0 ? [v.when, ""] : [v.when.slice(0, i), v.when.slice(i + 1)];
        if (k2 === "object" && touchedObjs.has(rest.split(":")[0])) add(v.when, "object", st.id, `${sc} shows ${k}`, { gen: "screen-state", type: rest.split(":")[0], to: rest.split(":")[1], screen: sc, state: k });
        continue;
      }
      if (perUseCaseScreens) add(`screen:${sc}:${k}`, "screen", st.id, `${sc} shows ${k}`);
    }
  }
  return cands;
}

/**
 * Keys an extension answers: what it says, never a guess. Its `answers`, its `on` condition, and its `start`
 * (an extension that starts with the object in a state answers every question about the object being in it).
 */
export function extAnswers(model, uc, ext) {
  const keys = new Set();
  for (const k of ["answers", "candidates", "candidate"]) {
    const v = ext[k];
    for (const x of typeof v === "string" ? [v] : (v || [])) keys.add(x);
  }
  if (ext.on) keys.add(ext.on);
  const start = ext.start || {};
  for (const [o, sv] of Object.entries(start.objects || {})) {
    keys.add(`object:${objType(o)}:${normState(sv)}`);
    keys.add(anyMoveKey(objType(o), normState(sv)));
    keys.add(`after:${objType(o)}:${normState(sv)}`);
  }
  const sc = start.conditions || [];
  for (const [c, v] of isObj(sc) ? Object.entries(sc) : sc.map((x) => [x, null]))
    keys.add(`condition:${c}` + (v !== null && v !== undefined && v !== true ? `=${v}` : ""));
  return keys;
}

/**
 * Keys an extension's first step shows (the object state it ends in, the screen state it shows; a confirm or
 * prompt screen looks one step further). Offered as suggestions ("Does 2a answer …?"), never counted:
 * an extension answers a question only when its `answers` says so. Also what `journeys migrate` wrote into
 * `answers` when it stopped being counted.
 */
export function shownKeys(model, uc, ext) {
  const keys = new Set();
  const es = extSteps(ext);
  let fs = es.slice(0, 1);
  if (es.length && ["confirm", "prompt"].includes((model.screens[(es[0].ends || {}).screen || es[0].screen] || {}).kind)) fs = es.slice(0, 2);
  const own = new Set();
  if (uc) for (const ms of mainSteps(uc)) for (const t of ms.transitions || []) own.add(`${objType(t.object)}:${normState(t.to)}`);
  fs.forEach((st, i) => {
    for (const t of st.transitions || []) {
      const type = objType(t.object), to = normState(t.to);
      if (i > 0 && own.has(`${type}:${to}`)) continue;
      keys.add(`object:${type}:${to}`);
      keys.add(anyMoveKey(type, to));
      keys.add(`after:${type}:${to}`);
      if (normState(t.from) === to) keys.add(`edit:${type}`);
      if ("from" in t) keys.add(`reverse:${type}:${normState(t.from)}>${to}`);
    }
    for (const [scr, ss] of screensOf(st, { views: false })) {
      if (!ss) continue;
      keys.add(`screen:${scr}:${ss}`);
      const w = (((model.screens[scr] || {}).states || {})[ss] || {}).when;
      if (w) { keys.add(w); const m = /^object:([^:]+):([^:>]+)$/.exec(w); if (m) keys.add(anyMoveKey(m[1], m[2])); }
    }
  });
  return keys;
}
