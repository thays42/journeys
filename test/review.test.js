import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyReview, importComments, cleanComment, loadReview, saveReview, reviewFile } from "../src/review.js";

const CLI = fileURLToPath(new URL("../cli/journeys.mjs", import.meta.url));
const cli = (cwd, ...a) => execFileSync(process.execPath, [CLI, ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const empty = { comments: [] };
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
  assert.throws(() => add(empty, { text: "" }), /use case and text/);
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
  assert.throws(() => cleanComment({ text: "x" }), /use case/);
});

test("review file: one file, review/comments.json; missing file is empty", async () => {
  const dir = await mkdtemp(join(tmpdir(), "je-rv-"));
  assert.deepEqual((await loadReview(dir)).comments, []);
  await saveReview(dir, add({ comments: [] }));
  assert.equal(reviewFile(dir), join(dir, "review", "comments.json"));
  assert.equal(JSON.parse(await readFile(reviewFile(dir), "utf8")).comments.length, 1);
});

async function project() {
  const dir = await mkdtemp(join(tmpdir(), "je-rvc-"));
  await mkdir(join(dir, ".journeys", "use-cases"), { recursive: true });
  await writeFile(join(dir, ".journeys", "project.json"), JSON.stringify({ project: { name: "X" }, personas: { user: { label: "U" } } }));
  await writeFile(join(dir, ".journeys", "use-cases", "uc-a-01.json"), JSON.stringify({ id: "uc-a-01", title: "A", status: "exists", trigger: "t", outcome: "o",
    steps: [{ id: "tap", actor: "user", action: "Tap add.", beats: [{ hold: 100 }, { tap: "fab" }] }] }));
  return dir;
}

test("CLI comments: list, import, reply --status, --all and --json", async () => {
  const dir = await project();
  const file = join(dir, "clip.json");
  const local = applyReview(empty, { op: "add", comment: { useCase: "uc-a-01", step: "tap", text: "Bigger button", beat: 1, element: { anchor: "fab", text: "+" } } });
  await writeFile(file, JSON.stringify({ journeysReview: 1, comments: local.comments }));
  assert.match(cli(dir, "comments", "import", file), /Imported 1 comment and 0 replies/);
  const id = local.comments[0].id;
  const list = cli(dir, "comments");
  assert.match(list, /1 open, 0 addressed, 0 resolved/);
  assert.match(list, new RegExp(`${id}\\s+open\\s+uc-a-01 · step 1 \\(tap\\) · beat 2 \\(tap\\)`));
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
