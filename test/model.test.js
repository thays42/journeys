import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { validate, buildModel } from "../src/model.js";
import { locate, load } from "../src/store.js";

const TODO = fileURLToPath(new URL("../examples/todo", import.meta.url));
const loaded = (await load(await locate(TODO))).doc;
const todo = () => structuredClone(loaded);

test("todo example validates", () => {
  const { errors } = validate(todo());
  assert.deepEqual(errors, []);
});

test("gaps are derived from missing screens", () => {
  const m = buildModel(todo());
  assert.equal(m.byId["j-tasks-03"].gaps, 1);
  assert.equal(m.byId["j-tasks-01"].gaps, 0);
  assert.equal(m.byId["j-tasks-01"].walkable, true);
  assert.equal(m.byId["j-reminders-01"].walkable, false); // Notification has no preview
});

test("voice-style surfaces render in their frame", () => {
  const m = buildModel(todo());
  const s = m.byId["j-reminders-01"].steps[1];
  assert.deepEqual(s.frames, ["phone"]);
  assert.deepEqual(m.frames, ["phone", "desk"]);
});

test("screens to build are ranked by journey frequency", () => {
  const m = buildModel(todo());
  assert.deepEqual(m.toBuild.map((t) => t.name), ["Overdue review", "Date picker", "Share sheet"]);
  assert.equal(m.toBuild[0].steps, 2);
});

test("bad references are errors", () => {
  const d = todo();
  d.journeys[0].steps[0].screen = "Nope";
  d.journeys[0].steps[1].actor = "ghost";
  d.journeys[1].id = d.journeys[0].id;
  d.journeys[2].group = "other";
  const { errors } = validate(d);
  assert.equal(errors.length, 4, errors.join("\n"));
});

test("unstated surface is a warning, not an error", () => {
  const { errors, warnings } = validate(todo());
  assert.equal(errors.length, 0);
  assert.ok(warnings.some((w) => w.includes("j-reminders-02") && w.includes("not stated")));
});
