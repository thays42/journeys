// Browser test: a form that takes focus has it as soon as it is drawn, not a frame later (spec: "Decisions": the
// reason box has focus). Tests and people who type at once would otherwise type into the page.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;
before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

test("the Not applicable reason box has focus when render returns", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "src/app/app.css");
    const focused = await t.page.evaluate(async () => {
      const { html, render } = await import("/src/vendor/preact-htm.js");
      const { ReasonForm } = await import("/src/app/ui.js");
      document.body.innerHTML = "<div id=root></div>";
      render(html`<${ReasonForm} onSave=${() => {}} onCancel=${() => {}} />`, document.getElementById("root"));
      return document.activeElement && document.activeElement.getAttribute("aria-label");
    });
    assert.equal(focused, "Why it does not apply");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
