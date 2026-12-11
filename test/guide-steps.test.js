// The in-app guide reads the model: each step is done when the model shows it, and the first step not done is next.
import { test } from "node:test";
import assert from "node:assert/strict";
import { guideSteps } from "../src/app/guide-steps.js";

const empty = () => ({ project: {}, useCases: [], derived: { useCases: {} }, requests: [], drafts: [] });
const ids = (steps, f) => steps.filter(f).map((s) => s.id);

test("an empty model: nothing is done, and the first step is next", () => {
  const steps = guideSteps(empty());
  assert.deepEqual(ids(steps, (s) => s.done), []);
  assert.deepEqual(ids(steps, (s) => s.next), ["persona"]);
  assert.equal(steps[0].href, "#/use-cases");
  for (const s of steps) { assert.ok(s.title && s.why && s.how && s.href, s.id); }
});

test("each step is done when the model shows it", () => {
  const d = empty();
  d.project = { personas: { maya: {} }, goals: { keep: { title: "Keep", personas: ["maya"] } } };
  d.useCases = [{ id: "uc-keep-01", title: "Save a book", goal: "keep", steps: [{ action: "a" }, { action: "b" }] }];
  let steps = guideSteps(d);
  assert.deepEqual(ids(steps, (s) => s.done), ["persona", "goal", "use-case"]);
  assert.deepEqual(ids(steps, (s) => s.next), ["extension"]);
  assert.equal(steps.find((s) => s.id === "extension").href, "#/uc/uc-keep-01/definition");

  d.useCases[0].extensions = [{ id: "x", at: "s1", when: "w", steps: [{ action: "c" }], end: { rejoin: "next" } }];
  d.project.screens = { List: { preview: "list.html" } };
  d.useCases[0].steps[0].screen = "List";
  d.project.objects = { book: { states: { saved: {} } } };
  d.useCases[0].steps[1].transitions = [{ object: "book", from: "none", to: "saved" }];
  d.useCases[0].steps[1].inputs = ["title"];
  d.project.conditions = { offline: { everywhere: true } };
  d.derived.useCases["uc-keep-01"] = { candidates: [{ key: "input:title@s2", status: "open" }] };
  steps = guideSteps(d);
  assert.deepEqual(ids(steps, (s) => s.done), ["persona", "goal", "use-case", "extension", "screen", "details", "object", "condition", "preview"]);
  assert.deepEqual(ids(steps, (s) => s.next), ["decide"]);
  assert.equal(steps.find((s) => s.id === "decide").href, "#/coverage");

  d.useCases[0].decisions = { "input:title@s2": { decision: "not-applicable", reason: "r" } };
  d.derived.useCases["uc-keep-01"].candidates[0].status = "not-applicable";
  d.project.rules = { r: { text: "t" } };
  d.requests = [{ id: "r1" }];
  steps = guideSteps(d);
  assert.deepEqual(ids(steps, (s) => !s.done), []);
  assert.deepEqual(ids(steps, (s) => s.next), []);
});

test("a question answered by an extension counts as decided", () => {
  const d = empty();
  d.useCases = [{ id: "u", title: "U", steps: [{ action: "a" }], extensions: [{ id: "x", at: "s1", when: "w", steps: [{ action: "c" }], end: { rejoin: "next" } }] }];
  d.derived.useCases.u = { candidates: [{ key: "input:t@s1", status: "handled" }] };
  assert.equal(guideSteps(d).find((s) => s.id === "decide").done, true);
});

test("the rule step links to where a rule is made, and the preview step to a screen without one", () => {
  const d = empty();
  d.project = { screens: { List: { preview: "l.html" }, "Add book": {} } };
  const by = Object.fromEntries(guideSteps(d).map((s) => [s.id, s]));
  assert.equal(by.rule.href, "#/coverage");
  assert.equal(by.preview.href, "#/screen/Add%20book");
});
