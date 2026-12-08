# Journey explorer

Explore a product's user journeys from one JSON file: a grouped list, a canonical
definition for each journey, and a step-by-step walkthrough on each surface
(phone, desk, ...) that renders the real screens where they exist and shows the
gaps where they don't.

Zero dependencies. Node 18+ for the CLI; any modern browser for the app.

![Walkthrough](docs/walkthrough.png)

![Journey list](docs/home.png)

## Quick start

```bash
node bin/journey-explorer.mjs serve examples/todo/journeys.json
# open http://localhost:4321/
```

The sample is a todo app: 8 journeys, 3 groups, phone and desk surfaces, 5 previewable screens.

## Use it in another project

1. Write `journeys.json` in your project. Follow `schema/journeys.schema.json`
   (point `$schema` at it for editor checks). The `skill/` folder holds a Claude
   skill that runs the interview and writes this file.
2. Validate: `node path/to/journey-explorer/bin/journey-explorer.mjs validate journeys.json`
3. View: `... serve journeys.json [--theme theme.css]`
4. Share: `... build journeys.json -o journeys.html [--theme theme.css] [--base-url URL]`
   writes one self-contained HTML file.

Or embed it:

```js
import { mount } from "journey-explorer";       // src/explorer.js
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

## Theming

The explorer uses only the `--je-*` CSS custom properties in `src/tokens.css`. A host
project maps its design system onto them in one CSS file. See `themes/dark.css` and
`themes/README.md`. The explorer has no visual language of its own beyond these tokens.

## Keys

`←` `→` steps · `[` `]` previous and next journey · `1`–`9` views · `⌘K` / `Ctrl+K` open a journey · `Esc` back.
Links are stable: `#/j-tasks-01/phone/2` opens step 2 of that journey on the phone.

## Layout

```
bin/journey-explorer.mjs   CLI: validate, serve, build
src/model.js               validation and derived fields (no DOM)
src/explorer.js            UI
src/tokens.css             theme tokens (override these)
src/explorer.css           layout, uses tokens only
src/screen-client.js       helper for preview pages
schema/                    JSON Schema for journeys.json
examples/todo/             sample project
skill/SKILL.md             Claude skill: run the journey interview
themes/                    example themes
```

## Tests

```bash
npm test
```
