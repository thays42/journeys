---
name: build
description: Build one self-contained, read-only HTML file of the Journeys explorer for a project's product model, to share or publish.
argument-hint: "[.journeys folder or project folder] [-o out.html] [--theme theme.css] [--base-url URL]"
---

Build a single-file explorer.

1. Path: use the path in `$ARGUMENTS` if given. Otherwise run from the project root with no path.
2. Validate first (`node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate [path]`). Stop on errors.
3. Run:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" build [path] -o <out.html> [--theme <css>] [--base-url <url>]
   ```
   Default output: `journeys.html` in the current folder. If `.journeys/theme.css` exists and no theme was given, pass `--theme .journeys/theme.css`.
4. The file opens from `file://` with no server. It holds the model, drafts, requests, History and review comments as they are now. It is **read-only**: no edits, no Accept, no requests to Claude.
5. Readers can leave comments. They are kept in the reader's browser; "Copy comments for Claude" copies them. To bring them back, save the copied text to a file and run `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" comments import <file>`; the `review` skill acts on them.
6. Previews still load from their URLs. Relative previews resolve from the output file's folder to the `.journeys` folder, so they show only if the screens ship next to it. If the HTML will be hosted elsewhere, pass `--base-url` with the URL of the `.journeys` folder.
7. Report the output path and size.
