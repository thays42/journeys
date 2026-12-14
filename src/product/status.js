// Status of each candidate: decision, then handled, then rule, then open (spec: "Status").
import { extAnswers, shownKeys, ucSurfaces, wildMoveKey } from "./candidates.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
/** Step keys an extension at their step may answer: shown as suggestions, never counted. */
const STEP_KEYS = ["silent:", "external:", "agent:", "input:", "backout@", "permission:", "limit:", "race:"];
const DECIDED = ["not-applicable", "elsewhere", "open"];

/**
 * `decides` is a key or a pattern (or a list of them); only `*` is a wildcard.
 * A pattern that names an object state (object:<type>:<state>) decides that state however it is reached,
 * so it also matches every move into it (object:<type>:<from>><state>).
 */
export function ruleMatches(rule, key) {
  const d = rule.decides;
  const pats = (Array.isArray(d) ? d : [d]).flatMap((p) => {
    const m = p && /^object:([^:]+):([^:>*]+)$/.exec(String(p));
    return m ? [p, `object:${m[1]}:*>${m[2]}`] : [p];
  });
  return pats.some((p) => {
    if (!p) return false;
    const re = new RegExp("^" + String(p).split("*").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
    return re.test(key);
  });
}

/** Every given appliesTo field must match. */
export function ruleApplies(rule, uc, surfaces) {
  const ap = rule.appliesTo;
  if (!ap) return true;
  if (ap.useCases && !ap.useCases.includes(uc.id)) return false;
  if (ap.notUseCases && ap.notUseCases.includes(uc.id)) return false;
  if (ap.groups && !(ap.groups.includes(uc.group) || ap.groups.some((g) => String(uc.id).startsWith(`uc-${g}-`)))) return false;
  if (ap.goals && !ap.goals.includes(uc.goal)) return false;
  if (ap.surfaces && !ap.surfaces.some((s) => surfaces.has(s))) return false;
  return true;
}

/** The candidate keys a set of answered keys closes: exact keys, and every move into a state for object:<type>:*><to>. */
function keysIn(answers, cands) {
  const out = [];
  for (const k of cands.keys()) if (answers.has(k) || answers.has(wildMoveKey(k))) out.push(k);
  return out;
}

const answersList = (e) => (typeof e.answers === "string" ? [e.answers] : (e.answers || []));

/**
 * Set status (and ext or rule) on every candidate in cands. With raw, decisions and rules are ignored.
 * Returns { unpredicted: extensions, suggestions: { extId: keys }, screenOnly: extIds, stale: decision keys }.
 */
export function statusOf(model, uc, cands, { raw = false, screenKeys = new Set(), conditionKeys = new Set() } = {}) {
  const dec = raw ? {} : (uc.decisions || {});
  const surfaces = ucSurfaces(uc);
  const handled = new Map();
  const handle = (k, id) => { if (!handled.has(k)) handled.set(k, []); handled.get(k).push(id); };
  const unpredicted = [], suggestions = {}, screenOnly = [];
  for (const e of model.productExtensions)
    if (ruleApplies(e, uc, surfaces) && (dec[`extension:${e.id}`] || {}).decision !== "not-applicable") for (const k of keysIn(extAnswers(model, uc, e), cands)) handle(k, e.id);
  for (const e of uc.extensions || []) {
    if (!isObj(e)) continue;
    const answers = extAnswers(model, uc, e);
    const ks = keysIn(answers, cands);
    const shown = shownKeys(model, uc, e);
    // Suggestions, never counted: what the first step shows, and (with no answers) the step questions at its step.
    const sug = new Set(keysIn(shown, cands).filter((k) => !ks.includes(k)));
    if (!ks.length) {
      const ats = Array.isArray(e.at) ? e.at : [e.at];
      for (const c of cands.values()) if (STEP_KEYS.some((p) => c.key.startsWith(p)) && ats.includes(c.anchor)) sug.add(c.key);
    }
    if (sug.size) suggestions[e.id] = [...sug].sort();
    for (const k of ks) handle(k, e.id);
    for (const k of new Set(answersList(e)))
      if (!cands.has(k) && !conditionKeys.has(k) && !screenKeys.has(k)) model.warnings.push(`${uc.id} ${e.id}: answers ${k}, which is not asked here`);
    if (ks.length) continue;
    if ([...answers, ...shown].some((k) => conditionKeys.has(k))) continue;
    unpredicted.push(e);
    if ([...answers, ...shown].some((k) => screenKeys.has(k))) screenOnly.push(e.id);
  }
  for (const [k, c] of cands) {
    const d = dec[k];
    if (d && DECIDED.includes(d.decision)) {
      c.status = d.decision; c.by = d.by; c.reviewed = d.reviewed ?? d.confirmed ?? true;
      continue;
    }
    if (handled.has(k)) { c.status = "handled"; c.ext = handled.get(k); continue; }
    const hit = raw ? [] : Object.entries(model.rules).filter(([, r]) => ruleMatches(r, k) && ruleApplies(r, uc, surfaces)).map(([id]) => id);
    if (hit.length) { c.status = "rule"; c.rule = hit[0]; continue; }
    c.status = "open";
  }
  const stale = Object.keys(dec).filter((k) => !cands.has(k) && !k.startsWith("extension:")).sort();
  return { unpredicted, suggestions, screenOnly: screenOnly.sort(), stale };
}
