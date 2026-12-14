// The tutorial's hands: what "Do this step for me" uses to work the explorer the way a learner would (type in a box,
// pick an option, click a button, go to a page), and the lock that keeps every other control off during a step.
import { findTarget } from "./tutorial-engine.js";

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** While true, the lock lets events through: the coach is doing the step itself. */
export const driving = { on: false };

/** Wait until target shows (up to ms); the element, or an error naming what was not found. */
export async function waitFor(target, ms = 4000) {
  if (typeof Element !== "undefined" && target instanceof Element) return target;
  const end = Date.now() + ms;
  for (;;) {
    const el = findTarget(target);
    if (el) return el;
    if (Date.now() > end) throw new Error(`Not found: ${JSON.stringify(target, (k, v) => (v instanceof RegExp ? String(v) : v))}`);
    await sleep(80);
  }
}

/** The first element matching sel whose text matches re (a row of a list, say), or null. */
export function rowOf(sel, re) {
  return [...document.querySelectorAll(sel)].find((el) => !el.closest(".ja-coach") && (re instanceof RegExp ? re.test(el.textContent) : el.textContent.includes(re))) || null;
}

/** Set an input, textarea or select the way typing does, so the page's own handlers see it. */
function setValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** The helpers a step's doIt(api) gets. Every one waits for its element and pauses a little, so the page keeps up. */
export function makeApi(extra = {}) {
  const api = {
    sleep,
    waitFor,
    rowOf,
    /** Wait for a row (see rowOf), then a button in it whose text matches text. */
    async inRow(sel, re, text, ms = 6000) {
      const end = Date.now() + ms;
      for (;;) {
        const row = rowOf(sel, re);
        const b = row && [...row.querySelectorAll("button, a, input, select, textarea")].find((x) => (text instanceof RegExp ? text.test(x.textContent.trim()) : x.textContent.trim().startsWith(text)));
        if (b) return b;
        if (Date.now() > end) throw new Error(`Not found in row ${re}: ${text}`);
        await sleep(100);
      }
    },
    async click(target) { const el = await waitFor(target); el.scrollIntoView({ block: "center" }); el.click(); await sleep(250); return el; },
    async fill(target, text) { const el = await waitFor(target); el.focus(); setValue(el, text); await sleep(120); return el; },
    async press(target, key) {
      const el = await waitFor(target);
      el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      await sleep(300);
    },
    /** Pick the option whose text holds label (or whose value is it). */
    async select(target, label) {
      const el = await waitFor(target);
      const want = String(label).toLowerCase();
      const opt = [...el.options].find((o) => o.value === label) || [...el.options].find((o) => o.textContent.trim().toLowerCase().startsWith(want))
        || [...el.options].find((o) => o.textContent.toLowerCase().includes(want));
      if (!opt) throw new Error(`No option ${label}`);
      setValue(el, opt.value);
      await sleep(250);
    },
    async tick(target) { const el = await waitFor(target); if (!el.checked) el.click(); await sleep(150); },
    async go(hash) { if (location.hash !== hash) location.hash = hash; await sleep(350); },
    async key(key, opts = {}) { window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...opts })); await sleep(250); },
    /** Click the pencil labelled label, type text, press Enter. */
    async pen(label, text) {
      await api.click(`button[aria-label="${label}"]`);
      await api.fill(".ja-field-editing .ja-input", text);
      await api.press(".ja-field-editing .ja-input", "Enter");
      await sleep(300);
    },
    ...extra,
  };
  return api;
}

/** Run doIt with the lock off. */
export async function drive(doIt, api) {
  driving.on = true;
  try { await doIt(api); } finally { driving.on = false; }
}

// ---- the lock

const ALWAYS = ".ja-coach, .ja-coach-tab, .ja-toasts";
const textOk = (el, t) => {
  if (t.text == null) return true;
  const test = t.text instanceof RegExp ? (s) => t.text.test(s) : (s) => s.toLowerCase().includes(String(t.text).toLowerCase());
  return [el.getAttribute("aria-label"), el.textContent, el.placeholder, el.title].some((x) => x && test(x.trim()));
};

/** Every element target names (all matches; with near, only the closest one). */
export function findAll(target) {
  if (!target) return [];
  const t = typeof target === "string" ? { sel: target } : target;
  if (t.near) { const el = findTarget(t); return el ? [el] : []; }
  let list;
  try { list = [...document.querySelectorAll(t.sel || "button, a, input, select, textarea")]; } catch { return []; }
  list = list.filter((el) => !el.closest(".ja-coach") && textOk(el, t));
  if (t.text != null) list = list.filter((el) => !list.some((o) => o !== el && el.contains(o)));
  return list;
}

/**
 * Mark what the step allows (data-coach-allow) and turn the lock on or off. allow: a list of targets; null: no lock.
 * Returns how many elements are allowed now.
 */
let current = null;
export function markAllowed(allow) {
  current = allow;
  const root = document.documentElement;
  for (const el of document.querySelectorAll("[data-coach-allow]")) el.removeAttribute("data-coach-allow");
  if (!allow) { root.classList.remove("coach-lock"); return 0; }
  root.classList.add("coach-lock");
  let n = 0;
  for (const t of allow) for (const el of findAll(t)) {
    el.setAttribute("data-coach-allow", ""); n++;
    // A link in a table row: the whole row opens it, so the whole row is allowed.
    const row = el.closest(".ja-table tbody tr");
    if (row) row.setAttribute("data-coach-allow", "");
  }
  return n;
}

const markedEl = (el) => !el || !el.closest || Boolean(el.closest(`${ALWAYS}, [data-coach-allow]`));
/** Allowed now: marked, or marked once the step's targets are looked up again (an editor that just opened). */
const allowedEl = (el) => markedEl(el) || (current && current.length ? (markAllowed(current), markedEl(el)) : false);
/** Keys the explorer uses as shortcuts, blocked unless the step allows them. */
const SHORTCUT = (e) => ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (!e.metaKey && !e.ctrlKey && !e.altKey && ["1", "2", "3", " "].includes(e.key));

/**
 * Install the lock: while <html> has coach-lock, clicks, typing and focus outside allowed elements do nothing.
 * keysAllowed() names the shortcut keys the step allows ("k" for Go to anything, "2" for a tab, " " to play).
 * onBlocked() is told, so the coach can point back at the step.
 */
export function installLock({ keysAllowed = () => [], onBlocked = () => {} } = {}) {
  const locked = () => document.documentElement.classList.contains("coach-lock") && !driving.on;
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const pointer = (e) => { if (locked() && !allowedEl(e.target)) { stop(e); if (e.type === "click") onBlocked(); } };
  const key = (e) => {
    if (!locked()) return;
    const inField = allowedEl(document.activeElement) && document.activeElement !== document.body;
    if (SHORTCUT(e)) { if (!keysAllowed().includes(e.key.toLowerCase()) && !(inField && !e.metaKey && !e.ctrlKey)) { stop(e); onBlocked(); } return; }
    if (!inField && !allowedEl(e.target) && !["Tab", "Shift", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", "Escape"].includes(e.key)) stop(e);
  };
  const focus = (e) => { if (locked() && !allowedEl(e.target) && e.target !== document.body && e.target.blur) e.target.blur(); };
  const events = ["pointerdown", "mousedown", "mouseup", "click", "dblclick", "submit"];
  for (const t of events) window.addEventListener(t, pointer, true);
  window.addEventListener("keydown", key, true);
  window.addEventListener("focusin", focus, true);
  return () => {
    for (const t of events) window.removeEventListener(t, pointer, true);
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("focusin", focus, true);
  };
}
