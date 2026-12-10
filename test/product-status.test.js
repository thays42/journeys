// Status of each candidate, suggestions, unpredicted extensions, and the product-level questions (spec: "Status").
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES, readFixture, readGolden } from "./helpers/golden.js";
import { createModel } from "../src/product/model.js";
import { candidates } from "../src/product/candidates.js";
import { statusOf, ruleMatches } from "../src/product/status.js";
import { screenQuestions, conditionQuestions } from "../src/product/questions.js";

/** createModel + product questions + candidates + statusOf, shaped like the golden files' per-use-case fields. */
function deriveForTest(project, useCases, { raw }) {
  const m = createModel(project, useCases);
  const sq = screenQuestions(m, { raw }), cq = conditionQuestions(m, { raw });
  const out = { screenQuestions: sq, conditionQuestions: cq, useCases: {} };
  for (const u of m.ucs.values()) {
    const cands = candidates(m, u);
    const r = statusOf(m, u, cands, { raw, screenKeys: new Set(Object.keys(sq)), conditionKeys: new Set(Object.keys(cq)) });
    out.useCases[u.id] = {
      candidates: [...cands.values()].sort((a, b) => (a.key < b.key ? -1 : 1)),
      unpredicted: r.unpredicted.map((e) => e.id).sort(), suggestions: r.suggestions, screenOnly: r.screenOnly, stale: r.stale,
    };
  }
  return out;
}

test("status, unpredicted, suggestions and product questions match the golden files, raw and decided", async () => {
  for (const raw of [true, false]) for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const d = deriveForTest(project, useCases, { raw });
    const g = await readGolden(n, { raw });
    assert.deepEqual(d.screenQuestions, g.screenQuestions, `${n} raw=${raw}`);
    assert.deepEqual(d.conditionQuestions, g.conditionQuestions, `${n} raw=${raw}`);
    for (const [id, u] of Object.entries(g.useCases)) {
      assert.deepEqual(d.useCases[id].candidates.map((c) => [c.key, c.status]), u.candidates.map((c) => [c.key, c.status]), `${n} ${id} raw=${raw}`);
      for (const f of ["unpredicted", "suggestions", "screenOnly", "stale"]) assert.deepEqual(d.useCases[id][f], u[f], `${n} ${id} ${f} raw=${raw}`);
    }
  }
});

const two = { personas: { sam: {}, alex: {} } };

test("a suggestion never handles a key", () => {
  const m = createModel(two, [{ id: "uc-a-01", personas: ["sam", "alex"], steps: [
    { id: "s1", actor: "sam", action: "Invite." }, { id: "s2", actor: "alex", action: "Accept." }],
    extensions: [{ id: "x", at: "s2", when: "Alex says nothing.", steps: [{ action: "Sam waits." }], end: { outcome: "failure" } }] }]);
  const u = m.ucs.get("uc-a-01");
  const cands = candidates(m, u);
  const r = statusOf(m, u, cands, { raw: true, screenKeys: new Set(), conditionKeys: new Set() });
  assert.equal(cands.get("silent:alex@s2").status, "open");
  assert.deepEqual(r.suggestions, { x: ["silent:alex@s2"] });
  assert.deepEqual(r.unpredicted.map((e) => e.id), ["x"]);
});

test("decision beats extension beats rule", () => {
  const m = createModel({ ...two, rules: { r1: { text: "t", decides: "silent:*" } } }, [{ id: "uc-a-01", personas: ["sam", "alex"],
    steps: [{ id: "s1", actor: "sam", action: "a" }, { id: "s2", actor: "alex", action: "b" }, { id: "s3", actor: "sam", action: "c" }],
    extensions: [{ id: "x", at: "s2", answers: ["silent:alex@s2"], steps: [{ action: "w" }], end: { outcome: "failure" } }],
    decisions: { "silent:sam@s3": { decision: "not-applicable", reason: "r", by: "owner" } } }]);
  const u = m.ucs.get("uc-a-01");
  const cands = candidates(m, u);
  statusOf(m, u, cands, { raw: false, screenKeys: new Set(), conditionKeys: new Set() });
  assert.equal(cands.get("silent:alex@s2").status, "handled");
  assert.equal(cands.get("silent:sam@s3").status, "not-applicable");
  const m2 = createModel({ ...two, rules: { r1: { text: "t", decides: "silent:*" } } }, [{ id: "uc-a-01", personas: ["sam", "alex"],
    steps: [{ id: "s1", actor: "sam", action: "a" }, { id: "s2", actor: "alex", action: "b" }] }]);
  const u2 = m2.ucs.get("uc-a-01"), c2 = candidates(m2, u2);
  statusOf(m2, u2, c2, { raw: false, screenKeys: new Set(), conditionKeys: new Set() });
  assert.equal(c2.get("silent:alex@s2").status, "rule");
});

test("rule patterns treat only * as a wildcard", () => {
  assert.ok(ruleMatches({ decides: "external:carrier@*" }, "external:carrier@ship"));
  assert.ok(!ruleMatches({ decides: "input:a?" }, "input:ab"));
  assert.ok(ruleMatches({ decides: "input:a?" }, "input:a?"));
  assert.ok(ruleMatches({ decides: ["x:*", "object:list:[a]"] }, "object:list:[a]"));
  assert.ok(!ruleMatches({ decides: "object:list:[a]" }, "object:list:a"));
});

test("one extension on a condition does not close the product question", () => {
  const m = createModel({ personas: { sam: {} }, surfaces: { phone: {} }, conditions: { offline: { label: "Offline", surfaces: ["phone"] } } },
    [{ id: "uc-a-01", steps: [{ id: "s1", action: "a", surface: "phone" }],
       extensions: [{ id: "off", at: "s1", on: "condition:offline", steps: [{ action: "b" }], end: { outcome: "failure" } }] }]);
  assert.equal(conditionQuestions(m, { raw: true })["condition:offline"], "open");
});
