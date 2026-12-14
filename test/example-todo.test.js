// The todo example (examples/todo): the medium example and the richest model, with collaboration at its heart.
// Pins what the README's review path relies on: it validates, every preview loads and every tap lands, the coverage
// counts (so a change to the candidate rule shows up here), and something for every lens. Also the app itself:
// the screens the previews draw are the app's own, and they work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlaywright } from "../src/drift.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(ROOT, "cli", "journeys.mjs");
const TODO = join(ROOT, "examples", "todo");
const DIR = join(TODO, ".journeys");
const skip = loadPlaywright([ROOT]) ? false : "playwright is not installed";

const run = (...args) => new Promise((done) => {
  execFile(process.execPath, [CLI, ...args], { cwd: ROOT, maxBuffer: 1 << 24 }, (e, out, err) => done({ code: e ? e.code : 0, out, err }));
});
const coverage = async () => {
  const r = await run("coverage", TODO, "--json");
  assert.equal(r.code, 0, r.err);
  return JSON.parse(r.out);
};

test("todo example: validate finds no errors; the warnings are the ones the README explains", async () => {
  const r = await run("validate", TODO);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /^17 use cases, 0 errors, 10 warnings$/m);
  const warnings = r.err.split("\n").filter((l) => l.startsWith("warning")).map((l) => l.replace(/^warning\s+/, ""));
  assert.deepEqual(warnings.sort(), [
    "project: goal meals has no use case",
    "project: screen state Activity:empty is unreached",
    "project: screen state Quick add:empty-title is unreached",
    "project: screen state Today:empty is unreached",
    "project: screen state Today:offline is unreached",
    "project: transition assignment:assigned>assigned is uncaused",
    "project: transition comment:posted>posted is uncaused",
    "project: transition list:archived>private is uncaused",
    "project: transition list:private>archived is uncaused",
    "project: transition member:viewer>none is uncaused",
  ]);
});

test("todo example: coverage counts, so a change to the rule shows up", async () => {
  const c = await coverage();
  const ucs = Object.values(c.useCases);
  assert.equal(ucs.length, 17);
  const by = {};
  for (const u of ucs) for (const x of u.candidates) by[x.status] = (by[x.status] || 0) + 1;
  assert.deepEqual(by, { open: 23, handled: 44, "not-applicable": 21, elsewhere: 12, rule: 21 });
  assert.equal(ucs.reduce((n, u) => n + u.extensions, 0), 44);
  assert.equal(ucs.reduce((n, u) => n + u.unpredicted.length, 0), 11);
  assert.deepEqual(c.screenQuestions, {
    "screen:Activity:bundled": "handled", "screen:Activity:empty": "not-applicable", "screen:Invite:declined": "handled",
    "screen:Quick add:empty-title": "open", "screen:Share sheet:not-on-todo": "handled", "screen:Share sheet:bad-email": "handled",
    "screen:Share sheet:link-copied": "handled",
  });
  assert.deepEqual(c.conditionQuestions, { "condition:first-run": "open", "condition:offline": "rule" });
  // Per use case, the open count of the collaboration use cases.
  const open = (id) => c.useCases[id].candidates.filter((x) => x.status === "open").map((x) => x.key).sort();
  assert.deepEqual(open("uc-lists-01"), ["limit:list-people@send"]);
  assert.deepEqual(open("uc-together-01"), ["after:task:open", "silent:alex@tick"]);
  // "already exists" and "other way out" both used to be object:task:deleted; the second was hidden.
  assert.deepEqual(open("uc-together-02"), ["after:task:open", "edit:task", "object:task:deleted", "object:task:open>deleted"]);
  assert.deepEqual(open("uc-sharing-01"), []);
  assert.deepEqual(c.useCases["uc-lists-03"].layers.includes("screens"), false, "uc-lists-03 is a sketch");
});

test("todo example: something for every lens and every question kind the brief names", async () => {
  const { loadProduct } = await import("../src/product/index.js");
  const { productData } = await import("../src/product/server.js");
  const { project, useCases, problems } = await loadProduct(DIR);
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.keys(project.personas), ["sam", "alex", "jo"]);
  assert.deepEqual(Object.values(project.actors).map((a) => a.kind).sort(), ["external", "external", "timer"]);
  const c = await coverage();
  const keys = Object.values(c.useCases).flatMap((u) => u.candidates);
  // Timer, other person (silent), permission and external (email) questions.
  for (const k of ["object:invite:expired", "silent:alex@read", "permission:editor@rename", "permission:owner@send", "external:mail@send"])
    assert.ok(keys.some((x) => x.key === k), k);
  // Decided every way: kept open on purpose, not applicable with a reason, elsewhere, by a rule.
  const decisions = useCases.flatMap((u) => Object.values(u.decisions || {}));
  assert.ok(decisions.filter((d) => d.decision === "open").length >= 3);
  assert.ok(decisions.filter((d) => d.decision === "not-applicable").every((d) => d.reason));
  // A nested extension, an include, a continues, a backward rejoin, a variant.
  const exts = useCases.flatMap((u) => u.extensions || []);
  assert.ok(exts.some((e) => e.at === "nt2") && exts.some((e) => e.at === "nw1"), "nested extensions");
  assert.ok(useCases.some((u) => u.steps.some((s) => s.include === "uc-together-06")));
  assert.ok(exts.some((e) => e.end && e.end.continues));
  assert.ok(useCases.some((u) => u.variants));
  // Inbox: fresh draft with groups, a stale draft, a queued request, a question, a reply, and the model checks.
  const data = await productData(DIR);
  const drafts = Object.fromEntries(data.drafts.map((d) => [d.id, d.state]));
  assert.deepEqual(drafts, { "d-deleted-first": "ready", "d-empty-title": "ready", "d-tick-wording": "stale" });
  assert.equal(data.drafts.find((d) => d.id === "d-deleted-first").groups.length, 3);
  assert.deepEqual(data.requests.map((r) => r.status).sort(), ["done", "question", "queued"]);
  const kinds = new Set(data.inbox.items.map((i) => i.key.split(":")[0]));
  for (const k of ["draft", "request", "reply", "branches", "unreviewed", "state", "transition", "goal"]) assert.ok(kinds.has(k), `Inbox ${k}: ${[...kinds]}`);
  // Comments on a main step and on an extension step.
  const comments = JSON.parse(await readFile(join(DIR, "review", "comments.json"), "utf8")).comments;
  assert.ok(comments.some((x) => x.useCase === "uc-together-01" && x.step === "rename"));
  assert.ok(comments.some((x) => x.useCase === "uc-together-01" && x.step === "cl1"));
});

test("todo example: journeys check passes: every preview loads, no console errors, every tap lands", { skip }, async () => {
  const r = await run("check", TODO);
  assert.equal(r.code, 0, r.out + r.err);
  // uc-lists-03 is a sketch with no screens, so check counts 16.
  assert.match(r.out, /^16 use cases, 38 steps checked: 38 ok, 0 failed, 6 skipped/m);
});

test("todo example: the app shares a list, takes someone off it, and asks someone to do a task", { skip }, async () => {
  const dir = join(TODO, "app");
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    const file = TYPES[extname(path)] ? join(dir, path) : join(dir, "index.html");
    try { const body = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await loadPlaywright([ROOT]).chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const a = (name) => page.locator(`[data-je-anchor="${name}"]`);
    // Share Groceries with Alex by email.
    await page.goto(`${base}/lists`);
    await a("list:groceries").click();
    await a("share").click();
    await a("send").click();
    await page.getByText("That doesn't look like an email address.").waitFor();
    await page.keyboard.type("alex@example.com");
    await a("send").click();
    await page.getByText(/Invite sent just now/).waitFor();
    // Take Alex off a shared list, through the confirm dialog.
    await page.goto(`${base}/lists/groceries/people?seed=shared`);
    await a("remove:alex").click();
    await page.getByText("Remove Alex from Groceries?").waitFor();
    await a("confirm").click();
    assert.equal(await a("member:alex").count(), 0);
    assert.equal(await a("member:jo").count(), 1);
    // Ask Alex to buy the oat milk; Jo, a viewer, is greyed.
    await page.goto(`${base}/tasks/3?seed=shared`);
    await a("assign").click();
    assert.match(await a("pick:jo").innerText(), /Can only view/);
    await a("pick:alex").click();
    assert.match(await a("assign").innerText(), /Alex/);
    // Alex sees the invite and joins.
    await page.goto(`${base}/invite/groceries?as=alex`);
    await a("accept").waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); server.close(); }
});
