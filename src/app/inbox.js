// The Inbox lens (spec: "Inbox items", "The explorer", "Inbox"): the single queue serve computes, with filter buttons by
// kind (with counts) plus Later, and on each row the actions that clear it.
import { html, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href } from "./router.js";
import { AskClaude, Button, Chip, Empty, ReasonForm, showToast } from "./ui.js";
import { ExtensionForm, StartModel } from "./authoring.js";
import { DraftBox } from "./walkthrough.js";
import { RuleForm } from "./rules.js";
import { productQuestion } from "./coverage.js";
import { QuestionContext } from "./question-card.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PROJECT = "project";

/** Filter buttons: a label and the item kinds it shows. */
const FILTERS = [
  ["drafts", "Drafts", ["draft"]], ["requests", "Requests", ["request"]], ["replies", "Replies", ["reply"]],
  ["branches", "Questions", ["branches", "key", "new"]], ["unreviewed", "Unreviewed", ["unreviewed"]],
  ["checks", "Model checks", ["layer", "goal", "scope", "state", "transition"]], ["outside", "Outside", ["outside"]],
];
const FILTER_OF = Object.fromEntries(FILTERS.flatMap(([f, , kinds]) => kinds.map((k) => [k, f])));

/** The kind word on a row; never colour alone. */
const KIND_WORD = {
  draft: ["Draft", "draft"], request: ["Request", "draft"], reply: ["Reply", "draft"], branches: ["Open questions", "open"], key: ["Open questions · one key", "open"],
  new: ["New questions", "open"], unreviewed: ["Unreviewed", "draft"], layer: ["Missing layer", "muted"], goal: ["Model check", "muted"],
  scope: ["Model check", "muted"], state: ["Model check", "muted"], transition: ["Model check", "muted"], outside: ["Outside", "stale"],
};
const STATUS_WORD = { stale: "stale", question: "question", stalled: "stalled", failed: "failed", queued: "queued", working: "working" };

/** Run a store action; toast its outcome. Returns the answer when it worked. */
async function run(f, done, undo) {
  try {
    const r = await f();
    if (r.ok) { if (done) showToast({ text: done, undo: undo && r.history && r.history.id ? () => undo(r.history.id) : null }); return r; }
    showToast({ text: `Not done: ${r.error || (r.errors || []).join("; ") || (r.refused || []).join("; ") || "it changed since"}` });
  } catch (e) { showToast({ text: `Not done: ${e.message}` }); }
  return null;
}

const ask = (store, kind, scope, text) => run(() => store.request("create", { kind, scope, text }), "Sent to Claude");

/** "<uc>:<key>" → [uc, key]. */
const split = (full) => { const i = full.indexOf(":"); return [full.slice(0, i), full.slice(i + 1)]; };

// ---- one row per kind: detail and actions

function questionsOf(data, it) {
  const d = data.derived || { useCases: {} };
  const q = (uc, key) => (((d.useCases[uc] || {}).candidates || []).find((c) => c.key === key) || {}).question || key;
  if (it.kind === "branches" && it.useCase) return it.keys.map((k) => [k, q(it.useCase, k), (it.reasons || {})[k]]);
  if (it.kind === "branches") return it.keys.map((k) => [k, productQuestion(data.project || {}, k), (it.reasons || {})[k]]);
  return [];
}

function Branches({ data, it, title, tail }) {
  const store = useStore();
  const w = store.state.writable;
  const qs = questionsOf(data, it);
  const [writing, setWriting] = useState(false);
  const uc = it.useCase ? (data.useCases || []).find((u) => u.id === it.useCase) : null;
  const cands = uc ? ((((data.derived || {}).useCases || {})[uc.id] || {}).candidates || []).filter((c) => it.keys.includes(c.key)).map((c) => ({ key: c.key, question: c.question || c.key, anchor: c.anchor })) : [];
  const full = uc ? ((((data.derived || {}).useCases || {})[uc.id] || {}).candidates || []).filter((c) => it.keys.includes(c.key)) : [];
  const [more, setMore] = useState(false);
  const shown = more ? full : full.slice(0, 3);
  if (uc && full.length) return html`
    <div class="ja-inbox-cards">${shown.map((c) => html`<div class="ja-inbox-q" key=${c.key}>
      <${QuestionContext} data=${data} uc=${uc} c=${c} showWhere=${true} />
      ${(it.reasons || {})[c.key] !== undefined ? html`<p class="ja-muted">Claude's draft was rejected${it.reasons[c.key] ? `: ${it.reasons[c.key]}` : ""}</p>` : null}
    </div>`)}
      ${full.length > 3 ? html`<button type="button" class="ja-linklike" onClick=${() => setMore(!more)}>${more ? "Show fewer" : `Show ${full.length - 3} more`}</button>` : null}
      ${it.keptOpen ? html`<p class="ja-muted">${it.keptOpen} kept open by you, not counted</p>` : null}</div>
    <div class="ja-inbox-actions">
      <a class="ja-btn ja-btn-primary" href=${href("coverage", null, null, { uc: it.useCase })}>Decide in Coverage</a>
      ${w ? html`<${Button} variant="claude" onClick=${() => ask(store, "draft-extension", { useCase: it.useCase, candidates: it.keys },
        `Draft extensions for ${plural(it.keys.length, "open branch", "open branches")} in ${title}`)}>Ask Claude to draft them<//>` : null}
      ${w && cands.length && !writing ? html`<${Button} onClick=${() => setWriting(true)}>Write it myself<//>` : null}
      ${tail}
    </div>
    ${writing ? html`<div class="ja-inbox-form"><${ExtensionForm} uc=${uc} file=${(data.sources || {})[uc.id]} candidates=${cands} onDone=${() => setWriting(false)} /></div>` : null}`;
  return html`
    <div class="ja-inbox-detail">${qs.slice(0, 6).map(([k, q, why], i) => html`${i ? " · " : ""}<span title=${k}>${q}${why !== undefined ? html` <span class="ja-muted">(Claude's draft was rejected${why ? `: ${why}` : ""})</span>` : null}</span>`)}${qs.length > 6 ? ` · ${qs.length - 6} more` : ""}
      ${it.keptOpen ? html` <span class="ja-muted">· ${it.keptOpen} kept open by you, not counted</span>` : null}</div>
    <div class="ja-inbox-actions">
      <a class="ja-btn ja-btn-primary" href=${href("coverage", null, null, it.useCase ? { uc: it.useCase } : { q: "decision:open uc:project" })}>Decide in Coverage</a>
      ${w ? html`<${Button} variant="claude" onClick=${() => ask(store, "draft-extension", it.useCase ? { useCase: it.useCase, candidates: it.keys } : { candidates: it.keys.map((k) => `${PROJECT}:${k}`) },
        `Draft extensions for ${plural(it.keys.length, "open branch", "open branches")} in ${title}`)}>Ask Claude to draft them<//>` : null}
      ${w && cands.length && !writing ? html`<${Button} onClick=${() => setWriting(true)}>Write it myself<//>` : null}
      ${tail}
    </div>
    ${writing && uc ? html`<div class="ja-inbox-form"><${ExtensionForm} uc=${uc} file=${(data.sources || {})[uc.id]} candidates=${cands} onDone=${() => setWriting(false)} /></div>` : null}`;
}

function KeyRow({ data, it, tail }) {
  const store = useStore();
  const [deciding, setDeciding] = useState(false);
  const ucs = [...new Set(it.keys.map((f) => split(f)[0]))];
  const titles = new Map((data.useCases || []).map((u) => [u.id, u.title || u.id]));
  const k = it.key.slice("key:".length);
  return html`
    <div class="ja-inbox-detail">${ucs.map((u) => titles.get(u) || u).join(", ")}. One rule can decide it for all ${ucs.length}; each use case can still decide otherwise.</div>
    ${store.state.writable && !deciding ? html`<div class="ja-inbox-actions">
      <${Button} onClick=${() => setDeciding(true)} aria-expanded="false">Decide for all…<//>
      <a class="ja-btn ja-btn-plain" href=${href("coverage", null, null, { q: `decision:open candidate:${k}`, by: "key" })}>Open each</a>
      ${tail}
    </div>` : null}
    ${deciding ? html`<div class="ja-inbox-form"><${RuleForm} label="Decide for all" decides=${k} useCases=${ucs} onDone=${() => setDeciding(false)} /></div>` : null}`;
}

function RequestRow({ data, it, tail }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "answer" | "decide"
  const [text, setText] = useState("");
  const id = it.key.slice("request:".length);
  const w = store.state.writable;
  const r = (data.requests || []).find((x) => x.id === id) || {};
  const answerIt = () => text.trim() && run(() => store.request("answer", { id, text: text.trim() }), "Answer sent").then((ok) => ok && setMode(null));
  const decideIt = async (reason) => {
    const list = (it.keys || []).map((k) => ({ useCase: it.useCase, key: k, decision: "not-applicable", reason }));
    if (await run(() => store.decideMany(list), `Decided ${plural(list.length, "branch", "branches")}: not applicable`)) setMode(null);
  };
  return html`
    ${it.status === "question" && r.text ? html`<div class="ja-inbox-detail">About: ${r.text}</div>` : null}
    ${it.status === "stalled" ? html`<div class="ja-inbox-detail">The Claude session stopped; the request was put back in the queue.</div>` : null}
    ${w && !mode ? html`<div class="ja-inbox-actions">
      ${it.actions.includes("Answer") ? html`<${Button} variant="primary" onClick=${() => setMode("answer")}>Answer…<//>` : null}
      ${it.actions.includes("Decide") ? html`<${Button} onClick=${() => setMode("decide")}>Decide: not applicable…<//>` : null}
      ${it.actions.includes("Retry") ? html`<${Button} onClick=${() => run(() => store.request("retry", { id }), "Queued again")}>Retry<//>` : null}
      ${it.actions.includes("Cancel") ? html`<${Button} variant="quiet" onClick=${() => run(() => store.request("cancel", { id }), "Cancelled")}>Cancel<//>` : null}
      ${tail}
    </div>` : null}
    ${mode === "answer" ? html`<div class="ja-inbox-form">
      <input class="ja-input" aria-label="Your answer" value=${text} autofocus
        onInput=${(e) => setText(e.currentTarget.value)}
        onKeyDown=${(e) => { if (e.key === "Enter") answerIt(); if (e.key === "Escape") setMode(null); }} />
      <div class="ja-row">
        <${Button} variant="primary" onClick=${answerIt} disabled=${!text.trim()}>Send answer<//>
        <${Button} variant="quiet" onClick=${() => setMode(null)}>Cancel<//>
      </div>
    </div>` : null}
    ${mode === "decide" ? html`<${ReasonForm} cls="ja-inbox-form" saves=${`Closes ${(it.keys || []).join(", ")}; the request stops asking about them`}
      onSave=${decideIt} onCancel=${() => setMode(null)} />` : null}`;
}

function DraftRow({ data, it, tail }) {
  const store = useStore();
  const id = it.key.slice("draft:".length);
  const draft = (data.drafts || []).find((d) => d.id === id);
  if (!draft) return null;
  const stale = draft.state === "stale";
  const redraft = () => {
    const req = (data.requests || []).find((r) => r.id === draft.request);
    const scope = { ...(isObj(req && req.scope) ? req.scope : it.useCase ? { useCase: it.useCase } : {}), replaces: draft.id };
    return ask(store, (req && req.kind) || "draft-extension", scope, `Re-draft: ${draft.summary || draft.id}`);
  };
  return html`
    ${it.keys ? html`<div class="ja-inbox-detail">Answers ${plural(it.keys.length, "open question")}.</div>` : null}
    ${draft.state === "invalid" ? null : html`<${DraftBox} draft=${draft} useCase=${it.useCase} />`}
    <div class="ja-inbox-actions">
      ${it.useCase ? html`<a class="ja-btn ja-btn-plain" href=${href("uc", it.useCase, "map")}>Review on the map</a>` : null}
      ${store.state.writable && (stale || draft.state === "invalid") ? html`<${Button} variant="claude" onClick=${redraft}>Re-draft<//>` : null}
      ${store.state.writable && draft.state === "invalid" ? html`<${Button} onClick=${() => run(() => store.draft("reject", id), "Rejected")}>Reject<//>` : null}
      ${tail}
    </div>`;
}

function Unreviewed({ data, it, tail }) {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const u = (data.useCases || []).find((x) => x.id === it.useCase) || {};
  const dec = isObj(u.decisions) ? u.decisions : {};
  async function all() {
    setBusy(true);
    let n = 0;
    for (const k of it.keys) if (await run(() => store.review({ useCase: it.useCase, key: k }), null)) n++;
    setBusy(false);
    showToast({ text: `Reviewed ${n} of ${it.keys.length}` });
  }
  return html`
    <div class="ja-inbox-detail">${it.keys.map((k, i) => html`${i ? "; " : ""}<code class="ja-key">${k}</code> ${(dec[k] || {}).decision || ""}${(dec[k] || {}).reason ? ` (“${dec[k].reason}”)` : ""}`)}</div>
    <div class="ja-inbox-actions">
      ${store.state.writable ? html`<${Button} onClick=${all} disabled=${busy}>Review all<//>` : null}
      <a class="ja-btn ja-btn-plain" href=${href("uc", it.useCase, "definition")}>Open the use case</a>
      ${tail}
    </div>`;
}

/** Model checks and the rest: actions that send to Claude, write directly, or open the page that changes it. */
function Other({ data, it, tail }) {
  const store = useStore();
  const w = store.state.writable;
  const p = data.project || {};
  const rest = it.key.slice(it.key.indexOf(":") + 1);
  const file = (data.sources && data.sources.project) || "project.json";
  const btn = (label, f, variant = "plain") => html`<${Button} variant=${variant} onClick=${f}>${label}<//>`;
  const link = (label, to) => html`<a class="ja-btn ja-btn-plain" href=${to}>${label}</a>`;
  const acts = [];
  if (it.kind === "new") {
    acts.push(html`<div class="ja-inbox-detail">They are not in the counts until you show them.</div>`);
    if (w) acts.push(btn("Show them", () => run(() => store.seen({ newKeys: true }), "They joined their use cases' rows"), "primary"));
  } else if (it.kind === "outside") {
    if (it.keys) acts.push(html`<div class="ja-inbox-detail">${it.keys.join(", ")}. There is nothing to undo; git holds the history.</div>`);
    if (w) acts.push(btn("Mark seen", () => run(() => store.seen({ outside: it.key === "outside:git" ? "all" : rest }), "Marked seen")));
  } else if (it.kind === "goal") {
    if (w) acts.push(btn("Propose use cases", () => ask(store, "propose-use-cases", { goal: rest }, `Propose use cases for the goal "${((p.goals || {})[rest] || {}).title || rest}".`), "claude"));
  } else if (it.kind === "scope") {
    acts.push(link("Set scope", href("conditions", null, null, { c: rest })));
    if (w) {
      acts.push(btn("Applies everywhere", () => run(() => store.edit({ op: "add", file, path: `/conditions/${rest.replace(/~/g, "~0").replace(/\//g, "~1")}/everywhere`, value: true }), "Saved: applies everywhere", store.undo)));
      acts.push(btn("Make it a product-wide extension", () => ask(store, "product-extension", { condition: rest }, `Draft a product-wide extension for ${((p.conditions || {})[rest] || {}).label || rest}.`), "claude"));
    }
  } else if (it.kind === "state") {
    const i = rest.lastIndexOf(":");
    const [sc, st] = [rest.slice(0, i), rest.slice(i + 1)];
    if (w) acts.push(btn("Draft an extension", () => ask(store, "draft-extension", { screen: sc, state: st, candidates: [`${PROJECT}:screen:${sc}:${st}`] }, `Draft an extension that shows ${sc}: ${st}.`), "claude"));
    acts.push(link("Open the screen", href("screen", sc)));
  } else if (it.kind === "transition") {
    const [o] = rest.split(":");
    if (w) acts.push(btn("Propose a use case", () => ask(store, "new-use-case", { transition: rest }, `Propose a use case that takes ${it.title.replace(/^No scenario takes /, "")}.`), "claude"));
    acts.push(link("Open the object", href("object", o)));
  } else if (it.kind === "layer") {
    const [uc, layer] = [rest.slice(0, rest.lastIndexOf(":")), rest.slice(rest.lastIndexOf(":") + 1)];
    if (w) acts.push(btn("Ask Claude to draft it", () => ask(store, "draft-layer", { useCase: uc, layer }, `Draft the ${layer} layer of ${uc}.`), "claude"));
    acts.push(link("Open the use case", href("uc", uc, "definition")));
  }
  return html`<div class="ja-inbox-actions">${acts}${tail}</div>`;
}

function Row({ data, it, aside }) {
  const store = useStore();
  const [word, tone] = KIND_WORD[it.kind] || [it.kind, "muted"];
  const w = store.state.writable;
  const uc = it.useCase && (data.useCases || []).find((u) => u.id === it.useCase);
  const title = uc ? uc.title || uc.id : it.useCase || "the whole product";
  const Body = { draft: DraftRow, request: RequestRow, branches: Branches, key: KeyRow, unreviewed: Unreviewed }[it.kind] || Other;
  const isDraft = it.kind === "draft";
  return html`<li class=${`ja-inbox-row is-${it.kind}`} data-item=${it.key}>
    <span class=${`ja-chip ja-tone-${tone} ja-inbox-kind`}>${word}${STATUS_WORD[it.status] ? ` · ${it.status}` : ""}</span>
    <div class="ja-inbox-main">
      <div class="ja-inbox-title">${it.kind === "reply" ? html`<span class="ja-claude-text">Claude:</span> ` : null}${it.title}${isDraft && uc ? html` <span class="ja-muted">· draft on ${title}</span>` : null}</div>
      ${it.kind === "reply" && uc ? html`<div class="ja-inbox-detail">About ${title}</div>` : null}
      <${Body} data=${data} it=${it} title=${title} tail=${w ? html`
        ${it.kind === "reply" ? html`<${Button} onClick=${() => run(() => store.request("read", { id: it.key.slice("reply:".length) }), "Moved to History")}>Mark read<//>` : null}
        ${it.actions.includes("Later") ? html`<${Button} variant="quiet" onClick=${() => run(() => store.later(it.key, it.sig), "Set aside")}>Later<//>` : null}
        ${aside ? html`<${Button} onClick=${() => run(() => store.bringBack(it.key), "Brought back")}>Bring back<//>` : null}` : null} />
    </div>
  </li>`;
}

export function Inbox({ route }) {
  const store = useStore();
  const data = store.state.data;
  const ib = data.inbox || { items: [], later: [] };
  const [filter, setFilter] = useState(route.params.kind || "all");
  const p = data.project || {};
  if (!(data.useCases || []).length && !Object.keys(p.goals || {}).length) return html`<${StartModel} />`;
  const counts = new Map();
  for (const it of ib.items) { const f = FILTER_OF[it.kind] || "checks"; counts.set(f, (counts.get(f) || 0) + 1); }
  const list = filter === "later" ? ib.later : filter === "all" ? ib.items : ib.items.filter((it) => (FILTER_OF[it.kind] || "checks") === filter);
  const btn = (f, label, n) => html`<button key=${f} type="button" class=${`ja-btn ja-btn-plain ja-inbox-filter${filter === f ? " is-on" : ""}`}
    aria-pressed=${filter === f} onClick=${() => setFilter(f)}>${label} <span class="ja-inbox-n">${n}</span></button>`;
  return html`<section class="ja-inbox">
    <h1 class="ja-h1">Inbox</h1>
    <p class="ja-lede">What needs you. Claude and the checks add items; you clear them, or set them aside with Later. Drafts, questions and replies first, then the most-used use cases.</p>
    ${data.inbox ? null : html`<p class="ja-warn">The model cannot be derived, so the Inbox is empty: ${(data.problems || []).join("; ")}</p>`}
    <div class="ja-row ja-wrap" role="group" aria-label="Filter the Inbox">
      ${btn("all", "All", ib.items.length)}
      ${FILTERS.filter(([f]) => counts.get(f)).map(([f, label]) => btn(f, label, counts.get(f)))}
      ${btn("later", "Later", ib.later.length)}
    </div>
    ${list.length
      ? html`<ul class="ja-inbox-list">${list.map((it) => html`<${Row} key=${it.key} data=${data} it=${it} aside=${filter === "later"} />`)}</ul>`
      : html`<${Empty} title=${filter === "later" ? "Nothing set aside" : "Nothing needs you"}>${filter === "later" ? "Items you set aside with Later wait here." : "Claude's drafts, questions and the model's open branches arrive here."}<//>`}
    ${store.state.writable ? html`<div class="ja-inbox-ask"><h2 class="ja-h2">Ask Claude</h2>
      <${AskClaude} kind="ask" scope=${{}} label="Ask Claude about this product" placeholder="Why is something open? What is missing?" /></div>` : null}
  </section>`;
}
