// Drafts: state per group, accept, accept the rest, reject, undo, and draft check (spec: "Drafts").
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  readDrafts, draftState, previewAccept, acceptDraft, rejectDraft, undoAccept, rejectedReasons,
} from "../src/product/drafts.js";
import { readFiles, readHistory, toText } from "../src/product/workspace.js";

const A = "use-cases/uc-a-01.json";
const B = "use-cases/uc-b-01.json";
const project = () => ({ title: "Todo", personas: { sam: { label: "Sam" } }, screens: { List: { states: {} } } });
const ucA = () => ({
  id: "uc-a-01", title: "Share", personas: ["sam"],
  steps: [
    { id: "open", actor: "sam", action: "Open the list.", screen: "List", inputs: ["name"] },
    { id: "pick", actor: "sam", action: "Pick Alex." },
  ],
});
const ucB = () => ({ id: "uc-b-01", title: "Archive", personas: ["sam"], steps: [{ id: "arch", actor: "sam", action: "Archive it.", inputs: ["why"] }] });
const files = () => ({ "project.json": project(), [A]: ucA(), [B]: ucB() });

const extX = { id: "x", at: "open", when: "The name is empty", answers: ["input:name@open"], steps: [{ actor: "sam", action: "Type a name." }], end: { rejoin: "open" } };
const draftX = (over = {}) => ({
  id: "d-x", created: "2026-12-10T10:00:00Z", summary: "Name empty", answers: ["uc-a-01:input:name@open"],
  groups: [{ label: "Extension x", ops: [{ op: "add", file: A, path: "/extensions", value: [extX] }] }], ...over,
});

async function product(drafts = []) {
  const dir = await mkdtemp(join(tmpdir(), "journeys-drafts-"));
  await mkdir(join(dir, "use-cases"));
  for (const [rel, doc] of Object.entries(files())) await writeFile(join(dir, rel), toText(doc));
  for (const d of drafts) await writeDraft(dir, d);
  return dir;
}
async function writeDraft(dir, d, text) {
  await mkdir(join(dir, "drafts", d.id), { recursive: true });
  await writeFile(join(dir, "drafts", d.id, "draft.json"), text ?? toText(d));
}
const exists = (p) => readFile(p).then(() => true, () => false);
const disk = async (dir, rel) => JSON.parse(await readFile(join(dir, rel), "utf8"));

test("a ready draft is accepted: one file written, its key closed, the folder deleted, History has the accept", async () => {
  const dir = await product([draftX()]);
  const [d] = await readDrafts(dir);
  assert.equal(d.id, "d-x");
  assert.equal(d.folder, join(dir, "drafts", "d-x"));
  assert.deepEqual(draftState(files(), d), { state: "ready", groups: [{ label: "Extension x", ok: true, reasons: [] }] });
  const r = await acceptDraft(dir, "d-x");
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.writes, [A]);
  assert.deepEqual(r.closes, ["uc-a-01:input:name@open"]);
  assert.equal(r.counts.after.open, r.counts.before.open - 1);
  assert.equal(r.counts.after.extensions, r.counts.before.extensions + 1);
  assert.equal(r.counts.after.scenarios, r.counts.before.scenarios + 1);
  assert.deepEqual((await disk(dir, A)).extensions.map((e) => e.id), ["x"]);
  assert.deepEqual(await disk(dir, B), ucB(), "only the named file changes");
  assert.equal(await exists(join(dir, "drafts", "d-x", "draft.json")), false);
  const h = await readHistory(dir);
  assert.equal(h.length, 1);
  assert.equal(h[0].type, "accept");
  assert.equal(h[0].draft.id, "d-x");
  assert.equal("folder" in h[0].draft, false);
  assert.deepEqual(h[0].groups, [0]);
  assert.equal(h[0].inverses.length, 1);
  assert.deepEqual(r.historyEntry, h[0]);
  assert.match(await readFile(join(dir, ".gitignore"), "utf8"), /history\.jsonl/);
  await rm(dir, { recursive: true });
});

test("changing the targeted step makes the draft stale, with the reason", async () => {
  const d = { id: "d-p", created: "x", summary: "s", answers: [], groups: [
    { label: "Reword pick", ops: [{ op: "replace", file: A, path: "/steps/@pick/action", base: "Pick Alex.", value: "Pick Alex from the list." }] }] };
  assert.equal(draftState(files(), d).state, "ready");
  const fs = files();
  fs[A].steps[1].action = "Pick someone.";
  const s = draftState(fs, d);
  assert.equal(s.state, "stale");
  assert.deepEqual(s.groups, [{ label: "Reword pick", ok: false, reasons: ["/steps/@pick/action changed in use-cases/uc-a-01.json"] }]);
  const p = previewAccept(fs, d);
  assert.equal(p.ok, false);
  assert.deepEqual(p.errors, ["Reword pick: /steps/@pick/action changed in use-cases/uc-a-01.json"]);
  assert.deepEqual(fs[A].steps[1].action, "Pick someone.", "input untouched");
});

test("groups are checked in order against the files as earlier ready groups leave them", () => {
  const d = { id: "d-g", created: "x", summary: "s", answers: [], groups: [
    { label: "x", ops: [{ op: "add", file: A, path: "/extensions", value: [extX] }] },
    { label: "x again", ops: [{ op: "add", file: A, path: "/extensions/-", value: extX }] },
    { label: "reword x", ops: [{ op: "replace", file: A, path: "/extensions/@x/when", base: "The name is empty", value: "No name" }] },
  ] };
  const s = draftState(files(), d);
  assert.equal(s.state, "stale");
  assert.deepEqual(s.groups.map((g) => g.ok), [true, false, true]);
  assert.deepEqual(s.groups[1].reasons, ["x already exists in /extensions of use-cases/uc-a-01.json"]);
});

test("previewAccept is pure and lists the writes, closes and validation errors", () => {
  const fs = files();
  const p = previewAccept(fs, draftX());
  assert.equal(p.ok, true);
  assert.deepEqual(p.writes, [A]);
  assert.deepEqual(p.closes, ["uc-a-01:input:name@open"]);
  assert.deepEqual(p.errors, []);
  assert.deepEqual(fs, files());
  assert.deepEqual(p.files[A].extensions[0].id, "x");
});

test("accept the rest applies the groups that still apply and keeps the stale one in the folder", async () => {
  const d = { id: "d-r", created: "x", summary: "s", answers: ["uc-a-01:input:name@open"], groups: [
    { label: "Extension x", ops: [{ op: "add", file: A, path: "/extensions", value: [extX] }] },
    { label: "Reword pick", ops: [{ op: "replace", file: A, path: "/steps/@pick/action", base: "Pick Bea.", value: "Pick." }] },
  ] };
  const dir = await product([d]);
  const all = await acceptDraft(dir, "d-r");
  assert.equal(all.ok, false);
  assert.ok(all.errors.some((e) => /Reword pick: \/steps\/@pick\/action changed/.test(e)), all.errors.join("; "));
  assert.deepEqual(await disk(dir, A), ucA(), "nothing written");
  const r = await acceptDraft(dir, "d-r", { rest: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual((await disk(dir, A)).extensions.map((e) => e.id), ["x"]);
  const left = await disk(dir, "drafts/d-r/draft.json");
  assert.deepEqual(left.groups.map((g) => g.label), ["Reword pick"]);
  const [h] = await readHistory(dir);
  assert.deepEqual(h.groups, [0]);
  assert.deepEqual(h.draft.groups.map((g) => g.label), ["Extension x", "Reword pick"]);
  await rm(dir, { recursive: true });
});

test("reject records the reason, deletes the folder, and rejectedReasons returns it per answered key", async () => {
  const dir = await product([draftX()]);
  const r = await rejectDraft(dir, "d-x", "Not this way");
  assert.equal(r.ok, true);
  assert.equal(await exists(join(dir, "drafts", "d-x", "draft.json")), false);
  const h = await readHistory(dir);
  assert.equal(h[0].type, "reject");
  assert.equal(h[0].reason, "Not this way");
  assert.equal(h[0].draft.id, "d-x");
  assert.deepEqual(rejectedReasons(h), { "uc-a-01:input:name@open": "Not this way" });
  const later = [...h, { type: "reject", draft: draftX(), reason: "Still no" }];
  assert.deepEqual(rejectedReasons(later), { "uc-a-01:input:name@open": "Still no" });
  assert.equal((await rejectDraft(dir, "d-x")).ok, false);
  await rm(dir, { recursive: true });
});

test("undo is refused when a later change relies on it", async () => {
  const dir = await product([draftX({ groups: [{ label: "Extension x", ops: [{ op: "add", file: A, path: "/extensions/-", value: extX }] }] })]);
  await writeFile(join(dir, A), toText({ ...ucA(), extensions: [] }));
  assert.equal((await acceptDraft(dir, "d-x")).ok, true);
  const y = { id: "y", at: "pick", when: "Alex is gone", steps: [{ actor: "sam", action: "Go back." }], end: { rejoin: "x.1" } };
  await writeDraft(dir, { id: "d-y", created: "x", summary: "y", answers: [], groups: [{ label: "Extension y", ops: [{ op: "add", file: A, path: "/extensions/-", value: y, refs: ["#/extensions/@x"] }] }] });
  assert.equal((await acceptDraft(dir, "d-y")).ok, true);
  const before = await readFiles(dir);
  const [hx] = await readHistory(dir);
  const r = await undoAccept(dir, hx.id);
  assert.equal(r.ok, false);
  assert.match(r.error, /rejoin x\.1 unknown/);
  assert.deepEqual((await readFiles(dir)).files, before.files, "files unchanged");
  assert.equal(await exists(join(dir, "drafts", "d-x", "draft.json")), false);
  assert.equal((await readHistory(dir)).length, 2);
  await rm(dir, { recursive: true });
});

test("undo of the last accept restores the files and the draft folder", async () => {
  const dir = await product([draftX()]);
  const a = await acceptDraft(dir, "d-x");
  const u = await undoAccept(dir, a.historyEntry.id);
  assert.equal(u.ok, true, JSON.stringify(u));
  assert.deepEqual(u.writes, [A]);
  assert.deepEqual(await disk(dir, A), ucA());
  assert.deepEqual(await disk(dir, "drafts/d-x/draft.json"), draftX());
  const [d] = await readDrafts(dir);
  assert.equal(draftState((await readFiles(dir)).files, d).state, "ready");
  const h = await readHistory(dir);
  assert.equal(h[1].type, "undo");
  assert.equal(h[1].of, a.historyEntry.id);
  assert.equal((await undoAccept(dir, a.historyEntry.id)).ok, false, "an accept is undone once");
  await rm(dir, { recursive: true });
});

test("a malformed draft is invalid, not fatal", async () => {
  const dir = await product([draftX()]);
  await writeDraft(dir, { id: "d-bad" }, "{ nope");
  await writeDraft(dir, { id: "d-op", created: "x", summary: "s", answers: [], groups: [{ label: "g", ops: [{ op: "frobnicate", file: A, path: "/x" }] }] });
  await writeDraft(dir, { id: "d-shape", summary: "s", answers: [], groups: "no" });
  await mkdir(join(dir, "drafts", "d-other"));
  await writeFile(join(dir, "drafts", "d-other", "draft.json"), toText({ id: "d-else", created: "x", summary: "s", answers: [], groups: [] }));
  await mkdir(join(dir, "drafts", "d-empty"));
  await writeFile(join(dir, "drafts", "notes.txt"), "not a folder");
  const ds = await readDrafts(dir);
  const by = Object.fromEntries(ds.map((d) => [d.id, d]));
  assert.deepEqual(Object.keys(by).sort(), ["d-bad", "d-empty", "d-op", "d-other", "d-shape", "d-x"]);
  for (const id of ["d-bad", "d-empty", "d-op", "d-other", "d-shape"]) {
    assert.equal(by[id].state, "invalid", id);
    assert.match(by[id].error, /draft\.json/, id);
  }
  assert.match(by["d-op"].error, /unknown op frobnicate/);
  assert.equal(by["d-x"].state, undefined);
  assert.equal(draftState(files(), by["d-x"]).state, "ready");
  assert.equal(draftState(files(), by["d-op"]).state, "invalid");
  const acc = await acceptDraft(dir, "d-op");
  assert.equal(acc.ok, false);
  assert.match(acc.errors[0], /unknown op frobnicate/);
  assert.deepEqual(await readDrafts(join(dir, "nowhere")), []);
  await rm(dir, { recursive: true });
});

test("a draft adding a step with an unknown screen is refused with the validation error", async () => {
  const d = { id: "d-s", created: "x", summary: "s", answers: [], groups: [
    { label: "Step", ops: [{ op: "insert", file: A, path: "/steps", after: "open", value: { id: "look", actor: "sam", action: "Look.", screen: "Nowhere" } }] }] };
  const dir = await product([d]);
  const p = previewAccept(files(), d);
  assert.equal(p.ok, false);
  assert.ok(p.errors.some((e) => /uc-a-01 look: screen Nowhere not declared/.test(e)), p.errors.join("; "));
  const r = await acceptDraft(dir, "d-s");
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /screen Nowhere not declared/.test(e)));
  assert.deepEqual(await disk(dir, A), ucA());
  assert.equal(await exists(join(dir, "drafts", "d-s", "draft.json")), true);
  assert.equal((await readHistory(dir)).length, 0);
  await rm(dir, { recursive: true });
});

// ---- journeys draft check

const exec = promisify(execFile);
const CLI = fileURLToPath(new URL("../cli/journeys.mjs", import.meta.url));
const run = (args) => exec(process.execPath, [CLI, ...args]).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));

test("draft check prints each group's state; exit 1 when stale, invalid or adding errors", async () => {
  const dir = await product([draftX()]);
  const ok = await run(["draft", "check", join(dir, "drafts", "d-x")]);
  assert.equal(ok.code, 0, ok.stderr);
  assert.match(ok.stdout, /^ready +Extension x$/m);
  assert.match(ok.stdout, /closes uc-a-01:input:name@open/);
  await writeDraft(dir, { id: "d-p", created: "x", summary: "s", answers: [], groups: [
    { label: "Reword pick", ops: [{ op: "replace", file: A, path: "/steps/@pick/action", base: "Pick Bea.", value: "Pick." }] }] });
  const stale = await run(["draft", "check", join(dir, "drafts", "d-p")]);
  assert.equal(stale.code, 1);
  assert.match(stale.stdout, /^stale +Reword pick: \/steps\/@pick\/action changed in use-cases\/uc-a-01\.json$/m);
  await writeDraft(dir, { id: "d-s", created: "x", summary: "s", answers: [], groups: [
    { label: "Step", ops: [{ op: "insert", file: A, path: "/steps", after: "open", value: { id: "look", actor: "sam", action: "Look.", screen: "Nowhere" } }] }] });
  const bad = await run(["draft", "check", join(dir, "drafts", "d-s")]);
  assert.equal(bad.code, 1);
  assert.match(bad.stderr, /error +uc-a-01 look: screen Nowhere not declared/);
  await writeDraft(dir, { id: "d-bad" }, "{");
  const inv = await run(["draft", "check", join(dir, "drafts", "d-bad")]);
  assert.equal(inv.code, 1);
  assert.match(inv.stderr, /invalid/);
  assert.equal((await run(["draft", "--help"])).code, 0);
  await rm(dir, { recursive: true });
});

test("a draft whose replace or remove has no base is invalid: it could overwrite the owner's change", async () => {
  const dir = await product([draftX()]);
  await writeDraft(dir, { id: "d-nobase", created: "x", summary: "s", answers: [], groups: [{ label: "g", ops: [{ op: "replace", file: A, path: "/title", value: "New" }] }] });
  await writeDraft(dir, { id: "d-noremove", created: "x", summary: "s", answers: [], groups: [{ label: "g", ops: [{ op: "remove", file: A, path: "/title" }] }] });
  const by = Object.fromEntries((await readDrafts(dir)).map((d) => [d.id, d]));
  assert.equal(by["d-nobase"].state, "invalid");
  assert.match(by["d-nobase"].error, /replace in g needs a base/);
  assert.equal(by["d-noremove"].state, "invalid");
  assert.match(by["d-noremove"].error, /remove in g needs a base/);
});
