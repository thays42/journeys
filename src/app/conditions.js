// The Conditions lens (spec: "The explorer", "Conditions"; project.json "Conditions", "Conditions with no scope";
// Candidates "Conditions are asked once per product"): the list with scope (surfaces, concerns, values, everywhere)
// and whether it is asked once or per use case; per condition, the use cases in scope and how each is answered.
// Add, rename and change scope directly.
import { html, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { QuestionContext } from "./question-card.js";
import { href } from "./router.js";
import { Button, Chip, EditField, Empty, ReasonForm, StatusWord, act, esc, saveAt, slugOf } from "./ui.js";
import { RuleForm } from "./rules.js";
import { DeleteButton, addToProject } from "./authoring.js";
import { productQuestion } from "./coverage.js";
import { areaOf, areaLabel } from "./use-cases.js";
import { numbers } from "./numbers.js";
import { createModel } from "../product/model.js";
import { mainSteps, screensOf } from "../product/scenarios.js";
import { ucSurfaces } from "../product/candidates.js";
import { ruleMatches } from "../product/status.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const entries = (o) => Object.entries(isObj(o) ? o : {});
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const andList = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const hasScope = (cd) => Boolean(cd && (cd.surfaces || cd.concerns || cd.everywhere));
const perUseCase = (cd) => cd && cd.ask === "per-use-case";

/** The keys a condition asks: one per non-first value, else condition:<c>. */
export const conditionKeys = (c, cd) => {
  const vals = (cd && cd.values || []).slice(1);
  return vals.length ? vals.map((v) => `condition:${c}=${v}`) : [`condition:${c}`];
};

/** Is the (filled) use case in the condition's scope? As candidates.js reads surfaces and concerns. */
export function inScope(uc, cd) {
  if (!hasScope(cd)) return false;
  const steps = mainSteps(uc);
  if (cd.surfaces && !cd.surfaces.some((s) => ucSurfaces(uc).has(s))) return false;
  if (!cd.concerns) return true;
  const changed = new Set(steps.flatMap((st) => (st.transitions || []).map((t) => String(t.object).split("#")[0])));
  const shown = new Set(steps.flatMap((st) => screensOf(st, { views: false }).map(([sc]) => sc)));
  const actors = new Set([...steps.map((st) => st.actor), ...steps.flatMap((st) => st.uses || [])]);
  return cd.concerns.some((x) => {
    const i = String(x).indexOf(":");
    const k = String(x).slice(0, i), n = String(x).slice(i + 1);
    return (k === "object" && changed.has(n)) || (k === "screen" && shown.has(n)) || (k === "actor" && actors.has(n))
      || (k === "group" && (uc.group === n || String(uc.id).startsWith(`uc-${n}-`)));
  });
}

/** "Use cases on Phone app (surfaces)", "Use cases that change Parking session or show Zone map", "Everywhere". */
export function scopeWords(p, cd) {
  if (!hasScope(cd)) return null;
  const parts = [];
  if (cd.everywhere) parts.push("Everywhere");
  if (cd.surfaces) parts.push(`${andList(cd.surfaces.map((s) => (isObj(p.surfaces) && isObj(p.surfaces[s]) && p.surfaces[s].label) || s))} (surfaces)`);
  if (cd.concerns) {
    const w = cd.concerns.map((x) => {
      const i = String(x).indexOf(":");
      const k = String(x).slice(0, i), n = String(x).slice(i + 1);
      if (k === "object") return `change ${(isObj(p.objects) && isObj(p.objects[n]) && p.objects[n].label) || n}`;
      if (k === "screen") return `show ${n}`;
      if (k === "actor") return `use ${(isObj(p.actors) && isObj(p.actors[n]) && p.actors[n].label) || n}`;
      if (k === "group") return `are in ${areaLabel(p, n)}`;
      return x;
    });
    parts.push(`use cases that ${w.join(" or ")}`);
  }
  return parts.join("; ");
}

// ---- the scope form

function ScopeForm({ data, c, cd, label, onDone }) {
  const store = useStore();
  const p = data.project || {};
  const [surfaces, setSurfaces] = useState(() => new Set(cd.surfaces || []));
  const [concerns, setConcerns] = useState(() => new Set(cd.concerns || []));
  const [everywhere, setEverywhere] = useState(Boolean(cd.everywhere));
  const toggle = (set, setter, v, on) => { const n = new Set(set); if (on) n.add(v); else n.delete(v); setter(n); };
  const areas = [...new Set((data.useCases || []).map(areaOf).filter(Boolean))];
  const groups = [
    ["Surfaces", entries(p.surfaces).map(([k, s]) => [k, (isObj(s) && s.label) || k]), surfaces, setSurfaces],
    ["Objects it changes", entries(p.objects).map(([k, o]) => [`object:${k}`, (isObj(o) && o.label) || k]), concerns, setConcerns],
    ["Screens it shows", entries(p.screens).map(([k]) => [`screen:${k}`, k]), concerns, setConcerns],
    ["Actors it uses", entries(p.actors).map(([k, a]) => [`actor:${k}`, (isObj(a) && a.label) || k]), concerns, setConcerns],
    ["Product areas", areas.map((a) => [`group:${a}`, areaLabel(p, a)]), concerns, setConcerns],
  ].filter(([, opts]) => opts.length);
  async function save() {
    // Keep the key order of the file: label first, then scope.
    const ordered = Object.fromEntries(Object.entries(cd).filter(([k]) => !["surfaces", "concerns", "everywhere"].includes(k)));
    if (surfaces.size) ordered.surfaces = [...surfaces];
    if (concerns.size) ordered.concerns = [...concerns];
    if (everywhere) ordered.everywhere = true;
    const file = data.sources.project;
    const r = await act(() => store.edit({ op: "replace", file, path: `/conditions/${esc(c)}`, base: cd, value: ordered }), `Saved scope of ${label}`, store.undo);
    if (r) onDone();
  }
  return html`<div class="ja-scope-form" role="group" aria-label=${`Scope of ${label}`}>
    <label class="ja-check"><input type="checkbox" checked=${everywhere} onChange=${(e) => setEverywhere(e.currentTarget.checked)} /> Everywhere: asked in every use case</label>
    ${groups.map(([title, opts, set, setter]) => html`<fieldset key=${title} class="ja-scope-set"><legend class="ja-cap">${title}</legend>
      ${opts.map(([v, name]) => html`<label key=${v} class="ja-check"><input type="checkbox" checked=${set.has(v)} onChange=${(e) => toggle(set, setter, v, e.currentTarget.checked)} /> ${name}</label>`)}
    </fieldset>`)}
    <p class="ja-muted">Surfaces limit it to use cases on those surfaces; the rest limit it to use cases that change that object, show that screen, use that actor or are in that area.</p>
    <div class="ja-row"><${Button} variant="primary" onClick=${save}>Save scope<//><${Button} variant="quiet" onClick=${onDone}>Cancel<//>
      <span class="ja-saves">Saves to .journeys/${data.sources.project}</span></div>
  </div>`;
}

// ---- one condition

/** How the product answers a condition asked once: a decision, a product-wide extension, a rule, or still open. */
function ProductAnswer({ data, k, status, several }) {
  const store = useStore();
  const p = data.project || {};
  const [mode, setMode] = useState(null);   // null | "na" | "rule"
  const dec = isObj(p.decisions) && isObj(p.decisions[k]) ? p.decisions[k] : null;
  const rule = status === "rule" ? entries(p.rules).find(([, r]) => isObj(r) && !r.appliesTo && ruleMatches(r, k)) : null;
  const pw = status === "handled" ? (Array.isArray(p.extensions) ? p.extensions : []).find((e) => isObj(e) && (e.on === k || [].concat(e.answers || []).includes(k))) : null;
  const w = store.state.writable;
  const decideNa = (reason) => act(() => store.decide({ key: k, decision: "not-applicable", reason }), "Decided: not applicable", store.undo).then((r) => r && setMode(null));
  return html`<div class="ja-cond-answer" data-key=${k}>
    <div class="ja-row ja-wrap"><code class="ja-key">${k}</code><${StatusWord} status=${status} />
      ${several && status !== "open" ? html`<span>${productQuestion(p, k)}</span>` : null}</div>
    ${status === "open" ? html`<${QuestionContext} data=${data} uc=${null} c=${{ key: k, kind: "condition", question: productQuestion(p, k) }} />` : null}
    ${rule ? html`<p>Rule: “${rule[1].text}” Applies to every use case in scope unless one says otherwise.</p>` : null}
    ${pw ? html`<p>Product-wide extension <strong>${pw.id}</strong>: ${pw.when || ""}</p>` : null}
    ${dec ? html`<p class="ja-muted">${dec.decision === "open" ? "You kept this open." : dec.reason ? `“${dec.reason}”` : "Decided for the product."}
      ${w ? html` <${Button} variant="quiet" onClick=${() => act(() => store.decide({ key: k, decision: null }), "Reopened", store.undo)}>Reopen<//>` : null}</p>` : null}
    ${w && status === "open" && !mode ? html`<div class="ja-row ja-wrap">
      <${Button} onClick=${() => setMode("rule")}>Make a rule…<//>
      <${Button} onClick=${() => setMode("na")}>Not applicable…<//>
      <${Button} variant="claude" onClick=${() => act(() => store.request("create", { kind: "product-extension", scope: { condition: k.slice("condition:".length).split("=")[0], candidates: [k] },
        text: `Draft a product-wide extension for: ${productQuestion(p, k)}` }), "Sent to Claude")}>Make it a product-wide extension<//>
    </div>` : null}
    ${mode === "na" ? html`<${ReasonForm} onSave=${decideNa} onCancel=${() => setMode(null)} />` : null}
    ${mode === "rule" ? html`<${RuleForm} label=${`New rule for ${k}`} decides=${k} useCases=${null} choice=${false} onDone=${() => setMode(null)} />` : null}
  </div>`;
}

function InScope({ data, c, cd, model, statuses }) {
  const keys = conditionKeys(c, cd);
  const d = (data.derived || {}).useCases || {};
  const list = (data.useCases || []).filter((u) => model && model.ucs.has(u.id) && inScope(model.ucs.get(u.id), cd));
  if (!list.length) return html`<p class="ja-muted">${hasScope(cd) ? "No use case is in scope." : "Nothing is in scope until it has one."}</p>`;
  return html`<ul class="ja-cond-ucs">${list.map((u) => {
    const nums = numbers(model.ucs.get(u.id));
    const exts = (u.extensions || []).filter((e) => isObj(e) && keys.some((k) => e.on === k || [].concat(e.answers || []).includes(k)));
    let what;
    if (perUseCase(cd)) {
      const cands = ((d[u.id] || {}).candidates || []).filter((x) => keys.includes(x.key));
      what = cands.length ? cands.map((x) => html`<span key=${x.key}> · <${StatusWord} status=${x.status} />${keys.length > 1 ? ` ${x.key.split("=")[1]}` : ""}${
        x.status === "handled" && exts.length ? ` by ${exts.map((e) => nums.ext.get(e.id) || e.id).join(", ")}` : ""}${
        isObj(u.decisions) && isObj(u.decisions[x.key]) && u.decisions[x.key].reason ? ` · “${u.decisions[x.key].reason}”` : ""}</span>`)
        : html` <span class="ja-muted">assumed at its start</span>`;
    } else if (exts.length) what = html` · exception here: ${exts.map((e) => `${nums.ext.get(e.id) || e.id} ${e.when || ""}`).join("; ")}`;
    else what = html` · <span class="ja-muted">by the product's answer</span> ${keys.map((k) => html`<${StatusWord} key=${k} status=${statuses[k] || "open"} />`)}`;
    return html`<li key=${u.id}><a href=${href("uc", u.id, "map")}>${u.title || u.id}</a>${what}</li>`;
  })}</ul>`;
}

function Detail({ data, c, cd, model }) {
  const store = useStore();
  const p = data.project || {};
  const [editing, setEditing] = useState(false);
  const file = data.sources.project;
  const label = cd.label || c;
  const cq = (data.derived || {}).conditionQuestions || {};
  const keys = conditionKeys(c, cd);
  const w = store.state.writable;
  const flip = () => act(() => store.edit(perUseCase(cd)
    ? { op: "remove", file, path: `/conditions/${esc(c)}/ask`, base: cd.ask }
    : "ask" in cd ? { op: "replace", file, path: `/conditions/${esc(c)}/ask`, base: cd.ask, value: "per-use-case" }
    : { op: "add", file, path: `/conditions/${esc(c)}/ask`, value: "per-use-case" }),
  perUseCase(cd) ? "Saved: asked once for the product" : "Saved: asked in each use case", store.undo);
  return html`<section class="ja-cond-detail" aria-label=${label} data-detail=${c}>
    <div class="ja-cond-title"><${EditField} value=${cd.label} file=${file} path=${`/conditions/${esc(c)}/label`} label=${`Condition ${c} label`}
      onSave=${saveAt(store, file, `/conditions/${esc(c)}/label`)} placeholder=${c} /> <code class="ja-key">${c}</code>
      <span class="ja-grow"></span>
      <${DeleteButton} path=${`/conditions/${esc(c)}`} base=${cd} name="Delete this condition" done=${`Deleted the condition "${label}"`}
        after=${() => { location.hash = href("conditions"); }}>Delete condition<//></div>
    <p class="ja-lede"><${EditField} value=${cd.description} file=${file} path=${`/conditions/${esc(c)}/description`} label=${`Condition ${c} description`}
      onSave=${saveAt(store, file, `/conditions/${esc(c)}/description`)} placeholder="No description" /></p>
    <dl class="ja-cond-grid">
      <dt class="ja-cap">Values</dt><dd><${EditField} value=${cd.values && cd.values.length ? cd.values.join(", ") : undefined} file=${file} path=${`/conditions/${esc(c)}/values`} label=${`Condition ${c} values`} placeholder="on / off"
        onSave=${(t) => { const list = [...new Set(t.split(",").map((x) => x.trim()).filter(Boolean))]; const path = `/conditions/${esc(c)}/values`;
          return store.edit(!list.length ? { op: "remove", file, path, base: cd.values } : cd.values === undefined ? { op: "add", file, path, value: list } : { op: "replace", file, path, base: cd.values, value: list }); }} />
        ${cd.values && cd.values.length ? html` <span class="ja-muted">· the first, ${cd.values[0]}, is assumed in main scenarios</span>` : html` <span class="ja-muted">· type values with commas to give it more than two</span>`}</dd>
      <dt class="ja-cap">Applies to</dt><dd>
        ${hasScope(cd) ? scopeWords(p, cd) : html`<${Chip} tone="open">No scope<//> <span class="ja-muted">It asks nothing until it has one.</span>`}
        ${w && !editing ? html` <${Button} onClick=${() => setEditing(true)}>Edit scope<//>` : null}
        ${editing ? html`<${ScopeForm} data=${data} c=${c} cd=${cd} label=${label} onDone=${() => setEditing(false)} />` : null}
      </dd>
      <dt class="ja-cap">Asked</dt><dd>
        ${perUseCase(cd) ? "In each use case in scope." : html`Once for the product: “${productQuestion(p, keys[0])}”`}
        ${w ? html` <${Button} onClick=${flip}>${perUseCase(cd) ? "Ask once for the product" : "It varies by use case"}<//>` : null}
      </dd>
      ${!perUseCase(cd) && hasScope(cd) ? html`<dt class="ja-cap">Answer</dt><dd>${keys.map((k) => html`<${ProductAnswer} key=${k} data=${data} k=${k} status=${cq[k] || "open"} several=${keys.length > 1} />`)}</dd>` : null}
    </dl>
    <h3 class="ja-cap ja-cond-h3">Use cases in scope</h3>
    <${InScope} data=${data} c=${c} cd=${cd} model=${model} statuses=${cq} />
  </section>`;
}

// ---- limits

/** Numbers and thresholds the product enforces. A step says which it checks (Definition, More details). */
function Limits({ data }) {
  const store = useStore();
  const p = data.project || {};
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const file = data.sources.project;
  const list = entries(p.limits).map(([k, v]) => [k, isObj(v) ? v : {}]);
  const k = slugOf(label);
  const taken = isObj(p.limits) && k in p.limits;
  const uses = (id) => (data.useCases || []).filter((u) => allSteps(u).some((st) => Array.isArray(st.limits) && st.limits.includes(id)));
  async function add() {
    if (!k || taken) return;
    if (await act(() => store.edit(addToProject(data, "limits", k, { label: label.trim() })), `Added the limit ${label.trim()}`, store.undo)) { setLabel(""); setAdding(false); }
  }
  return html`<section class="ja-limits" aria-labelledby="ja-limits-h">
    <div class="ja-lens-head">
      <div><h2 id="ja-limits-h" class="ja-h2">Limits</h2>
        <p class="ja-lede">Numbers and thresholds the product enforces: a maximum stay, a daily limit. A step that checks one asks what happens when it is reached.</p></div>
      ${store.state.writable && !adding ? html`<${Button} onClick=${() => setAdding(true)}>+ Limit<//>` : null}
    </div>
    ${adding ? html`<div class="ja-add-form">
      <input autofocus class="ja-input" aria-label="New limit" placeholder="Most people on a list (20)" value=${label}
        onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); }} />
      <${Button} variant="primary" onClick=${add} disabled=${!k || taken}>Add limit<//>
      <${Button} variant="quiet" onClick=${() => { setAdding(false); setLabel(""); }}>Cancel<//>
      ${taken ? html`<span class="ja-warn">${k} is already a limit</span>` : html`<span class="ja-saves">Saves to .journeys/${file}</span>`}
    </div>` : null}
    ${list.length ? html`<ul class="ja-people-list">${list.map(([id, v]) => {
      const us = uses(id);
      return html`<li key=${id} class="ja-people-row" data-limit=${id}>
        <div class="ja-people-main"><strong><${EditField} value=${v.label} file=${file} path=${`/limits/${esc(id)}/label`} label=${`Limit ${id} label`}
          onSave=${saveAt(store, file, `/limits/${esc(id)}/label`)} placeholder=${id} /></strong> <code class="ja-key">${id}</code>
          <div class="ja-muted">${us.length ? html`Checked in ${us.map((u, i) => html`${i ? ", " : ""}<a href=${href("uc", u.id, "definition")}>${u.title || u.id}</a>`)}` : "No step checks it yet."}</div></div>
        <${DeleteButton} icon path=${`/limits/${esc(id)}`} base=${p.limits[id]} name=${`Delete the limit ${v.label || id}`} done=${`Deleted the limit "${v.label || id}"`} />
      </li>`;
    })}</ul>` : html`<p class="ja-muted">No limits yet.</p>`}
  </section>`;
}
const allSteps = (u) => [...(Array.isArray(u.steps) ? u.steps : []), ...(Array.isArray(u.extensions) ? u.extensions : []).flatMap((e) => (Array.isArray(e.steps) ? e.steps : []))].filter(isObj);

// ---- the list

function AddCondition({ data, onDone }) {
  const store = useStore();
  const p = data.project || {};
  const [label, setLabel] = useState("");
  const file = data.sources.project;
  const id = slugOf(label);
  const taken = isObj(p.conditions) && id in p.conditions;
  async function add() {
    if (!id || taken) return;
    const value = { label: label.trim() };
    const r = await act(() => store.edit(isObj(p.conditions) ? { op: "add", file, path: `/conditions/${esc(id)}`, value } : { op: "add", file, path: "/conditions", value: { [id]: value } }),
      `Added condition ${label.trim()}`, store.undo);
    if (r) { setLabel(""); onDone(); }
  }
  return html`<div class="ja-add-form" role="group" aria-label="New condition">
    <input autofocus class="ja-input" aria-label="New condition" placeholder="Offline, notifications off, first run…" value=${label}
      onInput=${(e) => setLabel(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); if (e.key === "Escape") onDone(); }} />
    <${Button} variant="primary" onClick=${add} disabled=${!id || taken}>Add condition<//>
    <${Button} variant="quiet" onClick=${onDone}>Cancel<//>
    ${taken ? html`<span class="ja-warn">${id} already exists</span>` : html`<span class="ja-saves">Saves to .journeys/${file}; set its scope next</span>`}
  </div>`;
}

/** The status column: the product's answer, or per use case "open in N · handled in M". */
function StatusCell({ data, c, cd }) {
  if (!hasScope(cd)) return html`<${Chip} tone="open">No scope<//>`;
  const keys = conditionKeys(c, cd);
  if (!perUseCase(cd)) {
    const cq = (data.derived || {}).conditionQuestions || {};
    return html`${keys.map((k, i) => html`${i ? " " : ""}<span key=${k}>${keys.length > 1 ? `${k.split("=")[1]}: ` : ""}<${StatusWord} status=${cq[k] || "open"} /></span>`)}`;
  }
  const counts = new Map();
  for (const u of Object.values(((data.derived || {}).useCases) || {}))
    for (const x of u.candidates || []) if (keys.includes(x.key)) counts.set(x.status, (counts.get(x.status) || 0) + 1);
  if (!counts.size) return html`<span class="ja-muted">asked in no use case</span>`;
  const order = ["open", "handled", "rule", "not-applicable", "elsewhere"];
  return html`${[...counts].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([s, n], i) => html`${i ? " · " : ""}<span key=${s} class="ja-nowrap"><${StatusWord} status=${s} /> in ${n}</span>`)}`;
}

export function Conditions({ route }) {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const [adding, setAdding] = useState(false);
  const model = useMemo(() => { try { return createModel(p, data.useCases || []); } catch { return null; } }, [data]);
  const list = entries(p.conditions).map(([c, cd]) => [c, isObj(cd) ? cd : {}]);
  const chosen = route.params.c;
  const pick = list.find(([c]) => c === chosen);
  return html`<section class="ja-cond">
    <div class="ja-lens-head">
      <div>
        <h1 class="ja-h1">Conditions</h1>
        <p class="ja-lede">Named situations that can hold at any step: offline, notifications off, first run. A condition is asked once for the product unless it is set to vary by use case; then it is asked in each use case in its scope. A condition with no scope asks you to set one before it asks anything.</p>
      </div>
      ${store.state.writable && !adding ? html`<${Button} onClick=${() => setAdding(true)}>+ Condition<//>` : null}
    </div>
    ${adding ? html`<${AddCondition} data=${data} onDone=${() => setAdding(false)} />` : null}
    ${list.length ? html`<div class="ja-table-wrap"><table class="ja-table">
      <thead><tr><th scope="col">Condition</th><th scope="col">Values</th><th scope="col">Applies to</th><th scope="col">Asked</th><th scope="col">Status</th></tr></thead>
      <tbody>${list.map(([c, cd]) => html`<tr key=${c} data-condition=${c} class=${c === chosen ? "is-here" : ""}
          onClick=${(e) => { if (!e.target.closest("a,button")) location.hash = href("conditions", null, null, { c }); }}>
        <th scope="row"><a class="ja-uc-link" href=${href("conditions", null, null, { c })} aria-current=${c === chosen ? "true" : undefined}>${cd.label || c}</a></th>
        <td>${cd.values && cd.values.length ? cd.values.join(" / ") : "on / off"}</td>
        <td>${hasScope(cd) ? scopeWords(p, cd) : html`<span class="ja-muted">Not set</span>`}</td>
        <td>${!hasScope(cd) ? html`<span class="ja-muted">Not until scoped</span>` : perUseCase(cd) ? "Per use case" : "Once for the product"}</td>
        <td><${StatusCell} data=${data} c=${c} cd=${cd} /></td>
      </tr>`)}</tbody>
    </table></div>` : html`<${Empty} title="No conditions yet">Add one: a fact about the world, the device or the account, such as offline.<//>`}
    ${chosen && !pick ? html`<${Empty} title="No such condition">${chosen} is not in project.json.<//>` : null}
    ${pick ? html`<${Detail} key=${pick[0]} data=${data} c=${pick[0]} cd=${pick[1]} model=${model} />` : null}
    <${Limits} data=${data} />
  </section>`;
}
