// Everything derived from the product model (spec: "Derived data"). Browser-safe: no Node imports, so the explorer
// can derive a model with a rule added to preview what the rule would close.
import { createModel } from "./model.js";
import { scenarios } from "./scenarios.js";
import { candidates } from "./candidates.js";
import { statusOf } from "./status.js";
import { screenQuestions, conditionQuestions } from "./questions.js";
import { reach, refErrors, layersOf, productExtensionsFor } from "./reach.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Everything derived from the model. With raw, decisions and rules are ignored, so "open" means
 * "asked and no extension answers it". Each use case also carries `extensions`, its extension count,
 * and each candidate its `question` (neither is in the reference script's golden files).
 */
export function derive(project, useCases, { raw = false } = {}) {
  const m = createModel(project, useCases);
  const sq = screenQuestions(m, { raw }), cq = conditionQuestions(m, { raw });
  const screenKeys = new Set(Object.keys(sq)), conditionKeys = new Set(Object.keys(cq));
  const out = {};
  for (const u of m.ucs.values()) {
    const cands = candidates(m, u);
    const r = statusOf(m, u, cands, { raw, screenKeys, conditionKeys });
    out[u.id] = {
      candidates: [...cands.values()].map(({ key, kind, anchor, question, status, gen, type, from, to, causes }) =>
        ({ anchor, key, kind, question, status, ...Object.fromEntries(Object.entries({ gen, type, from, to, causes }).filter(([, v]) => v !== undefined)) })).sort((a, b) => cmp(a.key, b.key)),
      unpredicted: r.unpredicted.map((e) => e.id).sort(cmp),
      suggestions: r.suggestions,
      screenOnly: r.screenOnly,
      stale: r.stale,
      scenarios: scenarios(u, { productExtensions: productExtensionsFor(m, u, { raw }) }).map((s) => [s.id, s.steps.map((st) => (st._set ? null : st.id))]),
      layers: layersOf(m, u),
      extensions: (u.extensions || []).filter(isObj).length,
    };
  }
  const { unreached, uncaused } = reach(m, { raw });
  return {
    useCases: out,
    screenQuestions: sq,
    conditionQuestions: cq,
    unreached: unreached.sort(cmp),
    uncaused: uncaused.sort(cmp),
    refErrors: refErrors(m).sort(cmp),
    warnings: [...new Set(m.warnings)].sort(cmp),
  };
}

/** { extensions, open, dismissed, unpredicted } for one use case, or summed over all. Never a ratio. */
export function coverage(derived, ucId) {
  const ids = ucId ? [ucId] : Object.keys(derived.useCases);
  const c = { extensions: 0, open: 0, dismissed: 0, unpredicted: 0 };
  for (const id of ids) {
    const u = derived.useCases[id];
    c.extensions += u.extensions;
    c.unpredicted += u.unpredicted.length;
    for (const k of u.candidates) {
      if (k.status === "open") c.open++;
      else if (["not-applicable", "elsewhere", "rule"].includes(k.status)) c.dismissed++;
    }
  }
  return c;
}
