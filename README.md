# Journeys

Explore a product's user journeys from a folder of JSON files: a grouped list, a canonical
definition for each journey, and a step-by-step walkthrough on each surface
(phone, desk, ...) that renders the real screens where they exist and shows the
gaps where they don't.

Zero dependencies. Node 18+ for the CLI; any modern browser for the app.

![Animated phone walkthrough: tap +, type a task, save](docs/walkthrough.gif)

*Play journey on the phone: each step's beats play on the real screen.*

![Desk walkthrough: drag tasks between days, then confirm](docs/desk.gif)

*The same player on the desk surface, with a review callout. The desk surface sets `"colorScheme": "dark"`, so its screens are dark in either theme.*

![Tour: journey list, a filter button, a filter keyword from the menu, ⌘K, definition, walkthrough, surface switch, theme toggle](docs/tour.gif)

*The list, the Gaps button, a keyword picked from the filter menu, ⌘K, a definition, then Walkthrough with the surface switch and the theme toggle.*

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
| `setup` | Create `.journeys/`, define actors, surfaces, groups and screens, add a theme, convert an old `journeys.json`. |
| `interview` | Map journeys by interviewing a person, then write the journey files. |
| `author` | Write or edit journeys from docs, code or a description; rename screens; mark gaps. |
| `screens` | Build or wire preview pages: the step message, `screen-client.js`, tap anchors, keyboard, dark mode. |
| `beats` | Add step animations: taps, typing, keyboard, tweens, streamed text. |
| `test` | Add step checks, export Playwright specs, check the running app for drift. |
| `implement` | Build the app test-first from journeys: red specs, green, record runs as evidence. |
| `review` | Act on comments left in the explorer: change journeys or the app, reply, mark addressed. |
| `/journeys:validate [path]` | Check the journeys and report gaps and screens to build. |
| `/journeys:view [path] [--theme css]` | Start the explorer on a local server. |
| `/journeys:build [path] [-o out.html]` | Write one self-contained HTML file to share. |

Claude picks the first six on its own when the task fits. Each one points at the schema, the CLI and the sample, so a fresh session in another project can do the job.

Requires Node 18 or later on the machine that runs Claude Code.

## Quick start (without the plugin)

```bash
node cli/journeys.mjs serve examples/todo
# open http://127.0.0.1:4321/
```

The sample is a todo app: 8 journeys, 3 groups, phone and desk surfaces, 5 previewable screens.
Its previews draw the app's own screens: `examples/todo/app/` holds the app (views, data, stylesheet), and the two pages in `examples/todo/screens/` import them.
The app runs on its own, and `drift` walks the journeys on it:

```bash
node examples/todo/app/serve.mjs                # the app, on http://127.0.0.1:4040/
node cli/journeys.mjs drift examples/todo       # the journeys that exist today, on the running app
```

## Use it in another project

Journeys live in a `.journeys/` folder at the project root:

```
.journeys/
  project.json          project, actors, surfaces, groups, fixtures (sample data), screens
  journeys/
    j-tasks-01.json     one journey per file; file name = id
  notes/                interview notes (markdown), before they become journeys
  review/<branch>.json  review comments for a batch (commit these)
  runs/                 test runs and evidence (git-ignored)
  theme.css             optional --je-* theme
```

One file per journey keeps diffs small and lets Claude read or edit one journey
without loading the rest. The folder is hidden, so tools like ripgrep skip it by
default (`rg --hidden` finds it); the skills use explicit paths. A visible
`journeys/` folder with the same layout works too, and so does a single
`journeys.json` (the older format).

```bash
J="node path/to/journeys/cli/journeys.mjs"
$J init --name "My app"            # .journeys/project.json + use-cases/ (the product model)
$J status                          # journeys, gaps, screens to build
$J validate                        # errors name the file to fix
$J serve [--theme theme.css]       # http://127.0.0.1:4321/
$J check [--shots DIR]             # load every step's preview headlessly: errors, missing tap anchors
$J build -o journeys.html          # one self-contained HTML file
$J split journeys.json             # old single file -> .journeys/
$J join -o journeys.json           # folder -> one file
$J export --playwright             # one Playwright spec per journey
$J drift --url http://localhost:3000   # walk journeys on the running app
$J results                         # save the last Playwright run as evidence
$J batch                           # journeys new, changed, removed on this branch
$J comments                        # open review comments for this branch
```

With no path, commands look in the current folder for `.journeys/`, then
`journeys/`, then `journeys.json`. Schemas: `schema/project.schema.json` and
`schema/journey.schema.json` (point `$schema` at them for editor checks);
`schema/journeys.schema.json` for the single file.

`journeys <command> --help` (or `-h`, or `journeys help <command>`) prints that command's usage and what each option does.

`serve` listens on `127.0.0.1` only, so the explorer is reachable from this machine and nowhere else, and prints the URL it answers on.
It used to listen on every network interface.
To get that back, for example to open the explorer from a phone on the same network, pass `--host 0.0.0.0`.
`--host` takes any address of the machine.

On a branch, `serve` names the batch it compares (`batch: proposal vs main @ 94efd9c`).
On the base branch itself there is nothing proposed, so it names none and the explorer shows none.

Or embed it:

```js
import { mount } from "journeys";       // src/explorer.js
mount(document.getElementById("app"), { data, baseUrl: dataUrl });
```

## Data model

Steps are the spine. A journey has an id, title, group, status (`exists` or
`wanted`), trigger, outcome, frequency, optional evidence, and ordered steps. Each
step has an actor, an action, a surface, and optionally a screen.

### One journey is one path

A journey is a distinct path through the product, not a distinct motive.
"Spotted a book in a shop" and "heard about one on a podcast" lead to the same taps, so they are one journey with two triggers.
`trigger` is a string, or a list when there are several reasons to start the same path:

```json
"trigger": [
  { "text": "A thought while away from the desk.", "frequency": { "cadence": "daily", "note": "several times" },
    "evidence": "\"If it takes more than two taps I just don't bother.\"" },
  { "text": "Someone asks for something in a meeting.", "frequency": { "rate": { "per": "week", "times": 3 } } }
]
```

Each trigger can carry its own `frequency` and `evidence` (a quote).
When every trigger has a frequency, the journey's frequency is their total and the journey needs no `frequency` of its own.

### Frequency

A `frequency` has a `cadence` (`daily`, `weekly`, `monthly`, `rarely`, `unknown`), a `rate`, or both, plus an optional `note` and `estimated: true` for a guess.
Use a rate when the subject gives a number that fits no cadence: "every other month" is `{ "rate": { "per": "month", "times": 0.5 } }` (`per` is `day`, `week`, `month` or `year`).
The explorer and `journeys status` show a rate in words ("Every other month", "3 × a week"), and screens to build are ranked by the rate when there is one.

### Steps

A step takes one of two forms:

- **The user acts and the app responds.**
  `action` is the one thing the user does; `response` is the app's reply, in one sentence.
  The beats play both.
- **The app gives feedback the user did not trigger**, such as the result of a background sync.
  Its actor is `system`.

Write the fewest steps that tell the story, so that every step is worth stopping on.
The test for a step: could it merge into its neighbour without losing anything worth reviewing?
Saving a book is two steps, not six:

```json
{ "actor": "user", "action": "Tap Add and type the title and author.", "response": "The app shows that nothing on the list matches.",
  "surface": "phone", "screen": "Want to read" },
{ "actor": "user", "action": "Save.", "response": "The sheet closes and the book is on the list.",
  "surface": "phone", "screen": "Add book" }
```

A step starts on its `screen` and may end on another: a `screen` beat changes the screen within the step (see Beats).

Something the user does away from every surface is not a step.
If it starts the journey, it is the trigger.
If it happens part-way, it leads the next step's action ("Back from the bookstore, open the app.") or goes in that step's `note`.
`"surface": null` means a background step by the system, with nothing on screen.

### Where a journey starts

A journey can say what the real app must look like before its first step, in `start`:

```json
"start": {
  "params": { "id": "burning" },
  "seed": "reading-02",
  "storage": { "books": [{ "id": "burning", "title": "Burning Chrome", "read": false }] }
}
```

- `params` gives the values for the first screen's route, so a journey can start on `/books/:id`: its test opens `/books/burning`.
- `seed` names a data set the app's dev mode knows.
  The test opens the first screen with `?seed=reading-02`; the app reads the name and loads that data.
  `app.seedParam` in `project.json` renames the query parameter.
- `storage` is written to the browser's `localStorage` before the app loads, one entry per key; a value that is not a string is stored as JSON.

All three are optional, and they only concern the real app: the mock screens still take each step's `state`.
With a seed or storage of its own, a journey no longer depends on data another journey also needs.
The explorer shows a journey's start in the "Why this journey" panel and in the Definition, as **Starts from**, so a reviewer sees its preconditions.

### Derived

Everything else is derived:

- **Gaps**: a step that shows a screen with `"status": "missing"`, either as its own `screen` or through a `screen` beat.
- **Surfaces** of a journey: the union of its steps' surfaces.
- **Walkthrough tabs**: one per frame (a surface with a viewport) the journey's steps use.
  Surfaces with `"frame": "phone"` (voice, watch) render inside that frame.
- **Walkable**: every on-screen step has a preview.
- **Screens to build**: missing screens, ranked by how often the journeys that need them happen (times per month, from each journey's rate or cadence).

See `schema/journey.schema.json` and `schema/project.schema.json` for every field.

### What validate warns about

Errors stop a journey from loading.
Warnings point at journeys that load but could be better:

- two journeys that walk the same path: the same screens, taps, typed fields and screen changes in the same order, whatever the sample text.
  They probably differ only in their trigger, so make them one journey with a trigger list.
  Journeys with no screen, or with no tap, type or screen beat yet, are not compared.
- two steps in a row by the same actor on the same screen: the second could probably merge into the first.
- a `system` step right after a user's step, on the screen that step ended on: it is probably that step's `response`.
- a step whose beats are only holds: it waits and shows nothing happening.
- `"surface": null` on a step whose actor is not `system`: something done away from the product is not a step.
- a journey whose first screen has a route with a parameter (`/books/:id`) and no value for it in `start.params`: its test cannot open the screen.
  A value in `start.params` for a parameter the route does not have is also a warning.
- a `type` beat into a different field from the last `type` beat, with no `tap` between them: the mock fills the second field, but a test types into whatever has focus, so tap the field first.
- a journey-level `frequency` when every trigger has its own (it is not used), a surface that is not stated, a tap on an anchor a screen without a preview does not list, and a screen no step uses.

## The explorer's views

**The list** is one table of every journey, a row each, under a heading per group.
Its columns are the id, the title, status, frequency, surfaces, screens (the gap count, or Walkable), tests, open comments and the batch.
The tests, comments and batch columns are there only when the project has them.
Frequency is always one of five values: Daily, Weekly, Monthly, Rarely or Unknown; a journey with a rate ("every other month") shows the value its rate falls in, and Definition gives the rate itself.
The trigger is in the tooltip of the title.
A journey in the open batch is an ordinary row marked **New**, **Changed** or **Removed**; the batch has no section of its own.
The tooltip of **Changed** says what changed ("1 changed, -1 steps").

Above the table are a filter field and, under it, a row of filter buttons.
Both stay in place while the table scrolls.
The field takes plain words and filter keywords, in any mix: `lend screens:gaps group:saving`.
Typing does not change the table.
`Enter` applies what you typed: each word and each keyword becomes a chip in the field, and the table is filtered by the chips.
The × on a chip removes it, `Backspace` in the empty field removes the last one, and the × at the end of the field removes them all.
Words match a journey's id, title, group, trigger and outcome; every word has to match.

While you type, a menu under the field suggests keywords.
In the empty field it lists the kinds (`status:`, `screens:`, `test:`, `comments:`, `batch:`, `freq:`, `group:`, `surface:`) with a line on each.
After a kind it lists that kind's values with the count of journeys each would keep; a few letters of a value (`wan`) are enough to find it (`status:wanted`).
`↓` and `↑` move through the menu, and `Enter` or `Tab` takes the marked suggestion: a kind is written into the field for you to go on, a value becomes a chip at once.
`Esc` closes the menu.
Anything shaped `kind:value` is a keyword.
One the list does not know (an unknown kind, an unknown value, or no value) becomes a chip marked as unknown, and filters nothing.

| Keyword | Journeys it keeps |
|---|---|
| `status:exists` `status:wanted` | by status |
| `screens:gaps` `screens:walkable` | with a missing screen; with a preview for every on-screen step |
| `test:passing` `test:failing` `test:stale` `test:none` | by the state of their test |
| `comments:open` | with an open review comment |
| `batch:any` `batch:new` `batch:changed` `batch:removed` | in the open batch; by what the batch does to them |
| `freq:daily` `freq:weekly` `freq:monthly` `freq:rarely` `freq:unknown` | by frequency |
| `group:<id>` `surface:<id>` | in a group; using a surface (the id or the label, in lowercase with `-` for spaces) |

Every keyword is a kind and a value, and the kind names what the value describes.
A `-` in front turns a keyword around (`-screens:gaps`).
Two keywords of the same kind widen the result (`group:tasks group:lists`); keywords of different kinds narrow it.

Each button is one keyword: clicking it adds the keyword's chip to the field at once, and clicking again takes it out, so the buttons teach the keywords.
A button carries the count of journeys it would keep, out of all of them: **Exists** and **Wanted**, **Gaps** and **Walkable**, **Passing**, **Failing**, **Stale** and **No test**, **Comments**, **Batch**, and a menu of groups.
These counts replace the panel of numbers that used to sit beside the list.
The test, comment and batch buttons are there only when the project has tests, comments or a batch.
The count of gap steps is in the tooltip of **Gaps**.
The right end of the row says which batch is open and when the latest run was.

`/` puts the cursor in the field.
With the menu closed, `↑` and `↓` move through the rows, in the field or out of it, and `Enter` opens the marked one.
`Esc` in the field closes the menu, then clears what you have typed and not applied.

The columns keep their widths as the filter changes the rows.
In a narrow window the table scrolls sideways, and the bar stays pinned to the top.

**Screens to build**, the missing screens ranked by how often the journeys that need them happen, is a second table under the journeys.

The breadcrumb shows where you are: filtering to one group adds it as a crumb (Todo › Journeys › Tasks).
**Journeys** in the breadcrumb, or the project name, always goes back to every journey: it clears the filter.
The group crumb of an open journey goes to the list filtered to that group.
`Esc` goes back to the list as you left it.

The explorer's bar has two rows.
The top row is the same on every page: the breadcrumb on the left, and on the right a search button (the magnifying glass, or `⌘K` / `Ctrl+K`) that opens any journey by name and the theme button.
The second row belongs to the page.
On the list it is two lines: the filter field, then the filter buttons.
On a journey it holds the switches, left to right: **Definition | Walkthrough**, the surface, **Mock | Live**, **Frames | Video**, **Before | After**, with **Previous** and **Next** at the right end.
A switch does not move when you use one.
Each control shows its own key: on a button the key presses it (`1`, `2`, `[`, `]`, `←`, `→`, `Space`, `J`, `C`), and after a switch it flips the switch (`S`, `L`, `V`, `B`).
Every switch the journey has is on the bar in both views, in the same place; one that does not apply at the moment (the surface in Definition, Frames | Video while Mock is on) is greyed out instead of removed, and one the journey does not have at all (no run yet, no batch) is left out.

A journey has two views.

**Walkthrough** is for reviewing: the step list, the screen for each step, and the player.
It is where a journey opens as soon as one of its steps is on a built screen, on the surface of the first such step.
Above the step list, a panel gives the reason for the journey: its trigger or triggers, outcome, frequency and the quoted evidence.
Collapse it with its heading; it stays collapsed or open for the rest of the browser session.
Each step in the list shows the user's action and, on its own line, the app's response.

Once tests have run, the bar has two more switches.
**Mock | Live** (`L`) changes between the mock screens and what a run on the real app recorded.
**Frames | Video** (`V`), beside it and in use while Live is on, changes between the run's screenshots and its video.
Both draw the same tap marker where the test tapped.
Live opens on Video when the run was recorded at the mock's pace, and on Frames when it was not (an unpaced run plays too fast to follow); once you pick one, the explorer keeps your choice.

The device on the stage is drawn at one size for a given window and surface.
It does not change between Mock and Live, Frames and Video, Before and After, or from one step or beat to the next.

**Definition** is the spec on one page, for the author and for whoever signs off the wording.
It has everything the journey file says: status and its note, where the journey came from, group, every trigger with its own frequency and quote, outcome, surfaces, the Tests row, and every step on every surface with its checks, notes and gaps.
It is where a journey opens while none of its screens is built, when a walkthrough would be all gap cards.
`1` and `2` switch between the two.

## Screen previews

A built screen can have a `preview` URL (relative to the journeys folder, so
`../screens/app.html` from `.journeys/`). `serve` serves the project folder, so
relative previews work locally; `build` rewrites them for the output file. The
explorer loads it in an iframe at the surface's viewport size and scales it to fit.
Each step's `state` reaches the page two ways: in the URL hash (`#je=<json>`) on
load, and by `postMessage` on each step change, each beat and each screen change.
`src/screen-client.js` handles both:

```js
import { onJourneyStep } from "/src/screen-client.js";   // served by `serve`
onJourneyStep(({ journey, step, screen, state, fixtures, start, ext }) => render(screen, state, fixtures));
```

`screen` is the screen on show at this moment: the step's own, or the one a `screen` beat has changed to.
`start` is the journey's `start` (its `params`, `seed` and `storage`), left out when the journey has none, so a mock can begin from the same named data as the test.

**One page, many screens.**
A page that draws several screens should be registered under the same `preview` URL for every one of them, and pick the screen to draw from `screen`:

```json
"Today":     { "status": "built", "surface": "phone", "preview": "../screens/app.html" },
"Quick add": { "status": "built", "surface": "phone", "preview": "../screens/app.html" }
```

The explorer keeps a preview's document alive for as long as the URL before the `#` stays the same, and only posts the new message.
So with one URL the page loads once for the whole journey, and a screen change, at a step boundary or from a `screen` beat inside a step, is a re-render with no reload and no flash.
A URL per screen (`app.html?screen=today`, `app.html?screen=add`) still works, but the query is part of the URL, so the page reloads on every screen change.

When the next screen is a different page, the explorer loads it behind the one on show and swaps when the new page reports its first anchors (or shortly after it loads, for a page that reports none).
Playback waits for the swap.
A page should draw nothing before its first message when it is inside the explorer, so a default screen never shows for a moment.

**Errors.**
When the page's render callback throws, `screen-client.js` logs it with `console.error` and posts `{ type: "journeys:error", message }` to the explorer, which shows the message over the preview until a later render succeeds.
A broken preview looks broken instead of showing a plausible stale screen.
A `#je=` hash that does not parse is logged as a bad hash, separately.
A page that does not use `screen-client.js` can post the same message itself; it must then also post `{ type: "journeys:anchors", anchors: {} }` (with its anchors, if any) after each render that succeeds, because that is what clears the error.

`fixtures` is the project's sample data: an optional `fixtures` object in `project.json` (the tasks, books or accounts the journeys are walked on), sent unchanged with every step.
Screens render from it, and a step's `state` stays a small patch for its moment: which task is ticked, what was just added.
A project whose previews import the app's own sample data, as the todo example does, needs no `fixtures`.

`ext` carries host-specific step data untouched (for example animation scripts).

**A mock built from the app's code.**
A preview page hand-built beside the app is a second copy of its layout, styles, sample data and rules, and the two drift apart: by the first Live review the mock and the app differ in ways nobody chose.
The recommended preview is the app's own screens: write each screen as a function that renders from data, and have the preview page import those functions, the app's stylesheet and the app's sample data, turn the step's `state` into app data, and add only the walkthrough's motion (a sheet's progress, a pulse, a loading flag).
`serve` serves the project folder at `/data/`, so a preview page can import the app's modules by relative path.
Mock and Live then differ only in timing and in what the real app does at run time.
It costs more up front: the app's stack and its sample data are chosen when the first screen is mocked.
A throwaway HTML page is still fine for exploring an idea early, as long as it is replaced before the app is built to match it.

**The device's color scheme.**
A surface has a `colorScheme`, `"light"` (the default) or `"dark"`, in `project.json`: the scheme its screens are shown and tested in.
Previews receive it as `chrome.theme`, and tests record in it, so Mock and Live always show the same scheme.
It is separate from the explorer's own theme: switching the explorer to dark does not change the device.
`screen-client.js` applies it to the page before each render: it sets the page's `color-scheme` and makes the page's `prefers-color-scheme` rules follow it, so a stylesheet written for the system setting needs no change (stylesheets from another origin are left alone; follow `chrome.theme` there).

A step's `highlight` (`{x, y, w, h, text}` in viewport pixels) draws a review callout over the preview.
It shows while the step's own screen is on show, and hides once a `screen` beat has moved on.

## Beats: step animations

A step can carry `beats`, a short script that plays on its screen: taps, typing,
the keyboard, state changes and tweens. The explorer owns the clock. At each moment
it folds the beats into one state and sends it to the preview, so a screen stays a
pure function of state and needs no animation code of its own.

```json
"beats": [
  { "hold": 500 },
  { "tap": "fab", "label": "tap +" },
  { "screen": "Quick add", "state": { "sheet": 0, "draft": "" } },
  { "tween": "sheet", "from": 0, "to": 1, "ms": 300 },
  { "keyboard": true },
  { "type": "Book the dentist", "into": "draft" },
  { "keyboard": false }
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
| `screen` | change to another screen, so one step can span a screen change | instant |

Any beat can set `ms` and a `label` for the beat list.

A `screen` beat names a screen from `project.json`.
The preview changes to it, and taps after it are looked up on it.
With a `state` object beside it (`{ "screen": "Today", "state": { "added": "Book the dentist" } }`) the new screen starts from that state, as a new step would; without one, the state so far carries over.
To keep the state and change part of it, leave `state` off the `screen` beat and put a `state` beat straight after it: both are instant, so they land in the same frame, and facts about the data (which book is picked) do not have to be repeated.

Start a step with a short hold and do not end with one: **Play journey** adds the pause between steps.
That pause is 300 ms after a step with beats, once per boundary; a step that does end on a hold (older journeys) gets no extra pause.
A step without beats has nothing to play, so it stays up long enough to read: 1.5 s, or 2 s for a missing-screen card.
All of them shorten or lengthen with the playback speed.

**Anchors.** `tap` targets are named. Mark elements in a preview page with
`data-je-anchor="save"`; `screen-client.js` reports their rectangles after every
render. Screens without a preview can list `anchors` in `project.json`.

**Player.** Each step autoplays. Play or pause, seek by clicking or dragging the beat
bar, jump to a beat in the list, change speed (0.5×, 1×, 2×), or **Play journey** to run
every step in order. The copy button beside the reference under the beat list gives a precise pointer for review comments, such as
`j-tasks-01 · step 1 · beat 7 of 9 (type “Book the dentist”) · 1.9 s`.
The message to the preview also has `chrome.keyboard` (keyboard height in px) so a
screen can move its content above the keyboard.

## Check the previews

`journeys validate` reads files.
It cannot see whether a preview page renders, or whether an anchor that a page reports at runtime is really there.
`journeys check` can: it opens every step's preview in a headless browser, the way the explorer does, and fails on what a reviewer would otherwise find by playing every journey.

```bash
journeys check                          # every journey
journeys check --journey j-tasks-01,j-tasks-02
journeys check --shots shots/           # and a screenshot of each step's end state
```

For every step on a screen with a preview, on every frame (phone, desk) the step applies to, it loads the preview with the step's state in the URL hash, then sends the state at each beat by `postMessage`, folded by the same code the explorer plays.
It fails when:

- a preview does not load (an HTTP error),
- the page throws, reports a render error (`journeys:error`), or logs a console error or warning,
- a `tap` names an anchor that is not on the screen current at that beat exactly once.
  The anchor may be reported by the page (`data-je-anchor`) or fixed in `screens.<name>.anchors`.
  An anchor on two elements fails, and so does one on a hidden element.
  A tap on a point (`{x, y}`) needs no anchor.

Each failure names the journey, the step, the beat and the screen, and the last line is a summary:

```
j-tasks-01  phone  ok       2 steps, 2 taps                    Capture a task before I forget it
j-tasks-02  phone  FAILED   1 step, 4 taps                     Clear today's list
              step 1, beat 4, Today: anchor "check:2" not found

2 journeys, 3 steps checked: 2 ok, 1 failed (1 failure).
```

It exits 1 on any failure, so it can gate a commit.
Steps on screens with no preview (missing, or built without one) are counted as skipped.
`--shots DIR` writes `<journey>-s<step>-<frame>.png` for each step, so the files sort in journey and step order and an author can look at every end state without clicking through.
`--timeout` is how long to wait for a tap's anchor to appear (default 1000 ms), for pages that render late.

`check` starts its own server on a free local port, as `serve` does, and stops it when done: previews import modules, and browsers block those over `file://`.
A preview with an absolute URL is loaded from where it is.
It needs the `playwright` package, in the project or installed globally (`npm i -D playwright && npx playwright install chromium`).

`check` looks at the mocks; `journeys drift` (below) walks the real app.

## Tests and drift

A journey is most of an end-to-end test. Three additions make it one:

- `checks` on a step: what must be true after it.
- `route` on a screen: its path in the real app (`/today`, `/tasks/:id`).
- `app` in `project.json`: `{ "url": "http://localhost:3000", "anchorAttr": "data-testid" }`.
  `anchorAttr` names elements in the app; the default is `data-je-anchor`, as in previews.

```json
"checks": [
  { "visible": "Book the dentist", "in": "row:new" },
  { "hidden": "Add task" },
  { "anchor": "row:new" },
  { "url": "/today" },
  { "note": "The new task shows which list it went to." }
]
```

`journeys export --playwright [-o DIR]` writes one spec per journey (default `e2e/journeys/<id>.spec.ts`): one `test.step` per step, the first screen's route as `page.goto`, `tap` beats as clicks on anchors, `type` beats as typing, `screen` beats as URL checks (when the screen has a `route`), checks as assertions, notes as TODOs.
The first `page.goto` uses the journey's `start`: its `params` fill the route, its `seed` is added to the query, and its `storage` is written before the app loads.
Each step's `response` is a comment above its code.
Steps on missing screens throw, so a journey is red until its screens exist; `--fixme` exports wanted journeys and journeys with gaps as `test.fixme` instead.
Export sets each journey's `test` field to its spec and never overwrites a spec without `--force`.

Specs run at the mock's pace.
Export works out from each step's beats when each tap and each typed character happens and how long the step lasts, and the spec waits for those times, so the recording of a step lasts as long as the step does in the walkthrough.
The times are written into the spec: after changing a journey's beats, export it again.
Set `JOURNEYS_PACE=0` to run without the waits (`JOURNEYS_PACE=0 npx playwright test`), for quick runs while building; record the runs meant for review at the mock's pace.

Specs record evidence as they run: a screenshot at each step start, after each action and at each step end, where and when each tap landed, and a video.
Screenshots are taken with CSS animations at their end state, so a sheet that is still sliding in is captured fully open, and the end of one step matches the start of the next.
The video is recorded at the size of the surface's viewport, not shrunk to Playwright's 800 px default.
Specs and `drift` run in the surface's `colorScheme`, so the app's `prefers-color-scheme` styles match the mock; after changing it, export again.
With Playwright's JSON reporter (`["json", { outputFile: "test-results/journeys.json" }]`), `journeys results` saves the run to `.journeys/runs/` (git-ignored; `--keep` runs per journey).
`journeys status` then shows each journey as no test, not run, passing, failing k/n, or stale (its steps changed since the run).

`journeys drift` walks each journey on the running app with Playwright and reports what no longer matches: anchors not found, the wrong screen after a step, failed checks.
A missing anchor is reported on the screen current at that point of the step, which a `screen` beat may have changed.
A failed action stops that journey; a failed check does not.
It exits 1 on drift.
It needs the `playwright` package in the project or installed globally; the `test` skill also covers walking a journey with Playwright MCP.
Drift starts each journey from its `start`, as a spec does.
Drift runs are saved as evidence too, recorded at the mock's pace like a spec's; `--no-pace` (or `JOURNEYS_PACE=0`) walks at full speed, and `--no-capture` saves nothing and is never paced.

On a screen with twice the pixel density, Live video is softer than Frames: Playwright records video at one device pixel per CSS pixel.

## The loop

Step by step, with a toy app: [docs/tutorial.md](docs/tutorial.md).

1. **Interview.** Notes go to `.journeys/notes/<date>-<subject>.md`, then become journeys (`interview`, `author`).
2. **Mock.** Preview pages render each screen; the explorer walks the journeys (`screens`, `beats`).
   `journeys check` then loads every step headlessly and fails on a page that throws or a tap with no anchor, before anyone reviews.
3. **Review the proposal.** Work on a branch. The explorer shows the branch as a batch: new, changed and removed
   journeys, with a step diff and **Before** (the branch point, from git) and **After** (the working tree).
4. **Comment.** Press `C`, click the element the comment is about. A comment records the journey, version, step,
   beat, time, and the element's anchor, text and position. `serve` saves to `.journeys/review/<branch>.json`.
   Claude reads them with `journeys comments` and replies with `journeys comments reply <id> <text> --status addressed`
   (`review`). Repeat until the proposal is right.
5. **Build test-first.** Export red specs, build until they pass, `journeys results` after runs (`implement`).
6. **Review the real app.** **Live** shows what the tests saw for each step: the video of the step, or screenshots per beat, with the taps marked on both.
   Steps that changed since the last run, or never ran, show the mock, labeled.
   `L` switches Mock and Live, `V` Frames and Video. Comment on live captures the same way. Approve, then merge.

`journeys batch` prints the batch. `journeys build --compare` writes a shareable page with Before and After;
`--evidence embed` puts screenshots and video in it. A shared page keeps comments in the reader's browser:
"Copy comments for Claude", then `journeys comments import <file>`.

## Working with Claude

For the product model (`.journeys/project.json` and `.journeys/use-cases/<id>.json`; `journeys init` writes a minimal one), `journeys serve` is where the owner edits and Claude proposes.

- **Edit directly.** Titles, steps, reasons and decisions save from the explorer, one file per edit. A save whose target changed on disk since the page loaded is refused and shows both values. Every edit goes to History (`.journeys/history.jsonl`) and can be undone there.
- **Ask Claude.** New use cases, extensions, answers to open branches and anything typed into Ask become requests in `.journeys/requests/`. In a Claude Code session, `/journeys:work` (the `work` skill) works the queue: `journeys queue next --wait --pid $PPID` claims the next request and keeps a heartbeat, so the explorer shows that Claude is listening; if that session closes, the request goes back to the queue.
- **Drafts.** Claude answers with a draft in `.journeys/drafts/<id>/draft.json`: groups of changes addressed by id, each change carrying the value it expects to replace. `journeys draft check <folder>` checks it before `journeys queue done <id> --draft <folder> --pid $PPID` (`done`, `ask` and `fail` take the same `--pid` as `next`, the process that holds the claim). In the explorer, Accept applies it (or only the groups that still apply), Reject records a reason, and Undo reverses an accept. Claude never writes the model directly while working the queue, and nothing commits.
- **History.** `journeys history` prints what changed, newest first.

```bash
$J init --name "My app"            # .journeys/project.json + use-cases/
$J serve                           # explorer and API; live updates as files change
$J queue list                      # requests, their status and age
$J history                         # accepted, rejected and undone drafts, edits, replies
```

`requests/`, `history.jsonl`, `.serve-state.json` and `runs/` are git-ignored; drafts and `later.json` are not.

## Theming

The explorer has light and dark modes. It follows the system setting by default; the theme button in the top row cycles auto, light and dark.
The mode is the explorer's own: the device on the stage keeps its surface's `colorScheme` (see Screen previews).

The explorer uses only the `--je-*` CSS custom properties in `src/tokens.css`. A host
project maps its design system onto them in one CSS file. See `themes/dark.css` and
`themes/README.md`. The explorer has no visual language of its own beyond these tokens.
By convention a project keeps its theme at `.journeys/theme.css`.

## Keys

`←` `→` steps · `Space` play or pause · `,` `.` beats · `J` play journey · `[` `]` previous and next journey · `1` definition · `2` walkthrough · `S` next surface · `L` mock or live · `V` frames or video · `B` before or after · `C` comment · `⌘K` / `Ctrl+K` open a journey · `Esc` back.
Links are stable: `#/j-tasks-01/phone/2` opens step 2 of that journey on the phone; `#/j-tasks-01@before/phone/2` opens its Before version.
`#/j-tasks-01` opens the journey on its default view, and `#/j-tasks-01/def` opens its Definition.

## Layout

```
cli/journeys.mjs           CLI: init, status, validate, serve, check, build, split, join, export, results, drift, batch, comments
src/store.js               load and write the folder or single-file format (Node)
src/model.js               validation and derived fields (no DOM)
src/beats.js               beat timeline (no DOM)
src/e2e.js                 journey -> test plan and Playwright spec (no DOM)
src/drift.js               walk journeys on the running app with Playwright (Node)
src/check.js               load every step's mock preview with Playwright: errors, tap anchors, screenshots (Node)
src/runs.js                test runs and evidence in runs/: Playwright report ingest (Node)
src/git.js                 batch base and files at a git ref (Node)
src/comments.js            review comment changes (no DOM)
src/review.js              review files in review/ (Node)
src/explorer.js            UI
src/tokens.css             theme tokens (override these)
src/explorer.css           layout, uses tokens only
src/screen-client.js       helper for preview pages
tools/record-gifs.cjs      re-records the README GIFs
schema/                    JSON Schemas: project, journey, single file
examples/todo/             sample project: .journeys/, app/ (a small real app) and screens/ (previews that draw the app's views)
skills/                    plugin skills: setup, interview, author, screens, beats, test, implement, review, validate, view, build
.claude-plugin/            plugin and marketplace manifests
themes/                    example themes
```

## Tests

```bash
npm test
```

The tests that drive a browser (explorer, drift, check) skip when the `playwright` package is not installed.

## License

MIT. See [LICENSE](LICENSE).
