// Every screen of the app, as a function from data to HTML. No fetching and no state in here:
// the app (main.js) calls these with its live data, the journey previews (../screens/) with a seed.
// "ui" holds what is only on screen for a moment and is not data: a sheet half open, the text being typed.
// data-je-anchor names the elements a journey taps and checks.
import { task, overCapacity } from "./data.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nav = `<nav><b data-je-anchor="navToday">Today</b><span data-je-anchor="navLists">Lists</span><span data-je-anchor="navSearch">Search</span></nav>`;

/** Today's tasks. ui.flash (0 to 1): how strongly a task just added is lit. */
export function today(d, ui = {}) {
  const flash = ui.flash ?? 0;
  return `<div class="safe"></div><header><small>${esc(d.date)}</small><h1>Today</h1></header>
    ${d.tasks.length ? "" : `<p class="none" data-je-anchor="none">No tasks yet. Tap + to add the first one.</p>`}
    <ul>${d.tasks.map((r) => `<li data-je-anchor="row:${r.id}" class="${r.done ? "done" : ""}${r.isNew ? " new" : ""}" ${r.isNew ? `style="--flash:${(0.12 * flash).toFixed(3)}"` : ""}>
      <span class="box" data-je-anchor="check:${r.id}"></span><span>${esc(r.t)}</span><em>${esc(r.due || r.list)}</em></li>`).join("")}</ul>
    <div class="fab" data-je-anchor="fab">+</div>${nav}`;
}

/** The add sheet over Today. ui.sheet (0 to 1): how far it is up. ui.draft: the text typed. ui.keyboard: its height in px. */
export function quickAdd(d, ui = {}) {
  const sheet = ui.sheet ?? 1;
  return today(d) + `<div class="scrim" style="opacity:${sheet}"></div>
    <div class="sheet" style="padding-bottom:${(ui.keyboard || 0) + 24}px; transform: translateY(${Math.round((1 - sheet) * 100)}%)">
      <div class="input" data-je-anchor="input">${esc(ui.draft || "")}<span class="caret">|</span></div>
      <div class="row"><span class="pill" data-je-anchor="pillToday">Today</span><span class="pill" data-je-anchor="pillList">${esc(ui.list || "Inbox")}</span><span class="pill">No reminder</span></div>
      <div class="save" data-je-anchor="save">Add task</div></div>`;
}

/** One task. */
export function taskDetail(d, id) {
  const t = task(d, id) || { t: "", list: "" };
  return `<div class="safe"></div><div class="detail"><small class="back" data-je-anchor="back">‹ Today</small><h2>${esc(t.t)}</h2>
    <div class="field" data-je-anchor="list"><span>List</span><span>${esc(t.list)}</span></div>
    <div class="field" data-je-anchor="due"><span>Due</span><span>${esc(t.due || "None")}</span></div>
    <div class="field" data-je-anchor="reminder"><span>Reminder</span><span>${t.snoozed ? "Snoozed to " + esc(t.snoozed) : t.due ? "At due time" : "None"}</span></div>
    <div class="field"><span>Notes</span><span>Add</span></div></div>${nav}`;
}

/** Shown in place of Today when every task is done. ui.reveal (0 to 1): how far it has faded in. */
export function allDone(d, ui = {}) {
  const p = ui.reveal ?? 1;
  return `<div class="empty" style="opacity:${p}; transform: scale(${(0.9 + 0.1 * p).toFixed(3)})"><div class="tick">✓</div><h2>All done for today</h2><p>Tomorrow has 3 tasks.</p></div>${nav}`;
}

/** The week planner, on the desk. ui.lift: the task being dragged. */
export function planner(d, ui = {}) {
  return `<header class="top"><h1>${esc(d.week)}</h1><span data-je-anchor="confirm" class="btn ${d.confirmed ? "ok" : ""}">${d.confirmed ? "Plan confirmed ✓" : "Confirm plan"}</span></header>
  <div class="week">${d.plan.map((p) => `<div class="day ${overCapacity(p) ? "over" : ""}" data-je-anchor="day:${p.day}"><h2>${p.day}<span>${p.tasks.length} tasks</span></h2>${p.tasks.map((t) => `<div class="card${ui.lift === t ? " lift" : ""}" data-je-anchor="card:${esc(t)}">${esc(t)}</div>`).join("")}</div>`).join("")}</div>`;
}
