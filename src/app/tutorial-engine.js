// The tutorial's step engine: what the coach panel needs to read a step and the model, with no DOM rendering.
// A step is done when check(ctx) is true. ctx holds the model now (data), the model when the step began (start),
// the route, and helpers that read both. Checks read what the model and the page show, so the tutorial stores no
// state of its own beyond where the learner is.
import { parseRoute } from "./router.js";
import { railCounts } from "./shell.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const vals = (o) => Object.values(isObj(o) ? o : {});
const keys = (o) => Object.keys(isObj(o) ? o : {});

/** Every step of a use case: the main scenario, then each extension's steps. */
export const stepsOf = (u) => [...((u && u.steps) || []), ...((u && u.extensions) || []).flatMap((e) => (isObj(e) && e.steps) || [])].filter(isObj);

/** The first use case whose title matches re (a RegExp or a string, case ignored). */
export function ucByTitle(data, re) {
  const r = re instanceof RegExp ? re : new RegExp(String(re).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return ((data && data.useCases) || []).find((u) => r.test(u.title || ""));
}

/** The text of a trigger (a string, or a list of strings or { text }). */
export const triggerText = (t) => [].concat(t || []).map((x) => (typeof x === "string" ? x : (x && x.text) || "")).join(" ").trim();

/** Open questions: the count the rail shows next to Coverage. */
export const openCount = (data) => (data ? railCounts(data).open : 0);

/** The open questions of one use case. */
export const openOf = (data, ucId) => ((((data && data.derived) || {}).useCases || {})[ucId]?.candidates || []).filter((c) => c.status === "open");

/** History entries newer than the ones in start (the model when the step began). */
export function newHistory(ctx, type) {
  const before = new Set(((ctx.start && ctx.start.history) || []).map((e) => e.id));
  return ((ctx.data && ctx.data.history) || []).filter((e) => !before.has(e.id) && (!type || e.type === type));
}

/** Whether the page shows an element matching sel (and containing text, when given), outside the coach. */
export function shows(sel, text) {
  return Boolean(findTarget({ sel, text }));
}

const VISIBLE = (el) => {
  if (!el || !el.getClientRects().length) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none";
};

/**
 * The element a step points at: target is a CSS selector, or { sel, text, near, nth }. text matches the element's own
 * text (a string is matched case-insensitively as a substring; a RegExp as is); near prefers the match closest to an
 * element holding that text (the Accept of one draft among many). Elements inside the coach are skipped.
 */
export function findTarget(target) {
  if (!target || typeof document === "undefined") return null;
  const t = typeof target === "string" ? { sel: target } : target;
  const sel = t.sel || "button, a, [role=button], summary, label, input, select, textarea";
  let list;
  try { list = [...document.querySelectorAll(sel)]; } catch { return null; }
  list = list.filter((el) => !el.closest(".ja-coach") && VISIBLE(el));
  if (t.text != null) {
    const test = t.text instanceof RegExp ? (s) => t.text.test(s) : (s) => s.toLowerCase().includes(String(t.text).toLowerCase());
    list = list.filter((el) => [el.getAttribute("aria-label"), el.textContent, el.placeholder, el.title].some((x) => x && test(x.trim())));
    // The innermost match: a button inside a matching row, not the row.
    list = list.filter((el) => !list.some((o) => o !== el && el.contains(o)));
  }
  if (t.near) {
    // The match closest to the text near: the fewest steps up to an element whose text holds it.
    const want = String(t.near).toLowerCase();
    const depth = (el) => { let d = 0; for (let a = el; a && d < 12; a = a.parentElement, d++) if ((a.textContent || "").toLowerCase().includes(want)) return d; return 99; };
    list = list.map((el) => [el, depth(el)]).filter(([, d]) => d < 99).sort((a, b) => a[1] - b[1]).map(([el]) => el);
  }
  return list[t.nth || 0] || null;
}

/** The context a check reads. */
export function makeCtx({ data, start, picks = {} }) {
  const route = parseRoute(typeof location === "undefined" ? "" : location.hash);
  const p = (data && data.project) || {};
  return {
    data, start, route, picks, p, startOpen: start ? openCount(start) : 0,
    ucs: (data && data.useCases) || [],
    personas: vals(p.personas), goals: vals(p.goals), screens: p.screens || {}, objects: p.objects || {}, conditions: p.conditions || {},
    rules: vals(p.rules), actors: vals(p.actors), surfaces: p.surfaces || {},
    keys, vals, shows, findTarget, stepsOf, ucByTitle: (re) => ucByTitle(data, re), openCount: () => openCount(data),
    openOf: (id) => openOf(data, id), newHistory: (type) => newHistory({ data, start }, type), triggerText,
  };
}

/** Run a step's check without letting a throw stop the coach. */
export function passes(step, ctx) {
  if (!step || typeof step.check !== "function") return false;
  try { return Boolean(step.check(ctx)); } catch { return false; }
}

/** A value that may be a function of ctx. */
export const valueOf = (v, ctx) => (typeof v === "function" ? (() => { try { return v(ctx); } catch { return null; } })() : v);

/** Flatten chapters to [{ chapter, index, step }] and back. */
export function locate(chapters, chapter, step) {
  const c = Math.min(Math.max(0, chapter | 0), chapters.length - 1);
  const s = Math.min(Math.max(0, step | 0), chapters[c].steps.length - 1);
  return { c, s, ch: chapters[c], st: chapters[c].steps[s] };
}

/** The place after (dir 1) or before (dir -1) chapter c, step s; null at either end. */
export function move(chapters, c, s, dir) {
  if (dir > 0) {
    if (s + 1 < chapters[c].steps.length) return { chapter: c, step: s + 1 };
    if (c + 1 < chapters.length) return { chapter: c + 1, step: 0 };
    return null;
  }
  if (s > 0) return { chapter: c, step: s - 1 };
  if (c > 0) return { chapter: c - 1, step: chapters[c - 1].steps.length - 1 };
  return null;
}
