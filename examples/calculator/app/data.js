// The app's data, and the only functions that change it.
// The app (main.js), the previews (../screens/desk.html) and the use cases' start.seed all go through this file,
// so a preview cannot show data or rules the app does not have.
//
// d = { lines: [{ text }], view: { x, y, w }, current: { name } | null, dirty, saved: [{ name, lines, view, at }],
//       pins: [{ line, x, y, kind }], table: { line, start, end, step, own: [x], error } | null }
// view: the window's centre (x, y) and its width in units; its height follows from the graph's size.
import { parse, features } from "./math.js";

export const GRAPH = { w: 900, h: 744 };   // the graph's size in px on the desk (1280 x 800, less the lines and the top bar)
export const HOME = { x: 0, y: 0, w: 20 };
export const COLOURS = ["#c74440", "#2d70b3", "#388c46", "#6042a6", "#fa7e19", "#222222"];
export const MAX_ROWS = 1000;

const HOMEWORK = ["y = x^2 - 4", "y = 2x + 1"];
const SAVED = [
  { name: "Homework 3", lines: HOMEWORK, view: HOME, at: "Tue 8 Dec" },
  { name: "Sine waves", lines: ["y = sin(x)", "y = 2 sin(x)", "y = sin(2x)"], view: { x: 0, y: 0, w: 16 }, at: "Thu 3 Dec" },
  { name: "Quiz practice", lines: ["y = (x - 1)(x + 3)"], view: HOME, at: "Mon 2 Nov" },
];

/** Named data sets. The app loads one with ?seed=<name>; a use case names one in start.seed. */
const SEEDS = {
  blank: { lines: [{ text: "" }], saved: [] },
  homework: { lines: HOMEWORK.map((text) => ({ text })), saved: [] },
  reciprocal: { lines: [{ text: "y = 1/x" }], saved: [] },
  saved: { lines: HOMEWORK.map((text) => ({ text })), saved: SAVED, current: { name: "Homework 3" } },
};
const BASE = { view: HOME, current: null, dirty: false, pins: [], table: null };

export const seed = (name) => structuredClone({ ...BASE, ...(SEEDS[name] || SEEDS.blank) });
export const seedNames = Object.keys(SEEDS);

/** Lines read once: [{ text, colour, f, error }]. */
export const read = (d) => d.lines.map((l, i) => ({ ...l, colour: COLOURS[i % COLOURS.length], ...parse(l.text) }));

const changed = (d) => ({ ...d, dirty: !!d.current });
/** Type into a line. Pins on that line go: they belonged to the old curve. */
export const setLine = (d, i, text) => changed({ ...d, lines: d.lines.map((l, k) => (k === i ? { ...l, text } : l)), pins: d.pins.filter((p) => p.line !== i) });
export const addLine = (d, text = "") => changed({ ...d, lines: [...d.lines, { text }] });
export const removeLine = (d, i) => {
  const lines = d.lines.filter((_, k) => k !== i);
  return changed({ ...d, lines: lines.length ? lines : [{ text: "" }], pins: d.pins.filter((p) => p.line !== i).map((p) => (p.line > i ? { ...p, line: p.line - 1 } : p)),
    table: d.table && (d.table.line === i ? null : d.table) });
};

// ---- the window

/** Units per px, and the window's height in units. */
export const scale = (v) => GRAPH.w / v.w;
export const heightOf = (v) => GRAPH.h / scale(v);
export const bounds = (v) => ({ x0: v.x - v.w / 2, x1: v.x + v.w / 2, y0: v.y - heightOf(v) / 2, y1: v.y + heightOf(v) / 2 });
/** Move the window by px (a drag to the left moves the plane left: the window right). */
export const pan = (d, dxPx, dyPx) => ({ ...d, view: { ...d.view, x: d.view.x - dxPx / scale(d.view), y: d.view.y + dyPx / scale(d.view) } });
/** Zoom by a factor (> 1: in) around a point in units (default the centre). */
export function zoom(d, factor, at = d.view) {
  const w = d.view.w / factor;
  return { ...d, view: { x: at.x + (d.view.x - at.x) / factor, y: at.y + (d.view.y - at.y) / factor, w } };
}
export const home = (d) => ({ ...d, view: { ...HOME } });

/** Whether any curve has a point in the window. */
export function curvesInView(d) {
  const b = bounds(d.view);
  return read(d).some((l) => l.f && Array.from({ length: 300 }, (_, k) => l.f(b.x0 + ((b.x1 - b.x0) * k) / 299)).some((y) => y >= b.y0 && y <= b.y1));
}

/** The nearest point of any curve to the window's centre, looking well outside it; null when there is none. */
export function nearestCurve(d) {
  const v = d.view, hgt = heightOf(v);
  let best = null;
  for (const l of read(d)) {
    if (!l.f) continue;
    for (let k = 0; k <= 4000; k++) {
      const x = v.x - 50 * v.w + (100 * v.w * k) / 4000, y = l.f(x);
      if (!Number.isFinite(y)) continue;
      const dist = Math.hypot((x - v.x) / v.w, (y - v.y) / hgt);
      if (!best || dist < best.dist) best = { x, y, dist };
    }
  }
  return best && { x: best.x, y: best.y };
}
/** Slide the window to the nearest curve, keeping the zoom. */
export const toNearest = (d) => { const p = nearestCurve(d); return p ? { ...d, view: { ...d.view, x: p.x, y: p.y } } : d; };

// ---- points on curves

/** The traced point on a line at x: { x, y } with y NaN where the function is undefined. */
export function traceAt(d, line, x) {
  const l = read(d)[line];
  return { line, x, y: l && l.f ? l.f(x) : NaN };
}

/** Let go of the trace at x: snap to a root, lowest or highest point, or crossing within 24 px; else stay. */
export function snap(d, line, x) {
  const ls = read(d), l = ls[line];
  if (!l || !l.f) return { line, x, y: NaN, kind: "point" };
  const b = bounds(d.view), s = scale(d.view);
  const others = ls.filter((o, k) => k !== line && o.f).map((o) => o.f);
  const y = l.f(x);
  let best = null;
  for (const p of features(l.f, others, b.x0, b.x1)) {
    const dist = Math.hypot((p.x - x) * s, (p.y - (Number.isFinite(y) ? y : p.y)) * s);
    if (dist <= 24 && (!best || dist < best.dist)) best = { ...p, dist };
  }
  return best ? { line, x: best.x, y: best.y, kind: best.kind } : { line, x, y, kind: "point" };
}
/** Keep a labelled point. */
export const pin = (d, p) => ({ ...d, pins: [...d.pins.filter((q) => !(q.line === p.line && Math.abs(q.x - p.x) < 1e-9)), p] });

// ---- the table of values

export const openTable = (d, line) => ({ ...d, table: { line, start: -5, end: 5, step: 1, own: [], error: null } });
export const closeTable = (d) => ({ ...d, table: null });
/** Change the range. A wrong range is marked and the table keeps its old rows. */
export function setRange(d, { start = d.table.start, end = d.table.end, step = d.table.step }) {
  const t = d.table;
  const bad = (field, text) => ({ ...d, table: { ...t, error: { field, text, value: { start, end, step }[field] } } });
  if (!Number.isFinite(start)) return bad("start", "Start must be a number");
  if (!Number.isFinite(end)) return bad("end", "End must be a number");
  if (!Number.isFinite(step) || step <= 0) return bad("step", "Step must be more than 0");
  if (end < start) return bad("end", "End must not be before start");
  return { ...d, table: { ...t, start, end, step, error: null } };
}
export const addOwnX = (d, x) => (Number.isFinite(x) ? { ...d, table: { ...d.table, own: [...d.table.own, x] } } : d);
/** The rows: { xs (at most MAX_ROWS), total }. */
export function rows(t) {
  const total = Math.floor((t.end - t.start) / t.step + 1e-9) + 1;
  const n = Math.min(total, MAX_ROWS);
  return { xs: Array.from({ length: n }, (_, k) => +(t.start + k * t.step).toPrecision(12)), total };
}

// ---- saving, in this browser

/** A free name: "Untitled graph", then "Untitled graph 2". */
export function freeName(d, name) {
  const base = name.trim() || "Untitled graph";
  if (!d.saved.some((g) => g.name === base) || (d.current && d.current.name === base)) return base;
  let k = 2;
  while (d.saved.some((g) => g.name === `${base} ${k}`)) k++;
  return `${base} ${k}`;
}
/** Save the graph under a name (or over the current one), newest first. */
export function saveGraph(d, name, at = "Today") {
  const n = name === undefined && d.current ? d.current.name : freeName(d, name ?? "");
  const g = { name: n, lines: d.lines.map((l) => l.text), view: d.view, at };
  return { ...d, current: { name: n }, dirty: false, saved: [g, ...d.saved.filter((x) => x.name !== n)] };
}
/** Open a saved graph. */
export function openGraph(d, name) {
  const g = d.saved.find((x) => x.name === name);
  return g ? { ...d, lines: g.lines.map((text) => ({ text })), view: g.view, current: { name }, dirty: false, pins: [], table: null } : d;
}
export const deleteGraph = (d, name) => ({ ...d, saved: d.saved.filter((x) => x.name !== name), current: d.current && d.current.name === name ? null : d.current });

// ---- sharing, by link: the link carries a copy of the lines and the window

const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
export const shareCode = (d) => b64(JSON.stringify({ l: d.lines.map((l) => l.text), v: [d.view.x, d.view.y, d.view.w] }));
/** The graph a link carries, or null when the link is cut short or wrong. */
export function fromCode(code) {
  try {
    const { l, v } = JSON.parse(unb64(String(code)));
    if (!Array.isArray(l) || !Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) return null;
    return { ...seed("blank"), lines: l.map((text) => ({ text: String(text) })), view: { x: v[0], y: v[1], w: v[2] } };
  } catch { return null; }
}
