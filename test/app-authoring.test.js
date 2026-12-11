// Browser tests for authoring by hand: start a model from nothing, write a use case, add, move and delete steps.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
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
/** An empty model, as journeys init leaves it. */
const fresh = async (root, dir) => {
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), JSON.stringify({ project: { name: "Reading list" } }, null, 2) + "\n");
};
const errorsOf = async (dir) => { const { project, useCases, problems } = await loadProduct(dir); return [...problems, ...validateProduct(project, useCases).errors]; };

test("a fresh project opens on Start your model; one form makes the persona, the goal and the first use case", { skip }, async () => {
  const t = await startApp(browser, { setup: fresh });
  try {
    await t.page.goto(t.url);
    const start = t.page.getByRole("region", { name: "Start your model" });
    await start.waitFor();
    const create = start.getByRole("button", { name: "Create" });
    assert.equal(await create.isDisabled(), true, "nothing typed yet");
    await start.getByRole("textbox", { name: "Who uses the product?" }).fill("Maya");
    await start.getByRole("textbox", { name: "What do they want?" }).fill("Keep track of what I read");
    await start.getByRole("textbox", { name: "Use case title" }).fill("Save a book");
    await start.getByRole("textbox", { name: "Steps, one per line" }).fill("Tap +.\n\nType the title.\nSave.");
    await create.click();
    await t.page.getByRole("heading", { level: 1, name: "Save a book" }).waitFor();
    assert.match(t.page.url(), /#\/uc\/uc-[a-z0-9-]+-01\/definition$/);
    const p = await json(join(t.dir, "project.json"));
    assert.deepEqual(p.personas, { maya: { label: "Maya" } });
    const [goal] = Object.keys(p.goals);
    assert.deepEqual(p.goals[goal], { title: "Keep track of what I read", personas: ["maya"] });
    const [file] = await readdir(join(t.dir, "use-cases"));
    const u = await json(join(t.dir, "use-cases", file));
    assert.equal(u.title, "Save a book");
    assert.equal(u.goal, goal);
    assert.deepEqual(u.steps.map((s) => s.action), ["Tap +.", "Type the title.", "Save."]);
    assert.deepEqual(await errorsOf(t.dir), []);
    // The Definition shows the three steps, and the rail counts the use case.
    assert.equal(await t.page.locator(".ja-steps > .ja-step").count(), 3);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("New use case on a goal: a title and steps typed by hand make the file and open it; Ask Claude is still offered", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const before = (await readdir(join(t.dir, "use-cases"))).length;
    await t.page.goto(t.url + "#/use-cases");
    await t.page.getByRole("button", { name: "New use case" }).first().click();
    const form = t.page.getByRole("group", { name: /^New use case/ }).first();
    await form.getByRole("textbox", { name: "Use case title" }).fill("Pay a fine");
    await form.getByRole("textbox", { name: "Steps, one per line" }).fill("Open the letter.\nPay.");
    assert.equal(await t.page.getByRole("button", { name: "Ask Claude to draft it" }).count(), 1);
    await form.getByRole("button", { name: "Create" }).click();
    await t.page.getByRole("heading", { level: 1, name: "Pay a fine" }).waitFor();
    const names = await readdir(join(t.dir, "use-cases"));
    assert.equal(names.length, before + 1);
    const id = /#\/uc\/([^/]+)\//.exec(t.page.url())[1];
    const u = await json(join(t.dir, "use-cases", `${id}.json`));
    assert.equal(u.title, "Pay a fine");
    assert.ok(u.goal, "it belongs to the goal it was made under");
    assert.deepEqual(u.steps.map((s) => s.action), ["Open the letter.", "Pay."]);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: add a step below, move it, delete it, and undo the delete", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const file = join(t.dir, "use-cases", "uc-pay-01.json");
    const actions = async () => (await json(file)).steps.map((s) => s.action);
    const was = await actions();
    await t.page.goto(t.url + "#/uc/uc-pay-01/definition");
    const main = t.page.getByRole("region", { name: "Main scenario" });
    await main.getByRole("button", { name: "Add a step after step 1" }).click();
    const box = main.getByRole("textbox", { name: "New step action" });
    await box.fill("Check the sign.");
    await box.press("Enter");
    await t.page.getByRole("status").getByText(/Added step 2/).waitFor();
    assert.deepEqual(await actions(), [was[0], "Check the sign.", ...was.slice(1)]);
    const u = await json(file);
    assert.equal(u.steps[1].actor, u.steps[0].actor, "a new step keeps the actor of the step before it");
    assert.equal(new Set(u.steps.map((s) => s.id)).size, u.steps.length, "step ids stay unique");

    await main.getByRole("button", { name: "Move step 2 down" }).click();
    await t.page.getByRole("status").getByText(/Moved step 2 down/).waitFor();
    assert.deepEqual(await actions(), [was[0], was[1], "Check the sign.", ...was.slice(2)]);
    await main.getByRole("button", { name: "Move step 3 up" }).click();
    await t.page.getByRole("status").getByText(/Moved step 3 up/).waitFor();
    assert.deepEqual(await actions(), [was[0], "Check the sign.", ...was.slice(1)]);

    await main.getByRole("button", { name: "Delete step 2" }).click();
    await t.page.getByRole("status").getByText(/Deleted step 2/).waitFor();
    assert.deepEqual(await actions(), was);
    await t.page.getByRole("status").getByRole("button", { name: "Undo" }).last().click();
    await main.getByText("Check the sign.").waitFor();
    assert.deepEqual(await actions(), [was[0], "Check the sign.", ...was.slice(1)]);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: a step an extension starts at is not deleted, and the reason is shown", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const file = join(t.dir, "use-cases", "uc-pay-01.json");
    const u = await json(file);
    const at = new Set(u.extensions.flatMap((e) => (Array.isArray(e.at) ? e.at : [e.at])));
    const i = u.steps.findIndex((s, j) => at.has(s.id ?? `s${j + 1}`));
    assert.ok(i >= 0, "the fixture has a step with an extension");
    await t.page.goto(t.url + "#/uc/uc-pay-01/definition");
    await t.page.getByRole("region", { name: "Main scenario" }).getByRole("button", { name: `Delete step ${i + 1}`, exact: true }).click();
    await t.page.getByRole("status").getByText(/Not deleted: .*extensions? starts? at step/).waitFor();
    assert.equal((await json(file)).steps.length, u.steps.length);
  } finally { await t.close(); }
});

test("an extension's steps take a new step too, with an id no other step has", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const file = join(t.dir, "use-cases", "uc-pay-01.json");
    const ext = (u) => u.extensions.find((e) => e.id === "no-method");
    const n = ext(await json(file)).steps.length;
    await t.page.goto(t.url + "#/uc/uc-pay-01/definition");
    const li = t.page.locator("#ext-no-method");
    await li.getByRole("button", { name: /^Add a step after step / }).first().click();
    const box = li.getByRole("textbox", { name: "New step action" });
    await box.fill("Read the hint.");
    await box.press("Enter");
    await t.page.getByRole("status").getByText(/Added step/).waitFor();
    const steps = ext(await json(file)).steps;
    assert.equal(steps.length, n + 1);
    assert.equal(steps[1].action, "Read the hint.");
    assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("New goal adds a goal for a new persona, and the goal then offers its first use case", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/use-cases");
    await t.page.getByRole("button", { name: "New goal" }).click();
    const form = t.page.getByRole("group", { name: "New goal" });
    await form.getByRole("textbox", { name: "Goal" }).fill("See what the car park earns");
    await form.getByRole("combobox", { name: "Whose goal" }).selectOption({ label: "A new persona…" });
    await form.getByRole("textbox", { name: "New persona" }).fill("Site owner");
    await form.getByRole("button", { name: "Add goal" }).click();
    await t.page.getByRole("status").getByText(/Added the goal/).waitFor();
    const p = await json(join(t.dir, "project.json"));
    assert.deepEqual(p.personas["site-owner"], { label: "Site owner" });
    assert.deepEqual(p.goals["see-what-the"], { title: "See what the car park earns", personas: ["site-owner"] });
    await t.page.getByText("Nothing serves this goal yet.").waitFor();
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

const product = async (t) => (await fetch(t.url + "__product__")).json();

test("Map: Write it myself on an open branch saves an extension that answers it", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const file = join(t.dir, "use-cases", "uc-pay-01.json");
    const u0 = await json(file);
    const mainIds = new Set(u0.steps.map((s) => s.id));
    const c = (await product(t)).derived.useCases["uc-pay-01"].candidates.find((x) => x.status === "open" && mainIds.has(x.anchor));
    assert.ok(c, "the fixture has an open branch at a main step");
    await t.page.goto(t.url + "#/uc/uc-pay-01/map");
    const lane = t.page.locator(`[data-open="${c.key}"]`);
    await lane.waitFor();
    if (!(await lane.getByRole("button", { name: "Write it myself" }).count())) await lane.getByRole("button").first().click();
    await lane.getByRole("button", { name: "Write it myself" }).click();
    const form = lane.getByRole("group", { name: "Write the extension" });
    assert.equal(await form.getByRole("textbox", { name: "When" }).inputValue(), c.question, "the question is the first wording of when");
    await form.getByRole("textbox", { name: "When" }).fill("The driver waits too long.");
    await form.getByRole("textbox", { name: "Steps, one per line" }).fill("Show the price again.\nAsk to confirm.");
    await form.getByRole("combobox", { name: "How it ends" }).selectOption({ label: "Ends: the goal is not reached" });
    await form.getByRole("button", { name: "Save extension" }).click();
    await t.page.getByRole("status").getByText(/Added the extension/).waitFor();
    const u = await json(file);
    assert.equal(u.extensions.length, u0.extensions.length + 1);
    const e = u.extensions[u.extensions.length - 1];
    assert.equal(e.at, c.anchor);
    assert.equal(e.when, "The driver waits too long.");
    assert.deepEqual(e.steps.map((s) => s.action), ["Show the price again.", "Ask to confirm."]);
    assert.deepEqual(e.end, { outcome: "failure" });
    assert.deepEqual(e.answers, [c.key]);
    assert.equal((await product(t)).derived.useCases["uc-pay-01"].candidates.find((x) => x.key === c.key).status, "handled", "the question is answered");
    await lane.waitFor({ state: "detached" });
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a sketch grows by hand: an extension from Definition, then a screen from the Screens lens set on a step", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await fresh(root, dir);
    await writeFile(join(dir, "project.json"), JSON.stringify({ project: { name: "Reading list" }, personas: { maya: { label: "Maya" } }, goals: { keep: { title: "Keep track", personas: ["maya"] } } }));
    await writeFile(join(dir, "use-cases", "uc-keep-01.json"), JSON.stringify({ id: "uc-keep-01", title: "Save a book", goal: "keep", steps: [{ action: "Tap +." }, { action: "Type the title." }, { action: "Save." }] }));
  } });
  try {
    const file = join(t.dir, "use-cases", "uc-keep-01.json");
    // The model lenses are in the rail before they hold anything.
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const rail = t.page.getByRole("navigation", { name: "Lenses" });
    for (const name of ["Screens", "Objects", "Conditions"]) await rail.getByRole("link", { name: new RegExp(name) }).waitFor();

    await t.page.getByRole("region", { name: "Extensions" }).getByRole("button", { name: "Add extension" }).click();
    const form = t.page.getByRole("group", { name: "Write the extension" });
    await form.getByRole("combobox", { name: "At step" }).selectOption({ label: "3 Save." });
    await form.getByRole("textbox", { name: "When" }).fill("The book is already on the list.");
    await form.getByRole("textbox", { name: "Steps, one per line" }).fill("Show the book that is there.");
    await form.getByRole("combobox", { name: "How it ends" }).selectOption({ label: "Ends: the goal is still reached" });
    await form.getByRole("button", { name: "Save extension" }).click();
    await t.page.getByRole("status").getByText(/Added the extension 3a/).waitFor();
    let u = await json(file);
    assert.equal(u.extensions.length, 1);
    assert.equal(u.extensions[0].at, "s3");
    assert.deepEqual(u.extensions[0].end, { outcome: "success" });
    assert.equal("answers" in u.extensions[0], false);
    await t.page.locator(`#ext-${u.extensions[0].id}`).getByText("The book is already on the list.").waitFor();

    await rail.getByRole("link", { name: /Screens/ }).click();
    await t.page.getByText("No screens yet").waitFor();
    await t.page.getByRole("button", { name: "+ Screen" }).click();
    await t.page.getByRole("textbox", { name: "New screen" }).fill("Add book");
    await t.page.getByRole("button", { name: "Add screen" }).click();
    await t.page.getByRole("status").getByText(/Add book/).waitFor();

    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const main = t.page.getByRole("region", { name: "Main scenario" });
    await main.getByRole("button", { name: "Details of step 2" }).click();
    await main.getByRole("combobox", { name: "Screen of step 2" }).selectOption({ label: "Add book" });
    await t.page.getByRole("status").getByText(/Step 2 is on Add book/).waitFor();
    u = await json(file);
    assert.equal(u.steps[1].screen, "Add book");
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

// ---- what used to need the file: an extension's structure, deleting, a step's details, Write it myself elsewhere

const toast = (t, re) => t.page.getByRole("status").getByText(re).last().waitFor();
const exists = (f) => stat(f).then(() => true, () => false);
/** A small model written by hand: two personas (one with no goal), two goals (one empty), one use case with an extension. */
const small = async (root, dir) => {
  await fresh(root, dir);
  await writeFile(join(dir, "project.json"), JSON.stringify({
    project: { name: "Reading list" },
    personas: { maya: { label: "Maya" }, kim: { label: "Kim" } },
    actors: { catalog: { label: "Book catalog", kind: "external" } },
    goals: { keep: { title: "Keep track", personas: ["maya"] }, lend: { title: "Lend books", personas: ["maya"] } },
    objects: { book: { label: "Book", states: { saved: {}, lent: {} } } },
  }));
  await writeFile(join(dir, "use-cases", "uc-keep-01.json"), JSON.stringify({
    id: "uc-keep-01", title: "Save a book", goal: "keep", steps: [{ action: "Tap +." }, { action: "Type the title." }, { action: "Save." }],
    extensions: [{ id: "dupe", at: "s3", when: "The book is already on the list.", steps: [{ action: "Show the book that is there." }], end: { outcome: "success" } }],
  }));
};
const KEEP = (t) => join(t.dir, "use-cases", "uc-keep-01.json");

test("Definition: an extension's start and end change in a form, and the extension is deleted with Undo", { skip }, async () => {
  const t = await startApp(browser, { setup: small });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const ext = t.page.locator("#ext-dupe");
    await ext.getByRole("button", { name: "Change where extension 3a starts and ends" }).click();
    const form = ext.getByRole("group", { name: "Change extension 3a" });
    assert.equal(await form.getByRole("combobox", { name: "At step" }).inputValue(), "s3");
    assert.equal(await form.getByRole("combobox", { name: "How it ends" }).inputValue(), "success");
    await form.getByRole("combobox", { name: "At step" }).selectOption({ label: "2 Type the title." });
    await form.getByRole("combobox", { name: "How it ends" }).selectOption({ label: "Goes to step 1: Tap +." });
    await form.getByRole("button", { name: "Save" }).click();
    await toast(t, /Changed extension 2a/);
    let u = await json(KEEP(t));
    assert.equal(u.extensions[0].at, "s2");
    assert.deepEqual(u.extensions[0].end, { rejoin: "s1" });
    await ext.getByText("Rejoins at step 1").waitFor();

    await ext.getByRole("button", { name: "Delete extension 2a" }).click();
    await toast(t, /Deleted extension 2a/);
    assert.deepEqual((await json(KEEP(t))).extensions, []);
    await t.page.getByRole("status").getByRole("button", { name: "Undo" }).last().click();
    await ext.waitFor();
    assert.equal((await json(KEEP(t))).extensions[0].id, "dupe");
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: a step's details set who acts, what is entered and what it changes", { skip }, async () => {
  const t = await startApp(browser, { setup: small });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const main = t.page.getByRole("region", { name: "Main scenario" });
    await main.getByRole("button", { name: "Details of step 3" }).click();
    const d = main.getByRole("group", { name: "Details of step 3" });
    await d.getByRole("combobox", { name: "Who acts in step 3" }).selectOption({ label: "Book catalog" });
    await toast(t, /Step 3 is done by Book catalog/);
    assert.equal((await json(KEEP(t))).steps[2].actor, "catalog");
    await d.getByRole("combobox", { name: "Who acts in step 3" }).selectOption({ label: "Maya" });
    await toast(t, /Step 3 is done by Maya/);

    await d.getByRole("textbox", { name: "What step 3 enters" }).fill("title, author");
    await d.getByRole("textbox", { name: "What step 3 enters" }).press("Enter");
    await toast(t, /Step 3 enters title, author/);
    assert.deepEqual((await json(KEEP(t))).steps[2].inputs, ["title", "author"]);

    await d.getByRole("combobox", { name: "Object" }).selectOption({ label: "Book" });
    await d.getByRole("combobox", { name: "From" }).selectOption({ label: "It does not exist yet" });
    await d.getByRole("combobox", { name: "To" }).selectOption({ label: "saved" });
    await d.getByRole("button", { name: "Add change" }).click();
    await toast(t, /Step 3 changes Book/);
    let u = await json(KEEP(t));
    assert.deepEqual(u.steps[2].transitions, [{ object: "book", from: "none", to: "saved" }]);
    assert.equal(u.steps[2].actor, "maya");
    // The model now asks about what is entered: the step's details are what turn those questions on.
    const cands = (await product(t)).derived.useCases["uc-keep-01"].candidates.map((c) => c.key);
    assert.ok(cands.includes("input:title@s3") && cands.includes("input:author@s3"), JSON.stringify(cands));

    await d.getByRole("button", { name: "Remove the change Book: none → saved" }).click();
    await toast(t, /Step 3 no longer changes Book/);
    u = await json(KEEP(t));
    assert.equal("transitions" in u.steps[2], false);
    await d.getByRole("textbox", { name: "What step 3 enters" }).fill("");
    await d.getByRole("textbox", { name: "What step 3 enters" }).press("Enter");
    await toast(t, /Step 3 enters nothing/);
    assert.equal("inputs" in (await json(KEEP(t))).steps[2], false);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Definition: a use case moves to another goal, and is deleted after a second click; Undo brings it back", { skip }, async () => {
  const t = await startApp(browser, { setup: small });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    await t.page.getByRole("button", { name: "Change the goal" }).click();
    await t.page.getByRole("combobox", { name: "Goal of this use case" }).selectOption({ label: "Lend books" });
    await toast(t, /Serves the goal "Lend books"/);
    assert.equal((await json(KEEP(t))).goal, "lend");

    const del = t.page.getByRole("region", { name: "Delete" });
    await del.getByRole("button", { name: "Delete this use case…" }).click();
    assert.equal(await exists(KEEP(t)), true, "the first click only asks");
    await del.getByRole("button", { name: 'Delete "Save a book"' }).click();
    await toast(t, /Deleted "Save a book"/);
    await t.page.waitForURL(/#\/use-cases$/);
    assert.equal(await exists(KEEP(t)), false);
    await t.page.getByRole("status").getByRole("button", { name: "Undo" }).last().click();
    await t.page.getByRole("link", { name: "Save a book" }).waitFor();
    assert.equal((await json(KEEP(t))).title, "Save a book");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Use cases: a goal nothing serves is deleted, and so is a persona with no goal", { skip }, async () => {
  const t = await startApp(browser, { setup: small });
  try {
    await t.page.goto(t.url + "#/use-cases");
    const lend = t.page.getByRole("region", { name: /Lend books/ });
    assert.equal(await t.page.getByRole("region", { name: /Keep track/ }).getByRole("button", { name: /Delete the goal/ }).count(), 0, "a goal with use cases has no delete");
    await lend.getByRole("button", { name: "Delete the goal Lend books" }).click();
    await toast(t, /Deleted the goal "Lend books"/);
    assert.deepEqual(Object.keys((await json(join(t.dir, "project.json"))).goals), ["keep"]);

    const loose = t.page.getByRole("region", { name: "Personas with no goal" });
    await loose.getByText("Kim").waitFor();
    await loose.getByRole("button", { name: "Delete the persona Kim" }).click();
    await toast(t, /Deleted the persona "Kim"/);
    assert.deepEqual(Object.keys((await json(join(t.dir, "project.json"))).personas), ["maya"]);
    await loose.waitFor({ state: "detached" });
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

/** An open question of uc-pay-01 at a main step. */
const openAtMain = async (t) => {
  const u = await json(join(t.dir, "use-cases", "uc-pay-01.json"));
  const ids = new Set(u.steps.map((s) => s.id));
  const c = (await product(t)).derived.useCases["uc-pay-01"].candidates.find((x) => x.status === "open" && ids.has(x.anchor));
  assert.ok(c, "the fixture has an open branch at a main step");
  return { u, c };
};
const writeExt = async (form, when) => {
  await form.getByRole("textbox", { name: "When" }).fill(when);
  await form.getByRole("textbox", { name: "Steps, one per line" }).fill("Show the price again.");
  await form.getByRole("button", { name: "Save extension" }).click();
};

test("Coverage: Write it myself on an open question saves an extension that answers it", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const { u: u0, c } = await openAtMain(t);
    await t.page.goto(t.url + "#/coverage?uc=uc-pay-01");
    const row = t.page.locator(`[data-cand="uc-pay-01:${c.key}"]`);
    await row.getByRole("button", { name: "Write it myself" }).click();
    const form = row.getByRole("group", { name: "Write the extension" });
    assert.equal(await form.getByRole("textbox", { name: "When" }).inputValue(), c.question);
    await writeExt(form, "The driver waits too long.");
    await toast(t, /Added the extension/);
    const u = await json(join(t.dir, "use-cases", "uc-pay-01.json"));
    const e = u.extensions[u.extensions.length - 1];
    assert.equal(u.extensions.length, u0.extensions.length + 1);
    assert.equal(e.at, c.anchor);
    assert.deepEqual(e.answers, [c.key]);
    assert.equal((await product(t)).derived.useCases["uc-pay-01"].candidates.find((x) => x.key === c.key).status, "handled");
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Inbox: Write it myself on a use case's open branches picks the question, then saves the extension", { skip }, async () => {
  const t = await startApp(browser);
  try {
    const { u: u0, c } = await openAtMain(t);
    await t.page.goto(t.url + "#/inbox");
    const row = t.page.locator('[data-item="branches:uc-pay-01"]');
    await row.getByRole("button", { name: "Write it myself" }).click();
    const form = row.getByRole("group", { name: "Write the extension" });
    await form.getByRole("combobox", { name: "Which question" }).selectOption(c.key);
    assert.equal(await form.getByRole("textbox", { name: "When" }).inputValue(), c.question);
    await writeExt(form, "The driver waits too long.");
    await toast(t, /Added the extension/);
    const u = await json(join(t.dir, "use-cases", "uc-pay-01.json"));
    const e = u.extensions[u.extensions.length - 1];
    assert.equal(u.extensions.length, u0.extensions.length + 1);
    assert.equal(e.at, c.anchor);
    assert.deepEqual(e.answers, [c.key]);
    assert.deepEqual(await errorsOf(t.dir), []);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a second change right after a save uses the saved value, even when the page is slow to reload", { skip }, async () => {
  const t = await startApp(browser, { setup: small });
  try {
    await t.page.goto(t.url + "#/uc/uc-keep-01/definition");
    const main = t.page.getByRole("region", { name: "Main scenario" });
    await main.getByRole("button", { name: "Details of step 3" }).click();
    const who = main.getByRole("group", { name: "Details of step 3" }).getByRole("combobox", { name: "Who acts in step 3" });
    await t.page.route("**/__product__", async (route) => { await new Promise((r) => setTimeout(r, 700)); await route.continue(); });
    await who.selectOption({ label: "Book catalog" });
    await toast(t, /Step 3 is done by Book catalog/);
    await who.selectOption({ label: "Maya" });
    await toast(t, /Step 3 is done by Maya/);
    assert.equal((await json(KEEP(t))).steps[2].actor, "maya");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
