import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { validate, checkCheck } from "../src/model.js";
import { locate, load } from "../src/store.js";
import { planJourney, toPlaywrightSpec, routeRegex, checkCode, startPath, startStorage } from "../src/e2e.js";
import { compile } from "../src/beats.js";

const TODO = fileURLToPath(new URL("./fixtures/legacy-todo", import.meta.url));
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
  assert.match(spec, /await tap\(page, "s1\.b1", anchor\(page, "fab"\), 500, 360, 1640\); \/\/ tap \+/);
  assert.match(spec, /await arrived\(page, 1, 500\);/);
  assert.match(spec, /await type\(page, "s1\.b6", "Book the dentist", 1640, 40\);/);
  assert.match(spec, /Edit freely/);
  assert.match(spec, /\ntest\("j-tasks-01: /);
  assert.match(spec, /\[data-je-anchor=/);
  assert.match(spec, /await page\.goto\("\/"\);/);
  // A first screen with no route cannot be opened: the spec says what to set.
  const noRoute = todo(); delete noRoute.screens.Today.route;
  assert.match(toPlaywrightSpec(planJourney(noRoute, "j-tasks-01")), /TODO: set screens\["Today"\]\.route/);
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

test("plan: tap and type ops carry their beat's times, and each step its length in the mock", () => {
  const d = todo();
  const j = d.journeys.find((x) => x.id === "j-tasks-01");
  const p = planJourney(d, "j-tasks-01");
  j.steps.forEach((st, k) => {
    const tl = compile(st.beats);
    assert.equal(p.steps[k].total, tl.total);
    for (const o of p.steps[k].ops.filter((x) => x.beat !== undefined)) assert.deepEqual([o.at, o.ms], [tl.segments[o.beat].start, tl.segments[o.beat].d]);
  });
  const [click, type] = p.steps[0].ops.filter((o) => o.at !== undefined);
  assert.equal(click.until, type.at);          // the app has until the next action
  assert.equal(type.until, p.steps[0].total);  // or the end of the step
  assert.equal(type.delay, 40);
  assert.equal(type.ms, 16 * 40);
  // A tap on a point and a slower type beat.
  j.steps[1].beats = [{ tap: { x: 10, y: 20 }, ms: 500 }, { type: "ab", ms: 100 }];
  const q = planJourney(d, "j-tasks-01").steps[1];
  assert.deepEqual(q.ops.filter((o) => o.at !== undefined).map((o) => [o.op, o.at, o.ms, o.until]), [["clickAt", 0, 500, 500], ["type", 500, 200, 700]]);
  assert.equal(q.total, 700);
});

test("spec: paced from the beats, with a switch, screenshots at the animations' end, tap times and video at viewport size", () => {
  const d = todo();
  const j = d.journeys.find((x) => x.id === "j-tasks-01");
  j.steps[1].beats = [{ hold: 100 }, { tap: { x: 10, y: 20 } }, { type: "ab", ms: 100 }];
  const spec = toPlaywrightSpec(planJourney(d, "j-tasks-01"));
  // The step's length and each action's time come from compile() of its beats.
  const t1 = compile(j.steps[0].beats).total;
  assert.ok(spec.includes(`await step(page, 1, "1. Sam: Tap + and type the task.", ${t1}, async () => {`));
  assert.match(spec, /await step\(page, 2, "2\. Sam: Save\.", 660, async/);
  assert.match(spec, /await arrived\(page, 2, 100\);\n    await tap\(page, "s2\.b1", \[10, 20\], 100, 360, 460\);/);
  assert.match(spec, /await type\(page, "s2\.b2", "ab", 460, 100\);/);
  // The helpers wait on the step's clock, and JOURNEYS_PACE=0 turns the waits and typing delays off.
  assert.match(spec, /const PACE = process\.env\.JOURNEYS_PACE !== "0";/);
  assert.match(spec, /if \(PACE && clock && left > 0\) await new Promise/);
  assert.match(spec, /if \(!PACE \|\| !delay\) \{ await at\(start\); await page\.keyboard\.type\(text\); \}/);
  assert.match(spec, /await at\(start \+ ms\);\n  const when = Date\.now\(\);\n  if \(Array\.isArray\(target\)\) await page\.mouse\.click/);
  // The remainder of a step is waited out inside the step, after its body: not when the body threw.
  assert.match(spec, /try \{ await test\.step\(title, async \(\) => \{ await body\(\); await at\(total\); \}\); \}/);
  assert.match(spec, /JSON\.stringify\(\[clock \|\| began, end\]\)/);
  // Evidence: tap times, whether the run was paced, screenshots with animations ended, video at the viewport's size.
  assert.match(spec, /attach\(`\$\{name\}\.tap`, JSON\.stringify\(when\)/);
  assert.match(spec, /attach\("journeys:paced", \{ body: JSON\.stringify\(PACE\)/);
  assert.match(spec, /page\.screenshot\(\{ animations: "disabled" \}\)/);
  assert.match(spec, /test\.use\(\{ viewport: \{ width: 390, height: 844 \}, colorScheme: "light", video: \{ mode: "on", size: \{ width: 390, height: 844 \} \} \}\); \/\/ phone/);
  assert.match(spec, /come from export/);
  assert.match(spec, /export again/);
  // No viewport, no size.
  for (const st of j.steps) st.surface = null;
  assert.match(toPlaywrightSpec(planJourney(d, "j-tasks-01")), /test\.use\(\{ colorScheme: "light", video: "on" \}\);/);
});

test("start: params fill the route, the seed goes in the query, storage is written before the app loads", () => {
  assert.equal(startPath("/books/:id", { params: { id: "burning chrome/2" } }), "/books/burning%20chrome%2F2");
  assert.equal(startPath("/books/:id", {}), "/books/:id");
  assert.equal(startPath("/shelf", { seed: "reading-02" }), "/shelf?seed=reading-02");
  assert.equal(startPath("/app.html?screen=book&id=:id#top", { params: { id: 7 }, seed: "a b" }, "data"), "/app.html?screen=book&id=7&data=a%20b#top");
  assert.equal(startPath(null, { seed: "s" }), "/?seed=s");
  assert.deepEqual(startStorage({ storage: { books: [{ id: "burning" }], theme: "dark", n: 2 } }), { books: '[{"id":"burning"}]', theme: "dark", n: "2" });
  assert.equal(startStorage({ seed: "x" }), null);

  const d = todo();
  d.screens.Today.route = "/lists/:list/today";
  d.app = { ...(d.app || {}), seedParam: "data" };
  const j = d.journeys.find((x) => x.id === "j-tasks-01");
  j.start = { params: { list: "home" }, seed: "busy-day", storage: { tasks: ["Send the invoice"], theme: "dark" } };
  assert.deepEqual(validate(d).errors, []);
  const p = planJourney(d, "j-tasks-01");
  assert.deepEqual(p.start, j.start);
  const go = p.steps[0].ops[0];
  assert.deepEqual([go.op, go.route, go.path], ["goto", "/lists/:list/today", "/lists/home/today?data=busy-day"]);
  assert.deepEqual(go.storage, { tasks: '["Send the invoice"]', theme: "dark" });
  const spec = toPlaywrightSpec(p);
  assert.match(spec, /await page\.goto\("\/lists\/home\/today\?data=busy-day"\);/);
  // Storage goes in before the goto, and only once per tab.
  const init = spec.indexOf("await page.addInitScript("), goto = spec.indexOf("await page.goto(");
  assert.ok(init > 0 && init < goto);
  assert.match(spec, /if \(window !== window\.top \|\| sessionStorage\.getItem\("journeys:start"\)\) return;/);
  assert.ok(spec.includes(`}, {"tasks":"[\\"Send the invoice\\"]","theme":"dark"});`));
  // Later steps are unchanged by start, and a journey without one opens the route as written.
  assert.equal((spec.match(/page\.goto\(/g) || []).length, 1);
  delete j.start;
  d.screens.Today.route = "/today";
  const plain = toPlaywrightSpec(planJourney(d, "j-tasks-01"));
  assert.match(plain, /await page\.goto\("\/today"\);/);
  assert.ok(!plain.includes("addInitScript"));
});

test("color scheme: the first frame's goes into test.use, light when unset; a frame change switches it only when it differs", () => {
  const d = todo();
  delete d.surfaces.desk.colorScheme;   // the example's desk is dark; start from a project that sets none
  // Unset is light, and the spec says so: the run does not depend on the machine's setting.
  const light = planJourney(d, "j-tasks-01");
  assert.equal(light.colorScheme, "light");
  assert.deepEqual(light.viewport, { width: 390, height: 844, frame: "phone" });
  assert.match(toPlaywrightSpec(light), /test\.use\(\{ viewport: \{ width: 390, height: 844 \}, colorScheme: "light", video: /);
  assert.doesNotMatch(toPlaywrightSpec(light), /emulateMedia/);
  d.surfaces.phone.colorScheme = "dark";
  const dark = planJourney(d, "j-tasks-01");
  assert.equal(dark.colorScheme, "dark");
  assert.match(toPlaywrightSpec(dark), /test\.use\(\{ viewport: \{ width: 390, height: 844 \}, colorScheme: "dark", video: \{ mode: "on", size: \{ width: 390, height: 844 \} \} \}\); \/\/ phone/);
  // A journey that moves from the dark phone to the light desk and back switches scheme with the viewport.
  const j = d.journeys.find((x) => x.id === "j-tasks-01");
  const deskScreen = Object.keys(d.screens).find((n) => d.screens[n].surface === "desk");
  j.steps.push({ ...structuredClone(j.steps[1]), surface: "desk", screen: deskScreen, beats: [], checks: [] }, { ...structuredClone(j.steps[1]), beats: [], checks: [] });
  const p = planJourney(d, "j-tasks-01");
  const vops = p.steps.flatMap((s) => s.ops.filter((o) => o.op === "viewport"));
  assert.deepEqual(vops.map((o) => [o.frame, o.colorScheme]), [["desk", "light"], ["phone", "dark"]]);
  const spec = toPlaywrightSpec(p);
  assert.match(spec, /await page\.setViewportSize\(\{ width: \d+, height: \d+ \}\); \/\/ desk\n +await page\.emulateMedia\(\{ colorScheme: "light" \}\); \/\/ desk/);
  assert.match(spec, /await page\.emulateMedia\(\{ colorScheme: "dark" \}\); \/\/ phone/);
  // Two frames in the same scheme: the viewport changes and the scheme is left alone.
  d.surfaces.desk.colorScheme = "dark";
  const same = planJourney(d, "j-tasks-01");
  assert.ok(same.steps.flatMap((s) => s.ops.filter((o) => o.op === "viewport")).every((o) => !("colorScheme" in o)));
  assert.doesNotMatch(toPlaywrightSpec(same), /emulateMedia/);
});
