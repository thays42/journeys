// Display numbers for a use case (spec: "Use case file"): main steps 1, 2, 3; an extension at step 2 is 2a, 2b; its
// steps 2a.1, 2a.2; one at 2a.1 is 2a.1a; at a range 2-4a, at a list 2,4a, at any step *a. Derived from position,
// never stored. Steps without an id get the default the tool writes (s1, s2; <extension>.1).

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const letter = (n) => (n < 26 ? LETTERS[n] : letter(Math.floor(n / 26) - 1) + LETTERS[n % 26]);

/** The step's id, or the default one the tool writes on first save. */
export const stepId = (st, i, prefix = "s") => (isObj(st) && st.id !== undefined ? String(st.id) : `${prefix}${i + 1}`);

export const mainOf = (uc) => (uc.steps || []).filter(isObj);
export const extsOf = (uc) => (uc.extensions || []).filter(isObj);
export const extStepsOf = (e) => (e.steps || []).filter(isObj);

/** "pick..accept" → ["pick", "accept"]; a list stays a list; anything else is one reference. */
const atParts = (at) => {
  if (Array.isArray(at)) return { kind: "list", refs: at.map(String) };
  if (at === "*") return { kind: "any", refs: [] };
  const s = String(at ?? "");
  if (s.includes("..")) return { kind: "range", refs: s.split("..") };
  if (/^\d+-\d+$/.test(s)) return { kind: "range", refs: s.split("-") };
  return { kind: "one", refs: [s] };
};

/**
 * numbers(uc) → { step: Map(stepId → "2a.1"), ext: Map(extId → "2a"), anchor: Map(extId → main step index or -1),
 * order: extension ids in reading order (band first: *, ranges and lists; then by step, nested after their parent) }.
 */
export function numbers(uc) {
  const step = new Map(), ext = new Map(), anchor = new Map(), parent = new Map();
  mainOf(uc).forEach((st, i) => step.set(stepId(st, i), String(i + 1)));
  const refLabel = (r) => step.get(r) ?? (/^\d+$/.test(r) ? r : null);
  const exts = extsOf(uc);
  const count = new Map();
  let left = exts.slice();
  // Nested extensions need their parent's step labels: resolve in passes.
  for (let pass = 0; pass < 12 && left.length; pass++) {
    const next = [];
    for (const e of left) {
      const { kind, refs } = atParts(e.at);
      let base;
      if (kind === "any") base = "*";
      else {
        const labels = refs.map(refLabel);
        if (labels.some((l) => l === null)) { next.push(e); continue; }
        base = kind === "range" ? labels.join("-") : labels.join(",");
      }
      const n = count.get(base) || 0;
      count.set(base, n + 1);
      const label = `${base}${letter(n)}`;
      ext.set(e.id, label);
      extStepsOf(e).forEach((st, i) => step.set(stepId(st, i, `${e.id}.`), `${label}.${i + 1}`));
      const first = refs[0];
      const mainIdx = mainOf(uc).findIndex((st, i) => stepId(st, i) === first || String(i + 1) === first);
      anchor.set(e.id, kind === "one" && mainIdx >= 0 ? mainIdx : -1);
      if (kind === "one" && mainIdx < 0) {
        const owner = exts.find((x) => extStepsOf(x).some((st, i) => stepId(st, i, `${x.id}.`) === first));
        if (owner) parent.set(e.id, { ext: owner.id, at: first });
      }
    }
    if (next.length === left.length) break;
    left = next;
  }
  for (const e of left) { ext.set(e.id, "?"); anchor.set(e.id, -1); }

  // Reading order: the band (*, ranges, lists, unresolved), then each main step's extensions, each followed by the
  // extensions nested in it, in the order of the steps they sit at.
  const order = [];
  const nestedIn = (id) => exts.filter((x) => parent.get(x.id)?.ext === id);
  const visit = (e) => {
    order.push(e.id);
    const own = extStepsOf(e).map((st, i) => stepId(st, i, `${e.id}.`));
    for (const sid of own) for (const x of nestedIn(e.id)) if (parent.get(x.id).at === sid) visit(x);
  };
  for (const e of exts) if (anchor.get(e.id) === -1 && !parent.has(e.id)) visit(e);
  mainOf(uc).forEach((_, i) => { for (const e of exts) if (anchor.get(e.id) === i) visit(e); });
  return { step, ext, anchor, order };
}

/** Where a step reference points, as a display number ("step 3", "step 2a.1"), for rejoins and includes. */
export function stepLabel(nums, ref) {
  const n = nums.step.get(String(ref));
  return n ? `step ${n}` : `step ${ref}`;
}
