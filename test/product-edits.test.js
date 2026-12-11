// Direct edits: conflict checks, reference-safe removal, decisions, undo (spec: "What the owner edits directly").
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEdit, decide, decideMany, review, undoEntry } from "../src/product/edits.js";

const A = "use-cases/uc-a-01.json";
const B = "use-cases/uc-b-01.json";
const project = () => ({
  $schema: "../schema.json",
  title: "Todo",
  personas: { sam: { label: "Sam" } },
  screens: { List: { states: { empty: { label: "Empty" } } }, Settings: { states: {} } },
});
const ucA = () => ({
  id: "uc-a-01",
  title: "Share",
  personas: ["sam"],
  steps: [
    { id: "open", actor: "sam", action: "Open the list.", screen: "List" },
    { id: "pick", actor: "sam", action: "Pick Alex." },
  ],
});
const ucB = () => ({ id: "uc-b-01", title: "Archive", personas: ["sam"], steps: [{ actor: "sam", action: "Archive it." }] });
const files = () => ({ "project.json": project(), [A]: ucA(), [B]: ucB() });

test("an edit applies and its entry carries the inverse", () => {
  const fs = files();
  const op = { op: "replace", file: A, path: "/steps/@open/action", base: "Open the list.", value: "Open it." };
  const r = applyEdit(fs, op);
  assert.equal(r.ok, true);
  assert.equal(r.files[A].steps[0].action, "Open it.");
  assert.deepEqual(fs, files(), "input untouched");
  assert.equal(r.entry.type, "edit");
  assert.equal(r.entry.file, A);
  assert.deepEqual(r.entry.op, op);
  assert.deepEqual(r.entry.inverse, { op: "replace", file: A, path: "/steps/@open/action", base: "Open it.", value: "Open the list." });
});

test("an edit with a stale base is a conflict carrying the value on disk", () => {
  const r = applyEdit(files(), { op: "replace", file: A, path: "/steps/@open/action", base: "Open the old list.", value: "Open it." });
  assert.equal(r.ok, false);
  assert.deepEqual(r.conflict, { path: "/steps/@open/action", current: "Open the list." });
  const gone = applyEdit(files(), { op: "replace", file: A, path: "/steps/@gone/action", base: "x", value: "y" });
  assert.equal(gone.ok, false);
  assert.equal(gone.conflict.path, "/steps/@gone/action");
  assert.equal(gone.conflict.current, undefined);
});

test("an edit of a file without step ids writes the default ids", () => {
  const r = applyEdit(files(), { op: "replace", file: B, path: "/steps/@s1/action", base: "Archive it.", value: "Archive the list." });
  assert.equal(r.ok, true);
  assert.deepEqual(r.files[B].steps, [{ id: "s1", actor: "sam", action: "Archive the list." }]);
});

test("removing a screen a step uses is refused with what it would break", () => {
  const r = applyEdit(files(), { op: "remove", file: "project.json", path: "/screens/List" });
  assert.equal(r.ok, false);
  assert.ok(r.refused.some((e) => /uc-a-01 open: screen List not declared/.test(e)), r.refused.join("; "));
});

test("removing an unused screen is ok", () => {
  const r = applyEdit(files(), { op: "remove", file: "project.json", path: "/screens/Settings" });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.files["project.json"].screens), ["List"]);
  assert.equal(r.entry.inverse.op, "add");
});

test("delete-file and remove-last are not direct edits; other stale reasons are errors", () => {
  for (const op of ["delete-file", "remove-last"]) {
    const r = applyEdit(files(), { op, file: A, path: "/steps" });
    assert.equal(r.ok, false);
    assert.match(r.error, new RegExp(op));
  }
  const dup = applyEdit(files(), { op: "add", file: "project.json", path: "/screens/List", value: {} });
  assert.equal(dup.ok, false);
  assert.equal(dup.error, "List already exists in /screens of project.json");
});

test("decide adds a decision, then replaces it, and Reopen removes it", () => {
  const key = "permission:owner@pick";
  const a = decide(files(), { useCase: "uc-a-01", key, decision: "not-applicable", reason: "Only owners share." });
  assert.equal(a.ok, true);
  assert.deepEqual(a.files[A].decisions, { [key]: { decision: "not-applicable", reason: "Only owners share.", by: "owner" } });
  assert.equal(a.entry.op.op, "add");

  const b = decide(a.files, { useCase: "uc-a-01", key, decision: "elsewhere", useCaseElsewhere: "uc-b-01" });
  assert.equal(b.ok, true);
  assert.deepEqual(b.files[A].decisions[key], { decision: "elsewhere", useCase: "uc-b-01", by: "owner" });
  assert.equal(b.entry.op.op, "replace");

  const c = decide(b.files, { useCase: "uc-a-01", key, decision: null });
  assert.equal(c.ok, true);
  assert.deepEqual(c.files[A].decisions, {});
  assert.equal(c.entry.op.op, "remove");
});

test("decide on a screen question writes project.json", () => {
  const r = decide(files(), { key: "screen:List:empty", decision: "open", reason: "Not yet." });
  assert.equal(r.ok, true);
  assert.deepEqual(r.files["project.json"].decisions, { "screen:List:empty": { decision: "open", reason: "Not yet.", by: "owner" } });
});

test("decide elsewhere to an unknown use case is refused", () => {
  const r = decide(files(), { useCase: "uc-a-01", key: "silent:sam@pick", decision: "elsewhere", useCaseElsewhere: "uc-zz-01" });
  assert.equal(r.ok, false);
  assert.ok(r.refused.some((e) => /elsewhere uc-zz-01 unknown/.test(e)));
});

test("decideMany applies the rest and reports the use case that failed", () => {
  const r = decideMany(files(), [
    { useCase: "uc-a-01", key: "silent:sam@pick", decision: "not-applicable", reason: "R" },
    { useCase: "uc-nope", key: "silent:sam@pick", decision: "not-applicable", reason: "R" },
    { useCase: "uc-b-01", key: "after:list:archived", decision: "not-applicable", reason: "R" },
  ]);
  assert.equal(r.entries.length, 2);
  assert.equal(r.failed.length, 1);
  assert.equal(r.failed[0].useCase, "uc-nope");
  assert.equal(r.failed[0].key, "silent:sam@pick");
  assert.match(r.failed[0].error, /uc-nope/);
  assert.ok(r.files[A].decisions["silent:sam@pick"]);
  assert.ok(r.files[B].decisions["after:list:archived"]);
});

test("review marks a Claude decision reviewed, and refuses an owner one", () => {
  const fs = files();
  fs[A].decisions = { "silent:sam@pick": { decision: "not-applicable", reason: "R", by: "claude", reviewed: false } };
  const r = review(fs, { useCase: "uc-a-01", key: "silent:sam@pick" });
  assert.equal(r.ok, true);
  assert.equal(r.files[A].decisions["silent:sam@pick"].reviewed, true);
  const again = decide(files(), { useCase: "uc-a-01", key: "k", decision: "open", reason: "R" });
  const no = review(again.files, { useCase: "uc-a-01", key: "k" });
  assert.equal(no.ok, false);
  assert.match(no.error, /claude/i);
});

test("undo of an edit restores the file", () => {
  const fs = files();
  const r = applyEdit(fs, { op: "replace", file: A, path: "/steps/@open/action", base: "Open the list.", value: "Open it." });
  const u = undoEntry(r.files, r.entry);
  assert.equal(u.ok, true);
  assert.deepEqual(u.files[A], ucA());
  assert.equal(u.entry.type, "undo");
  const rm = applyEdit(fs, { op: "remove", file: "project.json", path: "/screens/Settings" });
  assert.deepEqual(undoEntry(rm.files, rm.entry).files["project.json"], project());
});

test("undo after the field changed again is refused and changes nothing", () => {
  const r = applyEdit(files(), { op: "replace", file: A, path: "/steps/@open/action", base: "Open the list.", value: "Open it." });
  const later = applyEdit(r.files, { op: "replace", file: A, path: "/steps/@open/action", base: "Open it.", value: "Open now." });
  const u = undoEntry(later.files, r.entry);
  assert.equal(u.ok, false);
  assert.equal(u.error, "/steps/@open/action changed in use-cases/uc-a-01.json");
});

test("undo that would break a reference is refused", () => {
  const add = applyEdit(files(), { op: "add", file: "project.json", path: "/screens/Share sheet", value: { states: {} } });
  const use = applyEdit(add.files, { op: "replace", file: A, path: "/steps/@pick/screen", value: "Share sheet" });
  assert.equal(use.ok, false, "pick has no screen yet: replace of a missing key is a conflict");
  const use2 = applyEdit(add.files, { op: "add", file: A, path: "/steps/@pick/screen", value: "Share sheet" });
  assert.equal(use2.ok, true);
  const u = undoEntry(use2.files, add.entry);
  assert.equal(u.ok, false);
  assert.match(u.error, /screen Share sheet not declared/);
});
