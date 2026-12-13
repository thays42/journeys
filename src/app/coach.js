// The coach panel of `journeys tutorial`: docked on the right, it shows one step at a time, points at the control
// to use, and goes on by itself when the model or the page shows the step is done. Quizzes check what you learned.
// Where you are is saved by the tutorial server (/__tutorial__), so a restart goes on from there.
import { html, useEffect, useLayoutEffect, useRef, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { CHAPTERS } from "./tutorial-script.js";
import { findTarget, locate, makeCtx, move, passes, valueOf } from "./tutorial-engine.js";

const TICK_MS = 400;
const ADVANCE_MS = 1100;

// ---- text: paragraphs, "- " lists, **bold**, *italic*, `code`

function inline(s) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(html`<strong>${t.slice(2, -2)}</strong>`);
    else if (t.startsWith("`")) out.push(html`<code>${t.slice(1, -1)}</code>`);
    else out.push(html`<em>${t.slice(1, -1)}</em>`);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Text({ text }) {
  if (!text) return null;
  const blocks = String(text).trim().split(/\n\s*\n/);
  return blocks.map((b) => {
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.every((l) => l.startsWith("- "))) return html`<ul>${lines.map((l) => html`<li>${inline(l.slice(2))}</li>`)}</ul>`;
    if (lines.every((l) => /^\d+\.\s/.test(l))) return html`<ol>${lines.map((l) => html`<li>${inline(l.replace(/^\d+\.\s/, ""))}</li>`)}</ol>`;
    return html`<p>${inline(lines.join(" "))}</p>`;
  });
}

// ---- the highlight around the control a step points at

function Spotlight({ target, on }) {
  const box = useRef(null);
  useEffect(() => {
    if (!on || !target) return undefined;
    let raf = 0, scrolled = null;
    const draw = () => {
      const el = findTarget(target);
      const b = box.current;
      if (b) {
        if (!el) b.style.display = "none";
        else {
          if (scrolled !== el) {
            scrolled = el;
            const r0 = el.getBoundingClientRect();
            if (r0.top < 70 || r0.bottom > innerHeight - 20) el.scrollIntoView({ block: "center", behavior: "smooth" });
          }
          const r = el.getBoundingClientRect();
          Object.assign(b.style, { display: "block", left: `${r.left - 5}px`, top: `${r.top - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px` });
        }
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [on, JSON.stringify(target, (k, v) => (v instanceof RegExp ? String(v) : v))]);
  if (!on || !target) return null;
  return html`<div class="ja-spot" ref=${box} aria-hidden="true"></div>`;
}

// ---- one quiz

function Quiz({ step, ctx, picked, onPick }) {
  const choices = valueOf(step.choices, ctx) || [];
  const answer = valueOf(step.answer, ctx);
  const right = picked === answer;
  return html`<div class="ja-quiz">
    <div class="ja-quiz-choices" role="group" aria-label="Answers">
      ${choices.map((c, i) => {
        const state = picked == null ? "" : i === picked ? (right ? "is-right" : "is-wrong") : right && i === answer ? "is-right" : "";
        return html`<button type="button" key=${i} class=${`ja-quiz-choice ${state}`} disabled=${right}
          aria-pressed=${i === picked} onClick=${() => onPick(i)}>${inline(String(c))}</button>`;
      })}
    </div>
    ${picked == null ? null : right
      ? html`<div class="ja-coach-good" role="status"><strong>Right.</strong> <${Text} text=${valueOf(step.explain, ctx)} /></div>`
      : html`<div class="ja-coach-bad" role="status"><strong>Not quite.</strong> ${inline(String(valueOf((step.wrong || {})[picked], ctx) || step.retry || "Try another answer."))}</div>`}
  </div>`;
}

// ---- the panel

const KIND_LABEL = { read: "", do: "Your turn", quiz: "Check yourself", exercise: "Exercise" };

export function Coach({ api }) {
  const store = useStore();
  const data = store.state.data;
  const [place, setPlace] = useState(null);         // { chapter, step }
  const [done, setDone] = useState([]);             // step ids finished
  const [open, setOpen] = useState(true);
  const [menu, setMenu] = useState(false);
  const [picks, setPicks] = useState({});           // quiz picks by step id
  const [hint, setHint] = useState(0);              // hints shown for this step
  const [spot, setSpot] = useState(true);
  const [busy, setBusy] = useState(null);
  const [, tick] = useState(0);
  const start = useRef({ key: null, data: null });
  const body = useRef(null);

  // Where the learner was.
  useEffect(() => {
    fetch(api, { cache: "no-store" }).then((r) => r.json()).then((r) => {
      const p = r.progress || {};
      setPlace({ chapter: p.chapter || 0, step: p.step || 0 });
      setDone(Array.isArray(p.done) ? p.done : []);
    }).catch(() => setPlace({ chapter: 0, step: 0 }));
  }, [api]);

  const save = (next, doneList = done) => fetch(api, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "progress", chapter: next.chapter, step: next.step, done: doneList }) }).catch(() => {});

  // Re-check the step a few times a second: the page (a tab, a dialog) changes without the model changing.
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), TICK_MS); return () => clearInterval(t); }, []);

  useLayoutEffect(() => { document.documentElement.classList.toggle("has-coach", open); document.documentElement.classList.add("in-tutorial"); }, [open]);

  const { c, s, ch, st } = locate(CHAPTERS, (place || {}).chapter || 0, (place || {}).step || 0);
  const key = `${c}:${s}`;
  if (start.current.key !== key && data) start.current = { key, data };
  const ctx = makeCtx({ data, start: start.current.data, picks });
  // Until the model has loaded, nothing says the chapter's starting point is missing.
  const ready = !data || !ch.ready || (ch.readyBefore != null && s >= ch.readyBefore) || valueOf(ch.ready, ctx);
  const kind = st.kind || (st.check ? "do" : st.choices ? "quiz" : "read");
  const quizRight = kind === "quiz" && picks[st.id] != null && picks[st.id] === valueOf(st.answer, ctx);
  const ok = kind === "read" ? true : kind === "quiz" ? quizRight : passes(st, ctx);
  const finished = done.includes(st.id);

  const go = (next, doneList) => {
    if (!next) return;
    setPlace(next); setHint(0); setSpot(true); setMenu(false);
    save(next, doneList);
    if (body.current) body.current.scrollTop = 0;
  };
  const markDone = () => {
    if (done.includes(st.id)) return done;
    const d = [...done, st.id];
    setDone(d);
    return d;
  };
  const next = () => { const d = markDone(); const n = move(CHAPTERS, c, s, 1); if (n) go(n, d); else save(place, d); };
  const back = () => go(move(CHAPTERS, c, s, -1));

  // A "do" step that passes goes on by itself after a moment, so the learner sees the tick.
  const nextRef = useRef(next);
  nextRef.current = next;
  const auto = Boolean(place && ready && (kind === "do" || kind === "exercise") && ok && !st.stay);
  useEffect(() => {
    if (!auto) return undefined;
    const t = setTimeout(() => nextRef.current(), ADVANCE_MS);
    return () => clearTimeout(t);
  }, [key, auto]);

  const reset = async (fixture) => {
    setBusy("Loading…");
    try {
      await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reset", fixture }) });
      // The server swaps the sandbox; the page reconnects and loads the new model.
      await new Promise((r) => setTimeout(r, 600));
      await store.reload();
      start.current = { key: null, data: null };
      if (ch.home) location.hash = ch.home;
    } finally { setBusy(null); }
  };

  const total = CHAPTERS.reduce((n, x) => n + x.steps.length, 0);
  const doneCount = CHAPTERS.reduce((n, x) => n + x.steps.filter((y) => done.includes(y.id)).length, 0);
  const hints = [].concat(valueOf(st.hint, ctx) || []);
  const target = valueOf(st.target, ctx);
  const showSpot = spot && target && (kind === "do" || (kind === "exercise" && hint >= hints.length) || (kind === "read" && st.target));

  if (!place) return null;
  if (!open) return html`<button type="button" class="ja-coach-tab" onClick=${() => setOpen(true)} aria-label="Open the tutorial">
    <span>Tutorial</span><span class="ja-muted">${ch.title} · ${s + 1}/${ch.steps.length}</span></button>`;

  return html`<aside class="ja-coach" aria-label="Tutorial">
    <${Spotlight} target=${target} on=${showSpot && (kind === "read" || !ok) && ready && !menu} />
    <div class="ja-coach-head">
      <button type="button" class="ja-coach-chapter" onClick=${() => setMenu(!menu)} aria-expanded=${menu}>
        <span class="ja-cap">Chapter ${c + 1} of ${CHAPTERS.length}</span>
        <span class="ja-coach-title">${ch.title} ▾</span>
      </button>
      <button type="button" class="ja-btn ja-btn-quiet" onClick=${() => setOpen(false)} title="Hide the tutorial">Hide</button>
    </div>
    <div class="ja-coach-bar" aria-hidden="true"><span style=${`width:${Math.round((doneCount / total) * 100)}%`}></span></div>
    ${menu ? html`<div class="ja-coach-menu">
      ${CHAPTERS.map((x, i) => html`<div class="ja-coach-menu-ch" key=${x.id}>
        <button type="button" class="ja-coach-menu-title" onClick=${() => go({ chapter: i, step: 0 })}>
          <span class="ja-cap">Chapter ${i + 1}</span> ${x.title}
          <span class="ja-muted">${x.steps.filter((y) => done.includes(y.id)).length} of ${x.steps.length}</span></button>
        <p class="ja-muted">${x.summary}</p>
        <ol class="ja-coach-sections">${sections(x).map((sec) => html`<li key=${sec.at}>
          <button type="button" class="ja-linklike" onClick=${() => go({ chapter: i, step: sec.at })}>${sec.title}</button></li>`)}</ol>
      </div>`)}
      <p class="ja-muted ja-coach-small">Run <code>journeys tutorial --fresh</code> to start over from an empty project.</p>
    </div>` : html`<div class="ja-coach-body" ref=${body}>
      ${st.section ? html`<div class="ja-cap ja-coach-section">${st.section}</div>` : null}
      <div class="ja-coach-step">
        <span class="ja-coach-count">Step ${s + 1} of ${ch.steps.length}</span>
        ${KIND_LABEL[kind] ? html`<span class=${`ja-coach-kind is-${kind}`}>${KIND_LABEL[kind]}</span>` : null}
        ${finished && kind !== "read" ? html`<span class="ja-coach-kind is-done">Done before</span>` : null}
      </div>
      <h2 class="ja-coach-h">${valueOf(st.title, ctx)}</h2>
      ${!ready ? html`<div class="ja-coach-ready">
        <${Text} text=${ch.readyText || "This chapter starts from a model of its own."} />
        <button type="button" class="ja-btn ja-btn-primary" disabled=${!!busy} onClick=${() => reset(ch.fixture)}>${busy || ch.readyButton || "Load the starting point"}</button>
      </div>` : null}
      <div class="ja-coach-text"><${Text} text=${valueOf(st.text, ctx)} /></div>
      ${kind === "quiz" && ready ? html`<${Quiz} step=${st} ctx=${ctx} picked=${picks[st.id]} onPick=${(i) => setPicks({ ...picks, [st.id]: i })} />` : null}
      ${(kind === "do" || kind === "exercise") && ready ? html`<div class=${ok ? "ja-coach-task is-ok" : "ja-coach-task"} role="status">
        <span class="ja-coach-mark" aria-hidden="true">${ok ? "✓" : "○"}</span>
        <span>${ok ? valueOf(st.success, ctx) || "Done." : valueOf(st.waiting, ctx) || "Waiting for you to do it in the explorer…"}</span>
      </div>` : null}
      ${(kind === "do" || kind === "exercise") && ok && st.after ? html`<div class="ja-coach-after"><${Text} text=${valueOf(st.after, ctx)} /></div>` : null}
      ${!ok && hints.length && ready ? html`<div class="ja-coach-hints">
        ${hints.slice(0, hint).map((h, i) => html`<div class="ja-coach-hint" key=${i}><span class="ja-cap">Hint ${i + 1}</span><${Text} text=${h} /></div>`)}
        ${hint < hints.length ? html`<button type="button" class="ja-btn ja-btn-quiet" onClick=${() => setHint(hint + 1)}>${hint ? "Another hint" : "Show a hint"}</button>` : null}
      </div>` : null}
      ${st.action && ready ? html`<p><button type="button" class="ja-btn" disabled=${!!busy} onClick=${async () => { setBusy("…"); try { await st.action({ store, reset, ctx }); } finally { setBusy(null); } }}>${st.actionLabel}</button></p>` : null}
    </div>`}
    ${menu ? null : html`<div class="ja-coach-foot">
      <button type="button" class="ja-btn ja-btn-quiet" onClick=${back} disabled=${c === 0 && s === 0}>Back</button>
      ${target && !ok && kind !== "quiz" && ready ? html`<button type="button" class="ja-btn ja-btn-quiet" onClick=${() => { setSpot(true); setHint(hints.length); }}>Show me</button>` : null}
      <span class="ja-coach-gap"></span>
      ${ok || finished
        ? html`<button type="button" class="ja-btn ja-btn-primary" onClick=${next}>${move(CHAPTERS, c, s, 1) ? (s + 1 === ch.steps.length ? "Next chapter" : "Next") : "Finish"}</button>`
        : html`<button type="button" class="ja-btn ja-btn-quiet" onClick=${next} title="Go on without doing this step">Skip</button>`}
    </div>`}
  </aside>`;
}

/** The sections of a chapter: the first step of each run of steps with the same section. */
function sections(ch) {
  const out = [];
  ch.steps.forEach((st, i) => { if (st.section && (!out.length || out[out.length - 1].title !== st.section)) out.push({ title: st.section, at: i }); });
  return out;
}
