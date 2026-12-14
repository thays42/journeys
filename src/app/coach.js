// The coach panel of `journeys tutorial`: docked on the right, it shows one step at a time, points at the control
// to use, and goes on by itself when the model or the page shows the step is done. Quizzes check what you learned.
// Where you are is saved by the tutorial server (/__tutorial__), so a restart goes on from there.
import { html, useEffect, useLayoutEffect, useRef, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { parseRoute } from "./router.js";
import { CHAPTERS } from "./tutorial-script.js";
import { findTarget, locate, makeCtx, move, passes, valueOf } from "./tutorial-engine.js";
import { drive, installLock, makeApi, markAllowed } from "./tutorial-actions.js";

const TICK_MS = 400;
const AFTER = "journeys-tutorial-after";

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
  // Blocks are split by blank lines. Inside a block, lines starting "- " or "1. " are list items (an indented line
  // goes on the item before it); other lines are a paragraph.
  const out = [];
  for (const b of String(text).trim().split(/\n\s*\n/)) {
    let para = [], list = null;
    const flushPara = () => { if (para.length) out.push(html`<p>${inline(para.join(" "))}</p>`); para = []; };
    const flushList = () => {
      if (list) out.push(list.ordered ? html`<ol>${list.items.map((i) => html`<li>${inline(i)}</li>`)}</ol>` : html`<ul>${list.items.map((i) => html`<li>${inline(i)}</li>`)}</ul>`);
      list = null;
    };
    for (const raw of b.split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const bullet = /^- /.test(l), num = /^\d+\.\s/.test(l);
      if (bullet || num) {
        flushPara();
        if (list && list.ordered !== num) flushList();
        if (!list) list = { ordered: num, items: [] };
        list.items.push(l.replace(/^(- |\d+\.\s)/, ""));
      } else if (list && /^\s/.test(raw)) list.items[list.items.length - 1] += " " + l;
      else { flushList(); para.push(l); }
    }
    flushPara(); flushList();
  }
  return out;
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
          Object.assign(b.style, { display: "block", left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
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
  // A prediction: any answer goes on; the steps after it show what happens.
  if (step.kind === "predict") return html`<div class="ja-quiz">
    <div class="ja-quiz-choices" role="group" aria-label="Answers">
      ${choices.map((c, i) => html`<button type="button" key=${i} class=${`ja-quiz-choice${i === picked ? " is-picked" : ""}`}
        disabled=${picked != null} aria-pressed=${i === picked} onClick=${() => onPick(i)}>${inline(String(c))}</button>`)}
    </div>
    ${picked == null ? null : html`<div class="ja-coach-after" role="status"><strong>Noted.</strong> ${inline(String(valueOf(step.reveal, ctx) || "The next steps show what happens."))}</div>`}
  </div>`;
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

const KIND_LABEL = { read: "", do: "Your turn", quiz: "Check yourself", exercise: "Exercise", predict: "Predict" };

export function Coach({ api }) {
  const store = useStore();
  const data = store.state.data;
  const [place, setPlace] = useState(null);         // { chapter, step }
  const [done, setDone] = useState([]);             // step ids finished
  const [open, setOpen] = useState(true);
  const [menu, setMenu] = useState(false);
  const [picks, setPicks] = useState({});           // quiz picks by step id
  const pickRef = useRef({}); pickRef.current = picks;
  const [hint, setHint] = useState(0);              // hints shown for this step
  const [showValues, setShowValues] = useState(false); // an exercise's exact values, shown on request
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [blocked, setBlocked] = useState(0);        // when a click outside the step was stopped
  const [, tick] = useState(0);
  const start = useRef({ key: null, data: null, hash: "" });
  const body = useRef(null);
  const keys = useRef([]);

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
  useEffect(() => installLock({ keysAllowed: () => keys.current, onBlocked: () => setBlocked(Date.now()) }), []);
  useLayoutEffect(() => { document.documentElement.classList.toggle("has-coach", open); document.documentElement.classList.add("in-tutorial"); }, [open]);

  const { c, s, ch, st } = locate(CHAPTERS, (place || {}).chapter || 0, (place || {}).step || 0);
  const key = `${c}:${s}`;
  useEffect(() => setShowValues(false), [key]);
  if (start.current.key !== key && data) start.current = { key, data, hash: location.hash };
  const ctx = makeCtx({ data, start: start.current.data, picks });
  // Until the model has loaded, nothing says the chapter's starting point is missing.
  // The banner that loads a chapter's model shows only on its first step, when Next could not load it (the coach was hidden).
  const ready = !data || !ch.ready || s > 0 || valueOf(ch.ready, ctx);
  const kind = st.kind || (st.check ? "do" : st.choices ? "quiz" : "read");
  const acts = kind === "do" || kind === "exercise";
  const quizRight = kind === "quiz" && picks[st.id] != null && picks[st.id] === valueOf(st.answer, ctx);
  const ok = kind === "read" ? true : kind === "quiz" ? quizRight : kind === "predict" ? picks[st.id] != null : passes(st, ctx);

  // The lock: only what this step uses can be clicked or typed in. Hidden coach: no lock, explore freely.
  const allow = !open || !place || !data ? null : !ready || menu || (acts && ok) ? [] : [].concat(valueOf(st.allow, ctx) || (acts ? [valueOf(st.target, ctx)] : [])).filter(Boolean);
  keys.current = allow && allow.length ? [].concat(st.keys || []) : [];
  useEffect(() => { markAllowed(allow); });
  useEffect(() => () => markAllowed(null), []);

  // ---- moving between steps. Each step has a start state (a snapshot of the sandbox, taken when the step starts)
  // and an end state (the start, then the step done). Next: snapshot the next step's start. Back: the previous step's
  // end. Reset this step: this step's start. Do this step for me: this step's end. The chapter menu: that step's start.
  const snapKey = (p) => { const x = locate(CHAPTERS, p.chapter, p.step); return `${x.ch.id}-${x.st.id}`; };
  const post = async (body) => {
    const r = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && !j.missing) throw new Error(j.error || `${r.status}`);
    return j;
  };
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const snapshot = (p) => post({ action: "snapshot", key: snapKey(p), hash: location.hash });
  /** Leave the page: it opens again on place, from its saved progress, with a clean explorer. then: run after load. */
  const reopen = async (p, doneList, hash, then) => {
    await save(p, doneList);
    if (then) sessionStorage.setItem(AFTER, JSON.stringify({ key: snapKey(p), then }));
    if (hash != null && location.hash !== hash) location.hash = hash;
    location.reload();
    await new Promise(() => {});                  // the page is going away
  };
  const stepCtx = (startData) => makeCtx({ data: store.state.data, start: startData, picks: pickRef.current });
  const apiFor = (startData) => makeApi({ ctx: () => stepCtx(startData), store });

  /** Run step st's doIt, from its page: the same clicks and typing a learner would make. */
  async function runDoIt(st, startData) {
    const api2 = apiFor(startData);
    const page = valueOf(st.page, stepCtx(startData));
    if (page) {
      const a = parseRoute(location.hash), b = parseRoute(page);
      if (a.lens !== b.lens || (b.id && a.id !== b.id) || (b.tab && a.tab !== b.tab)) { location.hash = page; await sleep(500); }
    }
    await drive(st.doIt, api2);
  }

  /** Do step p's work in the explorer (its doIt), or wait for it to be done (a step Claude finishes). */
  async function finish(p, startData) {
    const x = locate(CHAPTERS, p.chapter, p.step);
    const kind = x.st.kind || (x.st.check ? "do" : x.st.choices ? "quiz" : "read");
    const acts2 = kind === "do" || kind === "exercise";
    if (x.st.doIt) await runDoIt(x.st, startData);
    if (!acts2) return;
    for (let i = 0; i < 100 && !passes(x.st, stepCtx(startData)); i++) {
      await sleep(250); await store.reload();
      // The page can redraw just after a reload and lose what was typed: do it once more.
      if (i === 16 && x.st.doIt && !passes(x.st, stepCtx(startData))) await runDoIt(x.st, startData);
    }
    if (!passes(x.st, stepCtx(startData))) throw new Error("the step did not finish");
  }

  /** Put the sandbox at the start of p: its snapshot, or else replay the chapter up to it and snapshot each start. */
  async function toStart(p) {
    const r = await post({ action: "restore", key: snapKey(p) });
    if (r.ok) return r.hash;
    const ch = CHAPTERS[p.chapter];
    const have = new Set(((await (await fetch(api, { cache: "no-store" })).json()).snaps) || []);
    let j = p.step;
    while (j > 0 && !have.has(snapKey({ chapter: p.chapter, step: j }))) j--;
    if (have.has(snapKey({ chapter: p.chapter, step: j }))) {
      const h = (await post({ action: "restore", key: snapKey({ chapter: p.chapter, step: j }) })).hash;
      if (h && location.hash !== h) location.hash = h;
    } else {
      await post({ action: "reset", fixture: ch.fixture });
      if (ch.home) location.hash = ch.home;
    }
    await sleep(300);
    await store.reload();
    if (j === 0 && !have.has(snapKey({ chapter: p.chapter, step: 0 }))) await snapshot({ chapter: p.chapter, step: 0 });
    for (; j < p.step; j++) {
      const at = { chapter: p.chapter, step: j };
      setBusy(`Getting step ${p.step + 1} ready (${j + 1} of ${p.step})…`);
      setPlace(at);
      await sleep(350);
      await finish(at, store.state.data && store.state.data);
      await store.reload();
      await snapshot({ chapter: p.chapter, step: j + 1 });
    }
    return location.hash;
  }

  /** The banner's button: load the chapter's model; this step starts from it. */
  const loadFixture = async (fixture) => {
    setBusy("Loading…"); setError(null);
    try {
      await post({ action: "reset", fixture });
      if (ch.home) location.hash = ch.home;
      await sleep(300); await store.reload(); await snapshot(place);
      start.current = { key: null, data: null, hash: "" };
    } catch (e) { setError(`Could not load it: ${e.message}`); }
    finally { setBusy(null); }
  };

  const markDone = () => {
    if (done.includes(st.id)) return done;
    const d = [...done, st.id];
    setDone(d);
    return d;
  };

  const next = async () => {
    const d = markDone(); const n = move(CHAPTERS, c, s, 1);
    if (!n) { save(place, d); return; }
    setBusy("Saving…"); setError(null);
    try {
      if (n.chapter !== c) {
        // A new chapter starts from its own model, when the one in the sandbox does not fit, and on its home page.
        const nch = CHAPTERS[n.chapter];
        if (nch.ready && !valueOf(nch.ready, makeCtx({ data: store.state.data, start: store.state.data, picks }))) {
          await post({ action: "reset", fixture: nch.fixture }); await sleep(300); await store.reload();
        }
        if (nch.home) location.hash = nch.home;
        await sleep(200);
      }
      await snapshot(n);
      setPlace(n); setHint(0); setMenu(false); save(n, d);
      if (body.current) body.current.scrollTop = 0;
    } catch (e) { setError(`Could not go on: ${e.message}`); }
    finally { setBusy(null); }
  };

  const back = async () => {
    const p = move(CHAPTERS, c, s, -1);
    if (!p) return;
    setBusy("Going back…"); setError(null);
    try { const hash = await toStart(p); await reopen(p, done, hash, "finish"); }
    catch (e) { setError(`Could not go back: ${e.message}`); setBusy(null); }
  };

  const jump = async (p) => {
    setMenu(false); setBusy("Opening the step…"); setError(null);
    try { const hash = await toStart(p); await reopen(p, done, hash); }
    catch (e) { setError(`Could not open that step: ${e.message}`); setBusy(null); }
  };

  const resetStep = async () => {
    setBusy("Resetting…"); setError(null);
    try { const hash = await toStart(place); await reopen(place, done, hash); }
    catch (e) { setError(`Could not reset: ${e.message}`); setBusy(null); }
  };

  /** Do the step: the same clicks and typing a learner would make. */
  // From the step's start, whatever was half done: reset the step (the page reopens at its start), then do it.
  const doIt = async () => {
    setBusy("Doing it…"); setError(null);
    try { const hash = await toStart(place); await reopen(place, done, hash, "finish"); }
    catch (e) { setError(`Could not do it: ${e.message}`); setBusy(null); }
  };

  // After Back, the page opens at the previous step's start; finish it, so it shows its end state.
  useEffect(() => {
    if (!place || !data) return;
    const raw = sessionStorage.getItem(AFTER);
    if (!raw) return;
    sessionStorage.removeItem(AFTER);
    let a; try { a = JSON.parse(raw); } catch { return; }
    if (a.key !== snapKey(place) || a.then !== "finish") return;
    const x = locate(CHAPTERS, place.chapter, place.step);
    if (x.st.choices) { setPicks((pk) => ({ ...pk, [x.st.id]: valueOf(x.st.answer, makeCtx({ data, start: data, picks })) })); return; }
    setBusy("Doing it…");
    (async () => {
      // Wait for the live connection and the reload it starts, so the page does not redraw under the typing.
      for (let i = 0; i < 40 && !store.state.connected; i++) await sleep(100);
      await sleep(600); await store.reload();
      try { await finish(place, start.current.data || data); } catch (e) { setError(`Could not do this step: ${e.message}. Reset this step and try it yourself.`); } finally { setBusy(null); } })();
  }, [place && place.chapter, place && place.step, Boolean(data)]);

  // A step opened with no snapshot of its start (progress from before snapshots): its start is now.
  useEffect(() => {
    if (!place || !data) return;
    fetch(api, { cache: "no-store" }).then((r) => r.json()).then((r) => {
      if (!(r.snaps || []).includes(snapKey(place))) snapshot(place).catch(() => {});
    }).catch(() => {});
  }, [Boolean(place), Boolean(data)]);

  if (!place) return null;
  if (!open) return html`<button type="button" class="ja-coach-tab" onClick=${() => setOpen(true)} aria-label="Open the tutorial">
    <span>Tutorial</span><span class="ja-muted">${ch.title} · ${s + 1}/${ch.steps.length}</span></button>`;

  const total = CHAPTERS.reduce((n, x) => n + x.steps.length, 0);
  const doneCount = CHAPTERS.reduce((n, x) => n + x.steps.filter((y) => done.includes(y.id)).length, 0);
  const hints = [].concat(valueOf(st.hint, ctx) || []);
  const target = valueOf(st.target, ctx);
  const showSpot = target && ready && !menu && (kind === "read" || (kind === "do" && !ok) || (kind === "exercise" && !ok && hint >= hints.length));
  const recent = Date.now() - blocked < 2500;

  return html`<aside class="ja-coach" aria-label="Tutorial" aria-busy=${busy ? "true" : "false"}>
    <${Spotlight} target=${target} on=${showSpot} />
    <div class="ja-coach-head">
      <button type="button" class="ja-coach-chapter" onClick=${() => setMenu(!menu)} aria-expanded=${menu}>
        <span class="ja-cap">Chapter ${c + 1} of ${CHAPTERS.length}</span>
        <span class="ja-coach-title">${ch.title} ▾</span>
      </button>
      <button type="button" class="ja-btn ja-btn-quiet" onClick=${() => setOpen(false)} title="Hide the tutorial and use the explorer freely">Hide</button>
    </div>
    <div class="ja-coach-bar" aria-hidden="true"><span style=${`width:${Math.round((doneCount / total) * 100)}%`}></span></div>
    ${menu ? html`<div class="ja-coach-menu">
      ${CHAPTERS.map((x, i) => html`<div class="ja-coach-menu-ch" key=${x.id}>
        <button type="button" class="ja-coach-menu-title" onClick=${() => jump({ chapter: i, step: 0 })}>
          <span class="ja-cap">Chapter ${i + 1}</span> ${x.title}
          <span class="ja-muted">${x.steps.filter((y) => done.includes(y.id)).length} of ${x.steps.length}</span></button>
        <p class="ja-muted">${x.summary}</p>
        <ol class="ja-coach-sections">${sections(x).map((sec) => html`<li key=${sec.at}>
          <button type="button" class="ja-linklike" onClick=${() => jump({ chapter: i, step: sec.at })}>${sec.title}</button></li>`)}</ol>
      </div>`)}
      <p class="ja-muted ja-coach-small">Run <code>journeys tutorial --fresh</code> to start over from an empty project.</p>
    </div>` : html`<div class="ja-coach-body" ref=${body}>
      ${st.section ? html`<div class="ja-cap ja-coach-section">${st.section}</div>` : null}
      <div class="ja-coach-step">
        <span class="ja-coach-count">Step ${s + 1} of ${ch.steps.length}</span>
        ${KIND_LABEL[kind] ? html`<span class=${`ja-coach-kind is-${kind}`}>${KIND_LABEL[kind]}</span>` : null}
      </div>
      <h2 class="ja-coach-h">${valueOf(st.title, ctx)}</h2>
      ${!ready ? html`<div class="ja-coach-ready">
        <${Text} text=${ch.readyText || "This chapter starts from a model of its own."} />
        <button type="button" class="ja-btn ja-btn-primary" disabled=${!!busy} onClick=${() => loadFixture(ch.fixture)}>${busy || ch.readyButton || "Load the starting point"}</button>
      </div>` : null}
      <div class="ja-coach-text"><${Text} text=${valueOf(st.text, ctx)} /></div>
      ${(kind === "quiz" || kind === "predict") && ready ? html`<${Quiz} step=${st} ctx=${ctx} picked=${picks[st.id]} onPick=${(i) => setPicks({ ...picks, [st.id]: i })} />` : null}
      ${acts && ready ? html`<div class=${`ja-coach-task${ok ? " is-ok" : ""}${recent && !ok ? " is-nudged" : ""}`} role="status">
        <span class="ja-coach-mark" aria-hidden="true">${ok ? "✓" : "○"}</span>
        <span>${ok ? `${valueOf(st.success, ctx) || "Done."} Press Next to go on.` : valueOf(st.waiting, ctx) || "Do this in the explorer. Next unlocks when it is done."}</span>
      </div>` : null}
      ${recent && !ok && ready ? html`<p class="ja-coach-small ja-muted">Not now: this step is about <strong>${valueOf(st.title, ctx)}</strong>. Follow the panel, or press <strong>Hide</strong> to use the explorer freely.</p>` : null}
      ${acts && ok && st.after ? html`<div class="ja-coach-after"><${Text} text=${valueOf(st.after, ctx)} /></div>` : null}
      ${!ok && st.values && ready ? html`<div class="ja-coach-hints">
        ${showValues ? html`<div class="ja-coach-hint"><span class="ja-cap">The values</span><${Text} text=${valueOf(st.values, ctx)} /></div>`
          : html`<button type="button" class="ja-btn ja-btn-quiet" onClick=${() => setShowValues(true)}>Show the values</button>`}
      </div>` : null}
      ${!ok && hints.length && ready ? html`<div class="ja-coach-hints">
        ${hints.slice(0, hint).map((h, i) => html`<div class="ja-coach-hint" key=${i}><span class="ja-cap">Hint ${i + 1}</span><${Text} text=${h} /></div>`)}
        ${hint < hints.length ? html`<button type="button" class="ja-btn ja-btn-quiet" onClick=${() => setHint(hint + 1)}>${hint ? "Another hint" : "Show a hint"}</button>` : null}
      </div>` : null}
      ${(acts || kind === "quiz") && ready ? html`<div class="ja-coach-tools">
        ${!ok && st.doIt ? html`<button type="button" class="ja-btn ja-btn-claude" disabled=${!!busy} onClick=${doIt}>${busy === "Doing it…" ? busy : "Do this step for me"}</button>` : null}
        <button type="button" class="ja-btn ja-btn-quiet" disabled=${!!busy} onClick=${resetStep} title="Put everything back as it was when this step started">${busy === "Resetting…" ? busy : "Reset this step"}</button>
      </div>` : null}
      ${busy && !["Doing it…", "Resetting…"].includes(busy) ? html`<p class="ja-coach-small ja-muted" role="status">${busy}</p>` : null}
      ${error ? html`<p class="ja-coach-bad" role="alert">${error}</p>` : null}
    </div>`}
    ${menu ? null : html`<div class="ja-coach-foot">
      <button type="button" class="ja-btn ja-btn-quiet" onClick=${back} disabled=${(c === 0 && s === 0) || !!busy} title="The previous step, done">Back</button>
      <span class="ja-coach-gap"></span>
      <button type="button" class="ja-btn ja-btn-primary" onClick=${next} disabled=${!ok || !ready || !!busy}
        title=${ok ? "" : kind === "quiz" ? "Pick the right answer first" : "Do the step first"}>${move(CHAPTERS, c, s, 1) ? (s + 1 === ch.steps.length ? "Next chapter" : "Next") : "Finish"}</button>
    </div>`}
  </aside>`;
}

/** The sections of a chapter: the first step of each run of steps with the same section. */
function sections(ch) {
  const out = [];
  ch.steps.forEach((st, i) => { if (st.section && (!out.length || out[out.length - 1].title !== st.section)) out.push({ title: st.section, at: i }); });
  return out;
}
