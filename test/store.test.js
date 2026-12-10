import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { locate, load, writeFolder, starterProject, rebasePreviews, withFiles } from "../src/store.js";
import { validate } from "../src/model.js";

const TODO = fileURLToPath(new URL("./fixtures/legacy-todo", import.meta.url));

test("locate finds .journeys/ in a project folder", async () => {
  const loc = await locate(TODO);
  assert.equal(loc.kind, "folder");
  assert.ok(loc.dir.endsWith(".journeys"));
});

test("folder loads in group order and validates", async () => {
  const { doc, problems } = await load(await locate(TODO));
  assert.deepEqual(problems, []);
  assert.equal(doc.journeys[0].id, "j-tasks-01");
  assert.equal(doc.journeys.at(-1).id, "j-reminders-02");
  assert.deepEqual(validate(doc).errors, []);
});

test("file name must match id, and errors name the file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "journeys-"));
  await writeFolder(starterProject("T"), join(dir, ".journeys"));
  await writeFile(join(dir, ".journeys/journeys/j-a-01.json"), JSON.stringify({ id: "j-a-02", title: "x", status: "wanted", trigger: "t", outcome: "o", frequency: { cadence: "daily" }, steps: [{ actor: "ghost", action: "a", surface: "phone" }] }));
  const { doc, sources, problems } = await load(await locate(dir));
  assert.ok(problems[0].includes("file name must be j-a-02.json"));
  const msgs = withFiles(validate(doc).errors, doc, sources, dir);
  assert.ok(msgs.some((m) => m.startsWith(".journeys/journeys/j-a-01.json: steps[0].actor")), msgs.join("\n"));
  await rm(dir, { recursive: true });
});

test("rebasePreviews keeps absolute URLs and query strings", () => {
  const out = rebasePreviews({ a: { status: "built", preview: "screens/x.html?s=1" }, b: { status: "built", preview: "https://e.com/x" } }, "/p", "/p/.journeys");
  assert.equal(out.a.preview, "../screens/x.html?s=1");
  assert.equal(out.b.preview, "https://e.com/x");
});
