// The Map tab of a use case (spec: "The explorer", Use case › Map): main steps down the left; each extension a lane
// beside the step where it starts, with its steps and how it ends, rejoins or continues; open branches (red dashed,
// with Draft an extension, Not applicable, Elsewhere) and Claude's drafts (blue dashed, with Accept, Revise, Reject) as
// lanes at their step; position suggestions ("Does 3a answer …?" Yes / No) on the lanes they concern. Lanes collapse;
// past three at one step they start collapsed. Extensions at a range, a list or `*`, product-wide extensions and branches
// asked of the whole use case sit in a band above step 1. Backward rejoins, retries and repeats are back arrows. An
// include is one collapsed step linking to the sub-function. Every step and lane takes focus and has a pencil.
import { html, useEffect, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href, parseRoute } from "./router.js";
import { QuestionContext, QuestionSentence } from "./question-card.js";
import { AskClaude, Button, EditField, ReasonForm, RequestList, StatusWord, esc, saveAt, showToast } from "./ui.js";
import { ExtensionForm } from "./authoring.js";
import { numbers, mainOf, extsOf, extStepsOf, stepId } from "./numbers.js";
import { scenarioList } from "./scenario-list.js";
import { DraftBox } from "./walkthrough.js";
import { draftedDoc } from "./drafted.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const COLLAPSE_PAST = 3;
const ACTIVE = new Set(["queued", "working", "question", "failed", "done"]);
const NO_KEY = "journeys-map-no";

const titleOf = (data, id) => ((data.useCases || []).find((x) => x.id === id) || {}).title || id;
const actorLabel = (p, a) => {
  if (!a) return null;
  const base = String(a).split("#")[0];
  const d = (isObj(p.personas) && p.personas[base]) || (isObj(p.actors) && p.actors[base]);
  const name = (isObj(d) && d.label) || (base === "system" ? "System" : base);
  return String(a).includes("#") ? `${name} (${String(a).slice(String(a).indexOf("#") + 1)})` : name;
};
const where = (sc, st) => (sc ? (st ? `${sc} · ${st}` : sc) : null);

// ---- "No" on a suggestion stores nothing in the model; the page remembers it in this browser.

const noList = () => { try { return JSON.parse(localStorage.getItem(NO_KEY) || "[]"); } catch { return []; } };
const saidNo = (uc, ext, key) => noList().includes(`${uc}:${ext}:${key}`);
function sayNo(uc, ext, key) {
  try { localStorage.setItem(NO_KEY, JSON.stringify([...new Set([...noList(), `${uc}:${ext}:${key}`])])); } catch { /* private mode */ }
}

/** The answer of a store action as a toast; returns whether it worked. */
async function run(f, done, undo) {
  try {
    const r = await f();
    if (r.ok) { showToast({ text: done, undo: undo && r.history && r.history.id ? () => undo(r.history.id) : null }); return true; }
    showToast({ text: `Not saved: ${r.error || (r.refused || []).join("; ") || "it changed since"}` });
  } catch (e) { showToast({ text: `Not saved: ${e.message}` }); }
  return false;
}

// ---- where things sit

/** Index of a step id among the main steps, or -1. */
const mainIndex = (uc, ref) => mainOf(uc).findIndex((st, i) => stepId(st, i) === String(ref));

/** The main step index an extension's lane sits at: its own `at`, or its parent extension's (nested); -1: the band. */
function laneRow(uc, nums, e, seen = new Set()) {
  if (!e || seen.has(e.id)) return -1;
  seen.add(e.id);
  if (Array.isArray(e.at) || e.at === "*" || String(e.at ?? "").includes("..")) return -1;
  const i = mainIndex(uc, e.at);
  if (i >= 0) return i;
  const owner = extsOf(uc).find((x) => extStepsOf(x).some((st, k) => stepId(st, k, `${x.id}.`) === String(e.at)));
  return owner ? laneRow(uc, nums, owner, seen) : -1;
}

/** Where an extension's `at` is, in words, for the band ("steps 2-4", "steps 1,3", "any step"). */
function atWords(nums, e) {
  if (e.at === "*" || e.at === undefined) return "At any step";
  const n = (r) => nums.step.get(String(r)) || String(r);
  if (Array.isArray(e.at)) return `At steps ${e.at.map(n).join(", ")}`;
  const s = String(e.at);
  if (s.includes("..")) return `At steps ${s.split("..").map(n).join("-")}`;
  return `At step ${n(s)}`;
}

/**
 * How an extension ends: { text, back (a back arrow), tone (ok | fail | rejoin), link }.
 * uc is the use case the extension's steps are numbered in (the drafted one for a draft lane).
 */
function endOf(data, uc, nums, e) {
  const end = isObj(e.end) ? e.end : {};
  const single = !Array.isArray(e.at) && e.at !== "*" && !String(e.at ?? "").includes("..");
  const at = Array.isArray(e.at) ? String(e.at[0]) : String(e.at ?? "");
  const num = (ref) => nums.step.get(String(ref)) || String(ref);
  /** The step after `at` in its own list (main or the parent extension). */
  const after = () => {
    const lists = [mainOf(uc).map((st, i) => stepId(st, i)), ...extsOf(uc).map((x) => extStepsOf(x).map((st, i) => stepId(st, i, `${x.id}.`)))];
    for (const l of lists) { const i = l.indexOf(at); if (i >= 0) return l[i + 1] || null; }
    return null;
  };
  if ("rejoin" in end) {
    const r = end.rejoin;
    if (r === "next" || r === "resume") {
      if (!single) return { text: "→ Rejoins after the step it left", tone: "rejoin" };
      const nx = after();
      return { text: nx ? `→ Rejoins step ${num(nx)}` : "→ Rejoins: the use case then ends", tone: "rejoin" };
    }
    if (r === "retry") return { text: single ? `↶ Tries step ${num(at)} again` : "↶ Tries the step it left again", tone: "rejoin", back: true };
    const from = mainIndex(uc, at), to = mainIndex(uc, r);
    const back = from >= 0 && to >= 0 && to <= from;
    return back ? { text: `↶ Back to step ${num(r)}`, tone: "rejoin", back: true } : { text: `→ Rejoins step ${num(r)}`, tone: "rejoin" };
  }
  const word = end.outcome === "success" ? "success" : end.outcome === "failure" ? "failure" : null;
  if (end.continues) return { text: `Continues in ${titleOf(data, end.continues)}${word ? ` · ${word}` : ""}${end.text ? `: ${end.text}` : ""}`, tone: word === "failure" ? "fail" : "ok", link: end.continues };
  if (word || end.text) return { text: `Ends${word ? ` · ${word}` : ""}${end.text ? `: ${end.text}` : ""}`, tone: word === "failure" ? "fail" : "ok" };
  return { text: "No end written", tone: "none" };
}

// ---- the parts

/** A main step: number, action and response with pencils, where it happens, viewers, an include as one link. */
function MainStep({ data, file, st, n, path }) {
  const store = useStore();
  const p = data.project || {};
  const inc = st.include;
  const ends = isObj(st.ends) && (st.ends.screen || st.ends.screenState) ? where(st.ends.screen || st.screen, st.ends.screenState) : null;
  const at = where(st.screen, st.screenState);
  return html`<div class=${`ja-map-step${inc ? " is-include" : ""}`} tabindex="0">
    <span class="ja-map-n" aria-hidden="true">${n}</span>
    <div class="ja-map-step-body">
      <span class="ja-sr">Step ${n}: </span>
      ${st.actor ? html`<span class="ja-map-actor">${actorLabel(p, st.actor)}</span>` : null}
      ${inc ? html`<div class="ja-map-include">Includes <a href=${href("uc", inc, "map")}>${titleOf(data, inc)}</a>${
        st.from || st.to ? html` <span class="ja-muted">(${st.from ? `from ${st.from}` : ""}${st.from && st.to ? " " : ""}${st.to ? `to ${st.to}` : ""})</span>` : null}</div>` : null}
      ${!inc || st.action ? html`<div class="ja-map-action"><${EditField} value=${st.action} file=${file} path=${`${path}/action`} label=${`Step ${n} action`}
        onSave=${saveAt(store, file, `${path}/action`)} placeholder="No action" /></div>` : null}
      ${!inc || st.response ? html`<div class="ja-map-resp"><${EditField} value=${st.response} file=${file} path=${`${path}/response`} label=${`Step ${n} response`}
        onSave=${saveAt(store, file, `${path}/response`)} placeholder="No response written" /></div>` : null}
      ${at || ends ? html`<span class="ja-map-scr">${at || st.screen || ""}${ends ? ` → ${ends}` : ""}</span>` : null}
      ${(st.views || []).filter(isObj).map((v, i) => html`<span key=${i} class="ja-map-scr ja-map-view">${actorLabel(p, v.viewer) || "Viewer"} sees ${where(v.screen, v.screenState) || "their screen"}</span>`)}
    </div>
  </div>`;
}

/** The lane's chevron: collapses or expands it. */
const Chevron = ({ open, label, onClick }) => html`<button type="button" class="ja-chev" aria-expanded=${open ? "true" : "false"}
  aria-label=${`${open ? "Collapse" : "Expand"} ${label}`} onClick=${onClick}><span aria-hidden="true">${open ? "▾" : "▸"}</span></button>`;

/** A position suggestion: "Does 2a answer <question>?" Yes (adds the key to answers) / No (stores nothing). */
function Suggestion({ uc, file, e, label, k, question, onNo }) {
  const store = useStore();
  const yes = () => {
    const path = `/extensions/@${esc(e.id)}/answers`;
    const cur = e.answers;
    const edit = cur === undefined ? { op: "add", file, path, value: [k] }
      : Array.isArray(cur) ? { op: "add", file, path: `${path}/-`, value: k }
      : { op: "replace", file, path, base: cur, value: [cur, k] };
    run(() => store.edit(edit), `Saved: ${label} answers ${k}`, store.undo);
  };
  return html`<div class="ja-map-sug" role="group" aria-label=${`Suggestion: does ${label} answer ${k}?`}>
    <span><strong>Suggestion:</strong> Does ${label} answer <em>${question || k}</em>? <code class="ja-key">${k}</code></span>
    ${store.state.writable ? html`<span class="ja-row">
      <${Button} onClick=${yes}>Yes<//>
      <${Button} onClick=${() => { sayNo(uc.id, e.id, k); onNo(); }}>No<//>
    </span>` : null}
  </div>`;
}

/** An extension in the spec as a lane: header (number, when), its steps, how it ends, suggestions. */
function ExtLane({ data, uc, file, nums, e, open, onToggle, sugs }) {
  const store = useStore();
  const label = nums.ext.get(e.id) || e.id;
  const end = endOf(data, uc, nums, e);
  const path = `/extensions/@${esc(e.id)}`;
  const [, bump] = useState(0);
  const shown = sugs.filter((s) => !saidNo(uc.id, e.id, s.key));
  return html`<div class="ja-lane" data-ext=${e.id} tabindex="0" role="group" aria-label=${`Extension ${label}: ${e.when || e.id}`}>
    <div class="ja-lane-h">
      <${Chevron} open=${open} label=${label} onClick=${onToggle} />
      <div class="ja-lane-title">
        <span class="ja-lane-n">${label}</span>
        <${EditField} value=${e.when} file=${file} path=${`${path}/when`} label=${`Extension ${label} when`}
          onSave=${saveAt(store, file, `${path}/when`)} placeholder="No condition written" />
      </div>
    </div>
    ${open ? html`<ol class="ja-lane-steps">${extStepsOf(e).map((st, i) => {
      const id = stepId(st, i, `${e.id}.`);
      return html`<li key=${id} tabindex="0"><span class="ja-lane-sn">${nums.step.get(id)}</span> <strong>${st.action || ""}</strong>${st.response ? html` ${st.response}` : null}${
        st.include ? html` <span class="ja-map-include">Includes <a href=${href("uc", st.include, "map")}>${titleOf(data, st.include)}</a></span>` : null}</li>`;
    })}</ol>` : null}
    <div class=${`ja-lane-foot is-${end.tone}`}>
      ${end.back ? html`<span class="ja-map-back">${end.text}</span>` : end.link
        ? html`<a href=${href("uc", end.link, "map")}>${end.text}</a>` : end.text}
    </div>
    ${shown.map((s) => html`<${Suggestion} key=${s.key} uc=${uc} file=${file} e=${e} label=${label} k=${s.key} question=${s.question} onNo=${() => bump((n) => n + 1)} />`)}
  </div>`;
}

/** An open question as a lane: its question and key; Draft an extension, Not applicable…, Elsewhere…. */
function OpenLane({ data, uc, c, open, onToggle, stepRef }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "na" | "elsewhere" | "write"
  const [other, setOther] = useState("");
  const kept = isObj(uc.decisions) && isObj(uc.decisions[c.key]) && uc.decisions[c.key].decision === "open" ? uc.decisions[c.key] : null;
  const writable = store.state.writable;
  const ask = () => run(() => store.request("create", {
    kind: "draft-extension", scope: { useCase: uc.id, ...(stepRef ? { step: stepRef } : {}), candidates: [c.key] },
    text: `Draft an extension for: ${c.question || c.key}`,
  }), "Sent to Claude");
  const decide = (d, words) => run(() => store.decide({ useCase: uc.id, key: c.key, ...d }), words, store.undo).then((ok) => ok && setMode(null));
  const others = (data.useCases || []).filter((x) => x.id !== uc.id);
  return html`<div class="ja-lane ja-lane-open" data-open=${c.key} tabindex="0" role="group" aria-label=${`Open: ${c.question || c.key}`}>
    <div class="ja-lane-h">
      <${Chevron} open=${open} label=${c.key} onClick=${onToggle} />
      <div class="ja-lane-title">
        <${StatusWord} status="open" />
        <span class="ja-lane-q"><${QuestionSentence} data=${data} uc=${uc} c=${c} /></span>
      </div>
    </div>
    ${open ? html`<div class="ja-lane-body">
      <${QuestionContext} data=${data} uc=${uc} c=${c} showWhere=${false} showMap=${false} showSit=${false} />
      ${kept ? html`<p class="ja-muted">You kept this open${kept.reason ? `: ${kept.reason}` : "."}</p>` : html`<p class="ja-muted">No extension, decision or rule answers this yet.</p>`}
      ${writable && !mode ? html`<div class="ja-row ja-wrap">
        <${Button} onClick=${() => setMode("write")}>Write it myself<//>
        <${Button} variant="claude" onClick=${ask}>Draft an extension<//>
        <${Button} onClick=${() => setMode("na")}>Not applicable…<//>
        <${Button} onClick=${() => setMode("elsewhere")}>Elsewhere…<//>
      </div>` : null}
      ${mode === "write" ? html`<${ExtensionForm} uc=${uc} file=${(data.sources || {})[uc.id]} candidates=${[{ key: c.key, question: c.question || "", anchor: stepRef || c.anchor }]} onDone=${() => setMode(null)} />` : null}
      ${mode === "na" ? html`<${ReasonForm} onSave=${(why) => decide({ decision: "not-applicable", reason: why }, "Decided: not applicable")} onCancel=${() => setMode(null)} />` : null}
      ${mode === "elsewhere" ? html`<div class="ja-lane-form">
        <select class="ja-input" aria-label="The use case that answers it" value=${other} onChange=${(ev) => setOther(ev.currentTarget.value)}>
          <option value="">Pick the use case…</option>
          ${others.map((x) => html`<option key=${x.id} value=${x.id}>${x.title || x.id}</option>`)}
        </select>
        <div class="ja-row"><${Button} variant="primary" disabled=${!other} onClick=${() => decide({ decision: "elsewhere", useCaseElsewhere: other }, "Decided: answered elsewhere")}>Save decision<//>
          <${Button} variant="quiet" onClick=${() => setMode(null)}>Cancel<//></div>
      </div>` : null}
    </div>` : null}
  </div>`;
}

/** Claude's draft of an extension as a lane, blue dashed: its steps, its end, Play draft, Accept, Revise, Reject. */
function DraftLane({ data, u, sc, open, onToggle }) {
  const du = sc.draftUc;
  const nums = numbers(du);
  const e = sc.ext;
  const label = e ? nums.ext.get(e.id) || e.id : "Main";
  const end = e ? endOf(data, du, nums, e) : null;
  return html`<div class="ja-lane ja-lane-draft" data-ext=${sc.id} tabindex="0" role="group" aria-label=${`Claude's draft ${label}: ${(e && e.when) || "changes the main scenario"}`}>
    <div class="ja-lane-h">
      <${Chevron} open=${open} label=${`draft ${label}`} onClick=${onToggle} />
      <div class="ja-lane-title">
        <span class="ja-lane-cap">Claude's draft</span>
        <span class="ja-lane-n">${label}</span>
        <span>${e ? e.when || e.id : "Changes the main scenario"}</span>
      </div>
    </div>
    ${open ? html`<ol class="ja-lane-steps">${sc.steps.filter((x) => x.where !== "main" || !e).map(({ st, n }) => html`<li key=${st.id} tabindex="0">
      <span class="ja-lane-sn">${n}</span> <strong>${st.action || ""}</strong>${st.response ? html` ${st.response}` : null}</li>`)}</ol>` : null}
    ${end ? html`<div class="ja-lane-foot is-draft">${end.back ? html`<span class="ja-map-back">${end.text}</span>` : end.text}</div>` : null}
    ${open ? html`<div class="ja-lane-body">
      <a class="ja-btn ja-btn-claude ja-play-draft" href=${href("uc", u.id, "walkthrough", { s: sc.id })}>▶ Play draft</a>
      <${DraftBox} draft=${sc.draft} useCase=${u.id} />
    </div>` : null}
  </div>`;
}

/** The lanes at one step (or in the band): collapsed by default past three, with Expand all / Collapse all. */
function Lanes({ name, lanes, render }) {
  const many = lanes.length > COLLAPSE_PAST;
  const [all, setAll] = useState(!many);
  const [own, setOwn] = useState({});
  const isOpen = (id) => (id in own ? own[id] : all);
  const toggle = (id) => setOwn({ ...own, [id]: !isOpen(id) });
  const setEvery = (v) => { setAll(v); setOwn({}); };
  const everyOpen = lanes.every((l) => isOpen(l.id));
  return html`<div class="ja-map-lanes" role="group" aria-label=${name}>
    ${many ? html`<div class="ja-map-lanes-bar">
      <span class="ja-muted">${lanes.length} ${lanes.length === 1 ? "lane" : "lanes"}${everyOpen ? "" : ", collapsed"}</span>
      <${Button} variant="quiet" aria-expanded=${everyOpen ? "true" : "false"} onClick=${() => setEvery(!everyOpen)}>${everyOpen ? `Collapse all ${lanes.length}` : `Expand all ${lanes.length}`}<//>
    </div>` : null}
    ${lanes.map((l) => html`<div key=${l.id} class="ja-map-lane-slot">${render(l, isOpen(l.id), () => toggle(l.id))}</div>`)}
  </div>`;
}

/** A product-wide extension in the band: what it is, how it ends, Not here… (a decision in this use case). */
function ProductWideLane({ data, uc, nums, e }) {
  const store = useStore();
  const [asking, setAsking] = useState(false);
  const end = endOf(data, uc, nums, e);
  const save = (reason) => run(() => store.decide({ useCase: uc.id, key: `extension:${e.id}`, decision: "not-applicable", reason }),
    `Saved: *${e.id} does not apply here`, store.undo).then((ok) => ok && setAsking(false));
  return html`<div class="ja-lane ja-lane-wide" data-pw=${e.id} tabindex="0" role="group" aria-label=${`Product-wide *${e.id}: ${e.when || ""}`}>
    <div class="ja-lane-h">
      <div class="ja-lane-title">
        <span class="ja-lane-n">*${e.id}</span><span>${e.when || ""}</span>
        <span class="ja-muted">product-wide extension from project.json · ${end.text.replace(/^[→↶] /, "").toLowerCase()}</span>
      </div>
      ${store.state.writable && !asking ? html`<${Button} onClick=${() => setAsking(true)}>Not here…<//>` : null}
    </div>
    ${asking ? html`<${ReasonForm} cls="ja-lane-body ja-lane-form" label=${`Why *${e.id} does not apply here`} onSave=${save} onCancel=${() => setAsking(false)} />` : null}
  </div>`;
}

// ---- the tab

/** Everything the map draws, computed once per data change. */
function layout(data, u) {
  const nums = numbers(u);
  const d = ((data.derived || {}).useCases || {})[u.id] || {};
  const cands = d.candidates || [];
  const byKey = new Map(cands.map((c) => [c.key, c]));
  const main = mainOf(u);
  const rows = main.map(() => []);
  const band = [];
  const put = (i, lane) => (i >= 0 && i < rows.length ? rows[i] : band).push(lane);

  const exts = new Map(extsOf(u).map((e) => [e.id, e]));
  for (const id of nums.order) {
    const e = exts.get(id);
    if (!e) continue;
    const sugs = ((d.suggestions || {})[id] || []).map((k) => byKey.get(k)).filter((c) => c && c.status === "open").map((c) => ({ key: c.key, question: c.question }));
    put(laneRow(u, nums, e), { id: `ext:${id}`, kind: "ext", e, sugs });
  }
  const list = scenarioList(data, u);
  for (const sc of list.filter((x) => x.draft)) {
    const doc = sc.ext ? sc.ext : null;
    const i = doc && !Array.isArray(doc.at) && doc.at !== "*" ? mainIndex(u, doc.at) : -1;
    put(i, { id: `draft:${sc.id}`, kind: "draft", sc });
  }
  for (const c of cands.filter((x) => x.status === "open")) put(mainIndex(u, c.anchor), { id: `open:${c.key}`, kind: "open", c });
  const pw = list.filter((x) => x.id.startsWith("*") && x.ext).map((x) => x.ext);
  return { nums, d, rows, band, pw, drafts: list.filter((x) => x.draft).length };
}

export function UseCaseMap({ useCase: u }) {
  const store = useStore();
  const { data } = store.state;
  const file = (data.sources || {})[u.id];
  const view = useMemo(() => {
    const v = layout(data, u);
    // A draft lane numbers its steps in the use case as the draft leaves it.
    for (const lanes of [v.band, ...v.rows]) for (const l of lanes) if (l.kind === "draft") l.sc = { ...l.sc, draftUc: draftUcOf(data, u, l.sc) };
    return v;
  }, [data, u]);
  const { nums, d, rows, band, pw } = view;
  // "Show on the Map" (?q=<key>): open that question's lane, scroll to it and mark it for a moment.
  const focusKey = (parseRoute(location.hash).params || {}).q || null;
  useEffect(() => {
    if (!focusKey) return;
    const el = [...document.querySelectorAll(".ja-lane-open[data-open]")].find((x) => x.dataset.open === focusKey);
    if (!el) return;
    const chev = el.querySelector(".ja-chev[aria-expanded=false]");
    if (chev) chev.click();
    el.scrollIntoView({ block: "center" });
    el.classList.add("ja-lane-hilite");
    const t = setTimeout(() => el.classList.remove("ja-lane-hilite"), 2400);
    return () => clearTimeout(t);
  }, [focusKey, u.id]);
  const main = mainOf(u);
  const open = (d.candidates || []).filter((c) => c.status === "open").length;
  const requests = (data.requests || []).filter((r) => isObj(r.scope) && r.scope.useCase === u.id && ACTIVE.has(r.status));
  const repeats = (Array.isArray(u.repeat) ? u.repeat : []).filter(isObj);

  const render = (l, isOpen, toggle, stepRef) => l.kind === "ext"
    ? html`<${ExtLane} data=${data} uc=${u} file=${file} nums=${nums} e=${l.e} open=${isOpen} onToggle=${toggle} sugs=${l.sugs} />`
    : l.kind === "draft" ? html`<${DraftLane} data=${data} u=${u} sc=${l.sc} open=${isOpen} onToggle=${toggle} />`
    : html`<${OpenLane} data=${data} uc=${u} c=${l.c} open=${isOpen} onToggle=${toggle} stepRef=${stepRef} />`;

  const summary = [
    `${extsOf(u).length} ${extsOf(u).length === 1 ? "extension" : "extensions"}`,
    html`<span class=${open ? "ja-open-text" : ""}>${open} open</span>`,
    `${(d.unpredicted || []).length} unpredicted`,
    view.drafts ? html`<span class="ja-claude-text">${view.drafts} Claude ${view.drafts === 1 ? "draft" : "drafts"}</span>` : null,
    pw.length ? `${pw.length} product-wide` : null,
  ].filter(Boolean);

  return html`<div class="ja-map">
    <p class="ja-map-sum">${summary.map((s, i) => html`${i ? " · " : ""}${s}`)}</p>

    ${band.length || pw.length ? html`<section class="ja-map-band" aria-labelledby="ja-map-band-h">
      <h2 id="ja-map-band-h" class="ja-cap">At any step</h2>
      ${pw.map((e) => html`<${ProductWideLane} key=${e.id} data=${data} uc=${u} nums=${nums} e=${e} />`)}
      ${band.length ? html`<${Lanes} name="Not at one step" lanes=${band} render=${(l, o, t) => html`
        ${l.kind === "ext" ? html`<span class="ja-cap ja-map-at">${atWords(nums, l.e)}</span>` : null}${render(l, o, t)}`} />` : null}
    </section>` : null}

    <section class="ja-map-grid" aria-labelledby="ja-map-main-h">
      <div class="ja-map-heads" aria-hidden="true"><span class="ja-cap">Main scenario</span><span class="ja-cap">Extensions and open questions at that step</span></div>
      <h2 id="ja-map-main-h" class="ja-sr">Main scenario</h2>
      ${main.map((st, i) => {
        const id = stepId(st, i);
        const n = nums.step.get(id);
        const reps = repeats.filter((r) => String(r.to) === id);
        return html`<div key=${id} class="ja-map-row" data-map-step=${id}>
          <div class="ja-map-left">
            <${MainStep} data=${data} file=${file} st=${{ ...st, id }} n=${n} path=${`/steps/@${esc(id)}`} />
            ${reps.map((r, k) => html`<div key=${k} class="ja-map-repeat"><span class="ja-map-back">↶ Repeats from step ${nums.step.get(String(r.from)) || r.from}</span>${r.until ? html` <span class="ja-muted">until: ${r.until}</span>` : null}</div>`)}
          </div>
          ${rows[i].length ? html`<${Lanes} name=${`At step ${n}`} lanes=${rows[i]} render=${(l, o, t) => render(l, o, t, id)} />` : html`<div class="ja-map-lanes is-empty"></div>`}
        </div>`;
      })}
      <div class="ja-map-row">
        <div class="ja-map-left"><div class="ja-map-outcome" tabindex="0">
          <span class="ja-cap">Outcome</span>
          <${EditField} value=${u.outcome} file=${file} path="/outcome" label="Outcome" multiline onSave=${saveAt(store, file, "/outcome")} placeholder="No outcome written" />
        </div></div>
      </div>
    </section>

    ${store.state.writable || requests.length ? html`<section class="ja-part ja-ask-part" aria-labelledby="ja-map-ask-h">
      <div class="ja-part-head"><h2 id="ja-map-ask-h" class="ja-h2">Ask Claude</h2></div>
      <${AskClaude} kind="ask" scope=${{ useCase: u.id }} label="Ask Claude about this use case"
        placeholder="A change to this use case: a new extension, steps to reorder, a question to draft" />
      <${RequestList} requests=${requests} />
    </section>` : null}
  </div>`;
}

/** The use case as the draft of scenario sc leaves it (to number the draft's steps). */
function draftUcOf(data, u, sc) {
  const doc = draftedDoc(u, (data.sources || {})[u.id], sc.draft);
  return isObj(doc) ? doc : u;
}
