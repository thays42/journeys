import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { validate, checkCheck } from "../src/model.js";
import { locate, load } from "../src/store.js";
import { planJourney, toPlaywrightSpec, routeRegex, checkCode } from "../src/e2e.js";

const TODO = fileURLToPath(new URL("../examples/todo", import.meta.url));
const loaded = (await load(await locate(TODO))).doc;
const todo = () => structuredClone(loaded);

test("routeRegex matches paths, params and wildcards against full URLs", () => {
  assert.ok(routeRegex("/today").test("http://localhost:3000/today"));
  assert.ok(routeRegex("/today").test("http://localhost:3000/today?x=1#y"));
  assert.ok(!routeRegex("/today").test("http://localhost:3000/today/more"));
  assert.ok(!routeRegex("/today").test("http://localhost:3000/x/today"));
  assert.ok(routeRegex("/tasks/:id").test("https://app.test/tasks/42"));
  assert.ok(!routeRegex("/tasks/:id").test("https://app.test/tasks/42/edit"));
  assert.ok(routeRegex("/docs/*").test("https://app.test/docs/a/b"));
  assert.ok(routeRegex("/app.html?screen=add").test("http://h/app.html?screen=add&x=1"));
  assert.ok(!routeRegex("/app.html?screen=add").test("http://h/app.html?screen=added"));
});

test("checks are validated", () => {
  assert.deepEqual(checkCheck({ visible: "Saved" }), []);
  assert.deepEqual(checkCheck({ visible: "Inbox", in: "row:new", label: "list shown" }), []);
  assert.equal(checkCheck({ visible: "a", hidden: "b" }).length, 1);
  assert.equal(checkCheck({ anchor: "x", in: "y" }).length, 1);
  assert.equal(checkCheck({ visible: "" }).length, 1);
  assert.equal(checkCheck({ url: "/x", extra: 1 }).length, 1);
  const d = todo();
  d.journeys[0].steps[0].checks = [{ visible: "Today" }, { nope: 1 }];
  d.journeys[0].test = 5;
  d.screens.Today.route = "today";
  const { errors } = validate(d);
  assert.equal(errors.length, 3, errors.join("\n"));
});

test("plan: goto first screen, URL check on screen change, beats and checks become ops", () => {
  const d = todo();
  d.screens.Today.route = "/today";
  d.screens["Quick add"].route = "/add";
  const j = d.journeys.find((x) => x.id === "j-tasks-01");
  j.steps[0].checks = [];
  j.steps[1].checks = [{ visible: "Book the dentist" }, { note: "It is at the top." }];
  const p = planJourney(d, "j-tasks-01");
  assert.deepEqual(p.viewport, { width: 390, height: 844, frame: "phone" });
  // A screen beat is a URL check at that point in the step.
  assert.deepEqual(p.steps[0].ops.map((o) => o.op), ["goto", "click", "url", "type"]);
  assert.equal(p.steps[0].ops[0].route, "/today");
  assert.deepEqual([p.steps[0].ops[2].screen, p.steps[0].ops[2].route], ["Quick add", "/add"]);
  assert.deepEqual(p.steps[0].screens, ["Today", "Quick add"]);
  // Step 2 starts where step 1 ended, so no URL check until its own screen beat.
  assert.deepEqual(p.steps[1].ops.map((o) => o.op), ["click", "url", "check", "check"]);
  assert.equal(p.steps[1].ops[1].screen, "Today");
  assert.match(p.steps[0].response, /add sheet slides up/);
  assert.equal(p.triggers.length, 2);
  assert.match(p.trigger, /away from the desk\. \/ Someone asks/);
});

test("plan: a screen beat to a missing screen is a gap at that point", () => {
  const d = todo();
  const j = d.journeys.find((x) => x.id === "j-tasks-03");
  j.steps[0].beats.push({ screen: "Date picker" });
  const p = planJourney(d, "j-tasks-03");
  assert.deepEqual(p.steps[0].ops.map((o) => o.op), ["goto", "click", "gap"]);
  assert.equal(p.gaps, 2);
});

test("plan: gaps and frame changes", () => {
  const p = planJourney(todo(), "j-tasks-05");
  assert.ok(p.gaps > 0);
  assert.ok(p.steps.some((s) => s.ops.some((o) => o.op === "gap")));
});

test("spec: one test.step per step, fixme for wanted or gap journeys, anchorAttr", () => {
  const d = todo();
  const spec = toPlaywrightSpec(planJourney(d, "j-tasks-01"));
  assert.match(spec, /import \{ test as base, expect, type Page, type Locator \} from "@playwright\/test";/);
  assert.match(spec, /const test = base.extend/);
  assert.equal((spec.match(/await step\(page, \d, /g) || []).length, 2);
  assert.match(spec, /\/\/ Triggers:\n  \/\/   - A thought while away from the desk\.\n  \/\/   - Someone asks/);
  assert.match(spec, /\/\/ App: The sheet closes and the task lands at the top of Today\./);
  assert.match(spec, /\/\/ screen Today, then Quick add, on phone/);
  assert.match(toPlaywrightSpec(planJourney(d, "j-tasks-02")), /\/\/ Trigger: Working through the day\./);
  assert.match(spec, /await tap\(page, "s1\.b1", anchor\(page, "fab"\)\);/);
  assert.match(spec, /await snap\(page, "s1\.start"\);/);
  assert.match(spec, /await snap\(page, "s1\.b6"\);/);
  assert.match(spec, /video: "on"/);
  assert.match(spec, /\ntest\("j-tasks-01: /);
  assert.match(spec, /\[data-je-anchor=/);
  assert.match(spec, /TODO: set screens\["Today"\]\.route/);
  assert.match(toPlaywrightSpec(planJourney(d, "j-lists-01")), /\ntest\("j-lists-01/);       // red by default
  assert.match(toPlaywrightSpec(planJourney(d, "j-lists-01"), { fixme: true }), /\ntest\.fixme\(/);
  assert.match(toPlaywrightSpec(planJourney(d, "j-tasks-05")), /throw new Error\("Screen \\"Overdue review\\" is missing/);
  assert.match(toPlaywrightSpec(planJourney(d, "j-tasks-01"), { anchorAttr: "data-testid" }), /getByTestId\(name\)/);
});

test("checkCode renders each verb", () => {
  assert.equal(checkCode({ visible: "Hi" }), 'await expect(page.getByText("Hi").first()).toBeVisible();');
  assert.equal(checkCode({ hidden: "Hi", in: "sheet" }), 'await expect(anchor(page, "sheet").getByText("Hi").first()).toBeHidden();');
  assert.equal(checkCode({ anchor: "fab" }), 'await expect(anchor(page, "fab")).toBeVisible();');
  assert.match(checkCode({ url: "/today" }), /^await expect\(page\)\.toHaveURL\(\/.*\\\/today.*\/i\);$/);
  assert.equal(checkCode({ note: "Count goes up" }), "// TODO check: Count goes up");
});
