---
name: view-journeys
description: Open the journey explorer on a journeys.json file in a local web server, optionally with a theme CSS file.
argument-hint: "[path to journeys.json] [--theme theme.css] [--port 4321]"
---

Serve the journey explorer for a journeys file.

1. Find the file: use the path in `$ARGUMENTS` if given. Otherwise look for `journeys.json` in the project. If there are several, ask which one.
2. Validate first:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" validate <file>
   ```
   If it reports errors, show them and stop.
3. Start the server **in the background** (it keeps running):
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" serve <file> [--theme <css>] [--port <n>]
   ```
   Pass through `--theme` and `--port` from `$ARGUMENTS`. If the project has a theme file for the explorer (CSS that sets `--je-*` variables), offer it.
4. Tell the user the URL (default http://localhost:4321/) and the keys: ← → steps, Space play or pause, `,` `.` beats, J play journey, [ ] journeys, ⌘K open.

The journeys file's folder is served at `/data/`, so relative `preview` URLs work. Preview pages can import `/src/screen-client.js`.
