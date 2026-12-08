---
name: validate-journeys
description: Check a journeys.json file against the journey explorer schema and report errors, warnings and gap counts.
argument-hint: "[path to journeys.json]"
---

Validate a journeys file with the journey explorer CLI.

1. Find the file: use `$ARGUMENTS` if given. Otherwise look for `journeys.json` in the project (try `journeys.json`, `docs/journeys.json`, then search). If there are several, ask which one.
2. Run:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" validate <file>
   ```
   Node 18 or later is required. If `node` is missing, say so and stop.
3. Report the result in a few lines: ok or the error count, then each error with the fix you suggest. Group warnings. Do not edit the file unless the user asks.
