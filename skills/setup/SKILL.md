---
name: setup
description: Set up Journeys in a project - create the .journeys/ product model and fill project.json with personas, actors, goals, surfaces, screens, objects, conditions and rules. Use when a project has no .journeys/ folder yet, or when changing project-wide settings.
argument-hint: "[project name]"
---

# Set up Journeys in a project

Journeys models a product as use cases. A use case has a goal, a main scenario (ordered steps) and extensions (what else can happen at a step). The explorer shows each use case as a definition, a map and a walkthrough on real screens, and lists the open questions.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" <command>` (Node 18+). Below, `journeys` means that command.

## Layout

```
.journeys/
  project.json          surfaces, personas, actors, goals, groups, screens, objects, conditions, limits, rules
  use-cases/
    uc-lists-01.json    one use case per file; file name = id + ".json"
  drafts/               Claude's proposed changes, waiting for the owner
  theme.css             optional, maps your design system to --je-* variables
```

- `.journeys/` is hidden. Many tools (ripgrep, some globs) skip dot folders. Use explicit paths such as `.journeys/use-cases/*.json`, or `rg --hidden`.
- Schemas: `${CLAUDE_PLUGIN_ROOT}/schema/project.schema.json` and `${CLAUDE_PLUGIN_ROOT}/schema/use-case.schema.json`.
- Full example: `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/`, with the app in `examples/todo/app/` and its previews in `examples/todo/screens/`.

## Commands

| Command | Does |
|---|---|
| `journeys init [dir] --name NAME` | Create `.journeys/project.json` and an empty `use-cases/` |
| `journeys validate` | Check all files. Errors name the file to fix |
| `journeys status` | Every use case with its layers, extensions and open questions |
| `journeys serve` | The explorer at http://127.0.0.1:4321/ |

With no path, commands look in the current folder for `.journeys/`. A folder in the old format is refused with "Not a product folder: run journeys init".

## Layers

A model starts light and gets heavier as the product settles. Each layer is optional. A use case's layers are read from what it has.

| Layer | Write | Turns on |
|---|---|---|
| L0 Sketch | use case `title`, `trigger`, `outcome`; steps with `action` and `response`; extensions with `at`, `when`, steps and `end` | scenarios, the Map, a text walkthrough |
| L1 Screens | `screen` on steps; screen `states` | previews, missing screens, unreached states |
| L2 People and systems | more personas, `actors`, `uses`, `requires`, `inputs`, `optional`, `checks` | questions about silent parties, agents, outside systems, roles, inputs |
| L3 Objects | `objects` with states and transitions; `transitions` on steps | object questions, uncaused transitions |
| L4 Conditions and rules | `conditions`, `rules` | condition questions; one rule that decides many |

**Start at L0.** Missing means unknown, not none: a use case with no objects is not asked object questions. For a small product, stop at L2 plus the one or two objects that matter.

## Steps

1. If `.journeys/project.json` exists, run `journeys status` and stop unless the user wants changes.
2. Run `journeys init --name "<project>"`. It writes `{ "project": { "name": … } }`, an empty `use-cases/` and a `.gitignore`. Add the rest yourself.
3. Fill `.journeys/project.json`. Keys are ids. Add only what you know; every part is optional.
   Edit the file directly only while setting up a new model, before the owner has opened it in `journeys serve` (no `.journeys/.serve-state.json` yet). After that, Claude changes the model only through a draft in `.journeys/drafts/<id>/` (see the `work` skill), checked with `journeys draft check .journeys/drafts/<id>`; the owner accepts it in the explorer.
   - `project`: `name`, `description`.
   - `surfaces`: where steps happen, `{ "label" }`. A surface with `viewport {width, height}` is a frame in the walkthrough. A surface with no screen of its own (watch, voice) sets `"frame": "<surface id>"`. `"colorScheme": "dark"` when the product is shown dark.
   - `personas`: the people the product serves, `{ "label", "description", "roles": [...] }`. A role is what they may do; a step or screen `requires` it.
   - `actors`: everything else that acts, `{ "label", "kind" }`, kind `agent` (AI or bot), `external` (a system you do not own), `timer` or `person`. `system` (your own back end) is built in. `"askOnce": true` on an engine called at many steps.
   - `goals`: what personas want, `{ "title", "personas": [...] }`. Each use case has one goal.
   - `groups` (optional): product areas, `[{ "id", "label" }]`. A use case id `uc-<group>-<nn>` puts it in that group.
   - `screens`: keyed by name, `{ "surface", "preview", "description", "states" }`. `states`: `{ "<id>": { "label", "default": true } }`. Bind a state to a fact with `"when": "object:list:shared"` or `"condition:offline"`. `"ask": false` for a mode (searching, editing). See the `screens` skill for previews.
   - `objects` (L3): `{ "label", "states": { "<id>": {} }, "transitions": [{ "from", "to", "cause" }] }`. `from` may be `none` (created) or `*`; `to` may be `none` (destroyed). `cause`: `actor` (default), `timer`, `external`, or `derived` with `on`. A final state has `"final": true`.
   - `conditions` (L4): facts about the world, device or account, `{ "label" }`. Give each a scope: `surfaces`, `concerns` (`object:…`, `screen:…`, `actor:…`, `group:…`), or `"everywhere": true`. A condition with no scope is not asked. `values` makes it a setting; the first value is assumed. A condition is asked once for the product. `"ask": "per-use-case"` asks it in each use case in scope instead, where an extension with `on` answers it.
   - `rules` (L4): one sentence that decides a question for many use cases, `{ "text", "decides": "<key or pattern>", "appliesTo": { "groups": [...] } }`. `appliesTo` is optional. A condition is asked once for the product, so only a rule with no `appliesTo` answers it. A rule with no `decides` is an invariant.
   - `limits` (L2): numbers and thresholds the product enforces (a quota, a maximum size, a daily limit), by id: `{ "list-size": { "label": "At most 500 tasks in a list", "about": "object:list" } }`. `label` says what the limit is; `about` (optional) is an `object:`, `screen:`, `actor:` or `group:` reference. The value lives in the label or the product, not in the model. A step that enforces a limit names it in `checks` (`"checks": ["list-size"]`); that asks `limit:<id>@<step>`: what happens when the limit is reached. `journeys validate` reports a limit id in `checks` that `limits` does not declare.
4. Go through the condition checklist once and decide each one: add it with a scope, or leave it out.
   - offline, per surface;
   - signed out, or the session expired;
   - the OS denies a permission (notifications, location, camera);
   - first run, with no data;
   - storage or quota full;
   - another device or tab changes the same thing.
5. Theme (optional). The explorer reads only `--je-*` CSS variables. Write `.journeys/theme.css` that maps the host design system onto them. The list with defaults is in `${CLAUDE_PLUGIN_ROOT}/src/tokens.css`; see `${CLAUDE_PLUGIN_ROOT}/themes/dark.css`. `journeys build --theme .journeys/theme.css` uses it.
6. Decide how screens will be mocked before the first one: from the app's own code (default) or as a throwaway HTML page. The `screens` skill has both.
7. Run `journeys validate` and fix every error. Then write use cases with the `interview` skill (from a person) or the `author` skill (from docs, code or a description). Claude writes use cases as a draft the owner accepts; the owner may edit `project.json` directly.
