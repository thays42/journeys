// Browser test: useStore draws a store change that comes before its subscription (spec: "Live updates"). Preact runs
// effects after paint, so a change in that gap has no listener to tell.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;
before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

test("useStore draws a change that came before it subscribed", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const page = t.page;
    await page.goto(t.url + "src/app/app.css");
    const text = await page.evaluate(async () => {
      const { html, render } = await import("/src/vendor/preact-htm.js");
      const { StoreContext, useStore } = await import("/src/app/store.js");
      const listeners = new Set();
      const store = { state: { n: 0 }, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
      const set = (n) => { store.state = { n }; for (const fn of listeners) fn(store.state); };
      const Show = () => { const s = useStore(); return html`<p id="n">${s.state.n}</p>`; };
      document.body.innerHTML = "<div id=root></div>";
      render(html`<${StoreContext.Provider} value=${store}><${Show} /><//>`, document.getElementById("root"));
      set(1);   // before the effect runs: no listener yet
      for (let i = 0; i < 10; i++) await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));
      return document.getElementById("n").textContent;
    });
    assert.equal(text, "1");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
