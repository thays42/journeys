// derive(): everything computed from the model, compared whole with the golden files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES, readFixture, readGolden } from "./helpers/golden.js";
import { derive, coverage } from "../src/product/index.js";

// question and the question-card facts (gen, type, from, to, causes) are not in the reference script's output.
const strip = ({ extensions, ...u }) => ({ ...u, candidates: u.candidates.map(({ question, gen, type, from, to, causes, ...c }) => c) });

test("derive deep-equals the golden files", async () => {
  for (const raw of [true, false]) for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const d = derive(project, useCases, { raw });
    d.useCases = Object.fromEntries(Object.entries(d.useCases).map(([k, u]) => [k, strip(u)]));
    assert.deepEqual(d, await readGolden(n, { raw }), `${n} raw=${raw}`);
  }
});

test("a layer-0 model derives with no candidates", () => {
  const d = derive({}, [{ id: "uc-a-01", title: "Tip", steps: [{ action: "Enter the bill." }, { action: "Read the tip." }],
    extensions: [{ id: "zero", at: "s1", when: "Bill is 0.", steps: [{ action: "See 0." }], end: { outcome: "success" } }] }]);
  const u = d.useCases["uc-a-01"];
  assert.deepEqual(u.candidates, []);
  assert.deepEqual(u.layers, ["sketch"]);
  assert.deepEqual(u.unpredicted, ["zero"]);
  assert.deepEqual(d.refErrors, []);
});

test("layer 2 turns on with optional or checks", () => {
  const d = derive({ personas: { a: {} } }, [{ id: "uc-a-01", steps: [{ action: "x", optional: true }] }, { id: "uc-a-02", steps: [{ action: "y", checks: ["max"] }] }]);
  assert.deepEqual(d.useCases["uc-a-01"].layers, ["sketch", "people"]);
  assert.deepEqual(d.useCases["uc-a-02"].layers, ["sketch", "people"]);
});

test("coverage counts, per use case and summed", async () => {
  const { project, useCases } = await readFixture("parking");
  const d = derive(project, useCases);
  const one = coverage(d, "uc-park-02");
  const g = (await readGolden("parking")).useCases["uc-park-02"];
  assert.equal(one.extensions, useCases.find((u) => u.id === "uc-park-02").extensions.length);
  assert.equal(one.open, g.candidates.filter((c) => c.status === "open").length);
  assert.equal(one.dismissed, g.candidates.filter((c) => ["not-applicable", "elsewhere", "rule"].includes(c.status)).length);
  assert.equal(one.unpredicted, g.unpredicted.length);
  const all = coverage(d);
  assert.equal(all.extensions, useCases.reduce((n, u) => n + (u.extensions || []).length, 0));
});
