// Drift check against a tiny real app (test/fixtures/e2e-app.html). Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drift, driftReport, loadPlaywright } from "../src/drift.js";
import { validate } from "../src/model.js";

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
