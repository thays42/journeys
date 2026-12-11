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
 * onDetails(): open the step's details (who acts, where, what is entered, what it changes).
 */
export function StepTools({ file, list, ids, i, n, step, onAdd, onDetails }) {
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
    ${onDetails ? b(`Details of step ${n}`, "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2M16 4v4M8 10v4M16 16v4", onDetails) : null}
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

const short = (t, n = 48) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
/** The main steps of a use case as the forms list them: { id, n, action }. */
const mainSteps = (uc) => (uc.steps || []).filter(isObj).map((st, i) => ({ id: st.id !== undefined ? String(st.id) : `s${i + 1}`, n: i + 1, action: st.action || (st.include ? `Includes ${st.include}` : "") }));
/** The options of "How it ends". */
const EndOptions = ({ main }) => html`${END_WORDS.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
  ${main.map((m) => html`<option key=${`step:${m.id}`} value=${`step:${m.id}`}>Goes to step ${m.n}: ${short(m.action)}</option>`)}`;

/** The `end` of an extension for a choice of the form: next, retry, success, failure, or step:<id>. */
export function endOf(choice, text = "") {
  if (choice === "success" || choice === "failure") return { outcome: choice, ...(text.trim() ? { text: text.trim() } : {}) };
  return { rejoin: choice.startsWith("step:") ? choice.slice(5) : choice };
}

/**
 * A form that writes an extension by hand: where it starts, when, its steps (one per line) and how it ends.
 * uc: the use case; file: its file; candidates: the open questions it may answer, [{ key, question, anchor }] (the
 * form asks which when there are several; the question is the first wording of `when`, the anchor is the step it
 * starts at). Without candidates the form asks for the step and answers no question.
 */
export function ExtensionForm({ uc, file, candidates, onDone }) {
  const store = useStore();
  const main = mainSteps(uc);
  const cands = (candidates || []).filter(isObj);
  const [pick, setPick] = useState(cands.length ? cands[0].key : null);
  const cand = cands.find((c) => c.key === pick) || null;
  const at = cand ? cand.anchor : undefined;
  const fixed = main.some((m) => m.id === at);
  const [step, setStep] = useState(fixed ? at : (main[0] || {}).id || "");
  const [when, setWhen] = useState(cand ? cand.question || "" : "");
  const answers = cand ? [cand.key] : null;
  const choose = (key) => {
    const c = cands.find((x) => x.key === key);
    if (!c) return;
    setPick(key); setWhen(c.question || "");
    if (main.some((m) => m.id === c.anchor)) setStep(c.anchor);
  };
  const [steps, setSteps] = useState("");
  const [end, setEnd] = useState("next");
  const [endText, setEndText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) { ref.current.focus(); ref.current.select(); } }, []);
  const [uid] = useState(() => `ja-ex${Math.random().toString(36).slice(2, 8)}`);
  const ready = step && when.trim() && linesOf(steps).length && !busy;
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
    ${cands.length > 1 ? html`<label class="ja-field-cap" for=${`${uid}-q`}>Which question</label>
      <select id=${`${uid}-q`} class="ja-input" value=${pick} onChange=${(e) => choose(e.currentTarget.value)}>
        ${cands.map((c) => html`<option key=${c.key} value=${c.key}>${short(c.question || c.key, 90)}</option>`)}
      </select>` : null}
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
      <${EndOptions} main=${main} />
    </select>
    ${end === "success" || end === "failure" ? html`<label class="ja-field-cap" for=${`${uid}-text`}>What the person is left with (optional)</label>
      <input id=${`${uid}-text`} class="ja-input" value=${endText} onInput=${(e) => setEndText(e.currentTarget.value)} />` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${!ready} onClick=${save}>Save extension<//>
      ${onDone ? html`<${Button} variant="quiet" onClick=${() => onDone(null)}>Cancel<//>` : null}
      <span class="ja-saves">${ready ? `Saves to .journeys/${file || ""}` : "When and at least one step are needed"}</span></div>
  </div>`;
}

/** The choice of "How it ends" an end stands for, or "keep" when the form cannot say it (continues in another use case). */
export function choiceOf(end, main) {
  if (!isObj(end) || end.continues) return "keep";
  if ("rejoin" in end) {
    const r = String(end.rejoin);
    if (r === "next" || r === "retry") return r;
    return main.some((m) => m.id === r) ? `step:${r}` : "keep";
  }
  return end.outcome === "success" || end.outcome === "failure" ? end.outcome : "keep";
}

/** An extension with the default ids of its steps written, as the file holds it after its first save. */
const withStepIds = (e) => ({ ...e, ...(Array.isArray(e.steps) ? { steps: e.steps.map((st, i) => (isObj(st) && st.id === undefined ? { ...st, id: `${e.id}.${i + 1}` } : st)) } : {}) });

/**
 * A form that changes where a written extension starts and how it ends. A start or an end the form cannot say (a range
 * of steps, a step of another extension, "continues in") stays as written unless another one is picked.
 * e: the extension; label: its number on the page (2a).
 */
export function ExtensionEdit({ uc, file, e, label, onDone }) {
  const store = useStore();
  const main = mainSteps(uc);
  const at0 = typeof e.at === "string" && main.some((m) => m.id === e.at) ? e.at : "keep";
  const end0 = choiceOf(e.end, main);
  const [at, setAt] = useState(at0);
  const [end, setEnd] = useState(end0);
  const [endText, setEndText] = useState((isObj(e.end) && e.end.text) || "");
  const [busy, setBusy] = useState(false);
  const [uid] = useState(() => `ja-xe${Math.random().toString(36).slice(2, 8)}`);
  const outcome = end === "success" || end === "failure";
  const changed = at !== at0 || end !== end0 || (outcome && endText.trim() !== ((isObj(e.end) && e.end.text) || ""));
  const save = async () => {
    if (!changed || busy) return;
    setBusy(true);
    try {
      const base = withStepIds(e);
      const value = { ...base, ...(at !== "keep" ? { at } : {}), ...(end !== "keep" ? { end: endOf(end, endText) } : {}) };
      const r = await store.edit({ op: "replace", file, path: `/extensions/@${esc(e.id)}`, base, value });
      const data = await store.reload();
      if (r.ok) {
        const now = (data.useCases || []).find((u) => u.id === uc.id);
        showToast({ text: `Changed extension ${(now && numbers(now).ext.get(e.id)) || label}`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
        onDone();
      } else showToast({ text: `Not saved: ${why(r)}` });
    } catch (err) { showToast({ text: `Not saved: ${err.message}` }); }
    finally { setBusy(false); }
  };
  return html`<div class="ja-author ja-ext-form" role="group" aria-label=${`Change extension ${label}`}>
    <label class="ja-field-cap" for=${`${uid}-at`}>At step</label>
    <select id=${`${uid}-at`} class="ja-input" value=${at} onChange=${(ev) => setAt(ev.currentTarget.value)}>
      ${at0 === "keep" ? html`<option value="keep">As written: ${Array.isArray(e.at) ? e.at.join(", ") : e.at === "*" ? "any step" : String(e.at)}</option>` : null}
      ${main.map((m) => html`<option key=${m.id} value=${m.id}>${m.n} ${short(m.action)}</option>`)}
    </select>
    <label class="ja-field-cap" for=${`${uid}-end`}>How it ends</label>
    <select id=${`${uid}-end`} class="ja-input" value=${end} onChange=${(ev) => setEnd(ev.currentTarget.value)}>
      ${end0 === "keep" ? html`<option value="keep">As written</option>` : null}
      <${EndOptions} main=${main} />
    </select>
    ${outcome ? html`<label class="ja-field-cap" for=${`${uid}-text`}>What the person is left with (optional)</label>
      <input id=${`${uid}-text`} class="ja-input" value=${endText} onInput=${(ev) => setEndText(ev.currentTarget.value)} />` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${!changed || busy} onClick=${save}>Save<//>
      <${Button} variant="quiet" onClick=${onDone}>Cancel<//>
      <span class="ja-saves">Saves to .journeys/${file || ""}</span></div>
  </div>`;
}

/** The two controls of a written extension: change where it starts and ends, and delete it. */
export function ExtensionTools({ uc, file, e, label, onEdit }) {
  const store = useStore();
  if (!store.state.writable) return null;
  const del = async () => {
    try {
      const r = await store.edit({ op: "remove", file, path: `/extensions/@${esc(e.id)}`, base: withStepIds(e) });
      await store.reload();
      if (r.ok) showToast({ text: `Deleted extension ${label}`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
      else if (r.refused) {
        const inside = [...new Set(r.refused.map((x) => (/^\S+ ([^:]+): (?:at|rejoin) /.exec(x) || [])[1]).filter(Boolean))];
        showToast({ text: inside.length ? `Not deleted: ${inside.join(", ")} ${inside.length === 1 ? "starts" : "start"} inside this extension or ${inside.length === 1 ? "rejoins" : "rejoin"} it. Change or delete ${inside.length === 1 ? "it" : "them"} first.` : `Not deleted: ${r.refused.join("; ")}` });
      } else showToast({ text: `Not saved: ${why(r)}` });
    } catch (err) { showToast({ text: `Not saved: ${err.message}` }); }
  };
  const b = (name, d, onClick) => html`<button type="button" class="ja-pen" aria-label=${name} title=${name} onClick=${onClick}><${Icon} d=${d} /></button>`;
  return html`<span class="ja-step-tools ja-ext-tools">
    ${b(`Change where extension ${label} starts and ends`, "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2M16 4v4M8 10v4M16 16v4", onEdit)}
    ${b(`Delete extension ${label}`, "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", del)}
  </span>`;
}

// ---- the details of a step: who acts, where, what is entered, what it changes

/** The edit that sets (value) or clears (value undefined) the key at path, given the value there now. */
const setKey = (file, path, now, value) => (value === undefined ? { op: "remove", file, path, base: now }
  : now === undefined ? { op: "add", file, path, value } : { op: "replace", file, path, base: now, value });

const stateNames = (o) => (isObj(o) && isObj(o.states) ? Object.keys(o.states) : isObj(o) && Array.isArray(o.states) ? o.states.map(String) : []);

/**
 * The details of one step, each saved as it is set: who acts, the screen, the fields entered, and the object changes.
 * These are what the model reads to ask its questions (another person acts, an object is already in another state).
 * path: the step's JSON Pointer; st: the step as the file holds it; n: its number.
 */
export function StepDetails({ file, path, st, n, onDone }) {
  const store = useStore();
  const p = store.state.data.project || {};
  const personas = isObj(p.personas) ? p.personas : {}, actors = isObj(p.actors) ? p.actors : {};
  const screens = Object.keys(isObj(p.screens) ? p.screens : {});
  const objects = isObj(p.objects) ? p.objects : {};
  const labelOf = (defs, k) => (isObj(defs[k]) && defs[k].label) || k;
  const who = [...Object.keys(personas).map((k) => [k, labelOf(personas, k)]), ["system", "The product itself"], ...Object.keys(actors).map((k) => [k, labelOf(actors, k)])];
  const whoWord = (k) => (who.find(([x]) => x === k) || [k, k])[1];
  const objWord = (k) => labelOf(objects, String(k).split("#")[0]);
  const trs = (Array.isArray(st.transitions) ? st.transitions : []).filter(isObj);
  const trWord = (t) => `${objWord(t.object)}: ${t.from ?? "any state"} → ${t.to ?? "the same state"}`;
  const inputs = Array.isArray(st.inputs) ? st.inputs : [];
  const [enters, setEnters] = useState(inputs.join(", "));
  const [obj, setObj] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const [uid] = useState(() => `ja-sd${Math.random().toString(36).slice(2, 8)}`);
  const save = (key, value, done) => act(() => store.edit(setKey(file, `${path}/${key}`, st[key], value)), done, store.undo);

  const setActor = (k) => { if ((k || undefined) !== st.actor) save("actor", k || undefined, k ? `Step ${n} is done by ${whoWord(k)}` : `Step ${n} is done by whoever did the step before`); };
  const setScreen = (k) => { if ((k || undefined) !== st.screen) save("screen", k || undefined, k ? `Step ${n} is on ${k}` : `Step ${n} has no screen of its own`); };
  const saveEnters = () => {
    const list = [...new Set(enters.split(",").map((x) => x.trim()).filter(Boolean))];
    if (list.join("\n") === inputs.join("\n")) return;
    save("inputs", list.length ? list : undefined, list.length ? `Step ${n} enters ${list.join(", ")}` : `Step ${n} enters nothing`);
  };
  const addChange = async () => {
    if (!obj || !to) return;
    const t = { object: obj, ...(from ? { from } : {}), to };
    if (await save("transitions", [...trs, t], `Step ${n} changes ${trWord(t)}`)) { setObj(""); setFrom(""); setTo(""); }
  };
  const removeChange = (i) => {
    const rest = trs.filter((_, j) => j !== i);
    save("transitions", rest.length ? rest : undefined, `Step ${n} no longer changes ${objWord(trs[i].object)}`);
  };
  const states = stateNames(objects[obj]);
  return html`<div class="ja-author ja-step-details" role="group" aria-label=${`Details of step ${n}`} onKeyDown=${(e) => { if (e.key === "Escape") onDone(); }}>
    <div class="ja-detail-grid">
      <label class="ja-field-cap" for=${`${uid}-who`}>Who acts</label>
      <select ref=${ref} id=${`${uid}-who`} class="ja-input" aria-label=${`Who acts in step ${n}`} value=${st.actor || ""} onChange=${(e) => setActor(e.currentTarget.value)}>
        <option value="">The same as the step before</option>
        ${who.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
        ${st.actor && !who.some(([k]) => k === st.actor) ? html`<option value=${st.actor}>${st.actor}</option>` : null}
      </select>
      <label class="ja-field-cap" for=${`${uid}-screen`}>Screen</label>
      <div><select id=${`${uid}-screen`} class="ja-input" aria-label=${`Screen of step ${n}`} value=${st.screen || ""} onChange=${(e) => setScreen(e.currentTarget.value)}>
        <option value="">The same screen as the step before</option>
        ${screens.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
        ${st.screen && !screens.includes(st.screen) ? html`<option value=${st.screen}>${st.screen} (not declared)</option>` : null}
      </select>
      ${screens.length ? null : html`<span class="ja-saves">No screen is declared yet. <a href=${href("screens")}>Add one in Screens</a></span>`}</div>
      <label class="ja-field-cap" for=${`${uid}-in`}>Enters</label>
      <div><input id=${`${uid}-in`} class="ja-input" aria-label=${`What step ${n} enters`} value=${enters} placeholder="The fields typed or picked, with commas: title, author"
        onInput=${(e) => setEnters(e.currentTarget.value)} onBlur=${saveEnters}
        onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); saveEnters(); } }} />
      <span class="ja-saves">Enter saves</span></div>
      <span class="ja-field-cap">Changes</span>
      <div class="ja-detail-changes">
        ${trs.map((t, i) => html`<div key=${i} class="ja-row"><span class="ja-meta-tr">${trWord(t)}</span>
          <button type="button" class="ja-pen" aria-label=${`Remove the change ${trWord(t)}`} title="Remove this change" onClick=${() => removeChange(i)}><${Icon} d="M6 6l12 12M18 6L6 18" /></button></div>`)}
        ${Object.keys(objects).length ? html`<div class="ja-row ja-wrap">
          <select class="ja-input" aria-label="Object" value=${obj} onChange=${(e) => { setObj(e.currentTarget.value); setFrom(""); setTo(""); }}>
            <option value="">An object…</option>
            ${Object.keys(objects).map((k) => html`<option key=${k} value=${k}>${objWord(k)}</option>`)}
          </select>
          <select class="ja-input" aria-label="From" value=${from} disabled=${!obj} onChange=${(e) => setFrom(e.currentTarget.value)}>
            <option value="">From any state</option>
            <option value="none">It does not exist yet</option>
            ${states.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
          </select>
          <span aria-hidden="true">→</span>
          <select class="ja-input" aria-label="To" value=${to} disabled=${!obj} onChange=${(e) => setTo(e.currentTarget.value)}>
            <option value="">To…</option>
            ${states.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
            <option value="none">It is gone</option>
          </select>
          <${Button} disabled=${!obj || !to} onClick=${addChange}>Add change<//>
        </div>` : html`<span class="ja-saves">No object is declared yet. <a href=${href("objects")}>Add one in Objects</a></span>`}
      </div>
    </div>
    <div class="ja-row"><${Button} variant="quiet" keys="Esc" onClick=${onDone}>Done<//>
      <span class="ja-saves">Each change saves to .journeys/${file || ""}</span></div>
  </div>`;
}

// ---- a use case's goal, and deleting: a use case, a goal, a persona

/** A select that moves a use case to another goal, or to none. */
export function GoalPick({ uc, file, onDone }) {
  const store = useStore();
  const p = store.state.data.project || {};
  const goals = isObj(p.goals) ? p.goals : {};
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const title = (g) => (isObj(goals[g]) && goals[g].title) || g;
  const set = async (g) => {
    if ((g || undefined) === uc.goal) { onDone(); return; }
    if (await act(() => store.edit(setKey(file, "/goal", uc.goal, g || undefined)), g ? `Serves the goal "${title(g)}"` : "Serves no goal", store.undo)) onDone();
  };
  return html`<span class="ja-row"><select ref=${ref} class="ja-input" aria-label="Goal of this use case" value=${uc.goal || ""} onChange=${(e) => set(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Escape") onDone(); }}>
      <option value="">No goal</option>
      ${Object.keys(goals).map((g) => html`<option key=${g} value=${g}>${title(g)}</option>`)}
      ${uc.goal && !has(goals, uc.goal) ? html`<option value=${uc.goal}>${uc.goal} (not declared)</option>` : null}
    </select><${Button} variant="quiet" onClick=${onDone}>Cancel<//></span>`;
}

/** The use case ids at the head of refused validation lines ("uc-b-01 s2: include uc-a-01 unknown"), without `not`. */
const pointers = (refused, not) => [...new Set(refused.map((x) => (/^([^\s:]+)/.exec(x) || [])[1]).filter((x) => x && x !== not && x !== "project"))];

/** Delete a use case: the button asks once more, then removes the file. Undo (in the toast and in History) brings it back. */
export function DeleteUseCase({ uc, file }) {
  const store = useStore();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!store.state.writable) return null;
  const name = uc.title || uc.id;
  const go = async () => {
    setBusy(true);
    try {
      const r = await store.edit({ op: "delete-file", file, base: uc });
      if (r.ok) {
        showToast({ text: `Deleted "${name}"`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
        navigate(href("use-cases"));
        return;
      }
      const others = r.refused ? pointers(r.refused, uc.id) : [];
      showToast({ text: others.length ? `Not deleted: ${others.join(", ")} ${others.length === 1 ? "points" : "point"} to this use case (an include, a continue or a decision). Change ${others.length === 1 ? "it" : "them"} first.`
        : r.conflict ? "Not deleted: the use case changed since this page loaded. Look again, then delete." : `Not deleted: ${why(r)}` });
      setAsking(false);
    } catch (e) { showToast({ text: `Not deleted: ${e.message}` }); }
    finally { setBusy(false); }
  };
  return html`<div class="ja-row ja-wrap">
    ${asking ? html`<${Button} variant="danger" disabled=${busy} onClick=${go}>Delete "${name}"<//><${Button} variant="quiet" onClick=${() => setAsking(false)}>Cancel<//>
        <span class="ja-saves">Removes .journeys/${file || ""}. Undo brings it back.</span>`
      : html`<${Button} onClick=${() => setAsking(true)}>Delete this use case…<//>
        <span class="ja-saves">Its steps, extensions and decisions go with it.</span>`}
  </div>`;
}

/** A button that deletes a goal nothing serves. */
export function DeleteGoal({ goal, title }) {
  const store = useStore();
  if (!store.state.writable) return null;
  const go = async () => {
    const data = store.state.data, g = (data.project.goals || {})[goal];
    try {
      const r = await store.edit({ op: "remove", file: data.sources.project, path: `/goals/${esc(goal)}`, base: g });
      if (r.ok) showToast({ text: `Deleted the goal "${title}"`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
      else {
        const ucs = r.refused ? pointers(r.refused) : [];
        showToast({ text: ucs.length ? `Not deleted: ${ucs.length === 1 ? "a use case serves" : `${ucs.length} use cases serve`} this goal (${ucs.join(", ")}). Move or delete ${ucs.length === 1 ? "it" : "them"} first.`
          : r.refused ? `Not deleted: a rule names this goal. Change the rule first.` : `Not deleted: ${why(r)}` });
      }
    } catch (e) { showToast({ text: `Not deleted: ${e.message}` }); }
  };
  return html`<${Button} variant="quiet" aria-label=${`Delete the goal ${title}`} onClick=${go}>Delete goal<//>`;
}

/** Personas no goal names: each with its label and a Delete. They are in no other list, so this is where they go. */
export function LoosePersonas({ keys }) {
  const store = useStore();
  const data = store.state.data;
  const personas = (data.project || {}).personas || {};
  const [id] = useState(() => `ja-lp${Math.random().toString(36).slice(2, 8)}`);
  if (!keys.length) return null;
  const label = (k) => (isObj(personas[k]) && personas[k].label) || k;
  const del = async (k) => {
    try {
      const r = await store.edit({ op: "remove", file: data.sources.project, path: `/personas/${esc(k)}`, base: personas[k] });
      if (r.ok) showToast({ text: `Deleted the persona "${label(k)}"`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
      else {
        const ucs = r.refused ? pointers(r.refused) : [];
        showToast({ text: ucs.length ? `Not deleted: ${ucs.join(", ")} still ${ucs.length === 1 ? "names" : "name"} ${label(k)} (as its persona, or as who acts in a step). Change ${ucs.length === 1 ? "it" : "them"} first.` : `Not deleted: ${why(r)}` });
      }
    } catch (e) { showToast({ text: `Not deleted: ${e.message}` }); }
  };
  return html`<section class="ja-group" aria-labelledby=${id}>
    <div class="ja-group-head ja-group-h2"><h2 id=${id} class="ja-group-title">Personas with no goal</h2></div>
    <ul class="ja-loose">${keys.map((k) => html`<li key=${k} class="ja-row">
      <strong>${label(k)}</strong>
      ${isObj(personas[k]) && personas[k].description ? html`<span class="ja-muted">${personas[k].description}</span>` : null}
      <span class="ja-grow"></span>
      ${store.state.writable ? html`<${Button} variant="quiet" aria-label=${`Delete the persona ${label(k)}`} onClick=${() => del(k)}>Delete persona<//>` : null}
    </li>`)}</ul>
    <p class="ja-muted">New goal gives one of them a goal.</p>
  </section>`;
}
