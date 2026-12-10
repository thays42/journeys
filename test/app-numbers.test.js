// Display numbers of steps and extensions (src/app/numbers.js): derived from position, never stored.
import { test } from "node:test";
import assert from "node:assert/strict";
import { numbers } from "../src/app/numbers.js";

test("main steps, extensions per step, their steps, nested ones, ranges, lists and *", () => {
  const uc = {
    steps: [{ id: "open" }, { id: "pick" }, { action: "no id" }, { id: "done" }],
    extensions: [
      { id: "nested", at: "off.1", steps: [{ id: "n1" }] },
      { id: "off", at: "open", steps: [{ action: "x" }, { id: "o2" }] },
      { id: "busy", at: "open", steps: [] },
      { id: "late", at: "s3", steps: [{ id: "l1" }] },
      { id: "any", at: "*", steps: [{ id: "c1" }] },
      { id: "span", at: "pick..done", steps: [] },
      { id: "some", at: ["open", "done"], steps: [] },
    ],
  };
  const n = numbers(uc);
  assert.deepEqual([...n.step.entries()].slice(0, 4), [["open", "1"], ["pick", "2"], ["s3", "3"], ["done", "4"]]);
  assert.equal(n.ext.get("off"), "1a");
  assert.equal(n.ext.get("busy"), "1b");
  assert.equal(n.step.get("off.1"), "1a.1");
  assert.equal(n.step.get("o2"), "1a.2");
  assert.equal(n.ext.get("nested"), "1a.1a");
  assert.equal(n.step.get("n1"), "1a.1a.1");
  assert.equal(n.ext.get("late"), "3a");
  assert.equal(n.ext.get("any"), "*a");
  assert.equal(n.ext.get("span"), "2-4a");
  assert.equal(n.ext.get("some"), "1,4a");
  // Reading order: the band first, then by step, nested ones right after their parent.
  assert.deepEqual(n.order, ["any", "span", "some", "off", "nested", "busy", "late"]);
});
