// Limits (spec revision 7, "Limits"): project.json limits { id: { label, about } }; a step names the limits it
// enforces in limits (its checks are test checks only). The schemas accept them; validate names an unknown limit id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { checkSchema } from "../src/product/schema-check.js";
import { validateProduct } from "../src/product/validate.js";

const schema = async (n) => JSON.parse(await readFile(new URL(`../schema/${n}.schema.json`, import.meta.url), "utf8"));
const project = () => ({
  project: { name: "Parking" }, personas: { driver: { label: "Driver" } },
  objects: { session: { states: { running: { label: "Running" } } } },
  limits: { "max-stay": { label: "Maximum stay in the zone", about: "object:session" } },
});
const uc = (limits, checks) => ({ id: "uc-park-01", title: "Park", personas: ["driver"],
  steps: [{ id: "start", actor: "driver", action: "Start a session.", ...(limits ? { limits } : {}), ...(checks ? { checks } : {}) }] });

test("project.schema.json accepts limits with label and about, and names a misspelt key in one", async () => {
  const s = await schema("project");
  assert.deepEqual(checkSchema(s, project()), []);
  const bad = checkSchema(s, { ...project(), limits: { "max-stay": { lable: "x" } } });
  assert.ok(bad.some((e) => /lable/.test(e)), bad.join("; "));
});

test("use-case.schema.json accepts a step's limits beside its test checks, and no limit id in checks", async () => {
  const sc = await schema("use-case");
  assert.deepEqual(checkSchema(sc, uc(["max-stay"], [{ visible: "Session started" }])), []);
  assert.ok(checkSchema(sc, uc(null, ["max-stay"])).length > 0, "a string in checks is no longer allowed");
});

test("validate: a limit id that project.json does not declare is an error; a declared one is fine", () => {
  assert.deepEqual(validateProduct(project(), [uc(["max-stay"], [{ visible: "Session started" }])]).errors, []);
  const { errors } = validateProduct(project(), [uc(["max-stya"])]);
  assert.ok(errors.includes("uc-park-01 start: limit max-stya unknown (declare it in project.json limits)"), errors.join("; "));
});

test("validate: a product-wide extension's step checks are checked too", () => {
  const p = project();
  p.extensions = [{ id: "pw", at: "*", when: "Something.", steps: [{ id: "pw1", actor: "driver", action: "Do it.", limits: ["nope"] }], end: { rejoin: "resume" } }];
  const { errors } = validateProduct(p, [uc(["max-stay"])]);
  assert.ok(errors.some((e) => /limit nope unknown/.test(e)), errors.join("; "));
});

test("legacyDoc passes test checks through, never limits", async () => {
  const { legacyDoc } = await import("../src/product/legacy.js");
  const doc = legacyDoc(project(), [uc(["max-stay"], [{ visible: "Session started" }])]);
  assert.deepEqual(doc.journeys[0].steps[0].checks, [{ visible: "Session started" }]);
  assert.equal(legacyDoc(project(), [uc(["max-stay"])]).journeys[0].steps[0].checks, undefined);
});

test("migrate moves limit ids out of checks into limits", async () => {
  const { renameAliases } = await import("../src/product/migrate.js");
  const u = { id: "uc-a-01", steps: [{ id: "s1", checks: ["max-stay", { visible: "Saved" }] }, { id: "s2", checks: ["cap"] }] };
  assert.equal(renameAliases(u), 2);
  assert.deepEqual(u.steps[0], { id: "s1", checks: [{ visible: "Saved" }], limits: ["max-stay"] });
  assert.deepEqual(u.steps[1], { id: "s2", limits: ["cap"] });
});

test("the setup and author skills describe project.json limits and a step's limits", async () => {
  for (const name of ["setup", "author"]) {
    const text = await readFile(new URL(`../skills/${name}/SKILL.md`, import.meta.url), "utf8");
    assert.match(text, /`limits`[^\n]*`label`[^\n]*`about`/, `${name} describes limits { label, about }`);
    assert.match(text, /"limits": \["[a-z-]+"\]/, `${name} shows a limit id in a step's limits`);
    assert.match(text, /limit:<id>@<step>/, `${name} names the key a limit asks`);
    assert.doesNotMatch(text, /Limits[^\n]*go on use case steps, not here/, `${name}: limits are declared in project.json`);
  }
});
