// Findings from the review of plan 4, each pinned by a test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, cp, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { validateProduct } from "../src/product/validate.js";
import { previewAccept, readDraft } from "../src/product/drafts.js";
import { readFiles, toText } from "../src/product/workspace.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(ROOT, "cli", "journeys.mjs");
const exec = promisify(execFile);
const run = (cwd, ...args) => exec(process.execPath, [CLI, ...args], { cwd }).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
const UC = "use-cases/uc-tasks-01.json";

async function todo() {
  const root = await mkdtemp(join(tmpdir(), "journeys-rf4-"));
  await cp(join(ROOT, "examples", "todo", ".journeys"), join(root, ".journeys"), { recursive: true });
  await rm(join(root, ".journeys", "drafts"), { recursive: true, force: true });
  await rm(join(root, ".journeys", "requests"), { recursive: true, force: true });
  return root;
}
const readJ = async (f) => JSON.parse(await readFile(f, "utf8"));
async function writeDraft(root, d) {
  await mkdir(join(root, ".journeys", "drafts", d.id), { recursive: true });
  await writeFile(join(root, ".journeys", "drafts", d.id, "draft.json"), toText(d));
}

// ---- 1. misspelt keys and bad enum values are validation errors

test("validate names misspelt keys and bad enum values in a use case and exits 1", async () => {
  const root = await todo();
  const f = join(root, ".journeys", UC);
  const u = await readJ(f);
  u.status = "exist";
  u.extentions = [];
  u.steps[0].screnState = "list";
  u.extensions = [{ id: "typo", at: "save", mode: "insted", when: "Typo.", steps: [{ action: "Go." }], end: { outcome: "sucess" } }];
  await writeFile(f, toText(u));
  const r = await run(root, "validate");
  assert.equal(r.code, 1, r.stdout + r.stderr);
  for (const w of ["status", "extentions", "screnState", "insted", "sucess"]) assert.match(r.stderr, new RegExp(`error +uc-tasks-01: .*${w}`), w);
  await rm(root, { recursive: true });
});

test("validateProduct names a misspelt key in project.json", () => {
  const { errors } = validateProduct({ project: { name: "x" }, personnas: {} }, []);
  assert.ok(errors.some((e) => e.startsWith("project: ") && e.includes("personnas")), errors.join("\n"));
});

test("draft check fails a draft whose extension has wehn and a step with screnState", async () => {
  const root = await todo();
  await writeDraft(root, { id: "typos", summary: "s", answers: [], groups: [{ label: "Ext", ops: [{
    op: "add", file: UC, path: "/extensions/-", refs: ["#/steps/@save"],
    value: { id: "typo", at: "save", wehn: "Sam is fast.", steps: [{ action: "Tick it.", screen: "Today", screnState: "list" }], end: { outcome: "success" } } }] }] });
  const r = await run(root, "draft", "check", ".journeys/drafts/typos");
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /error +uc-tasks-01: .*wehn/);
  assert.match(r.stderr, /error +uc-tasks-01: .*screnState/);
  await rm(root, { recursive: true });
});

// ---- 2. a rule with appliesTo does not answer a product question

test("validate warns when a rule with appliesTo decides a question asked once for the product", () => {
  const project = {
    project: { name: "x" }, surfaces: ["phone"], personas: { sam: { label: "Sam" } }, goals: { g: { label: "G" } },
    groups: { holds: { label: "Holds" } },
    conditions: { "signed-out": { label: "Signed out", surfaces: ["phone"] } },
    rules: { "r-signin": { text: "Signed out, holds ask to sign in.", decides: "condition:signed-out", appliesTo: { groups: ["holds"] } } },
  };
  const ucs = [{ id: "uc-holds-01", title: "Hold", goal: "g", steps: [{ id: "s1", actor: "sam", action: "Hold.", surface: "phone" }] }];
  const { warnings } = validateProduct(project, ucs);
  assert.ok(warnings.some((w) => w.includes("r-signin") && w.includes("appliesTo") && w.includes("condition:signed-out")), warnings.join("\n"));
  delete project.rules["r-signin"].appliesTo;
  assert.ok(!validateProduct(project, ucs).warnings.some((w) => w.includes("r-signin")));
});

// ---- 3. a draft that answers a product question closes it

test("draft check and previewAccept (the Accept dialog) count a product question the draft closes", async () => {
  const root = await todo();
  const key = "screen:Quick add:empty-title";
  const d = { id: "pq", summary: "s", answers: [`project:${key}`], groups: [{ label: "Decision", ops: [{
    // The example's project.json has product decisions already, so the draft adds one member to them.
    op: "add", file: "project.json", path: `/decisions/${key}`,
    value: { decision: "not-applicable", reason: "Save is disabled while the title is empty.", by: "claude", reviewed: false } }] }] };
  await writeDraft(root, d);
  const dir = join(root, ".journeys");
  const { files } = await readFiles(dir);
  const p = previewAccept(files, await readDraft(join(dir, "drafts", "pq")));
  assert.deepEqual(p.closes, [`project:${key}`]);
  const r = await run(root, "draft", "check", ".journeys/drafts/pq");
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(`closes project:${key}`));
  assert.doesNotMatch(r.stdout, /nothing left to close/);
  await rm(root, { recursive: true });
});
