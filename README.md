# Journeys

Explore a product's user journeys from one JSON file: a grouped list, a canonical
definition for each journey, and a step-by-step walkthrough on each surface
(phone, desk, ...) that renders the real screens where they exist and shows the
gaps where they don't.

Zero dependencies. Node 18+ for the CLI; any modern browser for the app.

![Animated phone walkthrough: tap +, type a task, save](docs/walkthrough.gif)

*Play journey on the phone: each step's beats play on the real screen.*

![Desk walkthrough: drag tasks between days, then confirm](docs/desk.gif)

*The same player on the desk surface, in dark mode, with a review callout.*

![Tour: journey list, gaps filter, ⌘K, definition, walkthrough, surface switch, theme toggle](docs/tour.gif)

*The list, the gaps filter, ⌘K, a definition, then Walkthrough with the surface switch and the theme toggle.*

## Install as a Claude Code plugin

This repo is both the plugin and its marketplace.

```
/plugin install journeys --marketplace thays42/journeys
```

On Claude Code before 2.1.275, use two steps:

```
/plugin marketplace add thays42/journeys
/plugin install journeys@journeys
```

The repo is private, so your GitHub credentials (`gh auth login` or an SSH key) must reach it.

The plugin gives you:

| Skill | Use |
|---|---|
| `interview` | Claude uses it when you ask to map or review user journeys: runs the interview and writes `journeys.json` (with beats if you want animated walkthroughs). |
| `/journeys:validate [file]` | Check a journeys file. |
| `/journeys:view [file] [--theme css]` | Start the explorer on a local server. |
| `/journeys:build [file] [-o out.html]` | Write one self-contained HTML file to share. |

Requires Node 18 or later on the machine that runs Claude Code.

## Quick start (without the plugin)

```bash
node cli/journeys.mjs serve examples/todo/journeys.json
# open http://localhost:4321/
```

The sample is a todo app: 8 journeys, 3 groups, phone and desk surfaces, 5 previewable screens.

## Use it in another project

1. Write `journeys.json` in your project. Follow `schema/journeys.schema.json`
   (point `$schema` at it for editor checks). The plugin's `interview` skill
   runs the interview and writes this file.
2. Validate: `node path/to/journeys/cli/journeys.mjs validate journeys.json`
3. View: `... serve journeys.json [--theme theme.css]`
4. Share: `... build journeys.json -o journeys.html [--theme theme.css] [--base-url URL]`
   writes one self-contained HTML file.

Or embed it:

```js
import { mount } from "journeys";       // src/explorer.js
mount(document.getElementById("app"), { data, baseUrl: dataUrl });
```

## Data model

Steps are the spine. A journey has an id, title, group, status (`exists` or
`wanted`), trigger, outcome, frequency, optional evidence, and ordered steps. Each
step has an actor, an action, a surface, and optionally a screen.

Everything else is derived:

- **Gaps**: a step whose screen has `"status": "missing"`.
- **Surfaces** of a journey: the union of its steps' surfaces.
- **Walkthrough tabs**: one per frame (a surface with a viewport) the journey's steps use.
  Surfaces with `"frame": "phone"` (voice, watch) render inside that frame.
- **Walkable**: every on-screen step has a preview.
- **Screens to build**: missing screens, ranked by how often the journeys that need them happen.

See `schema/journeys.schema.json` for every field and its definition.

## Screen previews

A built screen can have a `preview` URL (relative to the journeys file). The
explorer loads it in an iframe at the surface's viewport size and scales it to fit.
Each step's `state` reaches the page two ways: in the URL hash (`#je=<json>`) on
load, and by `postMessage` on each step change. `src/screen-client.js` handles both:

```js
import { onJourneyStep } from "/src/screen-client.js";   // served by `serve`
onJourneyStep(({ journey, step, screen, state, ext }) => render(state));
```

`ext` carries host-specific step data untouched (for example animation scripts).

A step's `highlight` (`{x, y, w, h, text}` in viewport pixels) draws a review callout over the preview.

## Beats: step animations

A step can carry `beats`, a short script that plays on its screen: taps, typing,
the keyboard, state changes and tweens. The explorer owns the clock. At each moment
it folds the beats into one state and sends it to the preview, so a screen stays a
pure function of state and needs no animation code of its own.

```json
"beats": [
  { "tap": "fab", "label": "tap +" },
  { "tween": "sheet", "from": 0, "to": 1, "ms": 300 },
  { "keyboard": true },
  { "type": "Book the dentist", "into": "draft" },
  { "keyboard": false },
  { "tap": "save" },
  { "state": { "added": "Book the dentist" } },
  { "hold": 600 }
]
```

| Verb | Effect | Default duration |
|---|---|---|
| `hold` | wait | the value, in ms |
| `tap` | tap ring on an anchor (or `{x, y}`) | 360 ms |
| `keyboard` | slide the on-screen keyboard up or down (narrow frames) | 280 ms |
| `type` | type text into a state key (`into`, default `draft`), keys light up | 40 ms per character |
| `state` | merge into the state | instant |
| `tween` | animate a number in the state (`from`, `to`) | 320 ms |
| `stream` | reveal `text` into a state key | 14 ms per character |

Any beat can set `ms` and a `label` for the beat list.

**Anchors.** `tap` targets are named. Mark elements in a preview page with
`data-je-anchor="save"`; `screen-client.js` reports their rectangles after every
render. Screens without a preview can list `anchors` in the journeys file.

**Player.** Each step autoplays. Play or pause, seek by clicking or dragging the beat
bar, jump to a beat in the list, change speed (0.5×, 1×, 2×), or **Play journey** to run
every step in order. **Copy ref** gives a precise pointer for review comments, such as
`j-tasks-01 · step 2 · beat 4 of 8 (type “Book the dentist”) · 1.1 s`.
The message to the preview also has `chrome.keyboard` (keyboard height in px) so a
screen can move its content above the keyboard.

## Theming

The explorer has light and dark modes. It follows the system setting by default; the header toggle cycles auto, light and dark. Preview pages receive the mode as `chrome.theme` so screens can match.


The explorer uses only the `--je-*` CSS custom properties in `src/tokens.css`. A host
project maps its design system onto them in one CSS file. See `themes/dark.css` and
`themes/README.md`. The explorer has no visual language of its own beyond these tokens.

## Keys

`←` `→` steps · `Space` play or pause · `,` `.` beats · `J` play journey · `[` `]` previous and next journey · `1` definition · `2` walkthrough · `S` next surface · `⌘K` / `Ctrl+K` open a journey · `Esc` back.
Links are stable: `#/j-tasks-01/phone/2` opens step 2 of that journey on the phone.

## Layout

```
cli/journeys.mjs   CLI: validate, serve, build
src/model.js               validation and derived fields (no DOM)
src/beats.js               beat timeline (no DOM)
src/explorer.js            UI
src/tokens.css             theme tokens (override these)
src/explorer.css           layout, uses tokens only
src/screen-client.js       helper for preview pages
tools/record-gifs.cjs      re-records the README GIFs
schema/                    JSON Schema for journeys.json
examples/todo/             sample project
skills/                    plugin skills: interview, validate, view, build
.claude-plugin/            plugin and marketplace manifests
themes/                    example themes
```

## Tests

```bash
npm test
```
