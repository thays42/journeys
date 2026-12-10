---
name: beats
description: Add or edit step animations (beats) in Journeys - hold, tap, keyboard, type, state, tween, stream, screen - so the walkthrough plays like a real session. Use when a step should show motion, typing, taps or streamed text.
argument-hint: "[use case id] [step id]"
---

# Beats

A step's `beats` is an ordered list of small actions: what the user does, then how the app responds. The explorer plays them on the step's screen. At each moment it folds the beats into one state and sends it to the preview. The screen only renders state (see the `screens` skill).

Main steps and extension steps take beats the same way. Beats live in the use case file (`.journeys/use-cases/<id>.json`), so a change to them is a draft (see the `author` skill): a `replace` of `/steps/@<step id>/beats`, or `/extensions/@<ext id>/steps/@<step id>/beats`, with `base` set to the beats you found (use `add` when the step has none). Check it with `journeys draft check .journeys/drafts/<id>`. The owner may edit beats directly.

## Verbs

One verb per beat. Any beat may add `label` (shown in the beat list) and `ms`.

| Beat | Does | Default time |
|---|---|---|
| `{ "hold": 800 }` | Wait | given ms |
| `{ "tap": "save" }` | Tap ripple on anchor `save` | 360 ms |
| `{ "tap": { "x": 195, "y": 400 } }` | Tap a point (viewport px) | 360 ms |
| `{ "keyboard": true }` | Keyboard up (`false`: down). Sent as `chrome.keyboard` | 280 ms |
| `{ "type": "Buy milk", "into": "draft" }` | Type text into a state key (default `draft`) | 40 ms per char |
| `{ "state": { "tab": "done" } }` | Merge into state, instantly | 0 |
| `{ "tween": "sheet", "from": 0, "to": 1, "ms": 300 }` | Animate a number in state | 320 ms |
| `{ "stream": "answer", "text": "..." }` | Reveal text into a state key | 14 ms per char |
| `{ "screen": "Today" }` | Change to another screen; the state carries over | 0 |
| `{ "screen": "Today", "state": { "added": "Buy milk" } }` | Change screen and start it from this state (replaces the state so far) | 0 |

State keys may be dot paths (`"into": "form.title"`). Nested objects merge.

A `screen` beat is the one beat that takes a second key: `state`.
No other verb combines with another.

## Rules

- The step's `state` is the start. Put everything the screen needs at time 0 there; beats change it.
- End where the next step starts. The last state of step n should match the first state of step n+1, so playing a use case does not jump.
  For an extension, that is its first step's start after the step at `at`, and the step it rejoins after its last step.
- Start with a short hold (300 to 600 ms) so the viewer sees the screen.
  Do not end with a hold: playing the use case adds the pause between steps.
- A step whose only beats are holds shows nothing.
  Leave the beats out, or show the action and the response.
- A tap shows only a ripple.
  Follow it with a `state`, `tween` or `screen` beat that shows the result.
- When the user's action leads to another screen, change to it with a `screen` beat inside the step instead of starting a new step.
  The step's `screen` is where it starts.
  The screen named must be in `project.json` `screens`.
  Give the beat a `state` when the new screen should start clean, as a new step would; leave it out to keep the state so far.
  To keep the data and change a few keys, leave `state` off and follow the `screen` beat with a `state` beat (`{ "screen": "Shelf" }, { "state": { "sheet": 0 } }`): both are instant, and facts about the data are not repeated.
- After a `screen` beat, `tap` names are anchors of the new screen.
- Typing: `keyboard: true`, `type`, short hold, `keyboard: false`.
- Motion (sheets, progress, fades): `tween` a number from 0 to 1 and let the screen map it to CSS.
- Agent replies: `stream` into the key the screen shows.
- Keep a step under about 5 seconds.
  Shorten a longer one before splitting it: a step is split where there is something new to review, not where the clock runs out.
- Every `tap` name must exist as a `data-je-anchor` on the screen or in `screens.<name>.anchors`, on exactly one visible element; `journeys check` fails otherwise.

## Example

From `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/use-cases/uc-tasks-01.json`, step `type`:

```json
{ "id": "type", "actor": "sam", "action": "Tap + and type the task.",
  "response": "The add sheet slides up over Today with the keyboard, and shows the task as it is typed.",
  "surface": "phone", "screen": "Today", "screenState": "list",
  "ends": { "screen": "Quick add", "screenState": "typing" },
  "beats": [
    { "hold": 500 },
    { "tap": "fab", "label": "tap +" },
    { "screen": "Quick add", "state": { "sheet": 0, "draft": "" } },
    { "tween": "sheet", "from": 0, "to": 1, "ms": 300, "label": "sheet slides up" },
    { "keyboard": true },
    { "hold": 200 },
    { "type": "Book the dentist" },
    { "hold": 300 },
    { "keyboard": false }
  ] }
```

The step starts on Today with a short hold, the tap opens Quick add inside the same step, and the last beat is the keyboard going down, not a hold.
The next step (`save`, "Save.") starts on Quick add with `"state": { "sheet": 1, "draft": "Book the dentist" }`, where this one ended.

## Check

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (below: `journeys`).

`journeys validate` checks the model's references, not beats.
`journeys check` checks beats against the previews.
Run it after every change to beats or previews, and before asking for review:

```bash
journeys check                          # every use case
journeys check --use-case uc-tasks-01 --shots /tmp/shots
```

It loads each main step's preview in a headless browser with the state at every beat, folded as the explorer folds it. It checks main scenarios only: play extension steps in the explorer.
It fails, naming the use case, step, beat and screen, when a tap's anchor is not on the screen current at that beat exactly once, when the page throws or logs a console error or warning, and when a preview does not load.
`--shots` writes one screenshot of each screen state some scenario reaches; read a few to see that the screen shows what the step says.
Fix every failure: a missing anchor is a wrong name in the beat, a missing `data-je-anchor` in the page, or a tap placed before the `screen` beat that brings its screen up.
It needs the `playwright` package in the project (`npm i -D playwright && npx playwright install chromium`); if it is absent, say so and offer to install it rather than skipping the check.

`check` says whether the taps land, not whether the step reads well.
Play it for feel.
Run `journeys serve` and open the use case's Walkthrough (`2`). Pick the scenario (main, or an extension) with the Scenario switch. `Space` plays and pauses, `←` `→` go to the previous and next step. The bar under the stage shows each beat with its `label` and the time, so give beats labels that name the moment ("tap +", "sheet slides up").
