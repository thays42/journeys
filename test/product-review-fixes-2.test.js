// Findings from the final review of plan 2, each pinned by a test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decide, decideMany, undoEntry } from "../src/product/edits.js";
import { readDrafts, acceptDraft } from "../src/product/drafts.js";
import { toText } from "../src/product/workspace.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const A = "use-cases/uc-a-01.json";
const ucA = () => ({ id: "uc-a-01", title: "Share", personas: ["sam"], steps: [{ id: "open", actor: "sam", action: "Open the list." }] });
const files = () => ({ "project.json": { title: "Todo", personas: { sam: { label: "Sam" } } }, [A]: ucA() });

test("the work skill and README pass --pid $PPID to every queue command that needs the claim", async () => {
  for (const rel of ["skills/work/SKILL.md", "README.md"]) {
    const text = await readFile(join(root, rel), "utf8");
    const cmds = text.match(/journeys queue (next|done|ask|fail)\b[^\n`]*/g) || [];
    for (const v of ["next", "done", "ask", "fail"]) if (rel.startsWith("skills")) assert.ok(cmds.some((c) => c.startsWith(`journeys queue ${v}`)), `${rel}: no queue ${v}`);
    for (const c of cmds) assert.match(c, /--pid \$PPID/, `${rel}: ${c}`);
  }
});

test("the first decision in a file can be undone after a second decision lands there", () => {
  const a = decide(files(), { useCase: "uc-a-01", key: "k1", decision: "not-applicable", reason: "r" });
  assert.equal(a.ok, true);
  const b = decide(a.files, { useCase: "uc-a-01", key: "k2", decision: "not-applicable", reason: "r" });
  assert.equal(b.ok, true);
  const u = undoEntry(b.files, a.entry);
  assert.equal(u.ok, true, u.error);
  assert.deepEqual(Object.keys(u.files[A].decisions), ["k2"]);
  const redo = undoEntry(u.files, u.entry);
  assert.equal(redo.ok, true, redo.error);
  assert.deepEqual(Object.keys(redo.files[A].decisions).sort(), ["k1", "k2"]);
});

test("decide-many: the first entry in a file can be undone on its own", () => {
  const m = decideMany(files(), [
    { useCase: "uc-a-01", key: "k1", decision: "not-applicable", reason: "r" },
    { useCase: "uc-a-01", key: "k2", decision: "not-applicable", reason: "r" }]);
  assert.equal(m.entries.length, 2);
  const u = undoEntry(m.files, m.entries[0]);
  assert.equal(u.ok, true, u.error);
  assert.deepEqual(Object.keys(u.files[A].decisions), ["k2"]);
});

test("a draft op on a file that is not a model file is invalid and is never accepted", async () => {
  const dir = await mkdtemp(join(tmpdir(), "journeys-rf2-"));
  await mkdir(join(dir, "use-cases"));
  for (const [rel, doc] of Object.entries(files())) await writeFile(join(dir, rel), toText(doc));
  const bad = ["../../escaped.json", "notes/x.json", "uc-x.json", "use-cases/../x.json", "use-cases/x.txt", "use-cases/sub/x.json", "/abs.json"];
  for (const [i, file] of bad.entries()) {
    const id = `d-${i}`;
    await mkdir(join(dir, "drafts", id), { recursive: true });
    await writeFile(join(dir, "drafts", id, "draft.json"), toText({ id, groups: [{ label: "g", ops: [{ op: "create-file", file, value: { id: "uc-x-01", steps: [] } }] }] }));
  }
  const ok = "d-ok";
  await mkdir(join(dir, "drafts", ok), { recursive: true });
  await writeFile(join(dir, "drafts", ok, "draft.json"), toText({ id: ok, groups: [{ label: "g", ops: [{ op: "create-file", file: "use-cases/uc-x-01.json", value: { id: "uc-x-01", title: "X", personas: ["sam"], steps: [{ id: "s1", actor: "sam", action: "Do." }] } }] }] }));
  const drafts = await readDrafts(dir);
  for (const [i, file] of bad.entries()) {
    const d = drafts.find((x) => x.id === `d-${i}`);
    assert.equal(d.state, "invalid", file);
    assert.match(d.error, /not a model file/, file);
    const r = await acceptDraft(dir, d.id);
    assert.equal(r.ok, false, file);
  }
  assert.notEqual(drafts.find((x) => x.id === ok).state, "invalid");
  assert.equal((await acceptDraft(dir, ok)).ok, true);
});
