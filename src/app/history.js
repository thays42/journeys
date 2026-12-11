// The History lens (spec: "The explorer", "History"; "Drafts": Undo): accepted, rejected and undone drafts, direct edits
// and decisions, replies, newest first, each with what it changed and Undo where serve allows it. A refused undo names
// what changed since and offers to ask Claude to undo it.
import { html, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href } from "./router.js";
import { Button, Chip, Empty, showToast } from "./ui.js";
import { numbers, mainOf, stepId } from "./numbers.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const unesc = (s) => s.replace(/~1/g, "/").replace(/~0/g, "~");
const short = (v) => { const s = typeof v === "string" ? v : JSON.stringify(v); return s.length > 90 ? `${s.slice(0, 89)}…` : s; };
const DECISION_WORD = { "not-applicable": "not applicable", elsewhere: "answered elsewhere", open: "kept open" };

/** The use case a model file holds, from the sources map. */
function ucOfFile(data, file) {
  const id = Object.entries(data.sources || {}).find(([k, f]) => k !== "project" && f === file)?.[0];
  return (data.useCases || []).find((u) => u.id === id) || null;
}

/** "step 2 action", "extension 2a when", … for an @id path in a use case. */
function placeWords(u, path) {
  const segs = path.split("/").slice(1).map(unesc);
  const field = segs[segs.length - 1];
  if (!u) return segs.join(" ");
  const nums = numbers(u);
  if (segs[0] === "steps" && segs[1] && segs[1].startsWith("@")) {
    const i = mainOf(u).findIndex((st, k) => stepId(st, k) === segs[1].slice(1));
    return `step ${i + 1}${segs.length > 2 ? ` ${field}` : ""}`;
  }
  if (segs[0] === "extensions" && segs[1] && segs[1].startsWith("@")) {
    const e = segs[1].slice(1);
    const label = nums.ext.get(e) || e;
    if (segs[2] === "steps" && segs[3]) return `extension ${label} step ${nums.step.get(segs[3].slice(1)) || segs[3].slice(1)}${segs.length > 4 ? ` ${field}` : ""}`;
    return `extension ${label}${segs.length > 2 ? ` ${field}` : ""}`;
  }
  return segs.join(" ");
}

/** What an entry did, in words: { who, title, detail, kind }. */
export function describe(data, e, byId) {
  const titleOf = (id) => ((data.useCases || []).find((u) => u.id === id) || {}).title || id;
  if (e.type === "edit" && isObj(e.op)) {
    const op = e.op;
    const u = ucOfFile(data, op.file);
    const where = u ? u.title || u.id : op.file;
    const dec = /^\/decisions(?:\/(.+))?$/.exec(op.path || "");
    if (dec) {
      const key = dec[1] ? unesc(dec[1]) : Object.keys(isObj(op.value) ? op.value : {})[0];
      const v = dec[1] ? op.value : isObj(op.value) ? op.value[key] : null;
      if (op.op === "remove") return { who: "You", kind: "decision", title: `Reopened · ${key}`, detail: where };
      const by = isObj(v) && v.by === "claude" ? "Claude" : "You";
      if (isObj(v) && isObj(op.base) && op.base.by === "claude" && v.reviewed === true && op.base.reviewed !== true)
        return { who: "You", kind: "decision", title: `Reviewed · ${key}`, detail: where };
      return {
        who: by, kind: "decision", title: `Decided: ${DECISION_WORD[(v || {}).decision] || (v || {}).decision} · ${key}`,
        detail: [where, v && v.reason ? `“${v.reason}”` : null, v && v.useCase ? `answered in ${titleOf(v.useCase)}` : null].filter(Boolean).join(" · "),
      };
    }
    const rule = /^\/rules(?:\/(.+))?$/.exec(op.path || "");
    if (rule && op.op === "add") {
      const r = rule[1] ? op.value : Object.values(op.value || {})[0];
      return { who: "You", kind: "edit", title: `New rule · ${(r && r.text) || rule[1] || ""}`, detail: `Decides ${[].concat((r && r.decides) || []).join(", ")}` };
    }
    // A whole use case: created (the op holds it) or deleted (the inverse holds it, to bring it back).
    if (op.op === "create-file" || op.op === "delete-file") {
      const was = op.op === "create-file" ? op.value : isObj(e.inverse) ? e.inverse.value : null;
      return { who: "You", kind: "edit", title: `${op.op === "create-file" ? "Created" : "Deleted"} the use case`, detail: [isObj(was) && was.title ? was.title : null, op.file].filter(Boolean).join(" · ") };
    }
    const place = placeWords(u, op.path || "");
    const verb = { replace: "Edited", add: "Added", remove: "Removed", insert: "Inserted" }[op.op] || "Changed";
    const change = op.op === "replace" && op.base !== undefined ? `“${short(op.base)}” → “${short(op.value)}”`
      : op.op === "remove" ? `was “${short(op.base)}”` : op.value !== undefined ? `“${short(op.value)}”` : "";
    return { who: "You", kind: "edit", title: `${verb} ${place}`, detail: [where, change].filter(Boolean).join(" · ") };
  }
  if (e.type === "accept") {
    const d = e.draft || {};
    return { who: "You", kind: "accept", title: `Accepted draft · ${d.summary || d.id}`, detail: [(e.writes || []).length ? `wrote ${e.writes.join(", ")}` : null, Array.isArray(e.groups) && d.groups && e.groups.length < d.groups.length ? `${e.groups.length} of ${d.groups.length} groups` : null].filter(Boolean).join(" · ") };
  }
  if (e.type === "reject") {
    const d = e.draft || {};
    return { who: "You", kind: "reject", title: `Rejected draft · ${d.summary || d.id}`, detail: [e.reason ? `your reason: “${e.reason}”` : null, (d.answers || []).length ? `${plural(d.answers.length, "branch", "branches")} stay${d.answers.length === 1 ? "s" : ""} open` : null].filter(Boolean).join(" · ") };
  }
  if (e.type === "undo") {
    const of = byId.get(e.of);
    return { who: "You", kind: "undo", title: `Undid: ${of ? describe(data, of, byId).title : e.of}`, detail: (e.writes || []).length ? `wrote ${e.writes.join(", ")}` : "" };
  }
  if (e.type === "reply") return { who: "Claude", kind: "reply", title: `Replied: ${e.text || ""}`, detail: e.reply ? `“${short(e.reply)}”` : e.draft ? `with draft ${e.draft}` : "" };
  if (e.type === "discard") return { who: "Claude", kind: "discard", title: "Arrived after its request was cancelled; discarded", detail: [e.request, e.reply ? `“${short(e.reply)}”` : null].filter(Boolean).join(" · ") };
  return { who: "", kind: e.type || "other", title: e.type || "Change", detail: "" };
}

const FILTERS = [["accept", "Accepted"], ["reject", "Rejected"], ["decision", "Decisions"], ["edit", "Edits"], ["undo", "Undone"], ["reply", "Replies"], ["discard", "Discarded"]];

function dayOf(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "Earlier";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const days = Math.round((today - that) / 864e5);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
const timeOf = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); };

function Entry({ data, e, d, undone }) {
  const store = useStore();
  const [refused, setRefused] = useState(null);
  const [busy, setBusy] = useState(false);
  const canUndo = (e.type === "edit" || e.type === "accept") && !undone && store.state.writable;
  async function undo() {
    setBusy(true); setRefused(null);
    try {
      const r = await store.undo(e.id);
      if (r.ok) showToast({ text: "Undone" });
      else setRefused(r.error || "It changed since.");
    } catch (err) { setRefused(err.message); } finally { setBusy(false); }
  }
  async function askUndo() {
    try {
      const r = await store.request("create", { kind: "undo", scope: { history: e.id }, text: `Undo ${d.title} (${e.id}). It could not be undone directly: ${refused}` });
      showToast({ text: r.ok ? "Sent to Claude" : `Not sent: ${r.error}` });
      if (r.ok) setRefused(null);
    } catch (err) { showToast({ text: `Not sent: ${err.message}` }); }
  }
  const tone = d.who === "Claude" ? "draft" : "muted";
  return html`<li class="ja-hist-row" data-history=${e.id}>
    <span class="ja-hist-time">${timeOf(e.at)}</span>
    <span>${d.who ? html`<${Chip} tone=${tone}>${d.who}<//>` : null}</span>
    <div class="ja-hist-body">
      <div class="ja-hist-title">${d.title}</div>
      ${d.detail ? html`<div class="ja-hist-detail">${d.detail}</div>` : null}
      ${undone ? html`<div class="ja-hist-detail ja-muted">Undone</div>` : null}
      ${refused ? html`<div class="ja-hist-refused"><p class="ja-error" role="alert">Could not undo: ${refused}</p>
        <${Button} variant="claude" onClick=${askUndo}>Ask Claude to undo it<//></div>` : null}
    </div>
    <div class="ja-hist-side">
      ${canUndo ? html`<${Button} onClick=${undo} disabled=${busy}>Undo<//>` : null}
      ${e.type === "reject" && (e.draft || {}).answers && (e.draft.answers || []).length ? html`<a class="ja-btn ja-btn-plain" href=${href("inbox")}>In the Inbox</a>` : null}
    </div>
  </li>`;
}

export function History() {
  const store = useStore();
  const data = store.state.data;
  const list = Array.isArray(data.history) ? data.history.filter(isObj) : [];
  const [filter, setFilter] = useState("all");
  const byId = new Map(list.map((e) => [e.id, e]));
  const undone = new Set(list.filter((e) => e.type === "undo").map((e) => e.of));
  const rows = list.map((e) => ({ e, d: describe(data, e, byId) }));
  const counts = new Map();
  for (const r of rows) counts.set(r.d.kind, (counts.get(r.d.kind) || 0) + 1);
  const shown = filter === "all" ? rows : rows.filter((r) => r.d.kind === filter);
  const days = [];
  for (const r of shown) { const day = dayOf(r.e.at); if (!days.length || days[days.length - 1][0] !== day) days.push([day, []]); days[days.length - 1][1].push(r); }
  const btn = (f, label, n) => html`<button key=${f} type="button" class=${`ja-btn ja-btn-plain ja-inbox-filter${filter === f ? " is-on" : ""}`}
    aria-pressed=${filter === f} onClick=${() => setFilter(f)}>${label}${n != null ? html` <span class="ja-inbox-n">${n}</span>` : null}</button>`;
  return html`<section class="ja-hist">
    <h1 class="ja-h1">History</h1>
    <p class="ja-lede">Every change to the model and every decision, newest first, from <code>.journeys/history.jsonl</code>. Undo reverses one change if nothing after it depends on it. Git still holds the real history: Journeys never commits.</p>
    <div class="ja-row ja-wrap" role="group" aria-label="Filter History">
      ${btn("all", "All", rows.length)}
      ${FILTERS.filter(([k]) => counts.get(k)).map(([k, label]) => btn(k, label, counts.get(k)))}
    </div>
    ${shown.length ? html`<div class="ja-hist-list">${days.map(([day, rs]) => html`<section key=${day} class="ja-hist-day" aria-label=${day}>
      <h2 class="ja-cap ja-hist-dayname">${day}</h2>
      <ul>${rs.map(({ e, d }) => html`<${Entry} key=${e.id} data=${data} e=${e} d=${d} undone=${undone.has(e.id)} />`)}</ul>
    </section>`)}</div>`
      : html`<${Empty} title="Nothing yet">Edits, decisions and drafts you accept or reject are listed here.<//>`}
  </section>`;
}
