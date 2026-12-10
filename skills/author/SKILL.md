---
name: author
description: Write or edit journey files in .journeys/journeys/ - add a journey, change steps, rename screens, mark gaps. Use when creating journeys from docs, code, tickets or a description, or when changing existing journeys. For journeys from a live conversation with a person, use the interview skill; to turn interview notes (.journeys/notes/*.md) into journeys, use this skill.
argument-hint: "[what to add or change]"
---

# Write and edit journeys

Read `.journeys/project.json` first for actor, surface, group and screen ids. Then read the journey files you will touch: `.journeys/journeys/*.json` (hidden folder: use this path, not a broad search). If the project has no journeys folder, use the `setup` skill first.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below). Example files: `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/use-cases/` (the product model; the old journey format is in `test/fixtures/legacy-todo/`).

## One journey = one file

`.journeys/journeys/j-tasks-01.json`:

```json
{
  "$schema": "https://raw.githubusercontent.com/thays42/journeys/main/schema/journey.schema.json",
  "id": "j-tasks-01",
  "title": "Capture a task before I forget it",
  "group": "tasks",
  "status": "exists",
  "trigger": [
    { "text": "A thought while away from the desk.", "frequency": { "cadence": "daily", "note": "several times" },
      "evidence": "\"If it takes more than two taps I just don't bother.\"" },
    { "text": "Someone asks for something in a meeting.", "frequency": { "rate": { "per": "week", "times": 3 } } }
  ],
  "outcome": "The task is on today's list.",
  "steps": [
    { "actor": "user", "action": "Tap + and type the task.", "response": "The add sheet slides up over Today and shows the task as it is typed.",
      "surface": "phone", "screen": "Today" },
    { "actor": "user", "action": "Save.", "response": "The sheet closes and the task lands at the top of Today.",
      "surface": "phone", "screen": "Quick add", "state": { "sheet": 1, "draft": "Book the dentist" } },
    { "actor": "system", "action": "The desk planner shows the task after the next sync.", "surface": "desk", "screen": "Week planner" }
  ]
}
```

## What a journey is

A journey is a distinct path through the product, not a distinct motive.
Two journeys that differ only in why the user starts them (spotted a book in a shop, heard about one on a podcast) are one journey: the app never sees the reason, and a reviewer would watch the same thing twice.
Write them as one journey with a `trigger` list, one item per reason, each with its own `frequency` and quote.
Before adding a journey, check whether an existing one already walks the same screens with the same taps; if so, add a trigger to it.
`journeys validate` warns when two journeys walk the same path.

## Fields

| Field | Rule |
|---|---|
| `id` | `j-<group>-<nn>`, stable. File name must be `<id>.json`. |
| `title` | The goal in the subject's words, first person. |
| `group` | A group id from project.json. Required when groups exist. `touches`: other groups it uses. |
| `status` | `exists` (works today) or `wanted` (not supported yet). `statusNote` explains. |
| `origin` | `interview` (default), `proposal`, or `added`. |
| `trigger` | What starts it. A string, or a list of `{ "text", "frequency", "evidence" }` when one path has several reasons to start it. Only `text` is required in an item. |
| `outcome` | What is true at the end. |
| `frequency` | `cadence`: daily, weekly, monthly, rarely, unknown. Or `rate`: `{ "per": "day" \| "week" \| "month" \| "year", "times": n }` when the subject gives a number that fits no cadence ("every other month" is `{ "per": "month", "times": 0.5 }`). `note`. `estimated: true` if a guess. With a trigger list where every trigger has a frequency, leave the journey's out: it is their total. |
| `evidence` | A quote or pain point, if you have one. Do not invent quotes. A quote about one trigger goes on that trigger. |

Step fields: `actor` and `action` (one sentence, present tense) are required. `response`: the app's reply to the user's action, one sentence. `surface`: id, list of ids, or `null` for a background step by the system; leave out if unknown. `screen`: a key in `project.json` `screens`, the screen the step starts on. `state`: object sent to the preview so it shows this moment. `note`. `highlight {x,y,w,h,text}`: review callout in viewport pixels. `beats`: animation, see the `beats` skill. `checks`: what must be true after the step, and journey `test`: path to its spec; see the `test` skill. `ext`: host data passed to the preview untouched.

## Rules

- Steps are the spine. Screens, surfaces and gaps are derived from steps. Never list them in a journey.
- A step takes one of two forms:
  - **The user acts and the app responds.**
    One user action in `action`, the app's reply in `response`.
    Do not write the reply as a separate `system` step.
  - **The app gives feedback the user did not trigger**, such as a background sync result or a reminder arriving.
    Its actor is `system`.
- Write the fewest steps that tell the story.
  Every step must be worth stopping on.
  The test: could this step merge into its neighbour without losing anything worth reviewing?
  If yes, merge it.
- A step may span a screen change.
  `screen` is where it starts; a `{ "screen": "<name>" }` beat moves it on (see the `beats` skill).
  "Tap Save, the sheet closes, the list shows the book" is one step.
- Worked example, saving a book.
  Six steps by the old habit: open the app on Want to read; tap Add; type the title and author; the app shows that nothing matches; tap Save; see the book on the list.
  Two steps by this rule:
  1. `action`: "Tap Add and type the title and author." `response`: "The app shows that nothing on the list matches."
  2. `action`: "Save." `response`: "The sheet closes and the book is on the list."

  "Open the app" merged into the first action because nothing on it needs review; each app reaction became the `response` of the action that caused it.
- Something the user does away from every surface is not a step.
  If it starts the journey, it is the trigger.
  If it happens part-way ("go to the bookstore and buy it"), make it the lead-in of the next step's `action` ("Back from the bookstore, open the app and mark it owned.") or put it in that step's `note`.
  `"surface": null` is only for a background step by the system.
- `journeys validate` warns about steps that break these rules: a `system` step that answers a user's step on the same screen, two steps in a row by the same actor on the same screen, a step whose beats are only holds, and `"surface": null` on a step that is not the system's.
  Fix them unless the steps really are separate things to review.
- Every `screen` a step names must exist in `project.json` `screens`. A new screen with no design yet: add it with `"status": "missing"`. That is a gap. Gaps are the build list, not errors.
- When a screen gets a preview page, set `"status": "built"` and `"preview"` (see the `screens` skill).
- Rename a screen: change the key in project.json, then update every step that names it: `grep -l '"screen": "Old name"' .journeys/journeys/*.json`.
- New journey: next free number in the group. Order in the explorer is group order, then id.
- Keep JSON 2-space indented. Keep `$schema` at the top of each file.

## New or changed journeys for review

Commit the initial journeys to the default branch; branches start with the second batch.
After that, proposals go on a git branch, never straight to main. The explorer shows the branch as a batch: new, changed and removed journeys, each with Before (the branch point) and After. `journeys batch` lists it.

- Change a journey in place; do not copy it to a new id. Before and After are matched by id, and steps by content.
- A changed step on a built screen still renders the current preview. If the change needs a new look, update the preview on the branch, or add a missing screen for the new part. The reviewer then sees the live app where nothing changed and the mock where it did.
- Review comments come back through the `review` skill.

## Check

Run `journeys validate` after every change and fix all errors (each names its file). Then `journeys status` to report journeys, gaps and screens to build. Offer `/journeys:view` to look at the result.
