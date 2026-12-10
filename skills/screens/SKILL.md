---
name: screens
description: Build or wire up preview pages for Journeys screens so the walkthrough shows real screens - screen states, the step message, screen-client.js, rendering from the app's own code, data-je-anchor tap targets, keyboard and color scheme. Use when a screen is missing, a state is unreached or not drawn, a preview is blank or wrong, or tap anchors are needed.
argument-hint: "[screen name]"
---

# Preview screens

A preview is any web page. The explorer loads it in an iframe sized to the surface viewport and tells it which screen, screen state and step to show.
Write one page per surface that draws every screen of that surface, not a page per screen.

Changes to `project.json` (a screen's `preview`, its `states`, `anchors`) go in a draft (see the `author` skill), checked with `journeys draft check .journeys/drafts/<id>`, unless the owner asks you to edit directly. The preview pages themselves are not model files: edit them directly.

Reference pages: `${CLAUDE_PLUGIN_ROOT}/examples/todo/screens/app.html` (phone) and `planner.html` (desk).
Both draw the app's own screens from `examples/todo/app/` (`views.js`, `data.js`, `app.css`), as the next section describes.

## Build the mock from the app's code

The default is a preview that renders the app's own screens, not a separate page made to look like them.
A hand-built page is a second copy of the layout, styles, sample data and sorting rules, and the app written afterwards matches it only by eye; the reviewer then sees differences between the mock and the real app that nobody chose.

- Pick the app's stack when the first screen is mocked: the one you would build the app in anyway.
- Write each screen as a function that renders from data (a `views` module), with no fetching and no global state inside it.
  The app calls it with real data; the preview calls it with sample data.
- Keep the sample data in the app, as its dev seed, and import it into the preview.
  The tests use the same data through the use case's `start.seed`.
  `fixtures` in `project.json` is then not needed, or holds only what the app's data does not.
- The preview page imports the app's views, its stylesheet and its sample data, turns each step's `state` into app data with the app's own functions (mark a book read, add a task), and renders.
  `journeys serve` serves the project folder at `/files/`, so the page reaches the app's modules by relative import (`../src/views.js` from `screens/app.html`).
- Write `state` as facts about the data ("Do Androids Dream is being read": `"reading": "androids"`), not as a picture of the screen.
  Keys that only move things (a sheet's progress, a flash, a pulse, a loading flag, focus) are the preview's own layer on top; keep them few.
- The message carries the use case's `start`, so the preview can load the same named data set as the test (`start.seed`).

A throwaway HTML mock, drawn by hand with its own copy of the data, is still an option for exploring an idea before any stack is chosen.
Call it that when you make one, and replace it before the app is built: an app written to match it by eye inherits every difference.

## Register the screen

In `.journeys/project.json`:

```json
"screens": {
  "Today": { "surface": "phone", "preview": "../screens/app.html",
             "states": { "list": { "label": "Today's tasks", "default": true },
                         "empty": { "label": "No tasks yet", "when": "condition:first-run" } } },
  "Quick add": { "surface": "phone", "preview": "../screens/app.html" }
}
```

- Give every screen a page draws the same `preview` URL, and have the page pick what to draw from `screen` in the message (the screen's name, such as `"Quick add"`).
  The explorer keeps the document alive while the URL before the `#` is unchanged, so the page loads once and every screen change, between steps or from a `screen` beat inside a step, is a re-render: no reload, no flash, no pause.
- Do not select the screen with the URL (`app.html?screen=today`, `app.html?screen=add`).
  It works, but the query is part of the URL, so the page reloads on every screen change, and play stalls at each one.
- Screens that are different pages (another surface, a hosted mock) keep their own URLs.
  The explorer loads the next page behind the current one and swaps when it reports its first anchors.
- A relative `preview` is relative to the model folder (`.journeys/`), so `../screens/x.html` is `screens/x.html` at the project root. Absolute URLs (a dev server, a hosted mock) also work.
- `journeys serve` serves the project folder at `/files/`, so relative previews work locally. `journeys build` rewrites them for the output file, or use `--base-url`.
- A screen with no `preview` is **missing**: the Screens lens lists it first, and the walkthrough shows a card instead of the screen. A screen with `"external": true` (a page the product does not own) is never missing.

## Screen states

A screen's `states` are the ways it can look: `{ "<id>": { "label", "default": true } }`. One state is the default.

- A step names the state it shows with `screenState` beside `screen`, and where it leaves the viewer with `ends: { screen, screenState }`. No `screenState` means the default state.
- Bind a state to a fact with `when`: an object state (`"object:list:shared"`), a condition (`"condition:offline"`) or a condition value (`"condition:plan=free"`).
- `"ask": false` marks a mode of the screen (searching, editing): it is never a question.
- The Screens lens marks each state:
  - **unreached**: no step of any scenario shows it. Fix it with an extension whose step shows it (a draft), or decide it in `project.json` `decisions` (`screen:<screen>:<state>`).
  - **not drawn**: a step shows it, but the preview did not say it draws it. Draw it in the page and list it in `states` (below).
- `journeys validate` lists unreached states as warnings.

## The message

On load and on every step change the page receives:

```js
{ type: "journeys:step", useCase, step, stepId, screen, screenState, state, fixtures, start, ext, chrome: { keyboard, theme } }
```

- `useCase`: the use case's id. `step`: the display number (`2`, `2a.1`). `stepId`: the step's id.
- `screenState`: the screen state to draw now, or `null` for the screen's default.

- `screen`: the name of the screen to show now.
  It is the step's `screen` until a `screen` beat changes it, so it can change within a step.
- `state`: the step's `state`, plus any changes from beats at this moment.
- `fixtures`: the `fixtures` object from `project.json`, unchanged, on every message.
  Left out when the project has none.
- `chrome.keyboard`: height in px of the on-screen keyboard now (0 when down). Lift bottom content by it.
- `start`: the use case's `start` (`params`, `seed`, `storage`), unchanged.
  Left out when the use case has none.
- `chrome.theme`: `"light"` or `"dark"`, the surface's `colorScheme` from `project.json` (light unless set).
  It is the scheme the tests record in, and it does not follow the explorer's own theme.
  `screen-client.js` applies it before each render: the page's `prefers-color-scheme` rules and `color-scheme` follow it, so the app's stylesheet works as it is.
  A page that styles dark another way (a class on `body`) sets that from `chrome.theme` itself.
- On first load the same object is in the URL hash `#je=<json>`, fixtures included.

If the render callback throws, `screen-client.js` logs the error with `console.error` and posts `{ type: "journeys:error", message }` to the explorer, which shows the message over the preview until a later render succeeds.
A hash that does not parse is logged as `journeys: bad state in hash`; that is a bad URL, not a bug in the page.
A page that handles the `message` event itself should post the same `journeys:error` message from its own `catch`, and post `{ type: "journeys:anchors", anchors }` after every render that succeeds (an empty object if it has none): that is what clears the error.

## Sample data: fixtures and state

Shared sample data lives once, in `project.json`:

```json
"fixtures": {
  "tasks": [
    { "t": "Reply to Jo about Saturday", "list": "Personal" },
    { "t": "Send the invoice", "list": "Work", "due": "Today 5 pm" }
  ]
}
```

- Render lists and details from `fixtures`.
  Do not hard-code the same data in the page.
- Keep each step's `state` a small patch over the fixtures for its moment: which task is ticked (`"done": [0]`), what was just added (`"added": "Book the dentist"`), which item is open (`"task": 1`).
  Refer to fixture items by index or id; do not copy them into `state`.
- A step that needs the data to differ ("before he bought the copy he has now") says so in `state` (`"owned": false`), and the page applies it on top of the fixture.
- `fixtures` can be missing: before the first message, and in projects without any.
  Default to an empty list.

## The page

```html
<script type="module">
  import { onJourneyStep } from "/src/screen-client.js";
  const draw = ({ screen, screenState, state, fixtures, chrome }) => {
    document.body.classList.toggle("dark", chrome?.theme === "dark");
    (VIEWS[screen] || VIEWS["Today"])(screenState, state, fixtures, chrome);    // pure: same input, same DOM
  };
  onJourneyStep(draw, { states: ["list", "empty", "typing"] });
</script>
```

- `onJourneyStep(draw, { states })`: `states` lists the screen state ids this page draws. It is sent to the explorer once, so the Screens lens can mark a reached state the page does not draw as "not drawn". List only states the page really draws. The todo example's `examples/todo/screens/app.html` does this.

- `VIEWS` maps each screen name in `project.json` to a function that draws it.
  Switch on `screen`, never on `location.search`.
- Draw nothing before the first message when the page is inside the explorer (`window.parent !== window`), so a default screen never flashes; draw a default only when the page is opened on its own.
- Let a render error throw.
  Do not wrap the render in a `try` that hides it: the explorer shows the error on the stage, and a silent failure leaves a plausible but wrong screen.
- `/src/screen-client.js` works under `journeys serve`. Elsewhere copy `${CLAUDE_PLUGIN_ROOT}/src/screen-client.js` next to the page and import it relatively, or handle the `message` event and the hash yourself.
- Render only from the message. No timers or animation of your own: the explorer owns the clock (see the `beats` skill). CSS transitions on state changes are fine.
- Every state key needs a default, because a step may send only some keys.
- Size to the viewport (`100vw`/`100vh`). Do not draw device chrome; the explorer draws the frame and the keyboard.
- Use fake but real-looking data, from `fixtures`. Show the step's moment, not a generic screen.

## Tap anchors

Tap beats point at named anchors. Mark targets:

```html
<button data-je-anchor="save">Save</button>
```

`screen-client.js` reports their rectangles after every render. Names: short and stable, such as `save`, `fab`, `back`, `tab:done`, `row:2`, `card:Dentist`. If the page cannot add attributes, add fixed rectangles in project.json: `"anchors": { "save": [300, 760, 70, 44] }` (x, y, w, h in viewport px). Reported anchors win.

## Check

After building or changing a preview, run `journeys check`: it loads every step's state headlessly and fails on a page that throws, a console error or warning, and a tap with no anchor.
Previews do not run over `file://`, because browsers block module imports there; open them through `journeys serve` (or `journeys check`, which starts its own server).

Run `journeys serve`, open the use case's Walkthrough (`2`), step with `←` `→` and play with `Space`. Check each screen shows the right moment and state, and taps land on their targets. A screen change should not blank or flash the preview, and no step should show a red preview error. Then open Screens: no state you drew should be "not drawn". Run `journeys validate` for unknown screens and unreached states.
