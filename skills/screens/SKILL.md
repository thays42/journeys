---
name: screens
description: Build or wire up preview pages for Journeys screens so the walkthrough shows real screens - the step message, screen-client.js, data-je-anchor tap targets, state, keyboard and dark theme. Use when making a screen "built", fixing a blank or wrong preview, or adding tap anchors.
argument-hint: "[screen name]"
---

# Preview screens

A preview is any web page. The explorer loads it in an iframe sized to the surface viewport and tells it which step to show. One page can serve many screens and steps.

Reference pages: `${CLAUDE_PLUGIN_ROOT}/examples/todo/screens/app.html` (phone) and `planner.html` (desk).

## Register the screen

In `.journeys/project.json`:

```json
"screens": {
  "Today": { "status": "built", "surface": "phone", "preview": "../screens/app.html?screen=today" }
}
```

- A relative `preview` is relative to the journeys folder (`.journeys/`), so `../screens/x.html` is `screens/x.html` at the project root. Absolute URLs (a dev server, a hosted mock) also work.
- `journeys serve` serves the project folder, so relative previews work locally. `journeys build` rewrites them for the output file, or use `--base-url`.
- No preview yet: `"status": "missing"`. The walkthrough shows a gap card.

## The message

On load and on every step change the page receives:

```js
{ type: "journeys:step", journey, step, screen, state, ext, chrome: { keyboard, theme } }
```

- `state`: the step's `state`, plus any changes from beats at this moment.
- `chrome.keyboard`: height in px of the on-screen keyboard now (0 when down). Lift bottom content by it.
- `chrome.theme`: `"light"` or `"dark"`. Follow it if the screen has a dark style.
- On first load the same object is in the URL hash `#je=<json>`.

## The page

```html
<script type="module">
  import { onJourneyStep } from "/src/screen-client.js";
  onJourneyStep(({ screen, state, chrome }) => {
    document.body.classList.toggle("dark", chrome?.theme === "dark");
    render(screen, state);              // pure: same input, same DOM
    document.querySelector(".sheet").style.bottom = (chrome?.keyboard || 0) + "px";
  });
</script>
```

- `/src/screen-client.js` works under `journeys serve`. Elsewhere copy `${CLAUDE_PLUGIN_ROOT}/src/screen-client.js` next to the page and import it relatively, or handle the `message` event and the hash yourself.
- Render only from the message. No timers or animation of your own: the explorer owns the clock (see the `beats` skill). CSS transitions on state changes are fine.
- Every state key needs a default, because a step may send only some keys.
- Size to the viewport (`100vw`/`100vh`). Do not draw device chrome; the explorer draws the frame and the keyboard.
- Use fake but real-looking data. Show the step's moment, not a generic screen.

## Tap anchors

Tap beats point at named anchors. Mark targets:

```html
<button data-je-anchor="save">Save</button>
```

`screen-client.js` reports their rectangles after every render. Names: short and stable, such as `save`, `fab`, `back`, `tab:done`, `row:2`, `card:Dentist`. If the page cannot add attributes, add fixed rectangles in project.json: `"anchors": { "save": [300, 760, 70, 44] }` (x, y, w, h in viewport px). Reported anchors win.

## Check

Run `journeys serve`, open the journey, step through it, and play beats (`.` and `,` step through beats). Check each built screen shows the right moment, taps land on their targets, and dark mode reads. Run `journeys validate` for unknown screens and bad fixed anchors.
