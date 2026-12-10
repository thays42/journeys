// Steps of a use case and where an extension's `at` points (shared by model.js and scenarios.js).

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

export const mainSteps = (uc) => (uc.steps || []).filter(isObj);
export const extSteps = (ext) => (ext.steps || []).filter(isObj);

/** True when loc (from resolveAt) is a step of ext or of an extension nested in it. */
export function insideOf(uc, loc, ext) {
  for (let c = loc && loc.container, n = 0; c && c !== "main" && n < 16; n++) {
    if (c.id === ext.id) return true;
    const up = resolveAt(uc, c.at);
    c = up && up.container;
  }
  return false;
}

/** Where `at` points: { container: "main" | extension, index } or null. */
export function resolveAt(uc, at) {
  const main = mainSteps(uc);
  const exts = new Map((uc.extensions || []).filter(isObj).map((e) => [e.id, e]));
  const find = (ref) => {
    if (typeof ref === "number" || (typeof ref === "string" && /^\d+$/.test(ref))) {
      const i = Number(ref) - 1;
      return i >= 0 && i < main.length ? { container: "main", index: i } : null;
    }
    const i = main.findIndex((s) => s.id === ref);
    if (i >= 0) return { container: "main", index: i };
    const m = /^(.+)\.(\d+)$/.exec(String(ref));
    if (m && exts.has(m[1])) return { container: exts.get(m[1]), index: Number(m[2]) - 1 };
    for (const e of exts.values()) {
      const j = extSteps(e).findIndex((s) => s.id === ref);
      if (j >= 0) return { container: e, index: j };
    }
    return null;
  };
  if (at === "*") return { container: "main", index: 0 };
  if (Array.isArray(at)) return at.length ? find(at[0]) : null;
  if (typeof at === "string" && at.includes("..")) return find(at.split("..")[0]);
  if (typeof at === "string" && /^\d+-\d+$/.test(at)) return find(Number(at.split("-")[0]));
  return find(at);
}
