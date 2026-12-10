// Limits (spec revision 7, "Limits"): project.json limits { id: { label, about } }; a step names the limits it
// enforces in checks. The schemas accept them; validate names an unknown limit id.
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
const uc = (checks) => ({ id: "uc-park-01", title: "Park", personas: ["driver"], steps: [{ id: "start", actor: "driver", action: "Start a session.", checks }] });

test("project.schema.json accepts limits with label and about, and names a misspelt key in one", async () => {
  const s = await schema("project");
  assert.deepEqual(checkSchema(s, project()), []);
  const bad = checkSchema(s, { ...project(), limits: { "max-stay": { lable: "x" } } });
  assert.ok(bad.some((e) => /lable/.test(e)), bad.join("; "));
});

test("use-case.schema.json accepts a limit id in a step's checks beside test checks", async () => {
  assert.deepEqual(checkSchema(await schema("use-case"), uc(["max-stay", { visible: "Session started" }])), []);
});

test("validate: a limit id in checks that project.json does not declare is an error; a declared one is fine", () => {
  assert.deepEqual(validateProduct(project(), [uc(["max-stay", { visible: "Session started" }])]).errors, []);
  const { errors } = validateProduct(project(), [uc(["max-stya"])]);
  assert.ok(errors.includes("uc-park-01 start: limit max-stya unknown (declare it in project.json limits)"), errors.join("; "));
});

test("validate: a product-wide extension's step checks are checked too", () => {
  const p = project();
  p.extensions = [{ id: "pw", at: "*", when: "Something.", steps: [{ id: "pw1", actor: "driver", action: "Do it.", checks: ["nope"] }], end: { rejoin: "resume" } }];
  const { errors } = validateProduct(p, [uc(["max-stay"])]);
  assert.ok(errors.some((e) => /limit nope unknown/.test(e)), errors.join("; "));
});

test("legacyDoc keeps only the test checks: a limit id is no test for the real app", async () => {
  const { legacyDoc } = await import("../src/product/legacy.js");
  const doc = legacyDoc(project(), [uc(["max-stay", { visible: "Session started" }])]);
  assert.deepEqual(doc.journeys[0].steps[0].checks, [{ visible: "Session started" }]);
  const only = legacyDoc(project(), [uc(["max-stay"])]);
  assert.equal(only.journeys[0].steps[0].checks, undefined);
});

test("the setup and author skills describe project.json limits and a step's checks", async () => {
  for (const name of ["setup", "author"]) {
    const text = await readFile(new URL(`../skills/${name}/SKILL.md`, import.meta.url), "utf8");
    assert.match(text, /`limits`[^\n]*`label`[^\n]*`about`/, `${name} describes limits { label, about }`);
    assert.match(text, /"checks": \["[a-z-]+"\]/, `${name} shows a limit id in checks`);
    assert.match(text, /limit:<id>@<step>/, `${name} names the key a limit asks`);
    assert.doesNotMatch(text, /Limits[^\n]*go on use case steps, not here/, `${name}: limits are declared in project.json`);
  }
});
