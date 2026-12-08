---
name: validate
description: Check a project's journeys (.journeys/ folder or journeys.json) against the Journeys schema and report errors, warnings, gaps and screens to build.
argument-hint: "[journeys folder or journeys.json]"
---

Validate journeys with the Journeys CLI. Node 18 or later is required. If `node` is missing, say so and stop.

1. Path: use `$ARGUMENTS` if given. Otherwise run from the project root with no path; the CLI finds `.journeys/`, then `journeys/`, then `journeys.json`. If it finds none, look for other `project.json` or `journeys.json` files (search hidden folders too: `.journeys` is a dot folder), and ask if there are several.
2. Run:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate [path]
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" status [path]
   ```
3. Report in a few lines: ok or the error count, then each error with its file and the fix you suggest. Group warnings. Add the status summary (journeys, gaps, screens to build). Do not edit files unless the user asks; the `author` skill covers edits.
