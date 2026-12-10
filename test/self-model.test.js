// Journeys modelled in itself (.journeys/ at the repo root): the model validates, and its explorer screens match the
// explorer as built: every screen with a route names a hash route the router accepts, and every lens has a screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseRoute, LENSES, TABS } from "../src/app/router.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "cli", "journeys.mjs");
const project = () => JSON.parse(readFileSync(join(ROOT, ".journeys", "project.json"), "utf8"));

/** The hash part of a screen's route ("#/uc/:id/map"), or null when it has none. */
const hashOf = (route) => (typeof route === "string" && route.includes("#") ? route.slice(route.indexOf("#")) : null);

/** The lens a hash route names, when the router accepts it as that lens; else null. */
function lensOf(route) {
  const hash = hashOf(route);
  if (!hash) return null;
  const [lens, , tab] = hash.replace(/^#\/?/, "").split("?")[0].split("/");
  const r = parseRoute(hash);
  if (r.lens !== lens) return null;
  if (lens === "uc" && tab !== undefined && !TABS.includes(tab)) return null;
  return lens;
}

test("journeys validate . exits 0 with 0 errors", () => {
  const r = spawnSync(process.execPath, [CLI, "validate", "."], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /\b0 errors\b/);
});

test("every screen with a route names a hash route the explorer's router accepts", () => {
  const screens = Object.entries(project().screens || {}).filter(([, s]) => s.route !== undefined);
  assert.ok(screens.length > 0, "no screen has a route");
  const bad = screens.filter(([, s]) => !lensOf(s.route)).map(([n, s]) => `${n}: ${s.route}`);
  assert.deepEqual(bad, []);
});

test("every lens of the rail and its pages has a screen in the model", () => {
  const have = new Set(Object.values(project().screens || {}).map((s) => lensOf(s.route)).filter(Boolean));
  assert.deepEqual(LENSES.filter((l) => !have.has(l)), []);
});
