// The product explorer: mount(root, { api, events, data, writable, base }) renders the shell and the lens the hash names.
import { html, render } from "../vendor/preact-htm.js";
import { createStore, StoreContext } from "./store.js";
import { useRoute } from "./router.js";
import { Shell, LENS_LABEL } from "./shell.js";
import { UseCasePage } from "./use-case.js";
import { UseCasesList } from "./use-cases.js";
import { Definition } from "./definition.js";
import { Walkthrough } from "./walkthrough.js";
import { UseCaseMap } from "./map.js";
import { Inbox } from "./inbox.js";
import { Coverage } from "./coverage.js";
import { History } from "./history.js";
import { ScreensList, ScreenPage } from "./screens.js";
import { ObjectsList, ObjectPage } from "./objects.js";
import { Conditions } from "./conditions.js";
import { People } from "./people.js";
import { Project } from "./project.js";
import { Guide } from "./guide.js";
import { Empty } from "./ui.js";
import { Coach } from "./coach.js";

/** A lens that is not built yet: its name and an empty state. */
const Placeholder = ({ lens }) => html`<section>
  <h1 class="ja-h1">${LENS_LABEL[lens]}</h1>
  <${Empty} title="Nothing to show here yet">The ${LENS_LABEL[lens]} lens is not built yet.<//>
</section>`;

const LENSES = {
  inbox: ({ route }) => html`<${Inbox} route=${route} />`,
  coverage: ({ route }) => html`<${Coverage} key=${JSON.stringify(route.params)} route=${route} />`,
  history: () => html`<${History} />`,
  "use-cases": ({ route }) => html`<${UseCasesList} route=${route} />`,
  people: () => html`<${People} />`,
  project: () => html`<${Project} />`,
  guide: () => html`<${Guide} />`,
  screens: () => html`<${ScreensList} />`,
  screen: ({ route }) => html`<${ScreenPage} key=${route.id} route=${route} />`,
  objects: () => html`<${ObjectsList} />`,
  object: ({ route }) => html`<${ObjectPage} key=${route.id} route=${route} />`,
  conditions: ({ route }) => html`<${Conditions} route=${route} />`,
  uc: ({ route }) => html`<${UseCasePage} route=${route} tabs=${{ definition: Definition, walkthrough: Walkthrough, map: UseCaseMap }} />`,
};

function App({ tutorial }) {
  const route = useRoute();
  const Lens = LENSES[route.lens];
  return html`<${Shell}>${Lens ? html`<${Lens} route=${route} />` : html`<${Placeholder} lens=${route.lens} />`}<//>
    ${tutorial ? html`<${Coach} api=${tutorial} />` : null}`;
}

/** tutorial: the tutorial server's API path (`journeys tutorial`); the coach panel shows only then. */
/**
 * A box marked autofocus takes the focus when it appears, not only on page load: "+ Screen" then typing goes into the
 * new box. (Browsers honour autofocus once per page; forms here open long after.)
 */
function focusNewBoxes(root) {
  if (typeof MutationObserver === "undefined") return;
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      const el = n.matches("[autofocus]") ? n : n.querySelector("[autofocus]");
      if (el && !el.disabled) { el.focus(); return; }
    }
  }).observe(root, { childList: true, subtree: true });
}

export function mount(root, { api, events, data, writable = false, base, tutorial } = {}) {
  focusNewBoxes(root);
  const store = createStore({ api, events, data, writable, base });
  if (!location.hash || location.hash === "#" || location.hash === "#/") history.replaceState(null, "", "#/inbox");
  render(html`<${StoreContext.Provider} value=${store}><${App} tutorial=${tutorial} /><//>`, root);
  return store;
}
