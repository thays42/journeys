---
name: author
description: Write or edit journey files in .journeys/journeys/ - add a journey, change steps, rename screens, mark gaps. Use when creating journeys from docs, code, tickets or a description, or when changing existing journeys. For journeys from a live conversation with a person, use the interview skill; to turn interview notes (.journeys/notes/*.md) into journeys, use this skill.
argument-hint: "[what to add or change]"
---

# Write and edit journeys

Read `.journeys/project.json` first for actor, surface, group and screen ids. Then read the journey files you will touch: `.journeys/journeys/*.json` (hidden folder: use this path, not a broad search). If the project has no journeys folder, use the `setup` skill first.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below). Example files: `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/journeys/`.

## One journey = one file

`.journeys/journeys/j-tasks-01.json`:

```json
{
  "$schema": "https://raw.githubusercontent.com/thays42/journeys/main/schema/journey.schema.json",
  "id": "j-tasks-01",
  "title": "Capture a task before I forget it",
  "group": "tasks",
  "status": "exists",
  "trigger": "A thought while away from the desk.",
  "outcome": "The task is on today's list.",
  "frequency": { "cadence": "daily", "note": "several times" },
  "evidence": "\"If it takes more than two taps I just don't bother.\"",
  "steps": [
    { "actor": "user", "action": "Open the app on Today.", "surface": "phone", "screen": "Today" },
    { "actor": "user", "action": "Tap + and type the task.", "surface": "phone", "screen": "Quick add",
      "state": { "sheet": 1, "draft": "Book the dentist" } },
    { "actor": "system", "action": "Sync the task to the desk planner.", "surface": null }
  ]
}
```

## Fields

| Field | Rule |
|---|---|
| `id` | `j-<group>-<nn>`, stable. File name must be `<id>.json`. |
| `title` | The goal in the subject's words, first person. |
| `group` | A group id from project.json. Required when groups exist. `touches`: other groups it uses. |
| `status` | `exists` (works today) or `wanted` (not supported yet). `statusNote` explains. |
| `origin` | `interview` (default), `proposal`, or `added`. |
| `trigger`, `outcome` | What starts it; what is true at the end. |
| `frequency` | `cadence`: daily, weekly, monthly, rarely, unknown. `note`. `estimated: true` if a guess. |
| `evidence` | A quote or pain point, if you have one. Do not invent quotes. |

Step fields: `actor` and `action` (one sentence, present tense) are required. `surface`: id, list of ids, or `null` for a background step; leave out if unknown. `screen`: a key in `project.json` `screens`. `state`: object sent to the preview so it shows this moment. `note`. `highlight {x,y,w,h,text}`: review callout in viewport pixels. `beats`: animation, see the `beats` skill. `checks`: what must be true after the step, and journey `test`: path to its spec; see the `test` skill. `ext`: host data passed to the preview untouched.

## Rules

- Steps are the spine. Screens, surfaces and gaps are derived from steps. Never list them in a journey.
- One step = one thing the actor does or sees. Split "open, tap and type" into steps when the screen changes.
- Every `screen` a step names must exist in `project.json` `screens`. A new screen with no design yet: add it with `"status": "missing"`. That is a gap. Gaps are the build list, not errors.
- When a screen gets a preview page, set `"status": "built"` and `"preview"` (see the `screens` skill).
- Rename a screen: change the key in project.json, then update every step that names it: `grep -l '"screen": "Old name"' .journeys/journeys/*.json`.
- New journey: next free number in the group. Order in the explorer is group order, then id.
- Keep JSON 2-space indented. Keep `$schema` at the top of each file.

## New or changed journeys for review

Proposals go on a git branch, never straight to main. The explorer shows the branch as a batch: new, changed and removed journeys, each with Before (the branch point) and After. `journeys batch` lists it.

- Change a journey in place; do not copy it to a new id. Before and After are matched by id, and steps by content.
- A changed step on a built screen still renders the current preview. If the change needs a new look, update the preview on the branch, or add a missing screen for the new part. The reviewer then sees the live app where nothing changed and the mock where it did.
- Review comments come back through the `review` skill.

## Check

Run `journeys validate` after every change and fix all errors (each names its file). Then `journeys status` to report journeys, gaps and screens to build. Offer `/journeys:view` to look at the result.
