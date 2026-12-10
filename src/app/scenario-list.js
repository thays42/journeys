// The scenarios of a use case as the explorer shows them (spec: "Scenarios", "Drafts"): Main, one per extension
// (one per member of a list `at`), one per product-wide extension that applies, and Claude's draft scenarios (one per
// extension a draft adds, and the changed main scenario when a draft changes main steps). Each step of a path carries
// its display number, where it sits (main or which extension) and the marker where the path leaves or rejoins.
import { createModel } from "../product/model.js";
import { scenarios } from "../product/scenarios.js";
import { numbers, mainOf, extsOf, extStepsOf } from "./numbers.js";
import { draftedDoc } from "./drafted.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const SHOWN_DRAFTS = new Set(["ready", "stale"]);

/** The use case with the tool's defaults (ids, actors, screens and surfaces carried down). */
const filled = (project, u) => createModel(project || {}, [u]).ucs.get(u.id);

/** The first step reference an extension's `at` names, for the member scenario `member`. */
function atRef(e, member) {
  if (member !== undefined) return String(member);
  if (Array.isArray(e.at)) return String(e.at[0]);
  const s = String(e.at ?? "");
  return s.includes("..") ? s.split("..")[0] : s;
}

/**
 * The paths of uc (filled) for the raw scenarios given, as view items. Each item:
 * { id, code ("Main", "2a", "*crash"), when, label, ext, draft, steps: [{ st, n, where ("main" | ext id), marker }], summary,
 *   end: { tone, text, detail, link } }.
 */
function items(data, uc, raw, { draft = null, prefix = "" } = {}) {
  const nums = numbers(uc);
  const project = data.project || {};
  const pw = new Map((Array.isArray(project.extensions) ? project.extensions : []).filter(isObj).map((e) => [e.id, e]));
  const owner = new Map();
  mainOf(uc).forEach((st) => owner.set(String(st.id), "main"));
  for (const e of extsOf(uc)) extStepsOf(e).forEach((st) => owner.set(String(st.id), e.id));
  for (const e of pw.values()) extStepsOf(e).forEach((st) => { if (!owner.has(String(st.id))) owner.set(String(st.id), `*${e.id}`); });
  const extById = (id) => (String(id).startsWith("*") ? pw.get(String(id).slice(1)) : extsOf(uc).find((e) => e.id === id));
  const labelOf = (where) => (where === "main" ? "main" : String(where).startsWith("*") ? where : nums.ext.get(where) || where);
  const stepN = (st, i, where) => nums.step.get(String(st.id)) || (String(where).startsWith("*") ? `${where}.${i + 1}` : String(st.id));
  const title = (id) => ((data.useCases || []).find((x) => x.id === id) || {}).title || id;

  return raw.map((sc) => {
    const [extId, member] = sc.id === "main" ? [null] : sc.id.startsWith("*") ? [sc.id] : sc.id.split("@");
    const e = extId ? extById(extId) : null;
    const path = sc.steps.filter((st) => isObj(st) && !st._set);
    let prevWhere = null, left = null, rejoined = null;
    const pwIndex = new Map();
    const out = path.map((st) => {
      const where = owner.get(String(st.id)) || "main";
      const k = (pwIndex.get(where) || 0);
      pwIndex.set(where, k + 1);
      let marker = null;
      if (prevWhere !== null && where !== prevWhere) {
        const into = extById(where);
        if (where !== "main" && into && (prevWhere === "main" || owner.get(atRef(into)) === prevWhere)) {
          const ref = into.at === "*" ? null : atRef(into, where === extId ? member : undefined);
          const n = ref ? nums.step.get(ref) || ref : null;
          marker = `Leaves ${labelOf(prevWhere)} at ${n ? `step ${n}` : "any step"} · ${into.when || into.id}`;
          if (!left) left = n || "any step";
        } else {
          marker = `Rejoins ${labelOf(where)} at step ${stepN(st, k, where)}`;
          if (where === "main" && !rejoined) rejoined = stepN(st, k, where);
        }
      } else if (prevWhere === null && where !== "main") {
        const into = extById(where);
        marker = `Leaves main at step ${nums.step.get(atRef(into || {})) || "1"} · ${(into && into.when) || where}`;
        left = left || nums.step.get(atRef(into || {})) || "1";
      }
      prevWhere = where;
      return { st, n: stepN(st, k, where), where, marker };
    });

    // How the path ends: in main (the use case's outcome), or in an extension that ends or continues.
    const lastWhere = out.length ? out[out.length - 1].where : "main";
    const lastExt = lastWhere !== "main" ? extById(lastWhere) : null;
    const end = isObj(lastExt && lastExt.end) ? lastExt.end : {};
    let endView;
    if (lastExt && end.continues) endView = { tone: end.outcome === "failure" ? "fail" : "ok", text: `Continues in ${title(end.continues)}`, link: end.continues, detail: end.text || null };
    else if (lastExt && end.outcome) endView = { tone: end.outcome === "failure" ? "fail" : "ok", text: `Ends · ${end.outcome}`, detail: end.text || null };
    else endView = { tone: "ok", text: "Outcome", detail: uc.outcome || "The main scenario ends here." };

    const code = sc.id === "main" ? "Main"
      : sc.id.startsWith("*") ? sc.id : `${nums.ext.get(extId) || extId}${member !== undefined ? ` at ${nums.step.get(member) || member}` : ""}`;
    const when = sc.id === "main" ? "" : (e && e.when) || "";
    const label = `${code} ${when}`.trim();
    let summary;
    if (sc.id === "main") summary = draft ? "Claude's draft of the main scenario, not yet accepted." : "The main scenario.";
    else {
      const name = sc.id.startsWith("*") ? sc.id : nums.ext.get(extId) || extId;
      const how = endView.link ? `continues in ${title(endView.link)}` : rejoined ? `rejoins at step ${rejoined}` : "ends there";
      summary = `${draft ? `Claude's draft ${name}, not yet accepted` : `Main scenario with ${name}`}: leaves at ${left && left !== "any step" ? `step ${left}` : "any step"}, ${how}.`;
    }
    return { id: prefix + sc.id, extId: extId || null, code, when, label: draft ? `Draft ${label}` : label, ext: e || null, draft, steps: out, summary, end: endView };
  });
}

/** Product-wide extensions that apply to this use case (derive decided which). */
function productWide(data, u) {
  const d = (((data.derived || {}).useCases || {})[u.id] || {}).scenarios || [];
  const ids = d.map(([id]) => id).filter((id) => String(id).startsWith("*")).map((id) => id.slice(1));
  const all = Array.isArray((data.project || {}).extensions) ? data.project.extensions : [];
  return ids.map((id) => all.find((e) => isObj(e) && e.id === id)).filter(Boolean);
}

/** Every scenario of use case u to show, in order: Main, extensions in reading order, product-wide, then drafts. */
export function scenarioList(data, u) {
  const uc = filled(data.project, u);
  const pw = productWide(data, u);
  const raw = scenarios(uc, { productExtensions: pw });
  const nums = numbers(uc);
  const rank = new Map(nums.order.map((id, i) => [id, i]));
  const keyOf = (id) => (id === "main" ? -1 : id.startsWith("*") ? 1e6 : rank.get(id.split("@")[0]) ?? 1e5);
  const list = items(data, uc, raw.slice().sort((a, b) => keyOf(a.id) - keyOf(b.id)));

  const file = (data.sources || {})[u.id];
  const have = new Set(extsOf(uc).map((e) => e.id));
  for (const d of data.drafts || []) {
    if (!SHOWN_DRAFTS.has(d.state)) continue;
    const doc = draftedDoc(u, file, d);
    if (!isObj(doc) || doc.id !== u.id) continue;
    const du = filled(data.project, doc);
    const draws = scenarios(du, { productExtensions: [] });
    const added = new Set(extsOf(du).map((e) => e.id).filter((id) => !have.has(id)));
    const mainChanged = JSON.stringify(mainOf(du)) !== JSON.stringify(mainOf(uc));
    const pick = draws.filter((s) => (s.id === "main" ? mainChanged : added.has(s.id.split("@")[0])));
    list.push(...items(data, du, pick, { draft: d, prefix: `draft:${d.id}:` }));
  }
  return list;
}
