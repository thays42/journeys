// The Coverage lens (spec: "The explorer", "Coverage"; "Coverage numbers"): every question the model asks, open by
// default, grouped by use case or by question; the four numbers side by side, never a ratio; rows selected and decided
// together, or turned into a rule with a preview of its reach; Reopen on decided rows; keywords uc:, question:, kind:,
// layer:, decision:, by:, reviewed:; a second tab lists the Unpredicted extensions.
import { html, useEffect, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href } from "./router.js";
import { Button, Chip, EditField, Empty, ReasonForm, Search, StatusWord, esc, saveAt, showToast } from "./ui.js";
import { LayerChips } from "./use-cases.js";
import { numbers } from "./numbers.js";
import { RuleForm, decidesFor } from "./rules.js";
import { ExtensionForm, DeleteButton } from "./authoring.js";
import { RuleScope } from "./model-parts.js";
import { ruleMatches, ruleApplies } from "../product/status.js";
import { ucSurfaces } from "../product/candidates.js";
import { QuestionContext } from "./question-card.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PROJECT = "project";

/** The word for each kind of question, and the layer that asks it. */
export const KIND = {
  object: ["Object", "objects"], reverse: ["Takes it back", "objects"], after: ["Afterwards", "objects"], race: ["Race", "objects"],
  edit: ["Changes it again", "objects"], screen: ["Screen", "screens"], condition: ["Condition", "conditions"], variant: ["Variant", "conditions"],
  silent: ["Wait", "people"], agent: ["Agent", "people"], external: ["Outside system", "people"], permission: ["Persona role", "people"],
  input: ["Input", "people"], limit: ["Limit", "people"], backout: ["Backs out", "people"],
};
const kindOfKey = (k) => (/^backout@/.test(k) ? "backout" : k.slice(0, k.indexOf(":")));
const kindWord = (k) => (KIND[k] || [k])[0];
/** A step-anchored key across use cases: input:name@open → input:name@*. */
export const acrossKey = (key) => key.replace(/@[^@]*$/, "@*");
const DISMISSED = ["not-applicable", "elsewhere", "rule"];

// ---- rows

/** Product-wide questions (screens, conditions): their words. */
export function productQuestion(p, k) {
  const scr = /^screen:(.*):([^:]*)$/.exec(k);
  if (scr) {
    const st = ((isObj(p.screens) && isObj(p.screens[scr[1]]) && p.screens[scr[1]].states) || {})[scr[2]];
    return `${scr[1]} shows ${(isObj(st) && st.label) || scr[2]}`;
  }
  const c = /^condition:([^=]*)(?:=(.*))?$/.exec(k);
  if (c) {
    const cd = (isObj(p.conditions) && p.conditions[c[1]]) || {};
    return c[2] ? `${cd.label || c[1]} is ${c[2]}` : `How does the product behave when ${(cd.label || c[1]).toLowerCase()}?`;
  }
  return k;
}

/** Every question as a row: { id, uc, title, key, kind, layer, question, status, decision, rule, draft }. */
export function coverageRows(data) {
  const p = data.project || {};
  const d = data.derived || { useCases: {} };
  const drafts = new Map();
  for (const dr of data.drafts || []) if (dr.state === "ready" || dr.state === "stale") for (const a of dr.answers || []) if (!drafts.has(a)) drafts.set(a, dr);
  const rules = Object.entries(isObj(p.rules) ? p.rules : {}).filter(([, r]) => isObj(r) && r.decides);
  const rows = [];
  for (const u of data.useCases || []) {
    const du = d.useCases[u.id];
    if (!du) continue;
    const dec = isObj(u.decisions) ? u.decisions : {};
    let surfaces = null;
    for (const c of du.candidates) {
      let rule = null;
      if (c.status === "rule") {
        surfaces = surfaces || ucSurfaces(u);
        rule = (rules.find(([, r]) => ruleMatches(r, c.key) && ruleApplies(r, u, surfaces)) || [null])[0];
      }
      const k = c.kind || kindOfKey(c.key);
      rows.push({
        id: `${u.id}:${c.key}`, uc: u.id, title: u.title || u.id, key: c.key, kind: k, layer: (KIND[k] || [])[1], question: c.question || c.key, anchor: c.anchor,
        status: c.status, decision: isObj(dec[c.key]) ? dec[c.key] : null, rule, draft: drafts.get(`${u.id}:${c.key}`) || null,
      });
    }
  }
  const pdec = isObj(p.decisions) ? p.decisions : {};
  for (const [k, s] of Object.entries({ ...(d.screenQuestions || {}), ...(d.conditionQuestions || {}) })) {
    const kind = kindOfKey(k);
    let rule = null;
    if (s === "rule") rule = (rules.find(([, r]) => ruleMatches(r, k) && !r.appliesTo) || [null])[0];
    rows.push({
      id: `${PROJECT}:${k}`, uc: PROJECT, title: "The whole product", key: k, kind, layer: (KIND[kind] || [])[1], question: productQuestion(p, k),
      status: s, decision: isObj(pdec[k]) ? pdec[k] : null, rule, draft: drafts.get(`${PROJECT}:${k}`) || null,
    });
  }
  return rows;
}

// ---- the filter: words and keywords

const KEYWORDS = ["uc", "candidate", "kind", "layer", "decision", "by", "reviewed"];
const wild = (pattern, s) => ruleMatches({ decides: pattern }, s);
const HIT = {
  uc: (r, v) => r.uc === v,
  question: (r, v) => wild(v, r.key),
  candidate: (r, v) => wild(v, r.key), // the old name of question:
  kind: (r, v) => r.kind === v,
  layer: (r, v) => r.layer === v,
  decision: (r, v) => (v === "draft" ? !!r.draft : r.status === v),
  by: (r, v) => !!r.decision && (r.decision.by || "owner") === (v === "you" ? "owner" : v),
  reviewed: (r, v) => !!r.decision && (r.decision.reviewed !== false) === ["yes", "true"].includes(v),
};

/** Parse the filter: { keep(row), unknown, tokens }. Values of one keyword widen; keywords narrow; "-" negates. */
export function parseQuery(q) {
  const words = [], toks = [], unknown = [];
  for (const w of String(q || "").trim().split(/\s+/).filter(Boolean)) {
    const m = /^(-?)([a-z]+):(.+)$/i.exec(w);
    if (!m) { words.push(w.toLowerCase()); continue; }
    const key = m[2].toLowerCase();
    if (!KEYWORDS.includes(key)) { unknown.push(w); continue; }
    toks.push({ neg: !!m[1], key, val: key === "candidate" || key === "uc" ? m[3] : m[3].toLowerCase(), raw: w });
  }
  const keep = (r, skip) => {
    const text = `${r.question} ${r.key} ${r.title} ${r.uc}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) return false;
    const kinds = {};
    for (const t of toks) {
      if (t.key === skip) continue;
      const hit = HIT[t.key](r, t.val);
      if (t.neg) { if (hit) return false; continue; }
      kinds[t.key] = kinds[t.key] || hit;
    }
    return Object.values(kinds).every(Boolean);
  };
  return { keep, unknown, toks };
}

/** q with kind:k toggled. */
function toggleKind(q, k) {
  const parts = String(q).trim().split(/\s+/).filter(Boolean);
  const t = `kind:${k}`;
  return (parts.includes(t) ? parts.filter((x) => x !== t) : [...parts, t]).join(" ");
}

// ---- actions

async function run(f, done, undo) {
  try {
    const r = await f();
    if (r.ok) { showToast({ text: done, undo: undo && r.history && r.history.id ? () => undo(r.history.id) : null }); return r; }
    showToast({ text: `Not saved: ${r.error || (r.refused || []).join("; ") || (r.failed || []).map((x) => `${x.key}: ${x.error}`).join("; ") || "it changed since"}` });
  } catch (e) { showToast({ text: `Not saved: ${e.message}` }); }
  return null;
}

const ucOf = (r) => (r.uc === PROJECT ? undefined : r.uc);
const draftText = (rows) => (rows.length === 1 ? `Draft an extension for: ${rows[0].question}` : `Draft extensions for ${rows.length} open questions`);
const askDraft = (store, rows) => {
  const ucs = [...new Set(rows.map((r) => r.uc))];
  const scope = ucs.length === 1 && ucs[0] !== PROJECT ? { useCase: ucs[0], candidates: rows.map((r) => r.key) } : { candidates: rows.map((r) => r.id) };
  return run(() => store.request("create", { kind: "draft-extension", scope, text: draftText(rows) }), "Sent to Claude");
};

/** One question: checkbox, kind, question, key, status, and the actions that decide it. */
function Row({ r, data, selected, onSelect, showUc }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "na" | "elsewhere" | "write"
  const [other, setOther] = useState("");
  const w = store.state.writable;
  const own = r.uc === PROJECT ? null : (data.useCases || []).find((x) => x.id === r.uc);
  const decide = (d, words) => run(() => store.decide({ useCase: ucOf(r), key: r.key, ...d }), words, store.undo).then((ok) => ok && setMode(null));
  const kept = r.decision && r.decision.decision === "open";
  const decided = r.decision && ["not-applicable", "elsewhere", "open"].includes(r.decision.decision);
  const others = (data.useCases || []).filter((x) => x.id !== r.uc);
  const by = r.decision ? (r.decision.by === "claude" ? "Claude" : "you") : null;
  return html`<li class=${`ja-cov-row${selected ? " is-selected" : ""}`} data-cand=${r.id}>
    ${w ? html`<input type="checkbox" class="ja-cov-check" checked=${selected} aria-label=${`Select ${r.key} in ${r.title}`}
      onChange=${(e) => onSelect(r.id, e.currentTarget.checked)} />` : html`<span></span>`}
    <span class="ja-chip ja-tone-muted ja-cov-kind">${kindWord(r.kind)}</span>
    <div class="ja-cov-body">
      ${r.status === "open"
        ? html`<${QuestionContext} data=${data} uc=${own} c=${r} showWhere=${true} />`
        : html`<div class="ja-cov-q">${r.question}</div>
      <div class="ja-cov-meta"><code class="ja-key">${r.key}</code>${showUc ? html` · <a href=${r.uc === PROJECT ? href("coverage") : href("uc", r.uc, "map")}>${r.title}</a>` : null}</div>`}
      ${kept ? html`<p class="ja-muted">You kept this open${r.decision.reason ? `: ${r.decision.reason}` : "."}</p>` : null}
      ${r.decision && r.decision.decision !== "open" && r.decision.reason ? html`<p class="ja-muted">“${r.decision.reason}”</p>` : null}
      ${r.decision && r.decision.useCase ? html`<p class="ja-muted">Answered in <a href=${href("uc", r.decision.useCase, "map")}>${((data.useCases || []).find((x) => x.id === r.decision.useCase) || {}).title || r.decision.useCase}</a></p>` : null}
      ${w && r.status === "open" && !mode ? html`<div class="ja-row ja-wrap">
        ${own ? html`<${Button} onClick=${() => setMode("write")}>Write it myself<//>` : null}
        <${Button} variant="claude" onClick=${() => askDraft(store, [r])}>Draft an extension<//>
        <${Button} onClick=${() => setMode("na")}>Not applicable…<//>
        ${r.uc !== PROJECT ? html`<${Button} onClick=${() => setMode("elsewhere")}>Elsewhere…<//>` : null}
      </div>` : null}
      ${mode === "write" && own ? html`<${ExtensionForm} uc=${own} file=${(data.sources || {})[own.id]} candidates=${[{ key: r.key, question: r.question, anchor: r.anchor }]} onDone=${() => setMode(null)} />` : null}
      ${mode === "na" ? html`<${ReasonForm} onSave=${(why) => decide({ decision: "not-applicable", reason: why }, "Decided: not applicable")} onCancel=${() => setMode(null)} />` : null}
      ${mode === "elsewhere" ? html`<div class="ja-lane-form">
        <select class="ja-input" aria-label="The use case that answers it" value=${other} onChange=${(ev) => setOther(ev.currentTarget.value)}>
          <option value="">Pick the use case…</option>
          ${others.map((x) => html`<option key=${x.id} value=${x.id}>${x.title || x.id}</option>`)}
        </select>
        <div class="ja-row"><${Button} variant="primary" disabled=${!other} onClick=${() => decide({ decision: "elsewhere", useCaseElsewhere: other }, "Decided: answered elsewhere")}>Save decision<//>
          <${Button} variant="quiet" onClick=${() => setMode(null)}>Cancel<//></div>
      </div>` : null}
    </div>
    <div class="ja-cov-side">
      ${r.draft ? html`<${Chip} tone=${r.draft.state === "stale" ? "stale" : "draft"}>Draft ${r.draft.summary || r.draft.id}${r.draft.state === "stale" ? " · stale" : ""}<//>` : null}
      ${r.status === "rule" ? html`<${Chip}>Rule ${r.rule || ""}<//>` : r.status === "open" ? null
        : html`<span class="ja-cov-status"><${StatusWord} status=${r.status} />${by && r.status !== "handled" ? html`<span class="ja-muted"> · ${by}</span>` : null}</span>`}
      ${r.status === "open" && !kept ? html`<${StatusWord} status="open" />` : null}
      ${kept ? html`<${Chip} tone="open">Kept open<//>` : null}
      ${w && decided ? html`<${Button} onClick=${() => run(() => store.decide({ useCase: ucOf(r), key: r.key, decision: null }), kept ? "No longer kept open" : "Reopened", store.undo)}>${kept ? "Stop keeping open" : "Reopen"}<//>` : null}
      ${w && r.status === "rule" && r.uc !== PROJECT ? html`<${Button} onClick=${() => run(() => store.decide({ useCase: r.uc, key: r.key, decision: "open" }), "Kept open here", store.undo)}>Keep open here<//>` : null}
      ${r.status === "handled" && r.uc !== PROJECT ? html`<a href=${href("uc", r.uc, "map")}>On the map</a>` : null}
    </div>
  </li>`;
}

let nextId = 0;
function Group({ title, after, children }) {
  const [id] = useState(() => `ja-cov-${++nextId}`);
  return html`<section class="ja-cov-group" aria-labelledby=${id}>
    <div class="ja-cov-group-head"><h2 id=${id} class="ja-cov-group-title">${title}</h2>${after}</div>
    <ul class="ja-cov-list">${children}</ul>
  </section>`;
}

/** The selection bar: decide the selected rows together, make a rule from them, or ask Claude to draft them. */
function Selection({ data, rows, onClear }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "na" | "rule"
  const open = rows.filter((r) => r.status === "open");
  const keys = [...new Set(rows.map((r) => r.key))];
  const ucs = [...new Set(rows.map((r) => r.uc))];
  const same = new Set(rows.map((r) => acrossKey(r.key))).size === 1;
  async function decideAll(reason) {
    const list = rows.map((r) => ({ useCase: ucOf(r), key: r.key, decision: "not-applicable", reason }));
    const r = await run(() => store.decideMany(list), `Decided ${list.length} not applicable`);
    if (r) { setMode(null); onClear(); }
  }
  return html`<section class="ja-cov-sel" aria-label="Selection">
    <div class="ja-cov-sel-bar">
      <strong>${rows.length} selected</strong>
      <span class="ja-cov-sel-sub">${same ? `· all ${keys.length === 1 ? keys[0] : acrossKey(keys[0])}` : `· ${plural(keys.length, "question")}`}, in ${plural(ucs.length, "place")}</span>
      <span class="ja-grow"></span>
      <${Button} onClick=${() => setMode(mode === "na" ? null : "na")} aria-expanded=${mode === "na"}>Not applicable…<//>
      <${Button} onClick=${() => setMode(mode === "rule" ? null : "rule")} aria-expanded=${mode === "rule"}>Make a rule…<//>
      ${open.length ? html`<${Button} variant="claude" onClick=${() => askDraft(store, open)}>Ask Claude to draft ${open.length === 1 ? "it" : open.length === 2 ? "both" : `all ${open.length}`}<//>` : null}
      <${Button} variant="quiet" onClick=${onClear}>Clear<//>
    </div>
    ${mode === "na" ? html`<${ReasonForm} cls="ja-cov-sel-form" id="ja-cov-why" cap=${`One reason for all ${rows.length}`} label="Why they do not apply"
      save="Save decisions" saves="Writes each use case's file in turn" onSave=${decideAll} onCancel=${() => setMode(null)} />` : null}
    ${mode === "rule" ? html`<${RuleForm} label="New rule from the selection" decides=${decidesFor(keys)}
      useCases=${ucs.includes(PROJECT) ? null : ucs} choice=${true} onDone=${(r) => { setMode(null); if (r) onClear(); }} />` : null}
  </section>`;
}

/** The four numbers, side by side, never a ratio. */
function Numbers({ data, rows }) {
  const d = data.derived || { useCases: {} };
  const ucs = Object.values(d.useCases);
  const ext = ucs.reduce((n, u) => n + (u.extensions || 0), 0);
  const withExt = ucs.filter((u) => u.extensions).length;
  const count = (s) => rows.filter((r) => r.status === s).length;
  const open = count("open");
  const [na, el, ru] = DISMISSED.map(count);
  const un = ucs.reduce((n, u) => n + u.unpredicted.length, 0);
  const screenOnly = ucs.reduce((n, u) => n + (u.screenOnly || []).length, 0);
  const linked = ucs.reduce((n, u) => n + Object.keys(u.suggestions || {}).filter((e) => u.unpredicted.includes(e)).length, 0);
  const Tile = ({ n, word, sub, tone }) => html`<div class=${`ja-cov-num${tone ? ` is-${tone}` : ""}`}><div class="ja-cov-n">${n}</div><div class="ja-cov-word">${word}</div><div class="ja-cov-sub">${sub}</div></div>`;
  return html`<section class="ja-cov-nums" aria-label="Coverage numbers">
    <${Tile} n=${ext} word="Extensions" sub=${`written in ${plural(withExt, "use case")}`} />
    <${Tile} n=${open} word="Open" sub="questions still to decide" tone=${open ? "open" : null} />
    <${Tile} n=${na + el + ru} word="Dismissed" sub=${`${na} not applicable · ${el} elsewhere · ${ru} by rule`} />
    <${Tile} n=${un} word="Unpredicted" sub=${`extensions no question foresaw${screenOnly || linked ? ` (${[screenOnly && `${screenOnly} screen only`, linked && `${linked} linked by position`].filter(Boolean).join(", ")})` : ""}`} tone=${un ? "stale" : null} />
  </section>`;
}

/** Use cases with unpredicted extensions: each extension's number, when, and whether a screen state or its position links it. */
/** Every rule: what it says, which questions it decides, how many it closes now, and a way to delete it. */
function Rules({ data }) {
  const store = useStore();
  const p = data.project || {};
  const file = data.sources.project;
  const list = Object.entries(isObj(p.rules) ? p.rules : {}).filter(([, r]) => isObj(r));
  const rows = useMemo(() => coverageRows(data), [data]);
  const [scoping, setScoping] = useState(null);
  const decide = (id, r) => (t) => { const v = t.trim(); const path = `/rules/${esc(id)}/decides`;
    return store.edit(!v ? { op: "remove", file, path, base: r.decides } : r.decides === undefined ? { op: "add", file, path, value: v } : { op: "replace", file, path, base: r.decides, value: v }); };
  const scopeWords = (ap) => Object.values(isObj(ap) ? ap : {}).flat().join(", ");
  if (!list.length) return html`<${Empty} title="No rules yet">A rule answers the same question everywhere. To make one, tick the box at the left of an open question in the list of questions and press “Make a rule…”, or open a condition in Conditions.<//>`;
  return html`<div class="ja-table-wrap"><table class="ja-table ja-rules">
    <thead><tr><th scope="col">Rule</th><th scope="col">Decides</th><th scope="col">Closes now</th><th scope="col"><span class="ja-sr">Delete</span></th></tr></thead>
    <tbody>${list.map(([id, r]) => {
      const n = rows.filter((x) => x.status === "rule" && x.rule === id).length;
      return html`<tr key=${id} data-rule=${id}>
        <th scope="row"><${EditField} value=${r.text} file=${file} path=${`/rules/${esc(id)}/text`} label=${`Rule ${id} text`} onSave=${saveAt(store, file, `/rules/${esc(id)}/text`)} placeholder=${id} />
          <div><code class="ja-key">${id}</code></div></th>
        <td><code class="ja-key"><${EditField} value=${r.decides} file=${file} path=${`/rules/${esc(id)}/decides`} label=${`Rule ${id} decides`} onSave=${decide(id, r)} placeholder="Nothing: an invariant" /></code>
          <div class="ja-muted">${r.appliesTo ? `only in ${scopeWords(r.appliesTo)}` : "everywhere"}
            ${store.state.writable && scoping !== id ? html` <button type="button" class="ja-link" aria-label=${`Edit the scope of ${id}`} onClick=${() => setScoping(id)}>Edit scope</button>` : null}</div>
          ${scoping === id ? html`<${RuleScope} data=${data} id=${id} rule=${r} onDone=${() => setScoping(null)} />` : null}</td>
        <td>${n ? `${n} question${n === 1 ? "" : "s"}` : html`<span class="ja-muted">none</span>`}</td>
        <td><${DeleteButton} icon path=${`/rules/${esc(id)}`} base=${r} name=${`Delete the rule ${id}`} done="Deleted the rule" /></td>
      </tr>`;
    })}</tbody>
  </table></div>`;
}

function Unpredicted({ data }) {
  const d = data.derived || { useCases: {} };
  const list = (data.useCases || []).filter((u) => d.useCases[u.id] && d.useCases[u.id].unpredicted.length);
  if (!list.length) return html`<${Empty} title="No unpredicted extensions">Every extension answers a question the model asks.<//>`;
  return html`${list.map((u) => {
    const du = d.useCases[u.id];
    const nums = numbers(u);
    const exts = new Map((u.extensions || []).filter(isObj).map((e) => [e.id, e]));
    return html`<${Group} key=${u.id} title=${html`<a href=${href("uc", u.id, "map")}>${u.title || u.id}</a> <span class="ja-uc-id">${u.id}</span>`}
        after=${html`<span class="ja-muted">${plural(du.unpredicted.length, "unpredicted extension")}</span>`}>
      ${du.unpredicted.map((id) => {
        const e = exts.get(id) || {};
        const sug = (du.suggestions || {})[id];
        return html`<li key=${id} class="ja-cov-row ja-cov-un" data-unpredicted=${`${u.id}:${id}`}>
          <span class="ja-chip ja-tone-rust">${nums.ext.get(id) || id}</span>
          <div class="ja-cov-body">
            <div class="ja-cov-q">${e.when || id}</div>
            <div class="ja-cov-meta"><code class="ja-key">${id}</code>
              ${(du.screenOnly || []).includes(id) ? html` · <span>screen only: a state declared for it</span>` : null}
              ${sug ? html` · <span>beside ${sug.join(", ")} (a suggestion, not counted)</span>` : null}</div>
          </div>
          <div class="ja-cov-side"><a href=${href("uc", u.id, "map")}>On the map</a></div>
        </li>`;
      })}
    <//>`;
  })}`;
}

const BY_KEY = "journeys-coverage-by";

export function Coverage({ route }) {
  const store = useStore();
  const data = store.state.data;
  const params = route.params || {};
  const start = params.q ?? (params.uc ? `decision:open uc:${params.uc}` : "decision:open");
  const [q, setQ] = useState(start);
  const [by, setBy] = useState(() => params.by || (() => { try { return localStorage.getItem(BY_KEY); } catch { return null; } })() || "uc");
  const [sel, setSel] = useState(() => new Set());
  const tab = params.tab === "unpredicted" ? "unpredicted" : params.tab === "rules" ? "rules" : "questions";
  useEffect(() => setQ(start), [params.q, params.uc]);
  const choose = (b) => { setBy(b); try { localStorage.setItem(BY_KEY, b); } catch { /* private mode */ } };

  const rows = useMemo(() => coverageRows(data), [data]);
  const f = useMemo(() => parseQuery(q), [q]);
  const shown = useMemo(() => rows.filter((r) => f.keep(r)), [rows, f]);
  const kinds = useMemo(() => {
    const m = new Map();
    for (const r of rows) if (f.keep(r, "kind")) m.set(r.kind, (m.get(r.kind) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [rows, f]);
  const titles = new Map((data.useCases || []).map((u) => [u.id, u]));
  const d = data.derived || { useCases: {} };
  const selRows = rows.filter((r) => sel.has(r.id));
  const select = (id, on) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const openAll = rows.filter((r) => r.status === "open" && !(r.decision && r.decision.decision === "open"));
  const unCount = Object.values(d.useCases).reduce((n, u) => n + u.unpredicted.length, 0);
  const kindOn = new Set(f.toks.filter((t) => t.key === "kind" && !t.neg).map((t) => t.val));

  // Groups: by use case (in the list's order, the product's questions last) or by question across use cases.
  let groups;
  if (by === "key") {
    const m = new Map();
    for (const r of shown) { const k = acrossKey(r.key); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    groups = [...m].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).map(([k, rs]) => ({
      key: k, rows: rs, showUc: true,
      title: html`<code class="ja-key">${k}</code> <span class="ja-cov-group-q">${rs[0].question}</span>`,
      after: html`<span class="ja-muted">${plural(new Set(rs.map((r) => r.uc)).size, "use case")}</span>`,
    }));
  } else {
    const m = new Map();
    for (const r of shown) { if (!m.has(r.uc)) m.set(r.uc, []); m.get(r.uc).push(r); }
    const order = [...(data.useCases || []).map((u) => u.id), PROJECT];
    groups = order.filter((id) => m.has(id)).map((id) => {
      const rs = m.get(id), u = titles.get(id), open = rs.filter((r) => r.status === "open").length;
      return id === PROJECT
        ? { key: id, rows: rs, title: html`Asked once per product`, after: html`<span class="ja-muted">screens and conditions, not in every use case that shows them${open ? ` · ${open} open` : ""}</span>` }
        : { key: id, rows: rs,
          title: html`<a href=${href("uc", id, "map")}>${u.title || id}</a> <span class="ja-uc-id">${id}</span>${open ? html` <span class="ja-open-text">· ${open} open</span>` : null}`,
          after: html`<${LayerChips} layers=${(d.useCases[id] || {}).layers || []} />` };
    });
  }
  const notModelled = (data.useCases || []).filter((u) => d.useCases[u.id] && (d.useCases[u.id].layers || []).length < 5);

  return html`<section class="ja-cov">
    <div class="ja-cov-head">
      <div>
        <h1 class="ja-h1">Coverage</h1>
        <p class="ja-lede">Questions the model asks of each use case: what if an object is in another state, a person never answers, an outside system fails, a condition holds, someone lacks a role, or an input is wrong. Each stays open until an extension answers it, a rule closes it, or you decide it.</p>
      </div>
      ${store.state.writable && openAll.length ? html`<${Button} variant="claude" onClick=${() => askDraft(store, openAll)}>Ask Claude to draft all ${openAll.length}<//>` : null}
    </div>
    <${Numbers} data=${data} rows=${rows} />
    <div class="ja-tabs" role="tablist" aria-label="Coverage views">
      <a role="tab" id="ja-cov-tab-q" aria-selected=${tab === "questions"} class=${tab === "questions" ? "ja-tab is-here" : "ja-tab"} href=${href("coverage", null, null, { ...params, tab: null })}>Questions</a>
      <a role="tab" id="ja-cov-tab-u" aria-selected=${tab === "unpredicted"} class=${tab === "unpredicted" ? "ja-tab is-here" : "ja-tab"} href=${href("coverage", null, null, { ...params, tab: "unpredicted" })}>Unpredicted extensions <span class="ja-rail-count">${unCount}</span></a>
      <a role="tab" id="ja-cov-tab-r" aria-selected=${tab === "rules"} class=${tab === "rules" ? "ja-tab is-here" : "ja-tab"} href=${href("coverage", null, null, { ...params, tab: "rules" })}>Rules <span class="ja-rail-count">${Object.keys(isObj((data.project || {}).rules) ? data.project.rules : {}).length}</span></a>
    </div>
    ${tab === "rules" ? html`<div role="tabpanel" aria-labelledby="ja-cov-tab-r"><${Rules} data=${data} /></div>`
    : tab === "unpredicted" ? html`<div role="tabpanel" aria-labelledby="ja-cov-tab-u"><${Unpredicted} data=${data} /></div>` : html`<div role="tabpanel" aria-labelledby="ja-cov-tab-q">
      <div class="ja-toolbar">
        <label class="ja-filter"><${Search} />
          <input aria-label="Filter questions" placeholder="Words or keywords: uc:, question:, kind:, layer:, decision:, by:, reviewed:" value=${q}
            onInput=${(e) => setQ(e.currentTarget.value)} />
        </label>
        <div role="group" aria-label="Group by" class="ja-seg">
          ${[["uc", "By use case"], ["key", "By question"]].map(([b, name]) => html`<button key=${b} type="button" class=${`ja-seg-btn${by === b ? " is-on" : ""}`} aria-pressed=${by === b} onClick=${() => choose(b)}>${name}</button>`)}
        </div>
      </div>
      ${f.unknown.length ? html`<p class="ja-warn">Not a keyword here: ${f.unknown.join(", ")}. Try uc:, question:, kind:, layer:, decision:, by:, reviewed:.</p>` : null}
      ${kinds.length ? html`<div class="ja-row ja-wrap ja-cov-kinds"><span class="ja-cap">Kind</span>
        <div role="group" aria-label="Kind" class="ja-row ja-wrap">${kinds.map(([k, n]) => html`<button key=${k} type="button" class=${`ja-btn ja-btn-plain ja-cov-kindbtn${kindOn.has(k) ? " is-on" : ""}`}
          aria-pressed=${kindOn.has(k)} onClick=${() => setQ(toggleKind(q, k))}>${kindWord(k)} ${n}</button>`)}</div></div>` : null}
      ${selRows.length && store.state.writable ? html`<${Selection} data=${data} rows=${selRows} onClear=${() => setSel(new Set())} />` : null}
      ${groups.length ? groups.map((g) => html`<${Group} key=${`${by}:${g.key}`} title=${g.title} after=${g.after}>
          ${g.rows.map((r) => html`<${Row} key=${r.id} r=${r} data=${data} selected=${sel.has(r.id)} onSelect=${select} showUc=${g.showUc} />`)}
        <//>`)
        : html`<${Empty} title=${rows.length ? "Nothing matches" : "No questions yet"}>${rows.length ? "Change the filter to see decided and handled questions." : "Questions come from screens, people, objects and conditions; this model has none of them yet."}<//>`}
      ${notModelled.length && by === "uc" ? html`<div class="ja-cov-nm"><div><strong>Not modelled yet</strong> · these ask nothing until the layer is added, and count as unknown, not as zero.</div>
        ${notModelled.map((u) => html`<div key=${u.id} class="ja-row ja-wrap"><span>${u.title || u.id}:</span><${LayerChips} layers=${d.useCases[u.id].layers || []} /></div>`)}</div>` : null}
    </div>`}
  </section>`;
}
