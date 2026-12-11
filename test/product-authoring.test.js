// Authoring by hand: the owner creates a use case file, moves a step and removes one (spec: "What the owner edits directly").
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyEdit, undoEntry } from "../src/product/edits.js";
import { createProductHandler } from "../src/product/server.js";
import { toText } from "../src/product/workspace.js";

const A = "use-cases/uc-a-01.json";
const N = "use-cases/uc-books-01.json";
const project = () => ({ title: "Todo", personas: { sam: { label: "Sam" } }, goals: { read: { title: "Read more", personas: ["sam"] } } });
const ucA = () => ({
  id: "uc-a-01", title: "Share", personas: ["sam"],
  steps: [{ id: "open", actor: "sam", action: "Open the list." }, { id: "pick", actor: "sam", action: "Pick Alex." }, { id: "send", actor: "sam", action: "Send." }],
  extensions: [{ id: "x", at: "pick", when: "Alex is not there", steps: [{ actor: "sam", action: "Type the address." }], end: { rejoin: "send" } }],
});
const files = () => ({ "project.json": project(), [A]: ucA() });
const sketch = (over = {}) => ({ id: "uc-books-01", title: "Save a book", goal: "read", personas: ["sam"], steps: [{ action: "Tap +." }, { action: "Type the title." }], ...over });

test("create-file adds a use case file; the entry's inverse deletes it again", () => {
  const r = applyEdit(files(), { op: "create-file", file: N, value: sketch() });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.files[N].title, "Save a book");
  assert.deepEqual(r.files[N].steps.map((s) => s.id), ["s1", "s2"]);
  assert.equal(r.entry.inverse.op, "delete-file");
  const u = undoEntry(r.files, r.entry);
  assert.equal(u.ok, true, JSON.stringify(u));
  assert.equal(N in u.files, false);
});

test("create-file is refused outside use-cases/, when the id is not the file name, and when the file exists", () => {
  const no = (edit) => { const r = applyEdit(files(), edit); assert.equal(r.ok, false, JSON.stringify(edit)); assert.equal(typeof r.error, "string"); return r.error; };
  no({ op: "create-file", file: "project.json", value: {} });
  no({ op: "create-file", file: "notes/x.json", value: sketch() });
  no({ op: "create-file", file: "use-cases/../project.json", value: sketch() });
  no({ op: "create-file", file: "use-cases/a/b.json", value: sketch() });
  no({ op: "create-file", file: "use-cases/uc-other-01.json", value: sketch() });
  no({ op: "create-file", file: N, value: "x" });
  assert.match(no({ op: "create-file", file: A, value: ucA() }), /already exists/);
});

test("create-file is refused when the new use case adds a validation error", () => {
  const r = applyEdit(files(), { op: "create-file", file: N, value: sketch({ goal: "no-such-goal" }) });
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" "), /goal no-such-goal unknown/);
});

test("move puts a step after another, or first; undo puts it back", () => {
  const r = applyEdit(files(), { op: "move", file: A, path: "/steps/@send", after: "open" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.files[A].steps.map((s) => s.id), ["open", "send", "pick"]);
  assert.deepEqual(undoEntry(r.files, r.entry).files[A].steps.map((s) => s.id), ["open", "pick", "send"]);
  const first = applyEdit(files(), { op: "move", file: A, path: "/steps/@send", after: null });
  assert.deepEqual(first.files[A].steps.map((s) => s.id), ["send", "open", "pick"]);
});

test("removing a step an extension starts at is refused, and says what would break", () => {
  const fs = files();
  const r = applyEdit(fs, { op: "remove", file: A, path: "/steps/@pick", base: fs[A].steps[1] });
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" "), /pick/);
  const ok = applyEdit(fs, { op: "remove", file: A, path: "/steps/@open", base: fs[A].steps[0] });
  assert.equal(ok.ok, true, JSON.stringify(ok));
});

test("POST /__edit__ with create-file writes the file and History; Undo removes it", async () => {
  const root = await mkdtemp(join(tmpdir(), "journeys-author-"));
  const dir = join(root, ".journeys");
  await mkdir(join(dir, "use-cases"), { recursive: true });
  await writeFile(join(dir, "project.json"), toText(project()));
  const h = createProductHandler(dir);
  const server = createServer(async (req, res) => { if (!(await h.handle(req, res))) res.writeHead(404).end(); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body) => (await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
  try {
    const r = await post("/__edit__", { edit: { op: "create-file", file: N, value: sketch() } });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(JSON.parse(await readFile(join(dir, N), "utf8")).title, "Save a book");
    const p = await (await fetch(base + "/__product__")).json();
    assert.deepEqual(p.useCases.map((u) => u.id), ["uc-books-01"]);
    assert.deepEqual(p.inbox.items.filter((i) => i.kind === "outside"), [], "our own write is not a change from outside");
    const u = await post("/__undo__", { history: r.history.id });
    assert.equal(u.ok, true, JSON.stringify(u));
    assert.equal(await stat(join(dir, N)).then(() => true, () => false), false);
  } finally {
    await h.ready; h.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok));
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
