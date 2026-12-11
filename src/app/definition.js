// The Definition tab of a use case (spec: "The explorer", "What the owner edits directly"): everything in the use case
// file. Title, trigger, outcome, step action and response, extension `when` and a decision's reason edit in place;
// decisions have Review and Reopen; goal titles and persona labels edit where they are shown; Ask Claude sends a request.
import { html, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href } from "./router.js";
import { AskClaude, Button, Chip, EditField, RequestList, act, StatusWord, esc, saveAt, showToast } from "./ui.js";
import { numbers, mainOf, extsOf, extStepsOf, stepId } from "./numbers.js";
import { LayerChips, areaOf, areaLabel, personaLabel, personasOf } from "./use-cases.js";
import { AddStep, AreaPick, areasOf, DeleteUseCase, ExtensionEdit, ExtensionForm, ExtensionTools, GoalPick, StepDetails, StepTools } from "./authoring.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const SHOWN = new Set(["id", "title", "goal", "personas", "status", "statusNote", "level", "group", "trigger", "outcome", "frequency", "evidence", "start", "steps", "extensions", "decisions"]);
const setKey = (file, path, now, value) => (value === undefined ? { op: "remove", file, path, base: now }
  : now === undefined ? { op: "add", file, path, value } : { op: "replace", file, path, base: now, value });
const CADENCE = [["", "Not said"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["rarely", "Rarely"], ["unknown", "Unknown"]];
const ACTIVE = new Set(["queued", "working", "question", "failed", "done"]);

let nextId = 0;
/** A part of the page with a heading that names it (role region). */
function Part({ title, after, children, cls = "" }) {
  const [id] = useState(() => `ja-def-${++nextId}`);
  return html`<section class=${`ja-part ${cls}`} aria-labelledby=${id}>
    <div class="ja-part-head"><h2 id=${id} class="ja-h2">${title}</h2>${after}</div>
    ${children}
  </section>`;
}

const actorLabel = (p, a) => {
  if (!a) return null;
  const base = String(a).split("#")[0];
  const d = (isObj(p.personas) && p.personas[base]) || (isObj(p.actors) && p.actors[base]);
  const name = (isObj(d) && d.label) || (base === "system" ? "System" : base);
  return a.includes("#") ? `${name} (${a.slice(a.indexOf("#") + 1)})` : name;
};
const useCaseTitle = (data, id) => ((data.useCases || []).find((u) => u.id === id) || {}).title || id;
const where = (sc, st) => (sc ? (st ? `${sc} › ${st}` : sc) : null);
const brief = (v) => (typeof v === "string" ? v : JSON.stringify(v));

/** The small facts under a step: who acts, where, what it changes. */
function StepMeta({ data, st, prevActor }) {
  const p = data.project || {};
  const bits = [];
  const actor = st.actor && st.actor !== prevActor ? actorLabel(p, st.actor) : null;
  if (actor) bits.push(html`<span class="ja-meta-actor">${actor}</span>`);
  const at = where(st.screen, st.screenState);
  if (at) bits.push(html`<span title="Where the action happens">${at}</span>`);
  if (st.ends && (st.ends.screen || st.ends.screenState)) bits.push(html`<span title="Where the step leaves the viewer">→ ${where(st.ends.screen || st.screen, st.ends.screenState)}</span>`);
  for (const t of st.transitions || []) if (isObj(t)) bits.push(html`<span class="ja-meta-tr">${t.object}: ${t.from ?? "…"} → ${t.to}</span>`);
  if (st.requires) bits.push(html`<span>needs ${st.requires}</span>`);
  if ((st.uses || []).length) bits.push(html`<span>uses ${st.uses.map((u) => actorLabel(p, u)).join(", ")}</span>`);
  if ((st.inputs || []).length) bits.push(html`<span>enters ${st.inputs.join(", ")}</span>`);
  // checks: limit names (strings) and the step's test checks (objects, for export, drift and check).
  const limits = (st.checks || []).filter((c) => typeof c === "string"), tests = (st.checks || []).filter(isObj).length;
  if (limits.length) bits.push(html`<span>checks ${limits.join(", ")}</span>`);
  if (tests) bits.push(html`<span>${tests} test check${tests === 1 ? "" : "s"}</span>`);
  if (st.optional) bits.push(html`<span>optional</span>`);
  for (const v of st.views || []) if (isObj(v)) bits.push(html`<span>${actorLabel(p, v.viewer)} sees ${where(v.screen, v.screenState)}</span>`);
  if (!bits.length) return null;
  return html`<div class="ja-step-meta">${bits.map((b, i) => html`${i ? html`<span aria-hidden="true"> · </span>` : null}${b}`)}</div>`;
}

/**
 * A list of steps (the main scenario or an extension's) with its controls: each step can move up or down, be deleted,
 * or have a step added after it. list: the JSON Pointer of the array; prefix: of default step ids; numOf(id): the
 * number shown; next(n): the number a step added after step n would get.
 */
function StepList({ data, file, steps, list, prefix = "s", numOf, cls = "ja-steps", actor, useCase }) {
  const store = useStore();
  const [adding, setAdding] = useState(undefined);   // the id the add box sits after (null: first); undefined: closed
  const [detailsOf, setDetailsOf] = useState(null);   // the id of the step whose details are open
  const ids = steps.map((st, i) => stepId(st, i, prefix));
  let prev = null;
  const box = (after, i) => html`<${AddStep} key="add" file=${file} list=${list} ids=${ids} after=${after} prefix=${prefix}
    actor=${(i >= 0 ? steps[i].actor : null) || actor} number=${i >= 0 ? `${i + 2}` : "1"} onMoved=${setAdding} onClose=${() => setAdding(undefined)} />`;
  return html`<ol class=${cls}>
    ${adding === null ? box(null, -1) : null}
    ${steps.map((st, i) => {
      const id = ids[i];
      const full = { ...st, id };
      const el = html`<${Step} key=${id} data=${data} file=${file} st=${full} n=${numOf(id)} path=${`${list}/@${esc(id)}`} prevActor=${prev}
        details=${detailsOf === id ? html`<${StepDetails} file=${file} path=${`${list}/@${esc(id)}`} st=${st} n=${numOf(id)} useCase=${useCase} onDone=${() => setDetailsOf(null)} />` : null}
        tools=${html`<${StepTools} file=${file} list=${list} ids=${ids} i=${i} n=${numOf(id)} step=${full} onAdd=${() => setAdding(id)}
          onDetails=${() => setDetailsOf(detailsOf === id ? null : id)} />`} />`;
      prev = st.actor || prev;
      return adding === id ? [el, box(id, i)] : el;
    })}
    ${!steps.length && adding === undefined && store.state.writable ? html`<li class="ja-step ja-step-add"><span class="ja-step-n" aria-hidden="true">+</span>
      <div class="ja-step-body"><${Button} onClick=${() => setAdding(null)}>Add the first step<//></div></li>` : null}
  </ol>`;
}

/** One step: its number, action and response (each edited in place), its facts and its controls. */
function Step({ data, file, st, n, path, prevActor, tools, details }) {
  const store = useStore();
  const inc = st.include;
  return html`<li class="ja-step" id=${`step-${st.id}`}>
    <span class="ja-step-n" aria-hidden="true">${n}</span>
    <div class="ja-step-body">
      <span class="ja-sr">Step ${n}: </span>
      ${inc ? html`<div class="ja-step-include">Includes <a href=${href("uc", inc, "definition")}>${useCaseTitle(data, inc)}</a>${
        st.from || st.to ? html` <span class="ja-muted">(${st.from ? `from ${st.from}` : ""}${st.from && st.to ? " " : ""}${st.to ? `to ${st.to}` : ""})</span>` : null}</div>` : null}
      ${!inc || st.action ? html`<div class="ja-step-action"><${EditField} value=${st.action} file=${file} path=${`${path}/action`} label=${`Step ${n} action`}
        onSave=${saveAt(store, file, `${path}/action`)} placeholder="No action" /></div>` : null}
      ${!inc || st.response ? html`<div class="ja-step-response"><${EditField} value=${st.response} file=${file} path=${`${path}/response`} label=${`Step ${n} response`}
        onSave=${saveAt(store, file, `${path}/response`)} placeholder="No response written" /></div>` : null}
      <${StepMeta} data=${data} st=${st} prevActor=${prevActor} />
      ${details}
      ${st.note ? html`<div class="ja-muted ja-step-note">${st.note}</div>` : null}
    </div>
    ${tools}
  </li>`;
}

/** How an extension ends, in words, with links for rejoins and continues. */
function ExtEnd({ data, uc, nums, e }) {
  const end = isObj(e.end) ? e.end : {};
  const at = Array.isArray(e.at) ? e.at[0] : String(e.at ?? "");
  const single = !Array.isArray(e.at) && e.at !== "*" && !String(e.at).includes("..");
  /** The step after `at` in its own list (main or the parent extension). */
  const after = () => {
    const lists = [mainOf(uc).map((st, i) => stepId(st, i)), ...extsOf(uc).map((x) => extStepsOf(x).map((st, i) => stepId(st, i, `${x.id}.`)))];
    for (const l of lists) { const i = l.indexOf(at); if (i >= 0) return l[i + 1] || null; }
    return null;
  };
  const num = (ref) => nums.step.get(String(ref)) || String(ref);
  if ("rejoin" in end) {
    const r = end.rejoin;
    if (r === "next" || r === "resume") {
      if (!single) return html`<span>Rejoins after the step it left</span>`;
      const nx = after();
      return html`<span>${nx ? `Rejoins at step ${num(nx)}` : "Rejoins: the use case then ends"}</span>`;
    }
    if (r === "retry") return html`<span>Back to ${single ? `step ${num(at)}` : "the step it left"}, again</span>`;
    const back = nums.anchor.get(e.id) >= 0 && mainOf(uc).findIndex((st, i) => stepId(st, i) === String(r)) <= nums.anchor.get(e.id);
    return html`<span>Rejoins at step ${num(r)}${back ? " (goes back)" : ""}</span>`;
  }
  const outcome = end.outcome ? html`<${Chip} tone=${end.outcome === "success" ? "ok" : "alert"}>${end.outcome === "success" ? "Success" : "Failure"}<//>` : null;
  if (end.continues) return html`<span>Continues in <a href=${href("uc", end.continues, "definition")}>${useCaseTitle(data, end.continues)}</a>${outcome ? html` ${outcome}` : null}${end.text ? html` <span>${end.text}</span>` : null}</span>`;
  if (end.outcome || end.text) return html`<span>Ends ${outcome}${end.text ? html` <span>${end.text}</span>` : null}</span>`;
  return html`<span class="ja-muted">No end written</span>`;
}

function Extension({ data, uc, file, nums, e }) {
  const store = useStore();
  const label = nums.ext.get(e.id);
  const path = `/extensions/@${esc(e.id)}`;
  const facts = [];
  if (e.mode && e.mode !== "instead") facts.push(e.mode === "after" ? "after the step" : "alters the step");
  if (e.on) facts.push(`on ${e.on}`);
  if (isObj(e.start) && isObj(e.start.objects)) facts.push(`starts with ${Object.entries(e.start.objects).map(([o, s]) => `${o} ${s}`).join(", ")}`);
  if (isObj(e.start) && e.start.conditions) facts.push(`assumes ${brief(e.start.conditions)}`);
  if (Array.isArray(e.answers) && e.answers.length) facts.push(`answers ${e.answers.join(", ")}`);
  if (e.status) facts.push(e.status);
  const [editing, setEditing] = useState(false);
  return html`<li class="ja-ext" id=${`ext-${e.id}`}>
    <div class="ja-ext-head">
      <span class="ja-ext-n">${label}</span>
      <span class="ja-ext-when"><${EditField} value=${e.when} file=${file} path=${`${path}/when`} label=${`Extension ${label} when`}
        onSave=${saveAt(store, file, `${path}/when`)} placeholder="No condition written" /></span>
      <span class="ja-ext-id">${e.id}</span>
      <${ExtensionTools} uc=${uc} file=${file} e=${e} label=${label} onEdit=${() => setEditing(!editing)} />
    </div>
    ${facts.length ? html`<div class="ja-step-meta">${facts.join(" · ")}</div>` : null}
    <${StepList} data=${data} file=${file} useCase=${uc.id} steps=${extStepsOf(e)} list=${`${path}/steps`} prefix=${`${e.id}.`} numOf=${(id) => nums.step.get(id) || id} cls="ja-steps ja-ext-steps" />
    <div class="ja-ext-end"><span class="ja-cap">End</span> <${ExtEnd} data=${data} uc=${uc} nums=${nums} e=${e} /></div>
    ${editing ? html`<${ExtensionEdit} uc=${uc} file=${file} e=${e} label=${label} onDone=${() => setEditing(false)} />` : null}
  </li>`;
}

const DECISION_WORD = { "not-applicable": "not-applicable", elsewhere: "elsewhere", open: "open" };

function Decision({ data, uc, file, k, dec, question }) {
  const store = useStore();
  const path = `/decisions/${esc(k)}`;
  const run = async (f, done) => {
    try {
      const r = await f();
      if (r.ok) showToast({ text: done, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
      else showToast({ text: `Not saved: ${r.error || (r.refused || []).join("; ") || "it changed since"}` });
    } catch (e) { showToast({ text: `Not saved: ${e.message}` }); }
  };
  const unreviewed = dec.by === "claude" && dec.reviewed === false;
  return html`<li class="ja-decision">
    <div class="ja-decision-head">
      <${StatusWord} status=${DECISION_WORD[dec.decision] || dec.decision} />
      ${dec.decision === "open" ? html`<span class="ja-muted">kept open</span>` : null}
      ${dec.decision === "elsewhere" && dec.useCase ? html`<span>answered in <a href=${href("uc", dec.useCase, "definition")}>${useCaseTitle(data, dec.useCase)}</a></span>` : null}
      <span class="ja-decision-q">${question || html`<span class="ja-muted">No longer asked here</span>`}</span>
      <code class="ja-key">${k}</code>
    </div>
    <div class="ja-decision-reason"><${EditField} value=${dec.reason} file=${file} path=${`${path}/reason`} label=${`Reason for ${k}`}
      onSave=${saveAt(store, file, `${path}/reason`)} placeholder="No reason given" /></div>
    <div class="ja-row ja-decision-foot">
      <span class="ja-muted">by ${dec.by === "claude" ? "Claude" : "you"}</span>
      ${unreviewed ? html`<${Chip} tone="draft">Unreviewed<//>` : null}
      ${store.state.writable && unreviewed ? html`<${Button} onClick=${() => run(() => store.review({ useCase: uc.id, key: k }), "Reviewed")}>Review<//>` : null}
      ${store.state.writable ? html`<${Button} variant="quiet" onClick=${() => run(() => store.decide({ useCase: uc.id, key: k, decision: null }), "Reopened")}>Reopen<//>` : null}
    </div>
  </li>`;
}

function Trigger({ data, file, uc }) {
  const store = useStore();
  const t = uc.trigger;
  const wr = store.state.writable;
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const list = Array.isArray(t) ? t : t ? [t] : [];
  const textOf = (x) => (isObj(x) ? x.text : x);
  const asObj = (x) => (isObj(x) ? x : { text: x });
  async function add() {
    const v = text.trim();
    if (!v) return;
    // A second trigger turns a trigger written as one sentence into a list.
    if (await act(() => store.edit(setKey(file, "/trigger", t, [...list.map(asObj), { text: v }])), "Added a trigger", store.undo)) { setText(""); setAdding(false); }
  }
  const more = wr ? (adding ? html`<div class="ja-row ja-trigger-add"><input class="ja-input" aria-label="New trigger" placeholder="Another way this starts" value=${text} autofocus
      onInput=${(e) => setText(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Enter") add(); if (e.key === "Escape") setAdding(false); }} />
      <${Button} disabled=${!text.trim()} onClick=${add}>Add<//><${Button} variant="quiet" onClick=${() => setAdding(false)}>Cancel<//></div>`
    : html`<button type="button" class="ja-link" onClick=${() => setAdding(true)}>Add a trigger</button>`) : null;
  if (!Array.isArray(t)) return html`<${EditField} value=${t} file=${file} path="/trigger" label="Trigger" multiline
    onSave=${saveAt(store, file, "/trigger")} placeholder="No trigger written" />${t ? html`<div>${more}</div>` : null}`;
  return html`<ul class="ja-triggers">${t.map((x, i) => html`<li key=${i}><${EditField} value=${textOf(x)} file=${file} path="/trigger" label=${`Trigger ${i + 1}`} multiline
    onSave=${(v) => store.edit({ op: "replace", file, path: "/trigger", base: t, value: t.map((y, j) => (j !== i ? y : isObj(y) ? { ...y, text: v } : v)) })} />
    ${wr && t.length > 1 ? html`<button type="button" class="ja-pen" aria-label=${`Delete trigger ${i + 1}`} title=${`Delete trigger ${i + 1}`}
      onClick=${() => act(() => store.edit({ op: "replace", file, path: "/trigger", base: t, value: t.filter((y, j) => j !== i) }), "Deleted the trigger", store.undo)}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg></button>` : null}</li>`)}</ul>${more}`;
}

/** Where the use case starts: the state each object is already in, and the conditions that already hold. */
function StartsFrom({ data, file, uc }) {
  const store = useStore();
  const p = data.project || {};
  const wr = store.state.writable;
  const start = isObj(uc.start) ? uc.start : {};
  const objs = Object.entries(isObj(p.objects) ? p.objects : {}).filter(([, o]) => isObj(o));
  const conds = Object.entries(isObj(p.conditions) ? p.conditions : {});
  const so = isObj(start.objects) ? start.objects : {};
  const listed = Array.isArray(start.conditions) ? start.conditions : [];
  const byValue = isObj(start.conditions);
  if (!wr && !isObj(uc.start)) return null;
  if (!objs.length && !conds.length && !isObj(uc.start)) return null;
  const save = (next, done) => {
    const clean = { ...next };
    if (isObj(clean.objects) && !Object.keys(clean.objects).length) delete clean.objects;
    if (Array.isArray(clean.conditions) && !clean.conditions.length) delete clean.conditions;
    return act(() => store.edit(setKey(file, "/start", uc.start, Object.keys(clean).length ? clean : undefined)), done, store.undo);
  };
  const label = (k, o) => (isObj(o) && o.label) || k;
  const setObj = (k, o, v) => { const objects = { ...so }; if (v) objects[k] = v; else delete objects[k]; save({ ...start, objects }, v ? `Starts with ${label(k, o)}: ${v === "none" ? "none yet" : v}` : `${label(k, o)} at the start is not said`); };
  const setCond = (k, c, on) => save({ ...start, conditions: on ? [...listed, k] : listed.filter((x) => x !== k) }, `${on ? "Starts" : "No longer starts"} ${label(k, c)}`);
  const seed = (t) => { const v = t.trim(); const next = { ...start }; if (v) next.seed = v; else delete next.seed; return store.edit(setKey(file, "/start", uc.start, Object.keys(next).length ? next : undefined)); };
  return html`<${Part} title="Starts from" after=${html`<span class="ja-muted">what is already true at step 1</span>`}>
    ${objs.length ? html`<div class="ja-start-grid">${objs.map(([k, o]) => html`<label key=${k} class="ja-start-row"><span>${label(k, o)}</span>
      ${wr ? html`<select class="ja-input" aria-label=${`${label(k, o)} at the start`} value=${so[k] || ""} onChange=${(e) => setObj(k, o, e.currentTarget.value)}>
        <option value="">Not said</option><option value="none">None yet</option>
        ${Object.entries(isObj(o.states) ? o.states : {}).map(([s, sd]) => html`<option key=${s} value=${s}>${(isObj(sd) && sd.label) || s}</option>`)}
        ${so[k] && so[k] !== "none" && !(isObj(o.states) && so[k] in o.states) ? html`<option value=${so[k]}>${so[k]} (not declared)</option>` : null}
      </select>` : html`<span>${so[k] || "Not said"}</span>`}</label>`)}</div>` : null}
    ${conds.length ? (byValue ? html`<p class="ja-muted">Conditions at the start: ${Object.entries(start.conditions).map(([k, v]) => `${label(k, p.conditions[k])} = ${v}`).join(", ")} (as written in the file)</p>`
      : html`<div class="ja-row ja-start-conds"><span class="ja-muted">Already true:</span>${conds.map(([k, c]) => html`<label key=${k} class="ja-check"><input type="checkbox" disabled=${!wr} checked=${listed.includes(k)}
        onChange=${(e) => setCond(k, c, e.currentTarget.checked)} /> ${label(k, c)}</label>`)}</div>`) : null}
    <div class="ja-start-row"><span>Seed</span><${EditField} value=${start.seed} file=${file} path="/start" label="Seed" onSave=${seed} placeholder="None: the name the running app is seeded with" /></div>
  <//>`;
}

/** The facts at the top: goal, personas, status, product area, layers. */
function Facts({ data, uc }) {
  const store = useStore();
  const p = data.project || {};
  const pf = data.sources.project;
  const g = uc.goal && isObj(p.goals) ? p.goals[uc.goal] : null;
  const ps = personasOf(p, uc);
  const d = ((data.derived || {}).useCases || {})[uc.id] || {};
  const open = (d.candidates || []).filter((c) => c.status === "open").length;
  const area = areaOf(uc);
  const [moving, setMoving] = useState(false);
  const [areaMoving, setAreaMoving] = useState(false);
  const file = (data.sources || {})[uc.id];
  const wr = store.state.writable;
  const title = uc.title || uc.id;
  const freq = isObj(uc.frequency) ? uc.frequency : {};
  const optional = (path, now) => (t) => store.edit(setKey(file, path, now, t.trim() || undefined));
  /** A sub-function has no goal: becoming one drops the goal, and becoming a use case again asks for one. */
  const setLevel = async (v) => {
    if (v === "subfunction") {
      await act(async () => {
        if (uc.goal !== undefined) { const r = await store.edit({ op: "remove", file, path: "/goal", base: uc.goal }); if (!r || !r.ok) return r; }
        return store.edit(setKey(file, "/level", uc.level, "subfunction"));
      }, `${title} is a sub-function`, store.undo);
    } else if (await act(() => store.edit(setKey(file, "/level", uc.level, undefined)), `${title} is a use case. Give it a goal.`, store.undo)) setMoving(true);
  };
  const move = store.state.writable && !moving ? html` <button type="button" class="ja-pen ja-pen-move" aria-label="Change the goal" title="Change the goal" onClick=${() => setMoving(true)}>
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4" /></svg></button>` : null;
  return html`<dl class="ja-facts">
    <div><dt>Level</dt><dd>${wr ? html`<select class="ja-input ja-short" aria-label="Level of this use case" value=${uc.level || ""} onChange=${(e) => setLevel(e.currentTarget.value)}>
      <option value="">Use case</option><option value="subfunction">Sub-function</option></select>` : uc.level === "subfunction" ? "Sub-function" : "Use case"}
      ${uc.level === "subfunction" ? html`<span class="ja-saves">Has no goal of its own. Other use cases include it as one step.</span>` : null}</dd></div>
    ${uc.level === "subfunction" ? null : html`<div><dt>Goal</dt><dd>${moving ? html`<${GoalPick} uc=${uc} file=${file} onDone=${() => setMoving(false)} />` : html`${g
      ? html`<${EditField} value=${g.title} file=${pf} path=${`/goals/${esc(uc.goal)}/title`} label=${`Goal ${uc.goal}`} onSave=${saveAt(store, pf, `/goals/${esc(uc.goal)}/title`)} placeholder=${uc.goal} />`
      : html`<span class="ja-muted">${uc.goal || "None"}</span>`}${move}`}</dd></div>`}
    <div><dt>${ps.length === 1 ? "Persona" : "Personas"}</dt><dd class="ja-row">${ps.length ? ps.map((k) => isObj(p.personas) && isObj(p.personas[k])
      ? html`<${EditField} key=${k} value=${p.personas[k].label} file=${pf} path=${`/personas/${esc(k)}/label`} label=${`Persona ${k}`} onSave=${saveAt(store, pf, `/personas/${esc(k)}/label`)} placeholder=${k} />`
      : html`<span key=${k}>${personaLabel(p, k)}</span>`) : html`<span class="ja-muted">None</span>`}</dd></div>
    <div><dt>Status</dt><dd>${wr ? html`<select class="ja-input ja-short" aria-label="Status of this use case" value=${uc.status || "wanted"}
        onChange=${(e) => { const v = e.currentTarget.value; act(() => store.edit(setKey(file, "/status", uc.status, v)), `${title} ${v === "exists" ? "exists in the product" : "is wanted, not built"}`, store.undo); }}>
        <option value="wanted">Wanted</option><option value="exists">Exists</option></select>` : html`<${StatusWord} status=${uc.status || "wanted"} />`}
      <${EditField} value=${uc.statusNote} file=${file} path="/statusNote" label="Status note" onSave=${optional("/statusNote", uc.statusNote)} placeholder="No note" /></dd></div>
    <div><dt>How often</dt><dd>${wr ? html`<select class="ja-input ja-short" aria-label="How often it happens" value=${freq.cadence || ""}
        onChange=${(e) => { const v = e.currentTarget.value; const next = { ...freq }; if (v) next.cadence = v; else delete next.cadence;
          act(() => store.edit(setKey(file, "/frequency", uc.frequency, Object.keys(next).length ? next : undefined)), v ? `Happens ${v === "unknown" ? "at an unknown rate" : v}` : "How often is not said", store.undo); }}>
        ${CADENCE.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}</select>` : (CADENCE.find(([k]) => k === (freq.cadence || "")) || CADENCE[0])[1]}</dd></div>
    <div class="ja-fact-wide"><dt>Evidence</dt><dd><${EditField} value=${typeof uc.evidence === "string" ? uc.evidence : uc.evidence === undefined ? undefined : JSON.stringify(uc.evidence)} file=${file} path="/evidence" label="Evidence" multiline
      onSave=${optional("/evidence", uc.evidence)} placeholder="None: how you know this use case is real" /></dd></div>
    ${area || areasOf(p).length ? html`<div><dt>Product area</dt><dd>${areaMoving ? html`<${AreaPick} uc=${uc} file=${file} onDone=${() => setAreaMoving(false)} />`
      : html`${area ? areaLabel(p, area) : html`<span class="ja-muted">None</span>`}${store.state.writable && areasOf(p).length ? html` <button type="button" class="ja-pen ja-pen-move" aria-label="Change the product area" title="Change the product area" onClick=${() => setAreaMoving(true)}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4" /></svg></button>` : null}`}</dd></div>` : null}
    <div><dt>Layers</dt><dd><${LayerChips} layers=${d.layers || ["sketch"]} /></dd></div>
    <div><dt>Open branches</dt><dd>${open ? html`<a href=${href("coverage", null, null, { uc: uc.id })}>${open} open</a>` : html`<span class="ja-muted">none open</span>`}</dd></div>
  </dl>`;
}

export function Definition({ useCase: uc }) {
  const store = useStore();
  const data = store.state.data;
  const file = (data.sources || {})[uc.id];
  const nums = numbers(uc);
  const exts = new Map(extsOf(uc).map((e) => [e.id, e]));
  const d = ((data.derived || {}).useCases || {})[uc.id] || {};
  const questions = new Map((d.candidates || []).map((c) => [c.key, c.question]));
  const decisions = Object.entries(isObj(uc.decisions) ? uc.decisions : {}).filter(([, v]) => isObj(v));
  const requests = (data.requests || []).filter((r) => isObj(r.scope) && r.scope.useCase === uc.id && ACTIVE.has(r.status));
  const rest = Object.entries(uc).filter(([k]) => !SHOWN.has(k));
  const [addExt, setAddExt] = useState(false);
  return html`<div class="ja-def">
    <${Facts} data=${data} uc=${uc} />
    <div class="ja-def-pair">
      <div><h2 class="ja-cap ja-field-cap">Trigger</h2><${Trigger} data=${data} file=${file} uc=${uc} /></div>
      <div><h2 class="ja-cap ja-field-cap">Outcome</h2><${EditField} value=${uc.outcome} file=${file} path="/outcome" label="Outcome" multiline
        onSave=${saveAt(store, file, "/outcome")} placeholder="No outcome written" /></div>
    </div>

    <${StartsFrom} data=${data} file=${file} uc=${uc} />

    <${Part} title="Main scenario" after=${html`<span class="ja-muted">${mainOf(uc).length} steps</span>`}>
      <${StepList} data=${data} file=${file} useCase=${uc.id} steps=${mainOf(uc)} list="/steps" numOf=${(id) => nums.step.get(id) || id} />
      ${(uc.repeat || []).map((r, i) => isObj(r) ? html`<p key=${i} class="ja-muted">Repeats from step ${nums.step.get(r.from) || r.from} to ${nums.step.get(r.to) || r.to}${r.until ? ` until: ${r.until}` : ""}</p>` : null)}
    <//>

    <${Part} title="Extensions" cls="ja-exts" after=${html`<span class="ja-muted">${exts.size ? `${exts.size}, numbered from the step where each starts` : "none yet"}</span>`}>
      ${exts.size ? html`<ol class="ja-ext-list">${nums.order.map((id) => html`<${Extension} key=${id} data=${data} uc=${uc} file=${file} nums=${nums} e=${exts.get(id)} />`)}</ol>`
        : html`<p class="ja-muted">No extension is written. An extension is what else can happen at a step: the book is already on the list, there is no signal.</p>`}
      ${store.state.writable && mainOf(uc).length ? (addExt ? html`<${ExtensionForm} uc=${uc} file=${file} onDone=${() => setAddExt(false)} />`
        : html`<div class="ja-row"><${Button} onClick=${() => setAddExt(true)}>Add extension<//></div>`) : null}
    <//>

    <${Part} title="Decisions" after=${html`<span class="ja-muted">${decisions.length ? `${decisions.length} answered` : "none"}</span>`}>
      ${decisions.length ? html`<ul class="ja-decisions">${decisions.map(([k, v]) => html`<${Decision} key=${k} data=${data} uc=${uc} file=${file} k=${k} dec=${v} question=${questions.get(k)} />`)}</ul>`
        : html`<p class="ja-muted">No decision yet. Decide open branches in Coverage.</p>`}
    <//>

    ${rest.length ? html`<${Part} title="More in the file">
      <dl class="ja-rest">${rest.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd><code>${brief(v)}</code></dd></div>`)}</dl>
    <//>` : null}

    ${store.state.writable || requests.length ? html`<${Part} title="Ask Claude" cls="ja-ask-part">
      <${AskClaude} kind="ask" scope=${{ useCase: uc.id }} label="Ask Claude about this use case"
        placeholder="A question, or a change you want drafted (a new extension, steps to reorder)" />
      <${RequestList} requests=${requests} />
    <//>` : null}

    ${store.state.writable ? html`<${Part} title="Delete" cls="ja-delete-part"><${DeleteUseCase} uc=${uc} file=${file} /><//>` : null}
  </div>`;
}
