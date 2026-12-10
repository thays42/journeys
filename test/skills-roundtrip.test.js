// The author skill's worked draft, followed to the letter: draft check, Accept through the server the explorer talks
// to, then validate and coverage. And the queue round trip the work skill describes: a request from the explorer,
// queue next, queue done with the draft, and the draft linked to the request in /__product__.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createAppServer } from "../src/product/app-server.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "cli", "journeys.mjs");

/** The first ```json block after the heading "## Worked example" in skills/author/SKILL.md. */
async function workedExample() {
  const text = await readFile(join(ROOT, "skills", "author", "SKILL.md"), "utf8");
  const at = text.indexOf("\n## Worked example");
  assert.ok(at >= 0, "skills/author/SKILL.md has no '## Worked example' heading");
  const m = /```json\n([\s\S]*?)\n```/.exec(text.slice(at));
  assert.ok(m, "no ```json block after '## Worked example'");
  return JSON.parse(m[1]);
}

const run = (cwd, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });
const out = (r) => `${r.stdout}\n${r.stderr}`;

/** A fresh copy of examples/todo with the explorer's server on it. */
async function start() {
  const root = await mkdtemp(join(tmpdir(), "journeys-roundtrip-"));
  await cp(join(ROOT, "examples", "todo"), root, { recursive: true });
  const dir = join(root, ".journeys");
  const app = createAppServer(dir);
  const server = createServer((req, res) => app.handle(req, res));
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const stop = async () => {
    app.close();
    server.closeAllConnections?.();
    await new Promise((ok) => server.close(ok));
    // queue next started a heartbeat process for this test's pid: stop it.
    try {
      const w = JSON.parse(await readFile(join(dir, "requests", ".worker"), "utf8"));
      if (w.hb) process.kill(w.hb);
    } catch { /* none, or already gone */ }
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  };
  return { root, dir, base, stop };
}

/** The author skill's worked draft was written when only Sam ticked tasks. Since the example added the
 * collaboration use cases, Alex ticks tasks too, so the rule asks object:task:done ("while held") in Capture a task
 * and after:task:done no longer comes up there. Put the copy back to the case the skill describes: Alex is not
 * another person in Capture a task. */
async function asInTheAuthorSkill(dir) {
  const file = join(dir, "use-cases", "uc-tasks-01.json");
  const uc = JSON.parse(await readFile(file, "utf8"));
  uc.personas = ["sam", "alex"];
  delete uc.decisions["object:task:done"];
  await writeFile(file, JSON.stringify(uc, null, 2) + "\n");
}

const get = async (base, path) => (await fetch(base + path)).json();
const post = async (base, path, body) => {
  const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};

async function writeDraft(dir, draft) {
  await mkdir(join(dir, "drafts", draft.id), { recursive: true });
  await writeFile(join(dir, "drafts", draft.id, "draft.json"), JSON.stringify(draft, null, 2) + "\n");
}

const coverage = (root) => {
  const r = run(root, "coverage", "uc-tasks-01", "--json");
  assert.equal(r.status, 0, out(r));
  return JSON.parse(r.stdout).useCases["uc-tasks-01"];
};

test("the author skill's worked draft passes draft check and accepts through the server", async () => {
  const draft = await workedExample();
  assert.equal(draft.id, "done-at-once");
  const s = await start();
  await asInTheAuthorSkill(s.dir);
  try {
    const before = coverage(s.root);
    assert.equal(before.candidates.find((c) => c.key === "after:task:done").status, "open");

    await writeDraft(s.dir, draft);
    const check = run(s.root, "draft", "check", `.journeys/drafts/${draft.id}`);
    assert.equal(check.status, 0, out(check));
    assert.match(check.stdout, /ready\s+Extension done-at-once/);
    assert.match(check.stdout, /closes uc-tasks-01:after:task:done/);

    // The explorer sees it as a ready draft, then sends Accept as store.draft("accept", id) does.
    const p = await get(s.base, "/__product__");
    assert.equal(p.drafts.find((d) => d.id === draft.id).state, "ready");
    const a = await post(s.base, "/__draft__", { action: "accept", id: draft.id });
    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal(a.body.ok, true);
    assert.deepEqual(a.body.writes, ["use-cases/uc-tasks-01.json"]);
    assert.ok(a.body.closes.includes("uc-tasks-01:after:task:done"), JSON.stringify(a.body.closes));
    assert.equal(a.body.history.type, "accept");

    const v = run(s.root, "validate");
    assert.equal(v.status, 0, out(v));
    assert.match(v.stdout, /\b0 errors\b/);

    const after = coverage(s.root);
    assert.equal(after.extensions, before.extensions + 1);
    assert.ok(after.scenarios.some(([name]) => name === "done-at-once"), JSON.stringify(after.scenarios));
    assert.equal(after.candidates.find((c) => c.key === "after:task:done").status, "handled");
    const uc = JSON.parse(await readFile(join(s.dir, "use-cases", "uc-tasks-01.json"), "utf8"));
    assert.equal(uc.extensions.at(-1).id, "done-at-once");
    assert.equal((await get(s.base, "/__product__")).drafts.some((d) => d.id === draft.id), false);
  } finally { await s.stop(); }
});

test("a request from the explorer, claimed with queue next and answered with queue done --draft, links its draft", async () => {
  const s = await start();
  try {
    // The example ships one queued request; cancel it as the owner would, so queue next claims ours.
    const shipped = (await get(s.base, "/__product__")).requests.filter((r) => r.status === "queued");
    for (const r of shipped) assert.equal((await post(s.base, "/__request__", { action: "cancel", id: r.id })).status, 200);

    const c = await post(s.base, "/__request__", {
      action: "create", kind: "draft-extension",
      scope: { useCase: "uc-tasks-01", step: "save", candidates: ["after:task:done"] },
      text: "Draft an extension for: Sam does the task at once.",
    });
    assert.equal(c.status, 200, JSON.stringify(c.body));
    const id = c.body.request.id;

    const pid = String(process.pid);
    const next = run(s.root, "queue", "next", "--pid", pid);
    assert.equal(next.status, 0, out(next));
    const claimed = JSON.parse(next.stdout);
    assert.equal(claimed.id, id);
    assert.equal(claimed.status, "working");

    // The work skill: the draft folder and id are the request id, and the draft names its request.
    const draft = { ...(await workedExample()), id, request: id };
    await writeDraft(s.dir, draft);
    const done = run(s.root, "queue", "done", id, "--draft", join(s.dir, "drafts", id), "--pid", pid);
    assert.equal(done.status, 0, out(done));
    assert.match(done.stdout, new RegExp(`done ${id}`));

    const p = await get(s.base, "/__product__");
    const r = p.requests.find((x) => x.id === id);
    assert.equal(r.status, "done");
    assert.equal(r.draft, id);
    const d = p.drafts.find((x) => x.id === id);
    assert.ok(d, JSON.stringify(p.drafts.map((x) => x.id)));
    assert.equal(d.request, id);
    assert.equal(d.state, "ready");
    assert.ok(p.inbox.items.some((it) => it.key === `draft:${id}`));
    assert.ok(!p.inbox.items.some((it) => it.key === `request:${id}`));
  } finally { await s.stop(); }
});
