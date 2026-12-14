// The Use cases lens (spec: "The explorer", "Use cases"): one list grouped by Persona › Goal (default), Product area or
// None; a filter field with words and keywords; columns use case, status, layers, extensions, open, screens.
import { html, useEffect, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href, navigate } from "./router.js";
import { AskClaude, Button, Chip, EditField, Empty, Search, StatusWord, esc, saveAt, showToast } from "./ui.js";
import { Areas } from "./model-parts.js";
import { DeleteGoal, LoosePersonas, NewUseCaseForm, NewGoalForm, StartModel } from "./authoring.js";
import { mainOf } from "./numbers.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const slug = (x) => String(x).toLowerCase().trim().replace(/\s+/g, "-");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

export const LAYERS = [["screens", "Screens"], ["people", "People"], ["objects", "Objects"], ["conditions", "Conditions"]];
const GROUP_BY = [["goal", "Goal"], ["area", "Product area"], ["none", "None"]];
const BY_KEY = "journeys-use-cases-by";

/** "uc-<group>-<nn>" gives the product area when `group` is not written. */
export const areaOf = (u) => u.group || (/^uc-(.+)-\d+$/.exec(u.id || "") || [])[1] || null;
export const areaLabel = (project, g) => {
  const d = isObj(project.groups) ? project.groups[g] : null;
  return (isObj(d) && (d.label || d.title)) || cap(String(g).replace(/-/g, " "));
};
export const personaLabel = (project, p) => {
  const d = isObj(project.personas) ? project.personas[p] : null;
  return (isObj(d) && d.label) || p;
};
const isSub = (u) => u.level === "subfunction";

/** The personas a use case serves: its own, else its goal's, else the only persona. */
export function personasOf(project, u) {
  if (Array.isArray(u.personas) && u.personas.length) return u.personas;
  const g = isObj(project.goals) ? project.goals[u.goal] : null;
  if (isObj(g) && Array.isArray(g.personas) && g.personas.length) return g.personas;
  const all = Object.keys(isObj(project.personas) ? project.personas : {});
  return all.length === 1 ? all : [];
}

/** Screens the main scenario shows, with the ones that have no preview: { screens, missing } (null when it has none). */
export function screensOf(project, u) {
  const declared = isObj(project.screens) ? project.screens : {};
  const seen = new Set();
  let prev = null;
  for (const st of mainOf(u)) {
    const sc = st.screen || (st.include ? null : prev);
    if (sc) seen.add(sc);
    if (st.ends && st.ends.screen) seen.add(st.ends.screen);
    for (const v of st.views || []) if (isObj(v) && v.screen) seen.add(v.screen);
    prev = (st.ends && st.ends.screen) || sc;
  }
  if (!seen.size) return null;
  const missing = [...seen].filter((s) => { const d = declared[s]; return !(isObj(d) && (d.preview || d.external)); });
  return { screens: [...seen], missing };
}

/** One row's facts, for the table and the filter. */
function rowOf(data, u) {
  const p = data.project || {};
  const d = ((data.derived || {}).useCases || {})[u.id] || { layers: ["sketch"], candidates: [], extensions: 0 };
  const g = isObj(p.goals) ? p.goals[u.goal] : null;
  return {
    u, id: u.id, title: u.title || u.id, status: u.status || "wanted", layers: d.layers || ["sketch"],
    extensions: d.extensions ?? (u.extensions || []).length,
    open: (d.candidates || []).filter((c) => c.status === "open").length,
    modelled: (d.layers || []).some((l) => l !== "sketch"),
    screens: screensOf(p, u), area: areaOf(u), goal: u.goal || null, goalTitle: (isObj(g) && g.title) || "",
    personas: personasOf(p, u),
    text: [u.id, u.title, u.goal, isObj(g) && g.title, areaOf(u), typeof u.trigger === "string" ? u.trigger : JSON.stringify(u.trigger || ""), u.outcome]
      .filter(Boolean).join(" ").toLowerCase(),
  };
}

// ---- the filter: words and keywords (status:wanted, group:park, persona:dana, goal:legal, layer:objects, -layer:conditions)

const KINDS = {
  status: { about: "exists, or wanted", values: () => ["exists", "wanted"], hit: (r, v) => r.status === v },
  group: { about: "a product area", values: (rows) => [...new Set(rows.map((r) => r.area).filter(Boolean).map(slug))], hit: (r, v) => slug(r.area || "") === v },
  persona: {
    about: "a persona", values: (rows, p) => Object.entries(isObj(p.personas) ? p.personas : {}).flatMap(([k, d]) => [slug(k), slug((d && d.label) || k)]),
    hit: (r, v, p) => r.personas.some((k) => slug(k) === v || slug(personaLabel(p, k)) === v),
  },
  goal: { about: "a goal", values: (rows, p) => Object.keys(isObj(p.goals) ? p.goals : {}).map(slug), hit: (r, v) => slug(r.goal || "") === v },
  layer: { about: "screens, people, objects or conditions", values: () => ["sketch", ...LAYERS.map(([l]) => l)], hit: (r, v) => r.layers.includes(v) },
};

const tokOf = (w) => { const m = /^(-?)([a-z]+):(.+)$/i.exec(w); return m ? { neg: !!m[1], key: m[2].toLowerCase(), val: m[3].toLowerCase(), raw: w } : null; };

/** Parse q against the rows: { keep(row), unknown: [raw keywords this list does not know] }. Kinds narrow; values of one kind widen. */
export function parseFilter(q, rows, project) {
  const words = [], toks = [], unknown = [];
  for (const w of String(q).trim().split(/\s+/).filter(Boolean)) {
    const t = tokOf(w);
    if (!t) { words.push(w.toLowerCase()); continue; }
    const k = KINDS[t.key];
    if (!k || !k.values(rows, project).includes(t.val)) { unknown.push(t.raw); continue; }
    toks.push(t);
  }
  const keep = (r) => {
    if (!words.every((w) => r.text.includes(w))) return false;
    const kinds = {};
    for (const t of toks) {
      const hit = KINDS[t.key].hit(r, t.val, project);
      if (t.neg) { if (hit) return false; continue; }
      kinds[t.key] = kinds[t.key] || hit;
    }
    return Object.values(kinds).every(Boolean);
  };
  return { keep, unknown };
}

// ---- "new from Claude": a use case accepted from a draft that created its file, until the owner opens it

const NEW_KEY = "journeys-opened";
const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); };
const opened = () => { try { return new Set(JSON.parse(localStorage.getItem(NEW_KEY) || "[]")); } catch { return new Set(); } };

/** Use case id → the key ("<id>:<hash of the file as the draft created it>") of each use case Claude's drafts created. */
export function createdByClaude(data) {
  const out = new Map();
  const undone = new Set((data.history || []).filter((e) => e && e.type === "undo").map((e) => e.of));
  for (const e of [...(data.history || [])].reverse()) {
    if (!e || e.type !== "accept" || undone.has(e.id) || !isObj(e.draft)) continue;
    const chosen = Array.isArray(e.groups) ? e.groups : null;
    (e.draft.groups || []).forEach((g, i) => {
      if (chosen && !chosen.includes(i)) return;
      for (const op of (isObj(g) && g.ops) || [])
        if (op && op.op === "create-file" && /^use-cases\//.test(op.file) && isObj(op.value) && op.value.id)
          out.set(op.value.id, `${op.value.id}:${hash(JSON.stringify(op.value))}`);
    });
  }
  return out;
}

/** Note that the owner opened a use case (clears "new from Claude"). */
export function markOpened(data, id) {
  const k = createdByClaude(data).get(id);
  if (!k) return;
  const s = opened();
  if (s.has(k)) return;
  s.add(k);
  try { localStorage.setItem(NEW_KEY, JSON.stringify([...s].slice(-500))); } catch { /* none */ }
}

// ---- the table

export function LayerChips({ layers }) {
  return html`<span class="ja-layers">${LAYERS.map(([l, name]) => layers.includes(l)
    ? html`<span key=${l} class="ja-chip ja-layer" title=${`${name} modelled`}>${name}</span>`
    : html`<span key=${l} class="ja-chip ja-layer ja-layer-missing" title=${`${name} not modelled`}>${name}?<span class="ja-sr"> not modelled</span></span>`)}</span>`;
}

function OpenCell({ r }) {
  if (!r.modelled && !r.open) return html`<span class="ja-muted" title="Only the sketch is written: nothing is asked yet">not modelled</span>`;
  return r.open ? html`<${Chip} tone="alert">${r.open} open<//>` : html`<span class="ja-ok-text">none open</span>`;
}

function ScreensCell({ r }) {
  if (!r.screens) return html`<span class="ja-muted" title="No screens in this use case">—</span>`;
  if (!r.screens.missing.length) return html`<${Chip} tone="ok">Walkable<//>`;
  return html`<${Chip} tone="alert" title=${`No preview: ${r.screens.missing.join(", ")}`}>${r.screens.missing.length} missing<//>`;
}

function Table({ rows, fresh }) {
  return html`<div class="ja-table-wrap"><table class="ja-table">
    <thead><tr>
      <th scope="col" class="ja-col-uc">Use case</th><th scope="col">Status</th><th scope="col" class="ja-col-layers">Layers</th>
      <th scope="col">Extensions</th><th scope="col">Open questions</th><th scope="col">Screens</th>
    </tr></thead>
    <tbody>${rows.map((r) => html`<tr key=${r.id} data-uc=${r.id} onClick=${(e) => { if (!e.target.closest("a,button")) navigate(href("uc", r.id, "definition")); }}>
      <th scope="row" class="ja-col-uc">
        <a href=${href("uc", r.id, "definition")} class="ja-uc-link">${r.title}</a> <span class="ja-uc-id">${r.id}</span>
        ${fresh.has(r.id) ? html` <${Chip} tone="draft" title="Accepted from Claude's draft; not opened yet">New from Claude<//>` : null}
      </th>
      <td><${StatusWord} status=${r.status} /></td>
      <td><${LayerChips} layers=${r.layers} /></td>
      <td>${r.extensions}</td>
      <td><${OpenCell} r=${r} /></td>
      <td><${ScreensCell} r=${r} /></td>
    </tr>`)}</tbody>
  </table></div>`;
}

let nextId = 0;
/** A titled section whose heading names it (role region). */
function Section({ level = 2, title, after, cls = "", children }) {
  const [id] = useState(() => `ja-sec-${++nextId}`);
  const H = `h${level}`;
  return html`<section class=${`ja-group ${cls}`} aria-labelledby=${id}>
    <div class=${`ja-group-head ja-group-h${level}`}><${H} id=${id} class="ja-group-title">${title}</${H}>${after}</div>
    ${children}
  </section>`;
}

/** "New use case" (for a goal, or for none): write it by hand as a sketch, or ask Claude to draft it. */
function NewUseCase({ goal, title }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  if (!store.state.writable) return null;
  const label = title ? `New use case for ${title}` : "New use case";
  return html`<span class="ja-new-uc">
    <${Button} onClick=${() => setOpen(!open)} aria-expanded=${open}>New use case<//>
    ${open ? html`<div class="ja-new-uc-box">
      <${NewUseCaseForm} goal=${goal} label=${label} onDone=${() => setOpen(false)} />
      <p class="ja-cap ja-or">Or ask Claude</p>
      <${AskClaude} kind="new-use-case" scope=${goal ? { goal } : {}} label=${`Ask Claude: ${label}`}
        placeholder="What should the new use case cover?" button="Ask Claude to draft it" onSent=${() => setOpen(false)} /></div>` : null}
  </span>`;
}

/** "New goal": a goal and whose it is. */
function NewGoal() {
  const store = useStore();
  const [open, setOpen] = useState(false);
  if (!store.state.writable) return null;
  return html`<span class="ja-new-uc">
    <${Button} onClick=${() => setOpen(!open)} aria-expanded=${open}>New goal<//>
    ${open ? html`<div class="ja-new-uc-box"><${NewGoalForm} onDone=${() => setOpen(false)} /></div>` : null}
  </span>`;
}

function EmptyGoal({ goal, title }) {
  const store = useStore();
  const propose = async () => {
    try {
      const r = await store.request("create", { kind: "propose-use-cases", scope: { goal }, text: `Propose use cases for the goal "${title}".` });
      showToast({ text: r.ok ? "Sent to Claude" : `Not sent: ${r.error}` });
    } catch (e) { showToast({ text: `Not sent: ${e.message}` }); }
  };
  return html`<div class="ja-empty ja-empty-open">
    <p>Nothing serves this goal yet.${store.state.writable ? " Write the first use case, or Claude can propose some." : ""}</p>
    ${store.state.writable ? html`<${NewUseCase} goal=${goal} title=${title} /><${Button} variant="claude" onClick=${propose}>Propose use cases<//><${DeleteGoal} goal=${goal} title=${title} />` : null}
  </div>`;
}

function GoalTitle({ data, goal }) {
  const store = useStore();
  const g = data.project.goals[goal];
  const file = data.sources.project;
  return html`<${EditField} value=${g.title} file=${file} path=${`/goals/${esc(goal)}/title`} label=${`Goal ${goal}`}
    onSave=${saveAt(store, file, `/goals/${esc(goal)}/title`)} placeholder=${goal} />`;
}

function PersonaTitle({ data, personas }) {
  const store = useStore();
  const p = data.project;
  const file = data.sources.project;
  if (!personas.length) return "No persona";
  if (personas.length > 1) return html`${personas.map((k) => personaLabel(p, k)).join(" & ")} <span class="ja-group-sub">· a goal they share</span>`;
  const k = personas[0];
  const d = isObj(p.personas) ? p.personas[k] : null;
  if (!isObj(d)) return k;
  return html`<${EditField} value=${d.label} file=${file} path=${`/personas/${esc(k)}/label`} label=${`Persona ${k}`}
      onSave=${saveAt(store, file, `/personas/${esc(k)}/label`)} placeholder=${k} />
    <span class="ja-group-sub">· <${EditField} value=${d.description} file=${file} path=${`/personas/${esc(k)}/description`}
      label=${`Persona ${k} description`} onSave=${saveAt(store, file, `/personas/${esc(k)}/description`)} placeholder="No description" /></span>`;
}

/** Persona › Goal: goals grouped by the personas that hold them; use cases with no goal last. */
function ByGoal({ data, rows, fresh, filtering, onlyGoal }) {
  const p = data.project;
  const goals = Object.entries(isObj(p.goals) ? p.goals : {}).filter(([g]) => !onlyGoal || g === onlyGoal);
  const holders = new Map();
  for (const [g, gd] of goals) {
    const ps = isObj(gd) && Array.isArray(gd.personas) && gd.personas.length ? gd.personas
      : [...new Set(rows.filter((r) => r.goal === g).flatMap((r) => r.personas))];
    const key = ps.join("+");
    if (!holders.has(key)) holders.set(key, { personas: ps, goals: [] });
    holders.get(key).goals.push(g);
  }
  const loose = onlyGoal ? [] : rows.filter((r) => !r.goal || !isObj(p.goals) || !p.goals[r.goal]);
  return html`${[...holders.values()].map((h) => {
    const groups = h.goals.map((g) => [g, rows.filter((r) => r.goal === g)]).filter(([, rs]) => rs.length || !filtering);
    if (!groups.length) return null;
    return html`<${Section} key=${h.personas.join("+")} level=${2} title=${html`<${PersonaTitle} data=${data} personas=${h.personas} />`}>
      ${groups.map(([g, rs]) => html`<${Section} key=${g} level=${3} cls="ja-goal"
          title=${html`<${GoalTitle} data=${data} goal=${g} />`}
          after=${html`<span class=${rs.length ? "ja-group-sub" : "ja-group-sub ja-open-text"}>· ${rs.length ? plural(rs.length, "use case") : "no use case yet"}</span>
            <span class="ja-grow"></span>${rs.length ? html`<${NewUseCase} goal=${g} title=${p.goals[g].title || g} />` : null}`}>
        ${rs.length ? html`<${Table} rows=${rs} fresh=${fresh} />` : html`<${EmptyGoal} goal=${g} title=${p.goals[g].title || g} />`}
      <//>`)}
    <//>`;
  })}
  ${loose.length ? html`<${Section} level=${2} title="No goal"><${Table} rows=${loose} fresh=${fresh} /><//>` : null}
  ${filtering || onlyGoal ? null : html`<${LoosePersonas} keys=${Object.keys(isObj(p.personas) ? p.personas : {}).filter((k) => ![...holders.values()].some((h) => h.personas.includes(k)))} />`}`;
}

function ByArea({ data, rows, fresh }) {
  const areas = [...new Set(rows.map((r) => r.area))];
  return html`${areas.map((a) => html`<${Section} key=${a || "-"} level=${2} title=${a ? areaLabel(data.project, a) : "No product area"}
      after=${html`<span class="ja-group-sub">· ${plural(rows.filter((r) => r.area === a).length, "use case")}</span>`}>
    <${Table} rows=${rows.filter((r) => r.area === a)} fresh=${fresh} />
  <//>`)}`;
}

function byNow(hasGoals) {
  try { const v = localStorage.getItem(BY_KEY); if (GROUP_BY.some(([k]) => k === v)) return v; } catch { /* none */ }
  return hasGoals ? "goal" : "area";
}

export function UseCasesList({ route }) {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const hasGoals = Object.keys(isObj(p.goals) ? p.goals : {}).length > 0;
  const [by, setBy] = useState(() => byNow(hasGoals));
  const [q, setQ] = useState(route.params.q || "");
  const onlyGoal = route.params.goal || null;
  const all = useMemo(() => (data.useCases || []).map((u) => rowOf(data, u)), [data]);
  const { keep, unknown } = parseFilter(q, all, p);
  const shown = all.filter((r) => keep(r) && (!onlyGoal || r.goal === onlyGoal || isSub(r.u)));
  const main = shown.filter((r) => !isSub(r.u)), subs = shown.filter((r) => isSub(r.u));
  const fresh = useMemo(() => { const s = opened(); return new Set([...createdByClaude(data)].filter(([, k]) => !s.has(k)).map(([id]) => id)); }, [data]);
  const choose = (k) => { setBy(k); try { localStorage.setItem(BY_KEY, k); } catch { /* none */ } };
  const mode = by === "goal" && !hasGoals ? "area" : by;
  useEffect(() => { if (route.params.goal && by !== "goal" && hasGoals) setBy("goal"); }, [route.params.goal]);

  const exts = all.reduce((n, r) => n + r.extensions, 0);
  // The same count as the rail's Coverage: the use cases' open questions and the product's (screens, conditions).
  const dv = data.derived || {};
  const open = all.reduce((n, r) => n + r.open, 0)
    + [...Object.values(dv.screenQuestions || {}), ...Object.values(dv.conditionQuestions || {})].filter((v) => v === "open").length;
  const sketches = all.filter((r) => !r.modelled).map((r) => `"${r.title}"`);
  const filtering = Boolean(q.trim());

  if (!all.length && !hasGoals) return html`<${StartModel} />`;
  return html`<section class="ja-ucs">
    <h1 class="ja-h1">Use cases</h1>
    <p class="ja-lede">${[plural(Object.keys(isObj(p.personas) ? p.personas : {}).length, "persona"), plural(Object.keys(isObj(p.goals) ? p.goals : {}).length, "goal"),
      plural(all.length, "use case"), plural(exts, "extension"), plural(open, "open question")].join(" · ")}</p>
    <p class="ja-note">Layers come from what each use case contains. An outlined layer is not modelled yet: it asks nothing and counts as unknown, not as zero.${
      sketches.length ? ` ${sketches.slice(0, 3).join(", ")}${sketches.length > 3 ? ` and ${sketches.length - 3} more` : ""} ${sketches.length === 1 ? "is" : "are"} still a sketch.` : ""}</p>
    <div class="ja-toolbar">
      <label class="ja-filter"><${Search} />
        <input type="text" aria-label="Filter use cases" placeholder="Filter: words or keywords (status:wanted, layer:objects)"
          value=${q} onInput=${(e) => setQ(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === "Escape") setQ(""); }} />
      </label>
      <span class="ja-cap">Group by</span>
      <div class="ja-seg" role="group" aria-label="Group by">
        ${GROUP_BY.map(([k, name]) => html`<button key=${k} type="button" class=${mode === k ? "ja-seg-btn is-on" : "ja-seg-btn"} aria-pressed=${mode === k}
          onClick=${() => choose(k)}>${name}</button>`)}
      </div>
      <span class="ja-grow"></span>
      <${NewGoal} />${mode === "goal" ? null : html`<${NewUseCase} />`}
    </div>
    ${unknown.length ? html`<p class="ja-hint">${unknown.join(", ")} ${unknown.length === 1 ? "is not a keyword" : "are not keywords"} this list knows; it filters nothing. Keywords: ${
      Object.entries(KINDS).map(([k, v]) => `${k}: ${v.about}`).join("; ")}.</p>` : null}
    ${onlyGoal ? html`<p class="ja-hint">Showing one goal. <a href=${href("use-cases")}>Show every goal</a></p>` : null}
    ${shown.length || !filtering ? null : html`<${Empty} title="No use case matches">Change or clear the filter.<//>`}
    ${main.length || (mode === "goal" && !filtering) ? (mode === "goal" ? html`<${ByGoal} data=${data} rows=${main} fresh=${fresh} filtering=${filtering} onlyGoal=${onlyGoal} />`
      : mode === "area" ? html`<${ByArea} data=${data} rows=${main} fresh=${fresh} />`
      : html`<${Section} level=${2} title="All use cases"><${Table} rows=${main} fresh=${fresh} /><//>`) : null}
    ${subs.length ? html`<${Section} level=${2} title="Sub-functions" after=${html`<span class="ja-group-sub">· included by other use cases</span>`}>
      <${Table} rows=${subs} fresh=${fresh} /><//>` : null}
    ${filtering || onlyGoal ? null : html`<${Areas} data=${data} areaOf=${areaOf} />`}
  </section>`;
}
