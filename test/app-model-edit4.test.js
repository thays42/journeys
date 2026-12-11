// Browser tests for the last fields edited by hand (a screen's anchors and flags, a use case's status, frequency,
// triggers, start state and level, the project page) and for the in-app guide.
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



const model = async (root, dir) => {
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), JSON.stringify({
    project: { name: "Reading list" },
    personas: { maya: { label: "Maya", roles: ["owner"] } },
    goals: { keep: { title: "Keep track", personas: ["maya"] } },
    screens: { List: {}, "Add book": {} },
    objects: { book: { label: "Book", states: { saved: {}, lent: {} } } },
    conditions: { offline: { label: "Offline", everywhere: true } },
  }));
  await writeFile(join(dir, "use-cases", "uc-keep-01.json"), JSON.stringify({
    id: "uc-keep-01", title: "Save a book", goal: "keep", trigger: "Maya hears of a book.",
    steps: [{ action: "Tap +.", screen: "List" }, { action: "Type the title.", screen: "Add book" }, { action: "Save." }],
  }));
};
/** Type into an EditField named by its label, and save with Enter. */
const retype = async (scope, label, text) => {
  await scope.getByRole("button", { name: `Edit ${label.toLowerCase()}` }).click();
  await scope.getByRole("textbox", { name: label }).fill(text);
  await scope.getByRole("textbox", { name: label }).press("Enter");
};


test("Screen: its anchors, the role it needs and whether it is ours are set on its page", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/screen/List");
    const set = t.page.getByRole("region", { name: "Settings" });
    await set.getByRole("checkbox", { name: "Not our page (external)" }).check();
    await toast(t, /List is not our page/);
    await set.getByRole("combobox", { name: "Role it needs" }).selectOption("owner");
    await toast(t, /List needs the role owner/);
    const a = t.page.getByRole("group", { name: "Anchors of List" });
    await a.getByRole("textbox", { name: "New anchor" }).fill("send");
    for (const [n, v] of [["X", "10"], ["Y", "20"], ["Width", "100"], ["Height", "40"]]) await a.getByRole("spinbutton", { name: n, exact: true }).fill(v);
    await a.getByRole("button", { name: "Add anchor" }).click();
    await toast(t, /Added the anchor send/);
    assert.deepEqual((await P(t)).screens.List, { external: true, requires: "owner", anchors: { send: [10, 20, 100, 40] } });
    await a.getByRole("button", { name: "Delete the anchor send" }).click();
    await toast(t, /Deleted the anchor send/);
    assert.deepEqual((await P(t)).screens.List.anchors, {});
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: status, how often, evidence, triggers, the start state and the level are set by hand", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    await t.page.getByRole("combobox", { name: "Status of this use case" }).selectOption("exists");
    await toast(t, /Save a book exists in the product/);
    await t.page.getByRole("combobox", { name: "How often it happens" }).selectOption("weekly");
    await toast(t, /Happens weekly/);
    await retype(t.page, "Evidence", "Maya said so in the interview.");
    await toast(t, /Saved evidence/);
    let u = await U(t);
    assert.equal(u.status, "exists");
    assert.deepEqual(u.frequency, { cadence: "weekly" });
    assert.equal(u.evidence, "Maya said so in the interview.");

    await t.page.getByRole("button", { name: "Add a trigger" }).click();
    await t.page.getByRole("textbox", { name: "New trigger" }).fill("A friend lends one.");
    await t.page.getByRole("textbox", { name: "New trigger" }).press("Enter");
    await toast(t, /Added a trigger/);
    assert.deepEqual((await U(t)).trigger, [{ text: "Maya hears of a book." }, { text: "A friend lends one." }]);
    await t.page.getByRole("button", { name: "Delete trigger 1" }).click();
    await toast(t, /Deleted the trigger/);
    assert.deepEqual((await U(t)).trigger, [{ text: "A friend lends one." }]);

    const s = t.page.getByRole("region", { name: "Starts from" });
    await s.getByRole("combobox", { name: "Book at the start" }).selectOption("saved");
    await toast(t, /Starts with Book: saved/);
    await s.getByRole("checkbox", { name: "Offline" }).check();
    await toast(t, /Starts Offline/);
    assert.deepEqual((await U(t)).start, { objects: { book: "saved" }, conditions: ["offline"] });
    await s.getByRole("checkbox", { name: "Offline" }).uncheck();
    await toast(t, /No longer starts Offline/);
    await s.getByRole("combobox", { name: "Book at the start" }).selectOption("");
    await toast(t, /Book at the start is not said/);
    assert.equal("start" in (await U(t)), false);

    await t.page.getByRole("combobox", { name: "Level of this use case" }).selectOption("subfunction");
    await toast(t, /Save a book is a sub-function/);
    u = await U(t);
    assert.equal(u.level, "subfunction");
    assert.equal(u.goal, "keep", "a look at Sub-function and back must not lose the goal");
    await t.page.getByRole("combobox", { name: "Level of this use case" }).selectOption("");
    await toast(t, /Save a book is a use case/);
    u = await U(t);
    assert.equal("level" in u, false);
    assert.equal(u.goal, "keep");
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Project: the name, the app's address and the fixtures are edited on the Project page", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/inbox");
    await t.page.getByRole("navigation", { name: "Lenses" }).getByRole("link", { name: /Project/ }).click();
    await t.page.getByRole("heading", { name: "Project", level: 1 }).waitFor();
    await retype(t.page, "Product name", "Shelf");
    await toast(t, /Saved product name/);
    await retype(t.page, "Address of the running app", "http://localhost:4040");
    await toast(t, /Saved address of the running app/);
    const f = t.page.getByRole("textbox", { name: "Fixtures as JSON" });
    await f.fill("{ nope");
    assert.equal(await t.page.getByRole("button", { name: "Save fixtures" }).isDisabled(), true);
    await f.fill('{ "books": ["Dune"] }');
    await t.page.getByRole("button", { name: "Save fixtures" }).click();
    await toast(t, /Saved the fixtures/);
    const p = await P(t);
    assert.deepEqual(p.project, { name: "Shelf" });
    assert.deepEqual(p.app, { url: "http://localhost:4040" });
    assert.deepEqual(p.fixtures, { books: ["Dune"] });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Guide: the checklist reads the model, marks what is done and links to the next thing", { skip }, async () => {
  const t = await startApp(browser, { setup: model });
  try {
    await t.page.goto(t.url + "#/inbox");
    const link = t.page.getByRole("navigation", { name: "Lenses" }).getByRole("link", { name: /Guide/ });
    assert.match(await link.innerText(), /\d+ of \d+/);
    await link.click();
    await t.page.getByRole("heading", { name: "Guide", level: 1 }).waitFor();
    const done = t.page.locator('[data-guide-step][data-done="true"]');
    const ids = async (loc) => loc.evaluateAll((els) => els.map((e) => e.getAttribute("data-guide-step")));
    assert.deepEqual((await ids(done)).slice(0, 3), ["persona", "goal", "use-case"]);
    assert.equal((await ids(done)).includes("extension"), false);
    const next = t.page.locator('[data-guide-step][data-next="true"]');
    assert.deepEqual(await ids(next), ["extension"]);
    await next.getByRole("link", { name: /Show me/ }).click();
    await t.page.waitForURL(/#\/uc\/uc-keep-01\/definition/);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
