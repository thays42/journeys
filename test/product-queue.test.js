// The request queue: claim by rename, heartbeat, re-queue cap, done without the claim, cancel with a late draft
// (spec: "Requests", "Claude's side").
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  newRequestId, createRequest, listRequests, claimNext, finish, fail, ask, answer, cancel, retry, markRead, sweep, workerStatus,
} from "../src/product/queue.js";
import { readHistory, toText } from "../src/product/workspace.js";

const T0 = "2026-12-10T10:00:00.000Z";
const at = (s) => new Date(Date.parse(T0) + s * 1000).toISOString();
const dead = () => false;
const alive = () => true;

async function product() {
  const root = await mkdtemp(join(tmpdir(), "journeys-queue-"));
  const dir = join(root, ".journeys");
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), toText({ title: "Todo" }));
  return { root, dir };
}
const req = (dir, n = 0) => createRequest(dir, { scope: { useCase: "uc-a-01" }, kind: "ask", text: `Why ${n}?` }, { now: at(n) });
const one = async (dir, id) => (await listRequests(dir)).find((r) => r.id === id);

test("newRequestId numbers requests per day", () => {
  assert.equal(newRequestId("2026-12-09T23:40:00Z", []), "rq-20261209-0001");
  assert.equal(newRequestId("2026-12-09T23:40:00Z", ["rq-20261209-0007", "rq-20261208-0020", "x"]), "rq-20261209-0008");
});

test("create, then list shows it queued; requests/ is git-ignored", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  assert.equal(r.id, "rq-20261210-0001");
  assert.deepEqual(r, { id: r.id, created: T0, scope: { useCase: "uc-a-01" }, kind: "ask", text: "Why 0?", status: "queued", requeues: 0 });
  assert.deepEqual(JSON.parse(await readFile(join(dir, "requests", `${r.id}.json`), "utf8")), r);
  assert.deepEqual(await listRequests(dir), [r]);
  assert.match(await readFile(join(dir, ".gitignore"), "utf8"), /^requests\/$/m);
  assert.equal((await req(dir, 1)).id, "rq-20261210-0002");
  await rm(root, { recursive: true });
});

test("two workers claim one request: one wins, the other gets null", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  const [a, b] = await Promise.all([claimNext(dir, { pid: 11, now: at(5) }), claimNext(dir, { pid: 12, now: at(5) })]);
  assert.equal([a, b].filter(Boolean).length, 1);
  const won = a || b;
  assert.equal(won.id, r.id);
  assert.equal(won.status, "working");
  assert.equal(won.claimed, at(5));
  assert.deepEqual(await readdir(join(dir, "requests")).then((l) => l.filter((f) => !f.startsWith("."))), [`${r.id}.working.json`]);
  assert.equal((await one(dir, r.id)).status, "working");
  assert.equal(await claimNext(dir, { pid: 13, now: at(6) }), null);
  await rm(root, { recursive: true });
});

test("claimNext takes the oldest queued request", async () => {
  const { root, dir } = await product();
  const first = await req(dir, 0);
  await req(dir, 1);
  assert.equal((await claimNext(dir, { pid: 11, now: at(5) })).id, first.id);
  await rm(root, { recursive: true });
});

test("a stalled request is re-queued, then failed", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  // a live heartbeat and a live worker: not stalled
  await writeFile(join(dir, "requests", ".worker"), JSON.stringify({ pid: 11, at: at(1) }));
  await claimNext(dir, { pid: 11, now: at(1) });
  assert.deepEqual(await sweep(dir, { now: at(60), isAlive: alive }), { requeued: [], failed: [] });
  // the worker's process is gone
  const s1 = await sweep(dir, { now: at(60), isAlive: dead });
  assert.deepEqual(s1, { requeued: [r.id], failed: [] });
  let q = await one(dir, r.id);
  assert.equal(q.status, "queued");
  assert.equal(q.requeues, 1);
  assert.equal(q.note, "stalled, re-queued");
  assert.equal(q.claimedBy, undefined);
  // a heartbeat older than 120 s also counts as stalled
  await claimNext(dir, { pid: 11, now: at(70) });
  assert.equal((await claimNext(dir, { pid: 12, now: at(70) })), null);
  assert.deepEqual(await sweep(dir, { now: at(122), isAlive: alive }), { requeued: [r.id], failed: [] });
  assert.equal((await one(dir, r.id)).requeues, 2);
  // the third stall fails it
  const c = await claimNext(dir, { pid: 11, now: at(130) });
  assert.equal(c.note, undefined);
  assert.deepEqual(await sweep(dir, { now: at(131), isAlive: dead }), { requeued: [], failed: [r.id] });
  q = await one(dir, r.id);
  assert.equal(q.status, "failed");
  assert.equal(q.requeues, 3);
  assert.equal(q.error, "The Claude session stopped 3 times while working on this.");
  assert.equal(await claimNext(dir, { pid: 11, now: at(140) }), null);
  // Retry puts it back with a fresh count
  const back = await retry(dir, r.id);
  assert.equal(back.status, "queued");
  assert.equal(back.requeues, 0);
  assert.equal(back.error, undefined);
  await assert.rejects(retry(dir, r.id), /not failed/);
  await rm(root, { recursive: true });
});

test("a missing heartbeat makes a working request stalled", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: 11, now: at(1) });
  assert.deepEqual(await sweep(dir, { now: at(2), isAlive: alive }), { requeued: [r.id], failed: [] });
  await rm(root, { recursive: true });
});

test("done from a worker that lost the claim is refused and its draft is discarded to History", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: 11, now: at(1) });
  await sweep(dir, { now: at(2), isAlive: dead });
  await claimNext(dir, { pid: 12, now: at(3) });
  await mkdir(join(dir, "drafts", "d-late"), { recursive: true });
  await writeFile(join(dir, "drafts", "d-late", "draft.json"), toText({ id: "d-late", summary: "Late", groups: [] }));
  await assert.rejects(finish(dir, r.id, { pid: 11, draft: "d-late" }), { message: `You no longer hold request ${r.id}` });
  const h = await readHistory(dir);
  assert.equal(h.length, 1);
  assert.equal(h[0].type, "discard");
  assert.equal(h[0].request, r.id);
  assert.equal(h[0].draft.id, "d-late");
  assert.equal(h[0].draft.summary, "Late");
  assert.deepEqual(await readdir(join(dir, "drafts")), []);
  assert.equal((await one(dir, r.id)).status, "working");
  await assert.rejects(fail(dir, r.id, { pid: 11, error: "x" }), /You no longer hold request/);
  await assert.rejects(ask(dir, r.id, { pid: 11, question: "x" }), /You no longer hold request/);
  // the holder finishes
  const done = await finish(dir, r.id, { pid: 12, reply: "Because.", now: at(9) });
  assert.equal(done.status, "done");
  assert.equal(done.reply, "Because.");
  assert.deepEqual(await readdir(join(dir, "requests")).then((l) => l.filter((f) => !f.startsWith("."))), [`${r.id}.json`]);
  await rm(root, { recursive: true });
});

test("fail by the holder", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: 11, now: at(1) });
  const f = await fail(dir, r.id, { pid: 11, error: "Could not read the use case." });
  assert.equal(f.status, "failed");
  assert.equal(f.error, "Could not read the use case.");
  assert.equal((await one(dir, r.id)).status, "failed");
  await rm(root, { recursive: true });
});

test("ask, then answer puts the request back in the queue with the answer", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: 11, now: at(1) });
  const q = await ask(dir, r.id, { pid: 11, question: "Which list?" });
  assert.equal(q.status, "question");
  assert.equal(q.question, "Which list?");
  assert.equal(await claimNext(dir, { pid: 11, now: at(2) }), null);
  const a = await answer(dir, r.id, "The shared one.", { now: at(3) });
  assert.equal(a.status, "queued");
  assert.equal(a.question, undefined);
  assert.deepEqual(a.answers, [{ question: "Which list?", text: "The shared one.", at: at(3) }]);
  await assert.rejects(answer(dir, r.id, "again"), /not asking/);
  const c = await claimNext(dir, { pid: 11, now: at(4) });
  assert.deepEqual(c.answers, a.answers);
  await rm(root, { recursive: true });
});

test("cancel of a working request, then a late done is discarded", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: 11, now: at(1) });
  const c = await cancel(dir, r.id, { now: at(2) });
  assert.equal(c.status, "cancelled");
  assert.deepEqual(await readdir(join(dir, "requests")).then((l) => l.filter((f) => !f.startsWith("."))), [`${r.id}.json`]);
  assert.deepEqual(await finish(dir, r.id, { pid: 11, draft: "d-gone" }), { discarded: true });
  const h = await readHistory(dir);
  assert.equal(h.length, 1);
  assert.equal(h[0].type, "discard");
  assert.equal(h[0].request, r.id);
  assert.equal(h[0].draft.id, "d-gone");
  assert.equal((await one(dir, r.id)).status, "cancelled");
  // cancel of a queued request; unknown and done requests
  const r2 = await req(dir, 1);
  assert.equal((await cancel(dir, r2.id)).status, "cancelled");
  await assert.rejects(cancel(dir, "rq-nope"), /No request rq-nope/);
  await rm(root, { recursive: true });
});

test("workerStatus: listening while the heartbeat is fresh, not after 121 s", async () => {
  const { root, dir } = await product();
  assert.deepEqual(await workerStatus(dir, { now: T0, isAlive: alive }), { listening: false, working: 0 });
  await req(dir);
  await claimNext(dir, { pid: 42, now: T0 });
  await writeFile(join(dir, "requests", ".worker"), JSON.stringify({ pid: 42, at: T0 }));
  assert.deepEqual(await workerStatus(dir, { now: at(60), isAlive: alive }), { listening: true, working: 1, pid: 42, at: T0 });
  assert.equal((await workerStatus(dir, { now: at(121), isAlive: alive })).listening, false);
  assert.equal((await workerStatus(dir, { now: at(60), isAlive: dead })).listening, false);
  await rm(root, { recursive: true });
});

test("markRead moves the reply to History", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: 11, now: at(1) });
  await assert.rejects(markRead(dir, r.id), /not done/);
  await finish(dir, r.id, { pid: 11, reply: "It is open because nobody decided." });
  const e = await markRead(dir, r.id);
  assert.equal(e.type, "reply");
  assert.equal(e.request, r.id);
  assert.equal(e.reply, "It is open because nobody decided.");
  assert.equal(e.text, "Why 0?");
  assert.deepEqual((await readHistory(dir)).map((x) => x.type), ["reply"]);
  assert.deepEqual(await listRequests(dir), []);
  assert.equal(newRequestId(T0, (await readHistory(dir)).map((x) => x.request)), "rq-20261210-0002");
  assert.equal((await req(dir, 1)).id, "rq-20261210-0002");
  await rm(root, { recursive: true });
});

// ---- journeys queue

const exec = promisify(execFile);
const CLI = fileURLToPath(new URL("../cli/journeys.mjs", import.meta.url));
const run = (args, cwd) => exec(process.execPath, [CLI, ...args], { cwd }).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
const NO_PID = "2147483000"; // a pid that is not running, so no heartbeat process is left behind

test("queue next --wait --timeout 1 on an empty queue prints {} and exits 0", async () => {
  const { root } = await product();
  const r = await run(["queue", "next", "--wait", "--timeout", "1", "--pid", NO_PID], root);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout.trim(), "{}");
  await rm(root, { recursive: true });
});

test("queue next claims and prints a request; done needs the claim; list shows the status", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  const n = await run(["queue", "next", "--wait", "--timeout", "5", "--pid", NO_PID], root);
  assert.equal(n.code, 0, n.stderr);
  const got = JSON.parse(n.stdout);
  assert.equal(got.id, r.id);
  assert.equal(got.claimedBy, Number(NO_PID));
  const lost = await run(["queue", "done", r.id, "--pid", "2147483001", "--reply", "x"], root);
  assert.equal(lost.code, 1);
  assert.match(lost.stderr, /You no longer hold request/);
  const d = await run(["queue", "done", r.id, "--pid", NO_PID, "--reply", "Because."], root);
  assert.equal(d.code, 0, d.stderr);
  assert.equal((await one(dir, r.id)).reply, "Because.");
  const l = await run(["queue", "list"], root);
  assert.equal(l.code, 0, l.stderr);
  assert.match(l.stdout, new RegExp(`^${r.id} +done +ask +uc-a-01 +\\S+$`, "m"));
  assert.equal((await run(["queue", "--help"], root)).code, 0);
  await rm(root, { recursive: true });
});

test("queue done --draft refuses a stale or invalid draft", async () => {
  const { root, dir } = await product();
  const r = await req(dir);
  await claimNext(dir, { pid: Number(NO_PID), now: at(1) });
  await mkdir(join(dir, "drafts", "d-bad"), { recursive: true });
  await writeFile(join(dir, "drafts", "d-bad", "draft.json"), "{");
  const bad = await run(["queue", "done", r.id, "--pid", NO_PID, "--draft", join(dir, "drafts", "d-bad")], root);
  assert.equal(bad.code, 1);
  assert.match(bad.stderr, /invalid/);
  assert.equal((await one(dir, r.id)).status, "working");
  await mkdir(join(dir, "drafts", "d-ok"), { recursive: true });
  await writeFile(join(dir, "drafts", "d-ok", "draft.json"), toText({ id: "d-ok", summary: "Nothing", groups: [] }));
  const ok = await run(["queue", "done", r.id, "--pid", NO_PID, "--draft", "d-ok"], root);
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal((await one(dir, r.id)).draft, "d-ok");
  await rm(root, { recursive: true });
});
