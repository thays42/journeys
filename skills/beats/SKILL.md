---
name: beats
description: Add or edit step animations (beats) in Journeys - hold, tap, keyboard, type, state, tween, stream - so the walkthrough plays like a real session. Use when a step should show motion, typing, taps or streamed text.
argument-hint: "[journey id] [step number]"
---

# Beats

A step's `beats` is an ordered list of small actions. The explorer plays them on the step's screen. At each moment it folds the beats into one state and sends it to the preview. The screen only renders state (see the `screens` skill).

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

State keys may be dot paths (`"into": "form.title"`). Nested objects merge.

## Rules

- The step's `state` is the start. Put everything the screen needs at time 0 there; beats change it.
- End where the next step starts. The last state of step n should match the first state of step n+1, so playing a journey does not jump.
- Hold, act, hold. Start with a short hold (300 to 600 ms) so the viewer sees the screen, and end with one (200 to 400 ms).
- A tap shows only a ripple. Follow it with a `state` or `tween` beat that shows the result.
- Typing: `keyboard: true`, `type`, short hold, `keyboard: false`.
- Motion (sheets, progress, fades): `tween` a number from 0 to 1 and let the screen map it to CSS.
- Agent replies: `stream` into the key the screen shows.
- Keep a step under about 5 seconds. Split longer ones into steps.
- Every `tap` name must exist as a `data-je-anchor` on the screen or in `screens.<name>.anchors`.

## Example

From `${CLAUDE_PLUGIN_ROOT}/examples/todo/.journeys/journeys/j-tasks-01.json`:

```json
{ "actor": "user", "action": "Tap + and type the task.", "surface": "phone", "screen": "Quick add",
  "state": { "sheet": 0, "draft": "" },
  "beats": [
    { "tween": "sheet", "from": 0, "to": 1, "ms": 300, "label": "sheet slides up" },
    { "keyboard": true },
    { "hold": 200 },
    { "type": "Book the dentist" },
    { "hold": 400 },
    { "keyboard": false },
    { "tap": "save" },
    { "hold": 200 }
  ] }
```

## Check

`journeys validate` checks verbs and fixed anchors. It cannot see anchors a page reports, so check taps by playing them. Run `journeys serve`: Space plays, `,` `.` step one beat, J plays the whole journey. The beat panel has "Copy ref" to cite a moment, such as `j-tasks-01 · step 2 · beat 4 of 8 (type “Book the dentist”) · 1.2 s`.
