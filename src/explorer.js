// Journeys UI. Plain DOM, no dependencies.
// mount(rootEl, { data, baseUrl }) renders a journeys document into rootEl.

import { validate, buildModel, screenUsers, testState, stepKey, diffSteps, frequencyText, CADENCES } from "./model.js";
import { compile, duration } from "./beats.js";
import { applyReview, importComments } from "./comments.js";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// Play journey: how long a step stays up after its beats finish, in ms at 1× speed.
// The pause belongs to the step boundary, once: the next step starts with its own short hold, so a step that
// already ends on a hold (journeys written to "hold, act, hold") gets no pause on top of it.
// A step without beats has nothing to play, so it stays up long enough to read.
export const DWELL = { beats: 300, still: 1500, gap: 2000 };
export function dwellFor(s) {
  const beats = (s && Array.isArray(s.beats) ? s.beats : []);
  if (!beats.length) return s && s.kind === "gap" ? DWELL.gap : DWELL.still;
  const last = beats[beats.length - 1];
  return last && typeof last === "object" && "hold" in last ? 0 : DWELL.beats;
}

// A preview page that replaces another is shown when it reports its first anchors; one that reports none
// is shown this long after it loads, and any page this long after it was asked for.
const SWAP_AFTER_LOAD = 150, SWAP_MAX = 2500;

// extras (all optional):
//   evidence: { runs, journeys, tested } from src/runs.js loadEvidence(); its paths resolve against baseUrl.
//   batch: { name, base, short, journeys: { id: "new" | "changed" | "removed" }, screens, before: doc, beforeUrl }
//          the journeys at the batch's base, for Before and After; beforeUrl is the base for its previews.
//   review: { batch, comments, writable, endpoint } review comments (src/review.js). writable: POST changes to
//          endpoint (journeys serve). Otherwise comments are kept in this browser and copied out for Claude.
export function mount(root, { data, baseUrl = location.href, extras = {} } = {}) {
  const check = validate(data);
  if (check.errors.length) {
    root.innerHTML = `<div class="je"><div style="padding:24px;max-width:800px"><h1 style="font-size:20px">Journeys file has errors</h1>
      <ul>${check.errors.map((e) => `<li><code>${esc(e)}</code></li>`).join("")}</ul></div></div>`;
    return { model: null, errors: check.errors };
  }
  if (check.warnings.length) console.info("[journeys] warnings:\n" + check.warnings.join("\n"));

  // Versions: "after" is the data as given; "before" is the batch's base, when there is a batch.
  const BA = extras.batch && Object.keys(extras.batch.journeys || {}).length ? extras.batch : null;
  const V = { after: { D: data, M: buildModel(data), base: baseUrl } };
  if (BA && BA.before && !validate(BA.before).errors.length) V.before = { D: BA.before, M: buildModel(BA.before), base: new URL(BA.beforeUrl, location.href).href };
  let { D, M } = V.after;
  const evBase = baseUrl;
  const setVersion = (v) => { if (!V[v]) v = "after"; S.version = v; ({ D, M } = V[v]); baseUrl = V[v].base; };
  const EV = extras.evidence || { runs: [], journeys: {}, tested: [] };
  const hasEvidence = Object.keys(EV.journeys).length > 0;
  const hasTests = hasEvidence || (EV.tested && EV.tested.length) || data.journeys.some((j) => j.test);
  const pref = (k, d, ok) => { try { const v = localStorage.getItem(k); return ok(v) ? v : d; } catch { return d; } };
  const savePref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
  const S = { view: "home", id: null, tab: "def", step: 0, q: "", typed: "", menu: false, mi: -1, sel: -1, pal: false, palQ: "", palI: 0, version: "after",
    commenting: false, draft: null, selC: null,
    about: (() => { try { return sessionStorage.getItem("journeys-about") !== "0"; } catch { return true; } })(),
    source: hasEvidence ? pref("journeys-source", "mock", (v) => v === "mock" || v === "live") : "mock",
    // Frames or Video in Live: "0" or "1" once the reviewer has picked one, null while the run decides (see videoOn).
    videoPref: pref("journeys-live-video", null, (v) => v === "0" || v === "1") };
  let walkKey = null, stage = null, ro = null;

  root.innerHTML = `<div class="je" tabindex="-1"><header class="je-header"></header><div class="je-body"></div><div class="je-pal-slot"></div><div class="je-float-slot"></div><div class="je-menu-slot"></div></div>`;
  const app = root.firstElementChild;
  const $head = app.querySelector(".je-header"), $body = app.querySelector(".je-body"), $pal = app.querySelector(".je-pal-slot"), $float = app.querySelector(".je-float-slot"), $menu = app.querySelector(".je-menu-slot");

  // ---------- derived helpers ----------
  // ---------- the list's filter ----------
  // One string, S.q, holds every filter in force: plain words and keywords (status:wanted, screens:gaps, group:tasks, -batch:any).
  // Typing does not change it: S.typed is the text in the field, and Enter (or taking a suggestion) moves it into S.q.
  // The buttons under the field only write keywords into it, so there is no second copy of the filter to keep in step.
  // A row is { j, v }: v is "before" for a journey the batch removes, which only the base still has.
  const slug = (x) => String(x).toLowerCase().trim().replace(/\s+/g, "-");
  const testIs = (r, want) => { if (r.v) return false; const t = tstate(r.j); return want === "untested" ? !t.tested : want === "stale" ? t.result === "stale" : t.tested && t.result === want; };
  // The keywords with a fixed set of values, named for what the value describes. Keywords of one kind widen the result; kinds narrow it.
  const FLAGS = {
    "status:exists": (r) => r.j.status === "exists", "status:wanted": (r) => r.j.status === "wanted",
    "screens:gaps": (r) => r.j.gaps > 0, "screens:walkable": (r) => !!r.j.walkable,
    "test:passing": (r) => testIs(r, "passing"), "test:failing": (r) => testIs(r, "failing"), "test:stale": (r) => testIs(r, "stale"), "test:none": (r) => testIs(r, "untested"),
    "comments:open": (r) => openCount(r.j.id) > 0,
    "batch:any": (r) => !!batchKind(r.j.id), "batch:new": (r) => batchKind(r.j.id) === "new", "batch:changed": (r) => batchKind(r.j.id) === "changed", "batch:removed": (r) => batchKind(r.j.id) === "removed",
  };
  const flagOf = (t) => FLAGS[`${t.key}:${t.val}`];
  const qWords = () => S.q.trim().split(/\s+/).filter(Boolean);
  // Anything shaped kind:value is a keyword. One with a kind or a value the list does not know is shown as unknown and filters nothing.
  const tokOf = (w) => { const m = /^(-?)([a-z]+):(.*)$/i.exec(w); return m ? { neg: !!m[1], key: m[2].toLowerCase(), val: m[3].toLowerCase(), raw: w } : null; };
  const canon = (w) => { const t = tokOf(w); return t ? `${t.neg ? "-" : ""}${t.key}:${t.val}` : null; };
  const parseQ = () => { const words = [], toks = []; for (const w of qWords()) { const t = tokOf(w); if (t) toks.push(t); else words.push(w.toLowerCase()); } return { words, toks }; };
  // Ids are compared, and written into the filter, lowercased with - for spaces: an id may be any string, a keyword is one word.
  const groupFor = (val) => allGroups().find((g) => slug(g.id) === val || slug(g.label) === val);
  // Surfaces as they are now, and the ones only the batch's base has (a removed journey may use one).
  const allSurfaces = () => ({ ...(V.before ? V.before.D.surfaces : {}), ...V.after.D.surfaces });
  const surfLabel = (x) => (allSurfaces()[x] || { label: x }).label;
  const surfIs = (x, val) => slug(x) === val || slug(surfLabel(x)) === val;
  const tokKnown = (t) => t.key === "freq" ? CADENCES.includes(t.val) : t.key === "group" ? !!groupFor(t.val) : t.key !== "surface" ? !!flagOf(t) : Object.keys(allSurfaces()).some((x) => surfIs(x, t.val));
  const tokHit = (t, r) => t.key === "freq" ? r.j.freq.cadence === t.val
    : t.key === "group" ? slug(r.j.group) === t.val || slug(r.j.groupLabel) === t.val
    : t.key !== "surface" ? !!flagOf(t) && flagOf(t)(r)
    : r.j.surfacesUsed.some((x) => surfIs(x, t.val));
  const matchQ = (p, r) => {
    const j = r.j, hay = `${j.id} ${j.title} ${j.groupLabel} ${j.triggerText} ${j.outcome}`.toLowerCase();
    if (!p.words.every((w) => hay.includes(w))) return false;
    const kinds = {};
    for (const t of p.toks) {
      if (!tokKnown(t)) continue;   // shown as an unknown chip; it filters nothing
      if (t.neg) { if (tokHit(t, r)) return false; continue; }
      kinds[t.key] = kinds[t.key] || tokHit(t, r);
    }
    return Object.values(kinds).every(Boolean);
  };
  const hasTok = (tok) => qWords().some((w) => canon(w) === canon(tok));
  /** Rewrite the filter: drop the keywords drop() picks, then add one. */
  const retok = (drop, add) => { S.q = [...qWords().filter((w) => { const c = canon(w); return !(c && drop(c)); }), ...(add ? [add] : [])].join(" "); S.sel = -1; };
  const setGroup = (id) => retok((c) => c.startsWith("group:"), id && id !== "all" ? `group:${slug(id)}` : null);
  /** The one group the list is filtered to, when it is exactly one. */
  const listGroup = () => { const g = parseQ().toks.filter((t) => t.key === "group" && !t.neg); return g.length === 1 ? groupFor(g[0].val) || null : null; };
  const allGroups = () => [...V.after.M.groups, ...(V.before ? V.before.M.groups.filter((g) => !V.after.M.groups.some((x) => x.id === g.id)) : [])];
  /** Every row of the list: the journeys as they are now, then the ones the batch removes. */
  const allRows = () => [...V.after.M.journeys.map((j) => ({ j, v: null })),
    ...(BA && V.before ? Object.keys(BA.journeys).filter((id) => BA.journeys[id] === "removed" && V.before.M.byId[id] && !V.after.M.byId[id]).map((id) => ({ j: V.before.M.byId[id], v: "before" })) : [])];
  /** The list's rows in the order shown: by group, the filter applied. */
  const homeRows = () => { const p = parseQ(), rows = allRows().filter((r) => matchQ(p, r)); return allGroups().flatMap((g) => rows.filter((r) => r.j.group === g.id)); };
  const filtered = () => { const p = parseQ(); return M.journeys.filter((j) => matchQ(p, { j, v: null })); };
  const cur = () => M.byId[S.id];
  const frameSteps = (j, frame) => j.steps.filter((s) => s.frames.includes(frame));
  const surfaceText = (s) => s.surface === null ? "background" : s.surface === undefined ? "surface not stated" : s.surfaces.map((x) => D.surfaces[x].label).join(" + ");
  // Screens a step's beats change to, after the one it starts on.
  const laterChips = (s) => s.screens.filter((x) => !s.screen || x.name !== s.screen.name).map((x) => `<span class="je-chip ${x.status === "missing" ? "gap" : x.preview ? "preview" : ""}">→ ${x.status === "missing" ? "Missing: " : ""}${esc(x.name)}</span>`).join("");
  const screenChip = (s) => startChip(s) + laterChips(s);
  // A step's action, then the app's response to it.
  const actionHtml = (s) => `${esc(s.action)}${s.response ? ` <span class="je-muted">→ ${esc(s.response)}</span>` : ""}`;
  const startChip = (s) => {
    switch (s.kind) {
      case "gap": return `<span class="je-chip gap">Missing: ${esc(s.screen.name)}</span>`;
      case "preview": return `<span class="je-chip preview">${esc(s.screen.name)}</span>`;
      case "built": return `<span class="je-chip">${esc(s.screen.name)}</span>`;
      case "background": return `<span class="je-chip">No screen needed</span>`;
      case "unnamed": return `<span class="je-chip">No screen named</span>`;
      default: return `<span class="je-chip">Surface not stated</span>`;
    }
  };
  const statusText = (j) => cap(j.status) + (j.statusNote ? `, ${j.statusNote}` : "") + (j.origin === "proposal" ? ". From a confirmed proposal" : j.origin === "added" ? ". Added after the interview" : "");
  const groupsText = (j) => j.groupLabel + (j.touches && j.touches.length ? `. Touches ${j.touches.map((t) => (M.groups.find((g) => g.id === t) || { label: t }).label).join(", ")}` : "");
  const jMeta = (j) => [cap(j.status), j.freq.label, j.surfacesUsed.map((x) => D.surfaces[x].label).join(", ") || "background"].join(" · ");
  const gapChip = (j) => j.gaps ? `<span class="je-chip gap">${plural(j.gaps, "gap")}</span>` : j.walkable ? `<span class="je-chip preview">Walkable</span>` : "";

  // ---------- review comments ----------
  const RX = extras.review || {};
  const RV = { batch: RX.batch || (BA && BA.name) || "default", writable: !!(RX.writable && RX.endpoint), endpoint: RX.endpoint, comments: RX.comments || [] };
  const localKey = `journeys-review:${data.project.name}:${RV.batch}`;
  if (!RV.writable) {
    // A static page: work on a copy in this browser, starting from the comments the page was built with.
    try { const saved = JSON.parse(localStorage.getItem(localKey) || "null"); if (saved && Array.isArray(saved.comments)) RV.comments = importComments({ comments: RV.comments }, saved.comments).review.comments; } catch { /* none */ }
  }
  const author = () => pref("journeys-author", "Reviewer", (v) => !!v);
  async function reviewAction(action) {
    if (RV.writable) {
      const r = await fetch(RV.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || r.statusText);
      RV.comments = out.comments;
    } else {
      RV.comments = applyReview({ comments: RV.comments }, action).comments;
      try { localStorage.setItem(localKey, JSON.stringify({ batch: RV.batch, comments: RV.comments })); } catch { /* private mode */ }
    }
  }
  const commentsFor = (id, version, step) => RV.comments.filter((c) => c.journey === id && c.version === version && (step === undefined || c.step === step));
  const openCount = (id) => RV.comments.filter((c) => c.journey === id && c.status !== "resolved").length;
  const commentChip = (id) => { const n = openCount(id); return n ? `<span class="je-chip cm" title="Open review comments">${plural(n, "comment")}</span>` : ""; };

  // ---------- evidence (captured runs on the real app) ----------
  const evUrl = (p) => (p ? new URL(p, evBase).href : null);
  const rawJourney = (j) => D.journeys[j.index];
  const tstate = (j) => testState(rawJourney(j), EV.journeys[j.id], { tested: EV.tested ? EV.tested.includes(j.id) || !!j.test : !!j.test });
  /** Live capture for a step: { ok, rec, st } or { ok: false, why }. A step matches when its key is unchanged since the run. */
  const liveFor = (j, s) => {
    const rec = EV.journeys[j.id];
    if (!rec) return { ok: false, why: "this journey has no run yet" };
    const key = stepKey(s);
    const st = rec.steps.find((x) => x.n === s.n && x.key === key) || rec.steps.find((x) => x.key === key);
    if (!st) return { ok: false, why: "this step changed since the last run", rec };
    if (st.status === "not run" || !(st.shot || st.startShot)) return { ok: false, why: "the run did not reach this step", rec, st };
    return { ok: true, rec, st };
  };
  /** Whether Live shows the video for a journey: the reviewer's choice, or by default only a run recorded at the mock's pace. */
  const videoOn = (j) => { const rec = j && EV.journeys[j.id]; return !!(rec && rec.video) && (S.videoPref !== null ? S.videoPref === "1" : !!rec.paced); };
  // What a journey has, whatever is on show now: a run record (Mock | Live) and a video in it (Frames | Video).
  const hasRun = (j) => !!(j && EV.journeys[j.id]);
  const hasVideo = (j) => !!(j && EV.journeys[j.id] && EV.journeys[j.id].video);
  /** Whether Frames | Video is in use at this moment: only while Live is on. */
  const canVideo = (j) => S.source === "live" && hasVideo(j);
  const setVideo = (on) => { S.videoPref = on ? "1" : "0"; savePref("journeys-live-video", S.videoPref); P.key = null; render(); };
  const when = (iso) => { try { return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return iso; } };
  const stateChip = (j) => {
    if (!hasTests) return "";
    const t = tstate(j);
    const cls = t.result === "passing" ? "preview" : t.result === "failing" ? "gap" : "";
    return `<span class="je-chip ${cls}" title="Tests: ${esc(t.label)}">${esc(t.label)}</span>`;
  };
  const stepMark = (j, s) => {
    const L = liveFor(j, s);
    if (!L.st) return "";
    return { passed: `<span class="je-mark ok" title="Passed in the last run">✓</span>`, failed: `<span class="je-mark bad" title="Failed in the last run: ${esc(L.st.error || "")}">✗</span>` }[L.st.status] || `<span class="je-mark" title="Not reached in the last run">○</span>`;
  };

  // ---------- batch: before and after ----------
  const batchKind = (id) => (BA && BA.journeys[id]) || null;
  const otherVersion = () => (S.version === "after" ? "before" : "after");
  const inVersion = (v, id) => !!(V[v] && V[v].M.byId[id]);
  const rawIn = (v, id) => V[v] && V[v].D.journeys.find((x) => x.id === id);
  /** Step rows of a changed journey: diffSteps(before, after). */
  const stepRows = (id) => diffSteps(rawIn("before", id), rawIn("after", id));
  const batchChip = (id) => {
    const k = batchKind(id);
    return k ? `<span class="je-chip batch ${k}" title="In batch ${esc(BA.name)}">${{ new: "New", changed: "Changed", removed: "Removed" }[k]}</span>` : "";
  };
  const diffSummary = (id) => {
    const k = batchKind(id);
    if (k !== "changed") return "";
    const rows = stepRows(id), c = (x) => rows.filter((r) => r.kind === x).length;
    return [c("added") && `+${c("added")} steps`, c("changed") && `${c("changed")} changed`, c("removed") && `-${c("removed")} steps`].filter(Boolean).join(", ") || "wording changed";
  };
  /** Diff mark for step index k (0-based) of journey id in the current version. */
  const stepDiff = (id, k) => {
    if (batchKind(id) !== "changed") return null;
    const r = stepRows(id).find((x) => (S.version === "after" ? x.b : x.a) === k);
    return r && r.kind !== "same" ? (r.kind === "changed" ? "changed" : S.version === "after" ? "added" : "removed") : null;
  };
  const diffChip = (d) => d ? `<span class="je-chip batch ${d === "added" ? "new" : d}">${{ added: "New step", changed: "Changed", removed: "Removed in this batch" }[d]}</span>` : "";

  // ---------- routing ----------
  // Hash: #/ (home), #/<journey id> (its default view), #/<journey id>/def (definition),
  // #/<journey id>/<frame>/<step number in the journey>
  // The default view: Walkthrough once a step is on a built screen (on the frame of the first such step), else Definition.
  const defaultTab = (j) => ((j.steps.find((s) => s.frames.length && s.screens.some((x) => x.status === "built")) || {}).frames || [])[0] || "def";
  const toHash = () => {
    if (S.view === "home") return "#/";
    const id = S.id + (S.version === "before" ? "@before" : "");
    if (S.tab === "def") return `#/${id}/def`;
    const fs = frameSteps(cur(), S.tab);
    return `#/${id}/${S.tab}/${fs.length ? fs[Math.min(S.step, fs.length - 1)].n : 1}`;
  };
  const fromHash = () => {
    const parts = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);
    if (parts[0]) {
      const [id, ver] = parts[0].split("@");
      parts[0] = id;
      setVersion(ver === "before" && inVersion("before", id) ? "before" : inVersion("after", id) ? "after" : inVersion("before", id) ? "before" : "after");
    }
    if (parts[0] && M.byId[parts[0]]) {
      const j = M.byId[parts[0]];
      S.view = "journey"; S.id = j.id;
      S.tab = parts[1] === "def" ? "def" : parts[1] && j.frames.includes(parts[1]) ? parts[1] : defaultTab(j);
      const n = parseInt(parts[2], 10) || 1;
      const fs = S.tab === "def" ? [] : frameSteps(j, S.tab);
      const k = fs.findIndex((x) => x.n >= n);
      S.step = k < 0 ? Math.max(0, fs.length - 1) : k;
    } else S.view = "home";
  };
  const set = (patch) => {
    if (("step" in patch && patch.step !== S.step) || ("id" in patch && patch.id !== S.id) || ("tab" in patch && patch.tab !== S.tab)) { S.draft = S.draft && S.draft.inline ? S.draft : null; S.commenting = false; }
    if (patch.tab === "def" && S.view === "journey" && S.tab !== "def" && !("id" in patch)) S.lastFrame = S.tab;
    Object.assign(S, patch);
    const h = toHash();
    if (location.hash !== h) history.replaceState(null, "", h);
    render();
  };
  const openJourney = (id, tab, version) => {
    if (version && inVersion(version, id)) setVersion(version);
    else if (!M.byId[id]) setVersion(inVersion("after", id) ? "after" : "before");
    const j = M.byId[id];
    P.jplay = false;
    const inWalk = S.view === "journey" && S.tab !== "def";
    const pickFrame = () => [S.tab, S.lastFrame].find((f) => j.frames.includes(f)) || j.frames[0];
    const t = tab && (tab === "def" || j.frames.includes(tab)) ? tab : (inWalk && j.frames.length ? pickFrame() : defaultTab(j));
    S.pal = false;
    Object.assign(S, { view: "journey", id, tab: t, step: 0 });
    history.pushState(null, "", toHash());
    render();
  };
  // Back to the list. all: show every journey, clearing the filter.
  const goHome = (all) => { setVersion("after"); history.pushState(null, "", "#/"); set({ view: "home", ...(all ? { q: "", typed: "", sel: -1 } : {}) }); };
  /** Switch Before and After on the open journey, keeping the matching step. */
  const switchVersion = (v) => {
    if (!inVersion(v, S.id) || v === S.version) return;
    const j = cur(), walk = S.tab !== "def";
    const curStep = walk ? frameSteps(j, S.tab)[S.step] : null;
    let k = curStep ? curStep.n - 1 : -1;
    if (curStep && batchKind(S.id) === "changed") {
      const rows = stepRows(S.id), from = S.version === "after" ? "b" : "a", to = v === "after" ? "b" : "a";
      const at = rows.findIndex((r) => r[from] === k);
      const hit = rows.slice(at).find((r) => r[to] !== null) || rows.slice(0, at).reverse().find((r) => r[to] !== null);
      k = hit ? hit[to] : 0;
    }
    setVersion(v);
    const nj = cur();
    let tab = S.tab, step = 0;
    if (walk) {
      tab = nj.frames.includes(S.tab) ? S.tab : nj.frames[0] || "def";
      if (tab !== "def") { const fs = frameSteps(nj, tab); const i = fs.findIndex((x) => x.n - 1 >= k); step = i < 0 ? Math.max(0, fs.length - 1) : i; }
    }
    P.key = null;
    set({ tab, step });
  };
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
    renderFloat();
    renderMenu();
  }

  // Theme: auto (follows the system), light or dark. Stored per browser.
  const THEMES = ["auto", "light", "dark"];
  const svg = (d) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    light: svg('<circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/>'),
    dark: svg('<path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/>'),
    auto: svg('<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11a5.5 5.5 0 0 0 0-11z" fill="currentColor"/>'),
    copy: svg('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5"/>'),
    check: svg('<path d="M3 8.5 6.5 12 13 4.5"/>'),
    search: svg('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/>'),
  };
  const themePref = () => { try { return THEMES.includes(localStorage.getItem("journeys-theme")) ? localStorage.getItem("journeys-theme") : "auto"; } catch { return "auto"; } };
  const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const effectiveTheme = () => { const m = themePref(); return m === "auto" ? (mq && mq.matches ? "dark" : "light") : m; };
  // The theme is the explorer's own. Previews get their surface's color scheme (frameMsg), so nothing is sent to them here.
  const applyTheme = () => { document.documentElement.dataset.jeTheme = effectiveTheme(); };
  if (mq && mq.addEventListener) mq.addEventListener("change", applyTheme);

  // The bar has two rows. The top one is global: breadcrumb, search, theme. The second belongs to the page:
  // the filters on the list, the switches on a journey.
  // A journey's switches never move when one is used: they keep one order, every switch the journey has is there
  // in Definition and in Walkthrough, and one that does not apply now is disabled in place, not removed.
  // Each control shows its own key, so no separate list of keys is needed. A key on a button presses that button;
  // a key after a switch (the last argument of segHtml) flips it.
  const kbd = (k, lead) => `<kbd class="je-key${lead ? " lead" : ""}" aria-hidden="true">${k}</kbd>`;
  const segHtml = (label, off, why, buttons, key) => `<div class="je-seg${off ? " off" : ""}" role="group" aria-label="${label}"${off ? ` aria-disabled="true" title="${esc(why)}"` : ""}>${buttons.map(([attrs, pressed, title, text, dis, k]) => `<button ${attrs} aria-pressed="${!!pressed}" ${off || dis ? "disabled" : ""} title="${esc(off ? why : title)}">${esc(text)}${k ? kbd(k) : ""}</button>`).join("")}${key ? kbd(key) : ""}</div>`;
  function journeySwitches(j) {
    const walk = S.tab !== "def", hasWalk = j.frames.length > 0;
    let h = segHtml("View", false, "", [
      ['data-act="view" data-v="def"', !walk, "Definition (1)", "Definition", false, "1"],
      ['data-act="view" data-v="walk"', walk, hasWalk ? "Walkthrough (2)" : "No on-screen steps", "Walkthrough", !hasWalk, "2"]]);
    if (hasWalk) {
      // Surface: segmented for 2-4 surfaces, a dropdown beyond, the plain label for one. In Definition it shows the surface Walkthrough opens on.
      const frame = walk ? S.tab : j.frames.includes(S.lastFrame) ? S.lastFrame : j.frames[0];
      const why = "Used in Walkthrough";
      if (j.frames.length === 1) h += `<span class="je-surface-label${walk ? "" : " off"}" aria-label="Surface">${esc(D.surfaces[frame].label)}</span>`;
      else if (j.frames.length <= 4) h += segHtml("Surface", !walk, why, j.frames.map((f) => [`data-act="surface" data-frame="${esc(f)}"`, frame === f, "Surface (S cycles)", D.surfaces[f].label]), "S");
      else h += `<select class="je-select" data-in="surface" aria-label="Surface" title="${walk ? "Surface (S cycles)" : why}" ${walk ? "" : "disabled"}>${j.frames.map((f) => `<option value="${esc(f)}" ${frame === f ? "selected" : ""}>${esc(D.surfaces[f].label)}</option>`).join("")}</select>`;
      if (hasRun(j)) h += segHtml("Source", !walk, why, [
        ['data-act="source" data-v="mock"', S.source === "mock", "Mock screens (L toggles)", "Mock"],
        ['data-act="source" data-v="live"', S.source === "live", "Captures from the real app (L toggles)", "Live"]], "L");
      if (hasVideo(j)) { const v = videoOn(j); h += segHtml("Live view", !walk || S.source !== "live", walk ? "Used while Live is on" : why, [
        ['data-act="liveVideo" data-v="0"', !v, "Screenshots from the run (V toggles)", "Frames"],
        ['data-act="liveVideo" data-v="1"', v, "The recording of the run (V toggles)", "Video"]], "V"); }
    }
    if (batchKind(j.id) && V.before) { const inB = inVersion("before", j.id), inA = inVersion("after", j.id); h += segHtml("Version", false, "", [
      ['data-act="version" data-v="before"', S.version === "before", inB ? `As on ${BA.base} (B toggles)` : "New in this batch", "Before", !inB],
      ['data-act="version" data-v="after"', S.version === "after", inA ? `As proposed in ${BA.name} (B toggles)` : "Removed in this batch", "After", !inA]], "B"); }
    return h + `<div class="je-btngroup je-push" role="group" aria-label="Journey"><button data-act="prevJ" title="Previous journey ( [ )">${kbd("[", 1)}Previous</button><button data-act="nextJ" title="Next journey ( ] )">Next${kbd("]")}</button></div>`;
  }
  // The list's two lines: the filter field, then one button per keyword with the count of journeys it keeps.
  // The field shows the filter in force as chips, then the text being typed, which is not applied until Enter.
  const chipsHtml = () => qWords().map((w, k) => { const t = tokOf(w), bad = t && !tokKnown(t);
    return `<span class="je-tok${t ? " kw" : ""}${bad ? " bad" : ""}" title="${bad ? "Not a keyword this list knows. It filters nothing." : t ? "Keyword" : "Word: has to appear in the id, title, group, trigger or outcome"}">${esc(w)}<button data-act="untok" data-i="${k}" tabindex="-1" aria-label="Remove ${esc(w)}">×</button></span>`; }).join("");
  const filtersHtml = () => `<div class="je-search" data-act="focusQ" data-q="${esc(S.q)}">${ICON.search}<span class="je-toks">${chipsHtml()}</span><input type="text" data-in="q" role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="${S.q ? "Add a filter" : "Filter: a word or a keyword such as screens:gaps, then Enter"}" value="${esc(S.typed)}" aria-label="Filter journeys">${S.q ? `<button class="x" data-act="clearQ" title="Remove every filter" aria-label="Remove every filter">×</button>` : kbd("/")}</div>
    <span class="je-count je-muted" aria-live="polite"></span><span class="je-keyhint je-muted">${kbd("↑")}${kbd("↓")} move ${kbd("Enter")} open</span>`;
  // Suggestions for the word being typed: the kinds of keyword first, then a kind's values with the count each keeps.
  let menuItems = [];
  const curWord = () => /(\S*)$/.exec(S.typed)[1];
  const keywordValues = () => [
    ["status:exists", "works today"], ["status:wanted", "not supported yet"], ["screens:gaps", "a screen is missing"], ["screens:walkable", "every on-screen step has a preview"],
    ...(hasTests ? [["test:passing", "test passed in the last run"], ["test:failing", "test failed in the last run"], ["test:stale", "steps changed since the last run"], ["test:none", "no test"]] : []),
    ["comments:open", "an open review comment"],
    ...(BA ? [["batch:any", `in batch ${BA.name}`], ["batch:new", "new in the batch"], ["batch:changed", "changed in the batch"], ["batch:removed", "removed in the batch"]] : []),
    ...CADENCES.map((c) => [`freq:${c}`, cap(c)]),
    ...allGroups().map((g) => [`group:${slug(g.id)}`, g.label]),
    ...Object.keys(allSurfaces()).map((x) => [`surface:${slug(x)}`, surfLabel(x)]),
  ];
  function suggest() {
    const word = curWord(), neg = word.startsWith("-") ? "-" : "", w = word.slice(neg.length).toLowerCase();
    const kinds = [["status:", "works today, or wanted"], ["screens:", "gaps, or walkable"], ...(hasTests ? [["test:", "how its test stands"]] : []), ["comments:", "review comments"], ...(BA ? [["batch:", "what the batch does to it"]] : []), ["freq:", "how often it happens"], ["group:", "one group"], ["surface:", "a surface it uses"]].map(([tok, text]) => ({ tok: neg + tok, text, kind: true }));
    if (!w) return kinds;
    const rows = allRows();
    const vals = keywordValues().filter(([tok, text]) => w.includes(":") ? tok.startsWith(w) : w.length >= 2 && (tok.split(":")[1].startsWith(w) || text.toLowerCase().startsWith(w)));
    return [...(w.includes(":") ? [] : kinds.filter((k) => k.tok.slice(neg.length).startsWith(w))),
      ...vals.map(([tok, text]) => { const t = tokOf(tok), n = rows.filter((r) => tokHit(t, r)).length; return { tok: neg + tok, text, n: neg ? rows.length - n : n }; })];
  }
  function renderMenu() {
    const field = $head.querySelector('[data-in="q"]');
    menuItems = S.menu && S.view === "home" && field && !S.pal ? suggest() : [];
    if (field) field.setAttribute("aria-expanded", String(menuItems.length > 0));
    if (!menuItems.length) { $menu.innerHTML = ""; return; }
    S.mi = Math.min(S.mi, menuItems.length - 1);
    // Under the whole bar, not under the field: the filter buttons stay in reach while the menu is open.
    const r = field.closest(".je-search").getBoundingClientRect();
    $menu.innerHTML = `<div class="je-menu" role="listbox" aria-label="Filter keywords" style="left:${r.left}px;top:${$head.getBoundingClientRect().bottom + 2}px;width:${Math.min(r.width, 460)}px">${menuItems.map((it, k) => `<button role="option" data-act="sug" data-i="${k}" tabindex="-1" aria-selected="${k === S.mi}"><code>${esc(it.tok)}</code><span>${esc(it.text)}</span>${it.kind ? "" : `<span class="n">${it.n}</span>`}</button>`).join("")}
      <div class="foot">↑ ↓ to move · Enter or Tab to take · Esc to close</div></div>`;
    const on = $menu.querySelector('[aria-selected="true"]');
    if (on) on.scrollIntoView({ block: "nearest" });
  }
  /** Take a suggestion: a kind is written into the field to go on from; a value becomes a chip at once. */
  function pickSug(k) {
    const it = menuItems[k], field = $head.querySelector('[data-in="q"]');
    if (!it) return;
    const base = S.typed.replace(/\S*$/, "");
    if (it.kind) { S.typed = base + it.tok; S.mi = -1; field.value = S.typed; field.focus(); renderMenu(); return; }
    S.typed = base.trimEnd(); S.menu = false;
    if (!hasTok(it.tok)) retok(() => false, it.tok);
    render();
  }
  /** Enter in the field: what was typed joins the filter. */
  function commitDraft() {
    const have = qWords().map((w) => canon(w) || w.toLowerCase());
    const add = S.typed.trim().split(/\s+/).filter((w) => w && !have.includes(canon(w) || w.toLowerCase()));
    S.q = [...qWords(), ...add].join(" "); S.typed = ""; S.menu = false; S.sel = -1;
    render();
  }
  const facetSeg = (label, items) => `<div class="je-seg" role="group" aria-label="${label}">${items.map(([tok, text, n, title]) => `<button data-act="tok" data-tok="${tok}" data-fam="${items.map((x) => x[0]).join(" ")}" aria-pressed="${hasTok(tok)}"${n ? "" : ' class="zero"'} title="${esc(title)} Keyword: ${tok}">${text}<span class="n">${n}</span></button>`).join("")}</div>`;
  function facetsHtml() {
    const rows = allRows(), n = (f) => rows.filter(FLAGS[f]).length, lg = listGroup();
    const prov = [BA ? `Batch ${BA.name} · vs ${BA.base} @ ${BA.short}` : "", EV.runs.length ? `Latest run: ${EV.runs[0].source}, ${when(EV.runs[0].at)}${EV.runs[0].commit ? ` · ${EV.runs[0].branch || ""} @ ${EV.runs[0].commit}` : ""}` : ""].filter(Boolean).join(" · ");
    return facetSeg("Status", [["status:exists", "Exists", n("status:exists"), "Journeys the product supports today."], ["status:wanted", "Wanted", n("status:wanted"), "Journeys the product does not support yet."]])
      + facetSeg("Screens", [["screens:gaps", "Gaps", n("screens:gaps"), `Journeys with a missing screen (${plural(M.stats.gapSteps, "gap step")} in all).`], ["screens:walkable", "Walkable", n("screens:walkable"), "Journeys with a preview for every on-screen step."]])
      + (hasTests ? facetSeg("Tests", [["test:passing", "Passing", n("test:passing"), "Journeys whose test passed in the last run."], ["test:failing", "Failing", n("test:failing"), "Journeys whose test failed in the last run."], ["test:stale", "Stale", n("test:stale"), "Journeys whose steps changed since the last run."], ["test:none", "No test", n("test:none"), "Journeys with no test."]]) : "")
      + (RV.comments.length ? facetSeg("Review", [["comments:open", "Comments", n("comments:open"), "Journeys with an open review comment."]]) : "")
      + (BA ? facetSeg("Batch", [["batch:any", "Batch", n("batch:any"), `Journeys in batch ${BA.name}: new, changed or removed.`]]) : "")
      + (M.groups.length > 1 ? `<select data-in="group" aria-label="Group" title="Journeys in one group. Keyword: group:&lt;id&gt;"><option value="all">All groups</option>${allGroups().map((g) => `<option value="${esc(g.id)}" ${lg && lg.id === g.id ? "selected" : ""}>${esc(g.label)}</option>`).join("")}</select>` : "")
      + (prov ? `<span class="je-prov je-push je-muted" title="${esc(prov)}">${esc(prov)}</span>` : "");
  }
  function crumbsHtml() {
    const j = cur();
    const lg = S.view === "home" ? listGroup() : null;
    let crumbs = `<button data-act="home" class="project" title="Every journey">${esc(D.project.name)}</button><span class="sep">›</span><button data-act="home" title="Every journey (Esc goes back to the list as you left it)" ${S.view === "home" && !lg ? 'aria-current="page"' : ""}>Journeys</button>`;
    if (lg) crumbs += `<span class="sep">›</span><button aria-current="page" data-act="noop">${esc(lg.label)}</button>`;
    if (S.view === "journey" && j) crumbs += `<span class="sep je-hide-narrow">›</span><button class="je-hide-narrow" data-act="group" data-group="${esc(j.group)}">${esc(j.groupLabel)}</button><span class="sep">›</span><button aria-current="page" data-act="noop">${esc(j.title)}</button>`;
    return crumbs;
  }
  let quietFocus = false;   // putting the focus back after a redraw is not the reader arriving in the field
  function renderHeader() {
    const j = cur();
    const crumbs = crumbsHtml();
    const onJourney = S.view === "journey" && j;
    const mode = themePref();
    // Rebuilding the bar must not take the keyboard away from the control in use (the filter field, a switch).
    const act = document.activeElement, had = act && $head.contains(act) ? act : null;
    const sel = had && ["in", "act", "v", "frame", "tok"].filter((k) => had.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(had.dataset[k])}"]`).join("");
    const caret = had && had.tagName === "INPUT" ? [had.selectionStart, had.selectionEnd] : null;
    $head.innerHTML = `<div class="je-bar je-bar-global"><nav class="je-crumbs" aria-label="Breadcrumb">${crumbs}</nav>
        <button class="je-btn je-icon" data-act="pal" title="Open a journey (⌘K or Ctrl+K)" aria-label="Open a journey">${ICON.search}</button>
        <button class="je-btn je-icon" data-act="theme" title="Theme: ${mode} (click to change)" aria-label="Theme: ${mode}">${ICON[mode]}</button></div>
      ${onJourney ? `<div class="je-bar je-bar-local" role="group" aria-label="Journey views">${journeySwitches(j)}</div>`
        : `<div class="je-bar je-bar-local je-filters" role="search">${filtersHtml()}</div><div class="je-bar je-bar-local je-facets" role="group" aria-label="Filters">${facetsHtml()}</div>`}`;
    if (sel) {
      const el = $head.querySelector(sel);
      if (el && !el.disabled) { quietFocus = true; el.focus(); quietFocus = false; if (caret) try { el.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } }
    }
  }

  // The list is one table: a row per journey under a heading per group. A batch journey is an ordinary row with
  // a mark in the last column. The filter is in the bar, which does not scroll.
  let homeList = [];
  function renderHome() {
    const total = allRows().length, rows = homeList = homeRows();
    S.sel = Math.min(S.sel, rows.length - 1);
    const cm = RV.comments.length > 0;
    // Column widths are fixed (explorer.css), so the table does not reflow as the filter changes its rows.
    const cols = [["ID", "c-id"], ["Journey", "c-title"], ["Status", "c-status"], ["Frequency", "c-freq"], ["Surfaces", "c-surf"], ["Screens", "c-screens"], ...(hasTests ? [["Tests", "c-tests"]] : []), ...(cm ? [["Comments", "c-cm"]] : []), ...(BA ? [["Batch", "c-batch"]] : [])];
    const missing = (j) => [...new Set(j.steps.flatMap((s) => s.screens.filter((x) => x.status === "missing").map((x) => x.name)))];
    const row = (r, i) => {
      const j = r.j, id = esc(j.id), ver = r.v ? ` data-version="${r.v}"` : "", bk = batchKind(j.id);
      return `<tr class="je-row" data-act="open" data-id="${id}"${ver} aria-selected="${i === S.sel}">
        <td class="num c-id">${esc(j.id.replace(/^j-/, ""))}</td>
        <td class="title" title="${esc(j.title)}${j.triggerText ? ` · ${esc(j.triggerText)}` : ""}"><button data-act="open" data-id="${id}"${ver}>${esc(j.title)}</button></td>
        <td>${j.status === "wanted" ? `<span class="je-chip hl" title="${esc(statusText(j))}">Wanted</span>` : `<span title="${esc(statusText(j))}">${esc(cap(j.status))}</span>`}</td>
        <td class="c-freq" title="${esc(j.freq.text)}">${esc(cap(j.freq.cadence))}</td>
        <td>${esc(j.surfacesUsed.map(surfLabel).join(", ") || "background")}</td>
        <td>${j.gaps ? `<span class="je-chip gap" title="Missing: ${esc(missing(j).join(", "))}">${plural(j.gaps, "gap")}</span>` : j.walkable ? `<span class="je-chip preview" title="Every on-screen step has a preview">Walkable</span>` : ""}</td>
        ${hasTests ? `<td>${r.v ? "" : stateChip(j)}</td>` : ""}${cm ? `<td>${commentChip(j.id)}</td>` : ""}
        ${BA ? `<td>${bk ? `<span class="je-chip batch ${bk}" title="${esc(bk === "changed" ? `Changed in batch ${BA.name}: ${diffSummary(j.id)}` : `${cap(bk)} in batch ${BA.name}`)}">${cap(bk)}</span>` : ""}</td>` : ""}</tr>`;
    };
    let i = 0;
    const body = allGroups().filter((g) => rows.some((r) => r.j.group === g.id)).map((g) => {
      const rs = rows.filter((r) => r.j.group === g.id), ng = rs.filter((r) => r.j.gaps).length;
      return `<tr class="je-group-row"><th colspan="${cols.length}" scope="colgroup"><span class="g">${esc(g.label)}</span><span class="je-muted">${rs.length}${ng ? ` · ${ng} with gaps` : ""}</span></th></tr>${rs.map((r) => row(r, i++)).join("")}`;
    }).join("");
    const th = (c) => `<th scope="col" class="${c[1]}">${c[0]}</th>`;
    $body.innerHTML = `<div class="je-home"><div class="list">
      <table class="je-table je-journeys"><thead><tr>${cols.map(th).join("")}</tr></thead><tbody>${body}</tbody></table>
      ${rows.length ? "" : `<p class="je-none je-muted">No journeys match.</p>`}
      ${M.toBuild.length ? `<table class="je-table je-build"><thead><tr><th scope="col" class="c-title" title="Missing screens, ranked by how often the journeys that need them happen">Screens to build</th><th scope="col" class="c-surf">Surface</th><th scope="col" class="c-need">Needed by</th><th scope="col" class="c-js">Journeys</th></tr></thead><tbody>
        ${M.toBuild.map((t) => `<tr><td class="title"><span class="je-chip gap">Missing</span> ${esc(t.name)}</td><td>${t.surface && D.surfaces[t.surface] ? esc(D.surfaces[t.surface].label) : ""}</td><td>${plural(t.journeys.length, "journey")}, ${plural(t.steps, "step")}</td>
          <td>${t.journeys.map((id) => `<button class="je-linkish" data-act="open" data-id="${esc(id)}">${esc(id.replace(/^j-/, ""))}</button>`).join(" ")}</td></tr>`).join("")}</tbody></table>` : ""}
      </div></div>`;
    // The title column takes what the fixed columns leave; below 260 px for it, the table scrolls sideways instead.
    $body.querySelectorAll(".je-table").forEach((t) => { t.style.minWidth = `${[...t.querySelectorAll("thead th:not(.c-title)")].reduce((a, c) => a + c.offsetWidth, 260)}px`; });
    const count = $head.querySelector(".je-count");
    if (count) count.textContent = rows.length === total ? plural(total, "journey") : `${rows.length} of ${total} journeys`;
  }
  /** Move the list's mark by d rows without redrawing, so the table keeps its scroll position. */
  function moveSel(d) {
    if (!homeList.length) return;
    S.sel = Math.max(0, Math.min(homeList.length - 1, S.sel + d));
    $body.querySelectorAll(".je-journeys tr.je-row").forEach((tr, k) => { tr.setAttribute("aria-selected", String(k === S.sel)); if (k === S.sel) tr.scrollIntoView({ block: "nearest" }); });
  }

  const checkText = (c) => c.visible !== undefined ? `"${c.visible}" visible${c.in ? ` in ${c.in}` : ""}`
    : c.hidden !== undefined ? `"${c.hidden}" hidden${c.in ? ` in ${c.in}` : ""}`
    : c.anchor !== undefined ? `${c.anchor} visible` : c.url !== undefined ? `URL ${c.url}` : c.note;

  /** A journey's start, for a reviewer: the seed's name, route values, and the storage keys (the payload is in the tooltip). */
  function startHtml(j) {
    const st = j.start || rawJourney(j).start;
    if (!st || typeof st !== "object") return "";
    const val = (v) => (typeof v === "string" ? v : JSON.stringify(v));
    const rows = [];
    if (st.seed) rows.push(`<span class="k">Seed</span> <b>${esc(st.seed)}</b>`);
    const ps = Object.entries(st.params || {});
    if (ps.length) rows.push(`<span class="k">Route</span> ${ps.map(([k, v]) => `<code>${esc(k)} = ${esc(val(v))}</code>`).join(", ")}`);
    const ks = Object.keys(st.storage || {});
    if (ks.length) rows.push(`<span class="k">Storage</span> ${ks.map((k) => `<code title="${esc(JSON.stringify(st.storage[k], null, 1))}">${esc(k)}</code>`).join(", ")}`);
    return rows.length ? `<dt>Starts from</dt><dd class="je-start">${rows.map((r) => `<span>${r}</span>`).join("")}</dd>` : "";
  }

  function fieldsDl(j) {
    return `<dl class="je-dl">
      <dt>Status</dt><dd>${esc(statusText(j))}</dd>
      <dt>${M.groups.length > 1 ? "Group" : "Id"}</dt><dd>${M.groups.length > 1 ? esc(groupsText(j)) : esc(j.id)}</dd>
      <dt>${j.triggers.length > 1 ? "Triggers" : "Trigger"}</dt><dd>${j.triggers.length > 1
        ? `<ul style="margin:0;padding-left:18px">${j.triggers.map((t) => `<li>${esc(t.text)}${t.frequency ? `<span class="je-muted"> · ${esc(frequencyText(t.frequency).text)}</span>` : ""}${t.evidence ? `<br><span class="je-muted">${esc(t.evidence)}</span>` : ""}</li>`).join("")}</ul>`
        : esc(j.triggerText)}</dd>
      <dt>Outcome</dt><dd>${esc(j.outcome)}</dd>
      <dt>Frequency</dt><dd>${esc(j.freq.text)}</dd>
      ${startHtml(j)}
      <dt>Surfaces</dt><dd>${esc(j.surfacesUsed.map((x) => D.surfaces[x].label).join(", ") || "Background only")}</dd>
      ${(() => { const qs = j.triggers.length > 1 ? (j.evidence ? [j.evidence] : []) : j.quotes; return qs.length ? `<dt>Evidence</dt><dd class="je-muted">${qs.map(esc).join("<br>")}</dd>` : ""; })()}
      ${hasTests ? (() => { const t = tstate(j); return `<dt>Tests</dt><dd>${esc(cap(t.label))}${t.at ? `<span class="je-muted"> · ${esc(t.source)} run, ${esc(when(t.at))}</span>` : ""}${j.test ? `<br><span class="je-muted" style="font-size:13px">${esc(j.test)}</span>` : ""}</dd>`; })() : ""}
    </dl>`;
  }

  /** Walkthrough: why the journey exists, above the step list. Collapsible; the choice lasts the browser session. */
  function aboutHtml(j) {
    const many = j.triggers.length > 1;
    const quote = (t) => (t ? `<span class="quote">${esc(t)}</span>` : "");
    // With one trigger its quote is the journey's evidence; with several, each trigger keeps its own.
    const evidence = many ? (j.evidence ? [j.evidence] : []) : j.quotes;
    return `<section class="je-about" aria-label="About this journey">
      <button class="head" data-act="about" aria-expanded="${S.about}" title="${S.about ? "Hide" : "Show"} trigger, outcome, frequency, start and evidence"><span class="je-kicker">Why this journey</span><span class="tw" aria-hidden="true">${S.about ? "▾" : "▸"}</span></button>
      ${S.about ? `<dl>
        <dt>${many ? "Triggers" : "Trigger"}</dt><dd>${many
          ? `<ul>${j.triggers.map((t) => `<li>${esc(t.text)}${t.frequency ? `<span class="je-muted"> · ${esc(frequencyText(t.frequency).text)}</span>` : ""}${quote(t.evidence)}</li>`).join("")}</ul>`
          : esc(j.triggerText)}</dd>
        <dt>Outcome</dt><dd>${esc(j.outcome)}</dd>
        <dt>Frequency</dt><dd>${esc(j.freq.text)}</dd>
        ${startHtml(j)}
        ${evidence.length ? `<dt>Evidence</dt><dd>${evidence.map(quote).join("")}</dd>` : ""}
      </dl>` : ""}
    </section>`;
  }

  /** Definition rows: the version's steps, plus ghost rows for steps only the other version has. */
  function defRows(j) {
    if (batchKind(j.id) !== "changed" || !V.before) return j.steps.map((s, k) => ({ s, diff: null }));
    const me = S.version === "after" ? "b" : "a", other = me === "b" ? "a" : "b";
    const otherJ = V[otherVersion()].M.byId[j.id];
    return stepRows(j.id).map((r) => r[me] !== null ? { s: j.steps[r[me]], diff: stepDiff(j.id, r[me]) } : { ghost: otherJ.steps[r[other]] });
  }

  function renderDef() {
    const j = cur();
    $body.innerHTML = `<div class="je-def">
      <div class="fields"><p class="je-kicker">${esc(j.id)} ${batchChip(j.id)}</p><h1>${esc(j.title)}</h1>
        ${batchKind(j.id) ? `<p class="je-muted" style="margin:0;font-size:13px">${S.version === "before" ? `Before: as on ${esc(BA.base)} @ ${esc(BA.short)}.` : `After: as proposed in ${esc(BA.name)}.`}${batchKind(j.id) === "changed" ? ` ${esc(diffSummary(j.id))}.` : ""}</p>` : ""}
        ${fieldsDl(j)}
        ${commentsSection(j, null)}</div>
      <section class="steps"><h2 class="je-kicker" style="padding-bottom:6px">Steps · ${j.steps.length}</h2>
        ${defRows(j).map(({ s, ghost, diff }) => {
          if (ghost) return `<div class="je-step ghost" title="${S.version === "after" ? "Removed in this batch" : "Added in this batch"}"><span class="n">–</span><span class="body"><span><span class="actor">${esc(ghost.actorLabel || ghost.actor)} · </span>${actionHtml(ghost)}</span><span class="chips">${diffChip(S.version === "after" ? "removed" : "added")}</span></span></div>`;
          const f = s.frames[0];
          const inner = `<span class="n">${s.n}${stepMark(j, s)}</span><span class="body"><span><span class="actor">${esc(s.actorLabel)} · </span>${actionHtml(s)}</span>
            <span class="chips">${diffChip(diff)}${(() => { const n = commentsFor(j.id, S.version, s.n).filter((c) => c.status !== "resolved").length; return n ? `<span class="je-chip cm">${plural(n, "comment")}</span>` : ""; })()}<span class="je-chip">${esc(surfaceText(s))}</span>${screenChip(s)}${s.highlight ? `<span class="je-chip hl">Review callout</span>` : ""}</span>
            ${s.checks && s.checks.length ? `<span class="je-muted" style="font-size:13px">Checks: ${esc(s.checks.map(checkText).join("; "))}</span>` : ""}
            ${s.note ? `<span class="je-muted" style="font-size:13px">${esc(s.note)}</span>` : ""}</span>`;
          return f ? `<button class="je-step je-row" style="align-items:flex-start" data-act="walk" data-frame="${f}" data-n="${frameSteps(j, f).indexOf(s)}">${inner}</button>` : `<div class="je-step">${inner}</div>`;
        }).join("")}
      </section></div>`;
  }

  // ---------- walkthrough + player ----------
  // P: player for the current step. The explorer owns the clock; screens render state.
  const P = { key: null, tl: null, t: 0, playing: false, speed: 1, jplay: false, endAt: 0, raf: 0, last: 0, sent: null, copied: false };
  const KB_H = 300;
  const fmt = (ms) => (ms / 1000).toFixed(1) + " s";

  function renderWalk() {
    const j = cur(), frame = S.tab, steps = frameSteps(j, frame);
    S.step = Math.max(0, Math.min(S.step, steps.length - 1));
    const key = j.id + "|" + frame;
    if (walkKey !== key) {
      walkKey = key;
      $body.innerHTML = `<div class="je-walk"><aside class="je-rail" aria-label="Steps"></aside>
        <main class="je-stage"><div class="je-caption"></div><div class="je-device-slot"></div><div class="je-player"></div></main>
        <aside class="je-detail" aria-label="Step detail"></aside></div>`;
      stage = { el: $body.querySelector(".je-stage"), slot: $body.querySelector(".je-device-slot"), device: null, iframe: null, src: null, scale: 1, anchors: {} };
      if (ro) ro.disconnect();
      ro = new ResizeObserver(() => layoutStage());
      ro.observe(stage.el);
      ro.observe(stage.slot);
      P.key = null;
    }
    const s = steps[S.step];
    $body.querySelector(".je-rail").innerHTML = aboutHtml(j) + `<h2 class="je-kicker" style="padding-bottom:6px">${esc(D.surfaces[frame].label)} steps · ${steps.length}</h2>` +
      steps.map((x, k) => `<button data-act="step" data-n="${k}" ${k === S.step ? 'aria-current="step"' : ""}><span class="n">${x.n}</span><span class="body"><span><span class="actor" style="font-weight:600;color:var(--je-muted)">${esc(x.actorLabel)} · </span>${esc(x.action)}</span>${x.response ? `<span class="resp">→ ${esc(x.response)}</span>` : ""}<span>${diffChip(stepDiff(j.id, x.n - 1))}${screenChip(x)}${x.beats && x.beats.length ? ` <span class="je-chip">▶ ${x.beats.length} beats</span>` : ""}</span></span></button>`).join("");
    const cur_ = $body.querySelector('.je-rail [aria-current="step"]');
    if (cur_) cur_.scrollIntoView({ block: "nearest" });

    // New step: compile its beats and start playing.
    // Live video: the player clock runs over the step's span of the recording instead of the beats.
    const LV = s && S.source === "live" && videoOn(j) ? liveFor(j, s) : null;
    const vspan = LV && LV.ok && LV.rec.video && LV.st.start != null && LV.st.end != null ? Math.max(200, LV.st.end - LV.st.start) : 0;
    const pkey = key + "|" + S.step + "|" + (s ? s.n : "") + "|" + S.source + "|" + (vspan ? "v" : "");
    if (P.key !== pkey) {
      P.key = pkey; P.tl = vspan ? compile([{ hold: vspan, label: "Live video" }], {}) : compile(s && s.beats, (s && s.state) || {}, (s && s.screen && s.screen.name) || null); P.t = 0; P.endAt = 0; P.sent = null; P.copied = false;
      P.playing = !!s;
    }
    const tl = P.tl;
    const LS = s && S.source === "live" ? liveFor(j, s) : null;
    $body.querySelector(".je-detail").innerHTML = s ? `
      <div style="display:flex;flex-direction:column;gap:6px">
        <span class="je-muted" style="font-size:12px">Step ${s.n} of ${j.steps.length} · ${esc(s.actorLabel)} · ${esc(surfaceText(s))}</span>
        <p class="action">${esc(s.action)}</p>
        ${s.response ? `<p class="response je-muted" style="margin:0">→ ${esc(s.response)}</p>` : ""}
        <span>${screenChip(s)}</span>
        ${s.highlight ? `<p class="hltext">Review: ${esc(s.highlight.text)}</p>` : ""}
        ${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}
        <div class="nav"><button class="je-btn" data-act="prevS" title="Previous step (←)">${kbd("←", 1)}Step</button><button class="je-btn primary" data-act="nextS" title="Next step (→)">Step${kbd("→")}</button></div>
      </div>
      ${commentsSection(j, s)}
      ${LS ? evidenceSection(LS) : ""}
      ${tl.segments.length ? `<section class="je-beats" aria-label="Beats"><h2 class="je-kicker" style="padding-bottom:4px">Beats${kbd(",")}${kbd(".")}</h2>
        ${tl.segments.map((g) => `<button${g.verb === "hold" && !g.beat.label ? ' class="pacing"' : ""} data-act="beat" data-b="${g.i}"><span class="n">${g.i + 1}</span><span class="name">${esc(g.label)}</span><span class="at">${fmt(g.start)}</span></button>`).join("")}
        <div class="je-ref"><div class="je-ref-text" role="group" aria-label="Reference to this moment" tabindex="0"></div><button class="je-btn je-icon" data-act="copyRef" title="Copy this reference. Pause where the problem shows, copy, and paste it into your comment." aria-label="Copy reference">${ICON.copy}</button></div>
        <p class="je-muted je-copied" role="status" style="font-size:12px;margin:0"></p></section>` : ""}` : `<p class="je-empty">No ${esc(D.surfaces[frame].label)} steps.</p>`;

    const srcBadge = !LS ? "" : LS.ok
      ? `<span class="je-src live" title="Captured from the real app">Live · ${esc(when(LS.rec.at))}</span>`
      : `<span class="je-src" title="No live capture: ${esc(LS.why)}">Mock · ${esc(LS.why)}</span>`;
    stage.el.querySelector(".je-caption").innerHTML = s ? `<p title="${esc(s.action)}">${esc(s.action)}</p>${srcBadge}<button class="je-btn" data-act="jplay" title="Play every step in order (J)" aria-pressed="${P.jplay}"><span class="lbl">${P.jplay ? "Stop journey" : "Play journey"}</span>${kbd("J")}</button>` : "";
    stage.el.querySelector(".je-player").innerHTML = s ? `<div class="bar">
        <button class="je-btn" data-act="play" style="width:112px" title="Play or pause (Space)"><span class="lbl"></span>${kbd("Space")}</button>
        ${tl.segments.some((g) => g.d > 0) ? `<div class="segs" role="group" aria-label="Beats: click or drag to seek">${tl.segments.filter((g) => g.d > 0).map((g) => `<span class="seg" data-seg="${g.i}" style="flex:${g.d} 1 0" title="${g.i + 1}. ${esc(g.label)}"><span class="fill"></span></span>`).join("")}</div>` : `<div class="segs"><span class="seg" style="flex:1"><span class="fill"></span></span></div>`}
        <div class="je-seg" role="group" aria-label="Speed">${[0.5, 1, 2].map((v) => `<button data-act="speed" data-v="${v}" aria-pressed="${P.speed === v}">${v}×</button>`).join("")}</div>
      </div><div class="info"><span class="cur"></span><span class="time"></span></div>` : "";
    renderStage(s, frame, j);
    renderPins();
    startLoop();
  }

  // ---------- comments UI ----------
  const elText = (c) => c.element ? ([c.element.anchor, c.element.text && `“${c.element.text}”`].filter(Boolean).join(" ") || c.element.selector || "an element") : c.point ? "a point on the screen" : "";
  const statusChip = (st) => `<span class="je-chip st ${st}">${cap(st)}</span>`;
  function composerHtml(d) {
    return `<div class="je-compose">${d.desc ? `<p class="el">On ${esc(d.desc)}</p>` : ""}
      <textarea data-in="draftText" rows="3" placeholder="What should change?" aria-label="Comment">${esc(d.text || "")}</textarea>
      <div class="row"><input data-in="author" value="${esc(author())}" aria-label="Your name" title="Your name"><span style="flex:1"></span><button class="je-btn" data-act="cancelDraft">Cancel</button><button class="je-btn primary" data-act="saveDraft" title="Ctrl or Cmd + Enter">Comment</button></div>
      ${d.error ? `<p class="je-err">${esc(d.error)}</p>` : ""}</div>`;
  }
  function commentHtml(c, n) {
    const jump = c.step != null && (c.beat != null || c.t != null);
    return `<article class="je-comment ${c.status}" data-cid="${esc(c.id)}" ${S.selC === c.id ? 'aria-current="true"' : ""}>
      <div class="meta"><span class="pin-n">${n}</span>${statusChip(c.status)}${c.source === "live" ? `<span class="je-chip">Live</span>` : ""}
        ${jump ? `<button class="je-linkish" data-act="jumpC" data-cid="${esc(c.id)}">${c.beat != null ? `beat ${c.beat + 1} · ` : ""}${fmt(c.t || 0)}</button>` : ""}</div>
      ${elText(c) ? `<p class="el">On ${esc(elText(c))}</p>` : ""}
      <p class="text"><b>${esc(c.author)}</b> ${esc(c.text)}</p>
      ${c.replies.map((r) => `<p class="reply"><b>${esc(r.author)}</b>${r.status ? ` ${statusChip(r.status)}` : ""} ${esc(r.text)}</p>`).join("")}
      ${S.reply === c.id ? `<div class="je-compose"><textarea data-in="replyText" rows="2" placeholder="Reply" aria-label="Reply"></textarea><div class="row"><span style="flex:1"></span><button class="je-btn" data-act="cancelReply">Cancel</button><button class="je-btn primary" data-act="sendReply" data-cid="${esc(c.id)}">Reply</button></div></div>`
        : `<div class="acts"><button class="je-linkish" data-act="replyC" data-cid="${esc(c.id)}">Reply</button>${c.status === "resolved" ? `<button class="je-linkish" data-act="statusC" data-cid="${esc(c.id)}" data-v="open">Reopen</button>` : `<button class="je-linkish" data-act="statusC" data-cid="${esc(c.id)}" data-v="resolved">Resolve</button>`}</div>`}
    </article>`;
  }
  /** Comments on a step (s) or on the journey as a whole (s null), in the current version. */
  function commentsSection(j, s) {
    const list = s ? commentsFor(j.id, S.version, s.n) : commentsFor(j.id, S.version).filter((c) => c.step == null);
    const inline = S.draft && S.draft.inline && S.draft.journey === j.id && (s ? S.draft.step === s.n : S.draft.step == null) ? composerHtml(S.draft) : "";
    return `<section class="je-comments" aria-label="Comments"><div class="head"><h2 class="je-kicker">Comments${list.length ? ` · ${list.length}` : ""}</h2>
        ${s ? `<button class="je-btn ${S.commenting ? "primary" : ""}" data-act="commentMode" aria-pressed="${S.commenting}" title="Click the screen to comment on an element (C)">${S.commenting ? "Click the screen" : "Comment"}${kbd("C")}</button>`
          : `<button class="je-btn" data-act="commentJourney">Comment on journey</button>`}</div>
      ${inline}${list.map((c, k) => commentHtml(c, k + 1)).join("") || (inline ? "" : `<p class="je-muted" style="font-size:12px;margin:0">${s ? "No comments on this step. Comment, then click what you mean on the screen." : "No comments on the journey as a whole."}</p>`)}
      ${!RV.writable && RV.comments.length ? `<div><button class="je-btn" data-act="copyComments">Copy comments for Claude</button></div><p class="je-muted je-copied-c" style="font-size:12px;line-height:16px;margin:0">This page cannot save to the project, so comments stay in this browser. Copy them and paste them to Claude.</p>` : ""}
    </section>`;
  }
  function renderFloat() {
    const d = S.draft;
    if (!d || d.inline || S.view !== "journey") { if ($float.innerHTML) $float.innerHTML = ""; return; }
    if ($float.querySelector(".je-float")) return;   // keep what is being typed
    const w = 320, dr = stage && stage.device ? stage.device.getBoundingClientRect() : null;
    // Beside the device, so the composer does not hide what the comment is about.
    let x = dr && dr.right + 12 + w <= window.innerWidth - 8 ? dr.right + 12 : dr && dr.left - 12 - w >= 8 ? dr.left - 12 - w : d.cx + 12;
    x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    const y = Math.max(104, Math.min(window.innerHeight - 220, d.cy - 20));
    $float.innerHTML = `<div class="je-float" role="dialog" aria-label="New comment" style="left:${x}px;top:${y}px;width:${w}px">${composerHtml(d)}</div>`;
    $float.querySelector("textarea").focus();
  }
  /** Pins for this step's comments, and the hover box in comment mode. */
  function renderPins() {
    if (!stage || !stage.device) return;
    const pins = stage.device.querySelector(".pins");
    if (!pins) return;
    const j = cur(), s = frameSteps(j, S.tab)[S.step];
    const list = s ? commentsFor(j.id, S.version, s.n) : [];
    const shown = stage.live ? "live" : "mock";   // mock and live layouts differ: pin only on the source it was made on
    pins.innerHTML = list.map((c, k) => {
      const r = c.element && c.element.rect, pt = c.point || (r ? [r[0] + r[2] / 2, r[1]] : null);
      if (!pt || (c.source || "mock") !== shown) return "";
      const box = r && S.selC === c.id ? `<div class="je-pinbox" style="left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px"></div>` : "";
      return `${box}<button class="je-pin ${c.status}" data-act="pinC" data-cid="${esc(c.id)}" style="left:${pt[0]}px;top:${pt[1]}px" title="${esc(c.author)}: ${esc(c.text.slice(0, 120))}" ${S.selC === c.id ? 'aria-current="true"' : ""}>${k + 1}</button>`;
    }).join("") + (S.draft && S.draft.point && s && S.draft.step === s.n && S.draft.source === shown
      ? (S.draft.element && S.draft.element.rect ? `<div class="je-pinbox" style="left:${S.draft.element.rect[0]}px;top:${S.draft.element.rect[1]}px;width:${S.draft.element.rect[2]}px;height:${S.draft.element.rect[3]}px"></div>` : "")
        + `<span class="je-pin draft" style="left:${S.draft.point[0]}px;top:${S.draft.point[1]}px">+</span>` : "");
    stage.device.classList.toggle("commenting", S.commenting);
  }
  const cssPath = (el) => {
    const parts = [];
    for (let e = el, i = 0; e && e.nodeType === 1 && e.tagName !== "BODY" && i < 4; e = e.parentElement, i++) {
      if (e.id) { parts.unshift("#" + e.id); break; }
      const sib = e.parentElement ? [...e.parentElement.children].filter((x) => x.tagName === e.tagName) : [];
      parts.unshift(e.tagName.toLowerCase() + (e.classList[0] ? "." + e.classList[0] : "") + (sib.length > 1 ? `:nth-of-type(${sib.indexOf(e) + 1})` : ""));
    }
    return parts.join(" > ");
  };
  /** The element at (x, y) in viewport px: from a same-origin preview, or a tap box from the live run. */
  function pickAt(x, y) {
    if (stage.iframe) {
      try {
        const doc = stage.iframe.contentDocument;
        const el = doc && doc.elementFromPoint(x, y);
        if (el && el !== doc.body && el !== doc.documentElement) {
          const t = el.closest("[data-je-anchor]") || el, r = t.getBoundingClientRect();
          return { anchor: t.dataset ? t.dataset.jeAnchor || null : null, selector: cssPath(t), text: (t.innerText || t.textContent || "").trim().replace(/\s+/g, " ").slice(0, 80) || null, rect: [r.left, r.top, r.width, r.height].map(Math.round) };
        }
      } catch { /* cross-origin preview: point only */ }
    }
    const s = frameSteps(cur(), S.tab)[S.step];
    if (stage.live && s && s.beats) for (const [i, r] of Object.entries(stage.live.st.boxes || {})) {
      const b = s.beats[i];
      if (b && typeof b.tap === "string" && x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) return { anchor: b.tap, selector: null, text: null, rect: r.map(Math.round) };
    }
    return null;
  }
  const devicePoint = (e) => { const r = stage.device.getBoundingClientRect(); return [(e.clientX - r.left) / stage.scale, (e.clientY - r.top) / stage.scale]; };
  app.addEventListener("pointermove", (e) => {
    if (!S.commenting || !stage || !stage.device || !e.target.closest(".je-device .overlay")) return;
    const [x, y] = devicePoint(e), el = pickAt(x, y), box = stage.device.querySelector(".je-pick");
    if (!box) return;
    if (el && el.rect) Object.assign(box.style, { display: "block", left: el.rect[0] + "px", top: el.rect[1] + "px", width: el.rect[2] + "px", height: el.rect[3] + "px" });
    else box.style.display = "none";
  });
  function startDraft(e) {
    const j = cur(), s = frameSteps(j, S.tab)[S.step];
    if (!s) return;
    const [x, y] = devicePoint(e), el = pickAt(x, y);
    const f = P.tl.at(P.t), g = P.tl.segments[f.beat];
    const live = !!stage.live;
    P.playing = false; P.jplay = false;
    S.draft = { journey: j.id, version: S.version, source: live ? "live" : "mock", frame: S.tab, step: s.n,
      beat: g && !(live && stage.videoEl) ? g.i : null, t: Math.round(P.t), point: [Math.round(x), Math.round(y)], element: el,
      ref: $body.querySelector(".je-ref-text")?.textContent ?? `${j.id} · step ${s.n}`,
      desc: el ? [el.anchor, el.text && `“${el.text}”`].filter(Boolean).join(" ") || el.selector : "this point", cx: e.clientX, cy: e.clientY };
    S.commenting = false;
    render();
  }
  async function saveDraft() {
    const ta = app.querySelector('[data-in="draftText"]'), au = app.querySelector('[data-in="author"]');
    const text = ta && ta.value.trim();
    if (!text) { if (ta) ta.focus(); return; }
    if (au && au.value.trim()) savePref("journeys-author", au.value.trim());
    const { desc, cx, cy, inline, error, text: _t, ...c } = S.draft;
    try { await reviewAction({ op: "add", comment: { ...c, text, author: author() } }); S.draft = null; $float.innerHTML = ""; }
    catch (err) { S.draft = { ...S.draft, text, error: err.message }; $float.innerHTML = ""; }
    render();
  }

  function evidenceSection(L) {
    const rec = L.rec, st = L.st;
    const status = st ? ({ passed: "Passed", failed: "Failed", "not run": "Not reached" }[st.status] || st.status) : null;
    return `<section class="je-evidence" aria-label="Evidence"><h2 class="je-kicker" style="padding-bottom:4px">Live evidence</h2>
      ${rec ? `<p class="je-muted" style="font-size:12px;margin:0">${esc(rec.source === "drift" ? "Drift walk" : "Playwright run")}, ${esc(when(rec.at))}${rec.commit ? ` · ${esc(rec.commit)}` : ""}</p>` : ""}
      ${L.ok ? `<p style="margin:4px 0 0">Step: <b class="${st.status === "passed" ? "je-ok" : st.status === "failed" ? "je-bad" : ""}">${esc(status)}</b></p>` : `<p style="margin:4px 0 0">Showing the mock: ${esc(L.why)}.</p>`}
      ${st && st.error ? `<p class="je-err">${esc(st.error)}</p>` : ""}
      ${L.ok ? `<p class="je-muted" style="font-size:12px;line-height:16px;margin:6px 0 0">${videoOn(cur()) && st.start != null && st.end != null
        ? `The recording of this step, ${rec.paced ? "at the mock's pace" : "at the app's real speed"}.${Object.keys(st.taps || {}).length ? " Taps show where and when the run clicked." : ""} V shows the screenshots.`
        : `Screenshots from the run: at step start, after each action, and at step end. Taps show where the run clicked.${rec.video ? (st.start != null && st.end != null ? " V shows the video." : " This step has no place in the video.") : ""}`}</p>` : ""}
    </section>`;
  }

  function renderStage(s, frame, j) {
    const vp = D.surfaces[frame].viewport;
    if (!stage.device) {
      stage.slot.innerHTML = `<div class="je-device ${vp.width < 600 ? "round" : "flat"}"><div class="layer"></div><div class="chrome"><div class="je-kb"></div><div class="je-press"></div><div class="je-tap"></div></div><div class="overlay"></div></div>`;
      stage.device = stage.slot.firstElementChild;
      const kb = stage.device.querySelector(".je-kb");
      const rows = ["qwertyuiop", "asdfghjkl", "⇧zxcvbnm⌫", "␣"];
      kb.innerHTML = `<div class="sugg"><span>the</span><span>and</span><span>I</span></div>` + rows.map((r) => `<div class="row">${[...r].map((c) => c === "␣" ? `<span class="k mod">123</span><span class="k" data-k=" " style="flex:1">space</span><span class="k mod" style="width:88px">return</span>` : `<span class="k ${"⇧⌫".includes(c) ? "mod" : ""}" data-k="${c}">${c}</span>`).join("")}</div>`).join("");
      Object.assign(kb.style, { height: KB_H + "px", width: vp.width + "px" });
    }
    const layer = stage.device.querySelector(".layer"), overlay = stage.device.querySelector(".overlay");
    stage.kbOn = vp.width < 600;
    if (!s) { clearTimeout(stage.swapTimer); layer.innerHTML = ""; overlay.innerHTML = ""; stage.src = null; stage.iframe = null; stage.live = null; stage.pending = null; stage.error = null; layoutStage(); return; }
    const L = S.source === "live" ? liveFor(j, s) : null;
    stage.live = L && L.ok ? L : null;
    stage.liveWhy = L && !L.ok ? L.why : null;
    if (stage.live) {
      const { rec, st } = stage.live;
      const useVideo = videoOn(j) && st.start != null && st.end != null;
      const src = useVideo ? "video:" + rec.video : "img:" + st.n + ":" + rec.run;
      if (stage.src !== src) {
        layer.innerHTML = useVideo
          ? `<video class="je-live" muted playsinline preload="auto" width="${vp.width}" height="${vp.height}" src="${esc(evUrl(rec.video))}"></video>`
          : `<img class="je-live" alt="${esc(s.screen ? s.screen.name : "Step")} on the real app" width="${vp.width}" height="${vp.height}">`;
        stage.src = src;
        // Preload this step's captures so stepping through beats does not flicker.
        if (!useVideo) [st.startShot, st.shot, ...Object.values(st.beats || {})].filter(Boolean).forEach((p) => { new Image().src = evUrl(p); });
      }
      clearTimeout(stage.swapTimer);
      stage.iframe = null; stage.anchors = {}; stage.pending = null; stage.error = null;
      stage.videoEl = useVideo ? layer.firstElementChild : null;
      stage.imgEl = useVideo ? null : layer.firstElementChild;
      if (stage.videoEl) {
        const v = stage.videoEl, seekTo = st.start / 1000;
        const go = () => { if (Math.abs(v.currentTime - seekTo) > 0.05) v.currentTime = seekTo; if (P.playing) v.play().catch(() => {}); };
        if (v.readyState >= 1) go(); else v.addEventListener("loadedmetadata", go, { once: true });
      }
      overlay.innerHTML = (s.highlight ? `<div class="je-hl" data-hl><span>${esc(s.highlight.text)}</span></div>` : "") + `<div class="pins"></div><div class="je-pick"></div>`;
      stage.hl = s.highlight || null;
      layoutStage();
      return;
    }
    stage.videoEl = null; stage.imgEl = null;
    // The screen on show is the one the beats have reached, which may not be the one the step starts on.
    const f0 = P.tl.at(P.t), scr = shownScreen(s, f0), kind = shownKind(s, scr);
    stage.shown = scr ? scr.name : null;
    if (kind === "preview") {
      const url = new URL(scr.preview, baseUrl);
      const bare = url.href.split("#")[0];
      const msg = frameMsg(j, s, f0);
      url.hash = "je=" + encodeURIComponent(JSON.stringify(msg));
      if (stage.src !== bare || !stage.iframe || !stage.iframe.isConnected) {
        // A different page. What is on show stays until the new page has rendered, so there is no blank or
        // default-screen flash: the new iframe loads hidden, and reveal() swaps them.
        const old = [...layer.children];
        const fr = document.createElement("iframe");
        fr.width = vp.width; fr.height = vp.height;
        if (old.length) fr.className = "pending";
        layer.append(fr);
        stage.iframe = fr;
        stage.anchors = {}; stage.error = null;
        clearTimeout(stage.swapTimer);
        stage.pending = old.length ? fr : null;
        stage.reveal = () => {
          if (stage.pending !== fr) return;
          clearTimeout(stage.swapTimer);
          stage.pending = null;
          old.forEach((el) => el.remove());
          fr.classList.remove("pending");
          P.last = 0;
        };
        if (stage.pending) stage.swapTimer = setTimeout(stage.reveal, SWAP_MAX);
        fr.addEventListener("load", () => {
          if (stage.iframe !== fr) return;
          P.sent = null; drawFrame();
          if (stage.pending === fr) { clearTimeout(stage.swapTimer); stage.swapTimer = setTimeout(stage.reveal, SWAP_AFTER_LOAD); }
        });
        fr.src = url.href;
        stage.src = bare;
      }
      // Same page, another screen or step: the document stays, and drawFrame posts the new message.
      stage.iframe.title = `${scr.name} preview`;
      P.sent = null;
    } else {
      clearTimeout(stage.swapTimer);
      stage.src = null; stage.iframe = null; stage.anchors = {}; stage.pending = null; stage.error = null;
      const users = scr ? screenUsers(M, scr.name).length : 0;
      layer.innerHTML = {
        gap: `<div class="card gap"><span class="je-kicker">Missing screen</span><span class="title">${esc(scr && scr.name)}</span><span class="je-muted">${users > 1 ? `Needed by ${users} journeys.` : "Needed by this journey only."}</span></div>`,
        built: `<div class="card"><span class="je-kicker">Built screen, no preview linked</span><span class="title">${esc(scr && scr.name)}</span><span class="je-muted">Add a preview URL to this screen in the journeys file to render it here.</span></div>`,
        background: `<div class="card"><span class="je-kicker">No screen needed</span><span style="font-size:16px;line-height:22px">Runs in the background. ${esc(D.project.subject || "The user")} sees only the result.</span></div>`,
        unnamed: `<div class="card"><span class="je-kicker">No screen named</span><span style="font-size:16px;line-height:22px">This step happens on ${esc(surfaceText(s))} but names no screen.</span></div>`,
      }[kind] || "";
    }
    // The callout marks a place on the step's own screen: it goes once a screen beat has moved on.
    const hl = s.highlight && (!s.screen || !scr || scr.name === s.screen.name) ? s.highlight : null;
    overlay.innerHTML = (hl ? `<div class="je-hl" data-hl><span>${esc(hl.text)}</span></div>` : "") + `<div class="je-stage-err" role="alert" hidden></div><div class="pins"></div><div class="je-pick"></div>`;
    stage.hl = hl;
    showError();
    layoutStage();
  }

  /** A preview that failed to render says so over the screen, until a later render succeeds. */
  function showError() {
    const el = stage && stage.device && stage.device.querySelector(".je-stage-err");
    if (!el) return;
    el.hidden = !stage.error;
    el.innerHTML = stage.error ? `<span class="je-kicker">Preview error</span><span class="title">${esc(stage.shown || "This screen")} failed to render</span><code>${esc(stage.error)}</code><span class="hint">The screen behind may be stale. The browser console of the preview page has the stack.</span>` : "";
  }

  /** The screen at frame f of step s: the one its beats have changed to, or the step's own. { name, ...screen } or null. */
  const shownScreen = (s, f) => {
    const name = (f && f.screen) || (s.screen && s.screen.name);
    return name && D.screens[name] ? { name, ...D.screens[name] } : null;
  };
  const shownKind = (s, scr) => (!scr || (s.screen && scr.name === s.screen.name) ? s.kind : scr.status === "missing" ? "gap" : scr.preview ? "preview" : "built");
  // The message a preview receives. screen is the screen current at this moment (a screen beat changes it
  // within a step); fixtures is project.json's sample data, the same on every step.
  // start is the journey's own start, when it has one. chrome.theme is the surface's color scheme, the one the
  // tests record in: it does not follow the explorer's theme.
  const journeyStart = (j) => j.start || (rawJourney(j) || {}).start;
  const frameMsg = (j, s, f) => ({ type: "journeys:step", journey: j.id, step: s.n, screen: (shownScreen(s, f) || {}).name,
    state: f.state, ext: s.ext || {}, ...(D.fixtures ? { fixtures: D.fixtures } : {}), ...(journeyStart(j) ? { start: journeyStart(j) } : {}),
    chrome: { keyboard: stage && stage.kbOn ? Math.round(KB_H * f.keyboard) : 0, theme: (D.surfaces[S.tab] || {}).colorScheme === "dark" ? "dark" : "light" } });

  function layoutStage() {
    if (!stage || !stage.device) return;
    const vp = D.surfaces[S.tab] && D.surfaces[S.tab].viewport;
    if (!vp) return;
    const r = stage.slot.getBoundingClientRect();
    const sc = Math.max(0.2, Math.min(1, r.width / vp.width, r.height / vp.height));
    stage.scale = sc;
    stage.device.style.width = Math.round(vp.width * sc) + "px";
    stage.device.style.height = Math.round(vp.height * sc) + "px";
    stage.device.querySelectorAll(".chrome, .overlay").forEach((el) => Object.assign(el.style, { width: vp.width + "px", height: vp.height + "px", transform: `scale(${sc})` }));
    stage.device.querySelectorAll(".layer iframe").forEach((el) => { el.style.transform = `scale(${sc})`; });
    stage.device.querySelectorAll(".je-live").forEach((el) => { el.style.transform = `scale(${sc})`; });
    const hl = stage.device.querySelector("[data-hl]");
    if (hl && stage.hl) Object.assign(hl.style, { left: stage.hl.x + "px", top: stage.hl.y + "px", width: stage.hl.w + "px", height: stage.hl.h + "px" });
    drawFrame();
  }

  // Anchors reported by the preview page (elements with data-je-anchor).
  window.addEventListener("message", (e) => {
    if (!stage || !stage.iframe || e.source !== stage.iframe.contentWindow) return;
    // Anchors follow every successful render: they clear an error, and show a page that was loading behind another.
    if (e.data && e.data.type === "journeys:anchors" && e.data.anchors) {
      stage.anchors = e.data.anchors;
      if (stage.error) { stage.error = null; showError(); }
      if (stage.pending) stage.reveal();
    } else if (e.data && e.data.type === "journeys:error") {
      stage.error = String(e.data.message || "The page threw while rendering.");
      showError();
      if (stage.pending) stage.reveal();
    }
  });
  const anchorRect = (s, target, beat) => {
    if (target && typeof target === "object") return [target.x - 22, target.y - 22, 44, 44];
    if (stage.live && stage.live.st.boxes && stage.live.st.boxes[beat]) return stage.live.st.boxes[beat];
    const scr = D.screens[stage.shown] || s.screen;
    const r = (stage.anchors && stage.anchors[target]) || (scr && scr.anchors && scr.anchors[target]);
    if (r) return r;
    const vp = D.surfaces[S.tab].viewport;
    return [vp.width / 2 - 50, vp.height / 2 - 22, 100, 44];
  };

  /** The tap to draw over the Live video at its current time: { rect, p } or null. A tap clicked at c shows over the beat's length before c. */
  const videoTap = (s) => {
    const st = stage.live.st, v = stage.videoEl;
    const t = v.readyState >= 1 ? v.currentTime * 1000 : st.start + P.t;
    let hit = null;
    for (const [i, c] of Object.entries(st.taps || {})) {
      const b = s.beats && s.beats[i];
      if (!b || b.tap === undefined || typeof c !== "number") continue;
      const d = duration(b) || 360;
      if (t < c - d || t >= c || (hit && hit.c > c)) continue;
      const box = st.boxes && st.boxes[i], pt = b.tap && typeof b.tap === "object" ? b.tap : null;
      const rect = box && box[2] > 0 && box[3] > 0 ? box : pt ? [pt.x - 22, pt.y - 22, 44, 44] : box ? [box[0] - 22, box[1] - 22, 44, 44] : null;
      if (rect) hit = { c, rect, p: (t - (c - d)) / d };
    }
    return hit;
  };

  function drawFrame() {
    if (S.view !== "journey" || S.tab === "def" || !stage || !stage.device || !P.tl) return;
    const j = cur(), s = frameSteps(j, S.tab)[S.step];
    if (!s) return;
    const tl = P.tl, f = tl.at(P.t);
    // A screen beat changed the screen: show that screen's preview (or its gap card).
    if (!stage.live && ((shownScreen(s, f) || {}).name || null) !== (stage.shown || null)) { renderStage(s, S.tab, j); renderPins(); return; }
    // Live captures: the screen at step start, after each action beat as it completes, and at step end.
    if (stage.imgEl && stage.live) {
      const st = stage.live.st;
      let p = st.startShot || st.shot;
      if (P.t >= tl.total && st.shot) p = st.shot;
      else for (const g of tl.segments) if (g.start + g.d <= P.t && st.beats && st.beats[g.i]) p = st.beats[g.i];
      const url = evUrl(p);
      if (stage.imgEl.getAttribute("src") !== url) stage.imgEl.setAttribute("src", url);
    }
    if (stage.videoEl && stage.live) {
      const v = stage.videoEl, want = (stage.live.st.start + P.t) / 1000;
      v.playbackRate = P.speed;
      if (P.playing && P.t < tl.total) { if (v.paused) v.play().catch(() => {}); if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want; }
      else { if (!v.paused) v.pause(); if (v.readyState >= 1 && Math.abs(v.currentTime - want) > 0.04) v.currentTime = want; }
    }
    // Send state to the preview when it changes.
    if (stage.iframe && stage.iframe.contentWindow) {
      const msg = frameMsg(j, s, f), k = JSON.stringify(msg);
      if (k !== P.sent) { P.sent = k; stage.iframe.contentWindow.postMessage(msg, "*"); }
    }
    // Chrome: keyboard and tap.
    const kb = stage.device.querySelector(".je-kb");
    const vp = D.surfaces[S.tab].viewport;
    kb.style.display = stage.kbOn && !stage.live && f.keyboard > 0 ? "flex" : "none";
    kb.style.top = (vp.height - KB_H * f.keyboard) + "px";
    kb.querySelectorAll("[data-k]").forEach((el) => el.classList.toggle("on", !!f.key && el.dataset.k === f.key));
    const press = stage.device.querySelector(".je-press"), tap = stage.device.querySelector(".je-tap");
    // Over Live video the marker follows the recorded tap times; elsewhere, the beats.
    const mark = stage.videoEl && stage.live ? videoTap(s) : f.tap ? { rect: anchorRect(s, f.tap.target, f.beat), p: f.tap.p } : null;
    if (mark) {
      const [x, y, w, h] = mark.rect, p = mark.p;
      Object.assign(press.style, { display: "block", left: x + "px", top: y + "px", width: w + "px", height: h + "px", opacity: p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55), transform: `scale(${p < 0.3 ? 0.97 : 1})` });
      Object.assign(tap.style, { display: "block", left: x + w / 2 - 24 + "px", top: y + h / 2 - 24 + "px", opacity: 0.9 * (1 - p), transform: `scale(${0.55 + 0.7 * p})` });
    } else { press.style.display = "none"; tap.style.display = "none"; }
    // Steps without beats fade in.
    const layer = stage.device.querySelector(".layer");
    const enter = tl.segments.length ? 1 : Math.min(1, P.t / 260);
    layer.style.opacity = enter; layer.style.transform = `translateY(${Math.round((1 - enter) * 12)}px)`;
    // Player bar.
    const atEnd = P.t >= tl.total;
    const pb = stage.el.querySelector('[data-act="play"]');
    if (pb) pb.firstElementChild.textContent = P.playing ? "Pause" : atEnd ? "Replay" : "Play";
    const segs = stage.el.querySelectorAll(".je-player .seg");
    if (tl.segments.some((g) => g.d > 0)) segs.forEach((el) => {
      const g = tl.segments[+el.dataset.seg];
      const fill = P.t >= g.start + g.d ? 1 : P.t <= g.start ? 0 : (P.t - g.start) / g.d;
      el.firstElementChild.style.width = Math.round(fill * 100) + "%";
      el.classList.toggle("cur", g.i === f.beat);
    });
    else if (segs[0]) segs[0].firstElementChild.style.width = (atEnd ? 100 : Math.round(Math.min(1, P.t / 260) * 100)) + "%";
    const g = tl.segments[f.beat];
    const info = stage.el.querySelector(".je-player .info");
    if (info) { info.querySelector(".cur").textContent = g ? `${g.i + 1}. ${g.label}` : ""; info.querySelector(".time").textContent = tl.segments.length ? `${fmt(P.t)} / ${fmt(tl.total)}` : ""; }
    $body.querySelectorAll(".je-beats [data-b]").forEach((el) => el.setAttribute("aria-current", String(+el.dataset.b === f.beat)));
    const ref = $body.querySelector(".je-ref-text");
    if (ref && g) {
      const text = `${j.id} · step ${s.n} · beat ${g.i + 1} of ${tl.segments.length} (${g.label}) · ${fmt(P.t)}`;
      if (ref.textContent !== text) ref.textContent = text;
    }
    const jb = stage.el.querySelector('[data-act="jplay"]');
    if (jb) { jb.firstElementChild.textContent = P.jplay ? "Stop journey" : "Play journey"; jb.setAttribute("aria-pressed", String(P.jplay)); }
  }

  function tick(now) {
    P.raf = 0;
    if (S.view !== "journey" || S.tab === "def" || !P.tl) return;
    const dt = P.last ? Math.min(100, now - P.last) : 0;
    P.last = now;
    // The clock waits while the next page loads behind the one on show.
    if (P.playing && !(stage && stage.pending)) {
      P.t = Math.min(P.tl.total || 260, P.t + dt * P.speed);
      if (P.t >= (P.tl.total || 260)) {
        if (!P.jplay) P.playing = false;
        else {
          const steps = frameSteps(cur(), S.tab), s = steps[S.step];
          if (!P.endAt) P.endAt = now + dwellFor(s) / P.speed;
          if (now >= P.endAt) {
            if (S.step < steps.length - 1) { set({ step: S.step + 1 }); return; }
            P.jplay = false; P.playing = false;
          }
        }
      }
    }
    drawFrame();
    if (P.playing) P.raf = requestAnimationFrame(tick);
  }
  function startLoop() { if (!P.raf) { P.last = 0; P.raf = requestAnimationFrame(tick); } }
  const seek = (ms) => { P.playing = false; P.jplay = false; P.endAt = 0; P.t = Math.max(0, Math.min(P.tl.total, ms)); drawFrame(); };
  const togglePlay = () => {
    if (!P.tl) return;
    if (P.playing) { P.playing = false; P.jplay = false; }
    else { if (P.t >= P.tl.total) P.t = 0; P.endAt = 0; P.playing = true; startLoop(); }
    drawFrame();
  };
  const toggleJourney = () => {
    if (P.jplay) { P.jplay = false; P.playing = false; drawFrame(); return; }
    const steps = frameSteps(cur(), S.tab);
    P.jplay = true;
    if (S.step >= steps.length - 1 || S.step === 0) { P.key = null; set({ step: 0 }); P.jplay = true; }
    else { P.t = 0; P.endAt = 0; P.playing = true; startLoop(); }
    P.playing = true; startLoop(); drawFrame();
  };
  const stepBeat = (d) => {
    const tl = P.tl; if (!tl || !tl.segments.length) return;
    const b = tl.at(P.t).beat;
    const k = Math.max(0, Math.min(tl.segments.length - 1, b + d));
    const g = tl.segments[k];
    seek(g.start + (g.d ? Math.min(g.d - 1, Math.max(1, g.d * 0.5)) : 0));
  };
  // Seek by clicking or dragging on the segment bar.
  const segSeek = (e) => {
    const el = e.target.closest(".je-player .seg[data-seg]");
    if (!el) return false;
    const g = P.tl.segments[+el.dataset.seg], r = el.getBoundingClientRect();
    seek(g.start + g.d * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
    return true;
  };
  app.addEventListener("pointerdown", (e) => { if (segSeek(e) || e.target.closest(".je-menu")) e.preventDefault(); });   // the menu must not take the focus from the field
  app.addEventListener("focusin", (e) => { if (!quietFocus && e.target.dataset && e.target.dataset.in === "q") { S.menu = true; S.mi = -1; renderMenu(); } });
  app.addEventListener("focusout", (e) => { if (e.target.dataset && e.target.dataset.in === "q" && S.menu) { S.menu = false; renderMenu(); } });
  app.addEventListener("pointermove", (e) => { if (e.buttons === 1) segSeek(e); });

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
    if (S.commenting && e.target.closest(".je-device .overlay") && !e.target.closest(".je-pin")) { startDraft(e); return; }
    const t = e.target.closest("[data-act]");
    if (!t || !app.contains(t)) return;
    const a = t.dataset.act;
    if (a === "palClose" && e.target !== t) return; // clicks inside the dialog
    switch (a) {
      case "home": goHome(true); break;
      case "group": setGroup(t.dataset.group); goHome(); break;
      case "sug": pickSug(+t.dataset.i); break;
      case "untok": { const w = qWords(); w.splice(+t.dataset.i, 1); S.q = w.join(" "); S.sel = -1; render(); break; }
      case "clearQ": S.q = ""; S.sel = -1; render(); { const f = $head.querySelector('[data-in="q"]'); if (f) { quietFocus = true; f.focus(); quietFocus = false; } } break;
      case "focusQ": { const f = $head.querySelector('[data-in="q"]'); if (f && document.activeElement !== f) f.focus(); break; }
      case "tok": { const fam = t.dataset.fam.split(" ").map(canon), on = hasTok(t.dataset.tok); retok((c) => fam.includes(c), on ? null : t.dataset.tok); render(); break; }
      case "about": S.about = !S.about; try { sessionStorage.setItem("journeys-about", S.about ? "1" : "0"); } catch { /* private mode */ } render(); break;
      case "open": openJourney(t.dataset.id, undefined, t.dataset.version); break;
      case "version": switchVersion(t.dataset.v); break;
      case "view": {
        const j = cur();
        if (t.dataset.v === "def") set({ tab: "def", step: 0 });
        else if (j.frames.length) set({ tab: j.frames.includes(S.lastFrame) ? S.lastFrame : j.frames[0], step: 0 });
        break;
      }
      case "surface": S.lastFrame = t.dataset.frame; set({ tab: t.dataset.frame, step: 0 }); break;
      case "commentMode": S.commenting = !S.commenting; S.draft = null; if (S.commenting) { P.playing = false; P.jplay = false; } render(); break;
      case "commentJourney": S.draft = { journey: S.id, version: S.version, source: S.source, step: null, beat: null, t: null, point: null, element: null, inline: true }; render(); { const ta = app.querySelector('[data-in="draftText"]'); if (ta) ta.focus(); } break;
      case "cancelDraft": S.draft = null; render(); break;
      case "saveDraft": saveDraft(); break;
      case "replyC": S.reply = t.dataset.cid; render(); { const ta = app.querySelector('[data-in="replyText"]'); if (ta) ta.focus(); } break;
      case "cancelReply": S.reply = null; render(); break;
      case "sendReply": {
        const ta = app.querySelector('[data-in="replyText"]'), text = ta && ta.value.trim();
        if (!text) break;
        reviewAction({ op: "reply", id: t.dataset.cid, text, author: author() }).then(() => { S.reply = null; render(); }, (err) => alert(err.message));
        break;
      }
      case "statusC": reviewAction({ op: "status", id: t.dataset.cid, status: t.dataset.v, author: author() }).then(render, (err) => alert(err.message)); break;
      case "pinC": case "jumpC": {
        const c = RV.comments.find((x) => x.id === t.dataset.cid);
        if (!c) break;
        S.selC = c.id;
        if (a === "jumpC" || a === "pinC") {
          if (c.source !== S.source && (c.source === "mock" || hasEvidence)) { S.source = c.source; P.key = null; }
          render();
          if (c.t != null) seek(c.t);
          renderPins();
          const el = $body.querySelector(`.je-comment[data-cid="${CSS.escape(c.id)}"]`);
          if (el) el.scrollIntoView({ block: "nearest" });
        }
        break;
      }
      case "copyComments": {
        const text = JSON.stringify({ journeysReview: 1, batch: RV.batch, comments: RV.comments }, null, 2);
        const note = $body.querySelector(".je-copied-c");
        const done = () => { if (note) note.textContent = "Copied. Paste it to Claude, who runs: journeys comments import"; };
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(done, () => { prompt("Copy these comments:", text); });
        break;
      }
      case "source": S.source = t.dataset.v; savePref("journeys-source", S.source); P.key = null; render(); break;
      case "liveVideo": setVideo(t.dataset.v === "1"); break;
      case "theme": { const m = THEMES[(THEMES.indexOf(themePref()) + 1) % THEMES.length]; try { localStorage.setItem("journeys-theme", m); } catch {} applyTheme(); renderHeader(); break; }
      case "walk": S.lastFrame = t.dataset.frame; set({ tab: t.dataset.frame, step: +t.dataset.n || 0 }); break;
      case "step": P.jplay = false; set({ step: +t.dataset.n }); break;
      case "play": togglePlay(); break;
      case "jplay": toggleJourney(); break;
      case "speed": P.speed = +t.dataset.v; t.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === t))); break;
      case "beat": { const g = P.tl.segments[+t.dataset.b]; seek(g.start + (g.d ? Math.min(g.d - 1, Math.max(1, g.d * 0.5)) : 0)); break; }
      case "copyRef": { const ref = $body.querySelector(".je-ref-text"), note = $body.querySelector(".je-copied");
        const done = () => { t.innerHTML = ICON.check; setTimeout(() => { if (t.isConnected) t.innerHTML = ICON.copy; }, 1500); if (note) note.textContent = "Copied. Paste it into a comment."; };
        const selectReference = () => {
          ref.focus();
          const range = document.createRange();
          range.selectNodeContents(ref);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        };
        (navigator.clipboard ? navigator.clipboard.writeText(ref.textContent) : Promise.reject()).then(done, selectReference);
        break; }
      case "prevS": P.jplay = false; set({ step: Math.max(0, S.step - 1) }); break;
      case "nextS": P.jplay = false; set({ step: S.step + 1 }); break;
      case "prevJ": stepJourney(-1); break;
      case "nextJ": stepJourney(1); break;
      case "pal": set({ pal: true, palQ: "", palI: 0 }); break;
      case "palClose": set({ pal: false }); break;
    }
  });
  app.addEventListener("input", (e) => {
    const k = e.target.dataset && e.target.dataset.in;
    // The field is in the bar, which is not redrawn here, so typing keeps its focus and caret.
    // Typing only changes the suggestions. The table waits for Enter.
    if (k === "q") { S.typed = e.target.value; S.menu = true; S.mi = -1; renderMenu(); }
    else if (k === "palQ") { S.palQ = e.target.value; S.palI = 0; renderPal(); }
  });
  app.addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.in;
    if (k === "group") { setGroup(e.target.value); render(); }
    else if (k === "surface") { S.lastFrame = e.target.value; set({ tab: e.target.value, step: 0 }); }
  });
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
    if (e.key === "Escape" && (S.draft || S.commenting || S.reply)) { S.draft = null; S.commenting = false; S.reply = null; render(); return; }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.dataset) {
      if (e.target.dataset.in === "draftText") { e.preventDefault(); saveDraft(); return; }
      if (e.target.dataset.in === "replyText") { e.preventDefault(); const b = app.querySelector('[data-act="sendReply"]'); if (b) b.click(); return; }
    }
    const tag = e.target.tagName;
    if (S.view === "home" && !(e.metaKey || e.ctrlKey || e.altKey)) {
      // The list: / goes to the filter field; ↑ ↓ move the mark and Enter opens it, in the field or out of it.
      const inQ = !!e.target.dataset && e.target.dataset.in === "q", free = !["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(tag);
      const field = $head.querySelector('[data-in="q"]');
      if (e.key === "/" && !inQ && tag !== "INPUT" && tag !== "TEXTAREA" && field) { e.preventDefault(); field.focus(); field.select(); return; }
      if (inQ) {
        // While the menu is open the arrows are its own; Enter or Tab takes the marked suggestion, and Enter alone applies the text.
        const open = menuItems.length > 0;
        if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); S.mi = Math.max(-1, Math.min(menuItems.length - 1, S.mi + (e.key === "ArrowDown" ? 1 : -1))); renderMenu(); return; }
        if (open && (e.key === "Enter" || e.key === "Tab") && (S.mi >= 0 || (e.key === "Tab" && curWord()))) { e.preventDefault(); pickSug(Math.max(0, S.mi)); return; }
        if (e.key === "Enter" && S.typed.trim()) { e.preventDefault(); commitDraft(); return; }
        if (e.key === "Backspace" && !field.value && S.q) { e.preventDefault(); const w = qWords(); w.pop(); S.q = w.join(" "); S.sel = -1; render(); return; }
        if (e.key === "Escape") { e.preventDefault(); if (open) { S.menu = false; renderMenu(); } else if (S.typed) { S.typed = ""; field.value = ""; } else field.blur(); return; }
      }
      // From a button (a filter just clicked, a chip's ×) the arrows move through the rows too; the focus leaves the button so Enter opens the row.
      if ((inQ || free || tag === "BUTTON") && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); if (tag === "BUTTON") app.focus(); moveSel(e.key === "ArrowDown" ? 1 : -1); return; }
      if ((inQ || free) && e.key === "Enter" && homeList[S.sel]) { e.preventDefault(); openJourney(homeList[S.sel].j.id, undefined, homeList[S.sel].v || undefined); return; }
    }
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (S.view !== "journey") return;
    const j = cur();
    const walk = S.tab !== "def";
    if (e.key === "ArrowRight" && walk) { e.preventDefault(); P.jplay = false; set({ step: S.step + 1 }); }
    else if (e.key === "ArrowLeft" && walk) { e.preventDefault(); P.jplay = false; set({ step: Math.max(0, S.step - 1) }); }
    else if (e.key === " " && walk) { e.preventDefault(); togglePlay(); }
    else if (e.key === "," && walk) stepBeat(-1);
    else if (e.key === "." && walk) stepBeat(1);
    else if (e.key.toLowerCase() === "j" && walk) toggleJourney();
    else if (e.key.toLowerCase() === "b" && batchKind(S.id) && V.before) switchVersion(otherVersion());
    else if (e.key.toLowerCase() === "c" && walk) { S.commenting = !S.commenting; S.draft = null; if (S.commenting) { P.playing = false; P.jplay = false; } render(); }
    else if (e.key.toLowerCase() === "l" && walk && hasRun(j)) { S.source = S.source === "live" ? "mock" : "live"; savePref("journeys-source", S.source); P.key = null; render(); }
    else if (e.key.toLowerCase() === "v" && walk && canVideo(j)) setVideo(!videoOn(j));
    else if (e.key === "]") stepJourney(1);
    else if (e.key === "[") stepJourney(-1);
    else if (e.key === "Escape") goHome();
    else if (e.key === "1") set({ tab: "def", step: 0 });
    else if (e.key === "2" && j.frames.length && !walk) set({ tab: j.frames.includes(S.lastFrame) ? S.lastFrame : j.frames[0], step: 0 });
    else if (e.key.toLowerCase() === "s" && walk && j.frames.length > 1) { const f = j.frames[(j.frames.indexOf(S.tab) + 1) % j.frames.length]; S.lastFrame = f; set({ tab: f, step: 0 }); }
  });
  window.addEventListener("popstate", () => { fromHash(); render(); });
  window.addEventListener("hashchange", () => { fromHash(); render(); });

  applyTheme();
  fromHash();
  render();
  return { model: M, warnings: check.warnings };
}
