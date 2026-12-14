// Rules from the explorer (spec: "What the owner edits directly": "before a rule is saved, the page shows what it would
// close"): what a rule would close, computed by deriving the model with and without it, and the form that saves one to
// project.json. Shared by the Inbox (Decide for all) and Coverage (Make a rule).
import { html, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { derive } from "../product/derive.js";
import { Button, esc, showToast } from "./ui.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Open keys as "<use case>:<key>" and "project:<key>". */
function openOf(d) {
  const out = new Set();
  for (const [id, u] of Object.entries(d.useCases || {})) for (const c of u.candidates) if (c.status === "open") out.add(`${id}:${c.key}`);
  for (const [k, s] of Object.entries({ ...(d.screenQuestions || {}), ...(d.conditionQuestions || {}) })) if (s === "open") out.add(`project:${k}`);
  return out;
}

/** A key shared by every key in keys: the key itself, the step-anchored family ("external:city@*"), or the list. */
export function decidesFor(keys) {
  const u = [...new Set(keys)].sort();
  if (u.length === 1) return u[0];
  const fam = [...new Set(u.map((k) => k.replace(/@[^@]*$/, "@*")))];
  if (fam.length === 1 && fam[0].endsWith("@*")) return fam[0];
  return u;
}

/** What saving rule would close: { closes: ["<uc>:<key>"], useCases: [ids] }. */
export function ruleReach(data, rule) {
  const p = data.project || {};
  const rules = { ...(isObj(p.rules) ? p.rules : {}), "__preview__": rule };
  const before = openOf(derive(p, data.useCases || []));
  const after = openOf(derive({ ...p, rules }, data.useCases || []));
  const closes = [...before].filter((k) => !after.has(k)).sort();
  return { closes, useCases: [...new Set(closes.map((k) => k.slice(0, k.indexOf(":"))))] };
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").split("-").slice(0, 4).join("-") || "rule";

/** A new rule id from its text, not used yet: r-<first words>. */
export function ruleId(project, text) {
  const have = isObj(project.rules) ? project.rules : {};
  const base = `r-${slug(text)}`;
  let id = base, n = 2;
  while (id in have) id = `${base}-${n++}`;
  return id;
}

/** Save rule to project.json: add /rules/<id>, or /rules when the file has none. */
export function saveRule(store, data, rule) {
  const p = data.project || {};
  const file = (data.sources && data.sources.project) || "project.json";
  const id = ruleId(p, rule.text);
  return isObj(p.rules)
    ? store.edit({ op: "add", file, path: `/rules/${esc(id)}`, value: rule })
    : store.edit({ op: "add", file, path: "/rules", value: { [id]: rule } });
}

const keyWords = (d) => (Array.isArray(d) ? d.join(", ") : d);

/**
 * A form that writes one rule: its text, what it decides, where it applies, and a live preview of what it would close.
 * label names the group. useCases: the use cases the rule may be limited to; choice: offer "Every use case" or only
 * those (otherwise it is limited to them when given).
 */
export function RuleForm({ label, decides, useCases = null, choice = false, placeholder = "One sentence that decides it", onDone }) {
  const store = useStore();
  const data = store.state.data;
  const [text, setText] = useState("");
  const [only, setOnly] = useState(!choice && !!useCases);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const titles = new Map((data.useCases || []).map((u) => [u.id, u.title || u.id]));
  const rule = { text: text.trim(), decides, ...(only && useCases ? { appliesTo: { useCases: [...useCases].sort() } } : {}) };
  const reach = useMemo(() => ruleReach(data, rule), [data, JSON.stringify(rule.decides), JSON.stringify(rule.appliesTo)]);
  const ucCount = reach.useCases.filter((u) => u !== "project").length;
  const product = reach.useCases.includes("project");

  async function save() {
    if (!rule.text || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await saveRule(store, data, rule);
      if (r.ok) {
        showToast({ text: `Saved rule · closes ${plural(reach.closes.length, "branch", "branches")}`, undo: r.history && r.history.id ? () => store.undo(r.history.id) : null });
        onDone && onDone(r);
      } else setError(r.error || (r.refused || []).join("; ") || "Not saved");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return html`<div class="ja-rule-form" role="group" aria-label=${label}>
    <div class="ja-cap">${label}</div>
    <label class="ja-field-cap" for="ja-rule-text">Rule text</label>
    <input autofocus id="ja-rule-text" class="ja-input" aria-label="Rule text" placeholder=${placeholder} value=${text}
      onInput=${(e) => setText(e.currentTarget.value)}
      onKeyDown=${(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") onDone && onDone(null); }} />
    <p class="ja-rule-line"><span class="ja-cap">Decides</span> <code class="ja-key">${keyWords(decides)}</code>
      <span class="ja-cap">Applies to</span>
      ${choice && useCases ? html`<select class="ja-input ja-rule-scope" aria-label="Applies to" value=${only ? "only" : "all"} onChange=${(e) => setOnly(e.currentTarget.value === "only")}>
          <option value="all">every use case</option>
          <option value="only">only ${useCases.length === 1 ? titles.get(useCases[0]) || useCases[0] : `these ${useCases.length} use cases`}</option>
        </select>`
        : html`<span>${only && useCases ? useCases.map((u) => titles.get(u) || u).join(", ") : "every use case"}</span>`}
    </p>
    <p class="ja-rule-reach">${reach.closes.length
      ? html`Would close <strong>${plural(reach.closes.length, "branch", "branches")} in ${plural(ucCount, "use case")}</strong>${product ? " and the product" : ""}.`
      : "Would close nothing: an extension, a decision or another rule already answers each of these."}
      ${" "}Each use case can still decide otherwise.</p>
    ${error ? html`<p class="ja-error" role="alert">${error}</p>` : null}
    <div class="ja-row">
      <${Button} variant="primary" onClick=${save} disabled=${busy || !rule.text}>Save rule<//>
      <${Button} variant="quiet" onClick=${() => onDone && onDone(null)}>Cancel<//>
      <span class="ja-saves">Saves to .journeys/${(data.sources && data.sources.project) || "project.json"}</span>
    </div>
  </div>`;
}
