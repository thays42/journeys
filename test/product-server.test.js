// serve for product folders: the JSON API, write checks, one write at a time, live updates (spec: "Editing and the queue").
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createProductHandler } from "../src/product/server.js";
import { readHistory, toText, loadState } from "../src/product/workspace.js";

const A = "use-cases/uc-a-01.json";
const project = () => ({ title: "Todo", personas: { sam: { label: "Sam" } }, screens: { List: { states: {} } } });
const ucA = () => ({
  id: "uc-a-01", title: "Share", personas: ["sam"],
  steps: [
    { id: "open", actor: "sam", action: "Open the list.", screen: "List", inputs: ["name"] },
    { id: "pick", actor: "sam", action: "Pick Alex." },
  ],
});
const extX = { id: "x", at: "open", when: "The name is empty", answers: ["input:name@open"], steps: [{ actor: "sam", action: "Type a name." }], end: { rejoin: "open" } };
const draftX = {
  id: "d-x", created: "2026-12-10T10:00:00Z", summary: "Name empty", answers: ["uc-a-01:input:name@open"],
  groups: [{ label: "Extension x", ops: [{ op: "add", file: A, path: "/extensions", value: [extX] }] }],
};

async function start({ drafts = [] } = {}) {
  const root = await mkdtemp(join(tmpdir(), "journeys-server-"));
  const dir = join(root, ".journeys");
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), toText(project()));
  await writeFile(join(dir, A), toText(ucA()));
  for (const d of drafts) {
    await mkdir(join(dir, "drafts", d.id), { recursive: true });
    await writeFile(join(dir, "drafts", d.id, "draft.json"), toText(d));
  }
  const h = createProductHandler(dir);
  const server = createServer(async (req, res) => { if (!(await h.handle(req, res))) res.writeHead(404).end("Not found"); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const stop = async () => { h.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok)); await rm(root, { recursive: true, force: true }); };
  return { root, dir, base, stop };
}

const get = async (base, path) => { const r = await fetch(base + path); return { status: r.status, body: await r.json() }; };
const post = async (base, path, body, headers = {}) => {
  const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const disk = async (dir, rel) => JSON.parse(await readFile(join(dir, rel), "utf8"));
const title = (v) => ({ edit: { op: "replace", file: A, path: "/title", base: "Share", value: v } });

test("GET /__product__ returns the model, derived data, drafts with their state and an Inbox", async () => {
  const s = await start({ drafts: [draftX] });
  try {
    const { status, body } = await get(s.base, "/__product__");
    assert.equal(status, 200);
    assert.equal(body.project.title, "Todo");
    assert.deepEqual(body.useCases.map((u) => u.id), ["uc-a-01"]);
    assert.deepEqual(body.problems, []);
    assert.ok(body.derived.useCases["uc-a-01"].candidates.some((c) => c.key === "input:name@open"));
    assert.equal(body.drafts.length, 1);
    assert.equal(body.drafts[0].state, "ready");
    assert.deepEqual(body.drafts[0].groupStates, [{ label: "Extension x", ok: true, reasons: [], with: [0], errors: [] }]);
    assert.equal(body.drafts[0].folder, undefined);
    assert.deepEqual(body.requests, []);
    assert.equal(body.worker.listening, false);
    assert.deepEqual(body.history, []);
    assert.ok(body.inbox.items.some((it) => it.key === "draft:d-x"));
    // First start: the open questions of an existing model are seen, not new.
    assert.deepEqual(body.inbox.newKeys, []);
    assert.ok((await loadState(s.dir)).seenKeys.includes("uc-a-01:input:name@open"));
    const page = await fetch(s.base + "/");
    assert.match((await page.text()).replace(/<[^>]+>/g, ""), /Todo[\s\S]*The explorer for this model arrives in plan 3; the API is at \/__product__\./);
  } finally { await s.stop(); }
});

test("an edit writes the file and History, and answers with the new document; undo puts it back", async () => {
  const s = await start();
  try {
    const r = await post(s.base, "/__edit__", title("Share a list"));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ok, true);
    assert.equal(r.body.doc.title, "Share a list");
    assert.equal((await disk(s.dir, A)).title, "Share a list");
    const h = await readHistory(s.dir);
    assert.equal(h.length, 1);
    assert.equal(h[0].type, "edit");
    assert.equal(h[0].inverse.value, "Share");
    assert.match(await readFile(join(s.dir, ".gitignore"), "utf8"), /^history\.jsonl$/m);
    // The handler's own write is not "changed outside Journeys".
    await new Promise((ok) => setTimeout(ok, 400));
    const p = await get(s.base, "/__product__");
    assert.equal(p.body.history[0].id, h[0].id);
    assert.ok(!p.body.inbox.items.some((it) => it.kind === "outside"), JSON.stringify(p.body.inbox.items.map((i) => i.key)));
    const u = await post(s.base, "/__undo__", { history: h[0].id });
    assert.equal(u.status, 200, JSON.stringify(u.body));
    assert.equal((await disk(s.dir, A)).title, "Share");
    assert.equal((await post(s.base, "/__undo__", { history: h[0].id })).status, 409);
  } finally { await s.stop(); }
});

test("a stale edit is a 409 conflict with the value on disk; an edit that breaks a reference is a 422", async () => {
  const s = await start();
  try {
    const r = await post(s.base, "/__edit__", { edit: { op: "replace", file: A, path: "/title", base: "Old", value: "New" } });
    assert.equal(r.status, 409);
    assert.deepEqual(r.body.conflict, { path: "/title", current: "Share" });
    const p = await disk(s.dir, "project.json");
    const rm422 = await post(s.base, "/__edit__", { edit: { op: "remove", file: "project.json", path: "/personas/sam", base: p.personas.sam } });
    assert.equal(rm422.status, 422);
    assert.ok(rm422.body.refused.length);
    assert.deepEqual(await readHistory(s.dir), []);
  } finally { await s.stop(); }
});

test("decide and decideMany record a History entry per decision", async () => {
  const s = await start();
  try {
    const one = await post(s.base, "/__edit__", { decide: { useCase: "uc-a-01", key: "input:name@open", decision: "not-applicable", reason: "Names are optional" } });
    assert.equal(one.status, 200, JSON.stringify(one.body));
    assert.equal((await disk(s.dir, A)).decisions["input:name@open"].decision, "not-applicable");
    const many = await post(s.base, "/__edit__", { decideMany: [
      { useCase: "uc-a-01", key: "input:name@open", decision: null },
      { useCase: "uc-zz", key: "k", decision: "open" },
    ] });
    assert.equal(many.status, 200);
    assert.equal(many.body.failed.length, 1);
    assert.equal((await disk(s.dir, A)).decisions["input:name@open"], undefined);
    assert.equal((await readHistory(s.dir)).length, 2);
  } finally { await s.stop(); }
});

test("a write without a JSON content type, or from another Origin, is 403; so is any other method", async () => {
  const s = await start();
  try {
    const plain = await fetch(s.base + "/__edit__", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(title("X")) });
    assert.equal(plain.status, 403);
    const other = await post(s.base, "/__edit__", title("X"), { origin: "http://evil.example" });
    assert.equal(other.status, 403);
    const put = await fetch(s.base + "/__edit__", { method: "PUT", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(put.status, 403);
    assert.equal((await disk(s.dir, A)).title, "Share");
    const same = await post(s.base, "/__edit__", title("Y"), { origin: s.base });
    assert.equal(same.status, 200);
  } finally { await s.stop(); }
});

test("edits are serialized: two concurrent edits to different fields both land", async () => {
  const s = await start();
  try {
    const [a, b] = await Promise.all([
      post(s.base, "/__edit__", title("Share a list")),
      post(s.base, "/__edit__", { edit: { op: "replace", file: A, path: "/steps/@pick/action", base: "Pick Alex.", value: "Pick a person." } }),
    ]);
    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal(b.status, 200, JSON.stringify(b.body));
    const u = await disk(s.dir, A);
    assert.equal(u.title, "Share a list");
    assert.equal(u.steps[1].action, "Pick a person.");
    assert.equal((await readHistory(s.dir)).length, 2);
  } finally { await s.stop(); }
});

/** Read Server-Sent Events until pred(event) holds; resolves with that event. */
function waitForEvent(base, pred, ms = 5000) {
  let connected;
  const ready = new Promise((r) => { connected = r; });
  const event = new Promise((ok, no) => {
    const req = httpRequest(base + "/__events__", (res) => {
      connected();
      assert.match(res.headers["content-type"], /text\/event-stream/);
      let buf = "";
      res.setEncoding("utf8");
      res.on("data", (c) => {
        buf += c;
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1];
          const data = /^data: (.*)$/m.exec(block)?.[1];
          if (ev && pred({ event: ev, data: data && JSON.parse(data) })) { clearTimeout(t); req.destroy(); ok({ event: ev, data: JSON.parse(data) }); return; }
        }
      });
    });
    const t = setTimeout(() => { req.destroy(); no(new Error("no matching event")); }, ms);
    req.on("error", () => {});
    req.end();
  });
  return { ready, event };
}

test("an SSE client gets change after a file is edited by hand, and the file shows as outside: in the Inbox", async () => {
  const s = await start();
  try {
    await get(s.base, "/__product__"); // serve has its baseline
    const { ready, event: got } = waitForEvent(s.base, (e) => e.event === "change" && e.data.files.includes(A));
    await ready;
    await writeFile(join(s.dir, A), toText({ ...ucA(), title: "Edited by hand" }));
    const e = await got;
    assert.ok(e.data.files.includes(A));
    const p = await get(s.base, "/__product__");
    assert.ok(p.body.inbox.items.some((it) => it.key === `outside:${A}`), JSON.stringify(p.body.inbox.items.map((i) => i.key)));
    const seen = await post(s.base, "/__seen__", { outside: A });
    assert.equal(seen.status, 200);
    assert.ok(!(await get(s.base, "/__product__")).body.inbox.items.some((it) => it.key === `outside:${A}`));
  } finally { await s.stop(); }
});

test("a draft is accepted through /__draft__; preview first shows what it writes and closes", async () => {
  const s = await start({ drafts: [draftX] });
  try {
    const pv = await post(s.base, "/__draft__", { action: "preview", id: "d-x" });
    assert.equal(pv.status, 200, JSON.stringify(pv.body));
    assert.deepEqual(pv.body.writes, [A]);
    assert.deepEqual(pv.body.closes, ["uc-a-01:input:name@open"]);
    const r = await post(s.base, "/__draft__", { action: "accept", id: "d-x" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ok, true);
    assert.equal((await disk(s.dir, A)).extensions[0].id, "x");
    const p = await get(s.base, "/__product__");
    assert.deepEqual(p.body.drafts, []);
    assert.equal(p.body.history[0].type, "accept");
    await new Promise((ok) => setTimeout(ok, 400));
    assert.ok(!(await get(s.base, "/__product__")).body.inbox.items.some((it) => it.kind === "outside"));
    const missing = await post(s.base, "/__draft__", { action: "reject", id: "d-x" });
    assert.equal(missing.status, 404);
  } finally { await s.stop(); }
});

test("requests: create, cancel; later and bring back; seen new keys", async () => {
  const s = await start();
  try {
    const c = await post(s.base, "/__request__", { action: "create", scope: { useCase: "uc-a-01" }, kind: "ask", text: "Why is this open?" });
    assert.equal(c.status, 200, JSON.stringify(c.body));
    const id = c.body.request.id;
    let p = await get(s.base, "/__product__");
    assert.equal(p.body.requests[0].id, id);
    assert.ok(p.body.inbox.items.some((it) => it.key === `request:${id}`));
    assert.equal((await post(s.base, "/__request__", { action: "retry", id })).status, 409);
    assert.equal((await post(s.base, "/__request__", { action: "cancel", id })).status, 200);
    assert.equal((await post(s.base, "/__request__", { action: "nope", id })).status, 400);

    const item = p.body.inbox.items.find((it) => it.key === "branches:uc-a-01");
    assert.ok(item, JSON.stringify(p.body.inbox.items.map((i) => i.key)));
    assert.equal((await post(s.base, "/__later__", { key: item.key, sig: item.sig })).status, 200);
    p = await get(s.base, "/__product__");
    assert.ok(p.body.inbox.later.some((it) => it.key === item.key));
    assert.equal((await post(s.base, "/__later__", { key: item.key, back: true })).status, 200);
    assert.ok(!(await get(s.base, "/__product__")).body.inbox.later.some((it) => it.key === item.key));

    // A new question (a new input) shows as new until it is seen.
    const add = await post(s.base, "/__edit__", { edit: { op: "add", file: A, path: "/steps/@pick/inputs", value: ["who"] } });
    assert.equal(add.status, 200, JSON.stringify(add.body));
    p = await get(s.base, "/__product__");
    assert.ok(p.body.inbox.newKeys.length > 0, JSON.stringify(p.body.inbox));
    assert.equal((await post(s.base, "/__seen__", { newKeys: true })).status, 200);
    assert.deepEqual((await get(s.base, "/__product__")).body.inbox.newKeys, []);
  } finally { await s.stop(); }
});

test("journeys serve on a product folder serves /__product__", async () => {
  const root = await mkdtemp(join(tmpdir(), "journeys-serve-"));
  const dir = join(root, ".journeys");
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), toText(project()));
  await writeFile(join(dir, A), toText(ucA()));
  const cli = fileURLToPath(new URL("../cli/journeys.mjs", import.meta.url));
  const child = spawn(process.execPath, [cli, "serve", root, "--port", "0"], { stdio: ["ignore", "pipe", "pipe"] });
  try {
    const url = await new Promise((ok, no) => {
      let out = "", err = "";
      child.stdout.on("data", (c) => { out += c; const m = /http:\/\/\S+\//.exec(out); if (m) ok(m[0]); });
      child.stderr.on("data", (c) => { err += c; });
      child.on("exit", () => no(new Error(`serve exited: ${err}`)));
    });
    const r = await fetch(url + "__product__");
    assert.equal(r.status, 200);
    assert.equal((await r.json()).project.title, "Todo");
  } finally { child.kill(); await rm(root, { recursive: true, force: true }); }
});
