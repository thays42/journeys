// The Walkthrough tab of a use case (spec: "The explorer", Use case › Walkthrough): a Scenario switch (Main, each
// extension, product-wide extensions, Claude's drafts in blue dashed with Accept, Revise and Reject), the step list
// with where the path leaves and rejoins the main scenario, the stage and player (player.js), a viewer switch on steps
// with `views`, and the "Why this use case" panel. A use case with no screens is walked as text, with no stage.
// Keys: space plays or pauses, ← → step (1 2 3 switch tabs, in use-case.js).
import { html, useEffect, useMemo, useRef, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href, navigate } from "./router.js";
import { AskClaude, Button, Chip, StatusWord, showToast } from "./ui.js";
import { scenarioList } from "./scenario-list.js";
import { createPlayer, DWELL } from "./player.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
// Space presses a focused button, link or summary itself; it plays only when the focus is elsewhere.
const pressable = (e) => !!(e.target.closest && e.target.closest("button, a[href], summary, [role=button], [role=link], [role=checkbox], [role=radio], [role=switch], [role=tab], [role=option], [role=menuitem]"));
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const actorLabel = (p, a) => {
  if (!a) return null;
  const base = String(a).split("#")[0];
  const d = (isObj(p.personas) && p.personas[base]) || (isObj(p.actors) && p.actors[base]);
  const name = (isObj(d) && d.label) || (base === "system" ? "System" : base);
  return String(a).includes("#") ? `${name} (${String(a).slice(String(a).indexOf("#") + 1)})` : name;
};
const titleOf = (data, id) => ((data.useCases || []).find((x) => x.id === id) || {}).title || id;

/** Whether any step of the use case's scenarios is on a screen. */
const hasScreens = (list) => list.some((sc) => sc.steps.some(({ st }) => st.screen || (isObj(st.ends) && st.ends.screen) || (st.views || []).some((v) => isObj(v) && v.screen)));

/** The player's step for a path step, seen by viewer v (0: the step's own screen; k: its views[k - 1]). */
function playerStep(data, u, { st, n, where }, v = 0) {
  const p = data.project || {};
  const view = v > 0 && Array.isArray(st.views) ? st.views[v - 1] : null;
  const base = { id: st.id, n, action: st.action || "", response: st.response || "", actorLabel: actorLabel(p, st.actor), ext: st.ext,
    state: st.state, highlight: st.highlight, where, include: st.include ? titleOf(data, st.include) : null };
  if (isObj(view)) return { ...base, surface: view.surface || st.surface, screen: view.screen || null, screenState: view.screenState ?? null, beats: null, ends: null };
  return { ...base, surface: st.surface, screen: st.screen || null, screenState: st.screenState ?? null, beats: st.beats || null, ends: isObj(st.ends) ? st.ends : null };
}

// ---- the parts

function ScenarioSwitch({ list, chosen, onPick }) {
  return html`<div role="group" aria-label="Scenario" class="ja-scn">
    ${list.map((sc) => html`<button key=${sc.id} type="button" aria-pressed=${sc.id === chosen.id ? "true" : "false"}
      class=${`ja-scn-btn${sc.draft ? " ja-scn-draft" : sc.ext ? " ja-scn-ext" : ""}${sc.id === chosen.id ? " is-on" : ""}`}
      title=${`${sc.label}. ${sc.summary}`} onClick=${() => onPick(sc)}>
      ${sc.draft ? html`<span class="ja-scn-word">Draft</span> ` : null}<span class="ja-scn-code">${sc.code}</span>${sc.when ? html` <span class="ja-scn-when">${sc.when}</span>` : null}
    </button>`)}
  </div>`;
}

function StepList({ data, sc, idx, onPick }) {
  const p = data.project || {};
  const cur = useRef(null);
  useEffect(() => { if (cur.current && cur.current.scrollIntoView) cur.current.scrollIntoView({ block: "nearest" }); }, [idx, sc.id]);
  let prevActor = null;
  return html`<ol class="ja-walk-steps">${sc.steps.map((x, i) => {
    const { st, n, where, marker } = x;
    const actor = st.actor && st.actor !== prevActor ? actorLabel(p, st.actor) : null;
    prevActor = st.actor;
    const inExt = where !== "main";
    const cls = `ja-wstep${inExt ? (sc.draft ? " is-draft" : " is-ext") : ""}${i === idx ? " is-here" : ""}`;
    return html`<li key=${`${st.id}-${i}`}>
      ${marker ? html`<div class=${`ja-walk-marker${sc.draft && inExt ? " is-draft" : ""}`}>${marker}</div>` : null}
      <button type="button" class=${cls} aria-current=${i === idx ? "step" : undefined} ref=${i === idx ? cur : undefined} onClick=${() => onPick(i)}>
        <span class="ja-wstep-n">${n}</span>
        <span class="ja-wstep-body">
          <span class="ja-wstep-action">${actor ? html`<span class="ja-wstep-actor">${actor}${st.action || st.include ? " · " : ""}</span>` : null}${st.include && !st.action ? `Includes ${titleOf(data, st.include)}` : st.action}</span>
          ${st.response ? html`<span class="ja-wstep-resp">${st.response}</span>` : null}
          ${st.screen || st.include ? html`<span class="ja-wstep-where">${st.include ? `Includes ${titleOf(data, st.include)}` : `${st.screen}${st.screenState ? ` · ${st.screenState}` : ""}`}${isObj(st.ends) && (st.ends.screen || st.ends.screenState) ? ` → ${st.ends.screen || st.screen}${st.ends.screenState ? ` · ${st.ends.screenState}` : ""}` : ""}</span>` : null}
        </span>
      </button>
    </li>`;
  })}</ol>`;
}

function EndBox({ sc }) {
  const e = sc.end;
  return html`<div class=${`ja-walk-end is-${e.tone}`}><strong>${e.link ? html`<a href=${href("uc", e.link, "walkthrough")}>${e.text}</a>` : e.text}</strong>${e.detail ? html` · ${e.detail}` : null}</div>`;
}

/** "A", "A and B", "A, B and C". */
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * A draft's groups (spec: "Drafts": groups can be accepted one by one): those accepted already, then each waiting
 * group with its state and its own Accept, or Accept these together when it uses what another group adds.
 */
function DraftGroups({ draft, writable, onAccept }) {
  const gs = draft.groupStates || [];
  const accepted = Array.isArray(draft.accepted) ? draft.accepted : [];
  if (gs.length < 2 && !accepted.length) return null;
  const labelOf = (i) => (gs[i] || {}).label || `group ${i + 1}`;
  return html`<ul class="ja-draft-groups" aria-label="Groups in this draft">
    ${accepted.map((a, i) => html`<li key=${`a${i}`} class="ja-draft-group is-accepted">
      <span class="ja-draft-group-label">${a.label}</span><${Chip} tone="ok">Accepted<//></li>`)}
    ${gs.map((g, i) => {
      const others = (g.with || []).filter((j) => j !== i);
      return html`<li key=${i} class="ja-draft-group" data-group=${i}>
        <span class="ja-draft-group-label">${g.label}</span>
        ${!g.ok ? html`<${Chip} tone="stale">Stale<//>` : !g.with ? html`<${Chip} tone="open">Cannot be accepted<//>`
          : others.length ? html`<${Chip}>Needs ${andList(others.map(labelOf))}<//>` : html`<${Chip} tone="draft">Ready<//>`}
        ${writable && g.with ? html`<${Button} onClick=${() => onAccept(g.with)}>${others.length ? "Accept these together" : "Accept"}<//>` : null}
        ${!g.ok ? html`<span class="ja-draft-group-why">No longer applies: ${(g.reasons || []).join("; ")}</span>`
          : !g.with ? html`<span class="ja-draft-group-why">${(g.errors || []).join("; ")}</span>`
          : others.length ? html`<span class="ja-draft-group-why">It uses what ${andList(others.map(labelOf))} adds: accept them together.</span>` : null}
      </li>`;
    })}
  </ul>`;
}

/** Claude's draft: Accept (with a confirmation of what it writes), Revise (a request), Reject (with a reason). */
export function DraftBox({ draft, useCase }) {
  const store = useStore();
  const [mode, setMode] = useState(null);   // null | "confirm" | "revise" | "reject"
  const [chosen, setChosen] = useState(null);   // the group indices being accepted; null: the whole draft (or the rest)
  const [preview, setPreview] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setMode(null); setPreview(null); setError(null); }, [draft.id]);
  const writable = store.state.writable;
  const stale = draft.state === "stale";
  const bad = (draft.groupStates || []).filter((g) => !g.ok);

  const gs = draft.groupStates || [];
  const names = (idx) => andList(idx.map((i) => (gs[i] || {}).label || `group ${i + 1}`));
  async function openAccept(groups = null) {
    setBusy(true); setError(null);
    try {
      const r = await store.draft("preview", draft.id, groups ? { groups } : stale ? { groups: gs.map((g, i) => (g.ok ? i : -1)).filter((i) => i >= 0) } : {});
      setChosen(groups); setPreview(r); setMode("confirm");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function accept() {
    setBusy(true); setError(null);
    try {
      const r = await store.draft("accept", draft.id, chosen ? { groups: chosen } : stale ? { rest: true } : {});
      const what = chosen ? names(chosen) : draft.summary || draft.id;
      if (r.ok) { showToast({ text: `Accepted ${what}`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null }); setMode(null); setChosen(null); }
      else setError((r.errors || [r.error]).filter(Boolean).join("; ") || "Not accepted");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function reject() {
    setBusy(true); setError(null);
    try {
      const r = await store.draft("reject", draft.id, reason.trim() ? { reason: reason.trim() } : {});
      if (r.ok) { showToast({ text: `Rejected ${draft.summary || draft.id}` }); setMode(null); }
      else setError(r.error || "Not rejected");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const counts = preview && preview.counts;
  return html`<div class="ja-walk-draft" role="group" aria-label="Claude's draft">
    <div class="ja-walk-draft-head"><span class="ja-walk-draft-cap">Claude's draft · not in the spec yet</span>
      <${StatusWord} status=${stale ? "stale" : "draft"} /></div>
    ${draft.summary ? html`<p class="ja-walk-draft-sum">${draft.summary}</p>` : null}
    ${stale && bad.length && gs.length < 2 ? html`<p class="ja-warn">No longer applies: ${bad.map((g) => `${g.label} (${(g.reasons || []).join("; ")})`).join(", ")}</p>` : null}
    <${DraftGroups} draft=${draft} writable=${writable && !mode} onAccept=${openAccept} />
    ${writable && !mode ? html`<div class="ja-row">
      ${!stale || gs.some((g) => g.ok) ? html`<${Button} variant="primary" onClick=${() => openAccept()} disabled=${busy}>${stale ? "Accept the rest…" : gs.length > 1 ? "Accept all…" : "Accept…"}<//>` : null}
      <${Button} variant="claude" onClick=${() => setMode("revise")}>Revise<//>
      <${Button} onClick=${() => setMode("reject")}>Reject<//>
    </div>` : null}
    ${mode === "confirm" && preview ? html`<div class="ja-walk-confirm" role="group" aria-label=${chosen ? `Accept ${names(chosen)}` : "Accept this draft"}>
      <strong>${chosen ? `Accept ${names(chosen)}?` : stale ? "Accept the groups that still apply?" : "Accept this draft?"}</strong>
      ${!chosen && gs.length > 1 ? html`<p class="ja-muted">Groups: ${names(gs.map((g, i) => (g.ok ? i : -1)).filter((i) => i >= 0))}${bad.length ? `; not ${names(gs.map((g, i) => (g.ok ? -1 : i)).filter((i) => i >= 0))}, which no longer ${bad.length === 1 ? "applies" : "apply"}` : ""}.</p>` : null}
      ${chosen && chosen.length < gs.length ? html`<p class="ja-muted">${names(gs.map((g, i) => i).filter((i) => !chosen.includes(i)))} ${gs.length - chosen.length === 1 ? "stays" : "stay"} a draft.</p>` : null}
      ${preview.ok === false && (preview.errors || []).length ? html`<p class="ja-error" role="alert">Cannot accept: ${preview.errors.join("; ")}</p>` : html`
        <p>Writes ${(preview.writes || []).map((w, i) => html`${i ? ", " : ""}<code>.journeys/${w}</code>`)}.</p>
        ${(preview.closes || []).length ? html`<p>Closes ${preview.closes.length} open ${preview.closes.length === 1 ? "item" : "items"}.</p>` : html`<p class="ja-muted">Nothing left to close.</p>`}
        ${counts && counts.before && counts.after ? html`<p class="ja-muted">Open: ${counts.before.open} → ${counts.after.open} · Extensions: ${counts.before.extensions} → ${counts.after.extensions}</p>` : null}`}
      <div class="ja-row">
        <${Button} variant="primary" onClick=${accept} disabled=${busy || preview.ok === false}>Accept<//>
        <${Button} variant="quiet" onClick=${() => { setMode(null); setChosen(null); }}>Cancel<//>
      </div>
    </div>` : null}
    ${mode === "revise" ? html`<div class="ja-walk-confirm">
      <${AskClaude} kind="revise" scope=${{ draft: draft.id, useCase }} label="Ask Claude to revise this draft" button="Send to Claude"
        placeholder="What should change in this draft?" autofocus=${true} onSent=${() => setMode(null)} />
      <${Button} variant="quiet" onClick=${() => setMode(null)}>Cancel<//>
    </div>` : null}
    ${mode === "reject" ? html`<div class="ja-walk-confirm" role="group" aria-label="Reject this draft">
      <label class="ja-cap" for="ja-reject-why">Reason (optional)</label>
      <input autofocus id="ja-reject-why" class="ja-input" value=${reason} onInput=${(e) => setReason(e.currentTarget.value)}
        onKeyDown=${(e) => { if (e.key === "Enter") reject(); if (e.key === "Escape") setMode(null); }} />
      <div class="ja-row"><${Button} onClick=${reject} disabled=${busy}>Reject<//><${Button} variant="quiet" onClick=${() => setMode(null)}>Cancel<//></div>
    </div>` : null}
    ${error ? html`<p class="ja-error" role="alert">${error}</p>` : null}
  </div>`;
}

/** The stage: a player mounted once, fed the scenario's steps; handle.current is the player. */
function Stage({ steps, idx, onStep, onChange, data, store, u, handle }) {
  const box = useRef(null), player = handle;
  const cb = useRef({});
  cb.current = { onStep, onChange };
  useEffect(() => {
    const p = data.project || {};
    player.current = createPlayer(box.current, {
      steps, screens: p.screens || {}, surfaces: p.surfaces || {}, baseUrl: store.base,
      extras: { useCase: u.id, fixtures: p.fixtures, start: u.start }, reducedMotion: reducedMotion(),
      onStep: (i) => cb.current.onStep(i), onChange: (s) => cb.current.onChange(s),
    });
    player.current.setSteps(steps, idx);
    return () => { player.current.destroy(); player.current = null; };
  }, [u.id]);
  useEffect(() => { if (player.current) player.current.setSteps(steps, idx); }, [steps, idx]);
  return html`<section class="ja-walk-stage" aria-label="Stage"><div ref=${box} class="ja-stage-host"></div></section>`;
}

/** No screens: the current step as a card, the others in the list. */
function TextWalk({ data, steps, idx }) {
  const x = steps[idx];
  const p = data.project || {};
  if (!x) return null;
  return html`<section class="ja-walk-text" aria-labelledby="ja-walk-text-h">
    <h2 id="ja-walk-text-h" class="ja-h2">Text walkthrough</h2>
    <p class="ja-note">This use case names no screens yet, so its steps are shown as cards.</p>
    <section class="ja-walk-card" aria-label="Current step">
      <span class="ja-muted">Step ${x.n}${String(x.n) === String(idx + 1) ? ` of ${steps.length}` : ` · ${idx + 1} of ${steps.length} in this scenario`}${x.st.actor ? ` · ${actorLabel(p, x.st.actor)}` : ""}</span>
      <p class="ja-walk-card-action">${x.st.include && !x.st.action ? `Includes ${titleOf(data, x.st.include)}` : x.st.action}</p>
      ${x.st.response ? html`<p class="ja-walk-card-resp">→ ${x.st.response}</p>` : null}
    </section>
  </section>`;
}

function Why({ data, u }) {
  const p = data.project || {};
  const g = isObj(p.goals) && u.goal ? p.goals[u.goal] : null;
  const triggers = Array.isArray(u.trigger) ? u.trigger.map((t) => (isObj(t) ? t.text : t)) : u.trigger ? [u.trigger] : [];
  return html`<section class="ja-walk-why" aria-labelledby="ja-why-h">
    <h2 id="ja-why-h" class="ja-cap">Why this use case</h2>
    <dl class="ja-facts ja-why-facts">
      ${triggers.length ? html`<div><dt>Trigger</dt><dd>${triggers.join(" · ")}</dd></div>` : null}
      ${u.outcome ? html`<div><dt>Outcome</dt><dd>${u.outcome}</dd></div>` : null}
      ${g ? html`<div><dt>Goal</dt><dd><a href=${href("use-cases", null, null, { goal: u.goal })}>${g.title || u.goal}</a></dd></div>` : null}
    </dl>
  </section>`;
}

// ---- the tab

export function Walkthrough({ useCase: u, route }) {
  const store = useStore();
  const { data } = store.state;
  const list = useMemo(() => scenarioList(data, u), [data, u]);
  const want = (route.params || {}).s || "main";
  // An accepted draft scenario is the extension it added.
  const sc = list.find((x) => x.id === want) || list.find((x) => want.startsWith("draft:") && x.id === want.split(":").slice(2).join(":")) || list[0];
  const [idx, setIdx] = useState(0);
  const [view, setView] = useState(0);
  const [playing, setPlaying] = useState(false);
  const screened = useMemo(() => hasScreens(list), [list]);
  useEffect(() => { setIdx(0); setView(0); }, [sc.id]);
  useEffect(() => { setView(0); }, [idx]);
  const at = Math.min(idx, Math.max(0, sc.steps.length - 1));
  const steps = useMemo(() => sc.steps.map((x, i) => playerStep(data, u, x, i === at ? view : 0)), [sc, data, at, view]);

  // Text walkthrough: play advances on a timer.
  useEffect(() => {
    if (screened || !playing) return;
    if (at >= sc.steps.length - 1) { const t = setTimeout(() => setPlaying(false), DWELL.still); return () => clearTimeout(t); }
    const t = setTimeout(() => setIdx(at + 1), DWELL.still);
    return () => clearTimeout(t);
  }, [screened, playing, at, sc.id]);

  const handle = useRef(null);
  const player = () => handle.current;
  const pick = (i) => { setIdx(i); if (screened && player()) player().go(i); else setPlaying(false); };
  const prev = () => pick(Math.max(0, at - 1));
  const next = () => pick(Math.min(sc.steps.length - 1, at + 1));
  const toggle = () => {
    if (screened) { if (player()) player().toggle(); return; }
    if (!playing && at >= sc.steps.length - 1) setIdx(0);
    setPlaying(!playing);
  };
  const keys = useRef({});
  keys.current = { prev, next, toggle };
  useEffect(() => {
    const on = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e) || document.querySelector(".ja-scrim")) return;
      if (e.key === " " && pressable(e)) return;
      if (e.key === " ") { e.preventDefault(); keys.current.toggle(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); keys.current.next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); keys.current.prev(); }
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);

  // Another scenario stops the player too, so the button and the player agree (Play then plays the new one).
  const choose = (x) => { setPlaying(false); if (player()) player().pause(); navigate(href("uc", u.id, "walkthrough", x.id === "main" ? null : { s: x.id })); };
  const cur = sc.steps[at];
  const views = cur && Array.isArray(cur.st.views) ? cur.st.views.filter(isObj) : [];
  const p = data.project || {};

  return html`<div class="ja-walk">
    <div class="ja-walk-bar">
      <div class="ja-walk-bar-top">
      <span class="ja-walk-bar-cap">Scenario</span>
      <span class="ja-muted ja-walk-count">${list.length} ${list.length === 1 ? "scenario" : "scenarios"}</span>
      <span class="ja-grow"></span>
      <div class="ja-row">
        <${Button} onClick=${prev} keys="←" disabled=${at === 0}>Previous<//>
        <${Button} variant="primary" onClick=${toggle} keys="Space">${playing ? "Pause" : "Play"}<//>
        <${Button} onClick=${next} keys="→" disabled=${at >= sc.steps.length - 1}>Next<//>
      </div>
      </div>
      <${ScenarioSwitch} list=${list} chosen=${sc} onPick=${choose} />
    </div>
    <div class="ja-walk-cols">
      <section class="ja-walk-list" aria-label="Steps">
        <p class="ja-walk-summary">${sc.summary}</p>
        ${sc.draft ? html`<${DraftBox} draft=${sc.draft} useCase=${u.id} />` : null}
        <${StepList} data=${data} sc=${sc} idx=${at} onPick=${pick} />
        <${EndBox} sc=${sc} />
      </section>
      <div class="ja-walk-side">
        ${views.length ? html`<div class="ja-row ja-viewers"><span class="ja-walk-bar-cap">Viewer</span>
          <div role="group" aria-label="Viewer" class="ja-seg">
            ${[cur.st.viewer || cur.st.actor, ...views.map((v) => v.viewer)].map((who, k) => html`<button key=${k} type="button"
              class=${`ja-seg-btn${k === view ? " is-on" : ""}`} aria-pressed=${k === view ? "true" : "false"} onClick=${() => setView(k)}>
              ${actorLabel(p, who) || "Viewer"}${k ? html`<span class="ja-muted"> · ${views[k - 1].screen || ""}</span>` : null}</button>`)}
          </div></div>` : null}
        ${screened
          ? html`<${Stage} steps=${steps} idx=${at} data=${data} store=${store} u=${u} handle=${handle}
              onStep=${(i) => setIdx(i)} onChange=${(s) => setPlaying(s.playing)} />`
          : html`<${TextWalk} data=${data} steps=${sc.steps} idx=${at} />`}
        <${Why} data=${data} u=${u} />
      </div>
    </div>
  </div>`;
}
