---
name: journey-mapping
description: Interview a person about how they use (or want to use) a product and record their user journeys as a journeys.json file that the journey explorer renders. Use when asked to map, collect or review user journeys, or to find which screens a product is missing.
---

# Journey mapping

Produce one file, `journeys.json`, that follows the journey explorer schema
(`${CLAUDE_PLUGIN_ROOT}/schema/journeys.schema.json`). Then view it
with the explorer. The person you interview is the **subject**.

## Before the interview

1. Read what exists: design docs, mocks, the app. List the screens that exist today.
2. Decide the **groups** (apps or product areas) and the **surfaces** (for example
   phone, desk, voice, watch). A surface with a viewport is a frame; a surface like
   voice or watch can render inside another frame.
3. If there is sample data the mocks use, note it. Journeys should be walkable on it,
   or say what data is missing.

## How to interview

- One group at a time, then journeys that cross groups. Cross-group journeys matter most.
- Ask for the **last real time** they did the thing, not the ideal. Then ask what was annoying.
- **One question per message.** The subject may be on a phone.
- Do not propose journeys until the subject has described their own. Fill gaps
  afterwards and mark them `"origin": "proposal"`. Only confirmed proposals go in the file.
- Probe known gaps: capture, review, notifications, offline, the desk.
- Record their words: the title and evidence should sound like them.

## Fields (each one is required for a reason)

| Field | Definition |
|---|---|
| `id` | `j-<group>-<nn>`. Stable. Never reuse. |
| `title` | What the subject gets done, in their words. |
| `group`, `touches` | Owning group, and other groups it uses. |
| `status` | `exists` (they do it today) or `wanted` (not supported yet). `statusNote` for nuance. |
| `origin` | `interview` (default), `proposal` (confirmed), `added` (after the interview). |
| `trigger` | What starts it: a time, a place, an alert, a thought. |
| `outcome` | What is true at the end. |
| `frequency.cadence` | `daily`, `weekly`, `monthly`, `rarely`, `unknown`. `note` for detail. `estimated: true` until the subject confirms. |
| `evidence` | Optional. A quote or the pain they described. |
| `steps` | Ordered. The spine of the journey. |

Each **step** has:

- `actor`: `user`, `agent` or `system` (or project-defined actors).
- `action`: one sentence.
- `surface`: a surface id, a list of them, or `null` for a background step. Leave it
  out only when nobody has said; the validator warns.
- `screen`: a name from `screens`, when the step needs a screen.
- Optional: `state` (passed to the preview so it shows this moment), `note`,
  `highlight` (`{x, y, w, h, text}` in viewport pixels: a review callout).

Do **not** add a journey-level screens list. Screens, surfaces and gaps are derived
from the steps. A screen with `"status": "missing"` is a gap in every step that names
it; building it closes all of them.

## Screens

Every screen a step names goes in `screens` with `status` (`built` or `missing`) and
`surface`. When a built screen has a page that can render it, add `preview` (a URL,
relative to the journeys file). Preview pages read step state with
`src/screen-client.js`:

```js
import { onJourneyStep } from "/src/screen-client.js";
onJourneyStep((step) => render(step.state));
```

## Beats (optional)

For steps worth watching, add `beats`: a script the explorer plays on the screen.
Verbs: `hold`, `tap` (anchor name), `keyboard` (true/false), `type` (text into a
state key), `state` (merge), `tween` (animate a number), `stream` (reveal text).
Mark tap targets in preview pages with `data-je-anchor`. Keep each step's beats
to what that step's action says. The step's `state` is the starting state.

## View and check

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" validate path/to/journeys.json
node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" serve path/to/journeys.json --theme my-theme.css
node "${CLAUDE_PLUGIN_ROOT}/cli/journey-explorer.mjs" build path/to/journeys.json -o journeys.html
```

The same steps are available as `/journey-explorer:validate-journeys`, `/journey-explorer:view-journeys` and `/journey-explorer:build-journeys`. The schema is at `${CLAUDE_PLUGIN_ROOT}/schema/journeys.schema.json`, and a complete example is `${CLAUDE_PLUGIN_ROOT}/examples/todo/journeys.json`: read both before writing the file.

Fix every error. Review warnings with the subject. The home page ranks
**screens to build** by how often the journeys that need them happen; use that to
pick what to build next.

## After the interview

Report: number of journeys, how many exist vs wanted, the top screens to build, and
any decisions the subject made. Ask the subject to confirm estimated frequencies and
any proposals before you treat them as settled.
