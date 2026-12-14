// The parts of project.json that have no lens of their own, edited where they are used: surfaces (Screens), a screen's
// settings (its page), product areas (Use cases) and a rule's scope (Coverage, Rules).
import { html, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { Button, EditField, act, esc, saveAt, slugOf } from "./ui.js";
import { DeleteButton, addToProject, areasOf } from "./authoring.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const entries = (o) => Object.entries(isObj(o) ? o : {});
const setKey = (file, path, now, value) => (value === undefined ? { op: "remove", file, path, base: now }
  : now === undefined ? { op: "add", file, path, value } : { op: "replace", file, path, base: now, value });

// ---- surfaces

const sizeOf = (sd) => (Array.isArray(sd.viewport) ? sd.viewport : isObj(sd.viewport) ? [sd.viewport.width, sd.viewport.height] : ["", ""]);

function SurfaceRow({ data, k, sd, uses }) {
  const store = useStore();
  const file = data.sources.project;
  const label = sd.label || k;
  const [w0, h0] = sizeOf(sd);
  const [w, setW] = useState(String(w0 ?? ""));
  const [h, setH] = useState(String(h0 ?? ""));
  const path = `/surfaces/${esc(k)}`;
  const size = () => {
    const a = Number(w), b = Number(h);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1 || (a === w0 && b === h0)) return;
    act(() => store.edit(setKey(file, `${path}/viewport`, sd.viewport, { width: a, height: b })), `${label} is ${a} × ${b}`, store.undo);
  };
  const scheme = (v) => { if ((v || undefined) !== sd.colorScheme) act(() => store.edit(setKey(file, `${path}/colorScheme`, sd.colorScheme, v || undefined)), `${label} is shown ${v || "light"}`, store.undo); };
  const wr = store.state.writable;
  return html`<li class="ja-people-row" data-surface=${k}>
    <div class="ja-row ja-wrap"><strong><${EditField} value=${sd.label} file=${file} path=${`${path}/label`} label=${`Surface ${k} label`} onSave=${saveAt(store, file, `${path}/label`)} placeholder=${k} /></strong>
      <code class="ja-key">${k}</code>
      ${sd.frame ? html`<span class="ja-muted">the size of ${sd.frame}</span>` : wr ? html`<span class="ja-row ja-size">
        <input class="ja-input ja-num" type="number" min="1" aria-label=${`Width of ${label}`} placeholder="width" value=${w} onInput=${(e) => setW(e.currentTarget.value)} onChange=${size} />
        <span aria-hidden="true">×</span>
        <input class="ja-input ja-num" type="number" min="1" aria-label=${`Height of ${label}`} placeholder="height" value=${h} onInput=${(e) => setH(e.currentTarget.value)} onChange=${size} />
      </span>` : html`<span class="ja-muted">${w0 ? `${w0} × ${h0}` : "no size"}</span>`}
      ${wr ? html`<select class="ja-input ja-kind" aria-label=${`Color scheme of ${label}`} value=${sd.colorScheme || ""} onChange=${(e) => scheme(e.currentTarget.value)}>
        <option value="">Light</option><option value="dark">Dark</option></select>` : sd.colorScheme === "dark" ? html`<span class="ja-muted">dark</span>` : null}
      <span class="ja-grow"></span>
      <span class="ja-muted">${uses === 1 ? "1 screen" : `${uses} screens`}</span>
      <${DeleteButton} icon path=${path} base=${data.project.surfaces[k]} name=${`Delete the surface ${label}`} done=${`Deleted the surface "${label}"`} /></div>
  </li>`;
}

/** Where the product shows: a phone, a watch, a browser. A screen is on one; previews are drawn at its size. */
export function Surfaces({ data }) {
  const store = useStore();
  const p = data.project || {};
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const list = entries(p.surfaces).map(([k, v]) => [k, isObj(v) ? v : {}]);
  const k = slugOf(label);
  const taken = isObj(p.surfaces) && k in p.surfaces;
  const uses = (id) => entries(p.screens).filter(([, s]) => isObj(s) && s.surface === id).length;
  async function add() {
    if (!k || taken) return;
    if (await act(() => store.edit(addToProject(data, "surfaces", k, { label: label.trim() })), `Added the surface ${label.trim()}`, store.undo)) { setLabel(""); setAdding(false); }
  }
  return html`<section class="ja-limits" aria-labelledby="ja-surfaces-h">
    <div class="ja-lens-head">
      <div><h2 id="ja-surfaces-h" class="ja-h2">Surfaces</h2>
        <p class="ja-part-lede">Where the product shows: a phone, a watch, a browser. A screen is on one surface, and its preview is drawn at that size.</p></div>
      ${store.state.writable && !adding ? html`<${Button} onClick=${() => setAdding(true)}>+ Surface<//>` : null}
    </div>
    ${adding ? html`<div class="ja-add-form">
      <input autofocus class="ja-input" aria-label="New surface" placeholder="Phone, watch, browser…" value=${label}
        onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); }} />
      <${Button} variant="primary" onClick=${add} disabled=${!k || taken}>Add surface<//>
      <${Button} variant="quiet" onClick=${() => { setAdding(false); setLabel(""); }}>Cancel<//>
      ${taken ? html`<span class="ja-warn">${k} is already a surface</span>` : html`<span class="ja-saves">Saves to .journeys/${data.sources.project}</span>`}
    </div>` : null}
    ${list.length ? html`<ul class="ja-people-list">${list.map(([id, sd]) => html`<${SurfaceRow} key=${id} data=${data} k=${id} sd=${sd} uses=${uses(id)} />`)}</ul>`
      : html`<p class="ja-muted">No surface yet: every screen is drawn at the default size.</p>`}
  </section>`;
}

// ---- a screen's settings

const KINDS = [["", "An ordinary screen"], ["confirm", "A confirm screen"], ["prompt", "A prompt"], ["sign-in", "A sign-in"]];

/** A screen's surface, kind, route in the real app and preview page. */
export function ScreenSettings({ data, name, def }) {
  const store = useStore();
  const p = data.project || {};
  const file = data.sources.project;
  const path = `/screens/${esc(name)}`;
  const surfaces = entries(p.surfaces).map(([k, v]) => [k, (isObj(v) && v.label) || k]);
  const wr = store.state.writable;
  const roles = [...new Set(entries(p.personas).flatMap(([, v]) => (isObj(v) && Array.isArray(v.roles) ? v.roles : [])))];
  const set = (key, v, done) => { if ((v || undefined) !== def[key]) act(() => store.edit(setKey(file, `${path}/${key}`, def[key], v || undefined)), done, store.undo); };
  const text = (key) => (t) => store.edit(setKey(file, `${path}/${key}`, def[key], t.trim() || undefined));
  return html`<section class="ja-side-card" aria-labelledby="ja-scr-set-h"><details class="ja-side-fold" open>
    <summary class="ja-side-sum"><h2 id="ja-scr-set-h" class="ja-h3">Settings</h2></summary><div class="ja-side-scroll">
    ${surfaces.length || def.surface ? html`<div class="ja-cap">Surface</div>
      <p>${wr ? html`<select class="ja-input" aria-label="Surface" value=${def.surface || ""} onChange=${(e) => { const v = e.currentTarget.value; set("surface", v, v ? `${name} is on ${(surfaces.find(([k]) => k === v) || [v, v])[1]}` : `${name} is on no surface`); }}>
        <option value="">None</option>
        ${surfaces.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
        ${def.surface && !surfaces.some(([k]) => k === def.surface) ? html`<option value=${def.surface}>${def.surface} (not declared)</option>` : null}
      </select>` : (surfaces.find(([k]) => k === def.surface) || [0, def.surface || "None"])[1]}</p>` : null}
    <div class="ja-cap">Kind</div>
    <p>${wr ? html`<select class="ja-input" aria-label="Kind" value=${def.kind || ""} onChange=${(e) => { const v = e.currentTarget.value; set("kind", v, `${name} is ${v === "confirm" ? "a confirm screen" : v === "prompt" ? "a prompt" : v === "sign-in" ? "a sign-in screen" : "an ordinary screen"}`); }}>
      ${KINDS.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}</select>` : (KINDS.find(([k]) => k === (def.kind || "")) || KINDS[0])[1]}
      <span class="ja-saves">A confirm screen, a prompt or a sign-in is a gate: the model asks what happens when the person backs out.</span></p>
    <div class="ja-cap">Access</div>
    <p>${wr ? html`<select class="ja-input" aria-label="Role it needs" value=${def.requires || ""} onChange=${(e) => { const v = e.currentTarget.value; set("requires", v, v ? `${name} needs the role ${v}` : `${name} needs no role`); }}>
        <option value="">Anyone can open it</option>
        ${roles.map((r) => html`<option key=${r} value=${r}>Needs the role ${r}</option>`)}
        ${def.requires && !roles.includes(def.requires) ? html`<option value=${def.requires}>Needs the role ${def.requires}</option>` : null}
      </select>` : def.requires ? `Needs the role ${def.requires}` : "Anyone can open it"}
      ${wr && !roles.length ? html`<span class="ja-saves">No persona has a role yet. Roles are added in <a href="#/people">People</a>.</span>` : null}</p>
    <p>${wr ? html`<label class="ja-check"><input type="checkbox" checked=${Boolean(def.external)} onChange=${(e) => { const on = e.currentTarget.checked;
        act(() => store.edit(setKey(file, `${path}/external`, def.external, on || undefined)), on ? `${name} is not our page` : `${name} is our page`, store.undo); }} /> Not our page (external)</label>` : def.external ? "Not our page (external)" : "Our page"}
      <span class="ja-saves">An external page is one another product shows, such as a bank's sign-in. It needs no preview.</span></p>
  </div></details></section>`;
}

/**
 * How the screen is drawn and tested, apart from what it means in the model: its preview page, its route in the
 * real app, and the anchors a step's animation taps. None of it changes a question the model asks.
 */
export function PreviewSettings({ data, name, def }) {
  const store = useStore();
  const file = data.sources.project;
  const path = `/screens/${esc(name)}`;
  const text = (key) => (t) => store.edit(setKey(file, `${path}/${key}`, def[key], t.trim() || undefined));
  return html`<section class="ja-side-card" aria-labelledby="ja-scr-prev-h"><details class="ja-side-fold" open>
    <summary class="ja-side-sum"><h2 id="ja-scr-prev-h" class="ja-h3">Preview and tests</h2></summary><div class="ja-side-scroll">
    <p class="ja-saves">How the Walkthrough draws this screen and how tests find it. None of this changes the questions the model asks.</p>
    <div class="ja-cap">Preview page</div>
    <p><${EditField} value=${def.preview} file=${file} path=${`${path}/preview`} label=${`Preview of ${name}`} onSave=${text("preview")} placeholder="None: the Walkthrough shows a placeholder" /></p>
    <div class="ja-cap">Route in the real app</div>
    <p><${EditField} value=${def.route} file=${file} path=${`${path}/route`} label=${`Route of ${name}`} onSave=${text("route")} placeholder="None: /lists/:id" /></p>
    <${Anchors} data=${data} name=${name} def=${def} />
  </div></details></section>`;
}

/** A screen's anchors: the named places a step's animation taps or types into, each a box in the preview's pixels. */
function Anchors({ data, name, def }) {
  const store = useStore();
  const file = data.sources.project;
  const path = `/screens/${esc(name)}/anchors`;
  const anchors = isObj(def.anchors) ? def.anchors : {};
  const list = Object.entries(anchors);
  const [k, setK] = useState("");
  const [box, setBox] = useState(["", "", "", ""]);
  const wr = store.state.writable;
  const key = k.trim();
  const nums = box.map((v) => (v === "" ? NaN : Number(v)));
  const ok = key && !(key in anchors) && nums.every((n) => Number.isFinite(n) && n >= 0) && nums[2] > 0 && nums[3] > 0;
  async function add() {
    if (!ok) return;
    const edit = isObj(def.anchors) ? { op: "add", file, path: `${path}/${esc(key)}`, value: nums } : setKey(file, path, def.anchors, { [key]: nums });
    if (await act(() => store.edit(edit), `Added the anchor ${key}`, store.undo)) { setK(""); setBox(["", "", "", ""]); }
  }
  if (!wr && !list.length) return null;
  return html`<div role="group" aria-label=${`Anchors of ${name}`} class="ja-anchors">
    <div class="ja-cap">Anchors</div>
    <p class="ja-saves">The named places on the preview that a step's animation taps or types into: left, top, width and height in pixels.</p>
    ${list.length ? html`<ul class="ja-anchor-list">${list.map(([a, b]) => html`<li key=${a}><code>${a}</code>
      <span class="ja-muted">${Array.isArray(b) ? `${b[0]}, ${b[1]} · ${b[2]} × ${b[3]}` : "as written"}</span><span class="ja-grow"></span>
      <${DeleteButton} icon file=${file} path=${`${path}/${esc(a)}`} base=${b} name=${`Delete the anchor ${a}`} done=${`Deleted the anchor ${a}`} /></li>`)}</ul>` : null}
    ${wr ? html`<div class="ja-anchor-add">
      <input class="ja-input" aria-label="New anchor" placeholder="Name: send" value=${k} onInput=${(e) => setK(e.currentTarget.value)} />
      ${["X", "Y", "Width", "Height"].map((n, i) => html`<input key=${n} class="ja-input ja-num" type="number" min="0" aria-label=${n} placeholder=${n} value=${box[i]}
        onInput=${(e) => { const v = e.currentTarget.value; setBox((b) => b.map((x, j) => (j === i ? v : x))); }} onKeyDown=${(e) => { if (e.key === "Enter") add(); }} />`)}
      <${Button} disabled=${!ok} onClick=${add}>Add anchor<//>
    </div>
    ${key in anchors ? html`<p class="ja-error" role="alert">This screen already has an anchor named ${key}.</p>` : null}` : null}
  </div>`;
}

// ---- product areas

/** The product areas: a way to group use cases beside goals. A use case is in the area its `group` names, or its id says. */
export function Areas({ data, areaOf }) {
  const store = useStore();
  const p = data.project || {};
  const file = data.sources.project;
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const list = areasOf(p);
  const asMap = isObj(p.groups);
  const k = slugOf(label);
  const taken = list.some(([id]) => id === k);
  const pathOf = (id) => (asMap ? `/groups/${esc(id)}` : `/groups/@${esc(id)}`);
  const baseOf = (id) => (asMap ? p.groups[id] : p.groups.find((g) => isObj(g) && String(g.id) === id));
  const count = (id) => (data.useCases || []).filter((u) => areaOf(u) === id).length;
  async function add() {
    if (!k || taken) return;
    const name = label.trim();
    const op = asMap ? { op: "add", file, path: `/groups/${esc(k)}`, value: name }
      : Array.isArray(p.groups) ? { op: "add", file, path: "/groups/-", value: { id: k, label: name } } : { op: "add", file, path: "/groups", value: [{ id: k, label: name }] };
    if (await act(() => store.edit(op), `Added the area ${name}`, store.undo)) { setLabel(""); setAdding(false); }
  }
  return html`<section class="ja-limits" aria-labelledby="ja-areas-h">
    <div class="ja-lens-head">
      <div><h2 id="ja-areas-h" class="ja-h2">Product areas</h2>
        <p class="ja-part-lede">A second way to group use cases, by part of the product. A use case is in the area set in its Definition, or the one its id names (uc-lists-01 is in lists).</p></div>
      ${store.state.writable && !adding ? html`<${Button} onClick=${() => setAdding(true)}>+ Area<//>` : null}
    </div>
    ${adding ? html`<div class="ja-add-form">
      <input autofocus class="ja-input" aria-label="New area" placeholder="Lists, sharing, billing…" value=${label}
        onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); }} />
      <${Button} variant="primary" onClick=${add} disabled=${!k || taken}>Add area<//>
      <${Button} variant="quiet" onClick=${() => { setAdding(false); setLabel(""); }}>Cancel<//>
      ${taken ? html`<span class="ja-warn">${k} is already an area</span>` : html`<span class="ja-saves">Saves to .journeys/${file}</span>`}
    </div>` : null}
    ${list.length ? html`<ul class="ja-people-list">${list.map(([id, w]) => { const n = count(id); return html`<li key=${id} class="ja-people-row" data-area=${id}>
      <div class="ja-row ja-wrap"><strong><${EditField} value=${w === id && !asMap && !(baseOf(id) || {}).label ? undefined : w} file=${file} path=${asMap ? pathOf(id) : `${pathOf(id)}/label`} label=${`Area ${id} label`}
          onSave=${saveAt(store, file, asMap ? pathOf(id) : `${pathOf(id)}/label`)} placeholder=${id} /></strong>
        <code class="ja-key">${id}</code><span class="ja-grow"></span>
        <span class="ja-muted">${n === 1 ? "1 use case" : `${n} use cases`}</span>
        <${DeleteButton} icon path=${pathOf(id)} base=${baseOf(id)} name=${`Delete the area ${w}`} done=${`Deleted the area "${w}"`} /></div>
    </li>`; })}</ul>` : html`<p class="ja-muted">No area is declared: use cases are grouped by the area their id names.</p>`}
  </section>`;
}

// ---- a rule's scope

/** The form that limits a rule to some areas, goals, use cases or surfaces. Nothing ticked: it applies everywhere. */
export function RuleScope({ data, id, rule, onDone }) {
  const store = useStore();
  const p = data.project || {};
  const ap = isObj(rule.appliesTo) ? rule.appliesTo : {};
  const start = (k) => new Set(Array.isArray(ap[k]) ? ap[k] : []);
  const [sel, setSel] = useState(() => ({ groups: start("groups"), goals: start("goals"), useCases: start("useCases"), surfaces: start("surfaces") }));
  const parts = [
    ["groups", "Product areas", areasOf(p)],
    ["goals", "Goals", entries(p.goals).map(([k, g]) => [k, (isObj(g) && g.title) || k])],
    ["useCases", "Use cases", (data.useCases || []).map((u) => [u.id, u.title || u.id])],
    ["surfaces", "Surfaces", entries(p.surfaces).map(([k, s]) => [k, (isObj(s) && s.label) || k])],
  ].filter(([, , xs]) => xs.length);
  const flip = (part, k) => setSel((s) => { const n = new Set(s[part]); if (n.has(k)) n.delete(k); else n.add(k); return { ...s, [part]: n }; });
  const save = async () => {
    const value = {};
    for (const [part, , xs] of parts) { const got = xs.map(([k]) => k).filter((k) => sel[part].has(k)); if (got.length) value[part] = got; }
    const none = !Object.keys(value).length;
    if (none && rule.appliesTo === undefined) { onDone(); return; }
    if (await act(() => store.edit(setKey(data.sources.project, `/rules/${esc(id)}/appliesTo`, rule.appliesTo, none ? undefined : value)), "Saved the scope", store.undo)) onDone();
  };
  return html`<div class="ja-author ja-scope-form" role="group" aria-label=${`Scope of ${id}`}>
    <p class="ja-saves">Tick where the rule applies. With nothing ticked it applies everywhere.</p>
    ${parts.map(([part, title, xs]) => html`<fieldset key=${part} class="ja-scope-part"><legend class="ja-cap">${title}</legend>
      <div class="ja-detail-checks">${xs.map(([k, w]) => html`<label key=${k} class="ja-check"><input type="checkbox" checked=${sel[part].has(k)} onChange=${() => flip(part, k)} /> ${w}</label>`)}</div>
    </fieldset>`)}
    <div class="ja-row"><${Button} variant="primary" onClick=${save}>Save scope<//><${Button} variant="quiet" onClick=${onDone}>Cancel<//></div>
  </div>`;
}
