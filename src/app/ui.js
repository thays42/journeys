// Small shared components: the owner's edit field, chips and status words, buttons, toasts, empty states.
import { html, useEffect, useLayoutEffect, useRef, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";

// ---- icons

export const Pencil = () => html`<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`;
export const Search = () => html`<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>`;

// ---- chips, status words, buttons

/** A small label. tone: open (red dashed), draft (Claude blue dashed), stale (amber), rust, ok, muted. */
export const Chip = ({ tone = "muted", title, children }) => html`<span class=${`ja-chip ja-tone-${tone}`} title=${title}>${children}</span>`;

const WORDS = {
  open: ["Open", "open"], draft: ["Draft", "draft"], stale: ["Stale", "stale"], stalled: ["Stalled", "stale"],
  ready: ["Ready", "draft"], unreviewed: ["Unreviewed", "draft"], queued: ["Queued", "draft"], working: ["Working", "draft"],
  question: ["Question", "draft"], failed: ["Failed", "open"], handled: ["Handled", "ok"], missing: ["Missing", "open"],
  exists: ["Exists", "ok"], wanted: ["Wanted", "muted"], done: ["Done", "draft"], cancelled: ["Cancelled", "muted"],
  "not-applicable": ["Not applicable", "muted"], elsewhere: ["Elsewhere", "muted"], rule: ["Rule", "muted"], extension: ["Extension", "rust"],
};

/** A state as a word with its colour; never colour alone. */
export function StatusWord({ status }) {
  const [word, tone] = WORDS[status] || [String(status), "muted"];
  return html`<${Chip} tone=${tone}>${word}<//>`;
}

/** variant: plain (outline), primary (filled), claude (blue outline: sends to Claude), quiet. keys: shown on the control. */
export function Button({ variant = "plain", keys, children, type = "button", ...rest }) {
  return html`<button type=${type} class=${`ja-btn ja-btn-${variant}`} ...${rest}>${children}${keys ? html`<kbd class="ja-kbd">${keys}</kbd>` : null}</button>`;
}

/**
 * The reason box for Not applicable (spec: "Decisions": not-applicable, with a reason). It takes focus when it opens;
 * Save stays disabled until a reason is typed. onSave gets the trimmed reason.
 */
export function ReasonForm({ label = "Why it does not apply", cap, save = "Save decision", saves, onSave, onCancel, cls = "ja-lane-form", id }) {
  const [text, setText] = useState("");
  const ref = useRef(null);
  // Layout effect: focus as the box is drawn, so text typed at once goes into it.
  useLayoutEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const why = text.trim();
  const go = () => { if (why) onSave(why); };
  return html`<div class=${cls}>
    ${cap ? html`<label class="ja-field-cap" for=${id}>${cap}</label>` : null}
    <input ref=${ref} id=${id} class="ja-input" aria-label=${label} placeholder=${cap ? "" : label} value=${text} aria-required="true"
      onInput=${(e) => setText(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); go(); } if (e.key === "Escape") onCancel(); }} />
    <div class="ja-row"><${Button} variant="primary" disabled=${!why} onClick=${go}>${save}<//><${Button} variant="quiet" onClick=${onCancel}>Cancel<//>
      <span class="ja-saves">${why ? saves || "" : "A reason is needed to save"}</span></div>
  </div>`;
}

export function Empty({ title, children }) {
  return html`<div class="ja-empty">${title ? html`<p class="ja-empty-title">${title}</p>` : null}${children ? html`<p>${children}</p>` : null}</div>`;
}

// ---- toasts

const toasts = { list: [], listeners: new Set(), next: 1 };
const emit = () => { for (const fn of toasts.listeners) fn([...toasts.list]); };
export function dismissToast(id) { toasts.list = toasts.list.filter((t) => t.id !== id); emit(); }

/** Show a toast; undo (optional) is called by its Undo button. Returns its id. */
export function showToast({ text, undo, ms = 8000 }) {
  const id = toasts.next++;
  toasts.list = [...toasts.list.slice(-2), { id, text, undo }];
  emit();
  if (ms) setTimeout(() => dismissToast(id), ms);
  return id;
}

export function Toast({ toast }) {
  const undo = async () => {
    dismissToast(toast.id);
    try {
      const r = await toast.undo();
      showToast({ text: r && r.ok === false ? `Could not undo: ${r.error || "it changed since"}` : "Undone" });
    } catch (e) { showToast({ text: `Could not undo: ${e.message}` }); }
  };
  return html`<div class="ja-toast">
    <span>${toast.text}</span>
    ${toast.undo ? html`<${Button} variant="quiet" onClick=${undo}>Undo<//>` : null}
    <button type="button" class="ja-toast-x" aria-label="Dismiss" onClick=${() => dismissToast(toast.id)}>×</button>
  </div>`;
}

export function Toasts() {
  const [list, setList] = useState(toasts.list);
  useEffect(() => { toasts.listeners.add(setList); return () => toasts.listeners.delete(setList); }, []);
  return html`<div class="ja-toasts" role="status" aria-live="polite">${list.map((t) => html`<${Toast} key=${t.id} toast=${t} />`)}</div>`;
}

// ---- the owner's edit field

const show = (v) => (v === undefined || v === null ? "" : String(v));
const within = (a, b) => a === b || a.startsWith(b + "/") || b.startsWith(a + "/");

/** Ready drafts with an op on file at (or around) path: "The draft 'x' changes this; saving will make it stale". */
export function draftsOn(data, file, path) {
  if (!data || !file || !path) return [];
  return (data.drafts || []).filter((d) => d.state === "ready" && (d.groups || []).some((g) => (g.ops || []).some((o) => o.file === file && typeof o.path === "string" && within(o.path, path))));
}

/**
 * EditField({ value, file, path, label, onSave, multiline }): the value with a pencil. Enter saves, Esc cancels.
 * Saves with onSave(text, base) or, without it, a replace edit of path in file. A value that changes while the owner
 * types keeps the typed text and shows both values ("Use mine" / "Use theirs"); so does a save refused as stale.
 */
export function EditField({ value, file, path, label = "value", onSave, multiline = false, placeholder = "", children }) {
  const store = useStore();
  const writable = store ? store.state.writable : true;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [base, setBase] = useState(value);
  const [theirs, setTheirs] = useState(undefined);   // the other value while in conflict
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const input = useRef(null);
  const id = useRef(`ja-f${Math.random().toString(36).slice(2, 8)}`).current;

  // A change from elsewhere while editing: keep the text, show both values.
  useEffect(() => { if (editing && !saving && show(value) !== show(base)) setTheirs(value); }, [value]);
  useLayoutEffect(() => { if (editing && input.current) input.current.focus(); }, [editing]);

  const start = () => { setText(show(value)); setBase(value); setTheirs(undefined); setError(null); setEditing(true); };
  const cancel = () => { setEditing(false); setTheirs(undefined); setError(null); };
  const mine = () => { setBase(theirs); setTheirs(undefined); input.current && input.current.focus(); };
  const useTheirs = () => { setText(show(theirs)); setBase(theirs); setTheirs(undefined); setEditing(false); };

  async function save() {
    if (theirs !== undefined || saving || !writable) return;
    if (text === show(base)) { cancel(); return; }
    setSaving(true); setError(null);
    try {
      const r = onSave ? await onSave(text, base) : await store.edit({ op: "replace", file, path, base, value: text });
      if (r && r.ok) {
        setEditing(false);
        const h = r.history;
        showToast({ text: `Saved ${label.toLowerCase()}`, undo: h && h.id ? () => store.undo(h.id) : null });
      } else if (r && r.conflict) setTheirs(r.conflict.current);
      else setError((r && (r.refused ? r.refused.join("; ") : r.error)) || "Not saved");
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  const keys = (e) => {
    if (e.key === "Escape") { e.preventDefault(); cancel(); }
    else if (e.key === "Enter" && !(multiline && e.shiftKey)) { e.preventDefault(); save(); }
  };

  if (!editing) {
    return html`<span class="ja-field">
      <span class=${show(value) ? "ja-field-value" : "ja-field-value ja-muted"}>${children || show(value) || placeholder || "Not set"}</span>
      ${writable ? html`<button type="button" class="ja-pen" aria-label=${`Edit ${label.toLowerCase()}`} title=${`Edit ${label.toLowerCase()}`} onClick=${start}><${Pencil} /></button>` : null}
    </span>`;
  }

  const warn = draftsOn(store && store.state.data, file, path);
  const Input = multiline ? "textarea" : "input";
  return html`<span class="ja-field ja-field-editing">
    <${Input} id=${id} ref=${input} class="ja-input" aria-label=${label} value=${text} rows=${multiline ? 3 : undefined}
      onInput=${(e) => setText(e.currentTarget.value)} onKeyDown=${keys} disabled=${saving} />
    ${theirs !== undefined ? html`<span class="ja-conflict" role="group" aria-label="Changed since you started">
      <strong>Changed since you started</strong>
      <span class="ja-conflict-row"><span class="ja-cap">Now saved</span><span>${show(theirs) || "(empty)"}</span></span>
      <span class="ja-conflict-row"><span class="ja-cap">Yours</span><span>${text || "(empty)"}</span></span>
      <span class="ja-row"><${Button} onClick=${mine}>Use mine<//><${Button} onClick=${useTheirs}>Use theirs<//></span>
    </span>` : null}
    ${warn.map((d) => html`<span class="ja-warn" key=${d.id}>The draft '${d.summary || d.id}' changes this; saving will make it stale.</span>`)}
    ${error ? html`<span class="ja-error" role="alert">${error}</span>` : null}
    <span class="ja-row">
      <${Button} variant="primary" keys="Enter" onClick=${save} disabled=${theirs !== undefined || saving || !writable}>Save<//>
      <${Button} variant="quiet" keys="Esc" onClick=${cancel}>Cancel<//>
      <span class="ja-saves">${writable ? `Saves to .journeys/${file || ""}` : "Read-only until serve is back"}</span>
    </span>
  </span>`;
}

// ---- saving a field that may not exist yet

/** "/decisions/" + esc(key): a JSON Pointer segment. */
export const esc = (s) => String(s).replace(/~/g, "~0").replace(/\//g, "~1");

/** onSave for EditField: replace the value at path, or add it when the file has none there yet. */
export function saveAt(store, file, path) {
  return (text, base) => (base === undefined
    ? store.edit({ op: "add", file, path, value: text })
    : store.edit({ op: "replace", file, path, base, value: text }));
}

// ---- asking Claude

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";

/**
 * A box that sends a request to Claude: POST /__request__ { action: "create", kind, scope, text }.
 * label names the text box; button is the send button's words. Hidden when the page is read-only.
 */
export function AskClaude({ kind = "ask", scope, label = "Ask Claude", placeholder = "", button = "Ask Claude", onSent, autofocus = false }) {
  const store = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const box = useRef(null);
  useLayoutEffect(() => { if (autofocus && box.current) box.current.focus(); }, []);
  if (!store.state.writable) return null;
  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await store.request("create", { kind, scope, text: text.trim() });
      if (r.ok) { setText(""); showToast({ text: "Sent to Claude" }); onSent && onSent(r.request); }
      else setError(r.error || "Not sent");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  const keys = (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } };
  return html`<div class="ja-ask">
    <textarea ref=${box} class="ja-ask-box" rows="2" aria-label=${label} placeholder=${placeholder} value=${text}
      onInput=${(e) => setText(e.currentTarget.value)} onKeyDown=${keys} disabled=${busy}></textarea>
    <span class="ja-row">
      <${Button} variant="claude" keys=${`${MOD} ↵`} onClick=${send} disabled=${busy || !text.trim()}>${button}<//>
      <span class="ja-saves">Claude answers with a draft or a reply in the Inbox.</span>
    </span>
    ${error ? html`<span class="ja-error" role="alert">${error}</span>` : null}
  </div>`;
}

/** Requests as rows: status word, text, and the reply or error when there is one. */
export function RequestList({ requests }) {
  if (!requests.length) return null;
  return html`<ul class="ja-requests">${requests.map((r) => html`<li key=${r.id} class="ja-request">
    <${StatusWord} status=${r.status} /><span class="ja-request-text">${r.text}</span>
    ${r.question ? html`<span class="ja-muted">Claude asks: ${r.question}</span>` : null}
    ${r.reply ? html`<span class="ja-muted">Reply: ${r.reply}</span>` : null}
    ${r.error ? html`<span class="ja-error">${r.error}</span>` : null}
  </li>`)}</ul>`;
}

// ---- running an action

/**
 * Run a store action f(); toast `done` (with Undo when it wrote a History entry and undo is given) or why it was not
 * saved. Returns the response when it succeeded, else null.
 */
export async function act(f, done, undo) {
  try {
    const r = await f();
    if (r && r.ok) {
      const h = r.history;
      showToast({ text: done, undo: undo && h && h.id ? () => undo(h.id) : null });
      return r;
    }
    const why = (r && (r.error || (r.refused || []).join("; ") || (r.errors || []).join("; "))) || "it changed since";
    showToast({ text: `Not saved: ${why}` });
  } catch (e) { showToast({ text: `Not saved: ${e.message}` }); }
  return null;
}

/** "Low battery!" → "low-battery": an id for something added by its label. */
export const slugOf = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
