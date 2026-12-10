// validateProduct: errors name the file to fix; warnings flag what has drifted (spec: "CLI and skills").
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES, readFixture } from "./helpers/golden.js";
import { validateProduct } from "../src/product/validate.js";
import { derive } from "../src/product/index.js";

test("every fixture validates with no errors", async () => {
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    assert.deepEqual(validateProduct(project, useCases).errors, [], n);
  }
});

test("edits that move ids are reported", async () => {
  let checked = 0;
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    for (const orig of useCases) {
      const u = structuredClone(orig);
      const keyed = Object.keys(u.decisions || {}).filter((k) => k.includes("@"));
      if (!keyed.length || u.steps.length < 3) continue;
      u.steps.splice(1, 0, { id: "inserted", action: "New step." });
      [u.steps[2], u.steps[3]] = [u.steps[3], u.steps[2]];
      const ucs = useCases.map((x) => (x.id === u.id ? u : x));
      const { warnings } = validateProduct(project, ucs);
      const asked = new Set(derive(project, ucs).useCases[u.id].candidates.map((c) => c.key));
      for (const k of keyed) { checked++; assert.ok(asked.has(k) || warnings.some((w) => w.includes(k)), `${n} ${u.id} ${k}`); }
    }
  }
  assert.ok(checked > 0, "no fixture has step-keyed decisions");
});

test("inserting a step without stored ids moves default ids, and validate says so", () => {
  const before = [{ id: "uc-a-01", personas: ["sam", "alex"], steps: [{ actor: "sam", action: "Invite." }, { actor: "alex", action: "Accept." }],
    decisions: { "silent:alex@s2": { decision: "not-applicable", reason: "r", by: "owner" } } }];
  const project = { personas: { sam: {}, alex: {} } };
  assert.deepEqual(validateProduct(project, before).warnings.filter((w) => w.includes("silent:alex@s2")), []);
  const after = structuredClone(before);
  after[0].steps.unshift({ actor: "sam", action: "Open the list." });
  const { warnings } = validateProduct(project, after);
  assert.ok(warnings.some((w) => w.includes("silent:alex@s2") && w.includes("no longer asked")), warnings.join("\n"));
  assert.ok(warnings.some((w) => w.includes("no id")));
});

test("a decision on a key that is no longer asked is a warning naming the key", () => {
  const { warnings } = validateProduct({ personas: { a: {} } }, [{ id: "uc-a-01", steps: [{ id: "s1", action: "x" }],
    decisions: { "silent:b@s9": { decision: "not-applicable", reason: "r", by: "owner" } } }]);
  assert.ok(warnings.some((w) => w.startsWith("uc-a-01") && w.includes("silent:b@s9")), warnings.join("\n"));
});

test("unknown references are errors naming the file", () => {
  const { errors } = validateProduct({ personas: { a: {} } }, [{ id: "uc-a-01", goal: "nope", steps: [{ id: "s1", action: "x" }, { id: "s2", include: "uc-missing" }],
    extensions: [{ id: "x", at: "zz", steps: [{ action: "y" }], end: { continues: "uc-gone" } }] }]);
  for (const s of ["goal nope", "at zz", "include uc-missing", "continues uc-gone"])
    assert.ok(errors.some((e) => e.startsWith("uc-a-01") && e.includes(s)), `${s}\n${errors.join("\n")}`);
});

test("unknown screen states and object states are errors", () => {
  const { errors } = validateProduct({ personas: { a: {} }, screens: { List: { states: { empty: {} } } }, objects: { list: { states: { open: {} } } } },
    [{ id: "uc-a-01", steps: [{ id: "s1", action: "x", screen: "List", screenState: "full", transitions: [{ object: "list", to: "shut" }] }] }]);
  assert.ok(errors.some((e) => e.includes("screenState full")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("state shut")), errors.join("\n"));
});

test("steps without stored ids, goals with no use case and unscoped conditions are warnings", () => {
  const { warnings } = validateProduct({ personas: { a: {} }, goals: { g: { title: "G" } }, conditions: { offline: { label: "Offline" } } },
    [{ id: "uc-a-01", steps: [{ action: "x" }] }]);
  for (const s of ["no id", "goal g has no use case", "condition offline has no scope"])
    assert.ok(warnings.some((w) => w.includes(s)), `${s}\n${warnings.join("\n")}`);
});
