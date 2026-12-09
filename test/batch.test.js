import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { diffDocs, diffSteps } from "../src/model.js";
import { locate, load } from "../src/store.js";
import { resolveBase, loadAtRef } from "../src/git.js";

const s = (action, extra = {}) => ({ actor: "user", action, ...extra });
const j = (id, steps, extra = {}) => ({ id, title: id, status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" }, steps, ...extra });
const docOf = (journeys, screens = {}) => ({ version: 1, project: { name: "X" }, actors: { user: { label: "U" } }, surfaces: {}, screens, journeys });

test("diffSteps aligns by content: same, changed, added, removed", () => {
  const before = j("j-a-01", [s("a"), s("b"), s("c"), s("d")]);
  const after = j("j-a-01", [s("a"), s("B"), s("c"), s("e"), s("f")]);
  assert.deepEqual(diffSteps(before, after).map((r) => [r.kind, r.a, r.b]),
    [["same", 0, 0], ["changed", 1, 1], ["same", 2, 2], ["changed", 3, 3], ["added", null, 4]]);
  assert.deepEqual(diffSteps(j("j-a-01", [s("x"), s("a")]), j("j-a-01", [s("a")])).map((r) => r.kind), ["removed", "same"]);
  assert.deepEqual(diffSteps(null, j("j-a-01", [s("a")])).map((r) => r.kind), ["added"]);
});

test("diffDocs: new, changed (including notes), removed journeys and screens", () => {
  const before = docOf([j("j-a-01", [s("a")]), j("j-a-02", [s("a")]), j("j-a-03", [s("a")])], { A: { status: "built" }, B: { status: "built" } });
  const after = docOf([j("j-a-01", [s("a")]), j("j-a-02", [s("a", { note: "n" })]), j("j-a-04", [s("a")])], { A: { status: "built" }, B: { status: "missing" }, C: { status: "missing" } });
  const d = diffDocs(before, after);
  assert.deepEqual(d.journeys, { "j-a-02": "changed", "j-a-04": "new", "j-a-03": "removed" });
  assert.deepEqual(d.screens, { B: "changed", C: "new" });
});

test("git: journeys at the branch point, with uncommitted changes as after", async () => {
  const dir = await mkdtemp(join(tmpdir(), "je-git-"));
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" }).toString().trim();
  g("init", "-q", "-b", "main");
  const write = async (doc) => {
    const { journeys, ...project } = doc;
    await mkdir(join(dir, ".journeys", "journeys"), { recursive: true });
    await writeFile(join(dir, ".journeys", "project.json"), JSON.stringify(project));
    for (const x of journeys) await writeFile(join(dir, ".journeys", "journeys", `${x.id}.json`), JSON.stringify(x));
  };
  await write(docOf([j("j-a-01", [s("a")]), j("j-a-02", [s("b")])]));
  g("add", "-A"); g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "base");
  g("checkout", "-qb", "feature");
  await write(docOf([j("j-a-01", [s("a"), s("new")]), j("j-a-02", [s("b")]), j("j-a-03", [s("c")])]));
  const loc = await locate(dir);
  const base = await resolveBase(loc.base);
  assert.equal(base.name, "main");
  assert.equal(base.branch, "feature");
  const at = await loadAtRef(loc, base);
  assert.deepEqual(at.doc.journeys.map((x) => x.id), ["j-a-01", "j-a-02"]);
  assert.equal(at.sources["j-a-01"], ".journeys/journeys/j-a-01.json");
  const now = (await load(loc)).doc;
  assert.deepEqual(diffDocs(at.doc, now).journeys, { "j-a-01": "changed", "j-a-03": "new" });
  assert.equal(await resolveBase(loc.base, "nope"), null);
});
