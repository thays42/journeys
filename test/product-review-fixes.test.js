// Findings from the final review of plan 1, each pinned by a test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { derive } from "../src/product/index.js";
import { loadProduct } from "../src/product/load.js";
import { validateProduct } from "../src/product/validate.js";

test("cycles and missing list or range targets are reference errors, and a rejoin into itself plays once", () => {
  const ucs = [
    { id: "uc-a-01", steps: [{ id: "s1", action: "a" }, { id: "s2", include: "uc-a-01" }, { id: "s3", include: "uc-a-02" }],
      extensions: [
        { id: "y", at: "s1", steps: [{ action: "x" }], end: { rejoin: "y.1" } },
        { id: "l", at: ["s1", "zz"], steps: [{ action: "x" }], end: { rejoin: "next" } },
        { id: "r", at: "s1..qq", steps: [{ action: "x" }], end: { outcome: "failure" } }] },
    { id: "uc-a-02", steps: [{ id: "s1", include: "uc-a-01" }] }];
  const { errors } = validateProduct({}, ucs);
  for (const s of ["include uc-a-01 is a cycle", "rejoin y.1 is inside its own extension", "at zz unknown", "at qq unknown"])
    assert.ok(errors.some((e) => e.includes(s)), `${s}\n${errors.join("\n")}`);
  const y = derive({}, ucs).useCases["uc-a-01"].scenarios.find(([id]) => id === "y")[1];
  assert.deepEqual(y, ["y.1"]);
});

test("an unknown actor in uses or viewer is a reference error", () => {
  const { errors } = validateProduct({ personas: { a: {} } }, [{ id: "uc-a-01", steps: [{ id: "s1", action: "x", uses: ["pament"] }, { id: "s2", actor: "system", response: "y", viewer: "bob" }] }]);
  assert.ok(errors.some((e) => e.includes("uses pament unknown")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("viewer bob unknown")), errors.join("\n"));
});

test("a use case file that is not an object, or has no id, is a problem and is skipped", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-"));
  await mkdir(join(dir, "use-cases"));
  await writeFile(join(dir, "project.json"), "{}");
  await writeFile(join(dir, "use-cases", "uc-a-01.json"), JSON.stringify({ id: "uc-a-01", steps: [] }));
  for (const [f, body] of [["b.json", '"str"'], ["c.json", "null"], ["d.json", "[]"], ["e.json", "{}"]]) await writeFile(join(dir, "use-cases", f), body);
  const r = await loadProduct(dir);
  assert.deepEqual(r.useCases.map((u) => u.id), ["uc-a-01"]);
  assert.equal(r.problems.length, 4, r.problems.join("\n"));
  assert.ok(r.problems.some((p) => p.includes("e.json") && p.includes("id is missing")));
  assert.ok(r.problems.some((p) => p.includes("b.json") && p.includes("not a use case")));
});

const crashProject = { personas: { a: {} }, objects: { list: { states: { a: {}, b: {}, gone: {} }, transitions: [
  { from: "a", to: "b" }, { from: "*", to: "gone" }] } },
  extensions: [{ id: "crash", at: "*", answers: ["object:list:gone"], steps: [{ id: "c1", actor: "system", response: "Gone.", transitions: [{ object: "list", to: "gone" }] }], end: { outcome: "failure" } }] };

test("a not-applicable decision on extension:<id> turns a product-wide extension off in that use case", () => {
  const u = { id: "uc-a-01", start: { objects: { list: "a" } }, steps: [{ id: "s1", action: "x", transitions: [{ object: "list", from: "a", to: "b" }] }] };
  const on = derive(crashProject, [u]).useCases["uc-a-01"];
  assert.equal(on.candidates.find((c) => c.key === "object:list:gone").status, "handled");
  assert.ok(on.scenarios.some(([id]) => id === "*crash"));
  const off = derive(crashProject, [{ ...u, decisions: { "extension:crash": { decision: "not-applicable", reason: "r", by: "owner" } } }]).useCases["uc-a-01"];
  assert.equal(off.candidates.find((c) => c.key === "object:list:gone").status, "open");
  assert.ok(!off.scenarios.some(([id]) => id === "*crash"));
});

test("instances created again on a replay are fresh: no walk warning", () => {
  const d = derive({ personas: { a: {} }, objects: { pay: { states: { charged: {}, declined: {} }, transitions: [{ from: "none", to: "charged" }, { from: "none", to: "declined" }] } } },
    [{ id: "uc-a-01", steps: [{ id: "review", action: "Review." }, { id: "charge", action: "Pay.", transitions: [{ object: "pay", from: "none", to: "charged" }] }],
      extensions: [{ id: "declined", at: "charge", steps: [{ action: "Declined.", transitions: [{ object: "pay", from: "none", to: "declined" }] }], end: { rejoin: "review" } }] }]);
  assert.deepEqual(d.warnings, []);
  assert.deepEqual(d.useCases["uc-a-01"].scenarios.find(([id]) => id === "declined")[1], ["review", "declined.1", "review", "charge"]);
});

test("edit:<o> is asked when the path holds an object with an actor self-transition", () => {
  const d = derive({ personas: { m: {} }, objects: { loan: { states: { active: {}, returned: {} }, transitions: [
    { from: "none", to: "active" }, { from: "active", to: "active" }, { from: "active", to: "returned" }] } } },
    [{ id: "uc-l-01", steps: [{ id: "borrow", action: "Borrow.", transitions: [{ object: "loan", from: "none", to: "active" }] }] }], { raw: true });
  assert.ok(d.useCases["uc-l-01"].candidates.some((c) => c.key === "edit:loan" && c.anchor === "borrow"));
});

test("validate prints each warning once", () => {
  const { warnings } = validateProduct({ personas: { a: {} }, objects: { o: { states: { x: {}, y: {} }, transitions: [{ from: "x", to: "y" }] } } },
    [{ id: "uc-a-01", start: { objects: { o: "y" } }, steps: [{ id: "s1", action: "a", transitions: [{ object: "o", from: "x", to: "y" }] }] }]);
  assert.equal(warnings.length, new Set(warnings).size, warnings.join("\n"));
});
