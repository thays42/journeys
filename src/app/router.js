// Hash routes, so the built file works from file:// (plan 3, "Global Constraints").
//   #/inbox  #/coverage  #/history  #/use-cases  #/uc/<id>/definition|walkthrough|map
//   #/people  #/screens  #/screen/<name>  #/objects  #/object/<id>  #/conditions  #/project  #/guide      (each may end in ?key=value&…)
import { useEffect, useState } from "../vendor/preact-htm.js";

export const LENSES = ["inbox", "coverage", "history", "use-cases", "uc", "people", "screens", "screen", "objects", "object", "conditions", "project", "guide"];
export const TABS = ["definition", "walkthrough", "map"];

/** { lens, id, tab, params } for a hash; an unknown or empty one is the Inbox. */
export function parseRoute(hash = "") {
  const raw = String(hash).replace(/^#/, "");
  const q = raw.indexOf("?");
  const path = q < 0 ? raw : raw.slice(0, q);
  const params = Object.fromEntries(new URLSearchParams(q < 0 ? "" : raw.slice(q + 1)));
  const parts = path.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const [lens, id, tab] = parts;
  if (!LENSES.includes(lens)) return { lens: "inbox", id: null, tab: null, params };
  if (lens === "uc") return { lens, id: id || null, tab: TABS.includes(tab) ? tab : "definition", params };
  return { lens, id: ["screen", "object"].includes(lens) ? id || null : null, tab: null, params };
}

/** The hash for a route: href("uc", "uc-lists-01", "map"), href("use-cases", null, null, { goal: "plan" }). */
export function href(lens, id, tab, params) {
  const path = [lens, id, tab].filter((x) => x != null && x !== "").map((x) => encodeURIComponent(x)).join("/");
  const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== "")).toString() : "";
  return `#/${path}${qs ? "?" + qs : ""}`;
}

export function navigate(hash) {
  if (location.hash !== hash) location.hash = hash;
}

const pathOf = (hash) => String(hash).replace(/^#/, "").split("?")[0];

/** The current route; re-renders on hashchange. */
export function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    // A different page opens at its top; a change of query alone (a filter, a scenario) keeps the scroll.
    let path = pathOf(location.hash);
    const on = () => {
      const next = pathOf(location.hash);
      if (next !== path) { scrollTo(0, 0); const m = document.querySelector(".ja-main"); if (m) m.scrollTop = 0; }
      path = next;
      setHash(location.hash);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return parseRoute(hash);
}
