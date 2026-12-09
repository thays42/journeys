import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyReview, importComments, cleanComment, loadReview, saveReview, reviewFile, batchSlug } from "../src/review.js";

const CLI = fileURLToPath(new URL("../cli/journeys.mjs", import.meta.url));
const cli = (cwd, ...a) => execFileSync(process.execPath, [CLI, ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const empty = { batch: "b", comments: [] };
const add = (r, extra = {}) => applyReview(r, { op: "add", comment: { journey: "j-a-01", step: 1, text: "Bigger button", ...extra } });

test("applyReview: add, reply, status; ids and fields are cleaned", () => {
  let r = add(empty, { id: "evil", status: "resolved", extra: "x", element: { anchor: "fab", rect: [1, 2, 3, 4], junk: 1 } });
  const c = r.comments[0];
  assert.match(c.id, /^c-[a-z0-9]+$/);
  assert.notEqual(c.id, "evil");
  assert.equal(c.status, "open");
  assert.equal(c.extra, undefined);
  assert.deepEqual(c.element, { anchor: "fab", selector: null, text: null, rect: [1, 2, 3, 4] });
  assert.equal(empty.comments.length, 0, "input is not changed");
  r = applyReview(r, { op: "reply", id: c.id, text: "Done", author: "Claude", status: "addressed" });
  assert.equal(r.comments[0].status, "addressed");
  assert.deepEqual(r.comments[0].replies.map((x) => [x.author, x.text, x.status]), [["Claude", "Done", "addressed"]]);
  r = applyReview(r, { op: "status", id: c.id, status: "resolved" });
  assert.equal(r.comments[0].status, "resolved");
  assert.throws(() => applyReview(r, { op: "reply", id: "c-none", text: "x" }), /No comment/);
  assert.throws(() => applyReview(r, { op: "status", id: c.id, status: "done" }), /status must be/);
  assert.throws(() => add(empty, { text: "" }), /journey and text/);
});

test("importComments merges by id: new comments and new replies only", () => {
  const base = add(empty);
  const id = base.comments[0].id;
  const local = applyReview(add(base, { text: "Second" }), { op: "reply", id, text: "+1" });
  const once = importComments(base, local.comments);
  assert.equal(once.added, 1);
  assert.equal(once.replies, 1);
  const twice = importComments(once.review, local.comments);
  assert.equal(twice.added + twice.replies, 0);
  assert.equal(twice.review.comments.length, 2);
  assert.throws(() => cleanComment({ text: "x" }), /journey/);
});

test("review files: one per batch, missing file is empty", async () => {
  const dir = await mkdtemp(join(tmpdir(), "je-rv-"));
  assert.equal(batchSlug("feature/due dates"), "feature-due-dates");
  assert.deepEqual((await loadReview(dir, "feature/x")).comments, []);
  await saveReview(dir, add({ batch: "feature/x", comments: [] }));
  assert.equal(JSON.parse(await readFile(reviewFile(dir, "feature/x"), "utf8")).comments.length, 1);
  assert.equal((await loadReview(dir, "feature/x")).batch, "feature/x");
});

async function project() {
  const dir = await mkdtemp(join(tmpdir(), "je-rvc-"));
  await mkdir(join(dir, ".journeys", "journeys"), { recursive: true });
  await writeFile(join(dir, ".journeys", "project.json"), JSON.stringify({ version: 1, project: { name: "X" }, actors: { user: { label: "U" } }, surfaces: {}, screens: {} }));
  await writeFile(join(dir, ".journeys", "journeys", "j-a-01.json"), JSON.stringify({ id: "j-a-01", title: "A", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" },
    steps: [{ actor: "user", action: "Tap add.", beats: [{ hold: 100 }, { tap: "fab" }] }] }));
  return dir;
}

test("CLI comments: list, import, reply --status, --all and --json", async () => {
  const dir = await project();
  const file = join(dir, "clip.json");
  const local = add(empty, { beat: 1, element: { anchor: "fab", text: "+" } });
  await writeFile(file, JSON.stringify({ journeysReview: 1, batch: "default", comments: local.comments }));
  assert.match(cli(dir, "comments", "import", file), /Imported 1 comment and 0 replies/);
  const id = local.comments[0].id;
  const list = cli(dir, "comments");
  assert.match(list, /1 open, 0 addressed, 0 resolved/);
  assert.match(list, new RegExp(`${id}\\s+open\\s+j-a-01 · step 1 · beat 2 \\(tap\\)`));
  assert.match(list, /element: anchor "fab" "\+"/);
  assert.match(list, /step: user: Tap add\./);
  assert.match(cli(dir, "comments", "reply", id, "Made it 56px.", "--status", "addressed"), /marked it addressed/);
  const json = JSON.parse(cli(dir, "comments", "--json"));
  assert.equal(json.comments[0].status, "addressed");
  assert.equal(json.comments[0].replies[0].author, "Claude");
  cli(dir, "comments", "reply", id, "ok", "--status", "resolved", "--author", "PM");
  assert.doesNotMatch(cli(dir, "comments"), new RegExp(id));
  assert.match(cli(dir, "comments", "--all"), new RegExp(`${id}\\s+resolved`));
});

test("serve /__review__ writes comments, and refuses other origins", async () => {
  const dir = await project();
  const port = 4700 + Math.floor(Math.random() * 200);
  const p = spawn(process.execPath, [CLI, "serve", "--port", String(port)], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((res, rej) => { p.stdout.on("data", (d) => /Journeys:/.test(d) && res()); p.on("exit", rej); });
    const u = `http://localhost:${port}/__review__`;
    const body = JSON.stringify({ op: "add", comment: { journey: "j-a-01", step: 1, text: "From the page" } });
    const ok = await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).comments.length, 1);
    assert.equal((await fetch(u, { method: "POST", headers: { "content-type": "text/plain" }, body })).status, 403);
    assert.equal((await fetch(u, { method: "POST", headers: { "content-type": "application/json", origin: "http://evil.example" }, body })).status, 403);
    // Writes in quick succession all land.
    await Promise.all([1, 2, 3].map((n) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "add", comment: { journey: "j-a-01", text: "n" + n } }) })));
    assert.equal((await loadReview(join(dir, ".journeys"), "default")).comments.length, 4);
    const page = await (await fetch(`http://localhost:${port}/`)).text();
    const extras = await (await fetch(`http://localhost:${port}${JSON.parse(page.match(/window.JOURNEYS=(.*?)<\/script>/)[1]).extrasUrl}`)).json();
    assert.equal(extras.review.writable, true);
    assert.equal(extras.review.comments.length, 4);
  } finally { p.kill(); }
});
