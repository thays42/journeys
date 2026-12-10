// Every screen of the app, as a function from data to HTML. No fetching and no state in here:
// the app (main.js) calls these with its live data, the previews (../screens/desk.html) with a seed.
// "ui" holds what is only on screen for a moment and is not data: the line being typed in, a dialog's text, the traced dot.
// data-je-anchor names the elements a use case taps and checks.
import { read, bounds, scale, GRAPH, COLOURS, curvesInView, nearestCurve, rows, traceAt, MAX_ROWS } from "./data.js";
import { round3, cell } from "./math.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (v) => (Number.isFinite(v) ? round3(v) : "undefined");
const point = (x, y) => `(${num(x)}, ${num(y)})`;
const full = (x, y) => `(${Number.isFinite(x) ? +x.toPrecision(9) : "undefined"}, ${Number.isFinite(y) ? +y.toPrecision(9) : "undefined"})`;

/** A step of 1, 2 or 5 times a power of ten, about px long on screen. */
function niceStep(unitsPerPx, px) {
  const raw = unitsPerPx * px, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
const label = (v, step) => { const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9)); const t = v.toFixed(dec); return /^-0(\.0*)?$/.test(t) ? "0" : t; };

/** The path of one curve: broken where the function is undefined or jumps across the window (1/x at 0). */
function curvePath(f, v, W, H) {
  const b = bounds(v), s = W / v.w;
  const toY = (y) => Math.max(-2 * H, Math.min(3 * H, (b.y1 - y) * s));
  let out = "", prev = null;
  for (let px = 0; px <= W; px += 0.5) {
    const y = f(b.x0 + px / s);
    if (!Number.isFinite(y)) { prev = null; continue; }
    const py = (b.y1 - y) * s;
    const jump = prev !== null && ((prev < -H && py > 2 * H) || (prev > 2 * H && py < -H));
    out += `${prev === null || jump ? "M" : "L"}${px.toFixed(1)} ${toY(y).toFixed(1)}`;
    prev = py;
  }
  return out;
}

/**
 * The graph as SVG: grid, axes and numbers, curves, labelled points, the traced dot.
 * opts: { w, h } for a smaller copy (My graphs), small: no numbers and no points.
 */
export function graphSvg(d, ui = {}, opts = {}) {
  const W = opts.w || GRAPH.w, H = opts.h || GRAPH.h, v = d.view;
  const s = W / v.w, b = { x0: v.x - v.w / 2, x1: v.x + v.w / 2, y0: v.y - H / s / 2, y1: v.y + H / s / 2 };
  const X = (x) => (x - b.x0) * s, Y = (y) => (b.y1 - y) * s;
  const major = niceStep(1 / s, 90), minor = major / (Math.round(major / 10 ** Math.floor(Math.log10(major))) === 2 ? 4 : 5);
  const lines = (step, cls) => {
    let g = "";
    for (let x = Math.ceil(b.x0 / step) * step; x <= b.x1; x += step) g += `<line class="${cls}" x1="${X(x).toFixed(1)}" y1="0" x2="${X(x).toFixed(1)}" y2="${H}"/>`;
    for (let y = Math.ceil(b.y0 / step) * step; y <= b.y1; y += step) g += `<line class="${cls}" x1="0" y1="${Y(y).toFixed(1)}" x2="${W}" y2="${Y(y).toFixed(1)}"/>`;
    return g;
  };
  const ax = Math.max(2, Math.min(W - 2, X(0))), ay = Math.max(2, Math.min(H - 2, Y(0)));
  let nums = "";
  if (!opts.small) {
    const ty = Math.max(16, Math.min(H - 6, Y(0) + 16)), tx = Math.max(4, Math.min(W - 40, X(0) - 6));
    for (let x = Math.ceil(b.x0 / major) * major; x <= b.x1; x += major)
      if (Math.abs(x) > major / 2 && X(x) > 14 && X(x) < W - 14) nums += `<text x="${X(x).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle">${label(x, major)}</text>`;
    for (let y = Math.ceil(b.y0 / major) * major; y <= b.y1; y += major)
      if (Math.abs(y) > major / 2 && Y(y) > 10 && Y(y) < H - 8) nums += `<text x="${tx.toFixed(1)}" y="${(Y(y) + 4).toFixed(1)}" text-anchor="${X(0) - 6 < 30 ? "start" : "end"}">${label(y, major)}</text>`;
    if (X(0) > 0 && X(0) < W && Y(0) > 0 && Y(0) < H) nums += `<text x="${(X(0) - 6).toFixed(1)}" y="${(Y(0) + 16).toFixed(1)}" text-anchor="end">0</text>`;
  }
  const ls = read(d);
  const curves = ls.map((l, i) => (l.f ? `<path class="curve" stroke="${l.colour}" d="${curvePath(l.f, v, W, H)}"/>` : "")).join("");
  let marks = "";
  if (!opts.small) {
    for (const p of d.pins.filter((q) => Number.isFinite(q.y))) {
      const c = COLOURS[p.line % COLOURS.length];
      marks += `<circle class="pin" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="5" fill="${c}"><title>${full(p.x, p.y)}</title></circle>`;
    }
    if (d.table) for (const x of d.table.own) {
      const l = ls[d.table.line], y = l && l.f ? l.f(x) : NaN;
      if (Number.isFinite(y)) marks += `<circle class="pin" cx="${X(x).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="5" fill="${l.colour}"/>`;
    }
    if (ui.trace) {
      const t = traceAt(d, ui.trace.line, ui.trace.x), c = COLOURS[ui.trace.line % COLOURS.length];
      const ty = Number.isFinite(t.y) ? Y(t.y) : Y(0);
      marks += `<circle class="trace" cx="${X(t.x).toFixed(1)}" cy="${ty.toFixed(1)}" r="7" stroke="${c}" ${Number.isFinite(t.y) ? "" : 'stroke-dasharray="3 3"'}/>`;
    }
  }
  return `<svg class="plot" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Graph">
    <g class="minor">${opts.small ? "" : lines(minor, "")}</g><g class="major">${lines(major, "")}</g>
    <line class="axis" x1="0" y1="${ay.toFixed(1)}" x2="${W}" y2="${ay.toFixed(1)}"/><line class="axis" x1="${ax.toFixed(1)}" y1="0" x2="${ax.toFixed(1)}" y2="${H}"/>
    <g class="nums">${nums}</g><g class="curves">${curves}</g><g>${marks}</g></svg>`;
}

/** Labels over the graph (HTML, so they wrap and take anchors): pinned points and the traced readout. */
function graphLabels(d, ui) {
  const s = scale(d.view), b = bounds(d.view);
  const at = (x, y) => `left:${((x - b.x0) * s).toFixed(0)}px;top:${((b.y1 - y) * s).toFixed(0)}px`;
  let out = d.pins.map((p, k) => `<div class="label" style="${at(p.x, p.y)}" title="${esc(full(p.x, p.y))}" data-je-anchor="pin:${k}">${point(p.x, p.y)}</div>`).join("");
  if (ui.trace) {
    const t = traceAt(d, ui.trace.line, ui.trace.x);
    out += `<div class="label readout${Number.isFinite(t.y) ? "" : " undef"}" style="${at(t.x, Number.isFinite(t.y) ? t.y : 0)}" data-je-anchor="readout">${point(t.x, t.y)}</div>`;
  }
  return out;
}

/** The graph with its controls, and "No curves here" when the window shows none. */
function graphArea(d, ui, extra = "") {
  const ls = read(d);
  let lost = "";
  if (ls.some((l) => l.f) && !curvesInView(d)) {
    const p = nearestCurve(d), deg = p ? (Math.atan2(-(p.y - d.view.y), p.x - d.view.x) * 180) / Math.PI : 0;
    lost = `<div class="lost"><p>No curves here</p>${p ? `<button class="arrow" data-je-anchor="arrow" title="Go to the nearest curve"><span style="transform:rotate(${deg.toFixed(0)}deg)">➜</span></button>` : ""}<button data-je-anchor="lost-home">Home</button></div>`;
  }
  return `<section class="graph" data-je-anchor="graph">${graphSvg(d, ui)}${graphLabels(d, ui)}${lost}${extra}
    <div class="zoom"><button data-je-anchor="zoom-in" title="Zoom in">+</button><button data-je-anchor="zoom-out" title="Zoom out">−</button><button data-je-anchor="home" title="Home">⌂</button></div></section>`;
}

/** The bar across the top. */
function topBar(d, ui = {}) {
  const name = d.current ? d.current.name : "Untitled graph";
  return `<header class="top"><b class="logo"><i></i>Graph</b>
    <span class="name">${ui.shared ? "Shared graph" : esc(name)}${d.dirty ? ` <em class="unsaved" data-je-anchor="unsaved">Unsaved changes</em>` : ""}</span>
    <nav><button data-je-anchor="my-graphs">My graphs</button><button data-je-anchor="save">Save</button><button class="primary" data-je-anchor="share">Share</button></nav></header>`;
}

/** The lines, one input each. ui.editing: the line being typed in; ui.settled: a pause in typing (errors show). */
function linesPanel(d, ui = {}) {
  const ls = read(d);
  return `<aside class="lines">${ls.map((l, i) => {
    const typing = ui.editing === i && !ui.settled;
    const err = !l.ok && !typing ? `<p class="err" data-je-anchor="error:${i}"><b>!</b>${esc(l.error)}</p>` : "";
    return `<div class="line${ui.editing === i ? " focus" : ""}${err ? " bad" : ""}">
      <span class="swatch" style="--c:${l.colour}" data-filled="${l.ok && l.f ? 1 : 0}"></span>
      <input data-je-anchor="line:${i}" value="${esc(l.text)}" placeholder="${i === 0 ? "Type a function of x, like y = x^2 - 4" : "y = "}" spellcheck="false" autocomplete="off">
      ${l.ok && l.f ? `<button class="small" data-je-anchor="table:${i}">Table</button>` : ""}<button class="x" data-je-anchor="remove:${i}" title="Remove the line">×</button>${err}</div>`;
  }).join("")}
    <button class="add" data-je-anchor="add-line">+ Add line</button></aside>`;
}

/** Lines on the left, the graph on the right. */
export function calculator(d, ui = {}) {
  return `${topBar(d, ui)}<main>${linesPanel(d, ui)}${graphArea(d, ui)}</main>`;
}

/** The table of values for one line, in place of the lines. ui.own: the x being typed in the empty row. */
export function table(d, ui = {}) {
  const t = d.table, l = read(d)[t.line] || { text: "", colour: COLOURS[0] };
  const { xs, total } = rows(t);
  const field = (k, lab) => `<label class="${t.error && t.error.field === k ? "bad" : ""}">${lab}<input data-je-anchor="range-${k}" value="${esc(t.error && t.error.field === k ? t.error.value : t[k])}"></label>`;
  const y = (x) => { const c = cell(l.f ? l.f(x) : NaN); return c.text === "undefined" ? `<i>undefined</i>` : `${c.text}${c.power !== undefined ? ` × 10<sup>${c.power}</sup>` : ""}`; };
  return `${topBar(d, ui)}<main><aside class="lines table">
    <div class="thead"><span class="swatch" style="--c:${l.colour}" data-filled="1"></span><b>Table</b><code>${esc(l.text)}</code><button class="x" data-je-anchor="close-table" title="Back to the lines">×</button></div>
    <div class="range">${field("start", "Start")}${field("end", "End")}${field("step", "Step")}</div>
    ${t.error ? `<p class="err" data-je-anchor="range-error"><b>!</b>${esc(t.error.text)}</p>` : ""}
    ${total > MAX_ROWS ? `<p class="note" data-je-anchor="capped">Showing ${MAX_ROWS.toLocaleString("en")} of ${total.toLocaleString("en")} rows</p>` : ""}
    <div class="rows"><table><thead><tr><th>x</th><th>y</th></tr></thead><tbody>${xs.map((x) => `<tr><td>${x}</td><td>${y(x)}</td></tr>`).join("")}</tbody></table></div>
    <div class="own"><b>Your x values</b><table><tbody>${t.own.map((x) => `<tr><td>${x}</td><td>${y(x)}</td></tr>`).join("")}
      <tr><td><input data-je-anchor="own-x" value="${esc(ui.own ?? "")}" placeholder="x"></td><td class="muted">${ui.own ? "" : "type an x"}</td></tr></tbody></table></div>
  </aside>${graphArea(d, ui)}</main>`;
}

const modal = (inner) => `<div class="scrim"></div><div class="dialog" role="dialog">${inner}</div>`;

/** Name the graph and save it. ui.saveName: the name typed; ui.saveFailed: the browser refused to store it. */
export function saveDialog(d, ui = {}) {
  const name = ui.saveName ?? (d.current ? d.current.name : "Untitled graph");
  const inner = ui.saveFailed
    ? `<h2>Could not save</h2><p class="err" data-je-anchor="save-error"><b>!</b>Could not save: this browser's storage is full. Delete an old graph in My graphs.</p>
       <p class="muted">The graph is still open, as it was.</p><div class="buttons"><button data-je-anchor="to-graphs">Open My graphs</button><button class="primary" data-je-anchor="close-save">Close</button></div>`
    : `<h2>Save graph</h2><label>Name<input data-je-anchor="name" value="${esc(name)}"></label><p class="muted">Saved in this browser.</p>
       <div class="buttons"><button data-je-anchor="cancel-save">Cancel</button><button class="primary" data-je-anchor="confirm-save">Save</button></div>`;
  return calculator(d, ui) + modal(inner);
}

/** The graphs saved in this browser, newest first. */
export function myGraphs(d, ui = {}) {
  const list = d.saved.length
    ? `<ul class="cards">${d.saved.map((g, k) => `<li><div class="thumb">${graphSvg({ ...d, lines: g.lines.map((text) => ({ text })), view: g.view, pins: [], table: null }, {}, { w: 240, h: 150, small: true })}</div>
        <h3>${esc(g.name)}</h3><p class="muted">${g.lines.map(esc).join(" · ")}</p><p class="muted">Saved ${esc(g.at)}</p>
        <div class="buttons"><button data-je-anchor="delete:${k}">Delete</button><button class="primary" data-je-anchor="open:${k}">Open</button></div></li>`).join("")}</ul>`
    : `<div class="empty" data-je-anchor="empty"><h2>Nothing saved in this browser yet</h2><p>Graphs stay in the browser they were saved in; use Share to move one.</p><button class="primary" data-je-anchor="back">Back to the calculator</button></div>`;
  return `${topBar(d, ui)}<main class="page"><div class="head"><button class="link" data-je-anchor="back-top">‹ Calculator</button><h1>My graphs</h1><p class="muted">Saved in this browser</p></div>${list}</main>`;
}

/** Asks before a saved graph is deleted. ui.deleting: its name. */
export function deleteConfirm(d, ui = {}) {
  return myGraphs(d, ui) + modal(`<h2>Delete ${esc(ui.deleting || "")}?</h2><p>This cannot be undone.</p>
    <div class="buttons"><button data-je-anchor="delete-no">Cancel</button><button class="danger" data-je-anchor="delete-yes">Delete</button></div>`);
}

/** A link to a copy of the graph. ui.share: "link", "copied" or "blocked"; ui.link: the link. */
export function sharePanel(d, ui = {}) {
  const st = ui.share || "link";
  return calculator(d, ui) + `<div class="popover" role="dialog"><h2>Share a copy</h2>
    <p class="muted">Anyone with this link sees the graph as it is now. Changes they make are theirs. No account is needed.</p>
    <input class="linkbox${st === "blocked" ? " selected" : ""}" data-je-anchor="link" readonly value="${esc(ui.link || "")}">
    ${st === "blocked" ? `<p class="hint" data-je-anchor="copy-hint">Press Ctrl+C to copy</p>` : ""}
    <div class="buttons"><button data-je-anchor="close-share">Close</button><button class="primary${st === "copied" ? " done" : ""}" data-je-anchor="copy">${st === "copied" ? "Copied ✓" : "Copy link"}</button></div></div>`;
}

/** What a classmate sees at a shared link: their own copy, or "No graph at this link". */
export function sharedGraph(d, ui = {}) {
  if (ui.notFound) return `${topBar({ ...d, current: null, dirty: false }, { ...ui, shared: true })}<main class="page"><div class="empty" data-je-anchor="not-found"><h2>No graph at this link</h2>
    <p>Ask for it again: the link may have been cut short when it was pasted.</p><button class="primary" data-je-anchor="new-blank">Start a blank graph</button></div></main>`;
  return `${topBar(d, { ...ui, shared: true })}<main>${linesPanel(d, ui)}${graphArea(d, ui, `<p class="banner" data-je-anchor="banner">A shared graph. Changes you make are yours.</p>`)}</main>`;
}
