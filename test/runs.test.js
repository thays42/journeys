import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ingestPlaywright, loadEvidence, pruneRuns, rebaseEvidence, saveRun, errorLine } from "../src/runs.js";
import { testState, journeyHash, stepKey } from "../src/model.js";

const PNG = Buffer.from("iVBORw0KGgo=", "base64").toString("base64");
const doc = () => ({
  version: 1, project: { name: "X" }, actors: { user: { label: "U" } }, surfaces: {}, screens: {},
  journeys: [{ id: "j-a-01", title: "A", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" },
    steps: [{ actor: "user", action: "One." }, { actor: "user", action: "Two." }, { actor: "user", action: "Three." }] }],
});
const att = (name, body, contentType = "image/png") => ({ name, contentType, body });
const json = (v) => Buffer.from(JSON.stringify(v)).toString("base64");
const report = (status, steps, more = []) => {
  const result = {
    status, duration: 900, startTime: "2026-12-09T00:00:00.000Z", steps,
    error: status === "failed" ? { message: "\u001b[2mError: boom\nLocator: getByText('x')" } : undefined,
    attachments: [
      att("journeys:s1", PNG), att("journeys:s1.b0", PNG), att("journeys:s2", PNG),
      att("journeys:s1.time", Buffer.from("[1796774400100,1796774400300]").toString("base64"), "application/json"),
      ...more,
    ],
  };
  const other = { title: "other test", tests: [{ results: [{ status: "passed", steps: [], attachments: [] }] }] };
  return { suites: [{ title: "f", specs: [], suites: [{ title: "g", specs: [{ title: "j-a-01: A", tests: [{ results: [result] }] }, other] }] }] };
};

test("ingest a Playwright report: statuses per step, screenshots, step times", async () => {
  const base = await mkdtemp(join(tmpdir(), "je-runs-"));
  const r = report("failed", [{ title: "1. U: One." }, { title: "2. U: Two.", error: { message: "Error: boom" } }]);
  const { run, dir, unmatched } = await ingestPlaywright(r, doc(), { base, at: new Date("2026-12-09T00:00:01Z") });
  assert.deepEqual(unmatched, ["other test"]);
  const rec = run.journeys["j-a-01"];
  assert.equal(rec.status, "failed");
  assert.equal(rec.error, "Error: boom (Locator: getByText('x'))");
  assert.deepEqual(rec.steps.map((s) => s.status), ["passed", "failed", "not run"]);
  assert.equal(rec.steps[0].shot, `runs/${run.id}/j-a-01/s1.png`);
  assert.equal(rec.steps[0].beats["0"], `runs/${run.id}/j-a-01/s1.b0.png`);
  assert.deepEqual([rec.steps[0].start, rec.steps[0].end], [100, 300]);
  assert.equal(rec.steps[0].key, stepKey(doc().journeys[0].steps[0]));
  assert.ok((await stat(join(base, rec.steps[0].shot))).isFile());
  assert.equal(JSON.parse(await readFile(join(dir, "run.json"), "utf8")).id, run.id);
});

test("ingest: tap times from the start of the video, tap boxes, and whether the run was paced", async () => {
  const base = await mkdtemp(join(tmpdir(), "je-runs-"));
  const T = 1796774400000;   // the report's startTime
  const more = [
    att("journeys:video.start", json(T + 40), "application/json"),
    att("journeys:paced", json(true), "application/json"),
    att("journeys:s1.b0.box", json([10, 20, 30, 40]), "application/json"),
    att("journeys:s1.b0.tap", json(T + 400), "application/json"),
    att("journeys:s1.b2.box", json([5, 6, 0, 0]), "application/json"),
    att("journeys:s1.b2.tap", json(T + 900), "application/json"),
  ];
  const steps = [{ title: "1. U: One." }, { title: "2. U: Two." }, { title: "3. U: Three." }];
  const { run } = await ingestPlaywright(report("passed", steps, more), doc(), { base, at: new Date("2026-12-09T00:00:01Z") });
  const rec = run.journeys["j-a-01"];
  assert.equal(rec.paced, true);
  // Same time base as the step's start and end: ms from the video's start.
  assert.deepEqual(rec.steps[0].taps, { 0: 360, 2: 860 });
  assert.deepEqual([rec.steps[0].start, rec.steps[0].end], [60, 260]);
  assert.deepEqual(rec.steps[0].boxes, { 0: [10, 20, 30, 40], 2: [5, 6, 0, 0] });
  assert.deepEqual(rec.steps[1].taps, {});
  // They survive the trip to the explorer.
  const ev = await loadEvidence(base);
  assert.equal(ev.journeys["j-a-01"].paced, true);
  assert.deepEqual(ev.journeys["j-a-01"].steps[0].taps, { 0: 360, 2: 860 });
  const moved = rebaseEvidence(ev, base, join(base, "out"));
  assert.equal(moved.journeys["j-a-01"].paced, true);
  assert.deepEqual(moved.journeys["j-a-01"].steps[0].taps, { 0: 360, 2: 860 });
  // An unpaced run says so; a spec exported before pacing says nothing.
  const fast = await ingestPlaywright(report("passed", steps, [att("journeys:paced", json(false), "application/json")]), doc(), { base, at: new Date("2026-12-09T00:00:02Z") });
  assert.equal(fast.run.journeys["j-a-01"].paced, false);
  const old = await ingestPlaywright(report("passed", steps), doc(), { base, at: new Date("2026-12-09T00:00:03Z") });
  assert.ok(!("paced" in old.run.journeys["j-a-01"]));
  assert.deepEqual(old.run.journeys["j-a-01"].steps[0].taps, {});
});

test("evidence: newest run per journey, prune, rebase", async () => {
  const base = await mkdtemp(join(tmpdir(), "je-runs-"));
  const d = doc();
  await ingestPlaywright(report("failed", [{ title: "1. U: One.", error: { message: "x" } }]), d, { base, at: new Date("2026-12-09T00:00:00Z") });
  await ingestPlaywright(report("passed", [{ title: "1. U: One." }, { title: "2. U: Two." }, { title: "3. U: Three." }]), d, { base, at: new Date("2026-12-09T01:00:00Z") });
  await saveRun({ id: "2026-12-09T02-00-00-000Z-drift", source: "drift", at: "2026-12-09T02:00:00Z", journeys: { "j-a-01": { status: "skipped", steps: [] } } }, base);
  const ev = await loadEvidence(base);
  assert.equal(ev.runs.length, 3);
  assert.equal(ev.journeys["j-a-01"].status, "passed");   // skipped results do not count
  assert.match(ev.journeys["j-a-01"].run, /T01-00/);
  const moved = rebaseEvidence(ev, base, join(base, "out"));
  assert.match(moved.journeys["j-a-01"].steps[0].shot, /^\.\.\/runs\//);
  assert.equal((await pruneRuns(base, 1)).length, 2);
  assert.equal((await loadEvidence(base)).runs.length, 1);
});

test("test state: no test, not run, passing, failing, stale", () => {
  const j = doc().journeys[0];
  const rec = (status, ok) => ({ status, hash: journeyHash(j), source: "playwright", steps: j.steps.map((_, k) => ({ status: k < ok ? "passed" : "failed" })) });
  assert.equal(testState(j, null).label, "no test");
  assert.equal(testState({ ...j, test: "x.spec.ts" }, null).label, "not run");
  assert.equal(testState({ ...j, test: "x" }, rec("passed", 3)).result, "passing");
  assert.equal(testState({ ...j, test: "x" }, rec("failed", 1)).label, "failing 1/3");
  const changed = { ...j, test: "x", steps: [...j.steps, { actor: "user", action: "Four." }] };
  assert.equal(testState(changed, rec("passed", 3)).result, "stale");
  // Notes do not make evidence stale; the test path does not either.
  const noted = { ...j, test: "y", steps: j.steps.map((s) => ({ ...s, note: "n" })) };
  assert.equal(testState(noted, rec("passed", 3)).result, "passing");
});

test("errorLine strips color and keeps the locator", () => {
  assert.equal(errorLine("\u001b[31mError: x\u001b[39m\n  Locator: a"), "Error: x (Locator: a)");
});
