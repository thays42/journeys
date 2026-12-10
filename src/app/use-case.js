// The Use case page frame: its title (edited in place) and the tabs Definition 1, Walkthrough 2, Map 3.
import { html, useEffect } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { href, navigate } from "./router.js";
import { EditField, Empty } from "./ui.js";
import { markOpened } from "./use-cases.js";
import { Comments } from "./comments.js";

export const UC_TABS = [["definition", "Definition", "1"], ["walkthrough", "Walkthrough", "2"], ["map", "Map", "3"]];

const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;

/** route: { id, tab }; tabs: { definition, walkthrough, map } components given the use case (missing ones show Empty). */
export function UseCasePage({ route, tabs = {} }) {
  const store = useStore();
  const { data } = store.state;
  const u = (data.useCases || []).find((x) => x.id === route.id);
  useEffect(() => {
    const on = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      const t = UC_TABS.find(([, , k]) => k === e.key);
      if (t && route.id) navigate(href("uc", route.id, t[0]));
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [route.id]);
  useEffect(() => { if (u) markOpened(data, u.id); }, [route.id, Boolean(u)]);
  if (!u) return html`<${Empty} title="No such use case">${route.id} is not in this model. <a href=${href("use-cases")}>All use cases</a><//>`;
  const file = (data.sources || {})[u.id];
  const Tab = tabs[route.tab];
  const label = UC_TABS.find(([t]) => t === route.tab)[1];
  return html`<article class="ja-uc">
    <h1 class="ja-h1"><${EditField} value=${u.title} file=${file} path="/title" label="Title" /></h1>
    <p class="ja-muted ja-id">${u.id}</p>
    <nav class="ja-tabs" aria-label="Use case views">
      ${UC_TABS.map(([t, name, k]) => html`<a key=${t} href=${href("uc", u.id, t)} class=${t === route.tab ? "ja-tab is-here" : "ja-tab"} aria-current=${t === route.tab ? "page" : undefined}>${name}<kbd class="ja-kbd">${k}</kbd></a>`)}
    </nav>
    ${Tab ? html`<${Tab} useCase=${u} route=${route} />` : html`<${Empty} title=${label}>The ${label} of this use case is not built yet.<//>`}
    <${Comments} key=${u.id} useCase=${u} />
  </article>`;
}
