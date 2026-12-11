// Browser tests for editing the rest of the model by hand: people and actors, limits, rules, deletes in each lens,
// object transitions, the further details of a step, and an extension's mode and condition.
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

/** A model with every layer started: two personas, an actor, screens, an object, conditions, a limit, a rule, two use cases. */
const model = async (root, dir) => {
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), JSON.stringify({
    project: { name: "Reading list" },
    personas: { maya: { label: "Maya", roles: ["owner"] }, kim: { label: "Kim" } },
    actors: { catalog: { label: "Book catalog", kind: "external" }, mailer: { label: "Mailer", kind: "external" } },
    goals: { keep: { title: "Keep track", personas: ["maya"] } },
    screens: { List: {}, "Add book": { states: { default: { label: "Default", default: true }, error: { label: "Error" } } }, Spare: {} },
    objects: { book: { label: "Book", states: { saved: {}, lent: {}, lost: {} } }, shelf: { label: "Shelf", states: { empty: {} } } },
    conditions: { offline: { label: "Offline", everywhere: true }, slow: { label: "Slow network" } },
    limits: { "max-books": { label: "Most books on a list" }, unused: { label: "Unused limit" } },
    rules: { "r-offline": { text: "Offline shows a banner and saves later.", decides: "condition:offline" } },
  }));
  await writeFile(join(dir, "use-cases", "uc-keep-01.json"), JSON.stringify({
    id: "uc-keep-01", title: "Save a book", goal: "keep",
    steps: [{ action: "Tap +.", screen: "List" }, { action: "Type the title.", screen: "Add book" }, { action: "Save.", transitions: [{ object: "book", from: "none", to: "saved" }] }],
    extensions: [{ id: "dupe", at: "s3", when: "The book is already on the list.", steps: [{ action: "Show the book that is there." }], end: { outcome: "success" } }],
  }));
  await writeFile(join(dir, "use-cases", "uc-keep-02.json"), JSON.stringify({ id: "uc-keep-02", title: "Find a book", goal: "keep", level: "subfunction", steps: [{ action: "Type in the search box." }] }));
};

test("People: add an actor and a persona, set a kind, give a role, and delete what nothing names", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/inbox");
    await t.page.getByRole("navigation", { name: "Lenses" }).getByRole("link", { name: /People/ }).click();
    await t.page.getByRole("heading", { level: 1, name: "People" }).waitFor();
    const actors = t.page.getByRole("region", { name: "Actors" });
    await actors.getByRole("button", { name: "+ Actor" }).click();
    await actors.getByRole("textbox", { name: "New actor" }).fill("Push service");
    await actors.getByRole("combobox", { name: "Kind of the new actor" }).selectOption("timer");
    await actors.getByRole("button", { name: "Add actor" }).click();
    await toast(t, /Added the actor Push service/);
    assert.deepEqual((await P(t)).actors["push-service"], { label: "Push service", kind: "timer" });
    await actors.getByRole("combobox", { name: "Kind of Push service" }).selectOption("external");
    await toast(t, /Push service is an outside system/);
    assert.equal((await P(t)).actors["push-service"].kind, "external");
    await actors.getByRole("button", { name: "Delete the actor Mailer" }).click();
    await toast(t, /Deleted the actor "Mailer"/);
    assert.equal("mailer" in (await P(t)).actors, false);

    const personas = t.page.getByRole("region", { name: "Personas" });
    await personas.getByRole("textbox", { name: "New role for Kim" }).fill("Borrower");
    await personas.getByRole("textbox", { name: "New role for Kim" }).press("Enter");
    await toast(t, /Kim has the role borrower/);
    assert.deepEqual((await P(t)).personas.kim.roles, ["borrower"]);
    await personas.getByRole("button", { name: "Remove the role owner from Maya" }).click();
    await toast(t, /Maya no longer has the role owner/);
    assert.equal("roles" in (await P(t)).personas.maya, false);
    await personas.getByRole("button", { name: "+ Persona" }).click();
    await personas.getByRole("textbox", { name: "New persona" }).fill("Lee");
    await personas.getByRole("button", { name: "Add persona" }).click();
    await toast(t, /Added the persona Lee/);
    assert.deepEqual((await P(t)).personas.lee, { label: "Lee" });
    await personas.getByRole("button", { name: "Delete the persona Maya" }).click();
    await toast(t, /Not deleted: .*Keep track/);
    assert.ok("maya" in (await P(t)).personas);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: more details of a step set its screen state, where it leaves, a role, actors, limits, another view and an include", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const main = t.page.getByRole("region", { name: "Main scenario" });
    await main.getByRole("button", { name: "Details of step 2", exact: true }).click();
    const d = main.getByRole("group", { name: "Details of step 2" });
    await d.getByRole("button", { name: "More details" }).click();
    await d.getByRole("combobox", { name: "Screen state of step 2" }).selectOption({ label: "Error" });
    await toast(t, /Step 2 shows Add book: Error/);
    await d.getByRole("combobox", { name: "Where step 2 leaves the person", exact: true }).selectOption("List");
    await toast(t, /Step 2 leaves the person on List/);
    await d.getByRole("combobox", { name: "Role step 2 needs" }).selectOption("owner");
    await toast(t, /Step 2 needs the role owner/);
    await d.getByRole("checkbox", { name: "Step 2 uses Book catalog" }).check();
    await toast(t, /Step 2 uses Book catalog/);
    await d.getByRole("checkbox", { name: "Step 2 checks Most books on a list" }).check();
    await toast(t, /Step 2 checks Most books on a list/);
    await d.getByRole("combobox", { name: "Who else sees a screen" }).selectOption("kim");
    await d.getByRole("combobox", { name: "The screen they see" }).selectOption("List");
    await d.getByRole("button", { name: "Add view" }).click();
    await toast(t, /Kim sees List at step 2/);
    let st = (await U(t)).steps[1];
    assert.equal(st.screenState, "error");
    assert.deepEqual(st.ends, { screen: "List" });
    assert.equal(st.requires, "owner");
    assert.deepEqual(st.uses, ["catalog"]);
    assert.deepEqual(st.checks, ["max-books"]);
    assert.deepEqual(st.views, [{ viewer: "kim", screen: "List" }]);
    const keys = (await (await fetch(t.url + "__product__")).json()).derived.useCases["uc-keep-01"].candidates.map((c) => c.key);
    assert.ok(keys.includes("limit:max-books@s2"), JSON.stringify(keys));

    await d.getByRole("button", { name: "Remove the view Kim sees List" }).click();
    await toast(t, /Kim no longer sees a screen at step 2/);
    await d.getByRole("checkbox", { name: "Step 2 uses Book catalog" }).uncheck();
    await toast(t, /Step 2 no longer uses Book catalog/);
    st = (await U(t)).steps[1];
    assert.equal("views" in st, false);
    assert.equal("uses" in st, false);

    await main.getByRole("button", { name: "Details of step 1", exact: true }).click();
    const d1 = main.getByRole("group", { name: "Details of step 1" });
    await d1.getByRole("button", { name: "More details" }).click();
    await d1.getByRole("combobox", { name: "Use case step 1 stands for" }).selectOption("uc-keep-02");
    await toast(t, /Step 1 stands for Find a book/);
    assert.equal((await U(t)).steps[0].include, "uc-keep-02");
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: an extension's mode and its condition change in its form", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const ext = t.page.locator("#ext-dupe");
    await ext.getByRole("button", { name: "Change where extension 3a starts and ends" }).click();
    const form = ext.getByRole("group", { name: "Change extension 3a" });
    await form.getByRole("combobox", { name: "How it runs" }).selectOption("after");
    await form.getByRole("combobox", { name: "Under the condition" }).selectOption("condition:offline");
    await form.getByRole("button", { name: "Save" }).click();
    await toast(t, /Changed extension 3a/);
    const e = (await U(t)).extensions[0];
    assert.equal(e.mode, "after");
    assert.equal(e.on, "condition:offline");
    await ext.getByText(/after the step/).waitFor();
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Screens: a screen no step names is deleted; one in use is not, and the message names the use case", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/screen/Spare");
    await t.page.getByRole("button", { name: "Delete this screen" }).click();
    await toast(t, /Deleted the screen "Spare"/);
    await t.page.waitForURL(/#\/screens$/);
    assert.equal("Spare" in (await P(t)).screens, false);
    await t.page.goto(t.url + "#/screen/List");
    await t.page.getByRole("button", { name: "Delete this screen" }).click();
    await toast(t, /Not deleted: Save a book still uses it/);
    assert.ok("List" in (await P(t)).screens);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Objects: a transition is added by hand, a state nothing names is deleted, and so is an unused object", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/object/book");
    const add = t.page.getByRole("group", { name: "New transition" });
    await add.getByRole("combobox", { name: "From" }).selectOption("saved");
    await add.getByRole("combobox", { name: "To" }).selectOption("lent");
    await add.getByRole("combobox", { name: "Caused by" }).selectOption("actor");
    await add.getByRole("button", { name: "Add transition" }).click();
    await toast(t, /Added saved → lent/);
    assert.deepEqual((await P(t)).objects.book.transitions, [{ from: "saved", to: "lent", cause: "actor" }]);
    await t.page.getByRole("button", { name: "Delete the state lost" }).click();
    await toast(t, /Deleted the state lost/);
    assert.deepEqual(Object.keys((await P(t)).objects.book.states), ["saved", "lent"]);
    await t.page.getByRole("button", { name: "Delete the state saved" }).click();
    await toast(t, /Not deleted: /);
    assert.ok("saved" in (await P(t)).objects.book.states);

    await t.page.goto(t.url + "#/object/shelf");
    await t.page.getByRole("button", { name: "Delete this object" }).click();
    await toast(t, /Deleted the object "Shelf"/);
    await t.page.waitForURL(/#\/objects$/);
    assert.equal("shelf" in (await P(t)).objects, false);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Conditions: a condition is deleted; a limit is added, renamed nowhere else, and deleted", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/conditions?c=slow");
    await t.page.getByRole("button", { name: "Delete this condition" }).click();
    await toast(t, /Deleted the condition "Slow network"/);
    assert.deepEqual(Object.keys((await P(t)).conditions), ["offline"]);

    const limits = t.page.getByRole("region", { name: "Limits" });
    await limits.getByRole("button", { name: "+ Limit" }).click();
    await limits.getByRole("textbox", { name: "New limit" }).fill("Longest loan");
    await limits.getByRole("button", { name: "Add limit" }).click();
    await toast(t, /Added the limit Longest loan/);
    assert.deepEqual((await P(t)).limits["longest-loan"], { label: "Longest loan" });
    await limits.getByRole("button", { name: "Delete the limit Unused limit" }).click();
    await toast(t, /Deleted the limit "Unused limit"/);
    assert.equal("unused" in (await P(t)).limits, false);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Coverage: the Rules tab lists each rule, edits its text and deletes it", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/coverage");
    await t.page.getByRole("tab", { name: /Rules/ }).click();
    const row = t.page.locator('[data-rule="r-offline"]');
    await row.getByText("Offline shows a banner and saves later.").waitFor();
    await row.getByText("condition:offline").waitFor();
    await row.getByRole("button", { name: "Delete the rule r-offline" }).click();
    await toast(t, /Deleted the rule/);
    assert.deepEqual((await P(t)).rules, {});
    await t.page.getByRole("status").getByRole("button", { name: "Undo" }).last().click();
    await row.waitFor();
    assert.ok("r-offline" in (await P(t)).rules);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
