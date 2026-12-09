// Journey model: validation and derived fields. No DOM. Used by the browser app and the CLI.

import { checkBeats } from "./beats.js";

export const CHECK_VERBS = ["visible", "hidden", "anchor", "url", "note"];
export const CADENCES = ["daily", "weekly", "monthly", "rarely", "unknown"];
// Rough occurrences per month, used to rank screens to build.
export const CADENCE_WEIGHT = { daily: 30, weekly: 4, monthly: 1, rarely: 0.25, unknown: 0.5 };

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.length > 0;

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
  }
  if (doc.app !== undefined) {
    if (!isObj(doc.app)) err("app", "must be an object");
    else for (const k of ["url", "anchorAttr"]) if (doc.app[k] !== undefined && !isStr(doc.app[k])) err(`app.${k}`, "must be a string");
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
    for (const k of ["title", "trigger", "outcome"]) if (!isStr(j[k])) err(`${p}.${k}`, "required string");
    if (!["exists", "wanted"].includes(j.status)) err(`${p}.status`, 'must be "exists" or "wanted"');
    if (j.origin !== undefined && !["interview", "proposal", "added"].includes(j.origin)) err(`${p}.origin`, "must be interview, proposal or added");
    if (!isObj(j.frequency) || !CADENCES.includes(j.frequency.cadence)) err(`${p}.frequency.cadence`, `must be one of ${CADENCES.join(", ")}`);
    if (groupIds.size) {
      if (!j.group) err(`${p}.group`, "required when groups are defined");
      else if (!groupIds.has(j.group)) err(`${p}.group`, `unknown group "${j.group}"`);
      (j.touches || []).forEach((t) => { if (!groupIds.has(t)) err(`${p}.touches`, `unknown group "${t}"`); });
    }
    if (j.test !== undefined && !isStr(j.test)) err(`${p}.test`, "must be a path");
    if (!Array.isArray(j.steps) || !j.steps.length) return err(`${p}.steps`, "needs at least one step");
    j.steps.forEach((s, si) => {
      const sp = `${p}.steps[${si}]`;
      if (!isObj(s)) return err(sp, "must be an object");
      if (!doc.actors[s.actor]) err(`${sp}.actor`, `unknown actor "${s.actor}"`);
      if (!isStr(s.action)) err(`${sp}.action`, "required string");
      if (s.surface === undefined) warn(`${sp}.surface`, "not stated");
      else if (s.surface !== null) {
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
        const scr = s.screen && doc.screens[s.screen];
        if (Array.isArray(s.beats)) s.beats.forEach((b, bi) => {
          if (b && typeof b.tap === "string" && scr && !scr.preview && !(scr.anchors && scr.anchors[b.tap])) warn(`${sp}.beats[${bi}].tap`, `anchor "${b.tap}" is not in screens.${s.screen}.anchors and the screen has no preview to report it`);
        });
      }
      if (s.checks !== undefined) {
        if (!Array.isArray(s.checks)) err(`${sp}.checks`, "must be an array");
        else s.checks.forEach((c, ci) => checkCheck(c).forEach((m) => err(`${sp}.checks[${ci}]`, m)));
      }
      if (s.highlight && !(["x", "y", "w", "h"].every((k) => typeof s.highlight[k] === "number") && isStr(s.highlight.text))) err(`${sp}.highlight`, "needs numeric x, y, w, h and text");
    });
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
      const kind = s.surface === null ? "background"
        : !screen ? (s.surface === undefined ? "unstated" : "unnamed")
        : screen.status === "missing" ? "gap"
        : screen.preview ? "preview" : "built";
      return { ...s, n: k + 1, surfaces, frames: [...new Set(surfaces.map((x) => frameOf(doc, x)).filter(Boolean))], screen, kind,
        actorLabel: (doc.actors[s.actor] || {}).label || s.actor };
    });
    const gaps = steps.filter((s) => s.kind === "gap").length;
    const usedFrames = frames.filter((f) => steps.some((s) => s.frames.includes(f)));
    const surfacesUsed = [...new Set(steps.flatMap((s) => s.surfaces))];
    return { ...j, index, group: j.group || "_all", groupLabel: groupLabel[j.group || "_all"] || j.group, origin: j.origin || "interview",
      steps, gaps, frames: usedFrames, surfacesUsed,
      walkable: usedFrames.length > 0 && steps.filter((s) => s.frames.length).every((s) => s.kind === "preview" || s.kind === "background") };
  });

  // Screens to build: missing screens ranked by how often the journeys that need them happen.
  const need = {};
  for (const j of journeys) for (const s of j.steps) if (s.kind === "gap") {
    const n = (need[s.screen.name] ||= { name: s.screen.name, surface: s.screen.surface, journeys: new Set(), steps: 0, score: 0 });
    n.steps++;
    if (!n.journeys.has(j.id)) { n.journeys.add(j.id); n.score += CADENCE_WEIGHT[j.frequency.cadence] || 0; }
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
  return model.journeys.filter((j) => j.steps.some((s) => s.screen && s.screen.name === name));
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
  const { note, highlight, n, kind, frames, surfaces, actorLabel, ...rest } = s;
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
