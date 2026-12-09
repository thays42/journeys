import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, checkBeats, verbOf, labelOf, duration, beatScreens, screenAtBeats } from "../src/beats.js";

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

test("screen beat: the fold exposes the current screen, falling back to the step's", () => {
  const beats = [{ hold: 100 }, { tap: "save" }, { screen: "List" }, { tween: "flash", from: 1, to: 0, ms: 100 }];
  const tl = compile(beats, { sheet: 1 }, "Add");
  assert.equal(tl.total, 100 + 360 + 0 + 100);
  assert.equal(tl.at(0).screen, "Add");
  assert.equal(tl.at(459).screen, "Add");
  assert.equal(tl.at(460).screen, "List");
  assert.equal(tl.at(10_000).screen, "List");
  assert.deepEqual(tl.at(10_000).state, { sheet: 1, flash: 0 });   // without "state", the state carries over
  assert.deepEqual(tl.screens, ["Add", "List"]);
  assert.equal(compile([{ hold: 100 }], {}, "Add").at(50).screen, "Add");
  assert.equal(compile([{ hold: 100 }]).at(50).screen, null);
  assert.equal(compile([{ screen: "List" }]).at(0).screen, "List");
});

test("screen beat with state starts the new screen from that state", () => {
  const base = { sheet: 1, draft: "Dune" };
  const tl = compile([{ hold: 100 }, { screen: "List", state: { added: "Dune" } }, { state: { flash: 1 } }], base, "Add");
  assert.deepEqual(tl.at(50).state, { sheet: 1, draft: "Dune" });
  assert.deepEqual(tl.at(100).state, { added: "Dune", flash: 1 });
  assert.deepEqual(base, { sheet: 1, draft: "Dune" });
});

test("screen beat: verb, label, duration, checks and helpers", () => {
  assert.equal(verbOf({ screen: "List" }), "screen");
  assert.equal(verbOf({ screen: "List", state: {} }), "screen");
  assert.equal(verbOf({ screen: "List", tap: "x" }), null);
  assert.equal(duration({ screen: "List" }), 0);
  assert.equal(labelOf({ screen: "List" }), "go to List");
  assert.deepEqual(checkBeats([{ screen: "List" }, { screen: "List", state: { a: 1 }, label: "back to the list" }]), []);
  assert.equal(checkBeats([{ screen: "" }, { screen: 3 }, { screen: "List", state: 1 }, { screen: "List", hold: 100 }]).length, 4);
  const beats = [{ tap: "a" }, { screen: "Add" }, { tap: "b" }, { screen: "List" }, { screen: "Add" }];
  assert.deepEqual(beatScreens(beats), ["Add", "List", "Add"]);
  assert.deepEqual(screenAtBeats(beats, "List"), ["List", "Add", "Add", "List", "Add"]);
  assert.deepEqual(screenAtBeats([{ tap: "a" }]), [null]);
});
