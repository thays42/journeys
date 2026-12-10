// Not applicable needs a reason (spec: "Decisions": not-applicable, with reason). The server refuses one without.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEdit, decide, decideMany } from "../src/product/edits.js";
import { previewAccept } from "../src/product/drafts.js";
import { validateProduct } from "../src/product/validate.js";

const A = "use-cases/uc-a-01.json";
const project = () => ({ title: "Todo", personas: { sam: { label: "Sam" } }, screens: { List: { states: { empty: { label: "Empty" } } } } });
const ucA = () => ({ id: "uc-a-01", title: "Share", personas: ["sam"], steps: [{ id: "open", actor: "sam", action: "Open the list.", screen: "List" }] });
const files = () => ({ "project.json": project(), [A]: ucA() });

test("decide refuses not-applicable with no reason, an empty one, or only spaces", () => {
  for (const reason of [undefined, "", "   "]) {
    const r = decide(files(), { useCase: "uc-a-01", key: "silent:sam@open", decision: "not-applicable", reason });
    assert.equal(r.ok, false, JSON.stringify(reason));
    assert.equal(r.error, "Not applicable needs a reason: say why silent:sam@open does not apply (uc-a-01).");
  }
  const p = decide(files(), { key: "screen:List:empty", decision: "not-applicable" });
  assert.equal(p.ok, false);
  assert.match(p.error, /needs a reason.*screen:List:empty.*project/);
});

test("decide trims the reason it stores", () => {
  const r = decide(files(), { useCase: "uc-a-01", key: "silent:sam@open", decision: "not-applicable", reason: "  Only Sam.  " });
  assert.equal(r.ok, true);
  assert.equal(r.files[A].decisions["silent:sam@open"].reason, "Only Sam.");
});

test("decideMany reports each not-applicable without a reason as failed", () => {
  const r = decideMany(files(), [
    { useCase: "uc-a-01", key: "silent:sam@open", decision: "not-applicable" },
    { useCase: "uc-a-01", key: "backout@open", decision: "not-applicable", reason: "R" },
  ]);
  assert.equal(r.entries.length, 1);
  assert.equal(r.failed.length, 1);
  assert.match(r.failed[0].error, /needs a reason/);
});

test("validate: a not-applicable decision without a reason is an error, in a use case and in project.json", () => {
  const p = project(), u = ucA();
  u.decisions = { "silent:sam@open": { decision: "not-applicable", by: "owner" } };
  p.decisions = { "screen:List:empty": { decision: "not-applicable", reason: " ", by: "owner" } };
  const { errors } = validateProduct(p, [u]);
  assert.ok(errors.includes("uc-a-01: decision silent:sam@open is not-applicable with no reason"), errors.join("; "));
  assert.ok(errors.includes("project: decision screen:List:empty is not-applicable with no reason"), errors.join("; "));
});

test("a direct edit or a draft that writes not-applicable without a reason is refused", () => {
  const e = applyEdit(files(), { op: "add", file: A, path: "/decisions", value: { "silent:sam@open": { decision: "not-applicable", by: "owner" } } });
  assert.equal(e.ok, false);
  assert.ok(e.refused.some((x) => /no reason/.test(x)));
  const draft = { id: "d-na", groups: [{ label: "Decide", ops: [{ op: "add", file: A, path: "/decisions", value: { "silent:sam@open": { decision: "not-applicable", by: "claude", reviewed: false } } }] }] };
  const pv = previewAccept(files(), draft);
  assert.equal(pv.ok, false);
  assert.ok(pv.errors.some((x) => /no reason/.test(x)));
});
