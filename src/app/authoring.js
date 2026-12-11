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
    <p class="ja-note">With Claude Code, <code>/journeys:interview</code> builds the model from a conversation instead. The <a href="#/guide">Guide</a> lists what comes after the first sketch.</p>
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
const EndOptions = ({ main, others = [] }) => html`${END_WORDS.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
  ${main.map((m) => html`<option key=${`step:${m.id}`} value=${`step:${m.id}`}>Goes to step ${m.n}: ${short(m.action)}</option>`)}
  ${others.length ? html`<option value="continues">Continues in another use case</option>` : null}`;

/** The other use cases, for "continues in". */
const othersOf = (data, uc) => (data.useCases || []).filter((u) => isObj(u) && u.id !== uc.id);
/** The select that names the use case an extension continues in. */
const ContinuesIn = ({ uid, others, cont, setCont }) => html`<label class="ja-field-cap" for=${`${uid}-cont`}>The use case it continues in</label>
  <select id=${`${uid}-cont`} class="ja-input" value=${cont} onChange=${(e) => setCont(e.currentTarget.value)}>
    <option value="">Pick a use case…</option>
    ${others.map((u) => html`<option key=${u.id} value=${u.id}>${u.title || u.id}</option>`)}
  </select>`;

/** The steps of the other extensions, where an extension can start inside one: { id, label, action }. */
function innerSteps(uc, not) {
  const nums = numbers(uc).ext;
  return (Array.isArray(uc.extensions) ? uc.extensions : []).filter((e) => isObj(e) && e.id !== not).flatMap((e) =>
    (Array.isArray(e.steps) ? e.steps : []).filter(isObj).map((st, i) => ({ id: st.id !== undefined ? String(st.id) : `${e.id}.${i + 1}`, label: `${nums.get(e.id) || e.id}.${i + 1}`, action: st.action || "" })));
}
/** What the form's two selects say for an `at`: { at, through }, or { at: "keep" } when they cannot say it (a list of steps). */
export function atChoice(at, main, inner) {
  if (at === "*") return { at: "*", through: "" };
  if (typeof at !== "string") return { at: "keep", through: "" };
  if (main.some((m) => m.id === at) || inner.some((m) => m.id === at)) return { at, through: "" };
  const [a, b, more] = at.split("..");
  const ia = main.findIndex((m) => m.id === a), ib = main.findIndex((m) => m.id === b);
  return more === undefined && ia >= 0 && ib > ia ? { at: a, through: b } : { at: "keep", through: "" };
}
/** "At step" and, for a main step with steps after it, "Through step". */
function AtFields({ uid, main, inner, at, setAt, through, setThrough, written }) {
  const i = main.findIndex((m) => m.id === at);
  const later = i >= 0 ? main.slice(i + 1) : [];
  return html`<label class="ja-field-cap" for=${`${uid}-at`}>At step</label>
    <select id=${`${uid}-at`} class="ja-input" value=${at} onChange=${(e) => { setAt(e.currentTarget.value); setThrough(""); }}>
      ${written !== undefined ? html`<option value="keep">As written: ${written}</option>` : null}
      ${main.map((m) => html`<option key=${m.id} value=${m.id}>${m.n} ${short(m.action)}</option>`)}
      <option value="*">Any step of the main scenario</option>
      ${inner.length ? html`<optgroup label="Inside another extension">${inner.map((m) => html`<option key=${m.id} value=${m.id}>${m.label} ${short(m.action)}</option>`)}</optgroup>` : null}
    </select>
    ${later.length ? html`<label class="ja-field-cap" for=${`${uid}-thru`}>Through step</label>
      <select id=${`${uid}-thru`} class="ja-input" value=${through} onChange=${(e) => setThrough(e.currentTarget.value)}>
        <option value="">Only this step</option>
        ${later.map((m) => html`<option key=${m.id} value=${m.id}>${m.n} ${short(m.action)}</option>`)}
      </select>` : null}`;
}

/** The `end` of an extension for a choice of the form: next, retry, success, failure, or step:<id>. */
export function endOf(choice, text = "", cont = "") {
  if (choice === "continues") return { continues: cont };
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
  const [through, setThrough] = useState("");
  const [cont, setCont] = useState("");
  const inner = innerSteps(uc);
  const others = othersOf(store.state.data, uc);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) { ref.current.focus(); ref.current.select(); } }, []);
  const [uid] = useState(() => `ja-ex${Math.random().toString(36).slice(2, 8)}`);
  const ready = step && when.trim() && linesOf(steps).length && (end !== "continues" || cont) && !busy;
  const save = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const exts = Array.isArray(uc.extensions) ? uc.extensions : null;
      const taken = Object.fromEntries([...(exts || []).filter(isObj).map((e) => [e.id, 1]), ...main.map((m) => [m.id, 1])]);
      const id = keyFor(when, taken, "branch");
      const value = { id, at: !fixed && through ? `${step}..${through}` : step, when: when.trim(), ...(answers && answers.length ? { answers } : {}), steps: linesOf(steps).map((action) => ({ action })), end: endOf(end, endText, cont) };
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
    ${fixed ? null : html`<${AtFields} uid=${uid} main=${main} inner=${inner} at=${step} setAt=${setStep} through=${through} setThrough=${setThrough} />`}
    <label class="ja-field-cap" for=${`${uid}-when`}>When</label>
    <input ref=${ref} id=${`${uid}-when`} class="ja-input" value=${when} placeholder="What is different: The book is already on the list." onInput=${(e) => setWhen(e.currentTarget.value)} />
    <label class="ja-field-cap" for=${`${uid}-steps`}>Steps, one per line</label>
    <textarea id=${`${uid}-steps`} class="ja-input" rows="3" value=${steps} placeholder="What happens then" onInput=${(e) => setSteps(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}></textarea>
    <label class="ja-field-cap" for=${`${uid}-end`}>How it ends</label>
    <select id=${`${uid}-end`} class="ja-input" value=${end} onChange=${(e) => setEnd(e.currentTarget.value)}>
      <${EndOptions} main=${main} others=${others} />
    </select>
    ${end === "continues" ? html`<${ContinuesIn} uid=${uid} others=${others} cont=${cont} setCont=${setCont} />` : null}
    ${end === "success" || end === "failure" ? html`<label class="ja-field-cap" for=${`${uid}-text`}>What the person is left with (optional)</label>
      <input id=${`${uid}-text`} class="ja-input" value=${endText} onInput=${(e) => setEndText(e.currentTarget.value)} />` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${!ready} onClick=${save}>Save extension<//>
      ${onDone ? html`<${Button} variant="quiet" onClick=${() => onDone(null)}>Cancel<//>` : null}
      <span class="ja-saves">${ready ? `Saves to .journeys/${file || ""}` : end === "continues" && !cont && when.trim() ? "Pick the use case it continues in" : "When and at least one step are needed"}</span></div>
  </div>`;
}

/** The choice of "How it ends" an end stands for, or "keep" when the form cannot say it (continues in another use case). */
export function choiceOf(end, main) {
  if (isObj(end) && end.continues) return "continues";
  if (!isObj(end)) return "keep";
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
  const inner = innerSteps(uc, e.id);
  const others = othersOf(store.state.data, uc);
  const { at: at0, through: through0 } = atChoice(e.at, main, inner);
  const end0 = choiceOf(e.end, main);
  const cont0 = (isObj(e.end) && e.end.continues) || "";
  const [at, setAt] = useState(at0);
  const [through, setThrough] = useState(through0);
  const [cont, setCont] = useState(cont0);
  const [end, setEnd] = useState(end0);
  const [endText, setEndText] = useState((isObj(e.end) && e.end.text) || "");
  const mode0 = e.mode || "instead", on0 = e.on || "";
  const [mode, setMode] = useState(mode0);
  const [on, setOn] = useState(on0);
  const conds = Object.entries(isObj((store.state.data.project || {}).conditions) ? store.state.data.project.conditions : {})
    .flatMap(([c, cd]) => (isObj(cd) && Array.isArray(cd.values) && cd.values.length ? cd.values.map((v) => [`condition:${c}=${v}`, `${cd.label || c}: ${v}`]) : [[`condition:${c}`, (isObj(cd) && cd.label) || c]]));
  const [busy, setBusy] = useState(false);
  const [uid] = useState(() => `ja-xe${Math.random().toString(36).slice(2, 8)}`);
  const outcome = end === "success" || end === "failure";
  const changed = (at !== at0 || through !== through0 || end !== end0 || cont !== cont0 || mode !== mode0 || on !== on0 || (outcome && endText.trim() !== ((isObj(e.end) && e.end.text) || ""))) && (end !== "continues" || cont);
  const save = async () => {
    if (!changed || busy) return;
    setBusy(true);
    try {
      const base = withStepIds(e);
      const value = { ...base, ...(at !== "keep" ? { at: through ? `${at}..${through}` : at } : {}),
        ...(end === "continues" ? { end: { ...(cont0 ? e.end : {}), continues: cont } } : end !== "keep" ? { end: endOf(end, endText) } : {}) };
      if (mode !== mode0) { if (mode === "instead") delete value.mode; else value.mode = mode; }
      if (on !== on0) { if (on) value.on = on; else delete value.on; }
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
    <${AtFields} uid=${uid} main=${main} inner=${inner} at=${at} setAt=${setAt} through=${through} setThrough=${setThrough}
      written=${at0 === "keep" ? (Array.isArray(e.at) ? e.at.join(", ") : String(e.at)) : undefined} />
    <label class="ja-field-cap" for=${`${uid}-end`}>How it ends</label>
    <select id=${`${uid}-end`} class="ja-input" value=${end} onChange=${(ev) => setEnd(ev.currentTarget.value)}>
      ${end0 === "keep" ? html`<option value="keep">As written</option>` : null}
      <${EndOptions} main=${main} others=${others} />
    </select>
    ${end === "continues" ? html`<${ContinuesIn} uid=${uid} others=${others} cont=${cont} setCont=${setCont} />` : null}
    ${outcome ? html`<label class="ja-field-cap" for=${`${uid}-text`}>What the person is left with (optional)</label>
      <input id=${`${uid}-text`} class="ja-input" value=${endText} onInput=${(ev) => setEndText(ev.currentTarget.value)} />` : null}
    <label class="ja-field-cap" for=${`${uid}-mode`}>How it runs</label>
    <select id=${`${uid}-mode`} class="ja-input" value=${mode} onChange=${(ev) => setMode(ev.currentTarget.value)}>
      <option value="instead">Instead of the step</option>
      <option value="after">After the step</option>
      <option value="alter">The step happens, but differently</option>
    </select>
    <label class="ja-field-cap" for=${`${uid}-on`}>Under the condition</label>
    <select id=${`${uid}-on`} class="ja-input" value=${on} onChange=${(ev) => setOn(ev.currentTarget.value)}>
      <option value="">None: it can happen at any time</option>
      ${conds.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
      ${on0 && !conds.some(([k]) => k === on0) ? html`<option value=${on0}>${on0}</option>` : null}
    </select>
    ${conds.length ? null : html`<span class="ja-saves">No condition is declared yet. <a href=${href("conditions")}>Add one in Conditions</a></span>`}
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
const BEAT_VERBS = [["hold", "Wait"], ["tap", "Tap"], ["type", "Type text"], ["keyboard", "Show or hide the keyboard"], ["state", "Change what the screen shows"], ["screen", "Go to a screen"]];
/** A beat in the owner's words. */
export function beatWords(b) {
  if (!isObj(b)) return String(b);
  if ("hold" in b) return `Wait ${b.hold} ms`;
  if ("tap" in b) return `Tap ${isObj(b.tap) ? `at ${b.tap.x}, ${b.tap.y}` : b.tap}`;
  if ("type" in b) return `Type “${b.type}”${b.into ? ` into ${b.into}` : ""}`;
  if ("keyboard" in b) return b.keyboard ? "Show the keyboard" : "Hide the keyboard";
  if ("screen" in b) return `Go to ${b.screen}${b.state ? ` showing ${JSON.stringify(b.state)}` : ""}`;
  if ("state" in b) return `Show ${JSON.stringify(b.state)}`;
  if ("tween" in b) return `Animate ${b.tween} from ${b.from} to ${b.to}`;
  if ("stream" in b) return `Stream text into ${b.stream}`;
  return JSON.stringify(b);
}
const parseObj = (text) => { try { const v = JSON.parse(text); return isObj(v) ? v : null; } catch { return null; } };

/** The animation of a step: its beats in order, each can move or go, and a row that adds one. The list saves whole. */
function Beats({ file, path, st, n }) {
  const store = useStore();
  const p = store.state.data.project || {};
  const beats = Array.isArray(st.beats) ? st.beats : [];
  const [verb, setVerb] = useState("hold");
  const [v, setV] = useState("");
  const [into, setInto] = useState("");
  const [label, setLabel] = useState("");
  const anchors = Object.keys((isObj(p.screens) && isObj(p.screens[st.screen]) && isObj(p.screens[st.screen].anchors) && p.screens[st.screen].anchors) || {});
  const screens = Object.keys(isObj(p.screens) ? p.screens : {});
  const put = (list, done) => act(() => store.edit(setKey(file, `${path}/beats`, st.beats, list.length ? list : undefined)), done, store.undo);
  const made = () => {
    const l = label.trim() ? { label: label.trim() } : {};
    if (verb === "hold") { const ms = Number(v); return v !== "" && Number.isFinite(ms) && ms >= 0 ? { hold: ms, ...l } : null; }
    if (verb === "tap") return v.trim() ? { tap: v.trim(), ...l } : null;
    if (verb === "type") return v ? { type: v, ...(into.trim() ? { into: into.trim() } : {}), ...l } : null;
    if (verb === "keyboard") return { keyboard: v !== "down", ...l };
    if (verb === "state") { const o = parseObj(v); return o ? { state: o, ...l } : null; }
    if (verb === "screen") return v ? { screen: v, ...l } : null;
    return null;
  };
  const beat = made();
  const add = async () => { if (beat && await put([...beats, beat], `Added a beat to step ${n}`)) { setV(verb === "keyboard" ? v : ""); setLabel(""); } };
  const move = (i, d) => { const list = beats.slice(); const [x] = list.splice(i, 1); list.splice(i + d, 0, x); put(list, "Moved the beat"); };
  const pick = (k) => { setVerb(k); setV(k === "keyboard" ? "up" : ""); };
  return html`<div class="ja-beats" role="group" aria-label=${`Animation of step ${n}`}>
    ${beats.length ? html`<ol class="ja-beat-list">${beats.map((b, i) => html`<li key=${i}>
      <span class="ja-beat-words">${beatWords(b)}${isObj(b) && b.label ? html` <span class="ja-muted">· ${b.label}</span>` : null}</span>
      <button type="button" class="ja-pen" aria-label=${`Move beat ${i + 1} up`} title="Move up" disabled=${i === 0} onClick=${() => move(i, -1)}><${Icon} d="M12 19V5M6 11l6-6 6 6" /></button>
      <button type="button" class="ja-pen" aria-label=${`Move beat ${i + 1} down`} title="Move down" disabled=${i === beats.length - 1} onClick=${() => move(i, 1)}><${Icon} d="M12 5v14M6 13l6 6 6-6" /></button>
      <button type="button" class="ja-pen" aria-label=${`Delete beat ${i + 1}`} title="Delete" onClick=${() => put(beats.filter((_, j) => j !== i), "Deleted the beat")}><${Icon} d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></button>
    </li>`)}</ol>` : html`<span class="ja-saves">No beats: the walkthrough shows the step's screen and moves on.</span>`}
    <div class="ja-beat-add">
      <select class="ja-input" aria-label="New beat" value=${verb} onChange=${(e) => pick(e.currentTarget.value)}>
        ${BEAT_VERBS.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
      </select>
      ${verb === "hold" ? html`<input class="ja-input ja-num" type="number" min="0" step="100" aria-label="Milliseconds" placeholder="ms" value=${v} onInput=${(e) => setV(e.currentTarget.value)} />`
        : verb === "tap" ? (anchors.length ? html`<select class="ja-input" aria-label="Anchor tapped" value=${v} onChange=${(e) => setV(e.currentTarget.value)}>
            <option value="">An anchor of ${st.screen}…</option>${anchors.map((a) => html`<option key=${a} value=${a}>${a}</option>`)}</select>`
          : html`<input class="ja-input" aria-label="Anchor tapped" placeholder="The anchor's name" value=${v} onInput=${(e) => setV(e.currentTarget.value)} />`)
        : verb === "type" ? html`<input class="ja-input" aria-label="Text typed" placeholder="The text" value=${v} onInput=${(e) => setV(e.currentTarget.value)} />
            <input class="ja-input ja-short" aria-label="Typed into" placeholder="into: draft" value=${into} onInput=${(e) => setInto(e.currentTarget.value)} />`
        : verb === "keyboard" ? html`<select class="ja-input" aria-label="Keyboard" value=${v || "up"} onChange=${(e) => setV(e.currentTarget.value)}><option value="up">Slides up</option><option value="down">Slides down</option></select>`
        : verb === "state" ? html`<input class="ja-input" aria-label="State as JSON" placeholder=${'{ "saved": true }'} value=${v} onInput=${(e) => setV(e.currentTarget.value)} />`
        : html`<select class="ja-input" aria-label="Screen shown" value=${v} onChange=${(e) => setV(e.currentTarget.value)}>
            <option value="">A screen…</option>${screens.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}</select>`}
      <input class="ja-input ja-short" aria-label="Name of the beat" placeholder="Name (optional)" value=${label} onInput=${(e) => setLabel(e.currentTarget.value)} />
      <${Button} disabled=${!beat} onClick=${add}>Add beat<//>
    </div>
    ${verb === "state" && v && !beat ? html`<span class="ja-warn">Not a JSON object yet</span>` : null}
  </div>`;
}

export function StepDetails({ file, path, st, n, useCase, onDone }) {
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

  // ---- more: the screen's state, where the step leaves, a role, actors used, limits checked, other views, an include
  const limits = isObj(p.limits) ? p.limits : {};
  const roles = [...new Set(Object.values(personas).flatMap((d) => (isObj(d) && Array.isArray(d.roles) ? d.roles : [])))];
  const scrStates = (sc) => Object.entries(isObj(p.screens) && isObj(p.screens[sc]) && isObj(p.screens[sc].states) ? p.screens[sc].states : {}).map(([k, v]) => [k, (isObj(v) && v.label) || k]);
  const ends = isObj(st.ends) ? st.ends : {};
  const uses = Array.isArray(st.uses) ? st.uses : [];
  const checks = Array.isArray(st.checks) ? st.checks : [];
  const views = (Array.isArray(st.views) ? st.views : []).filter(isObj);
  const others = (store.state.data.useCases || []).filter((u) => u.id !== useCase);
  const [more, setMore] = useState(Boolean(st.screenState || st.ends || st.requires || uses.length || checks.some((c) => typeof c === "string") || views.length || st.include));
  const [viewer, setViewer] = useState("");
  const [vScreen, setVScreen] = useState("");
  const stateWord = (sc, k) => (scrStates(sc).find(([x]) => x === k) || [k, k])[1];
  const setState = (k) => { if ((k || undefined) !== st.screenState) save("screenState", k || undefined, k ? `Step ${n} shows ${st.screen}: ${stateWord(st.screen, k)}` : `Step ${n} shows ${st.screen} in its default state`); };
  const setEnds = (next, done) => save("ends", Object.keys(next).length ? next : undefined, done);
  const setEndScreen = (k) => { if ((k || undefined) !== ends.screen) setEnds(k ? { screen: k } : {}, k ? `Step ${n} leaves the person on ${k}` : `Step ${n} leaves the person where they were`); };
  const setEndState = (k) => { if ((k || undefined) !== ends.screenState) { const { screenState: _, ...rest } = ends; setEnds(k ? { ...rest, screenState: k } : rest, k ? `Step ${n} leaves the person on ${ends.screen || st.screen}: ${stateWord(ends.screen || st.screen, k)}` : `Step ${n} leaves the screen in its default state`); } };
  const setRole = (r) => { if ((r || undefined) !== st.requires) save("requires", r || undefined, r ? `Step ${n} needs the role ${r}` : `Step ${n} needs no role`); };
  const toggle = (key, list, k, on, yes, no) => { const next = on ? [...list, k] : list.filter((x) => x !== k); save(key, next.length ? next : undefined, on ? yes : no); };
  const addView = async () => {
    if (!viewer || !vScreen) return;
    if (await save("views", [...(Array.isArray(st.views) ? st.views : []), { viewer, screen: vScreen }], `${whoWord(viewer)} sees ${vScreen} at step ${n}`)) { setViewer(""); setVScreen(""); }
  };
  const removeView = (v) => { const rest = (st.views || []).filter((x) => x !== v); save("views", rest.length ? rest : undefined, `${whoWord(v.viewer)} no longer sees a screen at step ${n}`); };
  const ucTitle = (id) => ((store.state.data.useCases || []).find((u) => u.id === id) || {}).title || id;
  const setInclude = (id) => { if ((id || undefined) !== st.include) save("include", id || undefined, id ? `Step ${n} stands for ${ucTitle(id)}` : `Step ${n} stands for no other use case`); };
  const endScreen = ends.screen || st.screen;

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
    ${more ? html`<div class="ja-detail-grid ja-detail-more">
      ${st.screen && scrStates(st.screen).length ? html`<label class="ja-field-cap" for=${`${uid}-ss`}>Screen state</label>
        <select id=${`${uid}-ss`} class="ja-input" aria-label=${`Screen state of step ${n}`} value=${st.screenState || ""} onChange=${(e) => setState(e.currentTarget.value)}>
          <option value="">Its default state</option>
          ${scrStates(st.screen).map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
        </select>` : null}
      <label class="ja-field-cap" for=${`${uid}-ends`}>Leaves on</label>
      <div class="ja-row ja-wrap"><select id=${`${uid}-ends`} class="ja-input" aria-label=${`Where step ${n} leaves the person`} value=${ends.screen || ""} onChange=${(e) => setEndScreen(e.currentTarget.value)}>
          <option value="">The screen it happens on</option>
          ${screens.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
          ${ends.screen && !screens.includes(ends.screen) ? html`<option value=${ends.screen}>${ends.screen} (not declared)</option>` : null}
        </select>
        ${endScreen && scrStates(endScreen).length ? html`<select class="ja-input" aria-label=${`State of the screen step ${n} leaves the person on`} value=${ends.screenState || ""} onChange=${(e) => setEndState(e.currentTarget.value)}>
          <option value="">${ends.screen ? "Its default state" : "In the same state"}</option>
          ${scrStates(endScreen).map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
        </select>` : null}</div>
      <label class="ja-field-cap" for=${`${uid}-role`}>Needs the role</label>
      <div><select id=${`${uid}-role`} class="ja-input" aria-label=${`Role step ${n} needs`} value=${st.requires || ""} onChange=${(e) => setRole(e.currentTarget.value)}>
          <option value="">None: anyone may do it</option>
          ${roles.map((r) => html`<option key=${r} value=${r}>${r}</option>`)}
          ${st.requires && !roles.includes(st.requires) ? html`<option value=${st.requires}>${st.requires}</option>` : null}
        </select>
        ${roles.length ? null : html`<span class="ja-saves">No persona has a role yet. <a href=${href("people")}>Add one in People</a></span>`}</div>
      <span class="ja-field-cap">Depends on</span>
      <div class="ja-detail-checks">${Object.keys(actors).length ? Object.keys(actors).map((k) => html`<label key=${k} class="ja-check"><input type="checkbox" aria-label=${`Step ${n} uses ${whoWord(k)}`} checked=${uses.includes(k)}
          onChange=${(e) => toggle("uses", uses, k, e.currentTarget.checked, `Step ${n} uses ${whoWord(k)}`, `Step ${n} no longer uses ${whoWord(k)}`)} /> ${whoWord(k)}</label>`)
        : html`<span class="ja-saves">No actor is declared yet. <a href=${href("people")}>Add one in People</a></span>`}</div>
      <span class="ja-field-cap">Checks the limit</span>
      <div class="ja-detail-checks">${Object.keys(limits).length ? Object.keys(limits).map((k) => html`<label key=${k} class="ja-check"><input type="checkbox" aria-label=${`Step ${n} checks ${labelOf(limits, k)}`} checked=${checks.includes(k)}
          onChange=${(e) => toggle("checks", checks, k, e.currentTarget.checked, `Step ${n} checks ${labelOf(limits, k)}`, `Step ${n} no longer checks ${labelOf(limits, k)}`)} /> ${labelOf(limits, k)}</label>`)
        : html`<span class="ja-saves">No limit is declared yet. <a href=${href("conditions")}>Add one in Conditions</a></span>`}</div>
      <span class="ja-field-cap">Others see</span>
      <div class="ja-detail-changes">
        ${views.map((v, i) => { const words = `${whoWord(v.viewer)} sees ${v.screen || "a screen"}${v.screenState ? `: ${v.screenState}` : ""}`; return html`<div key=${i} class="ja-row"><span class="ja-meta-tr">${words}</span>
          <button type="button" class="ja-pen" aria-label=${`Remove the view ${words}`} title="Remove this view" onClick=${() => removeView(v)}><${Icon} d="M6 6l12 12M18 6L6 18" /></button></div>`; })}
        ${screens.length ? html`<div class="ja-row ja-wrap">
          <select class="ja-input" aria-label="Who else sees a screen" value=${viewer} onChange=${(e) => setViewer(e.currentTarget.value)}>
            <option value="">Someone else…</option>
            ${who.filter(([k]) => k !== "system").map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
          </select>
          <span>sees</span>
          <select class="ja-input" aria-label="The screen they see" value=${vScreen} onChange=${(e) => setVScreen(e.currentTarget.value)}>
            <option value="">A screen…</option>
            ${screens.map((k) => html`<option key=${k} value=${k}>${k}</option>`)}
          </select>
          <${Button} disabled=${!viewer || !vScreen} onClick=${addView}>Add view<//>
        </div>` : html`<span class="ja-saves">Declare a screen first. <a href=${href("screens")}>Add one in Screens</a></span>`}
      </div>
      <label class="ja-field-cap" for=${`${uid}-inc`}>Stands for</label>
      <div><select id=${`${uid}-inc`} class="ja-input" aria-label=${`Use case step ${n} stands for`} value=${st.include || ""} onChange=${(e) => setInclude(e.currentTarget.value)}>
          <option value="">Nothing: it is a step of its own</option>
          ${others.map((u) => html`<option key=${u.id} value=${u.id}>${u.title || u.id}</option>`)}
        </select>
        <span class="ja-saves">A step can stand for a whole other use case, such as signing in.</span></div>
      <span class="ja-field-cap">Animation</span>
      <${Beats} file=${file} path=${path} st=${st} n=${n} />
    </div>` : null}
    <div class="ja-row"><${Button} variant="quiet" keys="Esc" onClick=${onDone}>Done<//>
      <${Button} variant="quiet" aria-expanded=${more} onClick=${() => setMore(!more)}>${more ? "Fewer details" : "More details"}<//>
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

/** The declared product areas as [id, label]; the file holds a list of { id, label } or a map of id to label. */
export const areasOf = (project) => {
  const g = (project || {}).groups;
  return Array.isArray(g) ? g.filter(isObj).map((x) => [String(x.id), x.label || String(x.id)]) : isObj(g) ? Object.entries(g).map(([k, v]) => [k, typeof v === "string" && v ? v : k]) : [];
};

/** A select that moves a use case to another product area (its `group`); "by its id" removes the key. */
export function AreaPick({ uc, file, onDone }) {
  const store = useStore();
  const areas = areasOf(store.state.data.project);
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const set = async (g) => {
    if ((g || undefined) === uc.group) { onDone(); return; }
    if (await act(() => store.edit(setKey(file, "/group", uc.group, g || undefined)), g ? `Moved to ${(areas.find(([k]) => k === g) || [g, g])[1]}` : "The area follows the use case's id", store.undo)) onDone();
  };
  return html`<span class="ja-row"><select ref=${ref} class="ja-input" aria-label="Product area of this use case" value=${uc.group || ""} onChange=${(e) => set(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Escape") onDone(); }}>
      <option value="">From its id</option>
      ${areas.map(([k, w]) => html`<option key=${k} value=${k}>${w}</option>`)}
      ${uc.group && !areas.some(([k]) => k === uc.group) ? html`<option value=${uc.group}>${uc.group} (not declared)</option>` : null}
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

// ---- deleting anything the model declares

/** Why a removal was refused, in the owner's words: the use cases (by title) and goals that still name the thing. */
export function usedBy(data, refused) {
  const titles = new Map((data.useCases || []).map((u) => [u.id, u.title || u.id]));
  const goals = ((data.project || {}).goals) || {};
  const ucs = pointers(refused).filter((id) => titles.has(id)).map((id) => titles.get(id));
  const theirs = [...new Set(refused.map((x) => (/^project: goal ([^:]+): persona /.exec(x) || [])[1]).filter(Boolean))].map((g) => (isObj(goals[g]) && goals[g].title) || g);
  const parts = [];
  if (ucs.length) parts.push(`${ucs.join(", ")} still ${ucs.length === 1 ? "uses" : "use"} it`);
  if (theirs.length) parts.push(`the goal${theirs.length === 1 ? "" : "s"} ${theirs.map((g) => `"${g}"`).join(", ")} ${theirs.length === 1 ? "is" : "are"} theirs`);
  if (!parts.length) return `Not deleted: ${String(refused[0] || "something still names it").replace(/^project: /, "")}`;
  return `Not deleted: ${parts.join("; ")}. Change ${ucs.length + theirs.length === 1 ? "it" : "them"} first.`;
}

/**
 * A button that removes one thing from a file (project.json unless `file` says otherwise). A removal that something
 * still points to is refused, and the toast names what points to it.
 * path: its JSON Pointer; base: its value now; name: the button's full name; done: the toast; after(): runs once it is gone.
 */
export function DeleteButton({ file, path, base, name, done, after, children = "Delete", variant = "quiet", icon = false }) {
  const store = useStore();
  if (!store.state.writable) return null;
  const go = async () => {
    const data = store.state.data;
    try {
      const r = await store.edit({ op: "remove", file: file || data.sources.project, path, base });
      if (r.ok) { showToast({ text: done, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null }); if (after) after(); }
      else showToast({ text: r.refused ? usedBy(data, r.refused) : `Not deleted: ${why(r)}` });
    } catch (e) { showToast({ text: `Not deleted: ${e.message}` }); }
  };
  if (icon) return html`<button type="button" class="ja-pen" aria-label=${name} title=${name} onClick=${go}><${Icon} d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></button>`;
  return html`<${Button} variant=${variant} aria-label=${name} onClick=${go}>${children}<//>`;
}

/** The edit that adds key to the object at /<part> of project.json (exported for the lens pages). */
export const addToProject = addTo;
