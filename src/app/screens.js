// The Screens lens (spec: "The explorer", "Screens / Screen"; "Unreached and uncaused"; "Previews and screen states").
// Two views of one list. States: the model, each screen's states and how many a scenario reaches. Previews: the
// drawing, which screens have a preview page, ranked to draw by how often the use cases that need them happen.
// The Screen page: its states as tiles with the scenarios that reach each; a state bound to an object state or a
// condition links to it; unreached, not drawn and draft states marked; an open screen question's tile carries Draft an
// extension (pick the use case), Not applicable, Mark as mode. Preview page, route and anchors sit in their own card.
import { html, useEffect, useMemo, useRef, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { QuestionContext } from "./question-card.js";
import { productQuestion } from "./coverage.js";
import { href } from "./router.js";
import { Button, Chip, EditField, Empty, ReasonForm, StatusWord, act, esc, saveAt, slugOf } from "./ui.js";
import { scenarioList } from "./scenario-list.js";
import { draftedDoc } from "./drafted.js";
import { DeleteButton } from "./authoring.js";
import { Surfaces, ScreenSettings, PreviewSettings } from "./model-parts.js";
import { statesDrawn, DEFAULT_VIEWPORT } from "./player.js";
import { screensOf as stepScreens } from "../product/scenarios.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const entries = (o) => Object.entries(isObj(o) ? o : {});
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SHOWN_DRAFTS = new Set(["ready", "stale"]);

// ---- how often a use case happens (as the old explorer's "screens to build")

const CADENCE_WEIGHT = { daily: 30, weekly: 4, monthly: 1, rarely: 0.25, unknown: 0.5 };
const PER_MONTH = { day: 30, week: 4, month: 1, year: 1 / 12 };
function monthly(f) {
  if (!isObj(f)) return 0;
  if (isObj(f.rate) && PER_MONTH[f.rate.per] && f.rate.times > 0) return f.rate.times * PER_MONTH[f.rate.per];
  return CADENCE_WEIGHT[f.cadence] || 0;
}
/** Occurrences per month: the sum of a trigger list's frequencies when each has one, else the use case's own. */
export function perMonth(u) {
  const ts = Array.isArray(u.trigger) ? u.trigger.filter(isObj) : [];
  if (ts.length && ts.every((t) => isObj(t.frequency))) return ts.reduce((n, t) => n + monthly(t.frequency), 0);
  return monthly(typeof u.frequency === "string" ? { cadence: u.frequency } : u.frequency);
}
const cadenceWord = (n) => (n >= 15 ? "daily" : n >= 2 ? "weekly" : n >= 0.5 ? "monthly" : n > 0 ? "rarely" : "frequency unknown");

// ---- facts about every screen

const defaultOf = (def) => (entries(def && def.states).find(([, v]) => isObj(v) && v.default) || [""])[0];

/**
 * Map(screen → { name, def, surface, status: missing | built | external, states: Map(key → { reached: [{ uc, title,
 * scenario, code }] }), useCases: Set, mainUseCases: Set, steps, score, rank, from: Set, to: Set, unreached: [keys] }).
 * Draft scenarios are left out: a state only a draft shows is not reached.
 */
export function screenFacts(data) {
  const p = data.project || {};
  const out = new Map();
  for (const [name, def] of entries(p.screens)) {
    const d = isObj(def) ? def : {};
    out.set(name, {
      name, def: d, surface: d.surface || null, status: d.external ? "external" : d.preview ? "built" : "missing",
      states: new Map(), useCases: new Set(), mainUseCases: new Set(), steps: 0, score: 0, rank: null, from: new Set(), to: new Set(), unreached: [],
    });
  }
  const fact = (sc) => out.get(sc);
  for (const u of data.useCases || []) {
    let list;
    try { list = scenarioList(data, u); } catch { continue; }
    const counted = new Set();
    for (const s of list) {
      if (s.draft) continue;
      let last = null;
      for (const { st } of s.steps) {
        for (const [sc, ss] of stepScreens(st)) {
          const f = fact(sc);
          if (last && last !== sc) { if (f) f.from.add(last); if (fact(last)) fact(last).to.add(sc); }
          last = sc;
          if (!f) continue;
          const key = ss || defaultOf(f.def);
          if (!f.states.has(key)) f.states.set(key, { reached: [] });
          const r = f.states.get(key).reached;
          if (!r.some((x) => x.uc === u.id && x.scenario === s.id)) r.push({ uc: u.id, title: u.title || u.id, scenario: s.id, code: s.code });
          if (!f.useCases.has(u.id)) { f.useCases.add(u.id); f.score += perMonth(u); }
          if (s.id === "main") f.mainUseCases.add(u.id);
          const k = `${u.id} ${st.id}`;
          if (!counted.has(k)) { counted.add(k); f.steps++; }
        }
      }
    }
  }
  for (const s of ((data.derived || {}).unreached || [])) {
    const i = s.lastIndexOf(":");
    const f = fact(s.slice(0, i));
    if (f) f.unreached.push(s.slice(i + 1));
  }
  [...out.values()].filter((f) => f.status === "missing" && f.useCases.size)
    .sort((a, b) => b.score - a.score || b.steps - a.steps || a.name.localeCompare(b.name))
    .forEach((f, i) => { f.rank = i + 1; });
  return out;
}

/** The states a screen declares as [key, def]; a screen with none has one default state, key "". */
const declaredStates = (def) => {
  const list = entries(def.states).map(([k, v]) => [k, isObj(v) ? v : {}]);
  return list.length ? list : [["", { label: "Default", default: true, implicit: true }]];
};
const stateLabel = (def, k) => { const v = isObj(def.states) && def.states[k]; return (isObj(v) && v.label) || k || "Default"; };
const surfaceLabel = (p, s) => (s ? ((isObj(p.surfaces) && isObj(p.surfaces[s]) && p.surfaces[s].label) || s) : "—");

/** Whether the screen has a preview page: a fact about the drawing, not about the product. */
function ScreenStatus({ status }) {
  if (status === "built") return html`<${Chip} tone="ok" title="The Walkthrough draws it from its preview page">Has preview<//>`;
  if (status === "external") return html`<${Chip} title="A page the product does not own: it needs no preview and is never unreached">External<//>`;
  return html`<${Chip} title="The Walkthrough shows a placeholder until it has a preview page">No preview<//>`;
}

/** A bound state's fact, as a link: the object state or condition this state is, seen on this screen. */
function BoundTo({ p, when }) {
  const m = /^object:([^:]+):(.+)$/.exec(when || "");
  if (m) {
    const o = isObj(p.objects) && isObj(p.objects[m[1]]) ? p.objects[m[1]] : {};
    const st = isObj(o.states) && isObj(o.states[m[2]]) ? o.states[m[2]].label : null;
    return html`<a class="ja-chip" href=${href("object", m[1])} title="This state is that object state, seen on this screen">${o.label || m[1]}: ${st || m[2]}</a>`;
  }
  const c = /^condition:([^=]+)(?:=(.+))?$/.exec(when || "");
  if (c) {
    const cd = isObj(p.conditions) && isObj(p.conditions[c[1]]) ? p.conditions[c[1]] : {};
    return html`<a class="ja-chip" href=${href("conditions", null, null, { c: c[1] })} title="This state is that condition, seen on this screen">${cd.label || c[1]}${c[2] ? ` = ${c[2]}` : ""}</a>`;
  }
  return html`<${Chip}>when ${when}<//>`;
}

// ---- the list

function AddScreen({ data, onDone }) {
  const store = useStore();
  const p = data.project || {};
  const surfaces = entries(p.surfaces);
  const [name, setName] = useState("");
  const [surface, setSurface] = useState(surfaces.length === 1 ? surfaces[0][0] : "");
  const file = data.sources.project;
  async function add() {
    const n = name.trim();
    if (!n) return;
    const value = surface ? { surface } : {};
    const r = await act(() => (isObj(p.screens)
      ? store.edit({ op: "add", file, path: `/screens/${esc(n)}`, value })
      : store.edit({ op: "add", file, path: "/screens", value: { [n]: value } })), `Added screen ${n}`, store.undo);
    if (r) { setName(""); onDone(); }
  }
  return html`<div class="ja-add-form" role="group" aria-label="New screen">
    <input autofocus class="ja-input" aria-label="New screen" placeholder="Screen name, as steps name it" value=${name}
      onInput=${(e) => setName(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); if (e.key === "Escape") onDone(); }} />
    ${surfaces.length ? html`<select class="ja-input" aria-label="Surface" value=${surface} onChange=${(e) => setSurface(e.currentTarget.value)}>
      <option value="">No surface</option>${surfaces.map(([k, s]) => html`<option key=${k} value=${k}>${(isObj(s) && s.label) || k}</option>`)}
    </select>` : null}
    <${Button} variant="primary" onClick=${add} disabled=${!name.trim()}>Add screen<//>
    <${Button} variant="quiet" onClick=${onDone}>Cancel<//>
    <span class="ja-saves">Saves to .journeys/${file}</span>
  </div>`;
}

export function ScreensList() {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const facts = useMemo(() => screenFacts(data), [data]);
  const [view, setView] = useState(() => { try { return localStorage.getItem("journeys.screens.view") || "states"; } catch { return "states"; } });
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const choose = (v) => { setView(v); setFilter("all"); try { localStorage.setItem("journeys.screens.view", v); } catch { /* none */ } };
  const all = [...facts.values()];
  const ucTitle = (id) => ((data.useCases || []).find((u) => u.id === id) || {}).title || id;
  const unreachedN = all.reduce((n, f) => n + f.unreached.length, 0);
  const bySurface = [...new Set(all.map((f) => f.surface).filter(Boolean))];
  // States: the model. Screens with unreached states first, then by name.
  const byStates = [...all].sort((a, b) => (b.unreached.length > 0) - (a.unreached.length > 0) || a.name.localeCompare(b.name));
  // Previews: the drawing. Screens to draw first, ranked by how often the use cases that need them happen.
  const order = (f) => (f.status === "missing" ? (f.rank ? 0 : 1) : 2);
  const byPreview = [...all].sort((a, b) => order(a) - order(b) || (a.rank || 0) - (b.rank || 0) || b.useCases.size - a.useCases.size || a.name.localeCompare(b.name));
  const noPreview = byPreview.filter((f) => f.status === "missing");
  const withUnreached = byStates.filter((f) => f.unreached.length);
  // The Unreached states filter shows the screens that have one, but counts the states, as the header does.
  const filters = view === "previews"
    ? [["all", "All", byPreview], ["missing", "No preview", noPreview]]
    : [["all", "All", byStates], ["unreached", "Unreached states", withUnreached, unreachedN],
      ...bySurface.map((sf) => [`surface:${sf}`, surfaceLabel(p, sf), byStates.filter((f) => f.surface === sf)])];
  const shown = (filters.find(([k]) => k === filter) || filters[0])[2];
  const users = (f) => { const us = [...f.useCases]; return us.length === 0 ? html`<span class="ja-muted">no use case</span>` : us.length === 1 ? ucTitle(us[0]) : plural(us.length, "use case"); };
  const open = (f) => (e) => { if (!e.target.closest("a,button")) location.hash = href("screen", f.name); };
  const name = (f) => html`<th scope="row"><a class="ja-uc-link" href=${href("screen", f.name)}>${f.name}</a></th>`;

  const statesTable = html`<table class="ja-table">
    <thead><tr><th scope="col">Screen</th><th scope="col">Surface</th><th scope="col">States</th><th scope="col">Used by</th></tr></thead>
    <tbody>${shown.map((f) => {
      const ds = declaredStates(f.def);
      const states = ds.filter(([, v]) => v.ask !== false);
      const modes = ds.length - states.length;
      const bound = states.filter(([, v]) => v.when).length;
      const reached = states.filter(([k]) => f.states.has(k)).length;
      return html`<tr key=${f.name} data-screen=${f.name} onClick=${open(f)}>
        ${name(f)}
        <td>${surfaceLabel(p, f.surface)}</td>
        <td>${f.status === "external" ? html`<span class="ja-muted">outside the product</span>`
          : html`${reached} of ${states.length} reached${f.unreached.length ? html` <span class="ja-open-text">· ${f.unreached.length} unreached</span>` : null}${bound ? html` <span class="ja-muted">· ${bound} from objects or conditions</span>` : null}${modes ? html` <span class="ja-muted">· ${plural(modes, "mode")}</span>` : null}`}</td>
        <td>${users(f)}</td>
      </tr>`;
    })}</tbody>
  </table>`;
  const previewsTable = html`<table class="ja-table">
    <thead><tr><th scope="col">Screen</th><th scope="col">Preview</th><th scope="col">Used by</th><th scope="col">Draw next</th></tr></thead>
    <tbody>${shown.map((f) => html`<tr key=${f.name} data-screen=${f.name} onClick=${open(f)}>
      ${name(f)}
      <td><${ScreenStatus} status=${f.status} /></td>
      <td>${users(f)}</td>
      <td>${f.rank ? `${f.rank} · ${cadenceWord(f.score / Math.max(1, f.useCases.size))}` : "—"}</td>
    </tr>`)}</tbody>
  </table>`;

  return html`<section class="ja-scr">
    <div class="ja-lens-head">
      <div>
        <h1 class="ja-h1">Screens</h1>
        <p class="ja-lede">${view === "previews"
          ? `${plural(noPreview.length, "screen")} without a preview page. A preview only changes how the Walkthrough draws a screen, not what the model asks. Ranked by how often the use cases that need them happen.`
          : `${plural(all.length, "screen")} · ${plural(unreachedN, "state")} no scenario reaches. A state can be its own (empty, error) or an object state or condition seen on this screen.`}</p>
      </div>
      ${store.state.writable && !adding ? html`<${Button} onClick=${() => setAdding(true)}>+ Screen<//>` : null}
    </div>
    ${adding ? html`<${AddScreen} data=${data} onDone=${() => setAdding(false)} />` : null}
    <div class="ja-row ja-wrap ja-filters" role="group" aria-label="Screens view">
      ${[["states", "States"], ["previews", "Previews"]].map(([k, label]) => html`<button key=${k} type="button" class=${`ja-btn ${view === k ? "ja-btn-primary" : "ja-btn-plain"}`}
        aria-pressed=${view === k} onClick=${() => choose(k)}>${label}</button>`)}
    </div>
    <div class="ja-row ja-wrap ja-filters" role="group" aria-label="Filter screens">
      ${filters.map(([k, label, rows, n = rows.length]) => html`<button key=${k} type="button" class=${`ja-btn ${filter === k ? "ja-btn-primary" : "ja-btn-plain"}`}
        aria-pressed=${filter === k} onClick=${() => setFilter(k)}>${label} ${n}</button>`)}
    </div>
    ${shown.length ? html`<div class="ja-table-wrap">${view === "previews" ? previewsTable : statesTable}</div>` : all.length ? html`<${Empty} title="No screen here">Choose another filter.<//>`
      : html`<${Empty} title="No screens yet">A screen is a place in the product where steps happen. Add one, then set it on a step in a use case's Definition. Screens turn on the questions about what each screen shows.<//>`}
    <${Surfaces} data=${data} />
  </section>`;
}

// ---- the Screen page

/** The surface a screen is on, with the viewport of the surface it is framed as (watch → phone) when it has none. */
function surfaceFor(p, def) {
  const all = isObj(p.surfaces) ? p.surfaces : {};
  const s = isObj(def) && isObj(all[def.surface]) ? all[def.surface] : null;
  if (!s) return null;
  const frame = s.frame && isObj(all[s.frame]) ? all[s.frame] : null;
  return !isObj(s.viewport) && frame ? { ...s, viewport: frame.viewport } : s;
}

/** A small live preview of one state: the preview page, sent that state; it answers with the states it draws. */
function Thumb({ url, screen, state, onStates, surface }) {
  const frame = useRef(null);
  useEffect(() => {
    const on = (e) => {
      if (!frame.current || e.source !== frame.current.contentWindow || !isObj(e.data)) return;
      if (e.data.type === "journeys:states" && Array.isArray(e.data.states)) onStates(e.data.states.map(String));
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);
  const send = () => {
    const theme = isObj(surface) && surface.colorScheme === "dark" ? "dark" : "light";
    try { frame.current.contentWindow.postMessage({ type: "journeys:step", screen, screenState: state || null, step: null, stepId: null, state: {}, chrome: { keyboard: 0, theme } }, "*"); } catch { /* gone */ }
  };
  // The screen's surface size (a desk screen is wide), scaled to fit the tile.
  const vp = isObj(surface) && isObj(surface.viewport) && surface.viewport.width > 0 && surface.viewport.height > 0 ? surface.viewport : DEFAULT_VIEWPORT;
  const { width, height } = vp;
  const scale = Math.min(200 / height, 240 / width);
  return html`<div class="ja-mini ja-mini-live" style=${`--w:${width * scale}px`}>
    <iframe ref=${frame} src=${url} title=${`Preview of ${screen}: ${state || "default"}`} tabindex="-1" aria-hidden="true" onLoad=${send}
      style=${`width:${width}px;height:${height}px;transform:scale(${scale})`}></iframe>
  </div>`;
}

const scenarioLink = (r) => href("uc", r.uc, "walkthrough", r.scenario === "main" ? null : { s: r.scenario });

/** A state's actions when no scenario shows it: draft an extension, decide, mark as mode, remove. */
function StateActions({ data, screen, k, v, question, useCases }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "draft" | "na"
  const [uc, setUc] = useState(useCases.length === 1 ? useCases[0].id : "");
  const [refused, setRefused] = useState(null);
  const file = data.sources.project;
  const base = `/screens/${esc(screen)}/states/${esc(k)}`;
  const label = stateLabel({ states: { [k]: v } }, k);
  const key = `screen:${screen}:${k}`;
  const askDraft = () => act(() => store.request("create", { kind: "draft-extension", scope: { useCase: uc, screen, state: k, candidates: [key] },
    text: `Draft an extension in ${uc} that shows ${screen}: ${label}.` }), "Sent to Claude").then((r) => r && setMode(null));
  const decideNa = (reason) => act(() => store.decide({ key, decision: "not-applicable", reason }), "Decided: not applicable", store.undo)
    .then((r) => r && setMode(null));
  const markMode = () => act(() => store.edit("ask" in v ? { op: "replace", file, path: `${base}/ask`, base: v.ask, value: false } : { op: "add", file, path: `${base}/ask`, value: false }),
    "Marked as a mode", store.undo);
  async function remove() {
    setRefused(null);
    try {
      const r = await store.edit({ op: "remove", file, path: base, base: v });
      if (r.ok) act(async () => r, `Removed state ${label}`, store.undo);
      else setRefused(r.refused ? r.refused.join("; ") : r.error || "it changed since");
    } catch (e) { setRefused(e.message); }
  }
  if (!store.state.writable) return null;
  return html`<div class="ja-tile-actions">
    ${!mode ? html`<div class="ja-row ja-wrap">
      <${Button} variant="claude" onClick=${() => setMode("draft")}>Draft an extension in…<//>
      ${question === "open" ? html`<${Button} onClick=${() => setMode("na")}>Not applicable…<//>` : null}
      <${Button} onClick=${markMode}>Mark as mode<//>
      ${question ? null : html`<${Button} variant="quiet" onClick=${remove}>Remove the state<//>`}
    </div>` : null}
    ${mode === "draft" ? html`<div class="ja-lane-form">
      <select class="ja-input" aria-label="The use case to draft it in" value=${uc} onChange=${(e) => setUc(e.currentTarget.value)}>
        <option value="">Pick the use case…</option>
        ${useCases.map((u) => html`<option key=${u.id} value=${u.id}>${u.title || u.id}</option>`)}
      </select>
      <div class="ja-row"><${Button} variant="claude" disabled=${!uc} onClick=${askDraft}>Ask Claude to draft it<//><${Button} variant="quiet" onClick=${() => setMode(null)}>Cancel<//></div>
    </div>` : null}
    ${mode === "na" ? html`<${ReasonForm} saves=${`Decided once for this screen, in .journeys/${file}`} onSave=${decideNa} onCancel=${() => setMode(null)} />` : null}
    ${refused ? html`<div class="ja-error" role="alert">Not removed: ${refused}
      <${Button} variant="claude" onClick=${() => act(() => store.request("create", { kind: "remove", scope: { screen, state: k },
        text: `Remove the state ${label} of ${screen} and update what refers to it.` }), "Sent to Claude")}>Ask Claude to remove it<//></div>` : null}
  </div>`;
}

function StateTile({ data, screen, def, k, v, fact, drawn, url, onStates, users }) {
  const store = useStore();
  const p = data.project || {};
  const file = data.sources.project;
  const reached = (fact.states.get(k) || { reached: [] }).reached;
  const unreached = fact.unreached.includes(k);
  const sq = ((data.derived || {}).screenQuestions || {})[`screen:${screen}:${k}`];
  const decision = sq && isObj(p.decisions) && isObj(p.decisions[`screen:${screen}:${k}`]) ? p.decisions[`screen:${screen}:${k}`] : null;
  const notDrawn = Array.isArray(drawn) && k && !drawn.includes(k);
  const open = sq === "open";
  const byUc = new Map();
  for (const r of reached) { if (!byUc.has(r.uc)) byUc.set(r.uc, []); byUc.get(r.uc).push(r); }
  return html`<div class=${`ja-tile${open ? " is-open" : unreached ? " is-unreached" : ""}`} data-state=${k}>
    ${url ? html`<${Thumb} url=${url} screen=${screen} state=${k} onStates=${onStates} surface=${surfaceFor(p, def)} />`
      : html`<div class="ja-mini"><span class="ja-mini-word">${fact.status === "external" ? "Outside the product" : "No preview yet"}</span></div>`}
    <div class="ja-tile-name">
      ${v.implicit ? html`<strong>Default</strong>` : html`<${EditField} value=${v.label} file=${file} path=${`/screens/${esc(screen)}/states/${esc(k)}/label`}
        label=${`State ${k} label`} onSave=${saveAt(store, file, `/screens/${esc(screen)}/states/${esc(k)}/label`)} placeholder=${k} />`}
      ${v.default ? html`<span class="ja-muted"> · default</span>` : null}
    </div>
    <div class="ja-row ja-wrap ja-tile-chips">
      ${k && !v.implicit ? html`<code class="ja-key">${k}</code>` : null}
      ${v.ask === false ? html`<${Chip} title="A mode of the screen, not a question">Mode<//>` : null}
      ${v.when ? html`<${BoundTo} p=${p} when=${v.when} />` : null}
      ${unreached ? html`<${Chip} tone="open">Unreached<//>` : null}
      ${notDrawn ? html`<${Chip} tone="stale" title="The preview says it does not draw this state">Not drawn<//>` : null}
      ${sq && sq !== "open" ? html`<${StatusWord} status=${sq} />` : null}
    </div>
    ${reached.length ? html`<p class="ja-tile-reach">Reached by ${[...byUc].map(([uc, rs], i) => html`${i ? "; " : ""}<span key=${uc}>${rs[0].title} ${rs.map((r, j) => html`${j ? ", " : ""}<a href=${scenarioLink(r)}>${r.code === "Main" ? "main" : r.code}</a>`)}</span>`)}</p>`
      : open && v.ask !== false && !v.when ? html`<div class="ja-tile-q"><${QuestionContext} data=${data} uc=${null} c=${{ key: `screen:${screen}:${k}`, kind: "screen", question: productQuestion(p, `screen:${screen}:${k}`) }} showWhy=${false} />
        <p class="ja-muted">Asked once for this screen, not in each of its ${plural(fact.mainUseCases.size, "use case")}.</p></div>`
      : html`<p class=${open || unreached ? "ja-tile-reach ja-open-text" : "ja-tile-reach ja-muted"}>${v.ask === false ? "A mode: not a question, so no scenario needs to show it." : v.when ? "No scenario shows it. The model asks about it as that fact's question, in the use cases that hold it." : "No scenario shows it."}${open ? html` <strong>· open screen question</strong>. Asked once for this screen, not in each of its ${plural(fact.mainUseCases.size, "use case")}.` : ""}</p>`}
    ${decision ? html`<p class="ja-muted">${decision.reason ? `“${decision.reason}”` : "Decided once for this screen."}
      ${store.state.writable ? html` <${Button} variant="quiet" onClick=${() => act(() => store.decide({ key: `screen:${screen}:${k}`, decision: null }), "Reopened", store.undo)}>Reopen<//>` : null}</p>` : null}
    ${(open || (unreached && !sq)) && v.ask !== false && !v.implicit ? html`<${StateActions} data=${data} screen=${screen} k=${k} v=${v} question=${sq} useCases=${users} />` : null}
  </div>`;
}

function DraftTile({ k, v, draft }) {
  return html`<div class="ja-tile is-draft" data-state=${k} data-draft=${draft.id}>
    <div class="ja-mini"><span class="ja-mini-word">Not drawn yet</span></div>
    <div class="ja-tile-name"><strong>${(isObj(v) && v.label) || k}</strong> <span class="ja-claude-text">· Claude's draft</span></div>
    <p class="ja-tile-reach ja-claude-text">Added by the draft ${draft.summary || draft.id}${draft.state === "stale" ? " (stale)" : ""}. Not in the spec until you accept it.</p>
    <a href=${href("inbox")}>Review it in the Inbox →</a>
  </div>`;
}

function AddState({ data, screen, def }) {
  const store = useStore();
  const [label, setLabel] = useState("");
  const file = data.sources.project;
  const k = slugOf(label);
  const taken = isObj(def.states) && k in def.states;
  async function add() {
    if (!k || taken) return;
    const op = isObj(def.states)
      ? { op: "add", file, path: `/screens/${esc(screen)}/states/${esc(k)}`, value: { label: label.trim() } }
      // The first state written: the screen's one default state is written beside it, so it keeps its default.
      : { op: "add", file, path: `/screens/${esc(screen)}/states`, value: { default: { label: "Default", default: true }, [k]: { label: label.trim() } } };
    if (await act(() => store.edit(op), `Added state ${label.trim()}`, store.undo)) setLabel("");
  }
  if (!store.state.writable) return null;
  return html`<div class="ja-add-form">
    <input class="ja-input" aria-label="New state" placeholder="A state this screen can show" value=${label}
      onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); }} />
    <${Button} onClick=${add} disabled=${!k || taken}>Add state<//>
    ${taken ? html`<span class="ja-warn">${k} is already a state</span>` : html`<span class="ja-saves">Saves to .journeys/${file}</span>`}
  </div>`;
}

export function ScreenPage({ route }) {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const name = route.id;
  const def = isObj(p.screens) && isObj(p.screens[name]) ? p.screens[name] : null;
  const facts = useMemo(() => screenFacts(data), [data]);
  const [drawn, setDrawn] = useState(() => (def ? statesDrawn(p.screens, store.base, name) : null));
  const url = useMemo(() => { try { return def && def.preview ? new URL(def.preview, store.base).href : null; } catch { return null; } }, [def && def.preview, store.base]);
  if (!def) return html`<section><h1 class="ja-h1">${name}</h1><${Empty} title="No such screen">No screen named “${name}” is declared in project.json. <a href=${href("screens")}>All screens</a><//></section>`;
  const fact = facts.get(name);
  const states = declaredStates(def);
  const modeN = states.filter(([, v]) => v.ask === false).length;
  const drafts = [];
  for (const d of data.drafts || []) {
    if (!SHOWN_DRAFTS.has(d.state)) continue;
    const doc = draftedDoc(p, data.sources.project, d);
    const after = isObj(doc) && isObj(doc.screens) && isObj(doc.screens[name]) ? doc.screens[name].states : null;
    for (const [k, v] of entries(after)) if (!(isObj(def.states) && k in def.states)) drafts.push({ k, v, draft: d });
  }
  const users = (data.useCases || []).filter((u) => fact.mainUseCases.has(u.id) || fact.useCases.has(u.id));
  const byUc = new Map();
  for (const st of fact.states.values()) for (const r of st.reached) { if (!byUc.has(r.uc)) byUc.set(r.uc, new Map()); byUc.get(r.uc).set(r.scenario, r); }
  const objects = new Map();
  for (const [, v] of states) { const m = /^object:([^:]+):(.+)$/.exec(v.when || ""); if (m) { if (!objects.has(m[1])) objects.set(m[1], []); objects.get(m[1]).push(m[2]); } }
  const title = (sc) => html`<a href=${href("screen", sc)}>${sc}</a>`;
  const join = (xs) => xs.map((x, i) => html`${i ? " · " : ""}${title(x)}`);

  return html`<section class="ja-scr">
    <div class="ja-row ja-wrap ja-scr-title"><h1 class="ja-h1">${name}</h1><${ScreenStatus} status=${fact.status} />${fact.surface ? html`<${Chip}>${surfaceLabel(p, fact.surface)}<//>` : null}
      ${def.kind ? html`<${Chip} title="A gate the user can back out of">${def.kind}<//>` : null}
      <span class="ja-grow"></span>
      <${DeleteButton} path=${`/screens/${esc(name)}`} base=${def} name="Delete this screen" done=${`Deleted the screen "${name}"`}
        after=${() => { location.hash = href("screens"); }}>Delete screen<//></div>
    <p class="ja-lede">${def.description ? `${def.description} ` : ""}${plural(states.length, "state")}${modeN ? `, ${modeN} of them ${modeN === 1 ? "a mode" : "modes"}` : ""}${drafts.length ? `, plus ${drafts.length} in a Claude draft` : ""} · ${fact.unreached.length} reached by no scenario.</p>
    <div class="ja-scr-cols">
      <section class="ja-scr-states" aria-labelledby="ja-scr-states-h">
        <h2 id="ja-scr-states-h" class="ja-h2">States</h2>
        <div class="ja-tiles">
          ${states.map(([k, v]) => html`<${StateTile} key=${k} data=${data} screen=${name} def=${def} k=${k} v=${v} fact=${fact} drawn=${drawn} url=${url} onStates=${setDrawn} users=${users} />`)}
          ${drafts.map((x) => html`<${DraftTile} key=${`${x.draft.id}:${x.k}`} ...${x} />`)}
        </div>
        <${AddState} data=${data} screen=${name} def=${def} />
      </section>
      <aside class="ja-scr-side">
        <${ScreenSettings} data=${data} name=${name} def=${def} />
        <section class="ja-side-card" aria-labelledby="ja-scr-nav-h"><details class="ja-side-fold" open>
          <summary class="ja-side-sum"><h2 id="ja-scr-nav-h" class="ja-h3">Navigation</h2></summary><div class="ja-side-scroll">
          <div class="ja-cap">Comes from</div><p>${fact.from.size ? join([...fact.from]) : html`<span class="ja-muted">Where the use cases start</span>`}</p>
          <div class="ja-cap">Goes to</div><p>${fact.to.size ? join([...fact.to]) : html`<span class="ja-muted">Where the use cases end</span>`}</p>
        </div></details></section>
        <section class="ja-side-card" aria-labelledby="ja-scr-scn-h"><details class="ja-side-fold" open>
          <summary class="ja-side-sum"><h2 id="ja-scr-scn-h" class="ja-h3">Scenarios through it</h2></summary><div class="ja-side-scroll">
          ${byUc.size ? html`<ul class="ja-plain-list">${[...byUc].map(([uc, m]) => html`<li key=${uc}><a href=${href("uc", uc, "map")}>${((data.useCases || []).find((u) => u.id === uc) || {}).title || uc}</a>:
            ${[...m.values()].map((r, i) => html`${i ? ", " : " "}<a href=${scenarioLink(r)}>${r.code === "Main" ? "main" : r.code}</a>`)}</li>`)}</ul>`
            : html`<p class="ja-muted">No scenario shows this screen.</p>`}
          <p class="ja-muted">${plural([...byUc.values()].reduce((n, m) => n + m.size, 0), "scenario")}</p>
        </div></details></section>
        ${objects.size ? html`<section class="ja-side-card" aria-labelledby="ja-scr-obj-h"><details class="ja-side-fold" open>
          <summary class="ja-side-sum"><h2 id="ja-scr-obj-h" class="ja-h3">Objects shown</h2></summary><div class="ja-side-scroll">
          <p>${[...objects].map(([o, ss], i) => html`${i ? " · " : ""}<a href=${href("object", o)}>${(isObj(p.objects) && isObj(p.objects[o]) && p.objects[o].label) || o}</a> (${ss.join(", ")})`)}</p>
        </div></details></section>` : null}
        <${PreviewSettings} data=${data} name=${name} def=${def} />
      </aside>
    </div>
  </section>`;
}
