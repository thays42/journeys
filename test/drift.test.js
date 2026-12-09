// Drift check against a tiny real app (test/fixtures/e2e-app.html). Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drift, driftReport, loadPlaywright } from "../src/drift.js";
import { validate } from "../src/model.js";
import { compile } from "../src/beats.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
const html = await readFile(new URL("./fixtures/e2e-app.html", import.meta.url), "utf8");
let server, url;

before(async () => {
  if (skip) return;
  server = createServer((req, res) => {
    const fab = new URL(req.url, "http://x").searchParams.get("fab");
    res.writeHead(200, { "content-type": "text/html" });
    res.end(fab ? html.replace("<script>", `<script>window.FAB_ANCHOR=${JSON.stringify(fab)};`) : html);
  });
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}/`;
});
after(() => server && server.close());

const doc = () => ({
  version: 1,
  project: { name: "Fixture" },
  actors: { user: { label: "User" } },
  surfaces: { phone: { label: "Phone", viewport: { width: 390, height: 844 } } },
  screens: {
    Today: { status: "built", surface: "phone", route: "/today" },
    Add: { status: "built", surface: "phone", route: "/add" },
    Later: { status: "missing", surface: "phone" },
  },
  journeys: [{
    id: "j-add-01", title: "Add a task", status: "exists", trigger: "A thought.", outcome: "It is listed.",
    frequency: { cadence: "daily" },
    steps: [
      { actor: "user", action: "Open Today and tap +.", surface: "phone", screen: "Today",
        beats: [{ tap: "fab" }], checks: [{ anchor: "input" }] },
      { actor: "user", action: "Type and save.", surface: "phone", screen: "Add",
        beats: [{ type: "Book the dentist" }, { tap: "save" }] },
      { actor: "user", action: "See it on Today.", surface: "phone", screen: "Today",
        checks: [{ visible: "Book the dentist" }, { visible: "Inbox", in: "row:0" }, { hidden: "New task" }, { url: "/today" }, { note: "by hand" }] },
    ],
  }],
});

test("fixture journey is valid", () => assert.deepEqual(validate(doc()).errors, []));

test("drift: a journey that matches the app is ok", { skip }, async () => {
  const [r] = await drift(doc(), { playwright, url, timeout: 1500 });
  assert.equal(r.result, "ok", JSON.stringify(r, null, 2));
  assert.ok(r.steps.every((s) => s.reached && !s.problems.length));
});

test("drift: a renamed anchor stops the walk and is reported by screen", { skip }, async () => {
  // The app now calls the + button "add"; the journey still taps "fab".
  const d = doc();
  d.screens.Today.route = "/today?fab=add";
  const [r] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(r.result, "drift");
  assert.equal(r.steps[0].problems[0].anchor, "fab");
  assert.deepEqual(r.steps.map((s) => s.reached), [true, false, false]);
  const text = driftReport([r]).join("\n");
  assert.match(text, /DRIFT/);
  assert.match(text, /Today: fab/);
  assert.match(text, /not reached: steps 2, 3/);
});

test("drift: failed checks and wrong screens are reported", { skip }, async () => {
  const d = doc();
  d.journeys[0].steps[2].checks = [{ visible: "Walk the dog" }];
  d.screens.Add.route = "/new";
  const [r] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(r.result, "drift");
  assert.match(r.steps[1].problems[0].message, /expected screen Add \(\/new\), at \/add/);
  assert.equal(r.steps[2].reached, false);
});

test("drift: stops at a missing screen without calling it drift; skips wanted journeys", { skip }, async () => {
  const d = doc();
  d.journeys[0].steps.splice(1, 0, { actor: "user", action: "Pick a date.", surface: "phone", screen: "Later" });
  d.journeys.push({ ...structuredClone(d.journeys[0]), id: "j-add-02", status: "wanted" });
  const [a, b] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(a.result, "gap");
  assert.equal(b.result, "skipped");
});

test("drift: capture saves screenshots per step and beat, and video, as a run", { skip }, async () => {
  const base = await mkdtemp(join(tmpdir(), "je-drift-"));
  const out = await drift(doc(), { playwright, url, timeout: 1500, capture: { base, at: new Date("2026-12-09T00:00:00Z") } });
  const rec = out.run.journeys["j-add-01"];
  assert.equal(out.run.source, "drift");
  assert.equal(rec.status, "passed");
  assert.deepEqual(rec.steps.map((s) => s.status), ["passed", "passed", "passed"]);
  assert.ok(rec.steps[1].beats["0"] && rec.steps[1].beats["1"] && rec.steps[0].startShot);
  assert.equal(rec.steps[0].boxes["0"].length, 4);
  for (const p of [rec.steps[0].shot, rec.steps[1].beats["1"], rec.video]) assert.ok((await stat(join(base, p))).size > 0, p);
  assert.ok(rec.steps[1].start >= rec.steps[0].end - 1);
});

test("drift: an anchor missed after a screen beat is reported on the screen current at that beat", { skip }, async () => {
  const d = doc();
  // One step: tap + on Today, the Add screen opens, then tap something Add does not have.
  d.journeys[0].steps = [{ actor: "user", action: "Tap + and save.", surface: "phone", screen: "Today",
    beats: [{ tap: "fab" }, { screen: "Add" }, { tap: "nope" }], checks: [{ anchor: "gone" }] }];
  const [r] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(r.result, "drift");
  assert.equal(r.steps[0].problems[0].message, 'anchor "nope" not found on Add');
  assert.equal(r.steps[0].problems[0].screen, "Add");
  assert.match(driftReport([r]).join("\n"), /Add: nope/);
  // A check runs after the step's beats, so its anchor is looked for on the screen the step ends on.
  d.journeys[0].steps[0].beats.pop();
  const [r2] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(r2.steps[0].problems[0].message, 'anchor "gone" not found on Add');
});

test("drift: a capturing walk runs at the mock's pace and records when each tap clicked", { skip }, async () => {
  const d = doc();
  // Step 1 holds, taps +, and holds; step 2 types slowly, then saves.
  d.journeys[0].steps[0].beats = [{ hold: 300 }, { tap: "fab" }, { hold: 400 }];
  d.journeys[0].steps[1].beats = [{ type: "Book the dentist", ms: 30 }, { hold: 200 }, { tap: "save", ms: 250 }, { hold: 300 }];
  const totals = d.journeys[0].steps.map((s) => compile(s.beats).total);
  assert.deepEqual(totals, [1060, 1230, 0]);
  const base = await mkdtemp(join(tmpdir(), "je-drift-"));
  const out = await drift(d, { playwright, url, timeout: 1500, capture: { base, at: new Date("2026-12-09T00:00:00Z") } });
  const rec = out.run.journeys["j-add-01"];
  assert.equal(rec.status, "passed", JSON.stringify(out, null, 2));
  assert.equal(rec.paced, true);
  // Each step's recorded span is its length in the mock.
  const spans = rec.steps.map((s) => s.end - s.start);
  spans.slice(0, 2).forEach((span, k) => assert.ok(Math.abs(span - totals[k]) <= 150, `step ${k + 1}: ${span} ms recorded, ${totals[k]} ms in the mock`));
  assert.ok(spans[2] < 500, `step 3 has no beats: ${spans[2]} ms`);
  // A tap clicks when its marker has played: the beat's start plus its length, on the step's clock. The two times are rounded apart, so allow a few ms early.
  assert.deepEqual(Object.keys(rec.steps[0].taps), ["1"]);
  assert.deepEqual(Object.keys(rec.steps[1].taps), ["2"]);
  assert.deepEqual(rec.steps[2].taps, {});
  const late = (k, beat, at) => rec.steps[k].taps[beat] - rec.steps[k].start - at;
  assert.ok(late(0, 1, 300 + 360) >= -5 && late(0, 1, 300 + 360) <= 150, `tap 1 was ${late(0, 1, 660)} ms late`);
  assert.ok(late(1, 2, 480 + 200 + 250) >= -5 && late(1, 2, 930) <= 150, `tap 2 was ${late(1, 2, 930)} ms late`);
  assert.equal(rec.steps[0].boxes["1"].length, 4);
});

test("drift: --no-pace, JOURNEYS_PACE=0 and --no-capture walk at full speed", { skip }, async () => {
  const d = doc();
  d.journeys[0].steps[0].beats = [{ hold: 1500 }, { tap: "fab" }, { hold: 1500 }];
  const base = await mkdtemp(join(tmpdir(), "je-drift-"));
  const capture = (n) => ({ base, at: new Date(`2026-12-09T00:00:0${n}Z`) });
  const fast = await drift(d, { playwright, url, timeout: 1500, capture: capture(1), pace: false });
  const rec = fast.run.journeys["j-add-01"];
  assert.equal(rec.paced, false);
  assert.ok(rec.steps[0].end - rec.steps[0].start < 1500, `${rec.steps[0].end - rec.steps[0].start} ms`);
  assert.equal(typeof rec.steps[0].taps["1"], "number");   // tap times are recorded all the same
  process.env.JOURNEYS_PACE = "0";
  try {
    const env = await drift(d, { playwright, url, timeout: 1500, capture: capture(2) });
    assert.equal(env.run.journeys["j-add-01"].paced, false);
  } finally { delete process.env.JOURNEYS_PACE; }
  const t = Date.now();
  const [r] = await drift(d, { playwright, url, timeout: 1500 });
  assert.equal(r.result, "ok");
  assert.ok(r.duration < 3000 && Date.now() - t < 6000, `${r.duration} ms`);
});

test("drift: a tap on a point records its time and a box at the point", { skip }, async () => {
  const d = doc();
  d.journeys[0].steps = [{ actor: "user", action: "Tap the corner.", surface: "phone", screen: "Today", beats: [{ tap: { x: 300, y: 400 }, ms: 100 }] }];
  const base = await mkdtemp(join(tmpdir(), "je-drift-"));
  const out = await drift(d, { playwright, url, timeout: 1500, capture: { base } });
  const st = out.run.journeys["j-add-01"].steps[0];
  assert.deepEqual(st.boxes["0"], [300, 400, 0, 0]);
  assert.ok(st.taps["0"] >= st.start + 95 && st.taps["0"] <= st.end);   // 5 ms of timer slack
});

test("drift: a journey's start reaches the app: route parameters, seed, and storage written once", { skip }, async () => {
  const d = doc();
  d.screens.Task = { status: "built", surface: "phone", route: "/tasks/:n" };
  const step = (extra) => ({ actor: "user", action: "Look.", surface: "phone", ...extra });
  const journey = (id, start, steps) => ({ ...d.journeys[0], id, start, steps });
  d.app = { seedParam: "data" };
  d.journeys = [
    // The seed names a data set, and the parameter picks one of its tasks.
    journey("j-start-01", { params: { n: 1 }, seed: "two" }, [step({ screen: "Task", checks: [{ visible: "Call the bank", in: "title" }, { url: "/tasks/1" }] })]),
    // Storage is there when the app loads.
    journey("j-start-02", { storage: { tasks: ["From storage", "And another"], theme: "dark" } },
      [step({ screen: "Today", checks: [{ visible: "From storage" }, { visible: "And another" }, { hidden: "Send the invoice" }] })]),
    // The app saves over it; a reload must show what the app saved, not the start again.
    journey("j-start-03", { storage: { tasks: ["From storage"] } }, [
      step({ screen: "Today", beats: [{ tap: "fab" }, { screen: "Add" }, { type: "Book the dentist" }, { tap: "save" }, { screen: "Today" }, { tap: "reload" }],
        checks: [{ visible: "Book the dentist" }, { visible: "From storage" }] })]),
  ];
  assert.deepEqual(validate(d).errors, []);
  assert.deepEqual(validate(d).warnings.filter((m) => /\.start/.test(m)), []);
  const out = await drift(d, { playwright, url, timeout: 1500 });
  for (const r of out) assert.equal(r.result, "ok", JSON.stringify(r, null, 2));
  // The default seed parameter is "seed".
  delete d.app;
  const [r] = await drift(d, { playwright, url, timeout: 1500, ids: ["j-start-01"] });
  assert.equal(r.result, "ok", JSON.stringify(r, null, 2));
  // Without the parameter's value the screen cannot open as meant, and validate says so.
  delete d.journeys[0].start;
  assert.match(validate(d).warnings.join("\n"), /j-start-01.*start\.params has no "n"/);
});

test("drift: the walk runs in the surface's color scheme, light unless it says dark, and a frame change switches it", { skip }, async () => {
  const d = doc();
  const scheme = (name) => [{ visible: `Scheme: ${name}`, in: "scheme" }];
  d.journeys[0].steps = [{ actor: "user", action: "Look.", surface: "phone", screen: "Today", checks: scheme("light") }];
  const [light] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(light.result, "ok", JSON.stringify(light, null, 2));
  d.surfaces.phone.colorScheme = "dark";
  const [stale] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(stale.result, "drift", "the check for light fails on a dark surface");
  d.journeys[0].steps[0].checks = scheme("dark");
  const [dark] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(dark.result, "ok", JSON.stringify(dark, null, 2));
  // A later step on a light frame: the viewport and the scheme both change, then back.
  d.surfaces.desk = { label: "Desk", viewport: { width: 1200, height: 800 } };
  d.screens.Wide = { status: "built", surface: "desk", route: "/today" };
  d.journeys[0].steps.push({ actor: "user", action: "Look on the desk.", surface: "desk", screen: "Wide", checks: scheme("light") },
    { actor: "user", action: "Back on the phone.", surface: "phone", screen: "Today", checks: scheme("dark") });
  assert.deepEqual(validate(d).errors, []);
  const [both] = await drift(d, { playwright, url, timeout: 500 });
  assert.equal(both.result, "ok", JSON.stringify(both, null, 2));
});
