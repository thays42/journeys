// schema/project.schema.json and schema/use-case.schema.json: they accept every real model and catch misspelt keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { checkSchema } from "./helpers/schema.js";
import { FIXTURES, fixtureDir } from "./helpers/golden.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));
const schema = (n) => readJson(join(ROOT, "schema", `${n}.schema.json`));
const MODELS = [join(ROOT, "examples", "todo", ".journeys"), ...FIXTURES.map((n) => join(fixtureDir(n), ".journeys"))];

test("the old journey schemas are gone", () => {
  assert.equal(existsSync(join(ROOT, "schema", "journey.schema.json")), false);
  assert.equal(existsSync(join(ROOT, "schema", "journeys.schema.json")), false);
});

test("the todo example and every stress fixture pass both schemas", async () => {
  const project = await schema("project"), useCase = await schema("use-case");
  for (const dir of MODELS) {
    assert.deepEqual(checkSchema(project, await readJson(join(dir, "project.json"))), [], `${dir}/project.json`);
    for (const f of (await readdir(join(dir, "use-cases"))).filter((x) => x.endsWith(".json")))
      assert.deepEqual(checkSchema(useCase, await readJson(join(dir, "use-cases", f))), [], `${dir}/use-cases/${f}`);
  }
});

test("a misspelt top-level key in project.json is named", async () => {
  const errs = checkSchema(await schema("project"), { project: { name: "x" }, personnas: {} });
  assert.ok(errs.some((e) => e.includes("personnas")), errs.join("\n"));
});

test("$schema is allowed at the top of both files", async () => {
  assert.deepEqual(checkSchema(await schema("project"), { $schema: "https://example.com/p.json", project: { name: "x" } }), []);
  assert.deepEqual(checkSchema(await schema("use-case"), { $schema: "u", id: "uc-a-01", title: "A", steps: [{ action: "Go." }] }), []);
});

test("a use case: an extension without at fails, misspelt step and extension keys are named", async () => {
  const s = await schema("use-case");
  const uc = () => ({ id: "uc-a-01", title: "A", steps: [{ id: "s1", action: "Go." }],
    extensions: [{ id: "x", at: "s1", when: "No.", steps: [{ id: "x1", action: "Stop." }], end: { outcome: "failure", text: "Stopped." } }] });
  assert.deepEqual(checkSchema(s, uc()), []);
  const noAt = uc(); delete noAt.extensions[0].at;
  assert.ok(checkSchema(s, noAt).some((e) => e.includes("extensions[0]") && e.includes("at")), checkSchema(s, noAt).join("\n"));
  const badStep = uc(); badStep.steps[0].screnState = "full";
  assert.ok(checkSchema(s, badStep).some((e) => e.includes("screnState")));
  const badExt = uc(); badExt.extensions[0].wehn = "No.";
  assert.ok(checkSchema(s, badExt).some((e) => e.includes("wehn")));
  const badTop = uc(); badTop.extentions = [];
  assert.ok(checkSchema(s, badTop).some((e) => e.includes("extentions")));
  const noSteps = uc(); delete noSteps.steps;
  assert.ok(checkSchema(s, noSteps).some((e) => e.includes("steps")));
  const badDecision = uc(); badDecision.decisions = { "object:list:deleted": { decision: "maybe", by: "owner" } };
  assert.ok(checkSchema(s, badDecision).some((e) => e.includes("decision")));
});

test("init writes $schema pointing at the new schema file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-schema-init-"));
  await promisify(execFile)(process.execPath, [join(ROOT, "cli", "journeys.mjs"), "init", "--name", "X"], { cwd: dir });
  const p = await readJson(join(dir, ".journeys", "project.json"));
  assert.equal(p.$schema, "https://raw.githubusercontent.com/thays42/journeys/main/schema/project.schema.json");
  assert.deepEqual(checkSchema(await schema("project"), p), []);
});
