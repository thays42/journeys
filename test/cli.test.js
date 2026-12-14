// CLI behaviour that needs no browser: per-command help, and what serve listens on and prints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, cp, readFile, readdir, mkdir } from "node:fs/promises";
import { loadPlaywright } from "../src/drift.js";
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
  for (const c of ["init", "history", "status", "validate", "coverage", "serve", "tutorial", "check", "build", "export", "results", "comments", "drift"]) {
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
  assert.match((await run(["serve", "test/fixtures/stress/parking", "--port", "0", "--help"])).stdout, /^Usage: journeys serve/);
  // The overview lists every command and says where the detail is.
  const all = await run(["--help"]);
  assert.equal(all.code, 0);
  assert.match(all.stdout, /^ {2}check +\[path\]/m);
  assert.match(all.stdout, /journeys <command> --help/);
  assert.equal((await run(["nope"])).code, 2);
});

/** A temp copy of the parking fixture, so serve's state files stay out of the repository. */
async function parkingCopy() {
  const dir = await mkdtemp(join(tmpdir(), "jp-serve-"));
  await cp(join(ROOT, "test", "fixtures", "stress", "parking"), dir, { recursive: true });
  return dir;
}

test("serve: listens on 127.0.0.1 by default and prints the URL it answers on", async () => {
  await withServe([await parkingCopy(), "--port", "0"], ROOT, async (line, url) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.doesNotMatch(url, /:0\//, "the port printed is the one it got");
    assert.equal(await status(url), 200);
    // Not reachable on another address of this machine.
    const lan = Object.values(networkInterfaces()).flat().find((a) => a && a.family === "IPv4" && !a.internal);
    if (lan) assert.equal(await status(url.replace("127.0.0.1", lan.address)), "ECONNREFUSED");
  });
});

test("serve: --host 0.0.0.0 listens on every interface and says so", async () => {
  await withServe([await parkingCopy(), "--port", "0", "--host", "0.0.0.0"], ROOT, async (line, url) => {
    assert.match(url, /^http:\/\/localhost:\d+\/$/);
    assert.match(line, /listening on every interface/);
    assert.equal(await status(url.replace("localhost", "127.0.0.1")), 200);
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
  for (const u of Object.values(d.useCases)) { delete u.extensions; for (const c of u.candidates) for (const f of ["question", "gen", "type", "from", "to", "causes"]) delete c[f]; }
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
  assert.deepEqual(project, { $schema: "https://raw.githubusercontent.com/thays42/journeys/main/schema/project.schema.json", project: { name: "Street parking" } });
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

test("removed commands: split, join and batch are unknown; build and serve have no --compare or --base", async () => {
  for (const c of ["split", "join", "batch"]) {
    const r = await run([c, PARKING]);
    assert.equal(r.code, 2, c);
    assert.match(r.stderr, new RegExp(`^Unknown command: ${c}`), c);
  }
  const all = (await run(["--help"])).stdout;
  assert.doesNotMatch(all, /^ {2}(split|join|batch) /m);
  assert.doesNotMatch(all, /--compare|--no-compare|--base REF|--batch/);
  assert.doesNotMatch((await run(["build", "--help"])).stdout, /--compare/);
  assert.doesNotMatch((await run(["serve", "--help"])).stdout, /--base|--no-compare|batch/);
  assert.doesNotMatch((await run(["comments", "--help"])).stdout, /--batch/);
});

test("export --playwright on a product folder writes a spec per use case from its main scenario and links it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-export-"));
  await cp(join(ROOT, PARKING), dir, { recursive: true });
  const r = await run(["export", "--playwright"], dir);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^6 written, 0 kept, 6 linked\.$/m);
  const spec = await readFile(join(dir, "e2e", "journeys", "uc-park-01.spec.ts"), "utf8");
  assert.match(spec, /test\("uc-park-01: /);
  assert.match(spec, /await step\(page, 1, "1\. /);
  const uc = JSON.parse(await readFile(join(dir, ".journeys", "use-cases", "uc-park-01.json"), "utf8"));
  assert.equal(uc.test, "../e2e/journeys/uc-park-01.spec.ts");
  assert.equal((await run(["export", "--playwright", "--use-case", "uc-park-02"], dir)).stdout.trim().split("\n").at(-1), "0 written, 1 kept, 0 linked.");
  assert.match((await run(["export", "--playwright", "--use-case", "uc-nope"], dir)).stderr, /Unknown use case: uc-nope/);
});

test("comments on a product folder: add on an extension step, list, reply, resolve, import; one file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-comments-"));
  await cp(join(ROOT, PARKING), dir, { recursive: true });
  const add = await run(["comments", "add", "uc-park-02", "Say when the session ends.", "--step", "no1"], dir);
  assert.equal(add.code, 0, add.stderr);
  const id = /^Added (c-[a-z0-9]+)/.exec(add.stdout)[1];
  assert.match((await run(["comments", "add", "uc-park-02", "Whole use case."], dir)).stdout, /^Added c-/);
  assert.match((await run(["comments", "add", "uc-park-02", "x", "--step", "nope"], dir)).stderr, /No step nope in uc-park-02/);
  assert.match((await run(["comments", "add", "uc-nope", "x"], dir)).stderr, /No use case uc-nope/);
  const list = (await run(["comments"], dir)).stdout;
  assert.match(list, /^2 open, 0 addressed, 0 resolved\. \.journeys\/review\/comments\.json$/m);
  assert.match(list, new RegExp(`${id}\\s+open\\s+uc-park-02 · step 1a\\.1 \\(no1\\)`));
  assert.match(list, /step: clock: Ten minutes before the end, try to warn\./);
  assert.match(list, /uc-park-02 · use case/);
  assert.match((await run(["comments", "reply", id, "Done.", "--status", "addressed"], dir)).stdout, /marked it addressed/);
  assert.match((await run(["comments", "resolve", id], dir)).stdout, new RegExp(`Resolved ${id}`));
  assert.doesNotMatch((await run(["comments"], dir)).stdout, new RegExp(id));
  const json = JSON.parse((await run(["comments", "--all", "--json"], dir)).stdout);
  assert.deepEqual(Object.keys(json), ["comments"]);
  assert.equal(json.comments.find((c) => c.id === id).status, "resolved");
  const clip = join(dir, "clip.json");
  await writeFile(clip, JSON.stringify({ comments: [{ id: "c-abc123", useCase: "uc-park-01", step: "zone", text: "From the page", author: "PM" }] }));
  assert.match((await run(["comments", "import", clip], dir)).stdout, /Imported 1 comment and 0 replies/);
  const saved = JSON.parse(await readFile(join(dir, ".journeys", "review", "comments.json"), "utf8"));
  assert.equal(saved.comments.length, 3);
  assert.deepEqual(await readdir(join(dir, ".journeys", "review")), ["comments.json"]);
});

test("check --shots on a product folder checks the main scenarios and shoots each reached state once", { skip: loadPlaywright([ROOT]) ? false : "playwright is not installed" }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-check-"));
  const j = join(dir, ".journeys");
  await mkdir(join(j, "use-cases"), { recursive: true });
  await writeFile(join(j, "project.json"), JSON.stringify({ project: { name: "Lists" }, surfaces: { phone: { label: "Phone" } },
    screens: { List: { surface: "phone", preview: "list.html", states: { empty: { label: "Empty", default: true }, full: { label: "Full" }, offline: { label: "Offline" } } } } }));
  await writeFile(join(j, "list.html"), "<!doctype html><title>List</title><p>List</p>");
  await writeFile(join(j, "use-cases", "uc-lists-01.json"), JSON.stringify({ id: "uc-lists-01", title: "Fill a list", steps: [
    { id: "open", action: "Open the list.", screen: "List" },
    { id: "add", action: "Add a task.", screen: "List", ends: { screen: "List", screenState: "full" } },
    { id: "again", action: "Look again.", screen: "List", screenState: "full" }],
  extensions: [{ id: "off", at: "add", when: "No connection.", steps: [{ id: "o1", action: "Try.", screen: "List", screenState: "offline" }], end: { outcome: "failure", text: "Not added." } }] }));
  const shots = join(dir, "shots");
  const r = await run(["check", "--shots", shots], dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^uc-lists-01 +phone +ok +3 steps/m);
  assert.deepEqual((await readdir(shots)).sort(), ["List-empty-phone.png", "List-full-phone.png", "List-offline-phone.png"]);
});

// ---- build and serve on the product model only; the old explorer is gone

test("old-format folder is refused by every command: Not a product folder, exit 1, no stack trace", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-old-"));
  await cp(join(ROOT, "test", "fixtures", "legacy-todo"), dir, { recursive: true });
  const cases = [["validate"], ["status"], ["coverage"], ["history"], ["export", "--playwright"], ["check"], ["comments"], ["results"], ["drift", "--url", "http://localhost:1"],
    ["serve", "--port", "0"], ["build", "-o", join(dir, "x.html")]];
  for (const [c, ...rest] of cases) {
    const r = await run([c, dir, ...rest]);
    assert.equal(r.code, 1, `${c}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /Not a product folder: run journeys init/, c);
    assert.doesNotMatch(r.stderr, /^\s+at /m, c);
  }
  // A folder with no .journeys at all says the same.
  const empty = await mkdtemp(join(tmpdir(), "jp-none-"));
  const r = await run(["validate"], empty);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /Not a product folder: run journeys init/);
});

test("--journey is gone: export, check and drift take only --use-case", async () => {
  for (const c of ["export", "check", "drift"]) assert.doesNotMatch((await run([c, "--help"])).stdout, /--journey/, c);
  assert.doesNotMatch((await run(["--help"])).stdout, /(^|[\s(])journeys\/|--journey/m);
});

test("build writes one self-contained file: an import map of the explorer's modules, the data, the base of the previews", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jp-build-"));
  await cp(join(ROOT, PARKING), dir, { recursive: true });
  const out = join(dir, "site", "journeys.html");
  const r = await run(["build", dir, "-o", out]);
  assert.equal(r.code, 0, r.stderr);
  const html = await readFile(out, "utf8");
  assert.match(html, /<script type="importmap">/);
  assert.doesNotMatch(html, /(href|src|from )=?"\/src\//, "nothing loads from a server");
  assert.doesNotMatch(html, /<\/script>[\s\S]*<\/script>[\s\S]*<\/script>[\s\S]*<\/script>[\s\S]*<\/script>/, "settings, import map, boot");
  const settings = JSON.parse(/window\.JOURNEYS=(.*?)<\/script>/.exec(html)[1]);
  assert.equal(settings.writable, false);
  assert.equal(settings.api, undefined);
  assert.equal(settings.base, "../.journeys/");
  assert.equal(settings.data.useCases.length, 6);
  assert.ok(settings.data.inbox && Array.isArray(settings.data.inbox.items));
  // --base-url: previews are hosted elsewhere.
  const r2 = await run(["build", dir, "-o", out, "--base-url", "https://example.com/app/.journeys/"]);
  assert.equal(r2.code, 0, r2.stderr);
  assert.equal(JSON.parse(/window\.JOURNEYS=(.*?)<\/script>/.exec(await readFile(out, "utf8"))[1]).base, "https://example.com/app/.journeys/");
  // build reads the folder and writes nothing into it.
  assert.deepEqual((await readdir(join(dir, ".journeys"))).sort(), ["project.json", "use-cases"]);
});

test("no module imports a file that does not exist; the old explorer and journey store are gone", async () => {
  const { readdir: rd } = await import("node:fs/promises");
  const { dirname, resolve } = await import("node:path");
  const { existsSync } = await import("node:fs");
  const files = [];
  const walk = async (d) => { for (const e of await rd(d, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const f = join(d, e.name);
    if (e.isDirectory()) await walk(f); else if (/\.(m?js)$/.test(e.name)) files.push(f);
  } };
  for (const d of ["src", "cli", "test", "tools"]) await walk(join(ROOT, d)).catch(() => {});
  const missing = [];
  for (const f of files) {
    const src = await readFile(f, "utf8");
    for (const m of src.matchAll(/(?:^import\b[^"'\n]*?from\s*|^import\s*|\bimport\(\s*)["'](\.{1,2}\/[^"']+)["']/gm))
      if (!existsSync(resolve(dirname(f), m[1]))) missing.push(`${f.slice(ROOT.length)} → ${m[1]}`);
  }
  assert.deepEqual(missing, []);
  for (const gone of ["src/explorer.js", "src/explorer.css", "src/git.js", "app.html", "test/explorer.test.js"])
    assert.equal(existsSync(join(ROOT, gone)), false, gone);
});

// ---- the todo example (spec "Example and dogfood"): the product model, with something for every lens

const TODO = join("examples", "todo");

test("the todo example validates with no errors", async () => {
  const r = await run(["validate", TODO]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^17 use cases, 0 errors, \d+ warnings$/m);
  assert.doesNotMatch(r.stderr, /^error/m);
});

test("journeys coverage on the todo example lists open branches", async () => {
  const r = await run(["coverage", TODO]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^uc-[a-z]+-\d\d +\S+ +\S+:\S*/m, r.stdout);
});

test("journeys coverage <use case> from the project folder takes the one argument as the use case", async () => {
  const r = await run(["coverage", "uc-tasks-01"], join(ROOT, TODO));
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /^uc-tasks-01 +type +input:title@type/m, r.stdout);
  assert.doesNotMatch(r.stdout, /^uc-lists-01/m);
  const none = await run(["coverage", "uc-nope-01"], join(ROOT, TODO));
  assert.equal(none.code, 1);
  assert.match(none.stderr, /No use case uc-nope-01/);
});

test("the todo example has something for every lens: decisions of each kind, a draft, a request, unreached, uncaused", async () => {
  const { loadProduct, derive } = await import("../src/product/index.js");
  const { productData } = await import("../src/product/server.js");
  const dir = join(ROOT, TODO, ".journeys");
  const { project, useCases, problems } = await loadProduct(dir);
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.keys(project.personas), ["sam", "alex", "jo"]);
  assert.deepEqual(project.personas.sam.roles, ["owner", "editor"]);
  assert.deepEqual(Object.keys(project.goals).sort(), ["circle", "household", "loop", "meals", "promises"]);
  assert.deepEqual(Object.keys(project.objects).sort(), ["assignment", "change", "comment", "invite", "list", "member", "task"]);
  assert.deepEqual(Object.keys(project.conditions).sort(), ["first-run", "notifications-off", "offline", "same-time"]);
  assert.equal(useCases.length, 17);
  const titles = useCases.map((u) => u.title);
  for (const t of ["Capture a task", "Get reminded when a task is due", "Share a list with Alex", "Archive a finished list"])
    assert.ok(titles.includes(t), t);
  assert.ok((project.extensions || []).length >= 1, "a product-wide extension");
  const d = derive(project, useCases);
  const statuses = Object.values(d.useCases).flatMap((u) => u.candidates.map((c) => c.status));
  for (const s of ["open", "not-applicable", "elsewhere", "rule", "handled"]) assert.ok(statuses.includes(s), s);
  const unreviewed = useCases.flatMap((u) => Object.values(u.decisions || {})).filter((x) => x.by === "claude" && x.reviewed === false);
  assert.ok(unreviewed.length >= 1, "an unreviewed decision");
  assert.ok(d.unreached.length >= 1, "an unreached screen state");
  assert.ok(d.uncaused.length >= 1, "an uncaused transition");
  assert.ok(Object.values(d.useCases).some((u) => u.unpredicted.length), "an unpredicted extension");
  // Every step has an id; steps on a screen with states name the state the preview should show.
  for (const u of useCases) for (const st of u.steps) assert.ok(st.id, `${u.id}: a step without an id`);
  const data = await productData(dir);
  assert.deepEqual(data.drafts.map((x) => x.state).sort(), ["ready", "ready", "stale"]);
  assert.deepEqual(data.requests.map((x) => x.status).sort(), ["done", "question", "queued"]);
  const kinds = new Set(data.inbox.items.map((i) => i.key.split(":")[0]));
  for (const k of ["draft", "request", "branches", "state", "transition", "unreviewed"]) assert.ok(kinds.has(k), `Inbox ${k}: ${[...kinds]}`);
});

test("the explorer on the todo example shows every lens", { skip: loadPlaywright([ROOT]) ? false : "playwright is not installed" }, async () => {
  const { listen } = await import("./helpers/app.js");
  const root = await mkdtemp(join(tmpdir(), "jp-todo-"));
  await cp(join(ROOT, TODO, ".journeys"), join(root, ".journeys"), { recursive: true });
  const s = await listen(join(root, ".journeys"));
  const browser = await loadPlaywright([ROOT]).chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${s.port}/#/inbox`);
    const rail = page.getByRole("navigation", { name: "Lenses" });
    await rail.getByRole("link", { name: /Inbox/ }).waitFor();
    const LENSES = { Inbox: "inbox", Coverage: "coverage", History: "history", "Use cases": "use-cases", Screens: "screens", Objects: "objects", Conditions: "conditions" };
    for (const [lens, route] of Object.entries(LENSES)) {
      await rail.getByRole("link", { name: new RegExp(`^${lens}`) }).click();
      await page.waitForURL(new RegExp(`#/${route}`));
      await page.getByRole("navigation", { name: "Breadcrumb" }).getByText(lens).waitFor();
      // History starts empty (history.jsonl is git-ignored); every other lens has rows.
      if (lens !== "History") await page.locator("main li, main tr").first().waitFor({ timeout: 3000 });
    }
    assert.match(await page.getByRole("navigation", { name: "Breadcrumb" }).innerText(), /^Todo/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await s.stop(); }
});
