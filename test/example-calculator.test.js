// The graphing calculator example (examples/calculator): the model validates, every preview loads and every tap lands,
// the coverage counts are pinned (so a change to the candidate rule shows up here), the Inbox has what the README walks
// through, and the app's own maths gives the numbers the use cases quote.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { loadPlaywright } from "../src/drift.js";
import { productData } from "../src/product/server.js";
import { parse, round3 } from "../examples/calculator/app/math.js";
import * as D from "../examples/calculator/app/data.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "cli", "journeys.mjs");
const EX = join("examples", "calculator");
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: "utf8" });
const coverage = () => JSON.parse(run("coverage", EX, "--json").stdout);

test("validate: 0 errors, and only the two warnings the README explains", () => {
  const r = run("validate", EX);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /7 use cases, 0 errors, 2 warnings/);
  const warnings = r.stderr.trim().split("\n").map((l) => l.replace(/\s+/g, " "));
  assert.deepEqual(warnings, [
    "warning uc-keep-03 keep-it: rejoin delete goes back",
    "warning project: transition graph:saved>saved is uncaused",
  ]);
});

test("check: every preview loads with no console error and every tap anchor exists", { skip: loadPlaywright() ? false : "playwright is not installed" }, () => {
  const shots = mkdtempSync(join(tmpdir(), "calc-shots-"));
  const r = run("check", EX, "--shots", shots);
  rmSync(shots, { recursive: true, force: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /20 steps checked: 20 ok, 0 failed/);
  assert.match(r.stdout, /21 screen states loaded once each: 21 ok, 0 failed/);
});

test("coverage: each use case's questions by status, and its unpredicted extensions", () => {
  const c = coverage();
  const byStatus = (u) => {
    const out = {};
    for (const q of u.candidates) (out[q.status] ||= []).push(q.key);
    for (const k of Object.keys(out)) out[k].sort();
    return out;
  };
  const got = Object.fromEntries(Object.entries(c.useCases).map(([id, u]) => [id, {
    layers: u.layers.join("+"), ...byStatus(u), unpredicted: [...u.unpredicted].sort(), screenOnly: [...u.screenOnly].sort(),
  }]));
  assert.deepEqual(got, {
    "uc-graph-01": { layers: "sketch+screens+people", handled: ["input:expression@type"],
      unpredicted: ["follow-arrow", "lost", "undefined-points"], screenOnly: ["follow-arrow", "lost"] },
    "uc-graph-02": { layers: "sketch+screens", handled: ["variant:point:extremum", "variant:point:intersection"],
      unpredicted: ["none-there", "trace-undefined"], screenOnly: [] },
    "uc-graph-03": { layers: "sketch+screens+people", handled: ["input:end@range", "input:start@range", "input:step@range", "limit:rows@range"],
      open: ["input:x@own"], unpredicted: ["undefined-cell"], screenOnly: ["undefined-cell"] },
    "uc-graph-04": { layers: "sketch", unpredicted: ["play", "taken-letter"], screenOnly: [] },
    "uc-keep-01": { layers: "sketch+screens+people+objects+conditions", handled: ["after:graph:changed", "input:name@name", "object:graph:changed"],
      elsewhere: ["after:graph:deleted"], open: ["edit:graph"], unpredicted: ["other-browser"], screenOnly: ["other-browser"] },
    "uc-keep-02": { layers: "sketch+screens+people", handled: ["external:clipboard@copy"], "not-applicable": ["silent:student#friend@open"],
      unpredicted: ["bad-link", "edited-since"], screenOnly: ["bad-link"] },
    "uc-keep-03": { layers: "sketch+screens+objects", handled: ["backout@confirm", "object:graph:none"], elsewhere: ["edit:graph"],
      open: ["object:graph:changed", "object:graph:saved>changed"], rule: ["object:graph:deleted"], unpredicted: [], screenOnly: [] },
  });
  // A position suggestion is offered, not counted: the owner says Yes or No.
  assert.deepEqual(c.useCases["uc-graph-01"].suggestions, { "undefined-points": ["input:expression@type"] });
  assert.deepEqual(c.useCases["uc-keep-01"].suggestions, { "storage-full": ["input:name@name"] });
});

test("coverage: product questions, unreached states and uncaused transitions", () => {
  const c = coverage();
  assert.deepEqual(c.conditionQuestions, {
    "condition:first-run": "elsewhere", "condition:offline": "not-applicable", "condition:other-tab": "open", "condition:storage-full": "rule",
  });
  assert.deepEqual(Object.values(c.screenQuestions).filter((s) => s !== "handled"), []);
  assert.equal(Object.keys(c.screenQuestions).length, 8);
  assert.deepEqual(c.unreached, []);
  assert.deepEqual(c.uncaused, ["graph:saved>saved"]);
  assert.deepEqual(c.refErrors, []);
});

test("drafts: d-rename-not-round is ready in two groups; d-error-words is stale", () => {
  const ready = run("draft", "check", join(EX, ".journeys", "drafts", "d-rename-not-round"));
  assert.equal(ready.status, 0, ready.stdout + ready.stderr);
  assert.equal((ready.stdout.match(/^ready /gm) || []).length, 2);
  assert.match(ready.stdout, /closes uc-keep-01:edit:graph/);
  const stale = run("draft", "check", join(EX, ".journeys", "drafts", "d-error-words"));
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /stale .*be1\/response changed/);
});

test("Inbox: two drafts, a question from Claude, a queued request, branches, an unreviewed decision, an uncaused transition", async () => {
  const data = await productData(join(ROOT, EX, ".journeys"));
  const items = data.inbox.items.map((i) => `${i.kind} ${i.key} ${i.status || ""}`.trim()).sort();
  assert.deepEqual(items, [
    "branches branches:uc-keep-03",
    "draft draft:d-error-words stale",
    "draft draft:d-rename-not-round ready",
    "request request:rq-20261210-0001 question",
    "request request:rq-20261210-0002 queued",
    "transition transition:graph:saved:saved",
    "unreviewed unreviewed:uc-keep-03",
  ]);
  assert.equal(data.drafts.find((d) => d.id === "d-rename-not-round").groups.length, 2);
  assert.equal(data.comments.comments.length, 2);
  assert.deepEqual(data.comments.comments.map((c) => c.step), ["type", "be1"]);
});

test("the app's maths gives the numbers the use cases quote", () => {
  assert.equal(parse("y = 2x +").error, "The expression ends too early: something is missing after +");
  assert.equal(parse("y = sin(x").error, "A bracket is opened but not closed");
  assert.equal(parse("y = foo").error, "Unknown name: foo");
  assert.ok(Number.isNaN(parse("y = 1/x").f(0)));
  assert.equal(parse("2x(x + 1)").f(2), 12);
  const hw = D.seed("homework");
  const at = (x, line = 0) => { const p = D.snap(hw, line, x); return [p.kind, `(${round3(p.x)}, ${round3(p.y)})`]; };
  assert.deepEqual(at(-2.08), ["root", "(-2, 0)"]);
  assert.deepEqual(at(2.06), ["root", "(2, 0)"]);
  assert.deepEqual(at(-0.1), ["extremum", "(0, -4)"]);
  assert.deepEqual(at(-1.5), ["intersection", "(-1.449, -1.899)"]);
  assert.deepEqual(at(-3.5), ["point", "(-3.5, 8.25)"]);
  const notRound = D.snap({ ...hw, lines: [{ text: "y = x^2 - 2" }] }, 0, 1.45);
  assert.equal(`(${round3(notRound.x)}, ${round3(notRound.y)})`, "(1.414, 0)");
  // The table: 0.001 from -5 to 5 is 10,001 rows, of which 1,000 show; step 0 is refused and the old rows stay.
  const t = D.openTable(hw, 0);
  assert.deepEqual(D.rows(D.setRange(t, { step: 0.001 }).table).total, 10001);
  assert.equal(D.rows(D.setRange(t, { step: 0.001 }).table).xs.length, 1000);
  assert.equal(D.setRange(t, { step: 0 }).table.error.text, "Step must be more than 0");
  assert.equal(D.setRange(t, { step: 0 }).table.step, 1);
  // Saving: an empty name is "Untitled graph", then "Untitled graph 2"; a change after saving is unsaved.
  const once = D.saveGraph(hw, "");
  assert.equal(once.current.name, "Untitled graph");
  assert.equal(D.saveGraph({ ...once, current: null }, "").current.name, "Untitled graph 2");
  assert.equal(D.addLine(once, "y = -x").dirty, true);
  // A link carries a copy; a link cut short carries nothing.
  assert.deepEqual(D.fromCode(D.shareCode(hw)).lines, hw.lines);
  assert.equal(D.fromCode(D.shareCode(hw).slice(0, 10)), null);
  // Lost: from (8, -8) at width 4 no curve shows; the arrow slides to the nearest one and keeps the zoom.
  const lost = { ...hw, view: { x: 8, y: -8, w: 4 } };
  assert.equal(D.curvesInView(lost), false);
  assert.equal(D.curvesInView(D.toNearest(lost)), true);
  assert.equal(D.toNearest(lost).view.w, 4);
});
