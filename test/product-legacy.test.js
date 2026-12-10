// The old commands (export, drift, results, check) on the product model: legacyDoc turns each use case's
// main scenario into a journey of the old document, so planJourney, toPlaywrightSpec, drift, check and
// ingestPlaywright run on it unchanged. Comments: one file, review/comments.json, anchored to a use case and step id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { legacyDoc, reachedStates } from "../src/product/legacy.js";
import { derive } from "../src/product/derive.js";
import { planJourney, toPlaywrightSpec } from "../src/e2e.js";
import { planCheck, planStates } from "../src/check.js";
import { ingestPlaywright } from "../src/runs.js";
import { applyReview, cleanComment, loadReview, saveReview, reviewFile } from "../src/review.js";
import { readFixture } from "./helpers/golden.js";

const { project, useCases } = await readFixture("parking");

test("legacyDoc: one journey per use case whose steps are the main scenario's, includes expanded", () => {
  const doc = legacyDoc(project, useCases);
  const d = derive(project, useCases);
  assert.deepEqual(doc.journeys.map((j) => j.id).sort(), useCases.map((u) => u.id).sort());
  for (const j of doc.journeys) {
    const main = d.useCases[j.id].scenarios.find(([id]) => id === "main")[1];
    const u = useCases.find((x) => x.id === j.id);
    const included = new Set(u.steps.filter((s) => s.include).map((s) => s.id));
    // Every main step is there, in order; an include step stands for the included steps, ids "<step>/<included step>".
    const back = [...new Set(j.steps.map((s) => s.id.split("/")[0]))];
    assert.deepEqual(back, main, j.id);
    for (const s of j.steps) if (s.id.includes("/")) assert.ok(included.has(s.id.split("/")[0]), s.id);
    if (!included.size) assert.deepEqual(j.steps.map((s) => s.id), main, j.id);
  }
  const park1 = doc.journeys.find((j) => j.id === "uc-park-01");
  assert.deepEqual(park1.steps.filter((s) => s.id.startsWith("pay/")).map((s) => s.id), ["pay/review", "pay/charge"]);
  // Defaults are filled: actor, surface, screen; a step that ends elsewhere ends on that screen with a screen beat.
  const zone = park1.steps.find((s) => s.id === "zone");
  assert.equal(zone.surface, "app");
  assert.equal(zone.screen, "Zone map");
  assert.deepEqual(zone.beats.at(-1), { screen: "Session setup" });
  assert.ok(doc.actors[zone.actor], "the step's actor is in actors");
  // Surfaces get a viewport (the explorer's default) so steps have a frame; screens a status.
  assert.deepEqual(doc.surfaces.app.viewport, { width: 390, height: 844 });
  assert.equal(doc.screens["Zone map"].status, "missing");
  // ends.screenState is kept for the screen beat's moment.
  const park3 = doc.journeys.find((j) => j.id === "uc-park-03");
  assert.deepEqual(park3.steps.find((s) => s.id === "confirm").ends, { screen: "Session", screenState: "ended" });
});

test("legacyDoc runs through planJourney and toPlaywrightSpec unchanged", () => {
  const doc = legacyDoc(project, useCases);
  for (const j of doc.journeys) {
    const plan = planJourney(doc, j.id);
    assert.equal(plan.steps.length, j.steps.length);
    const spec = toPlaywrightSpec(plan);
    assert.match(spec, new RegExp(`test(\\.fixme)?\\(${JSON.stringify(`${j.id}: ${j.title}`).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  }
});

test("check plan: the message carries the use case, step id and screen state; planStates loads each reached state once", () => {
  const p = {
    project: { name: "Lists" }, surfaces: { phone: { label: "Phone" } },
    screens: { List: { surface: "phone", preview: "list.html", states: { empty: { label: "Empty", default: true }, full: { label: "Full" }, offline: { label: "Offline" }, never: { label: "Never" } } } },
  };
  const ucs = [{ id: "uc-lists-01", title: "Fill a list", steps: [
    { id: "open", action: "Open the list.", screen: "List" },
    { id: "add", action: "Add a task.", screen: "List", ends: { screen: "List", screenState: "full" } },
    { id: "again", action: "Look again.", screen: "List", screenState: "full" }],
  extensions: [{ id: "off", at: "add", when: "No connection.", steps: [{ id: "o1", action: "Try.", screen: "List", screenState: "offline" }], end: { outcome: "failure", text: "Not added." } }] }];
  const doc = legacyDoc(p, ucs);
  const plan = planCheck(doc);
  assert.deepEqual(plan.map((x) => x.step), [1, 2, 3]);
  const m = plan[2].moments[0].message;
  assert.equal(m.useCase, "uc-lists-01");
  assert.equal(m.stepId, "again");
  assert.equal(m.screenState, "full");
  assert.equal(plan[1].moments.at(-1).message.screenState, "full", "where the step ends");
  const reached = reachedStates(p, ucs);
  assert.deepEqual(reached.map((r) => `${r.screen}:${r.state}`).sort(), ["List:empty", "List:full", "List:offline"]);
  const states = planStates(doc, reached);
  assert.deepEqual(states.map((s) => s.shotName).sort(), ["List-empty-phone.png", "List-full-phone.png", "List-offline-phone.png"]);
  assert.equal(states[0].moments.length, 1);
  assert.equal(states.find((s) => s.step === "List:offline").moments[0].message.screenState, "offline");
});

test("results: a Playwright report names use cases by id", async () => {
  const doc = legacyDoc(project, useCases);
  const base = await mkdtemp(join(tmpdir(), "jp-legacy-"));
  const result = { status: "passed", duration: 10, startTime: "2026-12-10T00:00:00.000Z", steps: [{ title: "1. Driver: Open the app." }], attachments: [] };
  const report = { suites: [{ title: "f", specs: [{ title: "uc-park-03: End a session early", tests: [{ results: [result] }] }], suites: [] }] };
  const { run, unmatched } = await ingestPlaywright(report, doc, { base });
  assert.deepEqual(Object.keys(run.journeys), ["uc-park-03"]);
  assert.deepEqual(unmatched, []);
});

test("comments: one file, anchored to a use case and a step id (main or extension) or none", async () => {
  const c = cleanComment({ useCase: "uc-park-02", step: "no1", text: "Say when it ends", journey: undefined });
  assert.equal(c.useCase, "uc-park-02");
  assert.equal(c.step, "no1");
  assert.equal(c.journey, undefined);
  assert.equal(c.version, undefined);
  assert.equal(cleanComment({ useCase: "uc-park-02", text: "Whole use case" }).step, null);
  assert.throws(() => cleanComment({ text: "x" }), /use case/);
  const dir = await mkdtemp(join(tmpdir(), "jp-comments-"));
  assert.equal(reviewFile(dir), join(dir, "review", "comments.json"));
  assert.deepEqual(await loadReview(dir), { comments: [] });
  await saveReview(dir, applyReview({ comments: [] }, { op: "add", comment: { useCase: "uc-park-02", step: "no1", text: "Hi" } }));
  const saved = JSON.parse(await readFile(join(dir, "review", "comments.json"), "utf8"));
  assert.deepEqual(Object.keys(saved), ["comments"]);
  assert.equal((await loadReview(dir)).comments[0].step, "no1");
});
