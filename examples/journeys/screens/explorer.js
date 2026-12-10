// The preview of the explorer's own screens, for the Journeys model in .journeys/ at the repo root.
//
// It does not draw a copy of the explorer: it mounts the real one (src/app/main.js, mount) on a small fixed product,
// the sample in ../sample/ (a frozen copy of the todo example with drafts, requests, History and comments). The data
// is ../sample/product.json, which ../sample/snapshot.mjs writes with the same code serve uses: GET /__product__'s
// answer for the sample ("base") and for named variants of it (a request claimed, a draft accepted, a branch decided).
//
// Each message names a screen, a screen state and the step's state. The state is facts about the data:
//   sample   the data set: "base" or a variant in product.json ("claimed", "accepted", "first-run", …)
//   uc       the sample's use case the page is on;  scenario  the Walkthrough's scenario
//   worker   "listening", "working" or "absent" (the header's Claude status)
//   typed    text being typed into the field the screen state has open (a type beat fills it)
// The screen state then says which route to open and what to click to get there (a form open, rows selected).
//
// The explorer talks to a stub of serve inside this page: GET /__product__ answers the data set, the event stream
// opens at once (or never, for "disconnected"), and POSTs answer what serve answered for the sample (Accept previews and
// Undo, from product.json) or a plain "done". Nothing is written anywhere: localStorage and the clipboard are stubbed too.
import { onJourneyStep } from "/src/screen-client.js";
import { mount } from "/src/app/main.js";
import { render } from "/src/vendor/preact-htm.js";

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const realFetch = window.fetch.bind(window);
const SAMPLE = new URL("../sample/", import.meta.url);
const BASE = new URL(".journeys/", SAMPLE).href;   // where the sample's own previews resolve (the todo app's screens)
const snapshot = realFetch(new URL("product.json", SAMPLE)).then((r) => r.json());

// ---- the stub of serve and of the browser's storage

const memory = new Map();
const storage = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, String(v)),
  removeItem: (k) => memory.delete(k), clear: () => memory.clear(), key: (i) => [...memory.keys()][i] ?? null, get length() { return memory.size; },
};
Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} }, configurable: true });

let current = { data: null, connected: true, answers: {} };

class StubSource {
  constructor() {
    this.onopen = this.onerror = null;
    this.closed = false;
    setTimeout(() => { if (!this.closed) (current.connected ? this.onopen : this.onerror)?.(); }, 30);
  }
  addEventListener() {}
  close() { this.closed = true; }
}
window.EventSource = StubSource;

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const DONE = { ok: true, history: { id: "h-new" }, writes: [] };

function answer(path, body) {
  const a = current.answers;
  if (a[path]) return a[path];
  const d = current.data.answers || {};
  if (path === "/__draft__" && body.action === "preview") {
    const key = Array.isArray(body.groups) ? `${body.id}:${[...body.groups].sort().join(",")}` : body.id;
    return d.preview?.[key] || { ok: false, errors: [`no preview for ${key} in the sample`] };
  }
  if (path === "/__undo__") return d.undo?.[body.history] || DONE;
  if (path === "/__request__" && body.action === "create") return { ok: true, request: { id: "rq-new", status: "queued", ...body } };
  return DONE;
}

window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, location.href);
  const method = (init.method || "GET").toUpperCase();
  if (url.pathname === "/__product__" && method === "GET") return json(current.data);
  if (method === "POST" && /^\/__\w+__$/.test(url.pathname)) return json(answer(url.pathname, JSON.parse(init.body || "{}")));
  return realFetch(input, init);
};

// ---- the data sets

/** a with the JSON merge patch p applied (RFC 7386, as snapshot.mjs writes it). */
function patch(a, p) {
  if (!isObj(p)) return p;
  const out = isObj(a) ? { ...a } : {};
  for (const [k, v] of Object.entries(p)) if (v === null) delete out[k]; else out[k] = patch(out[k], v);
  return out;
}

async function dataFor(plan) {
  const s = await snapshot;
  if (plan.sample !== "base" && !s.variants[plan.sample]) throw new Error(`No data set "${plan.sample}" in ../sample/product.json`);
  const data = plan.sample === "base" ? structuredClone(s.base) : patch(structuredClone(s.base), s.variants[plan.sample]);
  if (plan.worker) data.worker = { listening: plan.worker !== "absent", working: plan.worker === "working" ? 1 : 0 };
  return data;
}

// ---- what each screen state shows: a route and the clicks that open it

const DECIDE = "uc-lists-01:object:person:none";   // the branch uc-decide-01 decides (snapshot.mjs: DECIDE_ONE)
const q = (params) => { const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== "")).toString(); return s ? `?${s}` : ""; };
const ucRoute = (uc, tab, params = {}) => `#/uc/${encodeURIComponent(uc)}/${tab}${q(params)}`;
const row = (id) => `[data-cand="${CSS.escape(id)}"]`;

// Actions: { click: selector, text? } (the first visible match, by text when given), { check: selector, n },
// { key, mod }, { scroll: selector }, { select: selector, value }. typed: { into: selector, text }.
const SCREENS = {
  "Header": (p, ss, st) => {
    p.route = st.route || "#/inbox";
    if (ss === "working") { p.sample = st.sample || "claimed"; p.worker = "working"; }
    if (ss === "no-session") p.worker = "absent";
    if (ss === "disconnected") p.connected = false;
  },
  "Go to anything": (p, ss, st) => {
    p.route = st.route || "#/use-cases";
    p.actions.push({ key: "k", mod: true });
    p.typed = { into: ".ja-palette input", text: st.typed ?? (ss === "nothing" ? "zebra" : "share") };
  },
  "Inbox": (p, ss, st) => {
    const kind = st.kind ?? { later: "later", question: "requests", reply: "replies", outside: "outside", unreviewed: "unreviewed" }[ss];
    if (ss === "empty") { p.sample = st.sample || "first-run"; p.worker = st.worker || "listening"; }
    if (ss === "later") p.sample = st.sample || "later";
    if (ss === "outside") p.sample = st.sample || "outside";
    if (ss === "question" && st.sample === "failed") p.sample = "failed";
    p.route = `#/inbox${q({ kind })}`;
    if (st.answering) { p.actions.push({ click: '[data-item="request:rq-20261210-0002"] button', text: "Answer" }); p.typed = { into: '[aria-label="Your answer"]', text: st.typed ?? "" }; }
  },
  "Coverage": (p, ss, st) => {
    const uc = st.uc || "uc-lists-01";
    const target = st.key ? `${uc}:${st.key}` : DECIDE;
    p.route = `#/coverage${q({ uc: ["open", "selected", "reason", "rule-form", "partial"].includes(ss) && !st.q ? uc : null, q: st.q, by: ss === "by-candidate" ? "key" : null, tab: ss === "unpredicted" ? "unpredicted" : null })}`;
    if (ss === "empty") p.sample = st.sample || "decided-all";
    if (["selected", "rule-form", "partial"].includes(ss)) p.actions.push({ check: ".ja-cov-check", n: st.rows ?? 2 });
    if (ss === "reason" || st.form === "na") { p.actions.push({ click: `${row(target)} button`, text: "Not applicable" }); p.typed = { into: `${row(target)} input.ja-input`, text: st.typed ?? "" }; }
    if (st.form === "elsewhere") { p.actions.push({ click: `${row(target)} button`, text: "Elsewhere" }); if (st.elsewhere) p.actions.push({ select: `${row(target)} select`, value: st.elsewhere }); }
    if (ss === "rule-form") p.actions.push({ click: ".ja-cov-sel-bar button", text: "Make a rule" });
    if (ss === "partial") {
      p.actions.push({ click: ".ja-cov-sel-bar button", text: "Not applicable" }, { input: "#ja-cov-why", text: "Sam only shares with people on Todo." }, { click: ".ja-cov-sel button", text: "Save decisions" });
      p.answers["/__edit__"] = { ok: false, failed: [{ key: "after:list:private", error: "use-cases/uc-lists-01.json changed since the page loaded it" }] };
    }
    if (ss === "selected" && st.form === "na") { p.actions.push({ click: ".ja-cov-sel-bar button", text: "Not applicable" }); p.typed = { into: "#ja-cov-why", text: st.typed ?? "" }; }
  },
  "History": (p, ss) => {
    p.route = "#/history";
    if (ss === "empty") { p.sample = "first-run"; p.worker = "listening"; }
    if (ss === "refused") p.actions.push({ click: '[data-history="h-3"] button', text: "Undo" });
  },
  "Use cases": (p, ss, st) => {
    p.route = `#/use-cases${q({ goal: ss === "goal" ? st.goal || "household" : null })}`;
    if (ss === "new-from-claude") p.sample = st.sample || "interviewed";
    if (ss === "empty") p.sample = "first-run";
  },
  "Definition": (p, ss, st) => {
    const uc = st.uc || { unreviewed: "uc-reminders-01", comments: "uc-lists-01" }[ss] || "uc-tasks-03";
    p.route = ucRoute(uc, "definition");
    const step = st.step || "tick", field = st.field || (ss === "stale-warning" ? "response" : "action");
    if (ss === "stale-warning") p.sample = st.sample || "field-draft";
    if (["editing", "conflict", "stale-warning"].includes(ss)) {
      p.actions.push({ scroll: `#step-${step}` }, { click: `#step-${step} .ja-step-${field} .ja-pen` });
      p.typed = { into: `#step-${step} .ja-field-editing .ja-input`, text: st.typed ?? null };
    }
    if (ss === "conflict") {
      p.answers["/__edit__"] = { ok: false, conflict: { current: "Tick off each task; a ticked task moves to the bottom." } };
      p.actions.push({ input: `#step-${step} .ja-field-editing .ja-input`, text: st.typed || "Tick off each task as soon as it is done." }, { click: `#step-${step} .ja-field-editing button`, text: "Save" });
      p.typed = null;
    }
    if (ss === "unreviewed") p.actions.push({ scroll: ".ja-decisions" });
    if (ss === "comments") p.actions.push({ scroll: ".ja-comments" });
  },
  "Walkthrough": (p, ss, st) => {
    const uc = st.uc || { draft: "uc-tasks-02", confirm: "uc-tasks-02", "stale-draft": "uc-reminders-01", refused: "uc-lists-01", text: "uc-lists-03", missing: "uc-tasks-02" }[ss] || "uc-tasks-01";
    const scenario = st.scenario ?? {
      extension: "undo-add", draft: "draft:d-due-gaps:done-meanwhile", confirm: "draft:d-due-gaps:done-meanwhile",
      "stale-draft": "draft:d-snooze-copy:deleted-before", refused: "draft:d-share-link:link",
    }[ss];
    if (ss === "refused") p.sample = st.sample || "bad-draft";
    p.route = ucRoute(uc, "walkthrough", { s: scenario });
    const stepAt = st.at ?? (ss === "missing" ? 1 : null);
    if (stepAt != null) p.at = stepAt;
    if (ss === "confirm" || ss === "refused") {
      if (st.group != null) p.actions.push({ click: `.ja-draft-group[data-group="${st.group}"] button` });
      else p.actions.push({ click: ".ja-walk-draft .ja-btn-primary", text: "Accept" });
      // The confirm shows once serve's preview of the accept has come back.
      p.actions.push({ scroll: ".ja-walk-confirm" });
    }
    if (st.form === "reject" || st.form === "revise") {
      p.actions.push({ click: ".ja-walk-draft button", text: st.form === "reject" ? "Reject" : "Revise" });
      p.typed = { into: st.form === "reject" ? "#ja-reject-why" : ".ja-walk-draft .ja-ask-box", text: st.typed ?? "" };
    }
  },
  "Map": (p, ss, st) => {
    const uc = st.uc || { lanes: "uc-lists-01", "open-branch": "uc-lists-01", "stale-lane": "uc-reminders-01" }[ss] || "uc-tasks-02";
    p.sample = st.sample || { queued: "asked", working: "claimed", failed: "failed" }[ss] || "base";
    if (ss === "working") p.worker = "working";
    p.route = ucRoute(uc, "map");
    if (ss === "draft-lane" || ss === "stale-lane") p.actions.push({ scroll: ".ja-lane-draft" });
    if (ss === "open-branch") {
      const lane = `[data-open="${CSS.escape(st.key || "object:person:none")}"]`;
      p.actions.push({ scroll: lane }, { click: `${lane} .ja-chev` });
      if (st.form === "na") { p.actions.push({ click: `${lane} button`, text: "Not applicable" }); p.typed = { into: `${lane} input.ja-input`, text: st.typed ?? "" }; }
    }
    const asking = !st.form && st.typed != null;
    if (["queued", "working", "failed"].includes(ss) || asking) p.actions.push({ scroll: ".ja-ask-part" });
    if (asking) p.typed = { into: ".ja-ask-part .ja-ask-box", text: st.typed };
  },
  "Screens": (p) => { p.route = "#/screens"; },
  "Screen": (p, ss, st) => {
    p.route = `#/screen/${encodeURIComponent(st.name || "Today")}`;
    if (ss === "unreached" || ss === "not-drawn") p.actions.push({ scroll: `[data-state="${st.state || "offline"}"]` });
    if (ss === "not-drawn") p.actions.push({ wait: `[data-state="${st.state || "offline"}"] .ja-tone-stale` });
  },
  "Objects": (p) => { p.route = "#/objects"; },
  "Object": (p, ss, st) => {
    p.route = `#/object/${encodeURIComponent(st.object || "list")}`;
    if (st.sample) p.sample = st.sample;
    const tr = `[data-transition="${st.transition || "private>archived"}"]`;
    if (ss === "uncaused" || ss === "cause-form") p.actions.push({ scroll: tr });
    if (ss === "cause-form") p.actions.push({ click: `${tr} button`, text: "Set its cause" });
  },
  "Conditions": (p, ss, st) => {
    p.route = `#/conditions${q({ c: ss === "list" && !st.c ? null : st.c || "storage-full" })}`;
    if (st.sample) p.sample = st.sample;
    if (ss === "scope-form") p.actions.push({ click: ".ja-cond-detail button", text: "Edit scope" });
  },
  "Built file": (p, ss, st) => {
    p.built = true;
    p.route = ucRoute(st.uc || "uc-lists-01", "walkthrough");
    if (ss === "comment-form" || ss === "copied") {
      p.actions.push({ scroll: ".ja-comment-form" });
      p.typed = { into: ".ja-comment-box", text: st.typed ?? "" };
    }
    if (ss === "copied") { p.actions.push({ click: ".ja-comment-form button", text: "Copy comments" }); p.typed = null; }
  },
};

/** The states this page draws, by screen (the explorer marks a state that is not here "Not drawn"). */
const DRAWN = {
  "Header": ["listening", "working", "no-session", "disconnected"],
  "Go to anything": ["results", "nothing"],
  "Inbox": ["rows", "empty", "later", "question", "reply", "outside", "unreviewed"],
  "Coverage": ["open", "by-candidate", "selected", "reason", "rule-form", "partial", "unpredicted", "empty"],
  "History": ["list", "empty", "refused"],
  "Use cases": ["list", "goal", "new-from-claude", "empty"],
  "Definition": ["read", "editing", "conflict", "stale-warning", "unreviewed", "comments"],
  "Walkthrough": ["main", "extension", "draft", "stale-draft", "confirm", "refused", "text", "missing"],
  "Map": ["lanes", "open-branch", "queued", "working", "failed", "draft-lane", "stale-lane"],
  "Screens": ["list"], "Screen": ["tiles", "unreached", "not-drawn"], "Objects": ["list"],
  "Object": ["lifecycle", "uncaused", "cause-form"], "Conditions": ["list", "no-scope", "scope-form"],
  "Built file": ["walkthrough", "comment-form", "copied"],
};
const DEFAULT_STATE = Object.fromEntries(Object.entries(DRAWN).map(([k, v]) => [k, v[0]]));

// ---- anchors for tap beats: name -> [selector, text?]; the first visible match gets data-je-anchor

const ANCHORS = {
  "rail:inbox": ['.ja-rail a[href="#/inbox"]'], "rail:coverage": ['.ja-rail a[href="#/coverage"]'], "rail:history": ['.ja-rail a[href="#/history"]'],
  "rail:use-cases": ['.ja-rail a[href="#/use-cases"]'], "rail:screens": ['.ja-rail a[href="#/screens"]'], "rail:objects": ['.ja-rail a[href="#/objects"]'],
  "rail:conditions": ['.ja-rail a[href="#/conditions"]'],
  "tab:definition": ['.ja-tabs a[href$="/definition"]'], "tab:walkthrough": ['.ja-tabs a[href$="/walkthrough"]'], "tab:map": ['.ja-tabs a[href$="/map"]'],
  "goto": [".ja-goto"], "palette:first": ["#ja-pal-0"],
  "review-on-map": ['[data-item="draft:d-due-gaps"] a', "Review on the map"], "review-stale": ['[data-item="draft:d-snooze-copy"] a', "Review on the map"],
  "scenario:draft": [".ja-scn-draft"], "scenario:ext": [".ja-scn-ext"],
  "accept-open": [".ja-walk-draft > .ja-row > .ja-btn-primary"], "accept": [".ja-walk-confirm .ja-btn-primary", "Accept"],
  "group:0": ['.ja-draft-group[data-group="0"] button'], "group:1": ['.ja-draft-group[data-group="1"] button'], "group:2": ['.ja-draft-group[data-group="2"] button'],
  "reject": [".ja-walk-draft button", "Reject"], "revise": [".ja-walk-draft button", "Revise"],
  "next": [".ja-walk-bar button", "Next"], "play": [".ja-walk-bar .ja-btn-primary"],
  "row:na": [`${row(DECIDE)} button`, "Not applicable"], "row:elsewhere": [`${row(DECIDE)} button`, "Elsewhere"],
  "row:draft": [`${row(DECIDE)} button`, "Draft an extension"], "pencil:tick": ["#step-tick .ja-step-action .ja-pen"],
  "na": [".ja-cov-list button, .ja-lane-open button", "Not applicable"], "elsewhere": [".ja-cov-list button, .ja-lane-open button", "Elsewhere"],
  "keep-open": [".ja-cov-side button", "Keep open here"], "reopen": [".ja-cov-side button", "Reopen"],
  "draft-ext": [".ja-cov-list button, .ja-lane-open button", "Draft an extension"],
  "reason": ['input[aria-required="true"]'], "save-decision": [".ja-lane-form .ja-btn-primary, .ja-cov-sel-form .ja-btn-primary"],
  "check:0": [".ja-cov-row:nth-child(1) .ja-cov-check"], "check:1": [".ja-cov-row:nth-child(2) .ja-cov-check"],
  "make-rule": [".ja-cov-sel-bar button", "Make a rule"], "save-rule": [".ja-btn-primary", "Save rule"],
  "pencil": [".ja-step .ja-pen"], "save": [".ja-field-editing .ja-btn-primary"],
  "ask-box": [".ja-ask-part .ja-ask-box"], "ask-send": [".ja-ask-part .ja-btn-claude"],
  "answer": ['[data-item^="request:"] button', "Answer"], "send-answer": [".ja-inbox-form .ja-btn-primary"],
  "retry": ['[data-item^="request:"] button', "Retry"], "cancel-request": ['[data-item^="request:"] button', "Cancel"],
  "mark-read": ['[data-item^="reply:"] button', "Mark read"], "mark-seen": ['[data-item^="outside:"] button', "Mark seen"],
  "later": ['[data-item^="unreviewed:"] button', "Later"], "unreviewed-row": ['[data-item^="unreviewed:"] a', "Open the use case"],
  "review": [".ja-decision button", "Review"], "reopen-decision": [".ja-decision button", "Reopen"],
  "undo": ['[data-history="h-4"] button', "Undo"], "undo-refused": ['[data-history="h-3"] button', "Undo"], "ask-undo": [".ja-hist-refused button"],
  "screen:Today": ['[data-screen="Today"]'], "tile:offline": ['[data-state="offline"]'], "mark-mode": ['[data-state="offline"] button', "Mark as mode"],
  "object:list": ['[data-object="list"]'], "set-cause": ['[data-transition="private>archived"] button', "Set its cause"],
  "save-cause": [".ja-btn-primary", "Save cause"], "propose": ['[data-transition="private>archived"] button', "Propose a use case"],
  "condition-row": ['[data-item="scope:storage-full"] a', "Set scope"], "edit-scope": [".ja-cond-detail button", "Edit scope"],
  "save-scope": [".ja-cond-detail .ja-btn-primary", "Save scope"], "scope:phone": [".ja-cond-detail label", "Phone"],
  "comment-box": [".ja-comment-box"], "comment": [".ja-comment-form .ja-btn-primary"], "copy": [".ja-comment-form button", "Copy comments"],
};

// ---- the DOM

const root = document.getElementById("app");
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const words = (el) => el.textContent.replace(/\s+/g, " ").trim();
function find(sel, text) {
  return [...document.querySelectorAll(sel)].find((el) => visible(el) && (text == null || words(el).startsWith(text))) || null;
}
async function waitFor(sel, text, what) {
  for (const end = performance.now() + 4000; performance.now() < end;) { const el = find(sel, text); if (el) return el; await frame(); }
  throw new Error(`${what}: nothing matches ${sel}${text ? ` with "${text}"` : ""}`);
}
function setValue(el, text) {
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
}

async function run(a) {
  if (a.click) (await waitFor(a.click, a.text, "click")).click();
  else if (a.check) { await waitFor(a.check, null, "check"); [...document.querySelectorAll(a.check)].slice(0, a.n).forEach((el) => el.click()); }
  else if (a.input) setValue(await waitFor(a.input, null, "type"), a.text);
  else if (a.select) setValue(await waitFor(a.select, null, "select"), a.value);
  else if (a.scroll) (await waitFor(a.scroll, null, "scroll")).scrollIntoView({ block: "center" });
  else if (a.wait) await waitFor(a.wait, null, "wait");
  else if (a.key) dispatchEvent(new KeyboardEvent("keydown", { key: a.key, ctrlKey: !!a.mod, metaKey: false, bubbles: true }));
  await frame();
}

function tagAnchors() {
  document.querySelectorAll("[data-je-anchor]").forEach((el) => el.removeAttribute("data-je-anchor"));
  for (const [name, [sel, text]] of Object.entries(ANCHORS)) { const el = find(sel, text); if (el && !el.dataset.jeAnchor) el.dataset.jeAnchor = name; }
}

let store = null, shown = null, typedNow = null, atNow = null;

async function show(m) {
  const screen = m.screen || "Inbox";
  const setup = SCREENS[screen];
  if (!setup) throw new Error(`explorer.html does not draw the screen "${screen}"`);
  const st = isObj(m.state) ? m.state : {};
  const plan = { sample: st.sample || "base", worker: st.worker || null, connected: true, built: false, route: null, actions: [], typed: null, at: null, answers: {} };
  setup(plan, m.screenState || DEFAULT_STATE[screen], st);
  const { typed, at, ...rest } = plan;
  const key = JSON.stringify({ ...rest, theme: m.chrome?.theme });
  if (key !== shown) {
    shown = null; typedNow = null; atNow = null;
    if (store) { store.stop(); render(null, root); store = null; }
    current = { data: await dataFor(plan), connected: plan.connected, answers: plan.answers };
    memory.clear();
    memory.set("journeys-theme", m.chrome?.theme === "dark" ? "dark" : "light");
    history.replaceState(null, "", plan.route);
    scrollTo(0, 0);
    store = mount(root, plan.built ? { data: current.data, writable: false, base: BASE }
      : { api: "/__product__", events: "/__events__", data: current.data, writable: true, base: BASE });
    for (const end = performance.now() + 4000; performance.now() < end && !plan.built && plan.connected && !store.state.writable;) await frame();
    await frame();
    // useStore subscribes in an effect, after the first paint: an update that came before it is not drawn
    // (an explorer bug that a slow real server hides). One more reload, a frame later, draws the current state.
    await frame();
    if (!plan.built) await store.reload();
    for (const a of plan.actions) await run(a);
    shown = key;
  }
  if (typed && typed.text != null && typed.text !== typedNow) {
    setValue(await waitFor(typed.into, null, "typed"), typed.text);
    typedNow = typed.text;
    await frame();
  }
  if (at != null && at !== atNow) {
    // The step list's buttons: moving through a scenario is a click there, not a new page.
    (await waitFor(`.ja-walk-steps li:nth-child(${at + 1}) button`, null, "step")).click();
    atNow = at;
    await frame();
  }
  tagAnchors();
}

// Messages come on every frame while beats play; a render takes a few frames. Only the latest waiting one is shown,
// and every caller's promise settles when the page has caught up, so the anchors it reports are current.
let latest = null, running = null;
function onStep(m) {
  latest = m;
  if (!running) running = (async () => {
    try { while (latest) { const next = latest; latest = null; await show(next); } } finally { running = null; }
  })();
  return running;
}

onJourneyStep(onStep, { states: [...new Set(Object.values(DRAWN).flat())] });
// Opened on its own, outside the explorer: show the Inbox.
if (window.parent === window && !/je=/.test(location.hash)) onStep({ screen: "Inbox", state: {}, chrome: {} });
