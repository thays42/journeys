// The stage and its player, moved from the old explorer: the device frame, preview iframes driven by the
// screen-client.js protocol, beats through src/beats.js, the tick loop, the on-screen keyboard and tap marks.
// Plain DOM, mounted from a Preact component (walkthrough.js): createPlayer(el, options).
//
// A step here is { id, n, action, response, actorLabel, surface, screen, screenState, ends, beats, state, highlight,
// ext, include }. The preview gets { type: "journeys:step", useCase, journey, step, stepId, screen, screenState, state,
// ext, fixtures, start, chrome } on every change (spec: "Previews and screen states"); its { type: "journeys:states" }
// answer to the first message says which states it draws.
import { compile } from "../beats.js";

// How long a step stays up after its beats, at 1× (as the old explorer): beats end, then a short pause; a step with
// no beats stays long enough to read.
export const DWELL = { beats: 300, still: 1500 };
export function dwellFor(s) {
  const beats = s && Array.isArray(s.beats) ? s.beats : [];
  if (!beats.length) return DWELL.still;
  const last = beats[beats.length - 1];
  return last && typeof last === "object" && "hold" in last ? 0 : DWELL.beats;
}

// A preview page that replaces another is shown when it reports its first anchors; one that reports none is shown
// this long after it loads, and any page this long after it was asked for.
const SWAP_AFTER_LOAD = 150, SWAP_MAX = 2500;
const KB_H = 300;
const ENDS_HOLD = 700;   // a step without beats that leaves the viewer elsewhere shows where it acts, then where it ends
export const DEFAULT_VIEWPORT = { width: 390, height: 844 };

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const escHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (ms) => (ms / 1000).toFixed(1) + " s";

/** States each preview page (by URL, without its hash) says it draws. */
const drawn = new Map();
/** The states the preview of screen draws, as it answered (null until it has). */
export function statesDrawn(screens, baseUrl, screen) {
  const d = isObj(screens) ? screens[screen] : null;
  if (!d || !d.preview) return null;
  try { return drawn.get(new URL(d.preview, baseUrl).href.split("#")[0]) || null; } catch { return null; }
}

/**
 * createPlayer(el, { steps, screens, surfaces, baseUrl, extras: { useCase, fixtures, start }, surface, reducedMotion,
 *   onStep(index), onStates(screen, states), onChange({ playing, index }) })
 * → { setSteps(steps, index), go(index), play(), pause(), toggle(), destroy(), index, playing }.
 * play() plays the steps from the current one to the last; go(i) shows step i and plays its beats once.
 */
export function createPlayer(el, opts = {}) {
  const O = { screens: {}, surfaces: {}, extras: {}, ...opts };
  const reduced = O.reducedMotion ?? (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const P = { steps: O.steps || [], i: 0, key: null, tl: null, t: 0, playing: false, run: false, speed: 1, endAt: 0, raf: 0, last: 0, sent: null };
  const stage = { device: null, vpKey: null, iframe: null, src: null, scale: 1, anchors: {}, pending: null, error: null, shown: null, shownState: null, hl: null };

  el.innerHTML = `<div class="ja-stage" data-motion="${reduced ? "reduced" : "full"}">
    <div class="ja-stage-caption" aria-live="polite"></div>
    <div class="ja-device-slot"></div>
    <div class="ja-player"><div class="ja-player-bar"><div class="ja-segs" role="group" aria-label="Beats: click to seek"></div>
      <div class="ja-seg ja-speed" role="group" aria-label="Speed">${[0.5, 1, 2].map((v) => `<button type="button" class="ja-seg-btn" data-speed="${v}" aria-pressed="${v === 1}">${v}×</button>`).join("")}</div></div>
      <div class="ja-player-info"><span class="cur"></span><span class="time"></span></div></div>
  </div>`;
  const root = el.firstElementChild;
  const $cap = root.querySelector(".ja-stage-caption"), $slot = root.querySelector(".ja-device-slot");
  const $segs = root.querySelector(".ja-segs"), $info = root.querySelector(".ja-player-info");

  const cur = () => P.steps[P.i];
  const changed = () => O.onChange && O.onChange({ playing: P.run, index: P.i });
  const surfaceOf = (s) => (isObj(O.surfaces) && s && O.surfaces[s.surface]) || (isObj(O.surfaces) && O.surfaces[O.surface]) || {};
  const viewport = (s) => { const v = surfaceOf(s).viewport; return isObj(v) && v.width > 0 && v.height > 0 ? v : DEFAULT_VIEWPORT; };
  const screenDef = (name) => (name && isObj(O.screens) && isObj(O.screens[name]) ? O.screens[name] : null);
  const stateLabel = (screen, st) => {
    const states = (screenDef(screen) || {}).states || {};
    if (st == null) { const d = Object.entries(states).find(([, v]) => v && v.default); return d ? d[1].label || d[0] : null; }
    return (states[st] && states[st].label) || st;
  };
  const defaultState = (screen) => { const d = Object.entries((screenDef(screen) || {}).states || {}).find(([, v]) => v && v.default); return d ? d[0] : null; };

  /** The timeline of a step: its beats, or a short hold when it ends somewhere else. */
  function timeline(s) {
    if (!s) return compile([], {}, null);
    const beats = Array.isArray(s.beats) && s.beats.length ? s.beats
      : isObj(s.ends) && (s.ends.screen || s.ends.screenState) ? [{ hold: ENDS_HOLD, label: `Then ${s.ends.screen || s.screen}${s.ends.screenState ? ` · ${stateLabel(s.ends.screen || s.screen, s.ends.screenState)}` : ""}` }]
        : [];
    return compile(beats, isObj(s.state) ? s.state : {}, s.screen || null);
  }

  /** The screen and screen state on show at time t of step s: { screen, screenState }. */
  function shownAt(s, t) {
    const f = P.tl.at(t);
    const atEnd = isObj(s.ends) && P.tl.total > 0 && t >= P.tl.total;
    if (atEnd) {
      const sc = s.ends.screen || f.screen || s.screen;
      const st = "screenState" in s.ends ? s.ends.screenState : sc === s.screen ? s.screenState ?? null : null;
      return { f, screen: sc || null, screenState: st ?? null };
    }
    return { f, screen: f.screen || null, screenState: f.screen && f.screen === s.screen ? s.screenState ?? null : null };
  }

  function frameMsg(s, at) {
    const x = O.extras || {};
    const theme = surfaceOf(s).colorScheme === "dark" ? "dark" : "light";
    return { type: "journeys:step", useCase: x.useCase, journey: x.useCase, step: s.n, stepId: s.id, screen: at.screen, screenState: at.screenState,
      state: at.f.state, ext: isObj(s.ext) ? s.ext : {}, ...(x.fixtures ? { fixtures: x.fixtures } : {}), ...(x.start ? { start: x.start } : {}),
      chrome: { keyboard: stage.kbOn ? Math.round(KB_H * at.f.keyboard) : 0, theme } };
  }

  // ---- the device

  function buildDevice(s) {
    const vp = viewport(s), k = `${vp.width}x${vp.height}`;
    if (stage.device && stage.vpKey === k) return;
    clearTimeout(stage.swapTimer);
    $slot.innerHTML = `<div class="ja-device ${vp.width < 600 ? "is-round" : "is-flat"}"><div class="ja-layer"></div>
      <div class="ja-chrome"><div class="ja-kb"></div><div class="ja-press"></div><div class="ja-tap"></div></div><div class="ja-overlay"></div></div>`;
    stage.device = $slot.firstElementChild;
    stage.vpKey = k; stage.iframe = null; stage.src = null; stage.pending = null; stage.anchors = {};
    stage.kbOn = vp.width < 600;
    const kb = stage.device.querySelector(".ja-kb");
    const rows = ["qwertyuiop", "asdfghjkl", "⇧zxcvbnm⌫", "␣"];
    kb.innerHTML = `<div class="sugg"><span>the</span><span>and</span><span>I</span></div>` + rows.map((r) => `<div class="row">${[...r].map((c) => c === "␣"
      ? `<span class="k mod">123</span><span class="k" data-k=" " style="flex:1">space</span><span class="k mod" style="width:88px">return</span>`
      : `<span class="k ${"⇧⌫".includes(c) ? "mod" : ""}" data-k="${c}">${c}</span>`).join("")}</div>`).join("");
    Object.assign(kb.style, { height: KB_H + "px", width: vp.width + "px" });
  }

  /** What the stage shows for screen name sc: "preview", "external", "missing" (no preview), "unknown", "none", "include". */
  function kindOf(s, sc) {
    if (s.include && !sc) return "include";
    if (!sc) return "none";
    const d = screenDef(sc);
    if (!d) return "unknown";
    if (d.preview) return "preview";
    if (d.external) return "external";
    return "missing";
  }

  function renderStage() {
    const s = cur();
    buildDevice(s);
    const layer = stage.device.querySelector(".ja-layer"), overlay = stage.device.querySelector(".ja-overlay");
    if (!s) { layer.innerHTML = ""; overlay.innerHTML = ""; stage.iframe = null; stage.src = null; stage.shown = null; caption(); layout(); return; }
    const at = shownAt(s, P.t), sc = at.screen, kind = kindOf(s, sc);
    stage.shown = sc; stage.shownState = at.screenState;
    if (kind === "preview") {
      const url = new URL(screenDef(sc).preview, O.baseUrl || location.href);
      const bare = url.href.split("#")[0];
      url.hash = "je=" + encodeURIComponent(JSON.stringify(frameMsg(s, at)));
      if (stage.src !== bare || !stage.iframe || !stage.iframe.isConnected) {
        // A different page: what is on show stays until the new one has rendered (no blank flash).
        const old = [...layer.children];
        const fr = document.createElement("iframe");
        const vp = viewport(s);
        fr.width = vp.width; fr.height = vp.height;
        if (old.length) fr.className = "is-pending";
        layer.append(fr);
        stage.iframe = fr; stage.anchors = {}; stage.error = null;
        clearTimeout(stage.swapTimer);
        stage.pending = old.length ? fr : null;
        stage.reveal = () => {
          if (stage.pending !== fr) return;
          clearTimeout(stage.swapTimer);
          stage.pending = null;
          old.forEach((x) => x.remove());
          fr.classList.remove("is-pending");
          P.last = 0;
        };
        if (stage.pending) stage.swapTimer = setTimeout(stage.reveal, SWAP_MAX);
        fr.addEventListener("load", () => {
          if (stage.iframe !== fr) return;
          P.sent = null; draw();
          if (stage.pending === fr) { clearTimeout(stage.swapTimer); stage.swapTimer = setTimeout(stage.reveal, SWAP_AFTER_LOAD); }
        });
        fr.src = url.href;
        stage.src = bare;
      }
      stage.iframe.title = `${sc} preview`;
      P.sent = null;
    } else {
      clearTimeout(stage.swapTimer);
      stage.src = null; stage.iframe = null; stage.anchors = {}; stage.pending = null; stage.error = null;
      const st = stateLabel(sc, at.screenState);
      layer.innerHTML = {
        missing: `<div class="ja-card is-gap"><span class="ja-cap">Missing screen</span><span class="title">${escHtml(sc)}</span>${st ? `<span>${escHtml(st)}</span>` : ""}<span class="ja-muted">No preview yet. Add one in this screen's Settings to see it here.</span></div>`,
        unknown: `<div class="ja-card is-gap"><span class="ja-cap">Missing screen</span><span class="title">${escHtml(sc)}</span><span class="ja-muted">Not in project.json.</span></div>`,
        external: `<div class="ja-card"><span class="ja-cap">External screen</span><span class="title">${escHtml(sc)}</span><span class="ja-muted">A page the product does not own.</span></div>`,
        include: `<div class="ja-card"><span class="ja-cap">Includes</span><span class="title">${escHtml(s.include)}</span><span class="ja-muted">The steps of that use case happen here.</span></div>`,
        none: `<div class="ja-card"><span class="ja-cap">No screen named</span><span class="ja-card-text">${escHtml(s.action || s.response)}</span></div>`,
      }[kind] || "";
    }
    const hl = isObj(s.highlight) && (!s.screen || sc === s.screen) ? s.highlight : null;
    overlay.innerHTML = (hl ? `<div class="ja-hl" data-hl><span>${escHtml(hl.text)}</span></div>` : "") + `<div class="ja-stage-err" role="alert" hidden></div>`;
    stage.hl = hl;
    showError();
    caption();
    layout();
  }

  /** Over the device: the screen and state on show, and a state the preview says it does not draw. */
  function caption() {
    const sc = stage.shown;
    if (!sc) { $cap.innerHTML = ""; return; }
    const st = stage.shownState, label = stateLabel(sc, st);
    const states = statesDrawn(O.screens, O.baseUrl || location.href, sc);
    const key = st ?? defaultState(sc);
    const notDrawn = states && key && !states.includes(key);
    $cap.innerHTML = `<span class="ja-stage-screen">${escHtml(sc)}</span>${label ? `<span class="ja-muted"> · ${escHtml(label)}</span>` : ""}`
      + (notDrawn ? `<span class="ja-chip ja-tone-stale ja-not-drawn">Not drawn by the preview: ${escHtml(label || key)}</span>` : "");
  }

  function showError() {
    const x = stage.device && stage.device.querySelector(".ja-stage-err");
    if (!x) return;
    x.hidden = !stage.error;
    x.innerHTML = stage.error ? `<span class="ja-cap">Preview error</span><span class="title">${escHtml(stage.shown || "This screen")} failed to render</span><code>${escHtml(stage.error)}</code><span class="ja-muted">The preview page's console has the stack.</span>` : "";
  }

  function layout() {
    if (!stage.device) return;
    const vp = viewport(cur());
    const r = $slot.getBoundingClientRect();
    const sc = r.width && r.height ? Math.max(0.2, Math.min(1, r.width / vp.width, r.height / vp.height)) : 0.6;
    stage.scale = sc;
    stage.device.style.width = Math.round(vp.width * sc) + "px";
    stage.device.style.height = Math.round(vp.height * sc) + "px";
    stage.device.querySelectorAll(".ja-chrome, .ja-overlay").forEach((x) => Object.assign(x.style, { width: vp.width + "px", height: vp.height + "px", transform: `scale(${sc})` }));
    stage.device.querySelectorAll(".ja-layer iframe").forEach((x) => { x.style.transform = `scale(${sc})`; });
    const hl = stage.device.querySelector("[data-hl]");
    if (hl && stage.hl) Object.assign(hl.style, { left: stage.hl.x + "px", top: stage.hl.y + "px", width: stage.hl.w + "px", height: stage.hl.h + "px" });
    draw();
  }

  const anchorRect = (target) => {
    if (target && typeof target === "object") return [target.x - 22, target.y - 22, 44, 44];
    const d = screenDef(stage.shown);
    const r = (stage.anchors && stage.anchors[target]) || (d && isObj(d.anchors) && d.anchors[target]);
    if (r) return r;
    const vp = viewport(cur());
    return [vp.width / 2 - 50, vp.height / 2 - 22, 100, 44];
  };

  // ---- one frame

  function draw() {
    const s = cur();
    if (!s || !stage.device || !P.tl) { segs(); return; }
    const at = shownAt(s, P.t), f = at.f;
    if ((at.screen || null) !== (stage.shown || null)) { renderStage(); return; }
    if ((at.screenState ?? null) !== (stage.shownState ?? null)) { stage.shownState = at.screenState; caption(); if (!stage.iframe) { renderStage(); return; } }
    if (stage.iframe && stage.iframe.contentWindow) {
      const msg = frameMsg(s, at), k = JSON.stringify(msg);
      if (k !== P.sent) { P.sent = k; stage.iframe.contentWindow.postMessage(msg, "*"); }
    }
    const vp = viewport(s);
    const kb = stage.device.querySelector(".ja-kb");
    kb.style.display = stage.kbOn && f.keyboard > 0 ? "flex" : "none";
    kb.style.top = (vp.height - KB_H * f.keyboard) + "px";
    kb.querySelectorAll("[data-k]").forEach((x) => x.classList.toggle("on", !!f.key && x.dataset.k === f.key));
    const press = stage.device.querySelector(".ja-press"), tap = stage.device.querySelector(".ja-tap");
    if (f.tap && !reduced) {
      const [x, y, w, h] = anchorRect(f.tap.target), p = f.tap.p;
      Object.assign(press.style, { display: "block", left: x + "px", top: y + "px", width: w + "px", height: h + "px", opacity: p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55), transform: `scale(${p < 0.3 ? 0.97 : 1})` });
      Object.assign(tap.style, { display: "block", left: x + w / 2 - 24 + "px", top: y + h / 2 - 24 + "px", opacity: 0.9 * (1 - p), transform: `scale(${0.55 + 0.7 * p})` });
    } else { press.style.display = "none"; tap.style.display = "none"; }
    // Steps without beats fade in, unless motion is reduced.
    const layer = stage.device.querySelector(".ja-layer");
    if (reduced || P.tl.segments.length) { layer.style.opacity = ""; layer.style.transform = ""; }
    else { const e = Math.min(1, P.t / 260); layer.style.opacity = String(e); layer.style.transform = e < 1 ? `translateY(${Math.round((1 - e) * 12)}px)` : ""; }
    segs();
  }

  function segs() {
    const tl = P.tl;
    const live = tl ? tl.segments.filter((g) => g.d > 0) : [];
    const want = live.map((g) => g.i).join(",");
    if ($segs.dataset.k !== want) {
      $segs.dataset.k = want;
      $segs.innerHTML = live.length
        ? live.map((g) => `<span class="ja-beat" data-seg="${g.i}" style="flex:${g.d} 1 0" title="${g.i + 1}. ${escHtml(g.label)}"><span class="fill"></span></span>`).join("")
        : `<span class="ja-beat" style="flex:1"><span class="fill"></span></span>`;
    }
    if (!tl) return;
    if (live.length) $segs.querySelectorAll("[data-seg]").forEach((x) => {
      const g = tl.segments[+x.dataset.seg];
      const fill = P.t >= g.start + g.d ? 1 : P.t <= g.start ? 0 : (P.t - g.start) / g.d;
      x.firstElementChild.style.width = Math.round(fill * 100) + "%";
      x.classList.toggle("is-cur", g.i === tl.at(P.t).beat);
    });
    else $segs.firstElementChild.firstElementChild.style.width = (reduced || P.t >= 260 ? 100 : Math.round((P.t / 260) * 100)) + "%";
    const g = tl.segments[tl.at(P.t).beat];
    $info.querySelector(".cur").textContent = g ? `${g.i + 1}. ${g.label}` : "";
    $info.querySelector(".time").textContent = tl.segments.length ? `${fmt(P.t)} / ${fmt(tl.total)}` : "";
  }

  // ---- the clock

  function tick(now) {
    P.raf = 0;
    if (!P.tl) return;
    const dt = P.last ? Math.min(100, now - P.last) : 0;
    P.last = now;
    // The clock waits while the next page loads behind the one on show.
    if (P.playing && !stage.pending) {
      // A step without beats still runs 260 ms, the time its screen takes to fade in.
      const end = P.tl.total || 260;
      P.t = Math.min(end, P.t + dt * P.speed);
      if (P.t >= end) {
        if (!P.run) P.playing = false;
        else {
          if (!P.endAt) P.endAt = now + (reduced ? DWELL.still : dwellFor(cur())) / P.speed;
          if (now >= P.endAt) {
            if (P.i < P.steps.length - 1) { show(P.i + 1, true); if (O.onStep) O.onStep(P.i); changed(); return; }
            P.run = false; P.playing = false; changed();
          }
        }
      }
    }
    draw();
    if (P.playing) P.raf = requestAnimationFrame(tick);
  }
  const loop = () => { if (!P.raf) { P.last = 0; P.raf = requestAnimationFrame(tick); } };

  /**
   * Show step i. While running (Play or Space) it plays from its start; otherwise (or with motion reduced) it shows
   * its last frame at once, so opening a walkthrough or picking a step does not start an animation.
   */
  function show(i, keepRun = false) {
    P.i = Math.max(0, Math.min(i, P.steps.length - 1));
    const s = cur();
    P.key = s ? JSON.stringify(s) : null;
    P.tl = timeline(s);
    if (!keepRun) P.run = false;
    P.still = !P.run;
    P.t = reduced || P.still ? P.tl.total : 0;
    P.endAt = 0; P.sent = null;
    P.playing = Boolean(s);
    renderStage();
    loop();
  }

  // Messages from the preview: anchors after each render, render errors, the states it draws.
  const onMessage = (e) => {
    if (!stage.iframe || e.source !== stage.iframe.contentWindow || !isObj(e.data)) return;
    if (e.data.type === "journeys:anchors" && isObj(e.data.anchors)) {
      stage.anchors = e.data.anchors;
      if (stage.error) { stage.error = null; showError(); }
      if (stage.pending) stage.reveal();
    } else if (e.data.type === "journeys:error") {
      stage.error = String(e.data.message || "The page threw while rendering.");
      showError();
      if (stage.pending) stage.reveal();
    } else if (e.data.type === "journeys:states" && Array.isArray(e.data.states)) {
      drawn.set(stage.src, e.data.states.map(String));
      if (O.onStates) O.onStates(stage.shown, e.data.states.map(String));
      caption();
    }
  };
  addEventListener("message", onMessage);

  // A preview may focus one of its own fields (an open form, a search box). Focus then sits in the iframe and the
  // walkthrough keys (Space, arrows) go to the preview. Take focus back unless the person clicked into the preview.
  let over = false, mine = null;
  const onOver = (e) => { over = Boolean(e.target.closest && e.target.closest(".ja-device")); };
  const onFocusIn = (e) => { if (e.target !== stage.iframe) mine = e.target; };
  const onBlur = () => setTimeout(() => {
    if (over || !stage.iframe || document.activeElement !== stage.iframe) return;
    stage.iframe.blur();
    if (mine && mine.isConnected && typeof mine.focus === "function") mine.focus({ preventScroll: true });
    else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  });
  addEventListener("pointerover", onOver);
  addEventListener("focusin", onFocusIn);
  addEventListener("blur", onBlur);

  const seekAt = (e) => {
    const x = e.target.closest(".ja-beat[data-seg]");
    if (!x || !P.tl) return;
    const g = P.tl.segments[+x.dataset.seg], r = x.getBoundingClientRect();
    P.playing = false; P.run = false; P.endAt = 0; P.still = false;
    P.t = Math.max(0, Math.min(P.tl.total, g.start + g.d * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))));
    draw(); changed();
  };
  $segs.addEventListener("pointerdown", seekAt);
  root.querySelector(".ja-speed").addEventListener("click", (e) => {
    const b = e.target.closest("[data-speed]");
    if (!b) return;
    P.speed = Number(b.dataset.speed);
    root.querySelectorAll("[data-speed]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  });
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => layout()) : null;
  if (ro) ro.observe($slot);

  const api = {
    get index() { return P.i; },
    get playing() { return P.run; },
    /** New steps (a live update, another scenario, another viewer); a step whose content is unchanged keeps playing. */
    setSteps(steps, index = P.i) {
      P.steps = steps || [];
      const i = Math.max(0, Math.min(index, P.steps.length - 1));
      const s = P.steps[i];
      if (i === P.i && s && JSON.stringify(s) === P.key) return;
      show(i, P.run);
      changed();
    },
    go(i) { if (i === P.i && P.key && cur() && JSON.stringify(cur()) === P.key) return; show(i); changed(); },
    play() {
      if (!P.steps.length) return;
      P.run = true;
      // A step shown still plays from its own start.
      if (P.still) { P.still = false; P.t = 0; P.endAt = 0; P.sent = null; P.playing = true; loop(); }
      else if (P.i >= P.steps.length - 1 && P.t >= P.tl.total) show(0, true);
      else { if (P.t >= P.tl.total) P.endAt = 0; P.playing = true; loop(); }
      changed();
    },
    pause() { P.run = false; P.playing = false; draw(); changed(); },
    toggle() { if (P.run) api.pause(); else api.play(); },
    destroy() {
      cancelAnimationFrame(P.raf); P.raf = 0; P.tl = null;
      clearTimeout(stage.swapTimer);
      removeEventListener("message", onMessage);
      removeEventListener("pointerover", onOver);
      removeEventListener("focusin", onFocusIn);
      removeEventListener("blur", onBlur);
      if (ro) ro.disconnect();
      el.innerHTML = "";
    },
  };
  show(0);
  return api;
}
