// Authoring by hand (spec: "What the owner edits directly"): start a model from nothing, write a use case as a sketch
// (a title and one action per line), and add, move and delete steps. Each save is one direct edit with an Undo.
import { html, useLayoutEffect, useRef, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href, navigate } from "./router.js";
import { Button, act, esc, showToast, slugOf } from "./ui.js";
import { numbers } from "./numbers.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** A key for something named by the owner: the first three words of its name, and a number when that is taken. */
export function keyFor(name, taken = {}, fallback = "item") {
  const base = slugOf(name).split("-").filter(Boolean).slice(0, 3).join("-") || fallback;
  let k = base;
  for (let n = 2; has(taken, k); n++) k = `${base}-${n}`;
  return k;
}

/** The next free id uc-<area>-NN, where area is the first word of the goal's key (or "main"). */
export function newUseCaseId(useCases, goal) {
  const area = slugOf(goal || "").split("-")[0] || "main";
  const used = new Set((useCases || []).map((u) => u.id));
  for (let n = 1; ; n++) { const id = `uc-${area}-${String(n).padStart(2, "0")}`; if (!used.has(id)) return id; }
}

/** The non-empty lines of a text box, trimmed, without list markers ("1. ", "- "). */
export const linesOf = (text) => String(text || "").split("\n").map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "").trim()).filter(Boolean);

/** A sketch: the smallest use case that is worth saving. */
export function sketchOf({ id, title, goal, persona, steps }) {
  return { id, title: title.trim(), ...(goal ? { goal } : {}), ...(persona ? { personas: [persona] } : {}), steps: linesOf(steps).map((action) => ({ action })) };
}

/** The edit that adds key to the object at /<part> of project.json, making the object when the file has none. */
function addTo(data, part, key, value) {
  const file = data.sources.project;
  return isObj((data.project || {})[part]) ? { op: "add", file, path: `/${part}/${esc(key)}`, value } : { op: "add", file, path: `/${part}`, value: { [key]: value } };
}

const why = (r) => (r && (r.error || (r.refused || []).join("; "))) || "it changed since";

/** The two fields of a sketch. */
function SketchFields({ title, setTitle, steps, setSteps, focus = false, onSubmit }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (focus && ref.current) ref.current.focus(); }, []);
  const [id] = useState(() => `ja-sk${Math.random().toString(36).slice(2, 8)}`);
  return html`
    <label class="ja-field-cap" for=${`${id}-t`}>Use case title</label>
    <input ref=${ref} id=${`${id}-t`} class="ja-input" value=${title} placeholder="What the person gets done: Save a book"
      onInput=${(e) => setTitle(e.currentTarget.value)} />
    <label class="ja-field-cap" for=${`${id}-s`}>Steps, one per line</label>
    <textarea id=${`${id}-s`} class="ja-input" rows="5" value=${steps} placeholder=${"Tap +.\nType the title.\nSave."}
      onInput=${(e) => setSteps(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSubmit(); } }}></textarea>
    <p class="ja-saves">Only what the person does, in order. Screens, other people and what can go wrong come later.</p>`;
}

/** Create the use case file and open its Definition. Returns true when it was saved. */
async function createUseCase(store, { title, goal, persona, steps }) {
  const data = store.state.data;
  const id = newUseCaseId(data.useCases, goal);
  const r = await act(() => store.edit({ op: "create-file", file: `use-cases/${id}.json`, value: sketchOf({ id, title, goal, persona, steps }) }),
    `Created "${title.trim()}"`, async (h) => { await store.undo(h); navigate(href("use-cases")); });
  if (!r) return false;
  await store.reload();
  navigate(href("uc", id, "definition"));
  return true;
}

/** A form that writes a use case by hand: a title and one action per line. goal: the goal it serves (optional). */
export function NewUseCaseForm({ goal, label = "New use case", onDone, focus = true }) {
  const store = useStore();
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = title.trim() && linesOf(steps).length && !busy;
  const go = async () => {
    if (!ready) return;
    setBusy(true);
    try { if (await createUseCase(store, { title, goal, steps }) && onDone) onDone(); } finally { setBusy(false); }
  };
  return html`<div class="ja-author" role="group" aria-label=${label}>
    <${SketchFields} title=${title} setTitle=${setTitle} steps=${steps} setSteps=${setSteps} focus=${focus} onSubmit=${go} />
    <div class="ja-row"><${Button} variant="primary" disabled=${!ready} onClick=${go}>Create<//>
      ${onDone ? html`<${Button} variant="quiet" onClick=${onDone}>Cancel<//>` : null}
      <span class="ja-saves">${ready ? "Saves a new file in .journeys/use-cases/" : "A title and at least one step are needed"}</span></div>
  </div>`;
}

/**
 * The first page of an empty model: who uses the product, what they want, and one use case as a sketch.
 * It asks only for what the model does not have yet, and saves each part as its own edit.
 */
export function StartModel() {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const personas = isObj(p.personas) ? p.personas : {}, goals = isObj(p.goals) ? p.goals : {};
  const needPersona = !Object.keys(personas).length, needGoal = !Object.keys(goals).length;
  const [who, setWho] = useState("");
  const [want, setWant] = useState("");
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ready = (!needPersona || who.trim()) && (!needGoal || want.trim()) && title.trim() && linesOf(steps).length && !busy;

  const go = async () => {
    if (!ready) return;
    setBusy(true); setError(null);
    try {
      let persona = Object.keys(personas)[0], goal = Object.keys(goals)[0];
      if (needPersona) {
        persona = keyFor(who, p.actors || {}, "person");
        const r = await store.edit(addTo(store.state.data, "personas", persona, { label: who.trim() }));
        if (!r.ok) { setError(`The persona was not saved: ${why(r)}`); return; }
        await store.reload();
      }
      if (needGoal) {
        goal = keyFor(want, {}, "goal");
        const r = await store.edit(addTo(store.state.data, "goals", goal, { title: want.trim(), personas: [persona] }));
        if (!r.ok) { setError(`The goal was not saved: ${why(r)}`); return; }
        await store.reload();
      }
      await createUseCase(store, { title, goal, steps });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (!store.state.writable) {
    return html`<section class="ja-start" aria-label="Start your model"><h1 class="ja-h1">This model is empty</h1>
      <p class="ja-lede">Open it with <code>journeys serve</code> to start it.</p></section>`;
  }
  return html`<section class="ja-start" aria-label="Start your model">
    <h1 class="ja-h1">Start your model</h1>
    <p class="ja-lede">A model starts as a sketch: one person, one thing they want, and the steps they take to get it. Everything can be changed later.</p>
    <div class="ja-author">
      ${needPersona ? html`<label class="ja-field-cap" for="ja-start-who">Who uses the product?</label>
        <input id="ja-start-who" class="ja-input" value=${who} placeholder="A name for one kind of person: Maya, a reader" autofocus onInput=${(e) => setWho(e.currentTarget.value)} />` : null}
      ${needGoal ? html`<label class="ja-field-cap" for="ja-start-want">What do they want?</label>
        <input id="ja-start-want" class="ja-input" value=${want} placeholder="A goal, in their words: Keep track of what I read" onInput=${(e) => setWant(e.currentTarget.value)} />` : null}
      <${SketchFields} title=${title} setTitle=${setTitle} steps=${steps} setSteps=${setSteps} focus=${!needPersona && !needGoal} onSubmit=${go} />
      ${error ? html`<p class="ja-error" role="alert">${error}</p>` : null}
      <div class="ja-row"><${Button} variant="primary" disabled=${!ready} onClick=${go}>Create<//>
        <span class="ja-saves">${ready ? "Saves to .journeys/project.json and a new file in .journeys/use-cases/" : "Fill in every box to create the first use case"}</span></div>
    </div>
    <p class="ja-note">With Claude Code, <code>/journeys:interview</code> builds the model from a conversation instead.</p>
  </section>`;
}

/** A form for a new goal: its title and the persona who holds it (an existing one, or a new name). */
export function NewGoalForm({ onDone }) {
  const store = useStore();
  const p = store.state.data.project || {};
  const personas = isObj(p.personas) ? p.personas : {};
  const keys = Object.keys(personas);
  const [title, setTitle] = useState("");
  const [persona, setPersona] = useState(keys[0] || "");
  const [who, setWho] = useState("");
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const fresh = persona === "";
  const ready = title.trim() && (!fresh || who.trim());
  const go = async () => {
    if (!ready) return;
    let k = persona;
    if (fresh) {
      k = keyFor(who, { ...personas, ...(p.actors || {}) }, "person");
      const r = await store.edit(addTo(store.state.data, "personas", k, { label: who.trim() }));
      if (!r.ok) { showToast({ text: `Not saved: ${why(r)}` }); return; }
      await store.reload();
    }
    const g = keyFor(title, isObj(p.goals) ? p.goals : {}, "goal");
    const r = await act(() => store.edit(addTo(store.state.data, "goals", g, { title: title.trim(), personas: [k] })), `Added the goal "${title.trim()}"`, store.undo);
    if (r) onDone();
  };
  return html`<div class="ja-author" role="group" aria-label="New goal">
    <label class="ja-field-cap" for="ja-goal-title">Goal</label>
    <input ref=${ref} id="ja-goal-title" class="ja-input" value=${title} placeholder="What a person wants, in their words" onInput=${(e) => setTitle(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); go(); } if (e.key === "Escape") onDone(); }} />
    <label class="ja-field-cap" for="ja-goal-persona">Whose goal</label>
    <select id="ja-goal-persona" class="ja-input" value=${persona} onChange=${(e) => setPersona(e.currentTarget.value)}>
      ${keys.map((k) => html`<option key=${k} value=${k}>${(isObj(personas[k]) && personas[k].label) || k}</option>`)}
      <option value="">A new persona…</option>
    </select>
    ${fresh ? html`<label class="ja-field-cap" for="ja-goal-who">New persona</label>
      <input id="ja-goal-who" class="ja-input" value=${who} placeholder="A name for one kind of person" onInput=${(e) => setWho(e.currentTarget.value)} />` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${!ready} onClick=${go}>Add goal<//><${Button} variant="quiet" onClick=${onDone}>Cancel<//>
      <span class="ja-saves">Saves to .journeys/project.json</span></div>
  </div>`;
}

// ---- steps

const Icon = ({ d }) => html`<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d=${d} /></svg>`;

/** An id no step of the list has: <prefix><n>, above every number the list uses. */
export function newStepId(ids, prefix = "s") {
  const used = new Set(ids.map(String));
  let n = ids.length + 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/**
 * The controls of one step in a list: move up, move down, add a step after it, delete it.
 * file: the use case file; list: the JSON Pointer of the steps array; ids: the list's step ids in order;
 * i: this step's index; n: its number on the page; step: the step as the file holds it (with its id); onAdd(): open the add box;
 * onScreen(): open the screen select.
 */
export function StepTools({ file, list, ids, i, n, step, onAdd, onScreen }) {
  const store = useStore();
  if (!store.state.writable) return null;
  const at = `${list}/@${esc(ids[i])}`;
  /** Run one edit; the toast comes after the page has the new order, so the next click meets the steps as they are. */
  const run = async (edit, done, refusedText) => {
    try {
      const r = await store.edit(edit);
      await store.reload();
      if (r.ok) showToast({ text: done, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
      else showToast({ text: r.refused && refusedText ? refusedText(r.refused) : `Not saved: ${why(r)}` });
    } catch (e) { showToast({ text: `Not saved: ${e.message}` }); }
  };
  const move = (after, word) => run({ op: "move", file, path: at, after }, `Moved step ${n} ${word}`);
  // A step that extensions start at or rejoin cannot go before they do: say so in the owner's words.
  const del = () => run({ op: "remove", file, path: at, base: step }, `Deleted step ${n}`, (refused) => {
    const exts = [...new Set(refused.map((e) => (/^\S+ ([^:]+): (?:at|rejoin) /.exec(e) || [])[1]).filter(Boolean))];
    return exts.length ? `Not deleted: ${exts.length === 1 ? "an extension starts" : `${exts.length} extensions start`} at step ${n} or rejoin${exts.length === 1 ? "s" : ""} it (${exts.join(", ")}). Change or delete ${exts.length === 1 ? "it" : "them"} first.`
      : `Not deleted: ${refused.join("; ")}`;
  });
  const b = (label, d, onClick, disabled = false) => html`<button type="button" class="ja-pen" aria-label=${label} title=${label} disabled=${disabled} onClick=${onClick}><${Icon} d=${d} /></button>`;
  return html`<span class="ja-step-tools">
    ${b(`Move step ${n} up`, "M12 19V5M6 11l6-6 6 6", () => move(i > 1 ? ids[i - 2] : null, "up"), i === 0)}
    ${b(`Move step ${n} down`, "M12 5v14M6 13l6 6 6-6", () => move(ids[i + 1], "down"), i >= ids.length - 1)}
    ${onScreen ? b(`Set the screen of step ${n}`, "M4 5h16v11H4zM9 20h6M12 16v4", onScreen) : null}
    ${b(`Add a step after step ${n}`, "M12 5v14M5 12h14", onAdd)}
    ${b(`Delete step ${n}`, "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", del)}
  </span>`;
}

/**
 * The box that adds a step to a list after the step `after` (null: first). It stays open after a save, below the step
 * it just added, so several steps can be typed in a row. actor: the actor the new step takes; prefix: for its id.
 */
export function AddStep({ file, list, ids, after, actor, prefix = "s", number, onMoved, onClose }) {
  const store = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, [after]);
  const save = async () => {
    const action = text.trim();
    if (!action || busy) return;
    setBusy(true);
    try {
      const id = newStepId(ids, prefix);
      const r = await store.edit({ op: "insert", file, path: list, after, value: { id, ...(actor ? { actor } : {}), action } });
      await store.reload();
      if (r.ok) { setText(""); onMoved(id); showToast({ text: `Added step ${number}`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null }); }
      else showToast({ text: `Not saved: ${why(r)}` });
    } catch (e) { showToast({ text: `Not saved: ${e.message}` });
    } finally { setBusy(false); }
  };
  return html`<li class="ja-step ja-step-add">
    <span class="ja-step-n" aria-hidden="true">+</span>
    <div class="ja-step-body">
      <input ref=${ref} class="ja-input" aria-label="New step action" placeholder="What happens next?" value=${text} disabled=${busy}
        onInput=${(e) => setText(e.currentTarget.value)}
        onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } if (e.key === "Escape") { e.preventDefault(); onClose(); } }} />
      <div class="ja-row"><${Button} variant="primary" keys="Enter" disabled=${!text.trim() || busy} onClick=${save}>Add step<//>
        <${Button} variant="quiet" keys="Esc" onClick=${onClose}>Done<//>
        <span class="ja-saves">Saves to .journeys/${file || ""}</span></div>
    </div>
  </li>`;
}

// ---- extensions

const END_WORDS = [["next", "Goes on with the next step"], ["retry", "Tries the step again"], ["success", "Ends: the goal is still reached"], ["failure", "Ends: the goal is not reached"]];

/** The `end` of an extension for a choice of the form: next, retry, success, failure, or step:<id>. */
export function endOf(choice, text = "") {
  if (choice === "success" || choice === "failure") return { outcome: choice, ...(text.trim() ? { text: text.trim() } : {}) };
  return { rejoin: choice.startsWith("step:") ? choice.slice(5) : choice };
}

/**
 * A form that writes an extension by hand: where it starts, when, its steps (one per line) and how it ends.
 * uc: the use case; file: its file; at: the main step it starts at (a step id; without it the form asks);
 * answers: the open questions it answers (keys); when: the first wording of its condition.
 */
export function ExtensionForm({ uc, file, at, answers, when: when0 = "", onDone }) {
  const store = useStore();
  const main = (uc.steps || []).filter(isObj).map((st, i) => ({ id: st.id !== undefined ? String(st.id) : `s${i + 1}`, n: i + 1, action: st.action || "" }));
  const fixed = main.some((m) => m.id === at);
  const [step, setStep] = useState(fixed ? at : (main[0] || {}).id || "");
  const [when, setWhen] = useState(when0);
  const [steps, setSteps] = useState("");
  const [end, setEnd] = useState("next");
  const [endText, setEndText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) { ref.current.focus(); ref.current.select(); } }, []);
  const [uid] = useState(() => `ja-ex${Math.random().toString(36).slice(2, 8)}`);
  const ready = step && when.trim() && linesOf(steps).length && !busy;
  const short = (t) => (t.length > 48 ? `${t.slice(0, 47)}…` : t);
  const save = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const exts = Array.isArray(uc.extensions) ? uc.extensions : null;
      const taken = Object.fromEntries([...(exts || []).filter(isObj).map((e) => [e.id, 1]), ...main.map((m) => [m.id, 1])]);
      const id = keyFor(when, taken, "branch");
      const value = { id, at: step, when: when.trim(), ...(answers && answers.length ? { answers } : {}), steps: linesOf(steps).map((action) => ({ action })), end: endOf(end, endText) };
      const r = await store.edit(exts ? { op: "add", file, path: "/extensions/-", value } : { op: "add", file, path: "/extensions", value: [value] });
      const data = await store.reload();
      if (r.ok) {
        const now = (data.useCases || []).find((u) => u.id === uc.id);
        const label = now ? numbers(now).ext.get(id) : null;
        showToast({ text: `Added the extension${label ? ` ${label}` : ""}`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
        if (onDone) onDone(id);
      } else showToast({ text: `Not saved: ${why(r)}` });
    } catch (e) { showToast({ text: `Not saved: ${e.message}` }); }
    finally { setBusy(false); }
  };
  return html`<div class="ja-author ja-ext-form" role="group" aria-label="Write the extension">
    ${fixed ? null : html`<label class="ja-field-cap" for=${`${uid}-at`}>At step</label>
      <select id=${`${uid}-at`} class="ja-input" value=${step} onChange=${(e) => setStep(e.currentTarget.value)}>
        ${main.map((m) => html`<option key=${m.id} value=${m.id}>${m.n} ${short(m.action)}</option>`)}
      </select>`}
    <label class="ja-field-cap" for=${`${uid}-when`}>When</label>
    <input ref=${ref} id=${`${uid}-when`} class="ja-input" value=${when} placeholder="What is different: The book is already on the list." onInput=${(e) => setWhen(e.currentTarget.value)} />
    <label class="ja-field-cap" for=${`${uid}-steps`}>Steps, one per line</label>
    <textarea id=${`${uid}-steps`} class="ja-input" rows="3" value=${steps} placeholder="What happens then" onInput=${(e) => setSteps(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}></textarea>
    <label class="ja-field-cap" for=${`${uid}-end`}>How it ends</label>
    <select id=${`${uid}-end`} class="ja-input" value=${end} onChange=${(e) => setEnd(e.currentTarget.value)}>
      ${END_WORDS.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
      ${main.map((m) => html`<option key=${`step:${m.id}`} value=${`step:${m.id}`}>Goes to step ${m.n}: ${short(m.action)}</option>`)}
    </select>
    ${end === "success" || end === "failure" ? html`<label class="ja-field-cap" for=${`${uid}-text`}>What the person is left with (optional)</label>
      <input id=${`${uid}-text`} class="ja-input" value=${endText} onInput=${(e) => setEndText(e.currentTarget.value)} />` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${!ready} onClick=${save}>Save extension<//>
      ${onDone ? html`<${Button} variant="quiet" onClick=${() => onDone(null)}>Cancel<//>` : null}
      <span class="ja-saves">${ready ? `Saves to .journeys/${file || ""}` : "When and at least one step are needed"}</span></div>
  </div>`;
}

// ---- the screen of a step

/**
 * A select that sets the screen of a step: a declared screen, or none (the step then stays on the screen before it).
 * path: the step's JSON Pointer; value: the step's own screen (undefined when it has none); n: its number.
 */
export function StepScreen({ file, path, value, n, onDone }) {
  const store = useStore();
  const p = store.state.data.project || {};
  const names = Object.keys(isObj(p.screens) ? p.screens : {});
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const set = async (name) => {
    if ((name || undefined) === value) { onDone(); return; }
    const at = `${path}/screen`;
    const edit = !name ? { op: "remove", file, path: at, base: value } : value === undefined ? { op: "add", file, path: at, value: name } : { op: "replace", file, path: at, base: value, value: name };
    const r = await act(() => store.edit(edit), name ? `Step ${n} is on ${name}` : `Step ${n} has no screen of its own`, store.undo);
    if (r) onDone();
  };
  return html`<div class="ja-row ja-step-screen">
    <select ref=${ref} class="ja-input" aria-label=${`Screen of step ${n}`} value=${value || ""} onChange=${(e) => set(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Escape") onDone(); }}>
      <option value="">The same screen as the step before</option>
      ${names.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
      ${value && !names.includes(value) ? html`<option value=${value}>${value} (not declared)</option>` : null}
    </select>
    <${Button} variant="quiet" onClick=${onDone}>Done<//>
    ${names.length ? null : html`<span class="ja-saves">No screen is declared yet. <a href=${href("screens")}>Add one in Screens</a></span>`}
  </div>`;
}
