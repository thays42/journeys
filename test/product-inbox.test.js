// Inbox items: kinds, keys, grouping, Later and order (spec: "Inbox items").
import { test } from "node:test";
import assert from "node:assert/strict";
import { inbox, openKeys } from "../src/product/inbox.js";
import { derive } from "../src/product/index.js";

/** A use case with one step that asks input:<field>@<step>. */
const uc = (id, { field = "name", step = "open", ...over } = {}) => ({
  id, title: `Title ${id}`, personas: ["sam"],
  steps: [{ id: step, actor: "sam", action: "Type it.", inputs: [field] }], ...over,
});
const base = () => ({ title: "Todo", personas: { sam: { label: "Sam" } } });

function run(project, useCases, extra = {}) {
  const model = { project, useCases };
  const derived = derive(project, useCases);
  return inbox({ model, derived, drafts: [], requests: [], history: [], later: { items: {} }, outside: [], seenKeys: null, ...extra });
}
const keysOf = (r) => r.items.map((i) => i.key);
const item = (r, key) => r.items.find((i) => i.key === key);

test("one key open in 3 use cases is one key: row; in 2 it stays on each use case's row", () => {
  const three = run(base(), [uc("uc-a-01"), uc("uc-b-01"), uc("uc-c-01", { step: "type" })]);
  const k = item(three, "key:input:name@*");
  assert.ok(k, keysOf(three).join(", "));
  assert.equal(k.kind, "key");
  assert.equal(k.count, 3);
  assert.deepEqual(k.keys, ["uc-a-01:input:name@open", "uc-b-01:input:name@open", "uc-c-01:input:name@type"]);
  assert.ok(k.actions.includes("Decide for all"));
  assert.equal(three.items.filter((i) => i.kind === "branches").length, 0, "the keys leave their branches rows");

  const two = run(base(), [uc("uc-a-01"), uc("uc-b-01")]);
  assert.deepEqual(keysOf(two), ["branches:uc-a-01", "branches:uc-b-01"]);
  assert.equal(item(two, "branches:uc-a-01").count, 1);
  assert.deepEqual(item(two, "branches:uc-a-01").keys, ["input:name@open"]);
});

test("kept open is counted apart and does not keep the row", () => {
  const kept = uc("uc-a-01", { decisions: { "input:name@open": { decision: "open", reason: "later", by: "owner" } } });
  assert.deepEqual(keysOf(run(base(), [kept])), []);
  const two = uc("uc-a-01", {
    steps: [{ id: "open", actor: "sam", action: "Type.", inputs: ["name", "age"] }],
    decisions: { "input:name@open": { decision: "open", reason: "later", by: "owner" } },
  });
  const b = item(run(base(), [two]), "branches:uc-a-01");
  assert.equal(b.count, 1);
  assert.equal(b.keptOpen, 1);
  assert.deepEqual(b.keys, ["input:age@open"]);
});

test("new questions are one new: item; null seenKeys means everything is seen", () => {
  const ucs = [uc("uc-a-01"), uc("uc-b-01", { field: "age" })];
  const first = run(base(), ucs);
  assert.deepEqual(first.newKeys, []);
  assert.equal(first.items.filter((i) => i.kind === "new").length, 0);
  assert.deepEqual(first.openKeys, ["uc-a-01:input:name@open", "uc-b-01:input:age@open"]);

  const r = run(base(), ucs, { seenKeys: ["uc-a-01:input:name@open"] });
  assert.deepEqual(r.newKeys, ["uc-b-01:input:age@open"]);
  const n = r.items.find((i) => i.kind === "new");
  assert.equal(n.count, 1);
  assert.deepEqual(n.keys, ["uc-b-01:input:age@open"]);
  assert.ok(n.actions.includes("Show them"));
  assert.deepEqual(keysOf(r).sort(), ["branches:uc-a-01", n.key].sort(), "a new key leaves its branches row");
  assert.deepEqual(openKeys({ model: { project: base(), useCases: ucs }, derived: derive(base(), ucs) }), first.openKeys);
});

test("a strict goal missing a layer gives layer: items", () => {
  const p = { ...base(), goals: { g: { title: "Goal", personas: ["sam"], strict: true } } };
  const r = run(p, [uc("uc-a-01", { goal: "g" })]);
  const layer = item(r, "layer:uc-a-01:objects");
  assert.ok(layer, keysOf(r).join(", "));
  assert.equal(layer.kind, "layer");
  assert.equal(layer.useCase, "uc-a-01");
  assert.ok(layer.actions.includes("Not strict here"));
  assert.ok(item(r, "layer:uc-a-01:screens"));
  assert.ok(!item(run({ ...base(), goals: { g: { title: "Goal", personas: ["sam"] } } }, [uc("uc-a-01", { goal: "g" })]), "layer:uc-a-01:objects"));
  const grp = { ...base(), groups: { a: { label: "A", strict: true } } };
  assert.ok(item(run(grp, [uc("uc-a-01")]), "layer:uc-a-01:objects"), "the group is read from the id");
});

test("Later: same sig stays set aside, a changed sig comes back; drafts and requests cannot be set aside", () => {
  const ucs = [uc("uc-a-01")];
  const r0 = run(base(), ucs);
  const b = item(r0, "branches:uc-a-01");
  const later = { items: { [b.key]: { at: "2026-12-10T10:00:00Z", sig: b.sig } } };
  const r1 = run(base(), ucs, { later });
  assert.equal(item(r1, b.key), undefined);
  assert.deepEqual(r1.later.map((i) => i.key), [b.key]);
  assert.ok(r1.later[0].actions.includes("Bring back"));

  const grown = [uc("uc-a-01", { steps: [{ id: "open", actor: "sam", action: "Type.", inputs: ["name", "age"] }] })];
  const r2 = run(base(), grown, { later });
  assert.ok(item(r2, b.key), "a new key joining the row brings it back");
  assert.deepEqual(r2.later, []);

  const shrunk = [uc("uc-a-01", { steps: [{ id: "open", actor: "sam", action: "Type.", inputs: ["name", "age"] }] })];
  const r3 = run(base(), shrunk);
  const big = item(r3, b.key);
  const r4 = run(base(), ucs, { later: { items: { [b.key]: { at: "x", sig: big.sig } } } });
  assert.equal(item(r4, b.key), undefined, "a key leaving a grouped row keeps it set aside");

  const goalP = { ...base(), goals: { g: { title: "Goal" } } };
  const g0 = item(run(goalP, []), "goal:g");
  const changed = { ...base(), goals: { g: { title: "Another goal" } } };
  assert.ok(item(run(changed, [], { later: { items: { "goal:g": { at: "x", sig: g0.sig } } } }), "goal:g"), "an item comes back when its content changes");
  assert.equal(item(run(goalP, [], { later: { items: { "goal:g": { at: "x", sig: g0.sig } } } }), "goal:g"), undefined);

  const drafts = [{ id: "d-1", summary: "Name empty", answers: [], groups: [], state: "ready" }];
  const requests = [{ id: "rq-1", created: "2026-12-10T10:00:00Z", status: "failed", text: "Draft it", error: "boom", scope: {} }];
  const r5 = run(base(), [], { drafts, requests, later: { items: { "draft:d-1": { at: "x", sig: "" }, "request:rq-1": { at: "x", sig: "" } } } });
  assert.deepEqual(keysOf(r5), ["draft:d-1", "request:rq-1"]);
  assert.ok(!item(r5, "draft:d-1").actions.includes("Later"));
});

test("order: drafts, questions, replies, then by the use case's frequency, then by key", () => {
  const ucs = [
    uc("uc-a-01", { frequency: { cadence: "rarely" } }),
    uc("uc-b-01", { field: "x", frequency: "daily" }),
    uc("uc-c-01", { field: "y" }),
    uc("uc-d-01", { field: "z", frequency: { cadence: "weekly" } }),
  ];
  const requests = [
    { id: "rq-20261210-0001", created: "2026-12-10T10:00:00Z", status: "queued", text: "Do it", scope: { useCase: "uc-a-01" } },
    { id: "rq-20261210-0002", created: "2026-12-10T10:01:00Z", status: "question", question: "Which list?", text: "Do it", scope: { useCase: "uc-c-01", candidates: ["input:y@open"] } },
    { id: "rq-20261210-0003", created: "2026-12-10T10:02:00Z", status: "done", reply: "Because.", text: "Why?", scope: {} },
    { id: "rq-20261210-0004", created: "2026-12-10T10:03:00Z", status: "done", draft: "d-2", text: "Draft", scope: {} },
    { id: "rq-20261210-0005", created: "2026-12-10T10:04:00Z", status: "queued", note: "stalled, re-queued", text: "Again", scope: {} },
    { id: "rq-20261210-0006", created: "2026-12-10T10:05:00Z", status: "cancelled", text: "No", scope: {} },
  ];
  const drafts = [{ id: "d-2", summary: "S", answers: ["uc-d-01:input:z@open"], groups: [], state: "stale", groupStates: [{ label: "a", ok: true, reasons: [] }, { label: "b", ok: false, reasons: ["x"] }] }];
  const r = run(base(), ucs, { requests, drafts });
  assert.deepEqual(keysOf(r), [
    "draft:d-2",
    "request:rq-20261210-0002",
    "reply:rq-20261210-0003",
    "branches:uc-b-01",
    "branches:uc-a-01",
    "request:rq-20261210-0001",
    "branches:uc-c-01",
    "request:rq-20261210-0005",
  ]);
  assert.equal(item(r, "draft:d-2").status, "stale");
  assert.deepEqual(item(r, "draft:d-2").actions, ["Accept the rest", "Re-draft", "Reject"]);
  assert.equal(item(r, "request:rq-20261210-0002").status, "question");
  assert.ok(item(r, "request:rq-20261210-0002").actions.includes("Decide"));
  assert.equal(item(r, "request:rq-20261210-0005").status, "stalled");
  assert.deepEqual(item(r, "reply:rq-20261210-0003").actions, ["Mark read"]);
  assert.equal(item(r, "branches:uc-d-01"), undefined, "a draft and the branch it answers are one item");
});

test("outside: one item per file, or one outside:git for 4 or more", () => {
  const three = ["project.json", "use-cases/a.json", "use-cases/b.json"].map((file) => ({ file, at: "2026-12-10T10:00:00Z" }));
  assert.deepEqual(keysOf(run(base(), [], { outside: three })), ["outside:project.json", "outside:use-cases/a.json", "outside:use-cases/b.json"]);
  const four = [...three, { file: "use-cases/c.json", at: "2026-12-10T10:00:00Z" }];
  const r = run(base(), [], { outside: four });
  assert.deepEqual(keysOf(r), ["outside:git"]);
  assert.equal(r.items[0].count, 4);
  assert.deepEqual(r.items[0].actions, ["Mark seen", "Later"]);
});

test("unreviewed, goal, scope, state, transition, product questions and reject reasons", () => {
  const p = {
    ...base(),
    goals: { lonely: { title: "Lonely goal" } },
    conditions: { offline: { label: "Offline" }, signed: { label: "Signed out", everywhere: true } },
    screens: { List: { states: { main: { label: "Main", default: true }, empty: { label: "Empty" }, gone: { label: "Gone", when: "object:list:deleted" } } } },
    objects: { list: { states: { a: {}, b: {} }, transitions: [{ from: "none", to: "a" }, { from: "a", to: "b" }] } },
  };
  const u = {
    id: "uc-a-01", title: "Make a list", personas: ["sam"],
    steps: [{ id: "open", actor: "sam", action: "Make it.", screen: "List", inputs: ["name", "age"], transitions: [{ object: "list", from: "none", to: "a" }] }],
    decisions: { "input:age@open": { decision: "not-applicable", reason: "guess", by: "claude", reviewed: false } },
  };
  const history = [{ id: "h-1", type: "reject", draft: { id: "d-0", answers: ["uc-a-01:input:name@open"] }, reason: "Too much" }];
  const r = run(p, [u], { history });
  const ks = keysOf(r);
  assert.ok(ks.includes("unreviewed:uc-a-01"), ks.join(", "));
  assert.deepEqual(item(r, "unreviewed:uc-a-01").keys, ["input:age@open"]);
  assert.ok(ks.includes("goal:lonely"));
  assert.ok(ks.includes("scope:offline"));
  assert.ok(!ks.includes("scope:signed"));
  assert.ok(!ks.includes("state:List:empty"), "an unreached state that is an open screen question is one item");
  assert.ok(ks.includes("branches:project"));
  assert.ok(item(r, "branches:project").keys.includes("screen:List:empty"));
  assert.ok(ks.includes("state:List:gone"));
  assert.ok(ks.includes("transition:list:a:b"));
  assert.deepEqual(item(r, "branches:uc-a-01").reasons, { "input:name@open": "Too much" });
});
