// The People lens: who uses the product (personas, with their roles) and what else acts in it (actors: outside
// systems, timers, agents, other people). Each is added, renamed and deleted here; a step names them in its details.
import { html, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { Button, EditField, Empty, act, esc, saveAt, slugOf } from "./ui.js";
import { DeleteButton, addToProject, keyFor } from "./authoring.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const entries = (o) => Object.entries(isObj(o) ? o : {});
export const KIND_WORD = { external: "an outside system", timer: "a timer", agent: "an agent (AI or bot)", person: "another person" };
const KINDS = [["external", "An outside system"], ["timer", "A timer"], ["agent", "An agent (AI or bot)"], ["person", "Another person"]];

let nextId = 0;
function Part({ title, lede, after, children }) {
  const [id] = useState(() => `ja-people-${++nextId}`);
  return html`<section class="ja-part" aria-labelledby=${id}>
    <div class="ja-part-head"><h2 id=${id} class="ja-h2">${title}</h2><span class="ja-grow"></span>${after}</div>
    <p class="ja-muted">${lede}</p>
    ${children}
  </section>`;
}

/** A persona's roles: each with a remove, and a box that adds one. */
function Roles({ data, k, label, roles }) {
  const store = useStore();
  const [text, setText] = useState("");
  const file = data.sources.project;
  const path = `/personas/${esc(k)}/roles`;
  const set = (next, done) => act(() => store.edit(!next.length ? { op: "remove", file, path, base: roles }
    : roles.length || Array.isArray((data.project.personas[k] || {}).roles) ? { op: "replace", file, path, base: (data.project.personas[k] || {}).roles, value: next }
    : { op: "add", file, path, value: next }), done, store.undo);
  const add = async () => {
    const r = slugOf(text);
    if (!r || roles.includes(r)) return;
    if (await set([...roles, r], `${label} has the role ${r}`)) setText("");
  };
  return html`<div class="ja-row ja-wrap ja-roles"><span class="ja-cap">Roles</span>
    ${roles.length ? roles.map((r) => html`<span key=${r} class="ja-chip ja-tone-muted">${r}${store.state.writable ? html` <button type="button" class="ja-chip-x" aria-label=${`Remove the role ${r} from ${label}`}
      onClick=${() => set(roles.filter((x) => x !== r), `${label} no longer has the role ${r}`)}>×</button>` : null}</span>`) : html`<span class="ja-muted">none</span>`}
    ${store.state.writable ? html`<input class="ja-input ja-role-input" aria-label=${`New role for ${label}`} placeholder="Add a role: owner, admin" value=${text}
      onInput=${(e) => setText(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />` : null}
  </div>`;
}

/** A one-line form that adds a persona or an actor by its label. */
function AddOne({ data, part, word, placeholder, taken, kind, onDone }) {
  const store = useStore();
  const [label, setLabel] = useState("");
  const [k, setK] = useState("external");
  const id = keyFor(label, {}, "");
  const clash = id && Object.prototype.hasOwnProperty.call(taken, id);
  const add = async () => {
    if (!id || clash) return;
    const value = { label: label.trim(), ...(kind ? { kind: k } : {}) };
    if (await act(() => store.edit(addToProject(store.state.data, part, id, value)), `Added the ${word} ${label.trim()}`, store.undo)) onDone();
  };
  return html`<div class="ja-add-form" role="group" aria-label=${`New ${word}`}>
    <input class="ja-input" aria-label=${`New ${word}`} placeholder=${placeholder} value=${label} autofocus
      onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); if (e.key === "Escape") onDone(); }} />
    ${kind ? html`<select class="ja-input" aria-label=${`Kind of the new ${word}`} value=${k} onChange=${(e) => setK(e.currentTarget.value)}>
      ${KINDS.map(([v, w]) => html`<option key=${v} value=${v}>${w}</option>`)}</select>` : null}
    <${Button} variant="primary" onClick=${add} disabled=${!id || clash}>Add ${word}<//>
    <${Button} variant="quiet" onClick=${onDone}>Cancel<//>
    ${clash ? html`<span class="ja-warn">${id} is already a persona or an actor</span>` : html`<span class="ja-saves">Saves to .journeys/${data.sources.project}</span>`}
  </div>`;
}

export function People() {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const file = data.sources.project;
  const w = store.state.writable;
  const [adding, setAdding] = useState(null);   // null | "persona" | "actor"
  const personas = entries(p.personas), actors = entries(p.actors);
  const taken = { ...(isObj(p.personas) ? p.personas : {}), ...(isObj(p.actors) ? p.actors : {}), system: 1 };
  const goalsOf = (k) => entries(p.goals).filter(([, g]) => isObj(g) && (g.personas || []).includes(k)).map(([g, gd]) => gd.title || g);
  const setKind = (k, a, kind) => act(() => store.edit("kind" in a ? { op: "replace", file, path: `/actors/${esc(k)}/kind`, base: a.kind, value: kind } : { op: "add", file, path: `/actors/${esc(k)}/kind`, value: kind }),
    `${a.label || k} is ${KIND_WORD[kind]}`, store.undo);
  return html`<section class="ja-people">
    <h1 class="ja-h1">People</h1>
    <p class="ja-lede">Who uses the product, and what else acts in it. A step names who acts and which actors it depends on; the model then asks what happens when that person never answers or that system fails.</p>

    <${Part} title="Personas" lede="The kinds of people the product is for. A role is something only some of them may do; a step can need one."
      after=${w && adding !== "persona" ? html`<${Button} onClick=${() => setAdding("persona")}>+ Persona<//>` : null}>
      ${adding === "persona" ? html`<${AddOne} data=${data} part="personas" word="persona" placeholder="A name for one kind of person" taken=${taken} onDone=${() => setAdding(null)} />` : null}
      ${personas.length ? html`<ul class="ja-people-list">${personas.map(([k, d]) => {
        const pd = isObj(d) ? d : {};
        const label = pd.label || k;
        const gs = goalsOf(k);
        return html`<li key=${k} class="ja-people-row" data-persona=${k}>
          <div class="ja-row ja-wrap"><strong><${EditField} value=${pd.label} file=${file} path=${`/personas/${esc(k)}/label`} label=${`Persona ${k}`} onSave=${saveAt(store, file, `/personas/${esc(k)}/label`)} placeholder=${k} /></strong>
            <code class="ja-key">${k}</code><span class="ja-grow"></span>
            <${DeleteButton} path=${`/personas/${esc(k)}`} base=${d} name=${`Delete the persona ${label}`} done=${`Deleted the persona "${label}"`}>Delete<//></div>
          <div><${EditField} value=${pd.description} file=${file} path=${`/personas/${esc(k)}/description`} label=${`Persona ${k} description`}
            onSave=${saveAt(store, file, `/personas/${esc(k)}/description`)} placeholder="No description" /></div>
          <${Roles} data=${data} k=${k} label=${label} roles=${Array.isArray(pd.roles) ? pd.roles : []} />
          <div class="ja-muted">${gs.length ? `Goals: ${gs.join(", ")}` : "Holds no goal yet."}</div>
        </li>`;
      })}</ul>` : html`<${Empty} title="No persona yet">Add one: a name for one kind of person who uses the product.<//>`}
    <//>

    <${Part} title="Actors" lede="Everything else that acts: a payment provider, a push service, a clock, an AI agent, a person outside the product."
      after=${w && adding !== "actor" ? html`<${Button} onClick=${() => setAdding("actor")}>+ Actor<//>` : null}>
      ${adding === "actor" ? html`<${AddOne} data=${data} part="actors" word="actor" placeholder="Payment provider, push service, clock…" taken=${taken} kind onDone=${() => setAdding(null)} />` : null}
      ${actors.length ? html`<ul class="ja-people-list">${actors.map(([k, d]) => {
        const a = isObj(d) ? d : {};
        const label = a.label || k;
        return html`<li key=${k} class="ja-people-row" data-actor=${k}>
          <div class="ja-row ja-wrap"><strong><${EditField} value=${a.label} file=${file} path=${`/actors/${esc(k)}/label`} label=${`Actor ${k}`} onSave=${saveAt(store, file, `/actors/${esc(k)}/label`)} placeholder=${k} /></strong>
            <code class="ja-key">${k}</code>
            ${w ? html`<select class="ja-input ja-kind" aria-label=${`Kind of ${label}`} value=${a.kind || ""} onChange=${(e) => e.currentTarget.value && setKind(k, a, e.currentTarget.value)}>
              ${a.kind ? null : html`<option value="">No kind set</option>`}
              ${KINDS.map(([v, word]) => html`<option key=${v} value=${v}>${word}</option>`)}</select>` : html`<span class="ja-muted">${KIND_WORD[a.kind] || ""}</span>`}
            <span class="ja-grow"></span>
            <${DeleteButton} path=${`/actors/${esc(k)}`} base=${d} name=${`Delete the actor ${label}`} done=${`Deleted the actor "${label}"`}>Delete<//></div>
          <div><${EditField} value=${a.description} file=${file} path=${`/actors/${esc(k)}/description`} label=${`Actor ${k} description`}
            onSave=${saveAt(store, file, `/actors/${esc(k)}/description`)} placeholder="No description" /></div>
        </li>`;
      })}</ul>` : html`<p class="ja-muted">No actor yet.</p>`}
    <//>
  </section>`;
}
