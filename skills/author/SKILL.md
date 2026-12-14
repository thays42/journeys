---
name: author
description: Write or change use cases in the Journeys product model (.journeys/) as a draft the owner accepts - main scenarios, extensions, decisions, rules, screens and objects, following the modelling guide. Use when creating use cases from docs, code, tickets, interview notes or a description, or when changing existing ones. For use cases from a live conversation with a person, use the interview skill.
argument-hint: "[what to add or change]"
---

# Write and change use cases

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below). Run it from the project folder (the one that holds `.journeys/`).
Example model: `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/`. Schemas: `${CLAUDE_PLUGIN_ROOT}/schema/project.schema.json` and `${CLAUDE_PLUGIN_ROOT}/schema/use-case.schema.json`.
If the project has no `.journeys/project.json`, use the `setup` skill first.

## Rule: change the model only through a draft

You never edit `project.json` or `use-cases/*.json` directly. You write a **draft**: a folder `.journeys/drafts/<id>/` with one `draft.json` that lists the changes as ops. You check it with `journeys draft check`. The owner accepts, revises or rejects it in the explorer (`journeys serve`). A direct edit by Claude shows in the Inbox as "Changed outside Journeys".

Only the owner edits directly. The one exception is a brand-new model before the owner first opened it (see the `setup` skill).

## The files

```
.journeys/
  project.json           surfaces, personas, actors, goals, groups, screens, objects, conditions, limits, rules,
                         product-wide extensions, screen decisions, fixtures, app
  use-cases/<id>.json    one use case per file; file name = id + ".json"
  drafts/<id>/draft.json your proposed changes
  notes/                 interview notes
```

Read `project.json` first for the ids of personas, actors, goals, screens, objects and conditions. Then read the use case files you will touch. `.journeys/` is hidden: use explicit paths (`.journeys/use-cases/*.json`), not a broad search.

## Layers

Each layer is optional. A use case's layers are read from what it has. Start at L0. Add a layer only when the text needs it.

| Layer | Write |
|---|---|
| L0 Sketch | `title`, `trigger`, `outcome`; steps with `action` and `response`; extensions with `at`, `when`, steps and `end` |
| L1 Screens | `screen` and `screenState` on steps; `ends` when the step leaves the viewer on another screen |
| L2 People and systems | more personas, `actors`, `uses`, `requires`, `inputs`, `optional`, `checks`; `limits` in `project.json` |
| L3 Objects | `transitions` on steps, `start.objects` |
| L4 Conditions and rules | `conditions` and `rules` in `project.json` |

Missing means unknown, not none. A use case with no objects is not asked object questions.
Propose the next layer in a draft when the text supports it: a noun in three use cases with no object, a screen named in prose but not declared, "if offline" in a `when`.

## A use case

```json
{
  "$schema": "https://raw.githubusercontent.com/thays42/journeys/main/schema/use-case.schema.json",
  "id": "uc-tasks-01",
  "title": "Capture a task",
  "goal": "promises",
  "status": "exists",
  "trigger": "A thought while away from the desk.",
  "outcome": "The task is on today's list.",
  "start": { "objects": { "task": "none" } },
  "steps": [
    { "id": "type", "actor": "sam", "action": "Tap + and type the task.",
      "response": "The add sheet slides up and shows the task as it is typed.",
      "screen": "Today", "inputs": ["title"], "ends": { "screen": "Quick add", "screenState": "typing" } },
    { "id": "save", "action": "Save.", "response": "The task lands at the top of Today.",
      "screen": "Quick add", "ends": { "screen": "Today" },
      "transitions": [{ "object": "task", "from": "none", "to": "open" }] }
  ],
  "extensions": [],
  "decisions": {}
}
```

| Field | Rule |
|---|---|
| `id` | `uc-<group>-<nn>`, stable. File name is `<id>.json`. New use case: the next free number in the group. |
| `title` | The goal in the person's words. |
| `goal` | One goal id from `project.json`. A sub-function has `"level": "subfunction"` and no goal. |
| `status` | `wanted` (default) or `exists`. `statusNote` explains. |
| `origin` | `interview`, `proposal` or `added`. |
| `trigger` | What starts it: a string, or a list of `{ "text", "frequency", "evidence" }`, one per reason to start the same path. |
| `outcome` | What is true at the end. |
| `frequency` | `{ "cadence": "daily" }` (daily, weekly, monthly, rarely, unknown) or `{ "rate": { "per": "month", "times": 0.5 } }`. A guess you made has `"by": "claude", "reviewed": false`. |
| `evidence` | A real quote. Never invent one. |
| `start` | `objects` (each object's state at the start; `none`: it does not exist yet), `conditions` assumed, and `seed`, `params`, `storage` for tests. |
| `variants` | Data the user picks that changes the path: `{ "reason": ["check-up", "telehealth"] }`. The first value is the main scenario's. |

**Steps.** Each has an `action` (one sentence, present tense) and usually a `response` (the product's answer, one sentence). A step by `system`, a timer or an outside actor may have only a `response`.

- `id`: short and stable (`open`, `pick`). Every reference uses it. Display numbers (1, 2, 2a, 2a.1) are derived from position and never stored. A step with no `id` gets `s1`, `s2`, … (in an extension `<ext id>.1`, …) on first save.
- `actor`: a persona, an actor, `system`, or `persona#other` (another person with the same persona). Default: the previous step's actor.
- `screen`, `screenState`: where the action happens. `ends: { screen, screenState }`: where the step leaves the viewer, when it differs.
- `viewer`: whose screen this is, when the actor is not a persona. `views`: other screens at the same moment.
- `objects`, `transitions` (`{ "object", "from", "to" }`), `uses`, `inputs`, `requires`, `optional`, `checks`, `include` (a sub-function id, with `from` and `to`).
- `state`, `beats`, `highlight`, `note`, `ext`: for previews (see the `beats` and `screens` skills).

**Limits.** A number or threshold the product enforces (maximum stay, daily transfer limit, loans per card) is declared once in `project.json` `limits`, by id, with `label` and optional `about`: `{ "max-stay": { "label": "Maximum stay in the zone", "about": "object:session" } }`. The value lives in the label or the product, not in the model. A step that enforces it names the id in `checks`: `"checks": ["max-stay"]`. That asks `limit:<id>@<step>` ("the limit is reached"); answer it with an extension at that step that lists the key in `answers`, or a decision. `checks` also holds test checks (objects such as `{ "visible": "Saved" }`); only strings are limits. A new limit goes into the same draft, as an `add` to `project.json`; an id in `checks` that `limits` does not declare is a `validate` error.

Step rules:
- A step is one of two things: the person acts and the product responds (`action` plus `response`), or the product does something the person did not ask for (actor `system`, a timer, an outside actor).
- Write the fewest steps that tell the story. If a step could merge into its neighbour without losing anything worth reviewing, merge it. A step may change screens: `screen` is where it starts, `ends` where it leaves you.
- Something done away from every surface is not a step. It is the trigger, or the lead-in of the next step's action.
- A use case is a distinct path, not a distinct motive. Two reasons to walk the same steps are one use case with a `trigger` list.
- Every `screen` must be a key in `project.json` `screens`. A new screen goes into the same draft, as an `add` to `project.json`.

## Extensions

An extension is a branch: at a step, under a condition, other steps that rejoin, end, or continue in another use case.

```json
{ "id": "offline", "at": "open", "when": "There is no connection.",
  "steps": [ { "action": "Tap Share.", "response": "Share is greyed out: needs a connection.",
               "screen": "List", "ends": { "screen": "Share sheet", "screenState": "offline" } } ],
  "end": { "outcome": "failure", "text": "Not shared." } }
```

- `id`: short, stable (`offline`, `no-answer`). Labels such as `2a` are derived.
- `at`: a step id; a step id inside an extension (nested); a range `"pick..accept"`; a list of step ids; or `"*"` (any main step).
- `when`: one sentence, what is different.
- `mode`: `instead` (default: replaces step `at`), `after` (step `at` happens, then the extension), `alter` (step `at` happens with its state changes, but the extension's steps replace its action, response and screens).
- `end`: one of
  - `{ "rejoin": "next" }` (the step after the one it left), `{ "rejoin": "retry" }` (that step again), or `{ "rejoin": "<step id>" }`. Prefer `next` and `retry`: they survive reordering.
  - `{ "outcome": "success" }` or `{ "outcome": "failure", "text": "Not shared." }`.
  - `{ "continues": "<use case id>" }`, with an optional `outcome`: the path goes on in another use case.
- `start`: `{ "objects": …, "conditions": … }` when the extension begins from a state the main path is not in.
- `on`: a condition key (`"condition:offline"`) when the extension is "when this condition holds". It answers the condition in this use case only when the condition has `"ask": "per-use-case"`. Otherwise the condition is asked once for the product: answer it with a decision in `project.json` `decisions`, a product-wide extension, or a rule with no `appliesTo`. A rule with `appliesTo` does not answer it.
- `answers`: only for keys the first step cannot show (`input:`, `external:`, `silent:`, `agent:`, `permission:`, `limit:`, `race:`, `backout`, `variant:`). Let the first step show the rest: the object state it ends in, the screen state it shows.
- `frequency`, `status`: as on a use case.

A product-wide extension (in `project.json` `extensions`, `at: "*"` with `appliesTo`) is behaviour with steps that can happen at any step (a crash and restore). When it interrupts a step, end it with `{ "rejoin": "retry" }`: `next` skips the step it replaced.

## Decisions and rules

`journeys coverage <use case>` lists the open questions (candidates) for a use case. Each has a key such as `object:list:private>shared` (a move: while the list is private, it may become shared), `object:list:shared` (a start state: it may already be shared) or `input:title@type`. Close one by:

1. an **extension** that answers it (best: it is written behaviour);
2. a **decision** in the use case's `decisions`:
   ```json
   "decisions": {
     "external:push@pick": { "decision": "not-applicable", "reason": "The invite also shows in the app.", "by": "claude", "reviewed": false },
     "permission:owner@pick": { "decision": "elsewhere", "useCase": "uc-lists-03", "by": "claude", "reviewed": false }
   }
   ```
   `not-applicable` needs a `reason`; `elsewhere` needs `useCase`; `open` keeps a key open even if a rule closes it. A decision you wrote is `"by": "claude", "reviewed": false`.
3. a **rule** in `project.json` `rules`, when one sentence decides it for many use cases:
   ```json
   "r-archived": { "text": "An archived list is read-only; edits say \"Unarchive to edit\".",
                   "decides": "object:list:archived", "appliesTo": { "groups": ["lists"] } }
   ```
   `decides` is a key or a pattern (`object:order:*`, `external:carrier@*`). A rule that names a state (`object:order:cancelled`) also decides every move into it (`object:order:paid>cancelled`). `appliesTo` limits it to some use cases (`groups`, `goals`, `useCases`, `surfaces`). A rule with no `decides` is an invariant.

Product questions are asked once for the product. `journeys coverage` lists them under "Product questions open"; a draft names them `project:<key>`.
- A condition (`condition:offline`) is answered by a decision in `project.json` `decisions`, a product-wide extension, or a rule with no `appliesTo`, such as `{ "text": "Offline, lists are read-only.", "decides": "condition:offline" }`. A rule with `appliesTo` does not answer it; `journeys validate` warns.
- A screen question (`screen:<screen>:<state>`) is answered by an extension that shows the state, or a decision in `project.json` `decisions`. A rule does not answer it.

## Modelling guide

Follow these rules at each fork.

| Fork | Rule |
|---|---|
| Use case or extension | An extension shares the use case's goal and main actor. Another persona acting for their own goal is its own use case; the extension ends with `continues` into it. |
| Object state, condition, variant or screen state | **Object state**: the object behaves differently and something causes the change. **Condition**: a fact about the world, device or account, not one object (offline, plan). **Variant**: data the user picks that changes the path. **Screen state**: only how one screen looks; bind it with `when` if it shows one of the others. |
| A wait | If someone else must act next, make them the actor of the next step (another person with the same persona is `persona#name`). If time decides and something changes, use a `timer` transition. If time decides and nothing changes (a reminder), make the timer the actor of a step with the persona as `viewer`. |
| A shared moment used by many use cases (a chat turn, a payment) | A sub-function, included. Its branches are asked and answered once, there. |
| Which conditions to consider | Once per product, decide each: offline per surface; signed out or session expired; the OS denies a permission; first run with no data; storage or quota full; another device or tab changes the same thing. |
| Rescheduling, renaming, editing | A transition with `from` equal to `to` when the object matters to the path; otherwise none. |
| A value the user enters | `inputs` when it can be empty, out of range or malformed. Not a pick from a fixed list. |
| An extension that begins in another state | `start` on the extension, not a fake transition on its first step. |
| An object that is a mode (session, connection) | `"mode": true`. |
| An engine called at many steps | `"askOnce": true` on the actor. |
| An outside system answering inside a step | Name it in `uses`. Make it the actor of its own step only when its answer is a separate moment the person sees. |
| A shared tail of several use cases | A sub-function, included with `from` and `to`. |
| Something that can happen at any step | One sentence decides it: a rule with a pattern. Steps to show: a product-wide extension with `appliesTo`. |
| Marking an extension as the answer | Let its first step show it (the state it ends in, the screen it ends on). Use `on` for a condition. Use `answers` only for keys a step cannot show. |
| One use case continues another | `continues`, also for the same persona, when the rest is already a full use case; add `outcome` when this path is finished either way. |
| A screen state that is a mode (searching, selecting) | `"ask": false`. |

## Write the draft

`.journeys/drafts/<id>/draft.json`. The folder name is the draft's id.

- `id`, `summary` (one sentence for the owner), `created` (optional), `request` (only when answering a queued request; see the `work` skill).
- `answers`: the keys it closes, as `<use case>:<key>` (product-level: `project:<key>`).
- `groups`: each `{ "label", "ops" }`. A group applies whole or not at all. Accept in the explorer takes the whole draft (or the groups that still apply). A group that refers to a use case another group creates (`include`, `continues`, `elsewhere`) cannot be accepted without it. Put each independent change (one extension, one new screen state, one use case) in its own group.
- Ops (`file` is relative to `.journeys/`):
  - `add` with `path` ending in `-` to append (`/extensions/-`), or a new key (`/screens/Share sheet/states/view-only`);
  - `replace` and `remove`, each with `base`: the value you expect to find, so a change the owner made meanwhile makes the draft stale instead of being overwritten;
  - `insert` into a list `after` an id (`null`: first); `move` an element `after` an id;
  - `create-file` with the whole doc as `value` (a new use case: `use-cases/<id>.json`); `delete-file` with `base`, the file's hash.
- Paths address by id, never by position: `/steps/@open/action`, `/extensions/@offline/when`. `~1` stands for `/` in a key.
- `refs`: every id the op relies on but does not create (`at`, `rejoin`, a screen, a state, a persona), as `<file>#<path>`, or `#<path>` in the op's own file.

Then check it:

```bash
journeys draft check .journeys/drafts/<id>
```

It prints each group as `ready` or `stale` with reasons, the items it closes and the count changes, and exits 1 on a stale or invalid draft or one that adds a validation error. Fix the draft until it passes. Then run `journeys coverage <use case>` to see what is still open, and tell the owner the draft is waiting in the explorer.

## Worked example

The todo example's `uc-tasks-01` ("Capture a task") has the open question `edit:task`: once the task is saved, Sam may change it again. The draft adds a second extension at step 2 (`save`), shown as 2b. Its first step moves the task from open to open, so it answers the key without `answers`.

`.journeys/drafts/fix-typo/draft.json`:

```json
{
  "id": "fix-typo",
  "summary": "Capture a task: extension for a typo Sam fixes after the task is saved.",
  "answers": ["uc-tasks-01:edit:task"],
  "groups": [
    {
      "label": "Extension fix-typo",
      "ops": [
        {
          "op": "add",
          "file": "use-cases/uc-tasks-01.json",
          "path": "/extensions/-",
          "refs": ["#/steps/@save", "project.json#/screens/Task detail/states/detail"],
          "value": {
            "id": "fix-typo",
            "at": "save",
            "mode": "after",
            "when": "Sam sees a typo in the new task.",
            "steps": [
              {
                "action": "Tap the task and fix the title.",
                "response": "Today shows the new title.",
                "screen": "Task detail",
                "screenState": "detail",
                "transitions": [{ "object": "task", "from": "open", "to": "open" }]
              }
            ],
            "end": { "outcome": "success", "text": "The task is on today's list with the right title." }
          }
        }
      ]
    }
  ]
}
```

```bash
journeys draft check .journeys/drafts/fix-typo
#   ready  Extension fix-typo
#   closes uc-tasks-01:edit:task
journeys coverage uc-tasks-01
```

## Check

Before you hand back: `journeys draft check` passes for every draft you wrote, and `journeys validate` shows no new errors. Both check each file against the schemas: a misspelt key (`screnState`, `wehn`) or a bad value (`"status": "exist"`, `"mode": "insted"`) is an error. Report what each draft does and what `journeys coverage` still lists as open. Offer `/journeys:view` to review and accept.
