// The stress fixtures and their golden files, written by docs/superpowers/stress/derive7.py (tools/golden.sh).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES, readFixture, readGolden } from "./helpers/golden.js";

test("every fixture has a model and both golden files", async () => {
  assert.equal(FIXTURES.length, 8);
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    assert.ok(project && useCases.length > 0, n);
    for (const raw of [true, false]) {
      const g = await readGolden(n, { raw });
      assert.deepEqual(Object.keys(g.useCases).sort(), useCases.map((u) => u.id).sort(), n);
    }
  }
});
