// journeys check: the plan and the anchor rules need no browser; the runs against the todo example and
// a deliberately broken project (test/fixtures/check-broken) skip when Playwright is not installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { planCheck, anchorProblem, checkReport, shotName, KB_H } from "../src/check.js";
import { loadPlaywright } from "../src/drift.js";
import { locate, load } from "../src/store.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(ROOT, "cli", "journeys.mjs");
const todo = (await load(await locate(join(ROOT, "test", "fixtures", "legacy-todo")))).doc;   // the old journey document
const skip = loadPlaywright() ? false : "playwright is not installed";

/** Run the CLI from the repo root. Resolves { code, out, err }. */
const run = (...args) => new Promise((done) => {
  execFile(process.execPath, [CLI, ...args], { cwd: ROOT }, (e, out, err) => done({ code: e ? e.code : 0, out, err }));
});

test("plan: one entry per step and frame, with a moment at the start, at each beat and at the end", () => {
  const plan = planCheck(todo, { ids: ["j-tasks-01"] });
  assert.deepEqual(plan.map((p) => [p.journey, p.step, p.frame]), [["j-tasks-01", 1, "phone"], ["j-tasks-01", 2, "phone"]]);
  const s1 = plan[0];
  assert.deepEqual(s1.viewport, { width: 390, height: 844 });
  assert.equal(s1.screen, "Today");
  // hold 500, tap, screen (instant), tween 300, keyboard 280, hold 200, type 16 chars, hold 300, keyboard 280.
  assert.deepEqual(s1.moments.map((m) => m.t), [0, 500, 860, 1160, 1440, 1640, 2280, 2580, 2860]);
  assert.deepEqual(s1.moments.map((m) => m.beat), [1, 2, 3, 5, 6, 7, 8, 9, 9]);
  assert.deepEqual(s1.moments.map((m) => m.end), [false, false, false, false, false, false, false, false, true]);
  // The tap is checked on the screen current at its beat, before the screen beat that follows it.
  assert.deepEqual(s1.moments[1].taps, [{ beat: 2, anchor: "fab", screen: "Today" }]);
  assert.equal(s1.moments[1].screen, "Today");
  assert.equal(s1.moments[2].screen, "Quick add");
  assert.deepEqual(s1.moments[2].message.state, { sheet: 0, draft: "" });
  assert.match(s1.moments[2].preview, /app\.html/);
});

test("plan: the message is the explorer's, folded by src/beats.js", () => {
  // The example keeps its data in its app, so give this copy some fixtures to carry.
  const withData = { ...todo, fixtures: { lists: ["Inbox", "Work"] } };
  const [s1, s2] = planCheck(withData, { ids: ["j-tasks-01"] });
  const end = s1.moments.at(-1).message;
  assert.ok(!("fixtures" in planCheck(todo, { ids: ["j-tasks-01"] })[0].moments[0].message));
  assert.deepEqual(Object.keys(end), ["type", "journey", "step", "screen", "state", "ext", "fixtures", "chrome"]);
  assert.equal(end.type, "journeys:step");
  assert.equal(end.screen, "Quick add");
  assert.equal(end.state.draft, "Book the dentist");
  assert.equal(end.state.sheet, 1);
  assert.deepEqual(end.fixtures, withData.fixtures);
  assert.deepEqual(end.chrome, { keyboard: 0, theme: "light" });
  // The keyboard is up, in px, on a narrow frame while typing.
  assert.equal(s1.moments[5].message.chrome.keyboard, KB_H);
  // A step with a tap as its first beat checks it at the start.
  assert.equal(s2.moments[0].t, 0);
  assert.ok(s2.moments.some((m) => m.taps.some((t) => t.anchor === "save" && t.screen === "Quick add")));
});

test("plan: every frame a step applies to; no preview where the screen has none; --journey filter; no desk keyboard", () => {
  const all = planCheck(todo);
  const j4 = all.filter((p) => p.journey === "j-tasks-04");
  assert.deepEqual([...new Set(j4.map((p) => p.frame))], ["phone", "desk"]);
  // Frames first, then steps, so a journey is walked through on one surface at a time.
  assert.deepEqual(j4.map((p) => p.frame), [...j4.map((p) => p.frame)].sort((a, b) => (a === b ? 0 : a === "phone" ? -1 : 1)));
  assert.ok(all.some((p) => p.moments.every((m) => !m.preview)), "a step on a screen without a preview has no preview moments");
  assert.ok(all.filter((p) => p.frame === "desk").every((p) => p.moments.every((m) => m.message.chrome.keyboard === 0)));
  assert.deepEqual([...new Set(planCheck(todo, { ids: ["j-tasks-02", "j-lists-01"] }).map((p) => p.journey))], ["j-tasks-02", "j-lists-01"]);
  // A step with no beats is one moment: start and end at once.
  const d = structuredClone(todo);
  d.journeys[0].steps[0].beats = undefined;
  const [first] = planCheck(d, { ids: [d.journeys[0].id] });
  assert.deepEqual(first.moments.map((m) => [m.t, m.beat, m.end, m.taps.length]), [[0, 0, true, 0]]);
});

test("plan: a tap on a point needs no anchor; taps after a screen beat belong to the new screen", () => {
  const d = structuredClone(todo);
  d.journeys[0].steps[0].beats = [{ tap: { x: 10, y: 20 } }, { tap: "fab" }, { screen: "Quick add" }, { tap: "save" }, { state: { done: true } }];
  const [s] = planCheck(d, { ids: [d.journeys[0].id] });
  assert.deepEqual(s.moments.flatMap((m) => m.taps), [{ beat: 2, anchor: "fab", screen: "Today" }, { beat: 4, anchor: "save", screen: "Quick add" }]);
  // The last beat is instant, so it starts at the end: the end moment is reported as that beat.
  assert.deepEqual(s.moments.at(-1).beat, 5);
});

test("anchors: exactly one element, reported by the page or fixed in project.json", () => {
  const rect = [10, 20, 100, 44];
  assert.equal(anchorProblem("save", { count: 1, reported: rect }), null);
  assert.equal(anchorProblem("save", { count: 0, fixed: rect }), null, "a fixed rectangle needs no element");
  assert.equal(anchorProblem("save", { count: 0, reported: rect }), null, "a page may report anchors itself");
  assert.match(anchorProblem("save", { count: 0 }), /anchor "save" not found/);
  assert.match(anchorProblem("save", {}), /not found/);
  assert.match(anchorProblem("save", { count: 2, reported: rect }), /on 2 elements/);
  assert.match(anchorProblem("save", { count: 2, fixed: rect }), /on 2 elements/);
  assert.match(anchorProblem("save", { count: 1, reported: [0, 0, 0, 0] }), /hidden/);
  assert.match(anchorProblem("save", { count: 1 }), /not reported/);
});

test("report: one line per journey and frame, each failure with step, beat and screen, and a summary", () => {
  const r = (o) => ({ journey: "j-a-01", title: "A", frame: "phone", screen: "List", status: "ok", failures: [], taps: 1, shot: null, ...o });
  const lines = checkReport([
    r({ step: 1 }),
    r({ step: 2, status: "failed", failures: [{ beat: 3, screen: "Detail", message: 'anchor "x" not found' }, { beat: 0, screen: "List", message: "page error: boom" }] }),
    r({ step: 3, status: "skipped", taps: 0 }),
    r({ journey: "j-b-01", title: "B", step: 1, frame: "desk", taps: 0 }),
  ]);
  assert.match(lines[0], /^j-a-01 +phone +FAILED +2 steps, 2 taps, 1 without a preview +A$/);
  assert.equal(lines[1].trim(), 'step 2, beat 3, Detail: anchor "x" not found');
  assert.equal(lines[2].trim(), "step 2, List: page error: boom");
  assert.match(lines[3], /^j-b-01 +desk +ok +1 step, 0 taps +B$/);
  assert.equal(lines.at(-1), "2 use cases, 3 steps checked: 2 ok, 1 failed (2 failures), 1 skipped (no preview).");
  assert.equal(shotName({ journey: "j-a-01", step: 3, frame: "phone" }), "j-a-01-s03-phone.png");
});

test("check: without Playwright it says how to get it", { skip: skip ? false : "playwright is installed" }, async () => {
  const r = await run("check", "examples/todo");
  assert.equal(r.code, 1);
  assert.match(r.err, /check needs Playwright/);
});

test("check: the todo example passes, shooting each reached screen state once", { skip }, async () => {
  const shots = await mkdtemp(join(tmpdir(), "je-check-"));
  const r = await run("check", "examples/todo", "--shots", shots);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /^uc-tasks-01 +phone +ok +2 steps, 2 taps/m);
  assert.match(r.out, /^uc-tasks-04 +desk +ok/m);
  assert.match(r.out, /\d+ steps checked: \d+ ok, 0 failed/);
  assert.match(r.out, /(\d+) screen states loaded once each: \1 ok, 0 failed/);
  const files = (await readdir(shots)).sort();
  for (const f of ["Today-list-phone.png", "Task-detail-snoozed-phone.png", "Week-planner-confirmed-desk.png"]) assert.ok(files.includes(f), files.join(" "));
  assert.equal(files.length, Number(/(\d+) screen states loaded/.exec(r.out)[1]));
  for (const f of files) assert.ok((await stat(join(shots, f))).size > 1000, f);
});

test("check: --use-case limits the run and --json prints the results", { skip }, async () => {
  const r = await run("check", "examples/todo", "--use-case", "uc-tasks-03", "--json");
  assert.equal(r.code, 0, r.out + r.err);
  const res = JSON.parse(r.out);
  assert.deepEqual([...new Set(res.filter((x) => x.journey !== "states").map((x) => x.journey))], ["uc-tasks-03"]);
  assert.ok(res.every((x) => x.status === "ok" && x.failures.length === 0));
  assert.equal((await run("check", "examples/todo", "--use-case", "uc-nope-01")).code, 1);
});

test("check: a broken project fails, naming step, beat and screen for each failure", { skip }, async () => {
  const r = await run("check", "test/fixtures/check-broken", "--timeout", "200");
  assert.equal(r.code, 1, r.out + r.err);
  const line = (re) => assert.match(r.out, re);
  line(/^uc-broken-01 +phone +FAILED/m);
  // A tap after a screen beat is looked up on the new screen, and is not there.
  line(/step 1, beat 5, Detail: anchor "nope" not found/);
  assert.doesNotMatch(r.out, /step 1, beat 2/, "the tap on an anchor that exists passes");
  // The render throws on load (state from the hash) and part-way through a step (state by postMessage).
  line(/step 2, Detail: .*boom: cannot draw this state/);
  line(/step 3, beat 2, List: .*boom: cannot draw this state/);
  assert.equal(r.out.split("\n").filter((l) => /step 2,/.test(l)).length, 1, "one failure per render error, not one per channel");
  line(/step 3, beat 5, List: anchor "dup" is on 2 elements/);
  line(/step 3, beat 6, List: anchor "hidden" is hidden/);
  // A preview that is not there: one failure, and the tap behind it is not piled on.
  line(/step 4, beat 1, Gone: preview returned HTTP 404: \.\.\/screens\/gone\.html/);
  assert.equal(r.out.split("\n").filter((l) => /step 4,/.test(l)).length, 1);
  line(/step 5, List: console warning: deprecated thing used/);
  assert.doesNotMatch(r.out, /step 6,/, "a tap on a point and a tap on a present anchor pass");
  line(/1 use case, 6 steps checked: 1 ok, 5 failed \(7 failures\)\./);
});

test("plan: each frame's message carries its surface's color scheme as chrome.theme, light by default", () => {
  const d = structuredClone(todo);
  delete d.surfaces.desk.colorScheme;   // the example's desk is dark; start from a project that sets none
  const themes = (plan, frame) => [...new Set(plan.filter((p) => p.frame === frame).flatMap((p) => [p.colorScheme, ...p.moments.map((m) => m.message.chrome.theme)]))];
  assert.deepEqual(themes(planCheck(d), "phone"), ["light"]);
  assert.deepEqual(themes(planCheck(d), "desk"), ["light"]);
  d.surfaces.desk.colorScheme = "dark";
  const plan = planCheck(d);
  assert.deepEqual(themes(plan, "phone"), ["light"]);
  assert.deepEqual(themes(plan, "desk"), ["dark"]);
  // A journey on both frames gets each frame's own scheme, and there is no option that overrides it.
  assert.deepEqual([...new Set(plan.filter((p) => p.journey === "j-tasks-04").map((p) => `${p.frame} ${p.colorScheme}`))], ["phone light", "desk dark"]);
  assert.deepEqual(themes(planCheck(d, { theme: "light" }), "desk"), ["dark"]);
});

test("plan: the message carries the journey's start, unchanged, and leaves it out when there is none", () => {
  const d = structuredClone(todo);
  const start = { params: { id: 7 }, seed: "two", storage: { tasks: ["From storage"] } };
  d.fixtures = { lists: ["Inbox"] };
  d.journeys.find((j) => j.id === "j-tasks-01").start = start;
  delete d.journeys.find((j) => j.id === "j-tasks-02").start;
  const plan = planCheck(d, { ids: ["j-tasks-01", "j-tasks-02"] });
  const mine = plan.filter((p) => p.journey === "j-tasks-01").flatMap((p) => p.moments.map((m) => m.message));
  for (const msg of mine) assert.deepEqual(msg.start, start);
  assert.deepEqual(Object.keys(mine[0]), ["type", "journey", "step", "screen", "state", "ext", "fixtures", "start", "chrome"]);
  for (const p of plan.filter((x) => x.journey === "j-tasks-02")) for (const m of p.moments) assert.ok(!("start" in m.message));
});

test("check: a preview is loaded in its surface's color scheme, and gets it and the journey's start in the message", { skip }, async () => {
  const { check } = await import("../src/check.js");
  const { createServer } = await import("node:http");
  // A preview that fails, by a console warning, unless the scheme and the start are the ones expected in its URL.
  const page = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><button data-je-anchor="go">Go</button><script>
    const want = new URLSearchParams(location.search);
    const got = (msg) => {
      const media = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      if (media !== want.get("scheme")) console.warn("media is " + media);
      if (msg.chrome.theme !== want.get("scheme")) console.warn("chrome.theme is " + msg.chrome.theme);
      if (JSON.stringify(msg.start) !== (want.get("start") || undefined)) console.warn("start is " + JSON.stringify(msg.start));
      const r = document.querySelector("button").getBoundingClientRect();
      parent.postMessage({ type: "journeys:anchors", anchors: { go: [r.x, r.y, r.width, r.height] } }, "*");
    };
    addEventListener("message", (e) => { if (e.data && e.data.type === "journeys:step") got(e.data); });
    if (location.hash.startsWith("#je=")) got(JSON.parse(decodeURIComponent(location.hash.slice(4))));
  </script>`;
  const server = createServer((req, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(page); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const baseUrl = `http://127.0.0.1:${server.address().port}/`;
  const start = { seed: "two" };
  const step = (surface, screen) => ({ actor: "user", action: "Tap.", surface, screen, beats: [{ tap: "go" }] });
  const d = {
    version: 1, project: { name: "Schemes" }, actors: { user: { label: "User" } },
    surfaces: { phone: { label: "Phone", viewport: { width: 390, height: 844 } }, desk: { label: "Desk", viewport: { width: 1200, height: 800 }, colorScheme: "dark" } },
    screens: {
      Light: { status: "built", surface: "phone", preview: "p.html?scheme=light" },
      Dark: { status: "built", surface: "desk", preview: "p.html?scheme=dark" },
      Started: { status: "built", surface: "desk", preview: `p.html?scheme=dark&start=${encodeURIComponent(JSON.stringify(start))}` },
    },
    journeys: [
      { id: "j-a-01", title: "Both", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" }, steps: [step("phone", "Light"), step("desk", "Dark")] },
      { id: "j-a-02", title: "Started", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" }, start, steps: [step("desk", "Started")] },
    ],
  };
  try {
    const { validate } = await import("../src/model.js");
    assert.deepEqual(validate(d).errors, []);
    const res = await check(d, { playwright: loadPlaywright(), baseUrl, timeout: 500 });
    assert.deepEqual(res.map((r) => [r.journey, r.frame, r.status, r.failures.map((f) => f.message)]),
      [["j-a-01", "phone", "ok", []], ["j-a-01", "desk", "ok", []], ["j-a-02", "desk", "ok", []]]);
    // The same previews fail when the surfaces say otherwise, so the test above can fail.
    delete d.surfaces.desk.colorScheme;
    const wrong = await check(d, { playwright: loadPlaywright(), baseUrl, ids: ["j-a-01"], timeout: 500 });
    assert.deepEqual(wrong[1].failures.map((f) => f.message), ["console warning: media is light", "console warning: chrome.theme is light"]);
  } finally { server.close(); }
});
