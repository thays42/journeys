// Journey model: validation and derived fields. No DOM. Used by the browser app and the CLI.

import { checkBeats, verbOf, beatScreens, screenAtBeats } from "./beats.js";

const START_KEYS = ["params", "seed", "storage"];
/** Names of the ':name' parameters in a route. */
export const routeParams = (route) => [...String(route || "").matchAll(/:([A-Za-z_]\w*)/g)].map((m) => m[1]);

export const CHECK_VERBS = ["visible", "hidden", "anchor", "url", "note"];
export const CADENCES = ["daily", "weekly", "monthly", "rarely", "unknown"];
// Rough occurrences per month, used to rank screens to build.
export const CADENCE_WEIGHT = { daily: 30, weekly: 4, monthly: 1, rarely: 0.25, unknown: 0.5 };

// A frequency may give a number instead of (or beside) a cadence: { rate: { per: "month", times: 0.5 } }.
export const RATE_PERIODS = ["day", "week", "month", "year"];
const PER_MONTH = { day: 30, week: 4, month: 1, year: 1 / 12 };

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.length > 0;
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------- triggers and frequency ----------
// A journey's "trigger" is a string, or a list of { text, frequency, evidence }: one path through the
// product, several reasons to start it. Read triggers and frequency through these helpers, never raw.

/** A journey's triggers as a list: [{ text, frequency: object | null, evidence: string | null }]. */
export function triggersOf(j) {
  const t = j && j.trigger;
  if (isStr(t)) return [{ text: t, frequency: null, evidence: null }];
  if (!Array.isArray(t)) return [];
  return t.filter((x) => isObj(x) && isStr(x.text)).map((x) => ({ text: x.text, frequency: isObj(x.frequency) ? x.frequency : null, evidence: isStr(x.evidence) ? x.evidence : null }));
}
/** Every trigger's text on one line, for search and comments. */
export const triggerText = (j) => triggersOf(j).map((t) => t.text).join(" / ");
/** Quotes behind a journey: its own evidence, then each trigger's. */
export const evidenceOf = (j) => [isStr(j && j.evidence) ? j.evidence : null, ...triggersOf(j).map((t) => t.evidence)].filter(Boolean);

/** Occurrences per month of one frequency object. The rate wins over the cadence. */
export function monthlyRate(f) {
  if (!isObj(f)) return 0;
  if (isObj(f.rate) && PER_MONTH[f.rate.per] && f.rate.times > 0) return f.rate.times * PER_MONTH[f.rate.per];
  return CADENCE_WEIGHT[f.cadence] || 0;
}
/** A rate in words: "every other month", "twice a week", "3 × a week". */
export function rateText(rate) {
  const { per } = rate, times = +(+rate.times).toPrecision(2);
  if (times === 1) return { day: "daily", week: "weekly", month: "monthly", year: "yearly" }[per];
  if (times === 2) return `twice a ${per}`;
  const every = Math.round(1 / times);
  if (times < 1 && Math.abs(1 / times - every) < 1e-6) return every === 2 ? `every other ${per}` : `every ${every} ${per}s`;
  return `${times} × a ${per}`;
}
/** The cadence closest to a monthly rate. */
export const cadenceFor = (perMonth) => (perMonth >= 15 ? "daily" : perMonth >= 2 ? "weekly" : perMonth >= 0.5 ? "monthly" : "rarely");
/** One frequency object in words: { label: "Every other month", text: label + note + "(estimate)" }. */
export function frequencyText(f) {
  if (!isObj(f)) return { label: "Unknown", text: "Unknown" };
  const label = cap(isObj(f.rate) ? rateText(f.rate) : f.cadence || "unknown");
  return { label, text: label + (f.note ? `, ${f.note}` : "") + (f.estimated ? " (estimate)" : "") };
}
/**
 * A journey's effective frequency: { perMonth, cadence, label, text, note, estimated, summed }.
 * When every trigger in a trigger list has a frequency, it is their total (summed: true) and a
 * journey-level "frequency" is not used. Otherwise it is the journey's own "frequency".
 * perMonth ranks screens to build; label is short ("Daily", "Every other month", "About 1.4 × a day").
 */
export function frequencyOf(j) {
  const ts = triggersOf(j);
  const summed = Array.isArray(j && j.trigger) && ts.length > 0 && ts.every((t) => t.frequency);
  if (!summed) {
    const f = isObj(j && j.frequency) ? j.frequency : {};
    const perMonth = monthlyRate(f);
    return { perMonth, cadence: f.cadence || (f.rate ? cadenceFor(perMonth) : "unknown"), ...frequencyText(f), note: f.note || null, estimated: !!f.estimated, summed: false };
  }
  const estimated = ts.some((t) => t.frequency.estimated);
  if (ts.length === 1) {
    const f = ts[0].frequency, perMonth = monthlyRate(f);
    return { perMonth, cadence: f.cadence || cadenceFor(perMonth), ...frequencyText(f), note: f.note || null, estimated, summed: true };
  }
  const perMonth = ts.reduce((a, t) => a + monthlyRate(t.frequency), 0);
  if (ts.every((t) => !t.frequency.rate && t.frequency.cadence === "unknown")) return { perMonth, cadence: "unknown", label: "Unknown", text: "Unknown", note: null, estimated, summed: true };
  const per = perMonth >= 30 ? "day" : perMonth >= 4 ? "week" : perMonth >= 1 ? "month" : "year";
  const label = `About ${rateText({ per, times: perMonth / PER_MONTH[per] })}`;
  return { perMonth, cadence: cadenceFor(perMonth), label, text: `${label}, across ${ts.length} triggers${estimated ? " (part estimate)" : ""}`, note: null, estimated, summed: true };
}
/** Problems with one frequency object, as strings. */
export function checkFrequency(f) {
  if (!isObj(f)) return ["must be an object with a cadence or a rate"];
  const out = [];
  if (f.cadence === undefined && f.rate === undefined) out.push(`needs a cadence (${CADENCES.join(", ")}) or a rate`);
  if (f.cadence !== undefined && !CADENCES.includes(f.cadence)) out.push(`cadence must be one of ${CADENCES.join(", ")}`);
  if (f.rate !== undefined && !(isObj(f.rate) && RATE_PERIODS.includes(f.rate.per) && typeof f.rate.times === "number" && f.rate.times > 0)) out.push(`rate must be { "per": ${RATE_PERIODS.join(" | ")}, "times": a number above 0 }`);
  return out;
}

// ---------- steps and screens ----------

/** Every screen a step shows, in order of first appearance: its own "screen", then the screens its beats change to. */
export function stepScreens(s) {
  return [...new Set([s && s.screen && typeof s.screen === "object" ? s.screen.name : s && s.screen, ...beatScreens(s && s.beats)].filter(isStr))];
}
/** The screen a step ends on. */
const endScreen = (s) => beatScreens(s.beats).pop() || s.screen;

/**
 * The path a journey walks, as a string that ignores sample data: per step the actor, surface, screen
 * and its tap targets, typed fields and screen changes. Null when there is too little to compare
 * (no screen, or no tap, type or screen beat).
 */
export function pathSignature(j) {
  let screens = 0, acts = 0;
  const steps = ((j && j.steps) || []).filter(isObj).map((s) => {
    if (isStr(s.screen)) screens++;
    const beats = (Array.isArray(s.beats) ? s.beats : []).filter(isObj).map((b) => {
      const v = verbOf(b);
      if (v === "tap") return typeof b.tap === "string" ? `tap:${b.tap}` : "tap";
      if (v === "type") return `type:${b.into || "draft"}`;
      if (v === "screen") return `screen:${b.screen}`;
      return null;   // holds, state, tweens, streams, keyboard: pacing and sample data
    }).filter(Boolean);
    acts += beats.length;
    return [s.actor, s.surface === undefined ? "" : s.surface, s.screen || "", beats];
  });
  return screens && acts ? stableJson(steps) : null;
}

/** Check a journeys document. Returns { errors: string[], warnings: string[] }. */
export function validate(doc) {
  const errors = [], warnings = [];
  const err = (p, m) => errors.push(`${p}: ${m}`);
  const warn = (p, m) => warnings.push(`${p}: ${m}`);
  if (!isObj(doc)) return { errors: ["root: must be an object"], warnings };
  if (doc.version !== 1) err("version", "must be 1");
  if (!isObj(doc.project) || !isStr(doc.project.name)) err("project.name", "required string");
  for (const k of ["actors", "surfaces", "screens"]) if (!isObj(doc[k])) err(k, "required object");
  if (!Array.isArray(doc.journeys)) err("journeys", "required array");
  if (errors.length) return { errors, warnings };

  for (const [id, a] of Object.entries(doc.actors)) if (!isStr(a && a.label)) err(`actors.${id}.label`, "required string");
  for (const [id, s] of Object.entries(doc.surfaces)) {
    if (!isStr(s && s.label)) err(`surfaces.${id}.label`, "required string");
    if (s.viewport && !(s.viewport.width > 0 && s.viewport.height > 0)) err(`surfaces.${id}.viewport`, "needs width and height > 0");
    if (s.frame) {
      const f = doc.surfaces[s.frame];
      if (!f) err(`surfaces.${id}.frame`, `unknown surface "${s.frame}"`);
      else if (!f.viewport) err(`surfaces.${id}.frame`, `"${s.frame}" has no viewport`);
    }
    if (s.viewport && s.frame) err(`surfaces.${id}`, "use viewport or frame, not both");
    // The scheme belongs to the frame: a surface that renders inside another frame is shown and tested in that frame's.
    if (s.colorScheme !== undefined) {
      if (!COLOR_SCHEMES.includes(s.colorScheme)) err(`surfaces.${id}.colorScheme`, 'must be "light" or "dark"');
      else if (!s.viewport) err(`surfaces.${id}.colorScheme`, s.frame ? `set it on "${s.frame}", the surface this one renders inside` : "needs a viewport");
    }
  }
  if (doc.fixtures !== undefined && !isObj(doc.fixtures)) err("fixtures", "must be an object");
  if (doc.app !== undefined) {
    if (!isObj(doc.app)) err("app", "must be an object");
    else for (const k of ["url", "anchorAttr", "seedParam"]) if (doc.app[k] !== undefined && !isStr(doc.app[k])) err(`app.${k}`, "must be a string");
  }
  const groupIds = new Set();
  if (doc.groups !== undefined) {
    if (!Array.isArray(doc.groups)) err("groups", "must be an array");
    else doc.groups.forEach((g, i) => {
      if (!isStr(g && g.id) || !isStr(g.label)) err(`groups[${i}]`, "needs id and label");
      else if (groupIds.has(g.id)) err(`groups[${i}].id`, `duplicate "${g.id}"`);
      else groupIds.add(g.id);
    });
  }
  for (const [name, s] of Object.entries(doc.screens)) {
    if (!isObj(s) || !["built", "missing"].includes(s.status)) err(`screens.${name}.status`, 'must be "built" or "missing"');
    else {
      if (s.surface && !doc.surfaces[s.surface]) err(`screens.${name}.surface`, `unknown surface "${s.surface}"`);
      if (s.anchors !== undefined && !(isObj(s.anchors) && Object.values(s.anchors).every((r) => Array.isArray(r) && r.length === 4 && r.every((n) => typeof n === "number")))) err(`screens.${name}.anchors`, "must map names to [x, y, w, h]");
      if (s.route !== undefined && !(isStr(s.route) && s.route.startsWith("/"))) err(`screens.${name}.route`, 'must be a path starting with "/"');
      if (s.status === "missing" && s.preview) warn(`screens.${name}`, "missing screen has a preview; mark it built");
    }
  }

  const ids = new Set(), usedScreens = new Set();
  doc.journeys.forEach((j, ji) => {
    const p = `journeys[${ji}]${j && j.id ? ` (${j.id})` : ""}`;
    if (!isObj(j)) return err(p, "must be an object");
    if (!isStr(j.id)) err(`${p}.id`, "required");
    else if (!/^j-[a-z0-9]+(-[a-z0-9]+)*$/.test(j.id)) err(`${p}.id`, "must look like j-<group>-<nn>");
    else if (ids.has(j.id)) err(`${p}.id`, "duplicate");
    else ids.add(j.id);
    for (const k of ["title", "outcome"]) if (!isStr(j[k])) err(`${p}.${k}`, "required string");
    let allTriggersCounted = false;
    if (Array.isArray(j.trigger)) {
      if (!j.trigger.length) err(`${p}.trigger`, "needs at least one trigger");
      j.trigger.forEach((t, ti) => {
        const tp = `${p}.trigger[${ti}]`;
        if (!isObj(t) || !isStr(t.text)) return err(`${tp}.text`, "required string");
        if (t.frequency !== undefined) checkFrequency(t.frequency).forEach((m) => err(`${tp}.frequency`, m));
        if (t.evidence !== undefined && !isStr(t.evidence)) err(`${tp}.evidence`, "must be a string");
      });
      allTriggersCounted = j.trigger.length > 0 && j.trigger.every((t) => isObj(t) && t.frequency !== undefined);
    } else if (!isStr(j.trigger)) err(`${p}.trigger`, "required: a string, or a list of { text, frequency, evidence }");
    if (!["exists", "wanted"].includes(j.status)) err(`${p}.status`, 'must be "exists" or "wanted"');
    if (j.origin !== undefined && !["interview", "proposal", "added"].includes(j.origin)) err(`${p}.origin`, "must be interview, proposal or added");
    if (j.frequency !== undefined) {
      checkFrequency(j.frequency).forEach((m) => err(`${p}.frequency`, m));
      if (allTriggersCounted) warn(`${p}.frequency`, "not used: every trigger has a frequency, and the journey's is their total");
    } else if (!allTriggersCounted) err(`${p}.frequency`, Array.isArray(j.trigger) ? "required unless every trigger has a frequency" : `required: a cadence (${CADENCES.join(", ")}) or a rate`);
    if (groupIds.size) {
      if (!j.group) err(`${p}.group`, "required when groups are defined");
      else if (!groupIds.has(j.group)) err(`${p}.group`, `unknown group "${j.group}"`);
      (j.touches || []).forEach((t) => { if (!groupIds.has(t)) err(`${p}.touches`, `unknown group "${t}"`); });
    }
    if (j.test !== undefined && !isStr(j.test)) err(`${p}.test`, "must be a path");
    if (j.start !== undefined) {
      if (!isObj(j.start)) err(`${p}.start`, `must be an object with ${START_KEYS.join(", ")}`);
      else {
        for (const k of Object.keys(j.start)) if (!START_KEYS.includes(k)) err(`${p}.start`, `unknown key "${k}" (it takes ${START_KEYS.join(", ")})`);
        const sp = j.start.params;
        if (sp !== undefined && !(isObj(sp) && Object.values(sp).every((v) => isStr(v) || (typeof v === "number" && Number.isFinite(v))))) err(`${p}.start.params`, "must map route parameter names to a string or a number");
        if (j.start.seed !== undefined && !isStr(j.start.seed)) err(`${p}.start.seed`, "must be the name of a data set");
        if (j.start.storage !== undefined && !isObj(j.start.storage)) err(`${p}.start.storage`, "must map localStorage keys to values");
      }
    }
    if (!Array.isArray(j.steps) || !j.steps.length) return err(`${p}.steps`, "needs at least one step");
    j.steps.forEach((s, si) => {
      const sp = `${p}.steps[${si}]`;
      if (!isObj(s)) return err(sp, "must be an object");
      if (!doc.actors[s.actor]) err(`${sp}.actor`, `unknown actor "${s.actor}"`);
      if (!isStr(s.action)) err(`${sp}.action`, "required string");
      if (s.response !== undefined && !isStr(s.response)) err(`${sp}.response`, "must be a sentence");
      if (s.surface === undefined) warn(`${sp}.surface`, "not stated");
      else if (s.surface === null) {
        if (s.actor !== "system" && doc.actors[s.actor]) warn(`${sp}.surface`, `null is for background steps by the system. Something ${s.actor} does away from every surface is not a step: put it in the trigger, or lead the next step's action with it`);
      } else {
        const list = Array.isArray(s.surface) ? s.surface : [s.surface];
        list.forEach((x) => { if (!doc.surfaces[x]) err(`${sp}.surface`, `unknown surface "${x}"`); });
      }
      if (s.screen !== undefined) {
        if (!doc.screens[s.screen]) err(`${sp}.screen`, `"${s.screen}" is not in screens`);
        else usedScreens.add(s.screen);
        if (s.surface === null) warn(`${sp}`, "background step names a screen");
      }
      if (s.beats !== undefined) {
        checkBeats(s.beats).forEach((m) => err(`${sp}.beats`, m));
        if (Array.isArray(s.beats)) {
          // A screen beat changes the screen for the beats after it, so each tap is checked on the screen current at that beat.
          const at = screenAtBeats(s.beats, s.screen);
          s.beats.forEach((b, bi) => {
            if (!isObj(b)) return;
            if (isStr(b.screen) && verbOf(b) === "screen") {
              if (!doc.screens[b.screen]) err(`${sp}.beats[${bi}].screen`, `"${b.screen}" is not in screens`);
              else usedScreens.add(b.screen);
            }
            const scr = at[bi] && doc.screens[at[bi]];
            if (typeof b.tap === "string" && isObj(scr) && !scr.preview && !(scr.anchors && scr.anchors[b.tap])) warn(`${sp}.beats[${bi}].tap`, `anchor "${b.tap}" is not in screens.${at[bi]}.anchors and the screen has no preview to report it`);
          });
          // The mock fills whatever field a type beat names; a test types into the field that has focus.
          let typedInto = null, tapSince = false;
          s.beats.forEach((b, bi) => {
            if (!isObj(b)) return;
            const v = verbOf(b);
            if (v === "tap") tapSince = true;
            if (v !== "type") return;
            const into = b.into || "draft";
            if (typedInto !== null && into !== typedInto && !tapSince) warn(`${sp}.beats[${bi}].type`, `types into "${into}" after "${typedInto}" with no tap between them: the mock fills the field, but a test types into whatever has focus. Add a tap on the field before this beat`);
            typedInto = into; tapSince = false;
          });
          if (s.beats.length && s.beats.every((b) => isObj(b) && verbOf(b) === "hold")) warn(`${sp}.beats`, "only holds: the step waits and nothing happens. Drop the beats, or show what the user does and how the app responds");
        }
      }
      if (s.checks !== undefined) {
        if (!Array.isArray(s.checks)) err(`${sp}.checks`, "must be an array");
        else s.checks.forEach((c, ci) => checkCheck(c).forEach((m) => err(`${sp}.checks[${ci}]`, m)));
      }
      if (s.highlight && !(["x", "y", "w", "h"].every((k) => typeof s.highlight[k] === "number") && isStr(s.highlight.text))) err(`${sp}.highlight`, "needs numeric x, y, w, h and text");
    });
    // Where the journey starts: its test opens the first on-screen step's route, with start.params filled in.
    const firstScreen = (j.steps.find((s) => isObj(s) && isStr(s.screen) && isObj(doc.screens[s.screen])) || {}).screen;
    const given = isObj(j.start) && isObj(j.start.params) ? Object.keys(j.start.params) : [];
    if (firstScreen) {
      const route = doc.screens[firstScreen].route, names = isStr(route) ? routeParams(route) : [];
      for (const name of names) if (!given.includes(name)) warn(`${p}.start`, `the first screen "${firstScreen}" has the route ${route} and start.params has no "${name}": its test cannot open the screen. Add "start": { "params": { "${name}": ... } }`);
      for (const name of given) if (!names.includes(name)) warn(`${p}.start.params.${name}`, isStr(route) ? `the first screen "${firstScreen}" has no ":${name}" in its route ${route}` : `the first screen "${firstScreen}" has no route to take it`);
    } else for (const name of given) warn(`${p}.start.params.${name}`, "the journey has no screen to open");
    // Steps that could probably merge into the one before: every step should be worth stopping on.
    for (let si = 1; si < j.steps.length; si++) {
      const a = j.steps[si - 1], b = j.steps[si], sp = `${p}.steps[${si}]`;
      if (!isObj(a) || !isObj(b) || !isStr(b.screen)) continue;
      if (b.actor === "system" && a.actor !== "system" && endScreen(a) === b.screen) warn(sp, `the system answers ${a.actor}'s step on the same screen ("${b.screen}"); it could probably merge into that step as its "response"`);
      else if (a.actor === b.actor && a.screen === b.screen && !beatScreens(a.beats).length && stableJson(a.surface ?? "") === stableJson(b.surface ?? "")) warn(sp, `same actor and screen ("${b.screen}") as the step before; could it merge into that step without losing anything worth reviewing?`);
    }
  });
  // Journeys that walk the same path probably differ only in why the user starts: one journey, several triggers.
  const paths = new Map();
  doc.journeys.forEach((j, ji) => {
    if (!isObj(j) || !Array.isArray(j.steps)) return;
    const sig = pathSignature(j);
    if (!sig) return;
    if (paths.has(sig)) warn(`journeys[${ji}]${j.id ? ` (${j.id})` : ""}`, `walks the same path as ${paths.get(sig)} (same screens, taps and typing). If they differ only in why the user starts, make them one journey with a list of triggers`);
    else paths.set(sig, j.id || `journeys[${ji}]`);
  });
  for (const name of Object.keys(doc.screens)) if (!usedScreens.has(name)) warn(`screens.${name}`, "not used by any step");
  return { errors, warnings };
}

/** Problems with one step check, as strings. */
export function checkCheck(c) {
  if (!isObj(c)) return ["must be an object"];
  const verbs = CHECK_VERBS.filter((v) => c[v] !== undefined);
  if (verbs.length !== 1) return [`needs exactly one of ${CHECK_VERBS.join(", ")}`];
  const out = [];
  if (!isStr(c[verbs[0]])) out.push(`${verbs[0]} must be a non-empty string`);
  if (c.in !== undefined && !(isStr(c.in) && (verbs[0] === "visible" || verbs[0] === "hidden"))) out.push('"in" names an anchor, and only goes with visible or hidden');
  for (const k of Object.keys(c)) if (!CHECK_VERBS.includes(k) && k !== "in" && k !== "label") out.push(`unknown key "${k}"`);
  return out;
}

export const COLOR_SCHEMES = ["light", "dark"];

/** The color scheme a frame's screens are shown and tested in: the surface's colorScheme, light by default. */
export function colorSchemeOf(doc, frameId) {
  const s = doc.surfaces && doc.surfaces[frameId];
  return s && s.colorScheme === "dark" ? "dark" : "light";
}

/** Frame id (a surface with a viewport) for a surface id, or null. */
export function frameOf(doc, surfaceId) {
  const s = doc.surfaces[surfaceId];
  if (!s) return null;
  return s.viewport ? surfaceId : (s.frame || null);
}

/** Build the view model. Assumes validate() passed. */
export function buildModel(doc) {
  const surfaceList = (s) => (s === undefined || s === null ? [] : Array.isArray(s) ? s : [s]);
  const groups = (doc.groups && doc.groups.length) ? doc.groups : [{ id: "_all", label: "Journeys" }];
  const groupLabel = Object.fromEntries(groups.map((g) => [g.id, g.label]));
  const frames = Object.keys(doc.surfaces).filter((id) => doc.surfaces[id].viewport);

  const journeys = doc.journeys.map((j, index) => {
    const steps = j.steps.map((s, k) => {
      const surfaces = surfaceList(s.surface);
      const screen = s.screen ? { name: s.screen, ...doc.screens[s.screen] } : null;
      // Every screen the step shows: its own, then the ones its beats change to.
      const screens = stepScreens(s).map((name) => ({ name, ...doc.screens[name] }));
      const kind = s.surface === null ? "background"
        : !screen ? (s.surface === undefined ? "unstated" : "unnamed")
        : screen.status === "missing" ? "gap"
        : screen.preview ? "preview" : "built";
      return { ...s, n: k + 1, surfaces, frames: [...new Set(surfaces.map((x) => frameOf(doc, x)).filter(Boolean))], screen, kind,
        screens, missing: screens.filter((x) => x.status === "missing").map((x) => x.name),
        actorLabel: (doc.actors[s.actor] || {}).label || s.actor };
    });
    const gaps = steps.filter((s) => s.missing.length).length;
    const usedFrames = frames.filter((f) => steps.some((s) => s.frames.includes(f)));
    const surfacesUsed = [...new Set(steps.flatMap((s) => s.surfaces))];
    return { ...j, index, group: j.group || "_all", groupLabel: groupLabel[j.group || "_all"] || j.group, origin: j.origin || "interview",
      steps, gaps, frames: usedFrames, surfacesUsed,
      triggers: triggersOf(j), triggerText: triggerText(j), quotes: evidenceOf(j), freq: frequencyOf(j),
      walkable: usedFrames.length > 0 && steps.filter((s) => s.frames.length).every((s) => s.kind === "background" || (s.kind === "preview" && s.screens.every((x) => x.preview && x.status !== "missing"))) };
  });

  // Screens to build: missing screens ranked by how often the journeys that need them happen.
  const need = {};
  for (const j of journeys) for (const s of j.steps) for (const scr of s.screens) if (scr.status === "missing") {
    const n = (need[scr.name] ||= { name: scr.name, surface: scr.surface, journeys: new Set(), steps: 0, score: 0 });
    n.steps++;
    if (!n.journeys.has(j.id)) { n.journeys.add(j.id); n.score += j.freq.perMonth; }
  }
  const toBuild = Object.values(need).map((n) => ({ ...n, journeys: [...n.journeys] }))
    .sort((a, b) => b.score - a.score || b.steps - a.steps || a.name.localeCompare(b.name));

  return {
    doc, groups, frames, journeys, toBuild,
    byId: Object.fromEntries(journeys.map((j) => [j.id, j])),
    stats: {
      total: journeys.length,
      exists: journeys.filter((j) => j.status === "exists").length,
      wanted: journeys.filter((j) => j.status === "wanted").length,
      withGaps: journeys.filter((j) => j.gaps).length,
      gapSteps: journeys.reduce((a, j) => a + j.gaps, 0),
      walkable: journeys.filter((j) => j.walkable).length,
    },
  };
}

/** Journeys that use a screen, for "needed by" text. */
export function screenUsers(model, name) {
  return model.journeys.filter((j) => j.steps.some((s) => s.screens.some((x) => x.name === name)));
}

// ---------- test evidence ----------
// Runs (test or drift) record a hash per journey and a key per step, so the explorer and the
// CLI can tell whether evidence still matches the journey as written.

/** JSON with sorted keys, for hashing. */
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
/** FNV-1a, 32 bit, as 8 hex digits. Not for security; for change detection. */
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
/** Key of what a step shows and does. Notes and review callouts do not change it. */
export function stepKey(s) {
  const { note, highlight, n, kind, frames, surfaces, actorLabel, screens, missing, ...rest } = s;
  if (rest.screen && typeof rest.screen === "object") rest.screen = rest.screen.name;
  return hash(stableJson(rest));
}
/** Hash of a journey as written (without $schema and test). */
export function journeyHash(j) {
  const { $schema, test, ...rest } = j;
  return hash(stableJson({ ...rest, steps: (rest.steps || []).map((s) => stepKey(s)) }));
}

/**
 * Test state of a journey from its latest run record (or none) and whether it has a test.
 * Returns { label, result, passed, total, tested, source, at }.
 * result: "passing", "failing", "stale" (journey changed since the run), "not run".
 */
export function testState(j, rec, { tested = !!j.test } = {}) {
  const total = (j.steps || []).length;
  if (!rec) return { result: "not run", tested, total, passed: 0, label: tested ? "not run" : "no test" };
  const passed = (rec.steps || []).filter((s) => s.status === "passed").length;
  const base = { tested, total, passed, source: rec.source, at: rec.at };
  if (rec.hash !== journeyHash(j)) return { ...base, result: "stale", label: `stale (${rec.status === "passed" ? "passed" : `${passed}/${(rec.steps || []).length}`} before)` };
  if (rec.status === "passed") return { ...base, result: "passing", label: tested ? "passing" : `no test, ${rec.source} ok` };
  return { ...base, result: "failing", label: `${tested ? "failing" : `no test, ${rec.source}`} ${passed}/${total}` };
}

// ---------- batches: compare two versions ----------

/**
 * Compare journeys documents. Returns { journeys: { id: "new" | "changed" | "removed" }, screens: { name: ... } }.
 * Unchanged journeys and screens are left out.
 */
export function diffDocs(before, after) {
  const out = { journeys: {}, screens: {} };
  const bj = Object.fromEntries((before ? before.journeys : []).map((j) => [j.id, j]));
  const aj = Object.fromEntries(after.journeys.map((j) => [j.id, j]));
  for (const id of Object.keys(aj)) {
    if (!bj[id]) out.journeys[id] = "new";
    else if (journeyHash(bj[id]) !== journeyHash(aj[id]) || stableJson(textOf(bj[id])) !== stableJson(textOf(aj[id]))) out.journeys[id] = "changed";
  }
  for (const id of Object.keys(bj)) if (!aj[id]) out.journeys[id] = "removed";
  const bs = (before && before.screens) || {}, as = after.screens || {};
  for (const k of Object.keys(as)) if (!bs[k]) out.screens[k] = "new"; else if (stableJson(bs[k]) !== stableJson(as[k])) out.screens[k] = "changed";
  for (const k of Object.keys(bs)) if (!as[k]) out.screens[k] = "removed";
  return out;
}
// Notes and callouts do not change step keys, but a reviewer still wants to see them as changes.
const textOf = (j) => (j.steps || []).map((s) => [s.note || "", s.highlight || null]);

/**
 * Align the steps of two versions of a journey by step key (longest common subsequence).
 * Unmatched steps between two matches pair up as "changed"; the rest are "added" or "removed".
 * Returns rows in order: [{ kind: "same" | "changed" | "added" | "removed", a: index in before | null, b: index in after | null }].
 */
export function diffSteps(before, after) {
  const A = ((before && before.steps) || []).map(stepKey), B = ((after && after.steps) || []).map(stepKey);
  const n = A.length, m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let k = m - 1; k >= 0; k--) L[i][k] = A[i] === B[k] ? L[i + 1][k + 1] + 1 : Math.max(L[i + 1][k], L[i][k + 1]);
  const rows = [];
  let i = 0, k = 0, gapA = [], gapB = [];
  const flush = () => {
    const c = Math.min(gapA.length, gapB.length);
    for (let x = 0; x < c; x++) rows.push({ kind: "changed", a: gapA[x], b: gapB[x] });
    for (const a of gapA.slice(c)) rows.push({ kind: "removed", a, b: null });
    for (const b of gapB.slice(c)) rows.push({ kind: "added", a: null, b });
    gapA = []; gapB = [];
  };
  while (i < n || k < m) {
    if (i < n && k < m && A[i] === B[k]) { flush(); rows.push({ kind: "same", a: i, b: k }); i++; k++; }
    else if (k < m && (i >= n || L[i][k + 1] >= L[i + 1][k])) gapB.push(k++);
    else gapA.push(i++);
  }
  flush();
  return rows;
}
