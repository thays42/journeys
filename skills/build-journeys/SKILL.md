---
name: build-journeys
description: Build a self-contained HTML file of the journey explorer for a journeys.json file, to share or publish.
argument-hint: "[path to journeys.json] [-o out.html] [--theme theme.css] [--base-url URL]"
---

Build a single-file explorer.

1. Find the file: use the path in `$ARGUMENTS` if given. Otherwise look for `journeys.json` in the project.
2. Run:
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" build <file> -o <out.html> [--theme <css>] [--base-url <url>]
   ```
   Default output: `journeys.html` next to the journeys file. Pass through any options in `$ARGUMENTS`.
3. Previews still load from their URLs. If the file has relative `preview` URLs and no `--base-url` was given, tell the user that previews show only when the screens are next to the HTML file or hosted at a base URL.
4. Report the output path and size.
