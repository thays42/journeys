// Browser tests for the last parts of the model edited by hand: surfaces, a screen's settings, product areas, a rule's
// decides and scope, a condition's values, where an extension starts and ends, and a step's beats.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { loadProduct } from "../src/product/load.js";
import { validateProduct } from "../src/product/validate.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const json = async (f) => JSON.parse(await readFile(f, "utf8"));
const errorsOf = async (dir) => { const { project, useCases, problems } = await loadProduct(dir); return [...problems, ...validateProduct(project, useCases).errors]; };
const toast = (t, re) => t.page.getByRole("status").getByText(re).last().waitFor();
const P = (t) => json(join(t.dir, "project.json"));
const U = (t, id = "uc-keep-01") => json(join(t.dir, "use-cases", `${id}.json`));


/** A model with surfaces, areas, a rule, conditions and a use case with one extension. */
const model = async (root, dir) => {
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), JSON.stringify({
    project: { name: "Reading list" },
    surfaces: { tablet: { label: "Tablet" }, web: { label: "Web" } },
    groups: [{ id: "spare", label: "Spare area" }, { id: "keep", label: "Keeping" }],
    personas: { maya: { label: "Maya" } },
    goals: { keep: { title: "Keep track", personas: ["maya"] } },
    screens: { List: {}, "Add book": {} },
    objects: { book: { label: "Book", states: { saved: {} } } },
    conditions: { offline: { label: "Offline", everywhere: true }, slow: { label: "Slow network" } },
    rules: { "r-offline": { text: "Offline shows a banner and saves later.", decides: "condition:offline" } },
  }));
  await writeFile(join(dir, "use-cases", "uc-keep-01.json"), JSON.stringify({
    id: "uc-keep-01", title: "Save a book", goal: "keep",
    steps: [{ action: "Tap +.", screen: "List" }, { action: "Type the title.", screen: "Add book" }, { action: "Save.", transitions: [{ object: "book", from: "none", to: "saved" }] }],
    extensions: [{ id: "dupe", at: "s3", when: "The book is already on the list.", steps: [{ action: "Show the book that is there." }], end: { outcome: "success" } }],
  }));
  await writeFile(join(dir, "use-cases", "uc-keep-02.json"), JSON.stringify({ id: "uc-keep-02", title: "Find a book", goal: "keep", steps: [{ action: "Type in the search box." }] }));
};
/** Type into an EditField named by its label, and save with Enter. */
const retype = async (scope, label, text) => {
  await scope.getByRole("button", { name: `Edit ${label.toLowerCase()}` }).click();
  await scope.getByRole("textbox", { name: label }).fill(text);
  await scope.getByRole("textbox", { name: label }).press("Enter");
};

test("Screens: a surface is added, sized, set dark and deleted; one a screen is on is not", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/screens");
    const s = t.page.getByRole("region", { name: "Surfaces" });
    await s.getByRole("button", { name: "+ Surface" }).click();
    await s.getByRole("textbox", { name: "New surface" }).fill("Phone");
    await s.getByRole("button", { name: "Add surface" }).click();
    await toast(t, /Added the surface Phone/);
    assert.deepEqual((await P(t)).surfaces.phone, { label: "Phone" });
    await s.getByRole("spinbutton", { name: "Width of Phone" }).fill("390");
    await s.getByRole("spinbutton", { name: "Height of Phone" }).fill("844");
    await s.getByRole("spinbutton", { name: "Height of Phone" }).press("Tab");
    await toast(t, /Phone is 390 × 844/);
    assert.deepEqual((await P(t)).surfaces.phone.viewport, { width: 390, height: 844 });
    await s.getByRole("combobox", { name: "Color scheme of Phone" }).selectOption("dark");
    await toast(t, /Phone is shown dark/);
    assert.equal((await P(t)).surfaces.phone.colorScheme, "dark");
    await s.getByRole("button", { name: "Delete the surface Tablet" }).click();
    await toast(t, /Deleted the surface "Tablet"/);
    assert.deepEqual(Object.keys((await P(t)).surfaces), ["web", "phone"]);

    await t.page.goto(t.url + "#/screen/List");
    const set = t.page.getByRole("region", { name: "Settings" });
    await set.getByRole("combobox", { name: "Surface" }).selectOption("phone");
    await toast(t, /List is on Phone/);
    await set.getByRole("combobox", { name: "Kind" }).selectOption("confirm");
    await toast(t, /List is a confirm screen/);
    const prev = t.page.getByRole("region", { name: "Preview and tests" });
    await retype(prev, "Route of List", "/lists/:id");
    await retype(prev, "Preview of List", "../app/list.html");
    await prev.getByText("../app/list.html").waitFor();
    assert.deepEqual((await P(t)).screens.List, { surface: "phone", kind: "confirm", route: "/lists/:id", preview: "../app/list.html" });

    await t.page.goto(t.url + "#/screens");
    await s.getByRole("button", { name: "Delete the surface Phone" }).click();
    await toast(t, /Not deleted: /);
    assert.ok("phone" in (await P(t)).surfaces);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Use cases: a product area is added, a use case moves to it, and only an unused area is deleted", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/use-cases");
    const a = t.page.getByRole("region", { name: "Product areas" });
    await a.getByRole("button", { name: "+ Area" }).click();
    await a.getByRole("textbox", { name: "New area" }).fill("Lending");
    await a.getByRole("button", { name: "Add area" }).click();
    await toast(t, /Added the area Lending/);
    assert.deepEqual((await P(t)).groups[2], { id: "lending", label: "Lending" });

    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    await t.page.getByRole("button", { name: "Change the product area" }).click();
    await t.page.getByRole("combobox", { name: "Product area of this use case" }).selectOption("lending");
    await toast(t, /Moved to Lending/);
    assert.equal((await U(t)).group, "lending");

    await t.page.goto(t.url + "#/use-cases");
    await a.getByRole("button", { name: "Delete the area Lending" }).click();
    await toast(t, /Not deleted: Save a book still uses it/);
    await a.getByRole("button", { name: "Delete the area Spare area" }).click();
    await toast(t, /Deleted the area "Spare area"/);
    assert.deepEqual((await P(t)).groups.map((g) => g.id), ["keep", "lending"]);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Coverage: a rule's decides and its scope are changed in the Rules tab", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/coverage?tab=rules");
    const row = t.page.locator('[data-rule="r-offline"]');
    await retype(row, "Rule r-offline decides", "condition:slow");
    await row.getByText("condition:slow").waitFor();
    assert.equal((await P(t)).rules["r-offline"].decides, "condition:slow");
    await row.getByRole("button", { name: "Edit the scope of r-offline" }).click();
    const f = t.page.getByRole("group", { name: "Scope of r-offline" });
    await f.getByRole("checkbox", { name: "Save a book" }).check();
    await f.getByRole("checkbox", { name: "Keeping" }).check();
    await f.getByRole("button", { name: "Save scope" }).click();
    await toast(t, /Saved the scope/);
    await f.waitFor({ state: "hidden" });
    assert.deepEqual((await P(t)).rules["r-offline"].appliesTo, { groups: ["keep"], useCases: ["uc-keep-01"] });
    await row.getByRole("button", { name: "Edit the scope of r-offline" }).click();
    await f.getByRole("checkbox", { name: "Save a book" }).uncheck();
    await f.getByRole("checkbox", { name: "Keeping" }).uncheck();
    await f.getByRole("button", { name: "Save scope" }).click();
    await toast(t, /Saved the scope/);
    await f.waitFor({ state: "hidden" });
    assert.equal("appliesTo" in (await P(t)).rules["r-offline"], false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Conditions: a condition's values are typed with commas, and cleared", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/conditions?c=slow");
    const d = t.page.locator('[data-detail="slow"]');
    await retype(d, "Condition slow values", "3g, edge");
    await d.getByText("3g, edge").waitFor();
    assert.deepEqual((await P(t)).conditions.slow.values, ["3g", "edge"]);
    await retype(d, "Condition slow values", "");
    await d.getByText("on / off").waitFor();
    assert.equal("values" in (await P(t)).conditions.slow, false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: an extension covers a range of steps, sits inside another, starts anywhere, and continues in another use case", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    await t.page.getByRole("button", { name: "Add extension" }).click();
    const f = t.page.getByRole("group", { name: "Write the extension" });
    await f.getByRole("combobox", { name: "At step" }).selectOption("s1");
    await f.getByRole("combobox", { name: "Through step" }).selectOption("s3");
    await f.getByRole("textbox", { name: "When" }).fill("The person looks for the book first.");
    await f.getByRole("textbox", { name: "Steps, one per line" }).fill("Open the search.");
    await f.getByRole("combobox", { name: "How it ends" }).selectOption("continues");
    await f.getByRole("combobox", { name: "The use case it continues in" }).selectOption("uc-keep-02");
    await f.getByRole("button", { name: "Save extension" }).click();
    await toast(t, /Added the extension/);
    await f.waitFor({ state: "hidden" });
    let x = (await U(t)).extensions[1];
    assert.equal(x.at, "s1..s3");
    assert.deepEqual(x.end, { continues: "uc-keep-02" });

    await t.page.getByRole("button", { name: "Add extension" }).click();
    await f.getByRole("combobox", { name: "At step" }).selectOption("dupe.1");
    assert.equal(await f.getByRole("combobox", { name: "Through step" }).count(), 0);
    await f.getByRole("textbox", { name: "When" }).fill("The book there is a different edition.");
    await f.getByRole("textbox", { name: "Steps, one per line" }).fill("Offer to add it as well.");
    await f.getByRole("button", { name: "Save extension" }).click();
    await toast(t, /Added the extension/);
    await f.waitFor({ state: "hidden" });
    assert.equal((await U(t)).extensions[2].at, "dupe.1");

    await t.page.getByRole("button", { name: /Change where extension 3a starts and ends/ }).click();
    const e = t.page.getByRole("group", { name: "Change extension 3a" });
    await e.getByRole("combobox", { name: "At step" }).selectOption("*");
    await e.getByRole("button", { name: "Save", exact: true }).click();
    await toast(t, /Changed extension/);
    assert.equal((await U(t)).extensions.find((y) => y.id === "dupe").at, "*");
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: a step's animation is a list of beats that are added, reordered and deleted", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    await t.page.getByRole("button", { name: "Details of step 2", exact: true }).click();
    await t.page.getByRole("button", { name: "More details" }).click();
    const b = t.page.getByRole("group", { name: "Animation of step 2" });
    await b.getByRole("combobox", { name: "New beat" }).selectOption("hold");
    await b.getByRole("spinbutton", { name: "Milliseconds" }).fill("400");
    await b.getByRole("button", { name: "Add beat" }).click();
    await toast(t, /Added a beat to step 2/);
    await b.getByRole("combobox", { name: "New beat" }).selectOption("type");
    await b.getByRole("textbox", { name: "Text typed" }).fill("Dune");
    await b.getByRole("button", { name: "Add beat" }).click();
    await b.getByText("Type “Dune”").waitFor();
    assert.deepEqual((await U(t)).steps[1].beats, [{ hold: 400 }, { type: "Dune" }]);
    await b.getByRole("combobox", { name: "New beat" }).selectOption("state");
    await b.getByRole("textbox", { name: "State as JSON" }).fill('{"saved": true}');
    await b.getByRole("button", { name: "Add beat" }).click();
    await b.getByText('Show {"saved":true}').waitFor();
    await b.getByRole("button", { name: "Move beat 2 up" }).click();
    await toast(t, /Moved the beat/);
    await b.locator("li").first().getByText("Type “Dune”").waitFor();
    assert.deepEqual((await U(t)).steps[1].beats, [{ type: "Dune" }, { hold: 400 }, { state: { saved: true } }]);
    await b.getByRole("button", { name: "Delete beat 1" }).click();
    await toast(t, /Deleted the beat/);
    await b.locator("li").nth(2).waitFor({ state: "detached" });
    assert.deepEqual((await U(t)).steps[1].beats, [{ hold: 400 }, { state: { saved: true } }]);
    await b.getByRole("button", { name: "Delete beat 1" }).click();
    await b.locator("li").nth(1).waitFor({ state: "detached" });
    await b.getByRole("button", { name: "Delete beat 1" }).click();
    await b.getByText(/No beats/).waitFor();
    assert.equal("beats" in (await U(t)).steps[1], false);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
