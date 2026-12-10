// CLI behaviour that needs no browser: per-command help, and what serve listens on and prints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, cp, readFile, readdir } from "node:fs/promises";
import { tmpdir, networkInterfaces } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { get } from "node:http";
import { writeFile } from "node:fs/promises";
import { readGolden } from "./helpers/golden.js";

const exec = promisify(execFile);
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(ROOT, "cli", "journeys.mjs");
const run = (args, cwd = ROOT) => exec(process.execPath, [CLI, ...args], { cwd }).then((r) => ({ code: 0, ...r }), (e) => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));

/** Start serve, wait for its first line, hand it to fn, stop it. */
async function withServe(args, cwd, fn) {
  const child = spawn(process.execPath, [CLI, "serve", ...args], { cwd, stdio: ["ignore", "pipe", "pipe"] });
  try {
    const line = await new Promise((ok, no) => {
      let out = "", err = "";
      child.stdout.on("data", (c) => { out += c; const l = out.split("\n").find((x) => x.startsWith("Journeys: ")); if (l) ok(l); });
      child.stderr.on("data", (c) => { err += c; });
      child.on("exit", (code) => no(new Error(`serve exited ${code}: ${out}${err}`)));
    });
    return await fn(line, /^Journeys: (\S+)/.exec(line)[1]);
  } finally { child.kill(); }
}
const status = (url) => new Promise((ok) => { get(url, (res) => { res.resume(); ok(res.statusCode); }).on("error", (e) => ok(e.code)); });

test("help: every command answers --help, -h and `help <command>` with its own usage", async () => {
  for (const c of ["init", "history", "status", "validate", "coverage", "serve", "check", "build", "split", "join", "export", "results", "batch", "comments", "drift"]) {
    const r = await run([c, "--help"]);
    assert.equal(r.code, 0, c);
    assert.match(r.stdout, new RegExp(`^Usage: journeys ${c}\\b`), c);
    assert.equal((await run([c, "-h"])).stdout, r.stdout, c);
    assert.equal((await run(["help", c])).stdout, r.stdout, c);
  }
  const serve = (await run(["serve", "--help"])).stdout;
  assert.match(serve, /--host HOST +Address to listen on\. Default 127\.0\.0\.1/);
  assert.match(serve, /0\.0\.0\.0 listens on every interface/);
  assert.match((await run(["check", "--help"])).stdout, /--shots DIR/);
  const drift = (await run(["drift", "--help"])).stdout;
  assert.match(drift, /--no-pace +Walk at full speed and still save the run\. JOURNEYS_PACE=0/);
  assert.match(drift, /--no-capture +Do not save screenshots and video\. The walk is then never paced/);
  assert.match((await run(["export", "--help"])).stdout, /JOURNEYS_PACE=0/);
  // --help anywhere on the line, and it does nothing else.
  assert.match((await run(["serve", "examples/todo", "--port", "0", "--help"])).stdout, /^Usage: journeys serve/);
  // The overview lists every command and says where the detail is.
  const all = await run(["--help"]);
  assert.equal(all.code, 0);
  assert.match(all.stdout, /^ {2}check +\[path\]/m);
  assert.match(all.stdout, /journeys <command> --help/);
  assert.equal((await run(["nope"])).code, 2);
});

test("serve: listens on 127.0.0.1 by default and prints the URL it answers on", async () => {
  await withServe(["examples/todo", "--port", "0", "--no-compare"], ROOT, async (line, url) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.doesNotMatch(url, /:0\//, "the port printed is the one it got");
    assert.equal(await status(url), 200);
    // Not reachable on another address of this machine.
    const lan = Object.values(networkInterfaces()).flat().find((a) => a && a.family === "IPv4" && !a.internal);
    if (lan) assert.equal(await status(url.replace("127.0.0.1", lan.address)), "ECONNREFUSED");
  });
});

test("serve: --host 0.0.0.0 listens on every interface and says so", async () => {
  await withServe(["examples/todo", "--port", "0", "--host", "0.0.0.0", "--no-compare"], ROOT, async (line, url) => {
    assert.match(url, /^http:\/\/localhost:\d+\/$/);
    assert.match(line, /listening on every interface/);
    assert.equal(await status(url.replace("localhost", "127.0.0.1")), 200);
  });
});

test("serve: no batch label, and no batch for the explorer, on the base branch; both on a branch", async () => {
  const dir = await mkdtemp(join(tmpdir(), "je-cli-"));
  const git = (...a) => exec("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { cwd: dir });
  await cp(join(ROOT, "examples", "todo"), dir, { recursive: true });
  await git("init", "-q", "-b", "main");
  await git("add", "-A");
  await git("commit", "-q", "-m", "first journeys");
  const extras = (url) => new Promise((ok) => get(url + "data/.journeys/__extras__.json", (res) => { let b = ""; res.on("data", (c) => { b += c; }); res.on("end", () => ok(JSON.parse(b))); }));
  await withServe(["--port", "0"], dir, async (line, url) => {
    assert.doesNotMatch(line, /batch:/);
    assert.equal((await extras(url)).batch, undefined);
  });
  await git("checkout", "-q", "-b", "proposal");
  await withServe(["--port", "0"], dir, async (line, url) => {
    assert.match(line, /batch: proposal vs main @ [0-9a-f]{7}/);
    assert.equal((await extras(url)).batch.name, "proposal");
  });
});

// ---- the product model (a folder with use-cases/)

const PARKING = join("test", "fixtures", "stress", "parking");

test("validate on a product fixture exits 0 and prints counts", async () => {
  const r = await run(["validate", PARKING]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^6 use cases, 0 errors, \d+ warnings$/m);
});

test("validate exits 1 on a broken use case file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-cli-"));
  await cp(join(ROOT, PARKING), dir, { recursive: true });
  await writeFile(join(dir, ".journeys", "use-cases", "uc-park-02.json"), "{");
  const r = await run(["validate", dir]);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /uc-park-02\.json/);
});

test("coverage --json --raw equals derive() and the golden file", async () => {
  const r = await run(["coverage", PARKING, "--json", "--raw"]);
  assert.equal(r.code, 0, r.stderr);
  const d = JSON.parse(r.stdout);
  for (const u of Object.values(d.useCases)) { delete u.extensions; for (const c of u.candidates) delete c.question; }
  assert.deepEqual(d, await readGolden("parking", { raw: true }));
});

test("coverage lists open questions and unpredicted extensions, for one use case or all", async () => {
  const all = await run(["coverage", PARKING, "--raw"]);
  assert.equal(all.code, 0, all.stderr);
  assert.match(all.stdout, /^uc-park-\d+ +\S+ +object:/m);
  assert.match(all.stdout, /^Unpredicted:$/m);
  const one = await run(["coverage", PARKING, "uc-park-02", "--raw"]);
  assert.ok(!/^uc-park-01 /m.test(one.stdout));
});

test("status lists every use case with layers and counts", async () => {
  const r = await run(["status", PARKING]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /uc-park-02 .* ext \d+ +open \d+ +unpredicted \d+/);
  assert.match(r.stdout, /^Total: \d+ extensions, \d+ open, \d+ dismissed, \d+ unpredicted$/m);
});

test("init in an empty folder writes a minimal product model that validates", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-init-"));
  const r = await run(["init", "--name", "Street parking"], dir);
  assert.equal(r.code, 0, r.stderr);
  const project = JSON.parse(await readFile(join(dir, ".journeys", "project.json"), "utf8"));
  assert.deepEqual(project, { project: { name: "Street parking" } });
  assert.deepEqual(await readdir(join(dir, ".journeys", "use-cases")), []);
  assert.match(await readFile(join(dir, ".journeys", ".gitignore"), "utf8"), /^requests\/$/m);
  const v = await run(["validate"], dir);
  assert.equal(v.code, 0, v.stderr);
  assert.match(v.stdout, /^0 use cases, 0 errors/m);
  assert.equal((await run(["init"], dir)).code, 1, "a second init refuses");
});

test("history prints entries newest first, one line each", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-hist-"));
  await cp(join(ROOT, PARKING), dir, { recursive: true });
  const lines = [
    { type: "edit", file: "use-cases/uc-park-02.json", op: { op: "replace", file: "use-cases/uc-park-02.json", path: "/title" }, id: "h-1", at: "2026-12-10T10:00:00.000Z" },
    { type: "accept", draft: { id: "d-1" }, groups: [0], writes: ["project.json", "use-cases/uc-park-01.json"], id: "h-2", at: "2026-12-10T10:01:00.000Z" },
    { type: "reject", draft: { id: "d-2" }, reason: "not now", id: "h-3", at: "2026-12-10T10:02:00.000Z" },
    { type: "undo", of: "h-2", id: "h-4", at: "2026-12-10T10:03:00.000Z" },
    { type: "reply", request: "rq-20261210-0001", id: "h-5", at: "2026-12-10T10:04:00.000Z" },
    { type: "discard", request: "rq-20261210-0002", id: "h-6", at: "2026-12-10T10:05:00.000Z" },
  ];
  await writeFile(join(dir, ".journeys", "history.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  const r = await run(["history"], dir);
  assert.equal(r.code, 0, r.stderr);
  const out = r.stdout.trim().split("\n");
  assert.equal(out.length, 6);
  assert.match(out[0], /^\d{4}-\d\d-\d\d \d\d:\d\d +discard +discard rq-20261210-0002$/);
  assert.match(out[1], /reply rq-20261210-0001$/);
  assert.match(out[2], /undo h-2$/);
  assert.match(out[3], /reject draft d-2: not now$/);
  assert.match(out[4], /accept draft d-1 \(2 files\)$/);
  assert.match(out[5], /edit use-cases\/uc-park-02\.json \/title$/);
  assert.equal((await run(["history", "-n", "2"], dir)).stdout.trim().split("\n").length, 2);
  const json = JSON.parse((await run(["history", "--json"], dir)).stdout);
  assert.deepEqual(json.map((e) => e.id), ["h-6", "h-5", "h-4", "h-3", "h-2", "h-1"]);
  const empty = await mkdtemp(join(tmpdir(), "jp-hist-"));
  await run(["init"], empty);
  assert.match((await run(["history"], empty)).stdout, /^No history yet\./);
});
