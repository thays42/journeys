// The app: routes, live data and input. Every screen comes from views.js and every change from data.js,
// the same two files the previews use.
//   /         the calculator (lines and graph), with the table, the Save dialog and the Share panel over it
//   /graphs   My graphs, with the Delete box
//   /shared   a shared graph: /shared#<code>, the code made by Share
//   ?seed=<name> starts from a named data set (data.js) and keeps nothing; use cases name one in start.seed
import * as D from "./data.js";
import * as views from "./views.js";

const root = document.getElementById("root");
const params = new URLSearchParams(location.search);
const seeded = params.has("seed");
const KEY = { current: "graph:current", saved: "graph:saved" };

/** The graph being worked on and the saved ones, from this browser (or the seed). */
function load() {
  if (seeded) return D.seed(params.get("seed"));
  const d = D.seed("blank");
  try {
    const cur = JSON.parse(localStorage.getItem(KEY.current) || "null");
    const saved = JSON.parse(localStorage.getItem(KEY.saved) || "[]");
    return { ...d, ...(cur || {}), saved: Array.isArray(saved) ? saved : [], pins: [], table: null };
  } catch { return d; }
}
let data = load();
let ui = {};
const onShared = () => location.pathname === "/shared";
if (onShared()) {
  const g = D.fromCode(location.hash.slice(1));
  if (g) data = { ...g, saved: data.saved }; else ui.notFound = true;
}

/** Keep the graph in this browser. Throws when the browser refuses (storage full). */
function store(which) {
  if (seeded || onShared()) return;
  if (which !== "saved") localStorage.setItem(KEY.current, JSON.stringify({ lines: data.lines, view: data.view, current: data.current, dirty: data.dirty }));
  if (which !== "current") localStorage.setItem(KEY.saved, JSON.stringify(data.saved));
}
const keep = () => { try { store("current"); } catch { /* the graph stays open; Save reports a full store */ } };

/**
 * Bring the page in line with new HTML, keeping every element that is still there (so the input being typed in
 * keeps its focus and caret). Elements are matched by position and tag; anything else is replaced.
 */
function morph(from, to) {
  const a = [...from.childNodes], b = [...to.childNodes];
  b.forEach((n, i) => {
    const o = a[i];
    if (!o || o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { o ? from.replaceChild(n, o) : from.appendChild(n); return; }
    if (n.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (n.nodeType !== 1) return;
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    if (o.tagName === "INPUT" && o !== document.activeElement && o.value !== n.getAttribute("value")) o.value = n.getAttribute("value") || "";
    morph(o, n);
  });
  for (let i = a.length - 1; i >= b.length; i--) from.removeChild(a[i]);
}

function render() {
  const p = location.pathname;
  const html = p === "/graphs" ? (ui.deleting ? views.deleteConfirm(data, ui) : views.myGraphs(data, ui))
    : onShared() ? views.sharedGraph(data, ui)
    : ui.dialog === "save" ? views.saveDialog(data, ui)
    : ui.dialog === "share" ? views.sharePanel(data, ui)
    : data.table ? views.table(data, ui) : views.calculator(data, ui);
  const next = document.createElement("div");
  next.innerHTML = html;
  morph(root, next);
  const el = ui.focus && root.querySelector(`[data-je-anchor="${ui.focus}"]`);
  if (el && el.focus) {
    el.focus();
    if (ui.share === "blocked") el.select(); else if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length);
  }
  ui.focus = null;
}
const go = (path) => { history.pushState(null, "", path + location.search); ui = {}; render(); };
window.addEventListener("popstate", () => { ui = {}; render(); });

const anchor = (el) => el && el.closest && el.closest("[data-je-anchor]");
const nameOf = (el) => { const a = anchor(el); return a ? a.dataset.jeAnchor.split(/:(.*)/) : [null]; };

// ---- clicks
root.addEventListener("click", (e) => {
  const [name, arg] = nameOf(e.target);
  const k = arg !== undefined ? +arg : null;
  switch (name) {
    case "add-line": data = D.addLine(data); ui.editing = data.lines.length - 1; ui.focus = `line:${ui.editing}`; keep(); break;
    case "remove": data = D.removeLine(data, k); keep(); break;
    case "table": data = D.openTable(data, k); break;
    case "close-table": data = D.closeTable(data); break;
    case "zoom-in": data = D.zoom(data, 2); keep(); break;
    case "zoom-out": data = D.zoom(data, 0.5); keep(); break;
    case "home": case "lost-home": data = D.home(data); keep(); break;
    case "arrow": data = D.toNearest(data); keep(); break;
    case "save":
      if (data.current && !onShared()) { saveNow(); break; }
      ui = { dialog: "save", saveName: D.freeName(data, "Untitled graph"), focus: "name" }; break;
    case "confirm-save": saveNow(root.querySelector('[data-je-anchor="name"]').value); break;
    case "cancel-save": case "close-save": case "close-share": ui = {}; break;
    case "to-graphs": return go("/graphs");
    case "my-graphs": return go("/graphs");
    case "back": case "back-top": case "new-blank": return go("/");
    case "open": data = D.openGraph(data, data.saved[k].name); keep(); return go("/");
    case "delete": ui.deleting = data.saved[k].name; break;
    case "delete-no": ui.deleting = null; break;
    case "delete-yes": data = D.deleteGraph(data, ui.deleting); ui.deleting = null; try { store(); } catch { /* nothing more to free */ } break;
    case "share": ui = { dialog: "share", share: "link", link: `${location.origin}/shared#${D.shareCode(data)}` }; break;
    case "copy": copy(); return;
    default: return;
  }
  render();
});

function saveNow(name) {
  const before = data;
  data = D.saveGraph(data, name, new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", ""));
  try { store(); ui = {}; } catch { data = before; ui = { dialog: "save", saveFailed: true }; }
}

function copy() {
  const done = (ok) => { ui.share = ok ? "copied" : "blocked"; if (!ok) ui.focus = "link"; render(); };
  if (!navigator.clipboard) return done(false);
  navigator.clipboard.writeText(ui.link).then(() => done(true), () => done(false));
}

// ---- typing: lines, the table's range and own x, the Save dialog's name
let settle = null;
root.addEventListener("input", (e) => {
  const [name, arg] = nameOf(e.target);
  if (name === "line") {
    const i = +arg;
    data = D.setLine(data, i, e.target.value);
    ui.editing = i; ui.settled = false; keep();
    clearTimeout(settle);
    settle = setTimeout(() => { ui.settled = true; render(); }, 700);   // a pause in typing: an error may show
    render();
  } else if (name === "own-x") ui.own = e.target.value;
  else if (name === "name") ui.saveName = e.target.value;
});
root.addEventListener("focusin", (e) => { const [name, arg] = nameOf(e.target); if (name === "line" && ui.editing !== +arg) { ui.editing = +arg; ui.settled = false; } });
root.addEventListener("focusout", (e) => {
  const [name] = nameOf(e.target);
  if (name === "line" && !(e.relatedTarget && nameOf(e.relatedTarget)[0] === "line")) { ui.editing = null; render(); }
});
root.addEventListener("change", (e) => {
  const [name] = nameOf(e.target);
  const field = /^range-(start|end|step)$/.exec(name || "");
  if (field) { data = D.setRange(data, { [field[1]]: e.target.value.trim() === "" ? NaN : Number(e.target.value) }); render(); }
});
root.addEventListener("keydown", (e) => {
  const [name, arg] = nameOf(e.target);
  if (e.key === "Escape" && (ui.dialog || ui.deleting)) { ui = {}; render(); return; }
  if (e.key !== "Enter") return;
  if (name === "line") { if (+arg === data.lines.length - 1) data = D.addLine(data); ui.editing = +arg + 1; ui.focus = `line:${+arg + 1}`; keep(); render(); }
  else if (name === "own-x") { data = D.addOwnX(data, Number(ui.own)); ui.own = ""; ui.focus = "own-x"; render(); }
  else if (name === "name") saveNow(e.target.value), render();
});

// ---- the graph: drag to pan, or press on a curve and drag to trace; the wheel zooms around the pointer
let drag = null;
const local = (e) => { const r = root.querySelector("section.graph").getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
const toUnits = ({ px, py }) => { const b = D.bounds(data.view), s = D.scale(data.view); return { x: b.x0 + px / s, y: b.y1 - py / s }; };
root.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("section.graph") || e.target.closest("button")) return;
  const at = local(e), u = toUnits(at), s = D.scale(data.view);
  const line = D.read(data).findIndex((l) => l.f && Math.abs((l.f(u.x) - u.y) * s) < 12);
  drag = line >= 0 ? { trace: line } : { last: at };
  if (line >= 0) { ui.trace = { line, x: u.x }; render(); }
  e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
});
root.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const at = local(e);
  if (drag.trace !== undefined) ui.trace = { line: drag.trace, x: toUnits(at).x };
  else { data = D.pan(data, at.px - drag.last.px, at.py - drag.last.py); drag.last = at; }
  render();
});
root.addEventListener("pointerup", () => {
  if (drag && drag.trace !== undefined && ui.trace) { data = D.pin(data, D.snap(data, ui.trace.line, ui.trace.x)); ui.trace = null; }
  if (drag) keep();
  drag = null; render();
});
root.addEventListener("wheel", (e) => {
  if (!e.target.closest("section.graph")) return;
  e.preventDefault();
  data = D.zoom(data, Math.pow(1.2, -e.deltaY / 100), toUnits(local(e))); keep(); render();
}, { passive: false });

render();
