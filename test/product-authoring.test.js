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

// ---- deleting: a use case, a goal, a persona, an extension

test("delete-file removes a use case the owner names as they saw it; Undo brings the file back", () => {
  const fs = { ...files(), [N]: { $schema: "x", ...sketch() } };
  const r = applyEdit(fs, { op: "delete-file", file: N, base: sketch() });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(N in r.files, false);
  const u = undoEntry(r.files, r.entry);
  assert.equal(u.ok, true, JSON.stringify(u));
  assert.equal(u.files[N].title, "Save a book");
});

test("delete-file is refused for project.json and with no base; a use case that changed since is a conflict", () => {
  const fs = { ...files(), [N]: sketch() };
  assert.equal(typeof applyEdit(fs, { op: "delete-file", file: "project.json", base: project() }).error, "string");
  assert.equal(typeof applyEdit(fs, { op: "delete-file", file: N }).error, "string");
  const c = applyEdit(fs, { op: "delete-file", file: N, base: sketch({ title: "Save a film" }) });
  assert.equal(c.ok, false);
  assert.equal(c.conflict.current.title, "Save a book");
});

test("deleting a use case another one includes is refused, and says which", () => {
  const fs = { ...files(), [N]: sketch({ steps: [{ action: "Tap +." }, { include: "uc-a-01" }] }) };
  const r = applyEdit(fs, { op: "delete-file", file: A, base: ucA() });
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" "), /uc-books-01.*include uc-a-01 unknown/);
});

test("removing a goal a use case serves is refused; a goal nothing serves goes", () => {
  const fs = { ...files(), [N]: sketch() };
  const r = applyEdit(fs, { op: "remove", file: "project.json", path: "/goals/read", base: project().goals.read });
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" "), /uc-books-01: goal read unknown/);
  const ok = applyEdit(files(), { op: "remove", file: "project.json", path: "/goals/read", base: project().goals.read });
  assert.equal(ok.ok, true, JSON.stringify(ok));
});

test("removing a persona a goal names is refused; a persona nothing names goes", () => {
  const p = { ...project(), personas: { sam: { label: "Sam" }, kim: { label: "Kim" } } };
  const fs = { "project.json": p };
  const r = applyEdit(fs, { op: "remove", file: "project.json", path: "/personas/sam", base: p.personas.sam });
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" "), /goal read: persona sam unknown/);
  const ok = applyEdit(fs, { op: "remove", file: "project.json", path: "/personas/kim", base: p.personas.kim });
  assert.equal(ok.ok, true, JSON.stringify(ok));
});

test("an extension is removed whole, and its start and its end are replaced; a start that is no step is refused", () => {
  const fs = files();
  const x = fs[A].extensions[0];
  const del = applyEdit(fs, { op: "remove", file: A, path: "/extensions/@x", base: { ...x, steps: [{ id: "x.1", ...x.steps[0] }] } });
  assert.equal(del.ok, true, JSON.stringify(del));
  assert.deepEqual(del.files[A].extensions, []);
  const at = applyEdit(fs, { op: "replace", file: A, path: "/extensions/@x/at", base: "pick", value: "open" });
  assert.equal(at.ok, true, JSON.stringify(at));
  const end = applyEdit(fs, { op: "replace", file: A, path: "/extensions/@x/end", base: { rejoin: "send" }, value: { outcome: "failure" } });
  assert.equal(end.ok, true, JSON.stringify(end));
  const bad = applyEdit(fs, { op: "replace", file: A, path: "/extensions/@x/at", base: "pick", value: "nowhere" });
  assert.equal(bad.ok, false);
  assert.match(bad.refused.join(" "), /nowhere/);
});

// ---- references that a delete must not leave dangling

const rich = () => ({
  ...project(),
  actors: { catalog: { label: "Catalog", kind: "external" } },
  screens: { List: {}, Sheet: { states: { default: { label: "Default", default: true }, offline: { label: "Offline", when: "condition:offline" } } } },
  conditions: { offline: { label: "Offline", everywhere: true }, slow: { label: "Slow" } },
  limits: { "max-books": { label: "Most books on a list" } },
  rules: { "r-1": { text: "Offline shows a banner.", decides: "condition:offline" } },
});
const richUc = () => ({
  id: "uc-a-01", title: "Share", personas: ["sam"],
  steps: [{ id: "open", actor: "sam", action: "Open the list.", screen: "List", ends: { screen: "Sheet" } }, { id: "send", action: "Send.", views: [{ viewer: "sam", screen: "Sheet" }] }],
  extensions: [{ id: "off", at: "send", on: "condition:offline", when: "There is no signal.", steps: [{ action: "Show a banner." }], end: { outcome: "failure" } }],
});
const removeFrom = (fs, path) => applyEdit(fs, { op: "remove", file: "project.json", path });

test("removing a screen a step leaves on, or another person sees, is refused", () => {
  const fs = { "project.json": rich(), [A]: richUc() };
  const r = removeFrom(fs, "/screens/Sheet");
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" | "), /uc-a-01 open: ends on screen Sheet, which is not declared/);
  assert.match(r.refused.join(" | "), /uc-a-01 send: a view shows screen Sheet, which is not declared/);
});

test("removing a condition an extension is on, or a screen state shows, is refused; an unused one goes", () => {
  const fs = { "project.json": rich(), [A]: richUc() };
  const r = removeFrom(fs, "/conditions/offline");
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" | "), /uc-a-01 off: on condition:offline, which is not declared/);
  assert.match(r.refused.join(" | "), /project: screen Sheet state offline when condition:offline, which is not declared/);
  assert.equal(removeFrom(fs, "/conditions/slow").ok, true);
});

test("a limit no step checks, a rule and an actor no step names are removed", () => {
  const fs = { "project.json": rich(), [A]: richUc() };
  for (const path of ["/limits/max-books", "/rules/r-1", "/actors/catalog"]) { const r = removeFrom(fs, path); assert.equal(r.ok, true, `${path}: ${JSON.stringify(r)}`); }
});

const placed = () => ({ ...rich(), surfaces: { phone: { label: "Phone" }, watch: { label: "Watch", frame: "phone" }, tv: { label: "TV" } },
  groups: [{ id: "lending", label: "Lending" }, { id: "spare", label: "Spare" }],
  screens: { ...rich().screens, List: { ...rich().screens.List, surface: "phone" } },
  conditions: { ...rich().conditions, slow: { ...rich().conditions.slow, surfaces: ["phone"] } },
  rules: { "r-1": { text: "Offline shows a banner.", decides: "condition:offline", appliesTo: { groups: ["lending"] } } } });
const placedUc = () => ({ ...richUc(), group: "lending" });

test("removing a surface a screen, a condition or another surface names is refused; an unused one goes", () => {
  const fs = { "project.json": placed(), [A]: placedUc() };
  const r = removeFrom(fs, "/surfaces/phone");
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" | "), /project: screen List: surface phone is not declared/);
  assert.match(r.refused.join(" | "), /project: condition slow: surface phone is not declared/);
  assert.match(r.refused.join(" | "), /project: surface watch: frame phone is not declared/);
  assert.equal(removeFrom(fs, "/surfaces/tv").ok, true);
});

test("removing a product area a use case or a rule names is refused; an unused one goes", () => {
  const fs = { "project.json": placed(), [A]: placedUc() };
  const r = removeFrom(fs, "/groups/@lending");
  assert.equal(r.ok, false);
  assert.match(r.refused.join(" | "), /uc-a-01: product area lending is not declared/);
  assert.match(r.refused.join(" | "), /project: rule r-1 appliesTo product area lending is not declared/);
  assert.equal(removeFrom(fs, "/groups/@spare").ok, true);
});

test("removing a condition a rule decides is refused; the rule goes first", () => {
  const p = { ...project(), conditions: { offline: { label: "Offline", everywhere: true } }, rules: { "r-off": { text: "Read-only when offline.", decides: "condition:offline" } } };
  const fs = { "project.json": p, [A]: ucA() };
  const r = applyEdit(fs, { op: "remove", file: "project.json", path: "/conditions/offline", base: p.conditions.offline });
  assert.equal(r.ok, false);
  assert.match(r.refused.join("\n"), /project: rule r-off decides condition offline, which is not declared/);
  const r2 = applyEdit(fs, { op: "remove", file: "project.json", path: "/rules/r-off", base: p.rules["r-off"] });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  const r3 = applyEdit(r2.files, { op: "remove", file: "project.json", path: "/conditions/offline", base: p.conditions.offline });
  assert.equal(r3.ok, true, JSON.stringify(r3));
});
