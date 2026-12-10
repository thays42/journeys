// The draft op engine: paths, apply, stale reasons, inverses (spec: "Drafts").
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { parsePath, getAt, withIds, checkOp, applyOp, applyOps } from "../src/product/ops.js";

const F = "use-cases/uc-a-01.json";
const uc = () => ({
  id: "uc-a-01",
  title: "Share",
  personas: ["sam"],
  steps: [
    { id: "open", action: "Open the list.", screen: "List" },
    { id: "pick", action: "Pick Alex." },
    { id: "accept", action: "Alex accepts." },
  ],
  extensions: [{ id: "offline", at: "open", when: "No connection.", steps: [{ id: "offline.1", action: "Tap." }] }],
});
const project = () => ({ title: "Todo", screens: { List: { states: { a: { label: "A" } } }, "Share sheet": { states: {} } } });
const files = () => ({ "project.json": project(), [F]: uc() });
const hash = (doc) => createHash("sha256").update(JSON.stringify(doc)).digest("hex");

test("parsePath unescapes segments", () => {
  assert.deepEqual(parsePath("/screens/Share sheet/states/a~1b"), ["screens", "Share sheet", "states", "a/b"]);
  assert.deepEqual(parsePath("/a~0b"), ["a~b"]);
  assert.deepEqual(parsePath(""), []);
});

test("getAt selects array elements by id, strings by value, and never reads -", () => {
  const d = uc();
  assert.equal(getAt(d, parsePath("/steps/@pick/action")).value, "Pick Alex.");
  assert.equal(getAt(d, parsePath("/personas/@sam")).value, "sam");
  assert.equal(getAt(d, parsePath("/steps/-")).found, false);
  assert.equal(getAt(d, parsePath("/steps/0")).found, false);
  assert.equal(getAt(d, parsePath("/steps/@gone")).found, false);
});

test("replace changes only the field; a wrong base is stale", () => {
  const fs = files();
  const op = { op: "replace", file: F, path: "/steps/@open/action", base: "Open the list.", value: "Open it." };
  assert.equal(checkOp(fs, op), null);
  const { files: out } = applyOp(fs, op);
  const want = uc();
  want.steps[0].action = "Open it.";
  assert.deepEqual(out[F], want);
  assert.equal(out["project.json"], fs["project.json"]);
  assert.deepEqual(fs, files(), "input untouched");
  assert.equal(checkOp(fs, { ...op, base: "Something else" }), "/steps/@open/action changed in use-cases/uc-a-01.json");
});

test("add appends; a second add of the same id is stale", () => {
  const op = { op: "add", file: F, path: "/extensions/-", value: { id: "x", at: "pick", when: "W", steps: [] } };
  const { files: out } = applyOp(files(), op);
  assert.deepEqual(out[F].extensions.map((e) => e.id), ["offline", "x"]);
  assert.equal(checkOp(out, op), "x already exists in /extensions of use-cases/uc-a-01.json");
  const key = { op: "add", file: "project.json", path: "/screens/List", value: {} };
  assert.equal(checkOp(files(), key), "List already exists in /screens of project.json");
});

test("missing targets, files and unknown ops", () => {
  assert.equal(checkOp(files(), { op: "replace", file: F, path: "/steps/@gone/action", value: 1 }), "/steps/@gone/action is missing in use-cases/uc-a-01.json");
  assert.equal(checkOp(files(), { op: "remove", file: "use-cases/uc-z.json", path: "/title" }), "use-cases/uc-z.json is missing");
  assert.equal(checkOp(files(), { op: "create-file", file: F, value: {} }), "use-cases/uc-a-01.json already exists");
  assert.equal(checkOp(files(), { op: "frob", file: F }), "unknown op frob");
  assert.throws(() => applyOp(files(), { op: "frob", file: F }), /unknown op frob/);
});

test("insert lands after its anchor; move reorders", () => {
  const ins = { op: "insert", file: F, path: "/steps", after: "pick", value: { id: "check", action: "Check." } };
  let out = applyOp(files(), ins).files;
  assert.deepEqual(out[F].steps.map((s) => s.id), ["open", "pick", "check", "accept"]);
  out = applyOp(files(), { ...ins, after: null }).files;
  assert.deepEqual(out[F].steps.map((s) => s.id), ["check", "open", "pick", "accept"]);
  assert.equal(checkOp(files(), { ...ins, value: { id: "pick" } }), "pick already exists in /steps of use-cases/uc-a-01.json");
  out = applyOp(files(), { op: "move", file: F, path: "/steps/@accept", after: "open" }).files;
  assert.deepEqual(out[F].steps.map((s) => s.id), ["open", "accept", "pick"]);
});

test("every op's inverse restores the original", () => {
  const doc = uc();
  const ops = [
    { op: "replace", file: F, path: "/steps/@open/action", base: "Open the list.", value: "Open it." },
    { op: "add", file: F, path: "/extensions/-", value: { id: "x", at: "pick", steps: [] } },
    { op: "add", file: F, path: "/personas/-", value: "alex" },
    { op: "add", file: F, path: "/steps/@pick/views", value: [] },
    { op: "add", file: F, path: "/steps/@open/views", value: [] },
    { op: "remove", file: F, path: "/steps/@pick", base: doc.steps[1] },
    { op: "remove", file: F, path: "/steps/@open", base: doc.steps[0] },
    { op: "remove", file: F, path: "/steps/@open/screen", base: "List" },
    { op: "insert", file: F, path: "/steps", after: "open", value: { id: "n", action: "N." } },
    { op: "move", file: F, path: "/steps/@pick", after: "accept" },
    { op: "move", file: F, path: "/steps/@accept", after: null },
    { op: "create-file", file: "use-cases/uc-b-01.json", value: { id: "uc-b-01", title: "B", steps: [{ id: "s1", action: "Go." }] } },
    { op: "delete-file", file: F, base: hash(doc) },
  ];
  const kinds = new Set(ops.map((o) => o.op));
  assert.equal(kinds.size, 7);
  for (const op of ops) {
    const start = files();
    const { files: out, inverse } = applyOp(start, op);
    assert.notDeepEqual(out, start, `${op.op} ${op.path || op.file} changes something`);
    assert.equal(checkOp(out, inverse), null, `inverse of ${op.op} ${op.path || op.file} applies`);
    assert.deepEqual(applyOp(out, inverse).files, files(), `inverse of ${op.op} ${op.path || op.file}`);
  }
});

test("an id-less object appended to an array is undone by remove-last", () => {
  const op = { op: "add", file: F, path: "/steps/@pick/views/-", value: { viewer: "alex" } };
  const start = files();
  start[F].steps[1].views = [{ viewer: "bo" }];
  const { files: out, inverse } = applyOp(start, op);
  assert.equal(inverse.op, "remove-last");
  assert.deepEqual(applyOp(out, inverse).files, start);
  const later = applyOp(out, { op: "add", file: F, path: "/steps/@pick/views/-", value: { viewer: "cy" } }).files;
  assert.equal(checkOp(later, inverse), "/steps/@pick/views changed in use-cases/uc-a-01.json");
});

test("a ref that is gone makes the op stale", () => {
  const op = { op: "replace", file: F, path: "/title", value: "T", refs: ["#/steps/@gone"] };
  assert.equal(checkOp(files(), op), "ref #/steps/@gone is missing");
  assert.equal(checkOp(files(), { ...op, refs: ["#/steps/@open", "project.json#/screens/List"] }), null);
  assert.equal(checkOp(files(), { ...op, refs: ["project.json#/screens/Nope"] }), "ref project.json#/screens/Nope is missing");
});

test("ids are written on first save", () => {
  const bare = {
    id: "uc-a-01",
    title: "Share",
    steps: [{ action: "One." }, { action: "Two." }, { id: "keep", action: "Three." }],
    extensions: [{ id: "e", at: "s1", steps: [{ action: "E1." }, { action: "E2." }] }],
  };
  const fs = { [F]: bare };
  const { files: out } = applyOp(fs, { op: "replace", file: F, path: "/steps/@s2/action", base: "Two.", value: "Second." });
  assert.deepEqual(out[F].steps.map((s) => [s.id, s.action]), [["s1", "One."], ["s2", "Second."], ["keep", "Three."]]);
  assert.deepEqual(out[F].extensions[0].steps.map((s) => s.id), ["e.1", "e.2"]);
  assert.equal(bare.steps[0].id, undefined, "input untouched");
  assert.deepEqual(withIds("project.json", { steps: [{}] }), { steps: [{}] });
  assert.equal(withIds(F, bare).steps[1].id, "s2");
});

test("delete-file checks the hash of the doc", () => {
  assert.equal(checkOp(files(), { op: "delete-file", file: F, base: "0".repeat(64) }), "use-cases/uc-a-01.json changed");
  const { files: out } = applyOp(files(), { op: "delete-file", file: F, base: hash(uc()) });
  assert.equal(F in out, false);
});

test("applyOps is all or nothing, inverses last op first", () => {
  const fs = files();
  const ok = [
    { op: "replace", file: F, path: "/title", base: "Share", value: "S" },
    { op: "add", file: F, path: "/extensions/-", value: { id: "x", at: "pick", steps: [] } },
  ];
  const r = applyOps(fs, ok);
  assert.equal(r.files[F].title, "S");
  assert.deepEqual(r.inverses.map((i) => i.op), ["remove", "replace"]);
  assert.deepEqual(applyOps(r.files, r.inverses).files, files());
  const bad = [ok[0], { op: "replace", file: F, path: "/steps/@gone/action", value: "x" }];
  assert.throws(() => applyOps(fs, bad), /\/steps\/@gone\/action is missing in use-cases\/uc-a-01\.json/);
  assert.deepEqual(fs, files());
  // a later op sees an earlier op's result
  const chain = [
    { op: "add", file: F, path: "/extensions/-", value: { id: "x", at: "pick", steps: [] } },
    { op: "replace", file: F, path: "/extensions/@x/at", base: "pick", value: "open", refs: ["#/extensions/@x"] },
  ];
  assert.equal(applyOps(fs, chain).files[F].extensions[1].at, "open");
});

test("steps an op adds get their default ids, and the inverse's base matches the file as saved", () => {
  const F = "use-cases/uc-z.json";
  const files = { [F]: { id: "uc-z", steps: [{ id: "a", action: "A." }], extensions: [] } };
  const ext = { id: "x", at: "a", steps: [{ action: "X." }] };
  const r = applyOp(files, { op: "add", file: F, path: "/extensions/-", value: ext });
  assert.deepEqual(r.files[F].extensions[0].steps, [{ id: "x.1", action: "X." }]);
  assert.deepEqual(r.inverse, { op: "remove", file: F, path: "/extensions/@x", base: { id: "x", at: "a", steps: [{ id: "x.1", action: "X." }] } });
  assert.equal(ext.steps[0].id, undefined, "the op's value is not mutated");
  assert.equal(checkOp(r.files, r.inverse), null);
});
