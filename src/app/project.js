// The Project page: what project.json says about the product as a whole and about the running app the previews and
// the exported tests point at. The rest of project.json is edited in its own lens.
import { html, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { Button, EditField, act } from "./ui.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const setKey = (file, path, now, value) => (value === undefined ? { op: "remove", file, path, base: now }
  : now === undefined ? { op: "add", file, path, value } : { op: "replace", file, path, base: now, value });

function Fixtures({ file, fixtures }) {
  const store = useStore();
  const shown = fixtures === undefined ? "" : JSON.stringify(fixtures, null, 2);
  const [text, setText] = useState(shown);
  const [seen, setSeen] = useState(shown);
  if (seen !== shown) { setSeen(shown); setText(shown); }
  let value, bad = "";
  if (text.trim()) { try { value = JSON.parse(text); if (!isObj(value)) bad = "Fixtures are a JSON object: { … }"; } catch (e) { bad = `Not JSON: ${e.message}`; } }
  const same = JSON.stringify(value) === JSON.stringify(fixtures);
  if (!store.state.writable) return html`<pre class="ja-json">${shown || "None"}</pre>`;
  return html`<div class="ja-author">
    <textarea class="ja-input ja-code" rows="8" aria-label="Fixtures as JSON" value=${text} placeholder='None: { "lists": [{ "title": "Groceries" }] }' onInput=${(e) => setText(e.currentTarget.value)}></textarea>
    ${bad ? html`<p class="ja-error" role="alert">${bad}</p>` : null}
    <div class="ja-row"><${Button} variant="primary" disabled=${Boolean(bad) || same} onClick=${() => act(() => store.edit(setKey(file, "/fixtures", fixtures, value)), "Saved the fixtures", store.undo)}>Save fixtures<//>
      <span class="ja-saves">Saves to .journeys/project.json</span></div>
  </div>`;
}

export function Project() {
  const store = useStore();
  const data = store.state.data;
  const p = data.project || {};
  const file = data.sources.project;
  const pr = p.project;
  const app = isObj(p.app) ? p.app : {};
  const name = isObj(pr) ? pr.name : pr;
  /** One key of the `project` object; a product written as a bare name becomes an object when it gains a second fact. */
  const ofProject = (key) => (t) => {
    const v = t.trim() || undefined;
    if (isObj(pr)) return store.edit(setKey(file, `/project/${key}`, pr[key], v));
    if (key === "name") return store.edit(setKey(file, "/project", pr, v));
    return store.edit(setKey(file, "/project", pr, { ...(pr ? { name: pr } : {}), ...(v ? { [key]: v } : {}) }));
  };
  const ofApp = (key) => (t) => {
    const v = t.trim() || undefined;
    if (isObj(p.app)) return store.edit(setKey(file, `/app/${key}`, app[key], v));
    return store.edit(setKey(file, "/app", p.app, v ? { [key]: v } : undefined));
  };
  const field = (cap, value, label, onSave, placeholder, note, multiline = false) => html`<div class="ja-project-row">
    <div class="ja-cap">${cap}</div>
    <p><${EditField} value=${value} file=${file} path="/project" label=${label} onSave=${onSave} placeholder=${placeholder} multiline=${multiline} /></p>
    ${note ? html`<p class="ja-saves">${note}</p>` : null}
  </div>`;
  return html`<section class="ja-project">
    <h1 class="ja-h1">Project</h1>
    <p class="ja-lede">What the model says about the product as a whole. People, screens, objects and conditions have their own pages.</p>
    <section class="ja-side-card" aria-labelledby="ja-proj-product"><h2 id="ja-proj-product" class="ja-h3">Product</h2>
      ${field("Name", name, "Product name", ofProject("name"), "No name")}
      ${field("Description", isObj(pr) ? pr.description : undefined, "Description", ofProject("description"), "None: one or two sentences on what the product is", "", true)}
      ${field("Subject", isObj(pr) ? pr.subject : undefined, "Subject", ofProject("subject"), "None: what the product is about, for Claude", "Claude reads this before it interviews you or drafts.")}
    </section>
    <section class="ja-side-card" aria-labelledby="ja-proj-app"><h2 id="ja-proj-app" class="ja-h3">Running app</h2>
      <p class="ja-muted">Only needed when the model is checked against the real product: exported tests and the drift check open it.</p>
      ${field("Address", app.url, "Address of the running app", ofApp("url"), "None: http://localhost:3000")}
      ${field("Anchor attribute", app.anchorAttr, "Anchor attribute", ofApp("anchorAttr"), "None: data-testid", "The HTML attribute that names what a step taps or types into.")}
      ${field("Seed parameter", app.seedParam, "Seed parameter", ofApp("seedParam"), "None: seed", "The URL parameter that puts the app in a use case's start state.")}
    </section>
    <section class="ja-side-card" aria-labelledby="ja-proj-fix"><h2 id="ja-proj-fix" class="ja-h3">Fixtures</h2>
      <p class="ja-muted">Sample data the previews and the start states draw on, as JSON.</p>
      <${Fixtures} file=${file} fixtures=${p.fixtures} />
    </section>
  </section>`;
}
