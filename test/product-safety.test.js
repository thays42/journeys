// The served folder is the owner's only copy of the model: ids from a request never leave drafts/ or requests/,
// only this machine's page is answered, and wrongly-typed model files are reported, not thrown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createAppServer } from "../src/product/app-server.js";
import { hostAllowed } from "../src/product/server.js";
import { rejectDraft, acceptDraft } from "../src/product/drafts.js";
import { cancel, markRead, retry, finish } from "../src/product/queue.js";
import { validateProduct } from "../src/product/validate.js";
import { toText } from "../src/product/workspace.js";

const CLI = fileURLToPath(new URL("../cli/journeys.mjs", import.meta.url));
const project = () => ({ title: "Todo", personas: { sam: { label: "Sam" } } });
const uc = (over = {}) => ({ id: "uc-a-01", title: "Share", personas: ["sam"], steps: [{ id: "open", actor: "sam", action: "Open the list." }], ...over });

async function folder(useCase = uc()) {
  const root = await mkdtemp(join(tmpdir(), "journeys-safety-"));
  const dir = join(root, ".journeys");
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await mkdir(join(dir, "requests"), { recursive: true });
  await mkdir(join(dir, "drafts"), { recursive: true });
  await mkdir(join(root, "src"));
  await writeFile(join(root, "src", "app.js"), "// the app\n");
  await writeFile(join(dir, "project.json"), toText(project()));
  await writeFile(join(dir, "use-cases", "uc-a-01.json"), toText(useCase));
  return { root, dir, done: () => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }) };
}

async function serve(f) {
  const app = createAppServer(f.dir);
  const server = createServer(app.handle);
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const port = server.address().port;
  const stop = async () => { await app.ready; app.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok)); await f.done(); };
  /** A request with any Host header (fetch cannot set it). */
  const send = (method, path, { host = `127.0.0.1:${port}`, body, headers = {} } = {}) => new Promise((ok, no) => {
    const r = httpRequest({ port, host: "127.0.0.1", method, path, headers: { host, ...(body ? { "content-type": "application/json" } : {}), ...headers } }, (res) => {
      let t = ""; res.on("data", (c) => (t += c)); res.on("end", () => ok({ status: res.statusCode, text: t }));
    });
    r.on("error", no);
    r.end(body ? JSON.stringify(body) : undefined);
  });
  return { port, send, stop };
}

const exists = (f) => stat(f).then(() => true, () => false);

test("a draft id that leaves drafts/ is refused and nothing is removed", async () => {
  const f = await folder();
  try {
    for (const id of ["../..", "..", ".", "a/../..", "..\\..", ""]) {
      const r = await rejectDraft(f.dir, id);
      assert.equal(r.ok, false, id);
      assert.equal((await acceptDraft(f.dir, id)).ok, false, id);
    }
    assert.ok(await exists(join(f.root, "src", "app.js")));
    assert.ok(await exists(join(f.dir, "project.json")));
    assert.ok(await exists(join(f.dir, "drafts")));
  } finally { await f.done(); }
});

test("POST /__draft__ reject with the id ../.. leaves the project folder alone", async () => {
  const f = await folder();
  const s = await serve(f);
  try {
    const r = await s.send("POST", "/__draft__", { body: { action: "reject", id: "../.." } });
    assert.notEqual(JSON.parse(r.text).ok, true);
    assert.ok(await exists(join(f.root, "src", "app.js")));
  } finally { await s.stop(); }
});

test("a request id that leaves requests/ is refused and no model file changes", async () => {
  const f = await folder();
  try {
    const before = await readFile(join(f.dir, "project.json"), "utf8");
    const ucBefore = await readFile(join(f.dir, "use-cases", "uc-a-01.json"), "utf8");
    for (const id of ["../project", "../use-cases/uc-a-01", "..", ""]) {
      await assert.rejects(cancel(f.dir, id), /request/i, id);
      await assert.rejects(markRead(f.dir, id), /request/i, id);
      await assert.rejects(retry(f.dir, id), /request/i, id);
      await assert.rejects(finish(f.dir, id, { pid: 1, reply: "x" }), /request/i, id);
    }
    assert.equal(await readFile(join(f.dir, "project.json"), "utf8"), before);
    assert.equal(await readFile(join(f.dir, "use-cases", "uc-a-01.json"), "utf8"), ucBefore);
  } finally { await f.done(); }
});

test("only a request addressed to this machine is answered: another Host gets 403 on reads, writes and files", async () => {
  const s = await serve(await folder());
  try {
    const evil = "evil.example:4321";
    assert.equal((await s.send("GET", "/__product__", { host: evil })).status, 403);
    assert.equal((await s.send("GET", "/", { host: evil })).status, 403);
    assert.equal((await s.send("GET", "/files/src/app.js", { host: evil })).status, 403);
    const w = await s.send("POST", "/__request__", { host: evil, headers: { origin: `http://${evil}` }, body: { action: "create", text: "x" } });
    assert.equal(w.status, 403);
  } finally { await s.stop(); }
});

test("this machine's names are answered: 127.0.0.1, localhost, [::1], an address on the network, a .local name", async () => {
  const s = await serve(await folder());
  try {
    for (const host of [`127.0.0.1:${s.port}`, `localhost:${s.port}`, `[::1]:${s.port}`, `192.168.1.20:${s.port}`, `my-mac.local:${s.port}`, "LOCALHOST"]) {
      assert.equal((await s.send("GET", "/__product__", { host })).status, 200, host);
    }
  } finally { await s.stop(); }
});

test("hostAllowed refuses a missing Host and names that only look local", () => {
  const ok = (host) => hostAllowed({ headers: host === undefined ? {} : { host } });
  for (const h of [undefined, "", "evil.example", "localhost.evil.example", "127.0.0.1.evil.example", "evil.local.example", "a.b.local"]) assert.equal(ok(h), false, String(h));
  for (const h of ["localhost", "localhost:4321", "127.0.0.1:1", "[::1]:4321", "10.0.0.5", "my-mac.local:4321"]) assert.equal(ok(h), true, h);
});

test("a path that cannot be decoded answers 400, not 500", async () => {
  const s = await serve(await folder());
  try { assert.equal((await s.send("GET", "/%E0%A4%A")).status, 400); } finally { await s.stop(); }
});

const BAD = {
  "steps is a string": uc({ steps: "no" }),
  "extensions is an object": uc({ extensions: { a: 1 } }),
  "a step's transitions is a string": uc({ steps: [{ id: "open", actor: "sam", action: "Open.", transitions: "t" }] }),
  "a step is null": uc({ steps: [null] }),
  "an extension is a string": uc({ extensions: ["x"] }),
};

for (const [name, bad] of Object.entries(BAD)) {
  test(`validateProduct reports a use case whose ${name}`, () => {
    const r = validateProduct(project(), [bad]);
    assert.ok(r.errors.length > 0);
    assert.ok(r.errors.every((e) => typeof e === "string"));
  });
}

test("validateProduct reports a project whose object transitions hold null", () => {
  const p = { ...project(), objects: { list: { states: ["a", "b"], transitions: [null] } } };
  assert.ok(validateProduct(p, [uc()]).errors.length > 0);
});

const run = (args) => new Promise((ok) => execFile(process.execPath, [CLI, ...args], (err, stdout, stderr) => ok({ code: err ? err.code : 0, stdout, stderr })));

for (const cmd of ["validate", "status", "coverage", "check", "build"]) {
  test(`journeys ${cmd} names the bad file and exits 1 without a stack trace`, async () => {
    const f = await folder(BAD["steps is a string"]);
    try {
      const r = await run([cmd, f.root, ...(cmd === "build" ? ["-o", join(f.root, "out.html")] : [])]);
      assert.equal(r.code, 1, r.stderr);
      assert.match(r.stderr + r.stdout, /uc-a-01/);
      assert.doesNotMatch(r.stderr, /\n\s+at /);
      assert.doesNotMatch(r.stderr, /TypeError/);
    } finally { await f.done(); }
  });
}
