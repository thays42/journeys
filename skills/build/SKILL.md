---
name: build
description: Build a self-contained HTML file of the Journeys explorer for a project's journeys, to share or publish.
argument-hint: "[journeys folder or journeys.json] [-o out.html] [--theme theme.css] [--base-url URL]"
---

Build a single-file explorer.

1. Path: use the path in `$ARGUMENTS` if given. Otherwise run from the project root with no path.
2. Validate first (`node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate [path]`). Stop on errors.
3. Run:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" build [path] -o <out.html> [--theme <css>] [--base-url <url>]
   ```
   Default output: `journeys.html` in the current folder. If `.journeys/theme.css` exists and no theme was given, pass it.
4. Previews still load from their URLs. Relative previews are rewritten to work from the output file's folder, so they show only if the screens ship next to it. If the HTML will be hosted elsewhere, pass `--base-url` with where the screens live.
5. Report the output path and size.
