// Skill lint: every skill names only commands and flags the CLI has, no removed feature, only paths that exist,
// and its description says "use case", not "journey" (plan 4, Task 2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "cli", "journeys.mjs");
const help = (...args) => execFileSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

// Skills Task 3 rewrites; checked once they leave this list.
const PENDING = [];

// Commands: the first word of each indented line of the usage, plus help.
const USAGE = help("--help");
const COMMANDS = new Set(["help", ...[...USAGE.matchAll(/^ {2}([a-z]+)\s/gm)].map((m) => m[1])]);
const FLAGS = new Map();
const flagsOf = (cmd) => {
  if (!FLAGS.has(cmd)) FLAGS.set(cmd, new Set(["--help", ...(help(cmd, "--help").match(/--[a-z][a-z-]*/g) || [])]));
  return FLAGS.get(cmd);
};

const BANNED = [
  // The old model file; test-results/journeys.json (the Playwright report results reads) is allowed.
  [/(?<!test-results\/)journeys\.json/, "journeys.json"],
  [/\.journeys\/journeys\//, ".journeys/journeys/"],
  [/journeys(\.mjs"?)? split\b/, "journeys split"],
  [/journeys(\.mjs"?)? join\b/, "journeys join"],
  [/journeys(\.mjs"?)? batch\b/, "journeys batch"],
  [/--compare\b/, "--compare"],
  [/--journey\b/, "--journey"],
  [/\bj-[a-z]+-\d\d/, "a j-… id"],
];

// A CLI call: `journeys.mjs" <cmd>` or `journeys <cmd>`, not `.journeys/`, `/journeys:work` or `Journeys`.
const CALL = /(?:journeys\.mjs"?|(?<![\w./:-])journeys)[ \t]+([a-z][a-z-]*)/g;

/** Problems in one skill's text: string[]. */
export function lintSkill(name, text) {
  const out = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    const at = `${name}/SKILL.md:${i + 1}`;
    for (const [re, what] of BANNED) if (re.test(line)) out.push(`${at}: removed ${what}`);
    if (/\bserve\b/.test(line) && /--theme\b/.test(line)) out.push(`${at}: serve has no --theme`);
    const calls = [...line.matchAll(CALL)];
    calls.forEach((m, k) => {
      const cmd = m[1];
      if (!COMMANDS.has(cmd)) { out.push(`${at}: unknown command "${cmd}"`); return; }
      if (cmd === "help") return;
      const end = k + 1 < calls.length ? calls[k + 1].index : line.length;
      for (const f of line.slice(m.index, end).match(/--[a-z][a-z-]*/g) || []) {
        if (!flagsOf(cmd).has(f)) out.push(`${at}: ${cmd} has no ${f}`);
      }
    });
    for (const m of line.matchAll(/(?<![\w-])(?:examples|schema)\/[\w./-]*[\w/]/g)) {
      if (!existsSync(join(ROOT, m[0]))) out.push(`${at}: no such path ${m[0]}`);
    }
  });
  const front = /^---\n([\s\S]*?)\n---/.exec(text);
  const desc = front && /^description:\s*(.*)$/m.exec(front[1]);
  if (!desc) out.push(`${name}/SKILL.md: no description`);
  else {
    const rest = desc[1]
      .replace(/\bJourneys\b/g, "")
      .replace(/\/journeys:[\w-]+/g, "")
      .replace(/\.journeys\b/g, "")
      .replace(CALL, (all, cmd) => (COMMANDS.has(cmd) ? "" : all));
    if (/journey/i.test(rest)) out.push(`${name}/SKILL.md: description says "journey"`);
  }
  return [...new Set(out)];
}

const SKILLS = readdirSync(join(ROOT, "skills"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(ROOT, "skills", d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();

test("skills lint: the CLI usage lists the commands the skills use", () => {
  for (const c of ["init", "validate", "status", "coverage", "serve", "build", "check", "queue", "draft"]) assert.ok(COMMANDS.has(c), c);
});

for (const name of SKILLS) {
  test(`skills lint: ${name}`, { skip: PENDING.includes(name) ? "rewritten in Task 3" : false }, () => {
    const problems = lintSkill(name, readFileSync(join(ROOT, "skills", name, "SKILL.md"), "utf8"));
    assert.deepEqual(problems, []);
  });
}

test("skills lint catches what it is for", () => {
  const bad = [
    "---", "name: x", "description: Write journeys for a product.", "---",
    'node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" frobnicate',
    "journeys serve --theme t.css",
    "journeys validate --nope",
    "journeys split journeys.json",
    "See examples/nowhere/x.json and j-tasks-01.",
  ].join("\n");
  const p = lintSkill("x", bad).join("\n");
  for (const want of ['unknown command "frobnicate"', "serve has no --theme", "validate has no --nope", "removed journeys split",
    "removed journeys.json", "no such path examples/nowhere/x.json", "removed a j-… id", 'description says "journey"']) {
    assert.ok(p.includes(want), `${want} in\n${p}`);
  }
  const good = ["---", "name: y", "description: Open the Journeys explorer (journeys serve) for /journeys:work.", "---",
    "journeys queue next --wait --pid $PPID", "Files in `.journeys/use-cases/`.", 'outputFile: "test-results/journeys.json"'].join("\n");
  assert.deepEqual(lintSkill("y", good), []);
});

// Plan 4 review: what the skills say about checks and product questions matches what the code does.
const skillText = (n) => readFileSync(join(ROOT, "skills", n, "SKILL.md"), "utf8");

test("skills: no example rule that decides a condition has appliesTo (it would not answer the product question)", () => {
  for (const name of SKILLS) {
    for (const m of skillText(name).matchAll(/\{[^{}]*"decides":\s*"condition:[^"]*"[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g))
      assert.doesNotMatch(m[0], /appliesTo/, `${name}: ${m[0]}`);
  }
});

test("skills: author and setup say a product question is answered only by a rule with no appliesTo", () => {
  for (const name of ["author", "setup"]) assert.match(skillText(name), /rule with no `appliesTo`/, name);
});

test("skills: author and validate say validate checks the schemas (misspelt keys, bad values)", () => {
  for (const name of ["author", "validate"]) assert.match(skillText(name), /misspelt key/i, name);
});

test("skills: work says draft check counts product questions in what it closes", () => {
  assert.match(skillText("work"), /nothing left to close[^\n]*(product question|project:)/i);
});
