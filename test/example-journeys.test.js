// Example 3, Journeys modelled in itself: the model in .journeys/ at the repo root, with previews in
// examples/journeys/screens/ that draw the real explorer on the frozen sample in examples/journeys/sample/.
// Pins: validate has 0 errors; check passes (when Playwright is present); the coverage counts, so a change to the
// rule shows up here; the Inbox has the items the README's review path uses; the sample data is up to date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadPlaywright } from "../src/drift.js";
import { productData } from "../src/product/server.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "cli", "journeys.mjs");
const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: "utf8", timeout: 600000 });
const project = () => JSON.parse(readFileSync(join(ROOT, ".journeys", "project.json"), "utf8"));
const useCase = (id) => JSON.parse(readFileSync(join(ROOT, ".journeys", "use-cases", `${id}.json`), "utf8"));
const PREVIEW = "../examples/journeys/screens/explorer.html";

test("validate: 0 errors, and only the 12 warnings the README explains", () => {
  const r = cli("validate", ".");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /15 use cases, 0 errors, 12 warnings/);
  const warnings = (r.stdout + r.stderr).split("\n").filter((l) => l.startsWith("warning")).map((l) => l.replace(/^warning\s+/, ""));
  assert.deepEqual(warnings.sort(), [
    "project: screen state Guide:checklist is unreached",
    "project: screen state People:list is unreached",
    "project: screen state Project:page is unreached",
    "project: transition comment:open>resolved is uncaused",
    "project: transition draft:stale>rejected is uncaused",
    "project: transition extension:written>written is uncaused",
    "project: transition request:failed>cancelled is uncaused",
    "project: transition request:question>cancelled is uncaused",
    "project: transition request:working>cancelled is uncaused",
    "uc-queue-01 failed: rejoin claim goes back",
    "uc-queue-01 question: rejoin claim goes back",
    "uc-share-02 disagree: rejoin draft goes back",
  ]);
});

test("every screen in the browser has the explorer preview; no screen is missing", () => {
  const screens = Object.entries(project().screens);
  const browser = screens.filter(([, s]) => s.surface === "browser");
  assert.equal(browser.length, 18);
  assert.deepEqual(browser.filter(([, s]) => s.preview !== PREVIEW).map(([n]) => n), []);
  assert.deepEqual(screens.filter(([, s]) => !s.preview && !s.external).map(([n]) => n), []);
});

test("coverage --json: the counts", () => {
  const r = cli("coverage", ".", "--json");
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(r.stdout);
  const status = {}, kinds = {};
  let unpredicted = 0;
  for (const u of Object.values(c.useCases)) {
    for (const x of u.candidates) { status[x.status] = (status[x.status] || 0) + 1; kinds[x.kind] = (kinds[x.kind] || 0) + 1; }
    unpredicted += u.unpredicted.length;
  }
  assert.equal(Object.keys(c.useCases).length, 15);
  assert.deepEqual(status, { handled: 24, "not-applicable": 31, elsewhere: 19, open: 6 });
  assert.deepEqual(kinds, { object: 44, after: 8, backout: 6, condition: 6, input: 4, silent: 4, agent: 3, reverse: 2, edit: 2, external: 1 });
  assert.equal(unpredicted, 30);
  assert.deepEqual(Object.values(c.screenQuestions), Array(10).fill("handled"));
  assert.deepEqual(c.conditionQuestions, { "condition:read-only": "rule", "condition:serve-stopped": "handled" });
  assert.deepEqual([...c.unreached].sort(), ["Guide:checklist", "People:list", "Project:page"]);
  assert.equal(c.uncaused.length, 6);
  const open = Object.entries(c.useCases).flatMap(([id, u]) => u.candidates.filter((x) => x.status === "open").map((x) => `${id} ${x.key}`));
  assert.deepEqual(open.sort(), [
    "uc-edit-01 input:text@save", "uc-edit-03 external:files@write", "uc-queue-01 after:request:read",
    "uc-share-01 silent:reader@open", "uc-share-02 object:comment:open>resolved", "uc-share-02 object:comment:resolved",
  ]);
});

test("the two gap fixes are in the model: a reason for Not applicable, and Accept per group", () => {
  const decide = useCase("uc-decide-01");
  const noReason = decide.extensions.find((e) => e.id === "no-reason");
  assert.ok(noReason, "uc-decide-01 has the no-reason extension");
  assert.deepEqual(noReason.answers, ["input:reason@pick"]);
  const some = useCase("uc-model-01").extensions.find((e) => e.id === "some-only");
  assert.equal(some.status, undefined, "some-only is no longer wanted: the explorer has per-group Accept");
  assert.ok(useCase("uc-review-01").extensions.some((e) => e.id === "one-group"));
  for (const [, d] of Object.entries(useCase("uc-review-01").decisions || {})) if (d.decision === "not-applicable") assert.ok(d.reason);
});

test("the Inbox has a fresh draft in groups, a stale draft, a queued request, a question and comments", async () => {
  const data = await productData(join(ROOT, ".journeys"));
  const drafts = Object.fromEntries(data.drafts.map((d) => [d.id, d]));
  assert.equal(drafts["d-cancel-any"].state, "ready");
  assert.ok(drafts["d-cancel-any"].groupStates.length >= 2);
  assert.equal(drafts["d-edit-words"].state, "stale");
  const status = data.requests.map((r) => r.status).sort();
  assert.deepEqual(status, ["done", "question", "queued"]);
  const comments = JSON.parse(readFileSync(join(ROOT, ".journeys", "review", "comments.json"), "utf8")).comments;
  assert.deepEqual(comments.map((x) => `${x.useCase}@${x.step}`).sort(), ["uc-review-01@g1", "uc-walk-01@walk"]);
});

test("the sample data the previews draw is up to date (snapshot.mjs --check)", () => {
  const r = spawnSync(process.execPath, [join(ROOT, "examples", "journeys", "sample", "snapshot.mjs"), "--check"], { cwd: ROOT, encoding: "utf8", timeout: 120000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("the sample validates with 0 errors", () => {
  const r = cli("validate", "examples/journeys/sample");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\b0 errors\b/);
});

test("check: every preview loads, no console errors, every tap lands", { skip: loadPlaywright() ? false : "playwright is not installed", timeout: 900000 }, () => {
  const r = cli("check", ".");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /FAILED/);
});
