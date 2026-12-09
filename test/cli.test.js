// CLI behaviour that needs no browser: per-command help, and what serve listens on and prints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, cp } from "node:fs/promises";
import { tmpdir, networkInterfaces } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { get } from "node:http";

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
  for (const c of ["init", "status", "validate", "serve", "check", "build", "split", "join", "export", "results", "batch", "comments", "drift"]) {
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
