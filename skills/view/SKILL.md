---
name: view
description: Open the Journeys explorer on a project's product model (.journeys/) in a local web server, where the owner edits the model and sends requests to Claude.
argument-hint: "[.journeys folder or project folder] [--port 4321]"
---

Serve the Journeys explorer.

1. Path: use the path in `$ARGUMENTS` if given. Otherwise run from the project root with no path; the CLI finds `.journeys/`.
2. Validate first:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate [path]
   ```
   If it reports errors, show them. The explorer still opens with errors, but parts of the model may not show.
3. Start the server **in the background** (it keeps running):
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" serve [path] [--port <n>] [--host <addr>] [--root <dir>]
   ```
   Pass through options from `$ARGUMENTS`. `--port 0` picks a free port. The server prints its URL.
4. Tell the user the URL (default http://127.0.0.1:4321/) and how to use it:
   - The rail has two parts. **Work**: Inbox (what needs the owner), Coverage (open questions; select rows to decide them together or make a rule), History (accepted and rejected drafts, edits, undo). **Model**: Use cases, Screens, Objects, Conditions. An empty lens says "add" on a served page and is hidden in the built file.
   - A use case has three tabs: `1` Definition, `2` Walkthrough, `3` Map.
   - Keys: `⌘K` / `Ctrl+K` go to anything; in the Walkthrough `←` `→` steps and `Space` play or pause; in an Ask box `⌘↵` / `Ctrl+↵` sends.
   - Edits made in the explorer (titles, steps, labels, decisions) save in place to the file the field names, at once. Undo is in History.
   - Requests to Claude (new use case, extension, Ask) wait in `.journeys/requests/` until a Claude session works the queue. The header says "No Claude session" until then. To answer them, run `/journeys:work` in Claude Code (the `work` skill).
5. Model files changed on disk show in the open page at once (live updates). A change Claude or git made outside the explorer shows in the Inbox as "Changed outside Journeys".

`--root` (default: the folder that holds `.journeys`) is served at `/files/`, so relative `preview` URLs work as long as the screens are under it. Previews can import `/src/screen-client.js`.
