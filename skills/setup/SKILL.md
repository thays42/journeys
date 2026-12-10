---
name: setup
description: Set up Journeys in a project - create the .journeys/ folder, define actors, surfaces, groups and screens in project.json, add a theme, and convert an old single journeys.json. Use when a project has no journeys yet, or when changing project-level settings.
argument-hint: "[project name]"
---

# Set up Journeys in a project

Journeys documents a product as user journeys: ordered steps, each on a surface and screen. The explorer shows them as a definition list and as a clickable walkthrough with live screen previews.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" <command>` (Node 18+). Below, `journeys` means that command.

## Layout

```
.journeys/
  project.json            project, actors, surfaces, groups, fixtures, screens
  journeys/
    j-tasks-01.json       one journey per file; file name = id + ".json"
  theme.css               optional, maps your design system to --je-* variables
```

- `.journeys/` is hidden. Many tools (ripgrep, some globs) skip dot folders. Always use explicit paths such as `.journeys/journeys/*.json`, or `rg --hidden`.
- A visible `journeys/` folder with the same layout also works. One `journeys.json` file with everything also works (older format).
- Schemas: `${CLAUDE_PLUGIN_ROOT}/schema/project.schema.json`, `journey.schema.json`, and `journeys.schema.json` (single file).
- Full example: `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/`, with the app in `examples/todo/app/` and the previews that draw its views in `examples/todo/screens/`.

## Commands

| Command | Does |
|---|---|
| `journeys init [dir] --name NAME` | Create a minimal `.journeys/project.json` and an empty `use-cases/` (the product model) |
| `journeys status` | Journeys, gaps, screens to build |
| `journeys validate` | Check all files. Errors name the file to fix |
| `journeys serve [--theme css] [--port n]` | Local explorer at http://127.0.0.1:4321/ |
| `journeys build -o out.html` | One self-contained HTML file |
| `journeys split journeys.json` | Old single file to `.journeys/` folder |
| `journeys join -o journeys.json` | Folder to one file |

With no path, commands look in the current folder for `.journeys/`, then `journeys/`, then `journeys.json`.

## Steps

1. If `.journeys/` or `journeys.json` already exists, run `journeys status` and stop here unless the user wants changes. If only `journeys.json` exists, offer `journeys split journeys.json` (it rewrites relative preview paths), then delete the old file after the user agrees.
2. Run `journeys init --name "<project>"`. It writes a minimal `project.json` (`{ "project": { "name": … } }`) and an empty `use-cases/`; add surfaces, personas and the rest yourself.
3. Edit `.journeys/project.json` to fit the product:
   - `project`: `name`, `subject` (the person the journeys are about), `description`.
   - `actors`: who acts in steps. Keys are ids, each `{ "label": "..." }`.
   - `surfaces`: where steps happen. A surface with `viewport {width, height}` is a frame and gets its own walkthrough view. A surface without a screen of its own (voice, watch, notification) sets `"frame": "<other surface id>"` to render inside it.
     A frame can set `"colorScheme": "dark"` when the product is shown and tested in dark; the default is light. Mocks and tests both use it.
   - `groups`: ordered list `{ "id", "label" }`. Journey ids follow `j-<group>-<nn>`.
   - `fixtures` (optional): sample data every screen shows, such as the tasks or books the journeys are walked on.
     Any object.
     It is sent to preview pages with every step; see the `screens` skill.
     When the mock is built from the app's code (the default, see `screens`), the sample data lives in the app as its dev seed instead, and `fixtures` can stay empty.
   - `screens`: keys are screen names used by steps. Each has `status` `built` or `missing`, `surface`, optional `preview` URL and `description`. Start empty or with known screens. See the `screens` skill.
4. Theme (optional). The explorer reads only `--je-*` CSS variables. Write `.journeys/theme.css` that maps the host design system onto them:
   ```css
   :root {
     --je-font: var(--font-sans);
     --je-bg: var(--color-bg);  --je-surface: var(--color-card);  --je-stage: var(--color-bg-subtle);
     --je-text: var(--color-fg); --je-muted: var(--color-fg-muted);
     --je-border: var(--color-border); --je-accent: var(--color-brand);
     --je-primary: var(--color-fg); --je-on-primary: var(--color-bg);
     --je-gap: #A1251B; --je-ok: #2E6B3A; --je-highlight: #2F6FDE;
   }
   :root[data-je-theme="dark"] { /* same keys, dark values */ }
   ```
   The full list with defaults is in `${CLAUDE_PLUGIN_ROOT}/src/tokens.css`. Plain values work if the design system has no CSS variables. Pass it with `--theme .journeys/theme.css`.
5. Decide how the screens will be mocked before the first one is made: from the app's own code (the default; it means choosing the app's stack and its sample data now) or as a throwaway HTML page for early exploration. The `screens` skill has both.
6. Run `journeys validate`. Then write journeys with the `interview` skill (from a person) or the `author` skill (from docs, code or a description).
