// The product workspace on disk: file map, atomic writes, serve state, history, later (spec: "Files", "Editing and the queue").
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  readFiles, toModel, writeFiles, hashOf, hashFiles, toText, markWritten,
  loadState, saveState, outsideChanges, appendHistory, readHistory, readLater, writeLater, ensureIgnore,
} from "../src/product/workspace.js";

const uc = (id, title = "T") => ({ $schema: "../schema.json", id, title, steps: [{ action: "Open." }] });

async function product() {
  const dir = await mkdtemp(join(tmpdir(), "journeys-ws-"));
  await mkdir(join(dir, "use-cases"));
  await writeFile(join(dir, "project.json"), JSON.stringify({ $schema: "x", title: "Todo" }));
  await writeFile(join(dir, "use-cases", "uc-b-01.json"), toText(uc("uc-b-01")));
  await writeFile(join(dir, "use-cases", "uc-a-01.json"), toText(uc("uc-a-01")));
  return dir;
}

test("readFiles reads the model files as a file map; bad files are left out with a problem", async () => {
  const dir = await product();
  await writeFile(join(dir, "use-cases", "uc-bad.json"), "{ nope");
  const { files, problems } = await readFiles(dir);
  assert.deepEqual(Object.keys(files).sort(), ["project.json", "use-cases/uc-a-01.json", "use-cases/uc-b-01.json"]);
  assert.equal(files["use-cases/uc-a-01.json"].$schema, "../schema.json");
  assert.equal(problems.length, 1);
  assert.match(problems[0], /uc-bad\.json/);
  await rm(dir, { recursive: true });
});

test("toModel strips $schema and sorts use cases by file name", async () => {
  const files = { "project.json": { $schema: "x", title: "Todo" }, "use-cases/uc-b.json": uc("uc-b"), "use-cases/uc-a.json": uc("uc-a") };
  const { project, useCases } = toModel(files);
  assert.deepEqual(project, { title: "Todo" });
  assert.deepEqual(useCases.map((u) => u.id), ["uc-a", "uc-b"]);
  assert.equal("$schema" in useCases[0], false);
  assert.equal(files["project.json"].$schema, "x", "the input is not mutated");
});

test("writeFiles writes nothing when unchanged, only the changed file otherwise, and deletes removed files", async () => {
  const dir = await product();
  const { files } = await readFiles(dir);
  assert.deepEqual(await writeFiles(dir, files, structuredClone(files)), []);
  const after = structuredClone(files);
  after["use-cases/uc-a-01.json"].title = "Changed";
  after["use-cases/uc-new.json"] = uc("uc-new");
  delete after["use-cases/uc-b-01.json"];
  const written = await writeFiles(dir, files, after);
  assert.deepEqual(written.sort(), ["use-cases/uc-a-01.json", "use-cases/uc-b-01.json", "use-cases/uc-new.json"]);
  const text = await readFile(join(dir, "use-cases", "uc-a-01.json"), "utf8");
  assert.equal(text, JSON.stringify(after["use-cases/uc-a-01.json"], null, 2) + "\n");
  const names = await readdir(join(dir, "use-cases"));
  assert.deepEqual(names.sort(), ["uc-a-01.json", "uc-new.json"], "no temp files left, removed file gone");
  await rm(dir, { recursive: true });
});

test("writeFiles creates folders", async () => {
  const dir = await mkdtemp(join(tmpdir(), "journeys-ws-"));
  assert.deepEqual(await writeFiles(dir, {}, { "use-cases/uc-x.json": uc("uc-x") }), ["use-cases/uc-x.json"]);
  assert.equal(JSON.parse(await readFile(join(dir, "use-cases", "uc-x.json"), "utf8")).id, "uc-x");
  await rm(dir, { recursive: true });
});

test("hashFiles covers project.json, use-cases/*.json and later.json", async () => {
  const dir = await product();
  await writeLater(dir, { items: { "goal:g": { at: "2026-12-10T00:00:00Z", sig: "s" } } });
  await writeFile(join(dir, "other.json"), "{}");
  const hashes = await hashFiles(dir);
  assert.deepEqual(Object.keys(hashes).sort(), ["later.json", "project.json", "use-cases/uc-a-01.json", "use-cases/uc-b-01.json"]);
  assert.equal(hashes["project.json"], hashOf(await readFile(join(dir, "project.json"), "utf8")));
  assert.match(hashOf("x"), /^[0-9a-f]{64}$/);
  await rm(dir, { recursive: true });
});

test("outsideChanges reports a file edited by hand, not one serve wrote", async () => {
  const dir = await product();
  let state = await loadState(dir);
  ({ state } = outsideChanges(state, await hashFiles(dir), "t0"));
  assert.deepEqual(state.outside, [], "the first look is the baseline");
  await saveState(dir, state);
  state = await loadState(dir);

  const { files } = await readFiles(dir);
  const after = structuredClone(files);
  after["use-cases/uc-a-01.json"].title = "By serve";
  const written = await writeFiles(dir, files, after);
  state = markWritten(state, after, written);
  await writeFile(join(dir, "use-cases", "uc-b-01.json"), toText({ ...uc("uc-b-01"), title: "By hand" }));

  const r = outsideChanges(state, await hashFiles(dir), "t1");
  assert.deepEqual(r.changed, ["use-cases/uc-b-01.json"]);
  assert.deepEqual(r.state.outside, [{ file: "use-cases/uc-b-01.json", at: "t1" }]);
  const again = outsideChanges(r.state, await hashFiles(dir), "t2");
  assert.deepEqual(again.changed, []);
  await writeFile(join(dir, "use-cases", "uc-b-01.json"), toText({ ...uc("uc-b-01"), title: "Again" }));
  const third = outsideChanges(again.state, await hashFiles(dir), "t3");
  assert.deepEqual(third.state.outside, [{ file: "use-cases/uc-b-01.json", at: "t1" }], "deduped");
  assert.equal(state.outside.length, 0, "the input state is not mutated");
  await rm(dir, { recursive: true });
});

test("outsideChanges reports a file deleted by hand; markWritten forgets files serve deleted", async () => {
  const dir = await product();
  const { files } = await readFiles(dir);
  let { state } = outsideChanges(await loadState(dir), await hashFiles(dir), "t0");
  const after = structuredClone(files);
  delete after["use-cases/uc-b-01.json"];
  state = markWritten(state, after, await writeFiles(dir, files, after));
  assert.deepEqual(outsideChanges(state, await hashFiles(dir), "t1").changed, []);
  await rm(join(dir, "use-cases", "uc-a-01.json"));
  assert.deepEqual(outsideChanges(state, await hashFiles(dir), "t2").changed, ["use-cases/uc-a-01.json"]);
  await rm(dir, { recursive: true });
});

test("loadState survives a missing or corrupt file", async () => {
  const dir = await product();
  assert.deepEqual(await loadState(dir), { hashes: null, outside: [], seenKeys: null });
  await writeFile(join(dir, ".serve-state.json"), "{ bad");
  assert.deepEqual(await loadState(dir), { hashes: null, outside: [], seenKeys: null });
  await saveState(dir, { hashes: { a: "1" }, outside: [], seenKeys: ["k"] });
  assert.deepEqual(await loadState(dir), { hashes: { a: "1" }, outside: [], seenKeys: ["k"] });
  await rm(dir, { recursive: true });
});

test("appendHistory numbers entries; a corrupt line is skipped", async () => {
  const dir = await product();
  assert.deepEqual(await readHistory(dir), []);
  const a = await appendHistory(dir, { kind: "edit", file: "project.json" });
  assert.equal(a.id, "h-1");
  assert.match(a.at, /^\d{4}-\d\d-\d\dT/);
  await writeFile(join(dir, "history.jsonl"), (await readFile(join(dir, "history.jsonl"), "utf8")) + "{ not json\n");
  const b = await appendHistory(dir, { kind: "accept", draft: "d-1" });
  assert.equal(b.id, "h-2");
  const all = await readHistory(dir);
  assert.deepEqual(all.map((e) => e.id), ["h-1", "h-2"]);
  assert.equal(all[1].draft, "d-1");
  await rm(dir, { recursive: true });
});

test("readLater defaults to no items; writeLater round trips", async () => {
  const dir = await product();
  assert.deepEqual(await readLater(dir), { items: {} });
  const later = { items: { "goal:g": { at: "2026-12-10T00:00:00Z", sig: "abc" } } };
  await writeLater(dir, later);
  assert.deepEqual(await readLater(dir), later);
  assert.ok((await readFile(join(dir, "later.json"), "utf8")).endsWith("}\n"));
  await rm(dir, { recursive: true });
});

test("ensureIgnore creates or extends .gitignore once", async () => {
  const dir = await product();
  await ensureIgnore(dir);
  await ensureIgnore(dir);
  assert.equal(await readFile(join(dir, ".gitignore"), "utf8"), "requests/\nhistory.jsonl\n.serve-state.json\nruns/\n");
  await writeFile(join(dir, ".gitignore"), "runs/\nnode_modules");
  await ensureIgnore(dir);
  await ensureIgnore(dir);
  assert.equal(await readFile(join(dir, ".gitignore"), "utf8"), "runs/\nnode_modules\nrequests/\nhistory.jsonl\n.serve-state.json\n");
  await rm(dir, { recursive: true });
});
