// Journey explorer UI. Plain DOM, no dependencies.
// mount(rootEl, { data, baseUrl }) renders a journeys document into rootEl.

import { validate, buildModel, screenUsers } from "./model.js";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function mount(root, { data, baseUrl = location.href } = {}) {
  const check = validate(data);
  if (check.errors.length) {
    root.innerHTML = `<div class="je"><div style="padding:24px;max-width:800px"><h1 style="font-size:20px">Journeys file has errors</h1>
      <ul>${check.errors.map((e) => `<li><code>${esc(e)}</code></li>`).join("")}</ul></div></div>`;
    return { model: null, errors: check.errors };
  }
  if (check.warnings.length) console.info("[journey-explorer] warnings:\n" + check.warnings.join("\n"));

  const M = buildModel(data);
  const D = data;
  const S = { view: "home", id: null, tab: "def", step: 0, q: "", group: "all", gapsOnly: false, pal: false, palQ: "", palI: 0 };
  let walkKey = null, stage = null, ro = null;

  root.innerHTML = `<div class="je" tabindex="-1"><header class="je-header"></header><div class="je-body"></div><div class="je-pal-slot"></div></div>`;
  const app = root.firstElementChild;
  const $head = app.querySelector(".je-header"), $body = app.querySelector(".je-body"), $pal = app.querySelector(".je-pal-slot");

  // ---------- derived helpers ----------
  const filtered = () => {
    const q = S.q.trim().toLowerCase();
    return M.journeys.filter((j) => (S.group === "all" || j.group === S.group) && (!S.gapsOnly || j.gaps > 0)
      && (!q || `${j.id} ${j.title} ${j.groupLabel} ${j.trigger} ${j.outcome}`.toLowerCase().includes(q)));
  };
  const cur = () => M.byId[S.id];
  const frameSteps = (j, frame) => j.steps.filter((s) => s.frames.includes(frame));
  const surfaceText = (s) => s.surface === null ? "background" : s.surface === undefined ? "surface not stated" : s.surfaces.map((x) => D.surfaces[x].label).join(" + ");
  const screenChip = (s) => {
    switch (s.kind) {
      case "gap": return `<span class="je-chip gap">Missing: ${esc(s.screen.name)}</span>`;
      case "preview": return `<span class="je-chip preview">${esc(s.screen.name)}</span>`;
      case "built": return `<span class="je-chip">${esc(s.screen.name)}</span>`;
      case "background": return `<span class="je-chip">No screen needed</span>`;
      case "unnamed": return `<span class="je-chip">No screen named</span>`;
      default: return `<span class="je-chip">Surface not stated</span>`;
    }
  };
  const freqText = (f) => cap(f.cadence) + (f.note ? `, ${f.note}` : "") + (f.estimated ? " (estimate)" : "");
  const statusText = (j) => cap(j.status) + (j.statusNote ? `, ${j.statusNote}` : "") + (j.origin === "proposal" ? ". From a confirmed proposal" : j.origin === "added" ? ". Added after the interview" : "");
  const groupsText = (j) => j.groupLabel + (j.touches && j.touches.length ? `. Touches ${j.touches.map((t) => (M.groups.find((g) => g.id === t) || { label: t }).label).join(", ")}` : "");
  const jMeta = (j) => [cap(j.status), cap(j.frequency.cadence), j.surfacesUsed.map((x) => D.surfaces[x].label).join(", ") || "background"].join(" · ");
  const gapChip = (j) => j.gaps ? `<span class="je-chip gap">${plural(j.gaps, "gap")}</span>` : j.walkable ? `<span class="je-chip preview">Walkable</span>` : "";

  // ---------- routing ----------
  // Hash: #/ (home), #/<journey id> (definition), #/<journey id>/<frame>/<step number in the journey>
  const toHash = () => {
    if (S.view === "home") return "#/";
    if (S.tab === "def") return `#/${S.id}`;
    const fs = frameSteps(cur(), S.tab);
    return `#/${S.id}/${S.tab}/${fs.length ? fs[Math.min(S.step, fs.length - 1)].n : 1}`;
  };
  const fromHash = () => {
    const parts = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);
    if (parts[0] && M.byId[parts[0]]) {
      const j = M.byId[parts[0]];
      S.view = "journey"; S.id = j.id;
      S.tab = parts[1] && j.frames.includes(parts[1]) ? parts[1] : "def";
      const n = parseInt(parts[2], 10) || 1;
      const fs = S.tab === "def" ? [] : frameSteps(j, S.tab);
      const k = fs.findIndex((x) => x.n >= n);
      S.step = k < 0 ? Math.max(0, fs.length - 1) : k;
    } else S.view = "home";
  };
  const set = (patch) => {
    Object.assign(S, patch);
    const h = toHash();
    if (location.hash !== h) history.replaceState(null, "", h);
    render();
  };
  const openJourney = (id, tab) => {
    const j = M.byId[id];
    const t = tab && (tab === "def" || j.frames.includes(tab)) ? tab : (S.view === "journey" && j.frames.includes(S.tab) ? S.tab : "def");
    S.pal = false;
    Object.assign(S, { view: "journey", id, tab: t, step: 0 });
    history.pushState(null, "", toHash());
    render();
  };
  const goHome = () => { history.pushState(null, "", "#/"); set({ view: "home" }); };
  const stepJourney = (d) => {
    const list = filtered().length ? filtered() : M.journeys;
    let k = list.findIndex((j) => j.id === S.id);
    k = (k + d + list.length) % list.length;
    openJourney(list[k].id, S.tab);
  };

  // ---------- render ----------
  function render() {
    renderHeader();
    if (S.view === "home") { walkKey = null; renderHome(); }
    else if (S.tab === "def") { walkKey = null; renderDef(); }
    else renderWalk();
    renderPal();
  }

  function renderHeader() {
    const j = cur();
    let crumbs = `<button data-act="home" class="project">${esc(D.project.name)}</button><span class="sep">›</span><button data-act="home" ${S.view === "home" ? 'aria-current="page"' : ""}>Journeys</button>`;
    let right = "";
    if (S.view === "journey" && j) {
      crumbs += `<span class="sep je-hide-narrow">›</span><button class="je-hide-narrow" data-act="group" data-group="${esc(j.group)}">${esc(j.groupLabel)}</button><span class="sep">›</span><button aria-current="page" data-act="noop">${esc(j.title)}</button>`;
      const tabs = [["def", "Definition"], ...j.frames.map((f) => [f, D.surfaces[f].label])];
      right = `<div class="je-seg" role="group" aria-label="View">${tabs.map(([id, label], k) => `<button data-act="tab" data-tab="${id}" aria-pressed="${S.tab === id}" title="${label} (${k + 1})">${esc(label)}</button>`).join("")}</div>
        <button class="je-btn" data-act="prevJ" title="Previous journey ( [ )">Previous</button><button class="je-btn" data-act="nextJ" title="Next journey ( ] )">Next</button>`;
    }
    $head.innerHTML = `<nav class="je-crumbs" aria-label="Breadcrumb">${crumbs}</nav>${right}<button class="je-btn primary" data-act="pal" title="Open a journey (Ctrl or Cmd + K)">Open <span style="opacity:.7;font-size:12px;padding-left:4px">⌘K</span></button>`;
  }

  function renderHome() {
    const list = filtered();
    const groups = M.groups.filter((g) => list.some((j) => j.group === g.id));
    const st = M.stats;
    const showGroupSelect = M.groups.length > 1;
    $body.innerHTML = `<div class="je-home">
      <div class="list">
        <div class="je-filters">
          <input type="search" data-in="q" placeholder="Filter by name, id, trigger or outcome" value="${esc(S.q)}" aria-label="Filter journeys">
          ${showGroupSelect ? `<select data-in="group" aria-label="Group"><option value="all">All ${esc(groupWord())}</option>${M.groups.map((g) => `<option value="${esc(g.id)}" ${S.group === g.id ? "selected" : ""}>${esc(g.label)}</option>`).join("")}</select>` : ""}
          <button class="je-btn" data-act="gaps" aria-pressed="${S.gapsOnly}">Gaps only</button>
        </div>
        ${groups.map((g) => {
          const rows = list.filter((j) => j.group === g.id), ng = rows.filter((j) => j.gaps).length;
          return `<section class="je-group"><div class="je-group-head"><h2>${esc(g.label)}</h2><span class="je-muted" style="font-size:12px">${plural(rows.length, "journey")}${ng ? ` · ${ng} with gaps` : ""}</span></div>
            ${rows.map((j) => `<button class="je-row" data-act="open" data-id="${esc(j.id)}"><span class="num">${esc(j.id.replace(/^j-/, ""))}</span><span class="main"><span>${esc(j.title)}</span><span class="meta">${esc(jMeta(j))}</span></span>${gapChip(j)}</button>`).join("")}</section>`;
        }).join("") || `<p class="je-muted">No journeys match.</p>`}
      </div>
      <aside class="side">
        <div>
          <p class="je-kicker" style="padding-bottom:8px">${esc(D.project.name)}${D.project.subject ? ` · ${esc(D.project.subject)}` : ""}</p>
          <div class="je-stats">
            <div class="je-stat"><b>${st.total}</b><span>journeys</span></div>
            <div class="je-stat"><b>${st.exists}</b><span>exist today</span></div>
            <div class="je-stat"><b>${st.wanted}</b><span>wanted</span></div>
            <div class="je-stat"><b>${st.withGaps}</b><span>with gaps</span></div>
            <div class="je-stat"><b>${st.gapSteps}</b><span>gap steps</span></div>
            <div class="je-stat"><b>${st.walkable}</b><span>walkable</span></div>
          </div>
        </div>
        <div>
          <h2 class="je-kicker">Screens to build</h2>
          <p class="je-muted" style="font-size:12px;margin:4px 0 6px">Ranked by how often the journeys that need them happen.</p>
          <ol class="je-build">${M.toBuild.map((t) => `<li><b>${esc(t.name)}</b><span>${plural(t.journeys.length, "journey")}, ${plural(t.steps, "step")}${t.surface && D.surfaces[t.surface] ? ` · ${esc(D.surfaces[t.surface].label)}` : ""}</span>
            <span>${t.journeys.map((id) => `<button class="je-linkish" data-act="open" data-id="${esc(id)}">${esc(id.replace(/^j-/, ""))}</button>`).join(" ")}</span></li>`).join("") || `<li><span>No missing screens.</span></li>`}</ol>
        </div>
      </aside></div>`;
  }
  const groupWord = () => "groups";

  function fieldsDl(j) {
    return `<dl class="je-dl">
      <dt>Status</dt><dd>${esc(statusText(j))}</dd>
      <dt>${M.groups.length > 1 ? "Group" : "Id"}</dt><dd>${M.groups.length > 1 ? esc(groupsText(j)) : esc(j.id)}</dd>
      <dt>Trigger</dt><dd>${esc(j.trigger)}</dd>
      <dt>Outcome</dt><dd>${esc(j.outcome)}</dd>
      <dt>Frequency</dt><dd>${esc(freqText(j.frequency))}</dd>
      <dt>Surfaces</dt><dd>${esc(j.surfacesUsed.map((x) => D.surfaces[x].label).join(", ") || "Background only")}</dd>
      ${j.evidence ? `<dt>Evidence</dt><dd class="je-muted">${esc(j.evidence)}</dd>` : ""}
    </dl>`;
  }

  function renderDef() {
    const j = cur();
    $body.innerHTML = `<div class="je-def">
      <div class="fields"><p class="je-kicker">${esc(j.id)}</p><h1>${esc(j.title)}</h1>${fieldsDl(j)}</div>
      <section class="steps"><h2 class="je-kicker" style="padding-bottom:6px">Steps · ${j.steps.length}</h2>
        ${j.steps.map((s) => {
          const f = s.frames[0];
          const inner = `<span class="n">${s.n}</span><span class="body"><span><span class="actor">${esc(s.actorLabel)} · </span>${esc(s.action)}</span>
            <span class="chips"><span class="je-chip">${esc(surfaceText(s))}</span>${screenChip(s)}${s.highlight ? `<span class="je-chip hl">Review callout</span>` : ""}</span>
            ${s.note ? `<span class="je-muted" style="font-size:13px">${esc(s.note)}</span>` : ""}</span>`;
          return f ? `<button class="je-step je-row" style="align-items:flex-start" data-act="walk" data-frame="${f}" data-n="${frameSteps(j, f).indexOf(s)}">${inner}</button>` : `<div class="je-step">${inner}</div>`;
        }).join("")}
      </section></div>`;
  }

  function renderWalk() {
    const j = cur(), frame = S.tab, steps = frameSteps(j, frame);
    S.step = Math.max(0, Math.min(S.step, steps.length - 1));
    const key = j.id + "|" + frame;
    if (walkKey !== key) {
      walkKey = key;
      $body.innerHTML = `<div class="je-walk"><aside class="je-rail" aria-label="Steps"></aside><main class="je-stage"></main><aside class="je-detail" aria-label="Step detail"></aside></div>`;
      stage = { el: $body.querySelector(".je-stage"), device: null, iframe: null, src: null, scale: 1 };
      if (ro) ro.disconnect();
      ro = new ResizeObserver(() => layoutStage());
      ro.observe(stage.el);
    }
    const s = steps[S.step];
    $body.querySelector(".je-rail").innerHTML = `<h2 class="je-kicker" style="padding-bottom:6px">${esc(D.surfaces[frame].label)} steps · ${steps.length}</h2>` +
      steps.map((x, k) => `<button data-act="step" data-n="${k}" ${k === S.step ? 'aria-current="step"' : ""}><span class="n">${x.n}</span><span class="body"><span><span class="actor" style="font-weight:600;color:var(--je-muted)">${esc(x.actorLabel)} · </span>${esc(x.action)}</span><span>${screenChip(x)}</span></span></button>`).join("");
    const cur_ = $body.querySelector('.je-rail [aria-current="step"]');
    if (cur_) cur_.scrollIntoView({ block: "nearest" });
    $body.querySelector(".je-detail").innerHTML = s ? `
      <div style="display:flex;flex-direction:column;gap:6px">
        <span class="je-muted" style="font-size:12px">Step ${s.n} of ${j.steps.length} · ${esc(s.actorLabel)} · ${esc(surfaceText(s))}</span>
        <p class="action">${esc(s.action)}</p>
        <span>${screenChip(s)}</span>
        ${s.highlight ? `<p class="hltext">Review: ${esc(s.highlight.text)}</p>` : ""}
        ${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}
        <div class="nav"><button class="je-btn" data-act="prevS" title="Previous step (←)">← Step</button><button class="je-btn primary" data-act="nextS" title="Next step (→)">Step →</button></div>
      </div>
      <section><h2 class="je-kicker" style="padding-bottom:4px">Journey</h2>${fieldsDl(j)}</section>
      <p class="je-keys">Keys: ← → steps · [ ] journeys · 1–${j.frames.length + 1} views · ⌘K open · Esc back</p>` : `<p class="je-empty">No ${esc(D.surfaces[frame].label)} steps.</p>`;
    renderStage(s, frame, j);
  }

  function renderStage(s, frame, j) {
    const vp = D.surfaces[frame].viewport;
    const el = stage.el;
    if (!stage.device) {
      el.innerHTML = `<div class="je-device ${vp.width < 600 ? "round" : "flat"}"><div class="layer"></div><div class="overlay"></div></div>`;
      stage.device = el.firstElementChild;
    }
    const layer = stage.device.querySelector(".layer"), overlay = stage.device.querySelector(".overlay");
    if (!s) { layer.innerHTML = ""; overlay.innerHTML = ""; stage.src = null; stage.iframe = null; layoutStage(); return; }
    const msg = { type: "journey-explorer:step", journey: j.id, step: s.n, screen: s.screen && s.screen.name, state: s.state || {}, ext: s.ext || {} };
    if (s.kind === "preview") {
      const url = new URL(s.screen.preview, baseUrl);
      const bare = url.href.split("#")[0];
      url.hash = "je=" + encodeURIComponent(JSON.stringify(msg));
      if (stage.src !== bare || !stage.iframe) {
        layer.innerHTML = `<iframe title="${esc(s.screen.name)} preview" width="${vp.width}" height="${vp.height}"></iframe>`;
        stage.iframe = layer.firstElementChild;
        stage.iframe.addEventListener("load", () => stage.iframe && stage.iframe.contentWindow.postMessage(stage.msg, "*"));
        stage.iframe.src = url.href;
        stage.src = bare;
      } else {
        stage.iframe.contentWindow.postMessage(msg, "*");
      }
      stage.msg = msg;
    } else {
      stage.src = null; stage.iframe = null;
      const users = s.screen ? screenUsers(M, s.screen.name).length : 0;
      const card = {
        gap: `<div class="card gap"><span class="je-kicker">Missing screen</span><span class="title">${esc(s.screen && s.screen.name)}</span><span class="je-muted">${users > 1 ? `Needed by ${users} journeys.` : "Needed by this journey only."}</span></div>`,
        built: `<div class="card"><span class="je-kicker">Built screen, no preview linked</span><span class="title">${esc(s.screen && s.screen.name)}</span><span class="je-muted">Add a preview URL to this screen in the journeys file to render it here.</span></div>`,
        background: `<div class="card"><span class="je-kicker">No screen needed</span><span style="font-size:16px;line-height:22px">Runs in the background. ${esc(D.project.subject || "The user")} sees only the result.</span></div>`,
        unnamed: `<div class="card"><span class="je-kicker">No screen named</span><span style="font-size:16px;line-height:22px">This step happens on ${esc(surfaceText(s))} but names no screen.</span></div>`,
      }[s.kind] || "";
      layer.innerHTML = card;
    }
    overlay.innerHTML = s.highlight ? `<div class="je-hl" data-hl><span>${esc(s.highlight.text)}</span></div>` : "";
    stage.hl = s.highlight || null;
    layoutStage();
  }

  function layoutStage() {
    if (!stage || !stage.device) return;
    const vp = D.surfaces[S.tab] && D.surfaces[S.tab].viewport;
    if (!vp) return;
    const r = stage.el.getBoundingClientRect();
    const sc = Math.max(0.2, Math.min(1, (r.width - 32) / vp.width, (r.height - 32) / vp.height));
    stage.device.style.width = Math.round(vp.width * sc) + "px";
    stage.device.style.height = Math.round(vp.height * sc) + "px";
    if (stage.iframe) stage.iframe.style.transform = `scale(${sc})`;
    const hl = stage.device.querySelector("[data-hl]");
    if (hl && stage.hl) Object.assign(hl.style, { left: stage.hl.x * sc + "px", top: stage.hl.y * sc + "px", width: stage.hl.w * sc + "px", height: stage.hl.h * sc + "px" });
  }

  // ---------- palette ----------
  const palList = () => {
    const q = S.palQ.trim().toLowerCase();
    return M.journeys.filter((j) => !q || `${j.id} ${j.title} ${j.groupLabel}`.toLowerCase().includes(q));
  };
  function renderPal() {
    if (!S.pal) { $pal.innerHTML = ""; return; }
    const list = palList();
    S.palI = Math.max(0, Math.min(S.palI, list.length - 1));
    const existing = $pal.querySelector("input");
    const items = list.map((j, k) => `<button class="je-row" data-act="open" data-id="${esc(j.id)}" aria-selected="${k === S.palI}"><span class="num">${esc(j.id.replace(/^j-/, ""))}</span><span class="main"><span>${esc(j.title)}</span><span class="meta">${esc(j.groupLabel)} · ${esc(jMeta(j))}</span></span>${gapChip(j)}</button>`).join("") || `<p class="je-muted">No match.</p>`;
    if (existing) { $pal.querySelector(".items").innerHTML = items; }
    else {
      $pal.innerHTML = `<div class="je-pal-back" data-act="palClose"><div class="je-pal" role="dialog" aria-label="Open a journey"><input data-in="palQ" placeholder="Find a journey: name, group or id" aria-label="Find a journey" value="${esc(S.palQ)}"><div class="items">${items}</div><div class="foot">↑ ↓ to move · Enter to open · Esc to close</div></div></div>`;
      $pal.querySelector("input").focus();
    }
    const sel = $pal.querySelector('[aria-selected="true"]');
    if (sel) sel.scrollIntoView({ block: "nearest" });
  }

  // ---------- events ----------
  app.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]");
    if (!t || !app.contains(t)) return;
    const a = t.dataset.act;
    if (a === "palClose" && e.target !== t) return; // clicks inside the dialog
    switch (a) {
      case "home": goHome(); break;
      case "group": goHome(); set({ group: t.dataset.group }); break;
      case "open": openJourney(t.dataset.id); break;
      case "tab": set({ tab: t.dataset.tab, step: 0 }); break;
      case "walk": set({ tab: t.dataset.frame, step: +t.dataset.n || 0 }); break;
      case "step": set({ step: +t.dataset.n }); break;
      case "prevS": set({ step: Math.max(0, S.step - 1) }); break;
      case "nextS": set({ step: S.step + 1 }); break;
      case "prevJ": stepJourney(-1); break;
      case "nextJ": stepJourney(1); break;
      case "gaps": set({ gapsOnly: !S.gapsOnly }); break;
      case "pal": set({ pal: true, palQ: "", palI: 0 }); break;
      case "palClose": set({ pal: false }); break;
    }
  });
  app.addEventListener("input", (e) => {
    const k = e.target.dataset && e.target.dataset.in;
    if (k === "q") { S.q = e.target.value; const pos = e.target.selectionStart; renderHome(); const i = $body.querySelector('[data-in="q"]'); i.focus(); i.setSelectionRange(pos, pos); }
    else if (k === "palQ") { S.palQ = e.target.value; S.palI = 0; renderPal(); }
  });
  app.addEventListener("change", (e) => { if (e.target.dataset && e.target.dataset.in === "group") set({ group: e.target.value }); });
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); set({ pal: !S.pal, palQ: "", palI: 0 }); return; }
    if (S.pal) {
      const list = palList();
      if (e.key === "Escape") set({ pal: false });
      else if (e.key === "ArrowDown") { e.preventDefault(); S.palI = Math.min(list.length - 1, S.palI + 1); renderPal(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); S.palI = Math.max(0, S.palI - 1); renderPal(); }
      else if (e.key === "Enter" && list[S.palI]) openJourney(list[S.palI].id);
      return;
    }
    const tag = e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (S.view !== "journey") return;
    const j = cur();
    if (e.key === "ArrowRight" && S.tab !== "def") { e.preventDefault(); set({ step: S.step + 1 }); }
    else if (e.key === "ArrowLeft" && S.tab !== "def") { e.preventDefault(); set({ step: Math.max(0, S.step - 1) }); }
    else if (e.key === "]") stepJourney(1);
    else if (e.key === "[") stepJourney(-1);
    else if (e.key === "Escape") goHome();
    else if (/^[1-9]$/.test(e.key)) { const tabs = ["def", ...j.frames]; const t = tabs[+e.key - 1]; if (t) set({ tab: t, step: 0 }); }
  });
  window.addEventListener("popstate", () => { fromHash(); render(); });
  window.addEventListener("hashchange", () => { fromHash(); render(); });

  fromHash();
  render();
  return { model: M, warnings: check.warnings };
}
