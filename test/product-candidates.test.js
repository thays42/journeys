// Candidates: the questions the model asks of a use case (spec: "Candidates").
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES, readFixture, readGolden } from "./helpers/golden.js";
import { createModel } from "../src/product/model.js";
import { candidates, extAnswers, shownKeys } from "../src/product/candidates.js";
import { layersOf } from "../src/product/reach.js";

const byKey = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

test("candidate keys, kinds and anchors match the golden files", async () => {
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const m = createModel(project, useCases);
    const g = await readGolden(n, { raw: true });
    for (const u of m.ucs.values())
      assert.deepEqual([...candidates(m, u).values()].map(({ key, kind, anchor }) => ({ key, kind, anchor })).sort(byKey),
        g.useCases[u.id].candidates.map(({ key, kind, anchor }) => ({ key, kind, anchor })), `${n} ${u.id}`);
  }
});

const loanProject = { personas: { maya: {} }, objects: { loan: { states: { active: {}, returned: {} }, transitions: [
  { from: "none", to: "active" }, { from: "active", to: "active" }, { from: "active", to: "returned" }] } } };

test("a self-transition asks edit:, never object:", () => {
  const m = createModel(loanProject, [{ id: "uc-l-01", start: { objects: { loan: "active" } }, steps: [
    { id: "renew", action: "Renew.", transitions: [{ object: "loan", from: "active", to: "active" }] },
    { id: "ret", action: "Return.", transitions: [{ object: "loan", from: "active", to: "returned" }] }] }]);
  const keys = [...candidates(m, m.ucs.get("uc-l-01")).keys()];
  assert.ok(keys.includes("edit:loan"), keys.join(" "));
  assert.ok(!keys.includes("object:loan:active"), keys.join(" "));
});

test("backout only on a person's step", () => {
  const m = createModel({ personas: { sam: {} }, actors: { clock: { kind: "timer" } }, screens: { Confirm: { kind: "confirm" } } },
    [{ id: "uc-a-01", steps: [{ id: "s1", action: "Confirm.", screen: "Confirm" }, { id: "s2", actor: "clock", response: "Times out.", screen: "Confirm" }] }]);
  assert.deepEqual([...candidates(m, m.ucs.get("uc-a-01")).keys()].filter((k) => k.startsWith("backout")), ["backout@s1"]);
});

test("limits: a step's checks ask limit:<id>@<step>", () => {
  const m = createModel({ personas: { d: {} }, limits: { "max-stay": { label: "Maximum stay" } } },
    [{ id: "uc-p-01", steps: [{ id: "s1", action: "Pick zone." }, { id: "s2", action: "Pick time.", limits: ["max-stay"] }] }]);
  assert.ok(candidates(m, m.ucs.get("uc-p-01")).has("limit:max-stay@s2"));
});

test("limits: test checks in a step's checks are no limits", () => {
  const m = createModel({ personas: { d: {} } },
    [{ id: "uc-p-01", steps: [{ id: "s1", action: "Save.", checks: [{ visible: "Saved" }], limits: ["max-stay"] }] }]);
  assert.deepEqual([...candidates(m, m.ucs.get("uc-p-01")).keys()].filter((k) => k.startsWith("limit:")), ["limit:max-stay@s1"]);
  const only = createModel({ personas: { d: {} } }, [{ id: "uc-p-02", steps: [{ id: "s1", action: "Save.", checks: [{ visible: "Saved" }] }] }]);
  assert.ok(!layersOf(only, only.ucs.get("uc-p-02")).includes("people"));
});

test("extAnswers reads on, start and answers; what the first step shows is only a suggestion (shownKeys)", () => {
  const m = createModel(loanProject, [{ id: "uc-l-01", steps: [{ id: "s1", action: "Borrow.", transitions: [{ object: "loan", to: "active" }] }] }]);
  const u = m.ucs.get("uc-l-01");
  const ext = { id: "x", on: "condition:offline", answers: ["input:a@s1"], start: { conditions: { plan: "free" } },
    steps: [{ action: "a", transitions: [{ object: "loan", from: "none", to: "active" }, { object: "loan", from: "active", to: "returned" }] }] };
  const keys = extAnswers(m, u, ext);
  for (const k of ["condition:offline", "input:a@s1", "condition:plan=free"]) assert.ok(keys.has(k), k);
  for (const k of ["object:loan:active", "object:loan:returned", "reverse:loan:active>returned"]) assert.ok(!keys.has(k), k);
  const shown = shownKeys(m, u, ext);
  for (const k of ["object:loan:active", "object:loan:returned", "object:loan:*>returned", "reverse:loan:active>returned"]) assert.ok(shown.has(k), k);
});

test("layers: a condition asked per use case gives the conditions layer only to a use case that uses a condition", () => {
  const m = createModel({ personas: { d: {} }, conditions: { offline: { label: "Offline", ask: "per-use-case" } } }, [
    { id: "uc-c-01", steps: [{ id: "s1", action: "Save." }] },
    { id: "uc-c-02", start: { conditions: ["offline"] }, steps: [{ id: "s1", action: "Save." }] },
    { id: "uc-c-03", steps: [{ id: "s1", action: "Save." }], extensions: [{ id: "off", at: "s1", on: "condition:offline", when: "Offline.", steps: [] }] }]);
  assert.deepEqual(layersOf(m, m.ucs.get("uc-c-01")), ["sketch"]);
  assert.ok(layersOf(m, m.ucs.get("uc-c-02")).includes("conditions"));
  assert.ok(layersOf(m, m.ucs.get("uc-c-03")).includes("conditions"));
});
