---
name: validate
description: Check a project's Journeys product model (.journeys/ with project.json and use-cases/) and report errors, warnings, open questions and missing screens.
argument-hint: "[.journeys folder or project folder]"
---

Check the product model with the Journeys CLI. Node 18 or later is required. If `node` is missing, say so and stop.

1. Path: use `$ARGUMENTS` if given. Otherwise run from the project root with no path; the CLI finds `.journeys/`. If it finds none, search for `project.json` next to a `use-cases/` folder (search hidden folders too: `.journeys` is a dot folder), and ask if there are several. If the CLI says "Not a product folder: run journeys init", the folder is in the old format or empty: say so and point to the `setup` skill.
2. Run:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate [path]
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" status [path]
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" coverage [path]
   ```
   `validate` exits 1 on errors; warnings do not fail. It checks each file against the schemas, so a misspelt key or a bad value (an unknown `status`, `mode` or `outcome`) is an error. `status` lists every use case with its layers, extensions and open questions. `coverage` lists the open questions and the unpredicted extensions (`coverage [path] <use case>` for one).
3. If any screen has a `preview` and the project has the `playwright` package, also check the previews in a headless browser:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" check [path]
   ```
   `check` loads each step of every main scenario on its preview and fails on a page that throws, a console error or warning, a preview that does not load, or a tap whose anchor is not on the screen. Without Playwright it says so and exits 1: report that the previews were not checked. Do not install anything unasked.
4. Report in a few lines: ok or the error count, then each error with its file and the fix you suggest. Group warnings. Add the totals from `status` (use cases, open questions, missing screens) and, if it ran, each `check` failure with its use case, step, beat and screen.
5. Do not edit files. To fix the model, Claude writes a draft (the `author` skill) that the owner accepts in the explorer; the owner may fix files directly.
