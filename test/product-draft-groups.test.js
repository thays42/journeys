// Drafts, group by group (spec: "Drafts": groups can be accepted one by one at any time; what is left stays a draft).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDrafts, groupPlan, acceptDraft, undoAccept } from "../src/product/drafts.js";
import { productData } from "../src/product/server.js";
import { toText } from "../src/product/workspace.js";

const A = "use-cases/uc-a-01.json";
const B = "use-cases/uc-b-01.json";
const project = () => ({ title: "Todo", personas: { sam: { label: "Sam" } }, screens: { List: { states: { empty: { label: "Empty" } } } } });
const ucA = () => ({ id: "uc-a-01", title: "Share", personas: ["sam"], steps: [
  { id: "open", actor: "sam", action: "Open the list.", screen: "List" }, { id: "pick", actor: "sam", action: "Pick Alex." }] });
const ucB = () => ({ id: "uc-b-01", title: "Archive", personas: ["sam"], steps: [{ id: "arch", actor: "sam", action: "Archive it." }] });
const files = () => ({ "project.json": project(), [A]: ucA(), [B]: ucB() });

const state = { op: "add", file: "project.json", path: "/screens/List/states/shared", value: { label: "Shared" } };
const extY = { id: "y", at: "pick", when: "Alex already has it", steps: [{ id: "y1", actor: "sam", action: "See it is shared.", screen: "List", screenState: "shared" }], end: { rejoin: "next" } };
const extZ = { id: "z", at: "arch", when: "It is already archived", steps: [{ id: "z1", actor: "sam", action: "See it is archived." }], end: { rejoin: "next" } };
const extW = { id: "w", at: "open", when: "The list is empty", steps: [{ id: "w1", actor: "sam", action: "Add a first task." }], end: { rejoin: "next" } };
const draft3 = () => ({
  id: "d-3", created: "2026-12-10T10:00:00Z", summary: "Three groups", answers: [],
  groups: [
    { label: "State shared", ops: [state] },
    { label: "Extension y", ops: [{ op: "add", file: A, path: "/extensions", value: [extY] }] },
    { label: "Extension z", ops: [{ op: "add", file: B, path: "/extensions", value: [extZ] }] },
  ],
});

async function product(drafts) {
  const dir = await mkdtemp(join(tmpdir(), "journeys-groups-"));
  await mkdir(join(dir, "use-cases"));
  for (const [rel, doc] of Object.entries(files())) await writeFile(join(dir, rel), toText(doc));
  for (const d of drafts) { await mkdir(join(dir, "drafts", d.id), { recursive: true }); await writeFile(join(dir, "drafts", d.id, "draft.json"), toText(d)); }
  return dir;
}
const disk = async (dir, rel) => JSON.parse(await readFile(join(dir, rel), "utf8"));

test("groupPlan: a group that uses what another group adds must go with it; the others go alone", () => {
  const plan = groupPlan(files(), draft3());
  assert.deepEqual(plan.map((g) => g.with), [[0], [0, 1], [2]]);
  assert.deepEqual(plan.map((g) => g.errors), [[], [], []]);
});

test("groupPlan: a stale group has no plan; a group that fails with every ready group says why", () => {
  const d = draft3();
  d.groups.push({ label: "Reword pick", ops: [{ op: "replace", file: A, path: "/steps/@pick/action", base: "Pick Bea.", value: "Pick." }] });
  d.groups.push({ label: "Bad screen", ops: [{ op: "add", file: A, path: "/extensions/-", value: { ...extW, steps: [{ id: "w1", actor: "sam", action: "Go.", screen: "Nowhere" }] } }] });
  const plan = groupPlan(files(), d);
  assert.deepEqual(plan[1].with, [0, 1], "a bad group does not spoil the others");
  assert.deepEqual(plan[2].with, [2]);
  assert.equal(plan[3].with, null);
  assert.equal(plan[4].with, null);
  assert.ok(plan[4].errors.some((e) => /Nowhere/.test(e)), plan[4].errors.join("; "));
});

test("accepting one group keeps the rest as a draft and lists the accepted group; undo brings it back", async () => {
  const dir = await product([draft3()]);
  const r = await acceptDraft(dir, "d-3", { groups: [2] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual((await disk(dir, B)).extensions.map((e) => e.id), ["z"]);
  const left = await disk(dir, "drafts/d-3/draft.json");
  assert.deepEqual(left.groups.map((g) => g.label), ["State shared", "Extension y"]);
  assert.deepEqual(left.accepted, [{ label: "Extension z", history: r.historyEntry.id }]);
  // Accepting the next two together removes the folder.
  const r2 = await acceptDraft(dir, "d-3", { groups: [0, 1] });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.deepEqual((await readDrafts(dir)).length, 0);
  // Undo of the last accept brings its groups back, still listing the first one as accepted.
  const u = await undoAccept(dir, r2.historyEntry.id);
  assert.equal(u.ok, true, JSON.stringify(u));
  const back = await disk(dir, "drafts/d-3/draft.json");
  assert.deepEqual(back.groups.map((g) => g.label), ["State shared", "Extension y"]);
  assert.deepEqual(back.accepted, [{ label: "Extension z", history: r.historyEntry.id }]);
  // Undo of the first accept: Extension z is waiting again and no longer listed as accepted.
  const u1 = await undoAccept(dir, r.historyEntry.id);
  assert.equal(u1.ok, true, JSON.stringify(u1));
  const all = await disk(dir, "drafts/d-3/draft.json");
  assert.deepEqual(all.groups.map((g) => g.label), ["State shared", "Extension y", "Extension z"]);
  assert.equal("accepted" in all, false);
  await rm(dir, { recursive: true });
});

test("GET /__product__ data: each draft group carries with and errors, and the accepted groups", async () => {
  const dir = await product([draft3()]);
  await acceptDraft(dir, "d-3", { groups: [2] });
  const data = await productData(dir);
  const d = data.drafts.find((x) => x.id === "d-3");
  assert.deepEqual(d.groupStates.map((g) => [g.label, g.ok, g.with]), [["State shared", true, [0]], ["Extension y", true, [0, 1]]]);
  assert.deepEqual(d.accepted.map((a) => a.label), ["Extension z"]);
  await rm(dir, { recursive: true });
});
