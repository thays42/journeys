# Skills and Dogfood Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the plugin's skills, schemas and CLI speak only the product model, then model Journeys itself in `.journeys/` at the repo root as the acceptance test.

**Architecture:** Plans 1–3 built the model (`src/product/`), editing and the queue, and the Preact explorer (`src/app/`). The CLI still reads old-format folders for `validate`, `status`, `export`, `drift`, `results`, `check` and `comments`, and most skills still describe journeys, `journeys/` folders, `split`, `batch` and `--journey`. This plan removes the old path from the CLI, writes JSON schemas for the new files, rewrites the skills, and checks them mechanically. Then it writes the self-model through the same draft-and-accept loop the skills describe, so the dogfood also tests the skills.

**Tech Stack:** Node 18+, ES modules, `node:test`, no npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-product-model-design.md`, revision 7. Sections: "Modelling guide", "Layers", "project.json", "Use case file", "Claude's side", "CLI and skills", "Example and dogfood", "Terms".

## Global Constraints

- Terms: one word per idea, as in the spec's "Terms" (use case, extension, scenario, decision, draft, request, condition, rule). Skills and CLI text say "use case", never "journey", except in the product's name.
- Claude writes the model only through drafts (spec, "Claude's side"). Skills that change the model end in a draft folder checked with `journeys draft check`; direct edits are for the owner.
- Removed and gone everywhere: `journeys/` folders, `journeys.json`, `split`, `join`, `batch`, `build --compare`, `--journey`, `--theme` on `serve`, `j-…` ids.
- Plain, short skill text. Each skill names the exact CLI commands it uses, with `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"`.
- Commit messages end with the session's two trailer lines.

## Review Focus

1. A skill that names a command, flag or key the CLI or explorer does not have. The owner follows it and gets "Unknown command". Pinned by the skill lint test (Task 2).
2. An old-format folder (`.journeys/journeys/*.json`) given to any command. Expected: one clear message, "Not a product folder: run journeys init", and exit 1, never a stack trace. Pinned in Task 1.
3. A draft written by following `skills/author` that `journeys draft check` accepts but Accept then refuses, or the reverse. Pinned by Task 4's round trip through the server API.
4. The self-model mentions a screen, object or step the explorer does not have, or misses one it does. Task 5 checks the model's screens against `src/app/` lenses and routes.
5. Schemas that reject a valid model (the example, a stress fixture) or accept a misspelt top-level key. Pinned in Task 1.

---

### Task 1: CLI on the product model only, and JSON schemas

**Files:**
- Modify: `cli/journeys.mjs` (drop the old-format branches of `validate`, `status`, `export`, `drift`, `results`, `check`, `comments`; drop imports of `src/store.js` and `src/model.js` from the CLI where nothing else needs them)
- Create: `schema/project.schema.json`, `schema/use-case.schema.json`
- Delete: `schema/journey.schema.json`, `schema/journeys.schema.json`, old `schema/project.schema.json` content (replaced)
- Modify: `src/product/load.js` or `init` so `init` writes `$schema` URLs to the new files (`https://raw.githubusercontent.com/thays42/journeys/main/schema/project.schema.json`, `…/use-case.schema.json`)
- Test: `test/cli.test.js`, new `test/schema.test.js`, `test/helpers/schema.js` (a small JSON Schema subset checker: type, properties, required, additionalProperties, items, enum, oneOf/anyOf, $ref to `#/$defs/...`)

**Interfaces:**
- Consumes: `src/product/index.js` (`loadProduct`, validate, status), `src/product/legacy.js` `legacyDoc` (still used by export/drift/check on main scenarios; `src/model.js` stays as its library).
- Produces: `schema/project.schema.json`, `schema/use-case.schema.json`; `checkSchema(schema, doc) → string[]` in `test/helpers/schema.js`.

- [ ] **Step 1: Write failing tests.**
  - `test/cli.test.js` "old-format folder is refused by every command": copy `test/fixtures/legacy-todo/` to a temp dir; for each of `validate`, `status`, `coverage`, `export --playwright`, `check`, `comments`, `serve`, `build`, run the CLI and assert exit code 1 and stderr containing `Not a product folder: run journeys init`, with no `at ` stack lines.
  - `test/schema.test.js`: `examples/todo/.journeys/project.json` and every `use-cases/*.json` pass `checkSchema` with `[]`; same for every fixture under `test/fixtures/stress/*/.journeys/` (or wherever the golden test reads them); a project with a top-level key `personnas` fails with a message naming it; a use case with `extensions[0].at` missing fails.
  - `init` in a temp dir writes `$schema` pointing at the new file names.
- [ ] **Step 2: Run** `node --test test/cli.test.js test/schema.test.js`. Expected: the new tests fail (old-format commands succeed; schema files missing).
- [ ] **Step 3: Implement.** Write the schemas from the spec's "project.json" and "Use case file" sections, matching what `src/product/validate.js` accepts; allow `$schema`. Keep `additionalProperties: false` at the top level of both files and on steps and extensions, so misspellings are caught; leave open objects where the spec allows free keys (`start.objects`, `decisions`). Remove the old-format branches. Remove `test/fixtures/legacy-todo/` tests that exercised only the old CLI path; keep tests of `src/model.js` that `legacyDoc` depends on.
- [ ] **Step 4: Run** `node --test`. Expected: all pass (1 skipped as before).
- [ ] **Step 5: Commit** `feat: CLI reads only the product model; schemas for project.json and use case files`.

### Task 2: Skill lint test, and setup, validate, view and build skills

**Files:**
- Create: `test/skills.test.js`
- Modify: `skills/setup/SKILL.md`, `skills/validate/SKILL.md`, `skills/view/SKILL.md`, `skills/build/SKILL.md`, `.claude-plugin/plugin.json` (descriptions if they mention journeys)

**Interfaces:**
- Consumes: the CLI's `--help` and `<command> --help` output; `src/app/` key handling (for keys a skill lists).
- Produces: the lint test later tasks rely on to check their skills.

- [ ] **Step 1: Write `test/skills.test.js`.** For every `skills/*/SKILL.md`:
  - every `journeys.mjs <cmd>` or `journeys <cmd>` names a command in the CLI's usage, and every `--flag` after it on the same line is in that command's `--help` output;
  - no banned text: `journeys.json`, `.journeys/journeys/`, `journeys split`, `journeys join`, `journeys batch`, `--compare`, `--journey `, `--theme` on a `serve` line, `j-[a-z]+-\d\d`;
  - every path under `examples/` or `schema/` that the skill names exists;
  - the frontmatter `description` does not say "journey" except as the product name "Journeys".
- [ ] **Step 2: Run** `node --test test/skills.test.js`. Expected: FAIL, listing the out-of-date skills.
- [ ] **Step 3: Rewrite** `setup` (run `init`; fill `project.json`: personas with roles, actors, goals, surfaces, screens with states, objects with states and transitions, conditions with scope, rules, limits; go through the spec's condition checklist once; explain layers L0–L4 and say to start at L0), `validate` (`validate`, `status`, `coverage`, then `check` if previews and Playwright), `view` (`serve`, the explorer's real keys from `src/app/`, the rail's lenses, that edits save in place and Claude's requests need `/journeys:work`), `build` (`build -o`, read-only, comments collected in the browser). Update the skill table in `README.md` to match.
- [ ] **Step 4: Run** `node --test`. Expected: the lint test still fails only on skills Task 3 owns (`author`, `interview`, `review`, `test`, `implement`, `screens`, `beats`). Mark those as a known list in the test for now (`const PENDING = [...]`) so the suite is green; Task 3 empties it.
- [ ] **Step 5: Commit** `docs: setup, validate, view and build skills on the product model; skill lint test`.

### Task 3: author, interview, review, test, implement, screens and beats skills

**Files:**
- Modify: `skills/author/SKILL.md`, `skills/interview/SKILL.md`, `skills/review/SKILL.md`, `skills/test/SKILL.md`, `skills/implement/SKILL.md`, `skills/screens/SKILL.md`, `skills/beats/SKILL.md`, `skills/work/SKILL.md` (only where it points at the others), `test/skills.test.js` (empty `PENDING`)

**Interfaces:**
- Consumes: the draft format from `src/product/drafts.js` (`draft.json`: `id`, `request?`, `summary`, `ops`, `groups?`), `journeys draft check`, op kinds from `src/product/ops.js`, step id rules from `fillIds`.

- [ ] **Step 1: Run** `node --test test/skills.test.js` with `PENDING` emptied. Expected: FAIL on these seven skills.
- [ ] **Step 2: Rewrite.**
  - `author`: the model's files and layers; the whole modelling guide table from the spec, as rules to follow; how to write an extension (`at`, `when`, steps, `rejoin`/`end`/`continues`, `mode`), a decision, a rule; every change goes in a draft folder `.journeys/drafts/<id>/draft.json` with ops, checked with `journeys draft check`, never a direct edit; then `journeys coverage` to see what is still open. One worked example: adding extension 2a to `uc-tasks-01` in the todo example, as a draft.
  - `interview`: main scenario first, at L0 (actions as sentences); then the extension pass: walk `journeys coverage <uc>` and ask each open question in plain words, and at each step ask "what else might this person want to do here?"; record answers as extensions or decisions (not applicable with a reason); deepen a layer only when the answers need it; end with one draft for the whole interview.
  - `review`: `comments` lists by use case and step id (`2a.1`); comments on extensions; reply, resolve; changes to the model go through a draft.
  - `test`, `implement`: `--use-case`, main scenarios only, step ids; `export --playwright`, `drift`, `results`, `check`.
  - `screens`: screen states (`screenState`, the preview declares `states`), `onJourneyStep(draw, { states })`; unreached and undrawn states in the Screens lens.
  - `beats`: the example path `examples/todo/.journeys/use-cases/`, extension steps take beats the same way.
- [ ] **Step 3: Run** `node --test`. Expected: all pass.
- [ ] **Step 4: Commit** `docs: author, interview, review, test, implement, screens and beats skills on the product model`.

### Task 4: The author skill's draft round trip, tested

**Files:**
- Create: `test/skills-roundtrip.test.js`

**Interfaces:**
- Consumes: `createAppServer` / `createProductHandler` from `src/product/app-server.js` / `server.js`; `journeys queue next|done`; the worked example in `skills/author/SKILL.md`.

- [ ] **Step 1: Write the test.** Copy `examples/todo` to a temp dir. Extract the worked example's `draft.json` from `skills/author/SKILL.md` (the first ```json block after the heading "Worked example"), write it to `.journeys/drafts/<id>/draft.json`, run `journeys draft check` (exit 0), start the server, POST the accept the explorer sends, then assert `journeys validate` has 0 errors and `journeys coverage uc-tasks-01 --json` lists the new extension. Second case: post a request through the server, run `journeys queue next --pid <this process pid>` then `queue done <id> --draft <dir>`, and assert the draft shows in `/__product__` linked to the request.
- [ ] **Step 2: Run** it. Expected: PASS if the skill's example is right; if it fails, fix the skill text, not the test.
- [ ] **Step 3: Run** `node --test`. Expected: all pass.
- [ ] **Step 4: Commit** `test: the author skill's worked draft accepts through the server`.

### Task 5: Journeys modelled in itself

**Files:**
- Create: `.journeys/project.json`, `.journeys/use-cases/*.json`, `.journeys/.gitignore` (as `init` writes it)
- Create: `docs/superpowers/stress/journeys-self-v7-findings.md`
- Create: `test/self-model.test.js`

**Interfaces:**
- Consumes: the skills from Tasks 2–3 (follow them as written), `docs/superpowers/stress/journeys-self-v3/.journeys/` as the starting point, the real explorer in `src/app/` (lenses, routes, actions) and the CLI.

- [ ] **Step 1: Write `test/self-model.test.js`:** `journeys validate .` exits 0 with 0 errors; every screen in `.journeys/project.json` whose `route` is set names a hash route that `src/app/router.js` `parseRoute` accepts; the rail's lenses (`LENSES` in `src/app/router.js`) each have a screen in the model.
- [ ] **Step 2: Run** it. Expected: FAIL (no `.journeys/` yet).
- [ ] **Step 3: Model.** Run `init`. Following `skills/setup`, `skills/interview` (with yourself as the subject, describing the explorer as built) and `skills/author`, write the model as **drafts** and accept each through `serve` (as the owner would, via the API), not by writing files directly. Upgrade the v3 self-model to revision 7 and to what plans 1–3 actually built: personas (owner), actors (Claude, the worker heartbeat timer, the file system), goals, screens for each lens and page, objects (use case, extension, decision, draft, request, comment, worker), conditions (serve stopped, no Claude listening, built file read-only), use cases for define, review a draft, decide branches, walk through, edit in place, request work from Claude, comments, build and share. Then run `journeys coverage` and decide the open questions as the owner would; leave real ones open.
- [ ] **Step 4: Write findings.** In `docs/superpowers/stress/journeys-self-v7-findings.md`: counts (use cases, extensions, candidates, open, unpredicted) beside v3's; each thing that was awkward to express, with the use case and the spec section (spec: "anything awkward to express there is a defect in this design"); each place a skill's instructions were wrong or missing, and whether you fixed the skill in this task; each product bug found while using the explorer on its own model (fix small ones test-first in this task; list larger ones).
- [ ] **Step 5: Run** `node --test`. Expected: all pass.
- [ ] **Step 6: Commit** `feat: Journeys modelled in itself; findings`.
