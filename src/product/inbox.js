// Inbox items: one list of what needs the owner, grouped so it stays short (spec: "Inbox items"). Pure.
import { rejectedReasons } from "./drafts.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (xs) => [...xs].sort(cmp);
const LAYERS = ["screens", "people", "objects", "conditions"];
const FREQ = { daily: 0, weekly: 1, monthly: 2, rare: 3, rarely: 3 };
const NONE = 4;
/** Product-wide questions (screens, conditions) are keyed "project:<key>" beside "<use case>:<key>". */
const PROJECT = "project";
/** Kinds the owner cannot set aside with Later. */
const PINNED = new Set(["draft", "request", "reply"]);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A use case's frequency rank: daily, weekly, monthly, rare, then none. */
function freqRank(u) {
  const f = u && (isObj(u.frequency) ? u.frequency.cadence : u.frequency);
  return f in FREQ ? FREQ[f] : NONE;
}

/** "uc-<group>-<nn>" gives the group when `group` is not written. */
const groupOf = (u) => u.group || (/^uc-(.+)-\d+$/.exec(u.id || "") || [])[1];

/** A step-anchored key across use cases: input:name@open → input:name@*. */
const acrossKey = (key) => key.replace(/@[^@]*$/, "@*");

/** Open questions, not kept open by a decision: { useCases: { id: { open, kept } }, product: [keys] }. */
function openQuestions(model, derived) {
  const ucs = new Map((model.useCases || []).map((u) => [u.id, u]));
  const useCases = {};
  for (const [id, d] of Object.entries(derived.useCases || {})) {
    const dec = (ucs.get(id) || {}).decisions || {};
    const open = [], kept = [];
    for (const c of d.candidates) if (c.status === "open") ((dec[c.key] || {}).decision === "open" ? kept : open).push(c);
    useCases[id] = { open, kept };
  }
  const pdec = (model.project || {}).decisions || {};
  const product = [], productKept = [];
  for (const [k, s] of Object.entries({ ...derived.screenQuestions, ...derived.conditionQuestions }))
    if (s === "open") ((pdec[k] || {}).decision === "open" ? productKept : product).push(k);
  return { useCases, product: sorted(product), productKept };
}

/** Every open question as "<use case>:<key>" or "project:<key>", sorted: what seenKeys stores. */
export function openKeys({ model, derived }) {
  const q = openQuestions(model, derived);
  const out = q.product.map((k) => `${PROJECT}:${k}`);
  for (const [id, { open }] of Object.entries(q.useCases)) for (const c of open) out.push(`${id}:${c.key}`);
  return sorted(out);
}

const sigOf = (x) => JSON.stringify(x);

function draftItem(d) {
  const state = d.state || "ready";
  const answers = Array.isArray(d.answers) ? d.answers : [];
  const ucs = [...new Set(answers.map((a) => a.slice(0, a.indexOf(":"))))].filter((u) => u && u !== PROJECT);
  const someOk = !Array.isArray(d.groupStates) || d.groupStates.some((g) => g.ok);
  const actions = state === "ready" ? ["Accept", "Revise", "Reject"]
    : state === "stale" ? [...(someOk ? ["Accept the rest"] : []), "Re-draft", "Reject"]
      : ["Re-draft", "Reject"];
  return {
    key: `draft:${d.id}`, kind: "draft", title: state === "invalid" ? d.error || d.id : d.summary || d.id, status: state,
    ...(ucs.length === 1 ? { useCase: ucs[0] } : {}), ...(answers.length ? { keys: sorted(answers) } : {}),
    actions, sig: sigOf([state, d.summary, answers]),
  };
}

const REQUEST_ACTIONS = { queued: ["Cancel"], working: ["Cancel"], stalled: ["Cancel"], failed: ["Retry", "Cancel"] };

function requestItem(r) {
  const useCase = isObj(r.scope) && r.scope.useCase ? { useCase: r.scope.useCase } : {};
  if (r.status === "done") {
    if (!r.reply) return null; // a draft without a reply is the draft's item
    return { key: `reply:${r.id}`, kind: "reply", title: r.reply, status: "done", ...useCase, actions: ["Mark read"], sig: sigOf([r.reply]) };
  }
  const status = r.status === "queued" && r.note ? "stalled" : r.status;
  const keys = isObj(r.scope) && Array.isArray(r.scope.candidates) ? r.scope.candidates : [];
  const actions = status === "question" ? ["Answer", ...(keys.length ? ["Decide"] : []), "Cancel"] : REQUEST_ACTIONS[status];
  if (!actions) return null; // cancelled, or a status this list does not know
  const title = status === "question" ? r.question || r.text : status === "failed" ? `${r.text}: ${r.error}` : r.text;
  return { key: `request:${r.id}`, kind: "request", title, status, ...useCase, ...(keys.length ? { keys } : {}), actions, sig: sigOf([status, r.text, r.question, r.error]) };
}

/**
 * The Inbox: { items, later, newKeys, openKeys }. Inputs: model ({ project, useCases }), derived (derive()), drafts (each
 * draft with `state` and optionally `groupStates` from draftState), requests (listRequests), history, later (later.json),
 * outside (state.outside), seenKeys (null: everything counts as seen).
 */
export function inbox({ model, derived, drafts = [], requests = [], history = [], later = { items: {} }, outside = [], seenKeys = null }) {
  const project = model.project || {};
  const ucs = new Map((model.useCases || []).map((u) => [u.id, u]));
  const title = (id) => (ucs.get(id) || {}).title || id;
  const items = [];

  for (const d of drafts) items.push(draftItem(d));
  for (const r of requests) { const it = requestItem(r); if (it) items.push(it); }

  // Open questions: a draft covers what it answers; new ones are one item; one key in 3+ use cases is one row.
  const q = openQuestions(model, derived);
  const covered = new Set(drafts.flatMap((d) => (Array.isArray(d.answers) ? d.answers : [])));
  const seen = seenKeys ? new Set(seenKeys) : null;
  const all = openKeys({ model, derived });
  const newKeys = seen ? all.filter((k) => !seen.has(k) && !covered.has(k)) : [];
  const isNew = new Set(newKeys);
  const left = (full) => !covered.has(full) && !isNew.has(full);
  const reasons = rejectedReasons(history);

  if (newKeys.length) {
    const n = new Set(newKeys.map((k) => k.slice(0, k.indexOf(":"))).filter((u) => u !== PROJECT)).size;
    items.push({
      key: "new:questions", kind: "new", title: `${plural(newKeys.length, "new question")}${n ? ` in ${plural(n, "use case")}` : ""}`,
      count: newKeys.length, keys: newKeys, actions: ["Show them", "Later"], sig: sigOf(newKeys),
    });
  }

  const across = new Map();
  for (const [id, { open }] of Object.entries(q.useCases))
    for (const c of open) if (left(`${id}:${c.key}`)) {
      const k = acrossKey(c.key);
      if (!across.has(k)) across.set(k, new Map());
      if (!across.get(k).has(id)) across.get(k).set(id, []);
      across.get(k).get(id).push(c);
    }
  const grouped = new Set();
  for (const [k, byUc] of [...across].sort(([a], [b]) => cmp(a, b))) {
    if (byUc.size < 3) continue;
    const keys = sorted([...byUc].flatMap(([id, cs]) => cs.map((c) => `${id}:${c.key}`)));
    for (const full of keys) grouped.add(full);
    const first = [...byUc.values()][0][0];
    const why = Object.fromEntries(keys.filter((f) => f in reasons).map((f) => [f, reasons[f]]));
    items.push({
      key: `key:${k}`, kind: "key", title: `${k === first.key ? first.question || k : k} is open in ${byUc.size} use cases`,
      count: byUc.size, keys, ...(Object.keys(why).length ? { reasons: why } : {}),
      actions: ["Decide for all", "Open each", "Later"], sig: sigOf(keys), _rank: Math.min(...[...byUc.keys()].map((id) => freqRank(ucs.get(id)))),
    });
  }

  for (const [id, { open, kept }] of Object.entries(q.useCases)) {
    const keys = sorted(open.map((c) => c.key).filter((k) => left(`${id}:${k}`) && !grouped.has(`${id}:${k}`)));
    if (!keys.length) continue;
    const why = Object.fromEntries(keys.filter((k) => `${id}:${k}` in reasons).map((k) => [k, reasons[`${id}:${k}`]]));
    items.push({
      key: `branches:${id}`, kind: "branches", title: `${plural(keys.length, "open branch", "open branches")} in ${title(id)}`, useCase: id,
      count: keys.length, keptOpen: kept.length, keys, ...(Object.keys(why).length ? { reasons: why } : {}),
      actions: ["Decide", "Ask Claude to draft them", "Later"], sig: sigOf(keys),
    });
  }
  const pkeys = q.product.filter((k) => left(`${PROJECT}:${k}`));
  if (pkeys.length) {
    const why = Object.fromEntries(pkeys.filter((k) => `${PROJECT}:${k}` in reasons).map((k) => [k, reasons[`${PROJECT}:${k}`]]));
    items.push({
      key: `branches:${PROJECT}`, kind: "branches", title: `${plural(pkeys.length, "open question")} for the whole product`,
      count: pkeys.length, keptOpen: q.productKept.length, keys: pkeys, ...(Object.keys(why).length ? { reasons: why } : {}),
      actions: ["Decide", "Ask Claude to draft them", "Later"], sig: sigOf(pkeys),
    });
  }

  // Missing layers where a goal or group is strict.
  const goals = isObj(project.goals) ? project.goals : {};
  const groups = isObj(project.groups) ? project.groups : {};
  for (const [id, d] of Object.entries(derived.useCases || {})) {
    const u = ucs.get(id) || { id };
    if (!((goals[u.goal] || {}).strict || (groups[groupOf(u)] || {}).strict)) continue;
    for (const l of LAYERS) if (!d.layers.includes(l))
      items.push({ key: `layer:${id}:${l}`, kind: "layer", title: `${title(id)}: ${l} not modelled`, useCase: id, actions: ["Ask Claude to draft it", "Not strict here", "Later"], sig: sigOf([l]) });
  }

  // Decisions Claude guessed that the owner has not reviewed.
  for (const u of ucs.values()) {
    const keys = sorted(Object.entries(isObj(u.decisions) ? u.decisions : {}).filter(([, v]) => isObj(v) && v.by === "claude" && v.reviewed !== true).map(([k]) => k));
    if (keys.length) items.push({
      key: `unreviewed:${u.id}`, kind: "unreviewed", title: `${plural(keys.length, "unreviewed decision")} in ${title(u.id)}`, useCase: u.id,
      count: keys.length, keys, actions: ["Review all", "Review", "Change", "Later"], sig: sigOf(keys),
    });
  }

  // Changed outside Journeys: one item per file, or one for 4 or more at once.
  const out = (outside || []).filter((o) => isObj(o) && o.file);
  if (out.length >= 4) {
    const keys = sorted(out.map((o) => o.file));
    items.push({ key: "outside:git", kind: "outside", title: `The model changed in git (${out.length} files)`, count: out.length, keys, actions: ["Mark seen", "Later"], sig: sigOf(keys) });
  } else for (const o of out) items.push({ key: `outside:${o.file}`, kind: "outside", title: `${o.file} changed outside Journeys`, actions: ["Mark seen", "Later"], sig: sigOf([o.file, o.at]) });

  // Goals with no use case, conditions with no scope.
  for (const [g, gd] of Object.entries(goals))
    if (![...ucs.values()].some((u) => u.goal === g))
      items.push({ key: `goal:${g}`, kind: "goal", title: `${(gd || {}).title || g} has no use case`, actions: ["Propose use cases", "Plan an interview", "Later"], sig: sigOf([(gd || {}).title]) });
  for (const [c, cd0] of Object.entries(isObj(project.conditions) ? project.conditions : {})) {
    const cd = cd0 || {};
    if (cd.surfaces || cd.concerns || cd.everywhere) continue;
    items.push({ key: `scope:${c}`, kind: "scope", title: `Where does ${cd.label || c} apply?`, actions: ["Set scope", "Applies everywhere", "Make it a product-wide extension", "Later"], sig: sigOf([cd.label]) });
  }

  // Unreached screen states (unless the screen question is an open branch) and uncaused transitions.
  const sq = derived.screenQuestions || {};
  for (const s of derived.unreached || []) {
    const i = s.lastIndexOf(":");
    const [sc, st] = [s.slice(0, i), s.slice(i + 1)];
    if (sq[`screen:${sc}:${st}`] === "open") continue;
    items.push({ key: `state:${sc}:${st}`, kind: "state", title: `No scenario shows ${sc}: ${st}`, actions: ["Draft an extension", "Mark as mode", "Remove the state", "Later"], sig: sigOf([s]) });
  }
  for (const t of derived.uncaused || []) {
    const i = t.indexOf(":"), j = t.lastIndexOf(">");
    const [o, from, to] = [t.slice(0, i), t.slice(i + 1, j), t.slice(j + 1)];
    items.push({ key: `transition:${o}:${from}:${to}`, kind: "transition", title: `No scenario takes ${o} from ${from} to ${to}`, actions: ["Propose a use case", "Set its cause", "Remove the transition", "Later"], sig: sigOf([t]) });
  }

  // Later: a grouped row stays set aside until a new key joins it; any other item until its content changes.
  const stored = isObj(later) && isObj(later.items) ? later.items : {};
  const shown = [], aside = [];
  for (const it of items) {
    const l = stored[it.key];
    if (!PINNED.has(it.kind) && isObj(l) && stillAside(it, l.sig))
      aside.push({ ...it, actions: [...it.actions.filter((a) => a !== "Later"), "Bring back"], laterAt: l.at });
    else shown.push(it);
  }
  return { items: order(shown, ucs), later: order(aside, ucs), newKeys, openKeys: all };
}

/** Whether an item set aside with sig stays aside. */
function stillAside(it, sig) {
  if (sig === it.sig) return true;
  if (!it.keys || PINNED.has(it.kind)) return false;
  let was;
  try { was = JSON.parse(sig); } catch { return false; }
  return Array.isArray(was) && it.keys.every((k) => was.includes(k));
}

const FIRST = (it) => (it.kind === "draft" ? 0 : it.kind === "request" && it.status === "question" ? 1 : it.kind === "reply" ? 2 : 3);

/** Drafts, questions, replies, then by the use case's frequency, then by key. Internal fields are dropped. */
function order(items, ucs) {
  const rank = (it) => (it._rank ?? (it.useCase ? freqRank(ucs.get(it.useCase)) : NONE));
  return items
    .map((it) => [it, FIRST(it), FIRST(it) < 3 ? 0 : rank(it)])
    .sort(([a, fa, ra], [b, fb, rb]) => fa - fb || ra - rb || cmp(a.key, b.key))
    .map(([it]) => { const { _rank, ...rest } = it; return rest; });
}
