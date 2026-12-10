// Scenarios and the object walk (spec: "Scenarios").
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES, readFixture, readGolden } from "./helpers/golden.js";
import { createModel } from "../src/product/model.js";
import { scenarios, walk, mainSteps } from "../src/product/scenarios.js";
import { productExtensionsFor } from "../src/product/reach.js";

const ids = (s) => s.steps.filter((x) => !x._set).map((x) => x.id);
const byId = (u) => Object.fromEntries(scenarios(u).map((s) => [s.id, s]));

test("scenarios match the golden files", async () => {
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const m = createModel(project, useCases);
    const g = await readGolden(n, { raw: true });
    for (const u of m.ucs.values())
      assert.deepEqual(scenarios(u, { productExtensions: productExtensionsFor(m, u, { raw: true }) }).map((s) => [s.id, ids(s)]),
        g.useCases[u.id].scenarios.map(([id, xs]) => [id, xs.filter((x) => x !== null)]), `${n} ${u.id}`);
  }
});

test("rejoin next, retry, a step id, and mode after", () => {
  const m = createModel({}, [{ id: "uc-a-01", steps: [{ action: "1" }, { action: "2" }, { action: "3" }], extensions: [
    { id: "a", at: "s2", steps: [{ action: "a" }], end: { rejoin: "next" } },
    { id: "b", at: "s2", steps: [{ action: "b" }], end: { rejoin: "retry" } },
    { id: "c", at: "s3", steps: [{ action: "c" }], end: { rejoin: "s1" } },
    { id: "d", at: "s2", mode: "after", steps: [{ action: "d" }], end: { outcome: "failure" } },
  ] }]);
  const sc = byId(m.ucs.get("uc-a-01"));
  assert.deepEqual(ids(sc.a), ["s1", "a.1", "s3"]);
  assert.deepEqual(ids(sc.b), ["s1", "b.1", "s2", "s3"]);
  assert.deepEqual(ids(sc.c), ["s1", "s2", "c.1", "s1", "s2", "s3"]);
  assert.deepEqual(ids(sc.d), ["s1", "s2", "d.1"]);
});

test("walk follows transitions and warns on a disagreeing from", () => {
  const m = createModel({}, [{ id: "uc-a-01", start: { objects: { list: "private" } }, steps: [
    { id: "share", action: "Share.", transitions: [{ object: "list", from: "private", to: "shared" }] },
    { id: "arch", action: "Archive.", transitions: [{ object: "list", from: "private", to: "archived" }] },
  ] }]);
  const u = m.ucs.get("uc-a-01");
  const seen = [];
  const end = walk(m, u, mainSteps(u), (st, inst, f, to) => seen.push(`${st.id}:${inst}:${f}>${to}`));
  assert.deepEqual(end, { list: "archived" });
  assert.deepEqual(seen, ["share:list:private>shared", "arch:list:private>archived"]);
  assert.deepEqual(m.warnings, ["uc-a-01 arch: list is shared, step says from private"]);
});

test("scenarios survive cycles and missing targets", () => {
  const m = createModel({}, [
    { id: "uc-a-01", steps: [{ action: "1" }], extensions: [
      { id: "x", at: "nope", steps: [{ action: "x" }], end: { rejoin: "next" } },
      { id: "y", at: "s1", steps: [{ action: "y" }], end: { rejoin: "y.1" } },
    ] },
    { id: "uc-self", steps: [{ include: "uc-self" }, { action: "2", transitions: [{ object: "o", to: "a" }] }] },
  ]);
  assert.doesNotThrow(() => scenarios(m.ucs.get("uc-a-01")));
  const self = m.ucs.get("uc-self");
  assert.doesNotThrow(() => walk(m, self, mainSteps(self)));
});

// ---- Task 7: cases the reference script lacked

test("a list at gives one scenario per member", () => {
  const m = createModel({}, [{ id: "uc-a-01", steps: [{ action: "1" }, { action: "2" }, { action: "3" }],
    extensions: [{ id: "x", at: ["s1", "s3"], steps: [{ action: "x" }], end: { rejoin: "next" } }] }]);
  const sc = byId(m.ucs.get("uc-a-01"));
  assert.deepEqual(Object.keys(sc), ["main", "x@s1", "x@s3"]);
  assert.deepEqual(ids(sc["x@s1"]), ["x.1", "s2", "s3"]);
  assert.deepEqual(ids(sc["x@s3"]), ["s1", "s2", "x.1"]);
});

test("a nested extension's scenario includes its parent's path", () => {
  const m = createModel({}, [{ id: "uc-a-01", steps: [{ action: "1" }, { action: "2" }], extensions: [
    { id: "a", at: "s2", steps: [{ action: "a1" }, { action: "a2" }], end: { outcome: "failure" } },
    { id: "b", at: "a.2", steps: [{ action: "b" }], end: { rejoin: "next" } }] }]);
  assert.deepEqual(ids(byId(m.ucs.get("uc-a-01")).b), ["s1", "a.1", "b.1"]);
});

test("a product-wide extension makes one scenario in each use case it applies to", () => {
  const crash = { id: "crash", at: "*", steps: [{ id: "c1", actor: "system", response: "Restart." }], end: { rejoin: "resume" } };
  const m = createModel({ extensions: [crash] }, [{ id: "uc-a-01", steps: [{ action: "1" }, { action: "2" }] }]);
  const s = scenarios(m.ucs.get("uc-a-01"), { productExtensions: [crash] }).find((x) => x.id === "*crash");
  assert.deepEqual(ids(s), ["c1", "s2"]);
});

test("include from/to plays only that part of the sub-function", () => {
  const m = createModel({}, [
    { id: "uc-sub", level: "subfunction", steps: [
      { id: "a", action: "a", transitions: [{ object: "pay", to: "started" }] },
      { id: "b", action: "b", transitions: [{ object: "pay", from: "started", to: "charged" }] },
      { id: "c", action: "c", transitions: [{ object: "pay", from: "charged", to: "refunded" }] }] },
    { id: "uc-a-01", steps: [{ id: "s1", include: "uc-sub", from: "a", to: "b" }] }]);
  const u = m.ucs.get("uc-a-01");
  assert.deepEqual(walk(m, u, mainSteps(u)), { pay: "charged" });
});
