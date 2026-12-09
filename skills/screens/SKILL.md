---
name: screens
description: Build or wire up preview pages for Journeys screens so the walkthrough shows real screens - the step message, screen-client.js, data-je-anchor tap targets, state, keyboard and dark theme. Use when making a screen "built", fixing a blank or wrong preview, or adding tap anchors.
argument-hint: "[screen name]"
---

# Preview screens

A preview is any web page. The explorer loads it in an iframe sized to the surface viewport and tells it which screen and step to show.
Write one page per surface that draws every screen of that surface, not a page per screen.

Reference pages: `${CLAUDE_PLUGIN_ROOT}/examples/todo/screens/app.html` (phone) and `planner.html` (desk).

## Register the screen

In `.journeys/project.json`:

```json
"screens": {
  "Today":     { "status": "built", "surface": "phone", "preview": "../screens/app.html" },
  "Quick add": { "status": "built", "surface": "phone", "preview": "../screens/app.html" }
}
```

- Give every screen a page draws the same `preview` URL, and have the page pick what to draw from `screen` in the message (the screen's name, such as `"Quick add"`).
  The explorer keeps the document alive while the URL before the `#` is unchanged, so the page loads once and every screen change, between steps or from a `screen` beat inside a step, is a re-render: no reload, no flash, no pause.
- Do not select the screen with the URL (`app.html?screen=today`, `app.html?screen=add`).
  It works, but the query is part of the URL, so the page reloads on every screen change, and journey play stalls at each one.
- Screens that are different pages (another surface, a hosted mock) keep their own URLs.
  The explorer loads the next page behind the current one and swaps when it reports its first anchors.
- A relative `preview` is relative to the journeys folder (`.journeys/`), so `../screens/x.html` is `screens/x.html` at the project root. Absolute URLs (a dev server, a hosted mock) also work.
- `journeys serve` serves the project folder, so relative previews work locally. `journeys build` rewrites them for the output file, or use `--base-url`.
- No preview yet: `"status": "missing"`. The walkthrough shows a gap card.

## The message

On load and on every step change the page receives:

```js
{ type: "journeys:step", journey, step, screen, state, fixtures, ext, chrome: { keyboard, theme } }
```

- `screen`: the name of the screen to show now.
  It is the step's `screen` until a `screen` beat changes it, so it can change within a step.
- `state`: the step's `state`, plus any changes from beats at this moment.
- `fixtures`: the `fixtures` object from `project.json`, unchanged, on every message.
  Left out when the project has none.
- `chrome.keyboard`: height in px of the on-screen keyboard now (0 when down). Lift bottom content by it.
- `chrome.theme`: `"light"` or `"dark"`. Follow it if the screen has a dark style.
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
- A journey that needs the data to differ ("before he bought the copy he has now") says so in `state` (`"owned": false`), and the page applies it on top of the fixture.
- `fixtures` can be missing: before the first message, and in projects without any.
  Default to an empty list.

## The page

```html
<script type="module">
  import { onJourneyStep } from "/src/screen-client.js";
  onJourneyStep(({ screen, state, fixtures, chrome }) => {
    document.body.classList.toggle("dark", chrome?.theme === "dark");
    (VIEWS[screen] || VIEWS["Today"])(state, fixtures, chrome);    // pure: same input, same DOM
  });
</script>
```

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

Run `journeys serve`, open the journey, step through it, and play beats (`.` and `,` step through beats). Check each built screen shows the right moment, taps land on their targets, and dark mode reads.
Press J to play the whole journey: a screen change should not blank or flash the preview, and no step should show a red "Preview error" panel. Run `journeys validate` for unknown screens and bad fixed anchors.
