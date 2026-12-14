// The Objects lens (spec: "The explorer", "Objects / Object"; "Unreached and uncaused"): the list with states,
// transitions and the uncaused count, and the Object page: the lifecycle as lanes, one per state, each with the
// transitions out of it and, for each, the steps that take it or its cause. Uncaused ones carry their Inbox actions:
// Propose a use case, Set its cause, Remove. States are added and labels edited in place.
import { html, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href } from "./router.js";
import { Button, Chip, EditField, Empty, act, esc, saveAt, slugOf } from "./ui.js";
import { numbers } from "./numbers.js";
import { DeleteButton } from "./authoring.js";
import { createModel, normState, objType, causesOf } from "../product/model.js";
import { scenarios, walk } from "../product/scenarios.js";
import { productExtensionsFor } from "../product/reach.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const entries = (o) => Object.entries(isObj(o) ? o : {});
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const CAUSE_WORD = { actor: "a step", timer: "a timer", external: "an outside system", derived: "another fact" };

/** The transitions every scenario takes and the states each object is held in: { taken: [[type, from, to, uc, step, scenario]], held: Map(type → Set), touches: Map(type → Set(uc)) }. */
export function walkAll(data) {
  const p = data.project || {};
  let m;
  try { m = createModel(p, data.useCases || []); } catch { return { taken: [], held: new Map(), touches: new Map(), model: null }; }
  const taken = [], held = new Map(), touches = new Map();
  const note = (map, k, v) => { if (!map.has(k)) map.set(k, new Set()); map.get(k).add(v); };
  for (const u of m.ucs.values()) {
    for (const k of Object.keys((u.start || {}).objects || {})) { note(touches, objType(k), u.id); note(held, objType(k), normState(u.start.objects[k])); }
    let list;
    try { list = scenarios(u, { productExtensions: productExtensionsFor(m, u) }); } catch { continue; }
    for (const s of list) {
      try {
        walk(m, u, s.steps, (st, inst, f, to) => {
          const o = objType(inst);
          taken.push([o, f, to, u.id, st.id, s.id]);
          note(touches, o, u.id);
          if (f !== undefined) note(held, o, f);
          note(held, o, to);
        });
      } catch { /* a scenario the walk cannot follow */ }
    }
  }
  return { taken, held, touches, model: m };
}

/** The walked transitions that are this declared transition (as reach.js matches them). */
const takes = (tr, o) => ([oo, f, to]) => {
  const f0 = normState(tr.from), t0 = normState(tr.to);
  return oo === o && to === t0 && (f === f0 || (f0 === "*" && f !== undefined && f !== "none" && !(tr.except || []).includes(f)));
};

const stateName = (obj, s) => (s === "none" ? "None" : s === "*" ? "Any state" : (isObj(obj.states) && isObj(obj.states[s]) && obj.states[s].label) || s);
const uncausedSet = (data) => new Set(((data.derived || {}).uncaused) || []);

// ---- the list

function AddObject({ data, onDone }) {
  const store = useStore();
  const p = data.project || {};
  const [label, setLabel] = useState("");
  const file = data.sources.project;
  const id = slugOf(label);
  const taken = isObj(p.objects) && id in p.objects;
  async function add() {
    if (!id || taken) return;
    const value = { label: label.trim(), states: {}, transitions: [] };
    const r = await act(() => store.edit(isObj(p.objects) ? { op: "add", file, path: `/objects/${esc(id)}`, value } : { op: "add", file, path: "/objects", value: { [id]: value } }),
      `Added object ${label.trim()}`, store.undo);
    if (r) { setLabel(""); onDone(); }
  }
  return html`<div class="ja-add-form" role="group" aria-label="New object">
    <input autofocus class="ja-input" aria-label="New object" placeholder="A thing the product keeps track of" value=${label}
      onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); if (e.key === "Escape") onDone(); }} />
    <${Button} variant="primary" onClick=${add} disabled=${!id || taken}>Add object<//>
    <${Button} variant="quiet" onClick=${onDone}>Cancel<//>
    ${taken ? html`<span class="ja-warn">${id} already exists</span>` : html`<span class="ja-saves">Saves to .journeys/${file}</span>`}
  </div>`;
}

export function ObjectsList() {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const w = useMemo(() => walkAll(data), [data]);
  const un = uncausedSet(data);
  const [adding, setAdding] = useState(false);
  const rows = entries(p.objects).map(([o, obj0]) => {
    const obj = isObj(obj0) ? obj0 : {};
    const trs = Array.isArray(obj.transitions) ? obj.transitions.filter(isObj) : [];
    const n = trs.filter((tr) => un.has(`${o}:${normState(tr.from)}>${normState(tr.to)}`)).length;
    return { o, obj, trs, uncaused: n, useCases: (w.touches.get(o) || new Set()).size };
  });
  const findObjects = () => act(() => store.request("create", { kind: "draft-layer", scope: { layer: "objects" },
    text: "Find the objects the use cases keep track of (nouns named in several use cases), with their states and transitions." }), "Sent to Claude");
  return html`<section class="ja-obj">
    <div class="ja-lens-head">
      <div>
        <h1 class="ja-h1">Objects</h1>
        <p class="ja-lede">The things the product keeps track of, with the states they move through. A transition no use case takes is behaviour nobody has described yet.</p>
      </div>
      ${store.state.writable && !adding ? html`<div class="ja-row ja-wrap"><${Button} onClick=${() => setAdding(true)}>+ Object<//>
        <${Button} variant="claude" onClick=${findObjects}>Find objects in the use cases<//></div>` : null}
    </div>
    ${adding ? html`<${AddObject} data=${data} onDone=${() => setAdding(false)} />` : null}
    ${rows.length ? html`<div class="ja-table-wrap"><table class="ja-table">
      <thead><tr><th scope="col">Object</th><th scope="col">States</th><th scope="col">Transitions</th><th scope="col">Use cases</th></tr></thead>
      <tbody>${rows.map((r) => html`<tr key=${r.o} data-object=${r.o} onClick=${(e) => { if (!e.target.closest("a,button")) location.hash = href("object", r.o); }}>
        <th scope="row"><a class="ja-uc-link" href=${href("object", r.o)}>${r.obj.label || r.o}</a>
          ${r.obj.mode ? html` <${Chip} title="Its states are modes the product is in">Mode<//>` : null}
          ${r.obj.description ? html`<div class="ja-muted ja-sub">${r.obj.description}</div>` : null}</th>
        <td>${entries(r.obj.states).map(([s]) => stateName(r.obj, s)).join(", ") || html`<span class="ja-muted">none yet</span>`}</td>
        <td>${r.trs.length}${r.uncaused ? html` · <span class="ja-open-text">${r.uncaused} uncaused</span>` : null}</td>
        <td>${r.useCases}</td>
      </tr>`)}</tbody>
    </table></div>` : html`<${Empty} title="No objects yet">An object is a thing the product keeps track of, with the states it can be in: a list that is active or archived. Objects turn on the questions about what happens when one changes under a use case.<//>`}
  </section>`;
}

// ---- the Object page

/** Set its cause: timer, outside system, or another fact (derived, with the fact it follows). */
function CauseForm({ onSave, onCancel }) {
  const [cause, setCause] = useState("timer");
  const [on, setOn] = useState("");
  return html`<div class="ja-lane-form">
    <select class="ja-input" aria-label="Cause" value=${cause} onChange=${(e) => setCause(e.currentTarget.value)}>
      <option value="timer">A timer (time passing, a deadline)</option>
      <option value="external">An outside system</option>
      <option value="derived">Another fact (derived)</option>
    </select>
    ${cause === "derived" ? html`<input class="ja-input" aria-label="The fact it follows" placeholder="object:draft:accepted" value=${on} onInput=${(e) => setOn(e.currentTarget.value)} />` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${cause === "derived" && !on.trim()} onClick=${() => onSave(cause, on.trim())}>Save cause<//>
      <${Button} variant="quiet" onClick=${onCancel}>Cancel<//></div>
  </div>`;
}

function Transition({ data, o, obj, tr, index, w, held }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "cause"
  const file = data.sources.project;
  const f = normState(tr.from), to = normState(tr.to);
  const un = uncausedSet(data).has(`${o}:${f}>${to}`);
  const causes = [...causesOf(tr)];
  const nonActor = causes.some((c) => c !== "actor");
  const by = w.taken.filter(takes(tr, o));
  const byUc = new Map();
  for (const [, , , uc, step] of by) { if (!byUc.has(uc)) byUc.set(uc, new Set()); byUc.get(uc).add(step); }
  const trs = obj.transitions;
  const path = `/objects/${esc(o)}/transitions`;
  const words = `${stateName(obj, f)} → ${stateName(obj, to)}`;
  // Transitions have no id to address: the list is replaced whole, with the list as it was as the base.
  const replaceList = (next, done) => act(() => store.edit({ op: "replace", file, path, base: trs, value: next }), done, store.undo);
  const setCause = (cause, on) => replaceList(trs.map((x, i) => (i === index ? { ...x, cause, ...(cause === "derived" ? { on } : {}) } : x)),
    `Saved: caused by ${cause === "derived" ? `another fact (${on})` : CAUSE_WORD[cause]}`).then((r) => r && setMode(null));
  const remove = () => replaceList(trs.filter((_, i) => i !== index), `Removed ${words}`);
  const propose = () => act(() => store.request("create", { kind: "new-use-case", scope: { transition: `${o}:${f}:${to}` },
    text: `Propose a use case that takes ${obj.label || o} from ${f} to ${to}.` }), "Sent to Claude");
  const ucTitle = (id) => ((data.useCases || []).find((u) => u.id === id) || {}).title || id;
  const stepWords = (uc, ids) => {
    const u = w.model && w.model.ucs.get(uc);
    const nums = u ? numbers(u) : null;
    const ns = [...ids].map((id) => (nums && nums.step.get(String(id))) || id);
    return `${ns.length === 1 ? "step" : "steps"} ${ns.join(", ")}`;
  };
  const neverAsked = nonActor && f !== "none" && f !== "*" && !held.has(f);
  return html`<li class=${`ja-trans${un ? " is-open" : ""}`} data-transition=${`${f}>${to}`}>
    <div class="ja-trans-head">
      <span class="ja-trans-to">→ ${to === "none" ? "gone (destroyed)" : stateName(obj, to)}</span>
      ${f === to ? html`<span class="ja-muted">changes it, not its state (asks “changes it again”)</span>` : null}
      ${causes.filter((c) => c !== "actor").map((c) => html`<${Chip} key=${c}>${c === "derived" ? `derived${tr.on ? ` on ${tr.on}` : ""}` : c === "external" ? "outside system" : c}<//>`)}
      ${un ? html`<${Chip} tone="open">Uncaused<//>` : null}
      ${neverAsked ? html`<${Chip} title="No use case ever holds the state it leaves">never asked<//>` : null}
    </div>
    ${byUc.size ? html`<div class="ja-trans-by">Taken by ${[...byUc].map(([uc, ids], i) => html`${i ? "; " : ""}<a href=${href("uc", uc, "map")}>${ucTitle(uc)}</a> ${stepWords(uc, ids)}`)}</div>`
      : un ? html`<div class="ja-trans-by ja-open-text">No scenario takes it. The app allows it, so somebody will: it needs a use case, an extension, a cause, or a rule that forbids it.</div>`
      : nonActor ? html`<div class="ja-trans-by ja-muted">Caused by ${causes.filter((c) => c !== "actor").map((c) => CAUSE_WORD[c]).join(" or ")}; no step takes it.</div>` : null}
    ${un && store.state.writable ? html`<div class="ja-row ja-wrap">
      <${Button} variant="claude" onClick=${propose}>Propose a use case<//>
      ${mode !== "cause" ? html`<${Button} onClick=${() => setMode("cause")}>Set its cause…<//>` : null}
      <${Button} variant="quiet" onClick=${remove}>Remove the transition<//>
    </div>` : null}
    ${mode === "cause" ? html`<${CauseForm} onSave=${setCause} onCancel=${() => setMode(null)} />` : null}
  </li>`;
}

function AddObjectState({ data, o, obj }) {
  const store = useStore();
  const [label, setLabel] = useState("");
  const file = data.sources.project;
  const k = slugOf(label);
  const taken = (isObj(obj.states) && k in obj.states) || k === "none";
  async function add() {
    if (!k || taken) return;
    const op = isObj(obj.states) ? { op: "add", file, path: `/objects/${esc(o)}/states/${esc(k)}`, value: { label: label.trim() } }
      : { op: "add", file, path: `/objects/${esc(o)}/states`, value: { [k]: { label: label.trim() } } };
    if (await act(() => store.edit(op), `Added state ${label.trim()}`, store.undo)) setLabel("");
  }
  if (!store.state.writable) return null;
  return html`<div class="ja-add-form">
    <input class="ja-input" aria-label="New state" placeholder="A state it can be in" value=${label}
      onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); }} />
    <${Button} onClick=${add} disabled=${!k || taken}>Add state<//>
    ${taken ? html`<span class="ja-warn">${k} is already a state</span>` : html`<span class="ja-saves">Saves to .journeys/${file}</span>`}
  </div>`;
}

/** A transition written by hand: from a state (or nothing, or any state) to a state, and what causes it. */
function AddTransition({ data, o, obj }) {
  const store = useStore();
  const states = entries(obj.states);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [cause, setCause] = useState("actor");
  const file = data.sources.project;
  if (!store.state.writable || !states.length) return null;
  const trs = obj.transitions;
  const same = from && to && from === to;
  async function add() {
    if (!from || !to || same) return;
    const tr = { from, to, cause };
    const path = `/objects/${esc(o)}/transitions`;
    const op = Array.isArray(trs) ? { op: "replace", file, path, base: trs, value: [...trs, tr] } : { op: "add", file, path, value: [tr] };
    if (await act(() => store.edit(op), `Added ${stateName(obj, from)} → ${stateName(obj, to)}`, store.undo)) { setFrom(""); setTo(""); }
  }
  return html`<div class="ja-add-form ja-add-trans" role="group" aria-label="New transition">
    <span class="ja-cap">New transition</span>
    <select class="ja-input" aria-label="From" value=${from} onChange=${(e) => setFrom(e.currentTarget.value)}>
      <option value="">From…</option><option value="none">Nothing (it is created)</option>
      ${states.map(([s, v]) => html`<option key=${s} value=${s}>${(isObj(v) && v.label) || s}</option>`)}
      <option value="*">Any state</option>
    </select>
    <select class="ja-input" aria-label="To" value=${to} onChange=${(e) => setTo(e.currentTarget.value)}>
      <option value="">To…</option>
      ${states.map(([s, v]) => html`<option key=${s} value=${s}>${(isObj(v) && v.label) || s}</option>`)}
      <option value="none">Nothing (it is destroyed)</option>
    </select>
    <select class="ja-input" aria-label="Caused by" value=${cause} onChange=${(e) => setCause(e.currentTarget.value)}>
      <option value="actor">A person or actor, in a step</option>
      <option value="timer">A timer (time passing, a deadline)</option>
      <option value="external">An outside system</option>
    </select>
    <${Button} onClick=${add} disabled=${!from || !to || same}>Add transition<//>
  </div>`;
}

export function ObjectPage({ route }) {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const o = route.id;
  const w = useMemo(() => walkAll(data), [data]);
  const obj = isObj(p.objects) && isObj(p.objects[o]) ? p.objects[o] : null;
  if (!obj) return html`<section><h1 class="ja-h1">${o}</h1><${Empty} title="No such object">No object “${o}” is declared in project.json. <a href=${href("objects")}>All objects</a><//></section>`;
  const file = data.sources.project;
  const trs = (Array.isArray(obj.transitions) ? obj.transitions : []).map((tr, i) => [tr, i]).filter(([tr]) => isObj(tr));
  const held = w.held.get(o) || new Set();
  const un = uncausedSet(data);
  const nUn = trs.filter(([tr]) => un.has(`${o}:${normState(tr.from)}>${normState(tr.to)}`)).length;
  const states = entries(obj.states);
  const lanes = [
    ...(trs.some(([tr]) => normState(tr.from) === "none") ? [["none", null]] : []),
    ...states,
    ...(trs.some(([tr]) => normState(tr.from) === "*") ? [["*", null]] : []),
  ];
  const into = (s) => trs.filter(([tr]) => normState(tr.to) === s).length;
  const touches = (w.touches.get(o) || new Set()).size;
  const path = (s, f) => `/objects/${esc(o)}/states/${esc(s)}/${f}`;
  return html`<section class="ja-obj">
    ${entries(p.objects).length > 1 ? html`<div class="ja-seg ja-obj-switch" role="group" aria-label="Object">
      ${entries(p.objects).map(([k, od]) => html`<a key=${k} class=${`ja-seg-btn${k === o ? " is-on" : ""}`} aria-current=${k === o ? "page" : undefined} href=${href("object", k)}>${(isObj(od) && od.label) || k}</a>`)}
    </div>` : null}
    <div class="ja-row ja-wrap"><h1 class="ja-h1"><${EditField} value=${obj.label} file=${file} path=${`/objects/${esc(o)}/label`} label=${`Object ${o} label`} onSave=${saveAt(store, file, `/objects/${esc(o)}/label`)} placeholder=${o} /></h1>
      <span class="ja-grow"></span>
      <${DeleteButton} path=${`/objects/${esc(o)}`} base=${obj} name="Delete this object" done=${`Deleted the object "${obj.label || o}"`}
        after=${() => { location.hash = href("objects"); }}>Delete object<//></div>
    <p class="ja-lede"><${EditField} value=${obj.description} file=${file} path=${`/objects/${esc(o)}/description`} label=${`Object ${o} description`}
      onSave=${saveAt(store, file, `/objects/${esc(o)}/description`)} placeholder="No description" /></p>
    <p class="ja-lede">${plural(states.length, "state")} · ${plural(trs.length, "transition")} · ${nUn} caused by no use case. Touched by ${plural(touches, "use case")}.${obj.mode ? " A mode object: asked only what timers, outside systems and other facts do to it." : ""}</p>
    <section aria-labelledby="ja-obj-life-h">
      <h2 id="ja-obj-life-h" class="ja-h2">Lifecycle</h2>
      <div class="ja-life">
        ${lanes.map(([s, v]) => {
          const out = trs.filter(([tr]) => normState(tr.from) === s);
          const sv = isObj(v) ? v : {};
          return html`<section key=${s} class=${`ja-life-lane${s === "none" || s === "*" ? " is-meta" : ""}`} data-object-state=${s} aria-label=${s === "none" ? "Created" : s === "*" ? "From any state" : `State ${sv.label || s}`}>
            <div class="ja-life-head">
              ${s === "none" ? html`<strong>Created</strong><span class="ja-muted">from nothing</span>`
                : s === "*" ? html`<strong>From any state</strong><span class="ja-muted">that is not final</span>`
                : html`<${EditField} value=${sv.label} file=${file} path=${path(s, "label")} label=${`State ${s} label`} onSave=${saveAt(store, file, path(s, "label"))} placeholder=${s} />
                  ${sv.label ? html`<code class="ja-key">${s}</code>` : null}
                  ${sv.final ? html`<${Chip}>Final<//>` : null}
                  ${!held.has(s) && !into(s) ? html`<${Chip} tone="open">Nothing leads here<//>` : null}
                  <span class="ja-grow"></span>
                  <${DeleteButton} icon path=${`/objects/${esc(o)}/states/${esc(s)}`} base=${v} name=${`Delete the state ${sv.label || s}`} done=${`Deleted the state ${sv.label || s}`} />`}
            </div>
            ${out.length ? html`<ul class="ja-trans-list">${out.map(([tr, i]) => html`<${Transition} key=${i} data=${data} o=${o} obj=${obj} tr=${tr} index=${i} w=${w} held=${held} />`)}</ul>`
              : html`<p class="ja-muted ja-life-none">${sv.final ? "Final: nothing leaves it." : "No transition leaves it."}</p>`}
          </section>`;
        })}
      </div>
      <${AddObjectState} data=${data} o=${o} obj=${obj} />
      <${AddTransition} data=${data} o=${o} obj=${obj} />
    </section>
  </section>`;
}
