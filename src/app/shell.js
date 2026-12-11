// The frame around every lens (spec: "The explorer", "Navigation"): the header with the breadcrumb, Go to anything,
// the worker status and the theme toggle; the rail split in Work and Model with counts; the disconnect banner; toasts.
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from "../vendor/preact-htm.js";
import { guideSteps } from "./guide-steps.js";
import { useStore } from "./store.js";
import { href, navigate, useRoute } from "./router.js";
import { Button, Chip, Search, Toasts } from "./ui.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const entries = (o) => Object.entries(isObj(o) ? o : {});
const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const PALETTE_KEYS = MAC ? "⌘K" : "Ctrl K";

export const projectName = (data) => {
  const p = (data && data.project) || {};
  return (isObj(p.project) && p.project.name) || p.title || p.name || "This product";
};

/** Rail counts. An empty model lens shows only where it can be filled: on a served page, once the model has a use case. */
export function railCounts(data) {
  const p = (data && data.project) || {};
  const d = (data && data.derived) || {};
  const ucs = (data && data.useCases) || [];
  let open = 0;
  for (const u of Object.values(isObj(d.useCases) ? d.useCases : {})) for (const c of u.candidates || []) if (c.status === "open") open++;
  for (const v of [...Object.values(d.screenQuestions || {}), ...Object.values(d.conditionQuestions || {})]) if (v === "open") open++;
  const screens = entries(p.screens), objects = entries(p.objects), conditions = entries(p.conditions);
  const uncaused = new Set((d.uncaused || []).map((t) => t.slice(0, t.indexOf(":"))));
  return {
    inbox: data && data.inbox ? data.inbox.items.length : 0,
    open,
    useCases: ucs.length,
    people: entries(p.personas).length + entries(p.actors).length,
    guide: ((g) => `${g.filter((s) => s.done).length} of ${g.length}`)(guideSteps(data)),
    screens: screens.length,
    missing: screens.filter(([, s]) => !(s && (s.preview || s.external))).length,
    objects: objects.length,
    uncaused: uncaused.size,
    conditions: conditions.length,
    noScope: conditions.filter(([, c]) => !(c && (c.surfaces || c.concerns || c.everywhere))).length,
  };
}

const RAIL = [
  { group: "Work", items: [
    { lens: "inbox", label: "Inbox", count: (c) => (c.inbox ? html`<${Chip} tone="alert">${c.inbox}<//>` : null) },
    { lens: "coverage", label: "Coverage", count: (c) => (c.open ? `${c.open} open` : null) },
    { lens: "history", label: "History", count: () => null },
  ] },
  { group: "Model", items: [
    { lens: "use-cases", label: "Use cases", also: ["uc"], count: (c) => String(c.useCases) },
    { lens: "people", label: "People", show: (c, w) => c.people > 0 || (w && c.useCases > 0), count: (c) => (c.people ? String(c.people) : "add") },
    { lens: "screens", label: "Screens", also: ["screen"], show: (c, w) => c.screens > 0 || (w && c.useCases > 0), count: (c) => (c.missing ? `${c.missing} missing` : c.screens ? String(c.screens) : "add") },
    { lens: "objects", label: "Objects", also: ["object"], show: (c, w) => c.objects > 0 || (w && c.useCases > 0), count: (c) => (c.uncaused ? `${c.uncaused} uncaused` : c.objects ? String(c.objects) : "add") },
    { lens: "conditions", label: "Conditions", show: (c, w) => c.conditions > 0 || (w && c.useCases > 0), count: (c) => (c.noScope ? `${c.noScope} no scope` : c.conditions ? String(c.conditions) : "add") },
  ] },
  { group: "Setup", items: [
    { lens: "project", label: "Project", show: (c, w) => w, count: () => null },
    { lens: "guide", label: "Guide", show: (c, w) => w, count: (c) => c.guide },
  ] },
];
export const LENS_LABEL = Object.fromEntries(RAIL.flatMap((g) => g.items.map((i) => [i.lens, i.label])));
LENS_LABEL.uc = "Use cases"; LENS_LABEL.screen = "Screens"; LENS_LABEL.object = "Objects";
const LENS_OF = { uc: "use-cases", screen: "screens", object: "objects" };

function Rail({ data, route }) {
  const writable = useStore().state.writable;
  const c = railCounts(data);
  return html`<nav class="ja-rail" aria-label="Lenses">
    ${RAIL.map((g) => html`<div class="ja-rail-group" key=${g.group}>
      <div class="ja-cap ja-rail-cap">${g.group}</div>
      ${g.items.filter((i) => !i.show || i.show(c, writable)).map((i) => {
        const here = route.lens === i.lens || (i.also || []).includes(route.lens);
        const n = i.count(c);
        return html`<a key=${i.lens} href=${href(i.lens)} class=${here ? "ja-rail-item is-here" : "ja-rail-item"} aria-current=${here ? "page" : undefined}>
          <span>${i.label}</span>${n ? html`<span class="ja-rail-count">${n}</span>` : null}
        </a>`;
      })}
    </div>`)}
  </nav>`;
}

// ---- breadcrumb

function crumbs(data, route) {
  const p = (data && data.project) || {};
  const out = [{ label: LENS_LABEL[route.lens], to: route.id || route.params.goal ? href(LENS_OF[route.lens] || route.lens) : null }];
  const goalCrumb = (g) => g && out.push({ label: (isObj(p.goals) && p.goals[g] && p.goals[g].title) || g, to: href("use-cases", null, null, { goal: g }) });
  if (route.lens === "use-cases" && route.params.goal) { goalCrumb(route.params.goal); out[out.length - 1].to = null; }
  if (route.lens === "uc" && route.id) {
    const u = ((data && data.useCases) || []).find((x) => x.id === route.id);
    goalCrumb(u && u.goal);
    out.push({ label: (u && u.title) || route.id });
  }
  if (route.lens === "screen" && route.id) out.push({ label: route.id });
  if (route.lens === "conditions" && route.params.c) {
    out[0].to = href("conditions");
    out.push({ label: (isObj(p.conditions) && isObj(p.conditions[route.params.c]) && p.conditions[route.params.c].label) || route.params.c });
  }
  if (route.lens === "object" && route.id) out.push({ label: (isObj(p.objects) && p.objects[route.id] && p.objects[route.id].label) || route.id });
  return out;
}

function Breadcrumb({ data, route }) {
  const list = crumbs(data, route);
  return html`<nav class="ja-crumbs" aria-label="Breadcrumb">
    <a class="ja-crumb-home" href=${href("inbox")}>${projectName(data)}</a>
    ${list.map((c, i) => html`<span aria-hidden="true">›</span>${c.to ? html`<a href=${c.to}>${c.label}</a>` : html`<span aria-current=${i === list.length - 1 ? "page" : undefined}>${c.label}</span>`}`)}
  </nav>`;
}

// ---- worker status, theme

function Worker({ worker }) {
  const w = worker || {};
  if (w.working > 0) return html`<${Chip} tone="draft" title="A Claude Code session is working on your requests">● Claude working on ${w.working}<//>`;
  if (w.listening) return html`<${Chip} tone="draft" title="A Claude Code session is running /journeys:work">● Claude listening<//>`;
  return html`<span class="ja-worker-off" title="Run /journeys:work in Claude Code to start one"><${Chip}>No Claude session<//> <code>/journeys:work</code></span>`;
}

const THEME_KEY = "journeys-theme";
function themeNow() {
  try { const t = localStorage.getItem(THEME_KEY); if (t) return t; } catch { /* none */ }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function ThemeToggle() {
  const [theme, setTheme] = useState(themeNow);
  useEffect(() => { document.documentElement.dataset.jeTheme = theme; }, [theme]);
  const flip = () => { const t = theme === "dark" ? "light" : "dark"; try { localStorage.setItem(THEME_KEY, t); } catch { /* none */ } setTheme(t); };
  return html`<${Button} variant="quiet" onClick=${flip} aria-pressed=${theme === "dark"} title="Switch between light and dark">Dark theme<//>`;
}

// ---- Go to anything

/** Everything the palette can go to: use cases, goals, screens, objects, conditions. */
export function paletteItems(data) {
  if (!data) return [];
  const p = data.project || {};
  return [
    ...(data.useCases || []).map((u) => ({ kind: "Use case", label: u.title || u.id, sub: u.id, to: href("uc", u.id, "definition") })),
    ...entries(p.goals).map(([g, gd]) => ({ kind: "Goal", label: (gd && gd.title) || g, sub: g, to: href("use-cases", null, null, { goal: g }) })),
    ...entries(p.screens).map(([s]) => ({ kind: "Screen", label: s, sub: "", to: href("screen", s) })),
    ...entries(p.objects).map(([o, od]) => ({ kind: "Object", label: (od && od.label) || o, sub: o, to: href("object", o) })),
    ...entries(p.conditions).map(([c, cd]) => ({ kind: "Condition", label: (cd && cd.label) || c, sub: c, to: href("conditions", null, null, { c }) })),
  ];
}

function Palette({ data, onClose }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef(null);
  const all = useMemo(() => paletteItems(data), [data]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = all.filter((i) => { const t = `${i.label} ${i.sub} ${i.kind}`.toLowerCase(); return words.every((w) => t.includes(w)); }).slice(0, 50);
  useLayoutEffect(() => { input.current && input.current.focus(); }, []);
  useEffect(() => setAt(0), [q]);
  const go = (i) => { if (!i) return; onClose(); navigate(i.to); };
  const keys = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(a + 1, found.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); go(found[at]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };
  return html`<div class="ja-scrim" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="ja-palette" role="dialog" aria-modal="true" aria-label="Go to anything">
      <label class="ja-palette-field"><${Search} />
        <input ref=${input} role="combobox" aria-expanded="true" aria-controls="ja-palette-list" aria-label="Go to anything"
          aria-activedescendant=${found[at] ? `ja-pal-${at}` : undefined} placeholder="Use cases, goals, screens, objects, conditions"
          value=${q} onInput=${(e) => setQ(e.currentTarget.value)} onKeyDown=${keys} />
        <kbd class="ja-kbd">Esc</kbd>
      </label>
      <ul id="ja-palette-list" role="listbox" class="ja-palette-list">
        ${found.map((i, n) => html`<li id=${`ja-pal-${n}`} key=${i.to} role="option" aria-selected=${n === at} class=${n === at ? "is-at" : ""}
            onMouseMove=${() => setAt(n)} onClick=${() => go(i)}>
          <span class="ja-cap">${i.kind}</span><span class="ja-pal-label">${i.label}</span>${i.sub && i.sub !== i.label ? html`<span class="ja-muted">${i.sub}</span>` : null}
        </li>`)}
        ${found.length ? null : html`<li class="ja-muted ja-pal-none">Nothing matches.</li>`}
      </ul>
    </div>
  </div>`;
}

// ---- the shell

export function Shell({ children }) {
  const store = useStore();
  const route = useRoute();
  const { data, connected, served, error } = store.state;
  const [palette, setPalette] = useState(false);
  const head = useRef(null);

  useEffect(() => {
    const on = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); } };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
  // The rail sits just below the header, however tall the header wraps.
  useEffect(() => {
    if (!head.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty("--ja-head", `${head.current.offsetHeight}px`));
    ro.observe(head.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { document.title = `${projectName(data)} · Journeys`; }, [data]);

  return html`<div class="ja-app">
    <header class="ja-header" ref=${head}>
      <${Breadcrumb} data=${data} route=${route} />
      ${served ? html`<${Worker} worker=${data && data.worker} />` : null}
      <${Button} variant="quiet" class="ja-btn ja-btn-quiet ja-goto" onClick=${() => setPalette(true)} keys=${PALETTE_KEYS}><${Search} />Go to anything<//>
      <${ThemeToggle} />
    </header>
    ${served && !connected ? html`<div class="ja-banner ja-tone-stale" role="alert">Disconnected from serve; read-only until it is back. Retrying…</div>` : null}
    ${error && !data ? html`<div class="ja-banner ja-tone-open" role="alert">Could not load the model: ${error}</div>` : null}
    <div class="ja-body">
      <${Rail} data=${data} route=${route} />
      <main class="ja-main">${data ? children : html`<p class="ja-muted">Loading…</p>`}</main>
    </div>
    ${palette ? html`<${Palette} data=${data} onClose=${() => setPalette(false)} />` : null}
    <${Toasts} />
  </div>`;
}
