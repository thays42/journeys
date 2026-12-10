// Loading the product model and filling defaults (spec: "Defaults and what is required").
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadProduct, isProductDir } from "../src/product/load.js";
import { createModel, normState, objType, causesOf } from "../src/product/model.js";

test("load reports a bad file and keeps the rest", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-"));
  await mkdir(join(dir, "use-cases"));
  await writeFile(join(dir, "project.json"), "{}");
  await writeFile(join(dir, "use-cases", "uc-a-01.json"), JSON.stringify({ id: "uc-a-01", steps: [] }));
  await writeFile(join(dir, "use-cases", "uc-a-02.json"), "{");
  await writeFile(join(dir, "use-cases", "uc-a-03.json"), JSON.stringify({ id: "uc-x", steps: [] }));
  assert.equal(await isProductDir(dir), true);
  const r = await loadProduct(dir);
  assert.deepEqual(r.useCases.map((u) => u.id), ["uc-a-01", "uc-x"]);
  assert.equal(r.problems.length, 2);
  assert.match(r.problems[1], /file name must be uc-x\.json/);
  assert.equal(r.sources["uc-x"], join(dir, "use-cases", "uc-a-03.json"));
});

test("isProductDir is false without use-cases/", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-"));
  assert.equal(await isProductDir(dir), false);
});

test("defaults: ids, actor, screen and surface follow the spec table", () => {
  const m = createModel(
    { personas: { sam: {} }, surfaces: { phone: {} }, screens: { List: { surface: "phone" } } },
    [{ id: "uc-a-01", title: "T", steps: [{ action: "a", screen: "List" }, { action: "b" }, { actor: "system", response: "c" }],
       extensions: [{ id: "x", at: "s2", when: "w", steps: [{ action: "d" }], end: { rejoin: "next" } }] }]);
  const u = m.ucs.get("uc-a-01");
  assert.deepEqual(u.steps.map((s) => [s.id, s.actor, s.screen, s.surface]),
    [["s1", "sam", "List", "phone"], ["s2", "sam", "List", "phone"], ["s3", "system", "List", "phone"]]);
  assert.deepEqual([u.extensions[0].steps[0].id, u.extensions[0].steps[0].actor], ["x.1", "sam"]);
  assert.deepEqual(u.personas, ["sam"]);
  assert.equal(m.kindOf("sam"), "persona");
  assert.equal(m.kindOf("patient#other"), "unknown");
  assert.equal(m.kindOf(undefined), "system");
});

test("createModel does not mutate its input", () => {
  const ucs = [{ id: "uc-a-01", steps: [{ action: "a" }] }];
  createModel({}, ucs);
  assert.equal(ucs[0].steps[0].id, undefined);
});

test("helpers", () => {
  assert.equal(normState(undefined), "none");
  assert.equal(objType("draft#new"), "draft");
  assert.deepEqual([...causesOf({})], ["actor"]);
  assert.deepEqual([...causesOf({ cause: ["actor", "timer"] })], ["actor", "timer"]);
});
