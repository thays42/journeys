---
name: view
description: Open the Journeys explorer on a project's journeys (.journeys/ folder or journeys.json) in a local web server, optionally with a theme CSS file.
argument-hint: "[journeys folder or journeys.json] [--theme theme.css] [--port 4321]"
---

Serve the Journeys explorer.

1. Path: use the path in `$ARGUMENTS` if given. Otherwise run from the project root with no path (the CLI finds `.journeys/`, `journeys/`, or `journeys.json`).
2. Validate first:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate [path]
   ```
   If it reports errors, show them and stop.
3. Start the server **in the background** (it keeps running):
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" serve [path] [--theme <css>] [--port <n>] [--root <dir>]
   ```
   Pass through options from `$ARGUMENTS`. If `.journeys/theme.css` exists, pass `--theme .journeys/theme.css`.
4. Tell the user the URL (default http://localhost:4321/) and the keys: ← → steps, Space play or pause, `,` `.` beats, J play journey, [ ] journeys, 1 2 Definition or Walkthrough, S surface, ⌘K open.
   A journey opens on Walkthrough once one of its screens is built, and on Definition (the full spec, with the Tests row) before that.
   "Journeys" in the breadcrumb clears every list filter.

The server serves `--root` (default: the current folder) at `/data/`, so relative `preview` URLs work as long as the screens are under it. Journey files are re-read on each page load, so edits show on refresh. Preview pages can import `/src/screen-client.js`.
