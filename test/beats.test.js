import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, checkBeats } from "../src/beats.js";

test("timeline folds beats into state over time", () => {
  const tl = compile([{ hold: 100 }, { type: "abcd", ms: 10 }, { state: { tab: "done" } }, { tween: "p", from: 0, to: 1, ms: 100 }], { tab: "todo" });
  assert.equal(tl.total, 100 + 40 + 0 + 100);
  assert.deepEqual(tl.at(50).state, { tab: "todo" });
  assert.equal(tl.at(120).state.draft, "ab");
  assert.equal(tl.at(120).key, "b");
  assert.equal(tl.at(140).state.tab, "done");
  assert.equal(tl.at(190).state.p, 0.5);
  assert.equal(tl.at(10_000).state.p, 1);
});

test("base state is not mutated and nested state merges", () => {
  const base = { a: { x: 1 } };
  const tl = compile([{ state: { a: { y: 2 } } }], base);
  assert.deepEqual(tl.at(0).state, { a: { x: 1, y: 2 } });
  assert.deepEqual(base, { a: { x: 1 } });
});

test("tap and keyboard progress", () => {
  const tl = compile([{ tap: "save" }, { keyboard: true }]);
  assert.equal(tl.at(180).tap.target, "save");
  assert.equal(tl.at(180).tap.p, 0.5);
  assert.equal(tl.at(360 + 140).keyboard, 0.5);
  assert.equal(tl.at(360 + 140).tap, null);
  assert.equal(tl.at(360 + 140).beat, 1);
});

test("stream reveals text into a key path", () => {
  const tl = compile([{ stream: "c.answer", text: "hello", ms: 10 }]);
  assert.equal(tl.at(30).state.c.answer, "hel");
});

test("checkBeats rejects bad beats", () => {
  assert.deepEqual(checkBeats([{ hold: 1 }, { tap: "x" }]), []);
  assert.equal(checkBeats([{ hold: 1, tap: "x" }, { jump: 1 }, { tween: "p" }]).length, 3);
});
