# Journeys

Model a product's use cases in a folder of JSON files, and explore them: each use case's main scenario and its
extensions (what else can happen at each step), the questions the model asks that no extension answers yet, a
step-by-step walkthrough on the real screens where they exist, and the gaps where they don't.
The owner edits in place and decides; Claude drafts, and nothing Claude writes lands until the owner accepts it.

Zero dependencies. Node 18+ for the CLI; any modern browser for the app.

![Walkthrough: "Capture a task" plays on the phone, then the next step](docs/walkthrough.gif)

*Walkthrough: each step's beats play on the app's own screen. The scenario switch above the steps holds the main scenario, each extension and Claude's drafts.*

![Review: Claude's draft on the map of its use case, then accepted from the Inbox](docs/review.gif)

*Review: a draft from Claude shows in blue dashes on the Map. Accept it from the Inbox; the toast has Undo.*

![Tour: Inbox, Use cases, a use case's Definition, Walkthrough and Map, then Coverage](docs/tour.gif)

*The Inbox, the use cases by goal, one use case's three tabs, then Coverage.*

## New here? Take the tutorial

```bash
node cli/journeys.mjs tutorial
```

Open http://127.0.0.1:4321/. A coach panel on the right of the explorer walks you through one job, planning a small todo app, in four chapters (59 steps, about 45 minutes):

1. **Sketch it**: sketch the first use case, give one screen an empty state, and answer the first question the model asks (in about 5 minutes).
2. **Grow the model**: add inputs, objects and conditions; each one makes the model ask, and you answer with an extension, Not applicable, Elsewhere or a rule.
3. **Work with Claude**: on your own model, ask for drafts, accept one, reject one with a reason, and undo it.
4. **At scale**: on the full todo example, read a use case before deciding, close a question in many use cases with one rule, and finish with a task you do without help.

Steps marked *Your turn* finish when you do them in the explorer. *Predict* steps ask what will happen before you see it; quizzes check what you learned; exercises give the goal, with the exact values one click away.
Claude is scripted in the tutorial: requests get canned drafts, replies and questions, so you need no Claude Code session and no network.
Everything happens in a sandbox (in the system's temp folder; `--dir` picks another). Stop and start again to go on where you were; `--fresh` starts over.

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
| `setup` | Create `.journeys/` with `init`; fill `project.json` (personas, actors, goals, surfaces, screens, objects, conditions, rules); start at layer 0. |
| `interview` | Interview a person: main scenarios at layer 0, then the extension pass over open questions; ends with one draft. |
| `author` | Write or change use cases, extensions, decisions and rules from docs, code or a description, as a draft checked with `journeys draft check`; holds the modelling guide. |
| `screens` | Build or wire preview pages: screen states, the step message, `screen-client.js` (`onJourneyStep(draw, { states })`), tap anchors, keyboard, dark mode. |
| `beats` | Add step animations to main and extension steps: taps, typing, keyboard, tweens, streamed text. |
| `test` | Add step checks, export Playwright specs from main scenarios (`--use-case`), record runs, check the running app for drift. |
| `implement` | Build the app test-first from use cases: red specs, green, record runs as evidence. |
| `review` | Act on review comments (on main or extension steps): change the model through a draft or the app in code, reply, mark addressed. |
| `work` | Work the request queue: claim the owner's next request from the explorer, answer it with a draft or a reply. Run it as `/journeys:work`. |
| `/journeys:validate [path]` | Check the model; report errors, open questions and missing screens (`validate`, `status`, `coverage`, `check`). |
| `/journeys:view [path]` | Start the explorer on a local server; edits save in place, requests go to `/journeys:work`. |
| `/journeys:build [path] [-o out.html]` | Write one read-only HTML file to share; readers' comments stay in their browser. |

Claude picks the first six on its own when the task fits. Each one points at the schema, the CLI and the sample, so a fresh session in another project can do the job.

Requires Node 18 or later on the machine that runs Claude Code.

## Quick start (without the plugin)

The repo has three examples. Serve one from the repo root and open http://127.0.0.1:4321/.

| Example | Serve it | What it shows |
| --- | --- | --- |
| Graph, a graphing calculator | `node cli/journeys.mjs serve examples/calculator` | The small example: a light model for a light product. See [examples/calculator/README.md](examples/calculator/README.md). |
| Todo, shared lists for two people | `node cli/journeys.mjs serve examples/todo` | The medium example and the richest model: invites, roles, two people changing a list at once, no signal. See [examples/todo/README.md](examples/todo/README.md). |
| Journeys itself | `node cli/journeys.mjs serve .` | The model in `.journeys/` at the repo root; its previews draw the real explorer. See [examples/journeys/README.md](examples/journeys/README.md). |

Each README has a review path through the explorer. The calculator and todo apps also run on their own, and their
previews draw the app's own views. `validate`, `check` and `coverage` take the same folder:

```bash
node cli/journeys.mjs validate examples/todo    # errors and warnings
node cli/journeys.mjs check examples/todo       # every preview loads and every tap lands
node cli/journeys.mjs coverage examples/todo    # open questions and unpredicted extensions
```

## Use it in another project

The model lives in a `.journeys/` folder at the project root:

```
.journeys/
  project.json             project, surfaces, personas, actors, goals, groups, screens, objects, conditions, rules,
                           product-wide extensions
  use-cases/
    uc-tasks-01.json       one use case per file; file name = id
  drafts/<id>/draft.json   Claude's proposed changes, until accepted or rejected
  requests/<id>.json       requests to Claude (git-ignored)
  history.jsonl            accepted, rejected and undone drafts, edits, replies (git-ignored)
  later.json               Inbox items set aside
  notes/                   interview notes (markdown)
  review/comments.json     review comments (commit these)
  runs/                    test runs and evidence (git-ignored)
  theme.css                optional --je-* theme
```

One file per use case keeps diffs small and lets Claude read or edit one use case without loading the rest.
The folder is hidden, so tools like ripgrep skip it by default (`rg --hidden` finds it); the skills use explicit paths.

```bash
J="node path/to/journeys/cli/journeys.mjs"
$J init --name "My app"            # .journeys/project.json + use-cases/
$J status                          # use cases by goal: layers, extensions, open, unpredicted
$J validate                        # errors name the file to fix
$J coverage [uc-tasks-01]          # open questions and unpredicted extensions
$J serve                           # http://127.0.0.1:4321/: the explorer, editing and the queue
$J check [--shots DIR]             # load every main step's preview and each reached screen state headlessly
$J build -o journeys.html          # one self-contained, read-only HTML file
$J export --playwright             # one Playwright spec per use case, from its main scenario
$J drift --url http://localhost:3000   # walk the main scenarios on the running app
$J results                         # save the last Playwright run as evidence
$J comments                        # open review comments
$J queue list                      # requests to Claude
$J history                         # what changed
```

With no path, commands look in the current folder for `.journeys/`.
`journeys <command> --help` (or `-h`, or `journeys help <command>`) prints that command's usage and what each option does.

`serve` listens on `127.0.0.1` only, so the explorer is reachable from this machine and nowhere else, and prints the URL it answers on.
To open the explorer from a phone on the same network, pass `--host 0.0.0.0`.
The explorer has no sign-in: with `--host 0.0.0.0`, anyone on that network can read and change the model, so use it only on a network you trust.
`serve` answers only requests addressed to `localhost`, an IP address or a `.local` name.
`--host` takes any address of the machine.

Or embed it:

```js
import { mount } from "journeys";       // src/app/main.js
mount(document.getElementById("app"), { data, writable: false, base: "./.journeys/" });
```

## Data model

The full model is in `docs/superpowers/specs/2026-12-09-product-model-design.md` ("The model"); `examples/todo/.journeys/` uses most of it.
In short:

- **Personas** are the people the product serves (Sam, Alex); **goals** are what they want ("Run the household together").
  **Actors** are everything else that acts: an outside system (`external`), a timer, an agent.
- A **use case** is one goal's path: an id, a title, a trigger, an outcome and the **main scenario**, its steps.
  A step has a stable `id`, an `actor`, an `action` and a `response`, and where it happens: `surface`, `screen` and `screenState` (and `ends` when it leaves the viewer somewhere else).
  The smallest valid use case is an id, a title and steps with actions.
- An **extension** is what else can happen at a step: `at` (a step id, a range, a list or `*`), `when`, its own steps, and how it ends (`rejoin`, an `outcome`, or `continues` in another use case).
  Display labels (1a, 2a.1) are derived from position and never stored.
- **Screens** have **states** (`"empty": { "label": "No tasks yet", "when": "condition:first-run" }`).
  **Objects** (List, Task) have states and transitions; **conditions** (offline) are facts about the world.
- From the main scenario the model derives **open questions** (`candidates` in the files and code): what it asks ("the list is archived meanwhile", "Alex never answers", "the push service fails").
  An extension answers a question when its `answers` lists the key; otherwise the owner decides it (`not-applicable` with a reason, `elsewhere` with the use case that answers it, or `open`), or a **rule** in `project.json` closes it in many use cases at once.
  What is left is **open**.
- A model starts light and gets heavier: actions alone are a sketch; screens, people and systems, objects, then conditions and rules each turn on more questions.

### Glossary

One word per idea, used the same way in the explorer, the docs and the skills.

| Word | Means |
|---|---|
| Persona | A person the product serves. Has roles. |
| Actor | Anything else that acts: an outside system, a timer, an agent. |
| Goal | What a persona wants. Owns use cases. |
| Use case | One goal's path: trigger, main scenario (steps), outcome. |
| Step | One action and the product's response, on a surface and screen. |
| Extension | What else can happen at a step: when, its steps, how it ends. |
| Scenario | A derived path: the main scenario with one extension swapped in. |
| Surface | A device or window size (phone, desk). |
| Screen, screen state | A place a step happens, and how it looks (empty, offline). A state bound with `when` is an object state or condition seen there. |
| Object, state, transition | A thing the product tracks, the states it moves through, and the moves. A move is caused by a step, a timer, an outside system or another fact. |
| Condition | A fact about the world or account (offline, plan = free). |
| Limit | A threshold the product enforces (at most 500 tasks). |
| Open question | Something the model asks that no extension, decision or rule answers yet. Key: `object:list:archived>deleted`, `input:title@type`. |
| Decision | The owner's answer to one question: not applicable, elsewhere, or keep it open. |
| Rule | One sentence that decides a question everywhere it applies. |
| Layer | How much a use case models: sketch (steps only), screens, people, objects, conditions. Each turns on more questions. |
| Lens | A page in the rail (Inbox, Coverage, Use cases, …). |
| Request, draft, reply | What you send Claude, and what comes back: proposed changes you accept or reject, or text. |
| Preview | An HTML page that draws a screen state; a screen without one shows a placeholder. |

`journeys validate` reports unknown references as errors, and as warnings decisions on keys that are no longer asked, unreached screen states, uncaused transitions and the like.

## The explorer

The rail has three parts. **Work**: the Inbox (everything that needs the owner: drafts, requests, open questions,
unreviewed values, unreached states, uncaused transitions, comments), Coverage (the open questions, decided alone,
together, or by a rule) and History (every accepted, rejected or undone draft and edit, with Undo).
**Model**: Use cases (grouped by persona and goal), Screens (missing first, each screen's states as live tiles),
Objects (each lifecycle, with uncaused transitions marked) and Conditions. An empty lens says "add" in the explorer, and is hidden in the built file.

A use case has three tabs: **Definition** (everything in the file, every field editable in place), **Walkthrough**
(the scenario switch, the step list and the stage that plays each step's beats on its preview) and **Map** (the main
steps with each extension, open question and draft as a lane beside the step where it starts).
Blue dashed always means Claude: drafts, requests, replies and values not yet reviewed. Red dashed means open.

Routes are hash routes, so the built file works from `file://`: `#/inbox`, `#/coverage`, `#/use-cases`,
`#/uc/uc-tasks-01/walkthrough`, `#/screen/Today`, `#/object/list`, `#/conditions`.
`⌘K` / `Ctrl+K` goes to anything.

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
onJourneyStep(({ useCase, stepId, screen, screenState, state, fixtures, start, ext }) => render(screen, screenState, state),
  { states: ["list", "empty"] });   // the screen states this page draws
```

`screenState` is the state of the screen on show (a key of the screen's `states`, null for its default).
The `states` option tells the explorer which states the page draws; the Screen page marks the others "Not drawn", so a reached state that still looks like the default is visible.
The todo example's `screens/app.html` draws Today's `empty` state from the first-run data and leaves `offline` undrawn.

`screen` is the screen on show at this moment: the step's own, or the one a `screen` beat has changed to.
`start` is the use case's `start` (its `params`, `seed` and `storage`), left out when the use case has none, so a mock can begin from the same named data as the test.

**One page, many screens.**
A page that draws several screens should be registered under the same `preview` URL for every one of them, and pick the screen to draw from `screen`:

```json
"Today":     { "status": "built", "surface": "phone", "preview": "../screens/app.html" },
"Quick add": { "status": "built", "surface": "phone", "preview": "../screens/app.html" }
```

The explorer keeps a preview's document alive for as long as the URL before the `#` stays the same, and only posts the new message.
So with one URL the page loads once for the whole use case, and a screen change, at a step boundary or from a `screen` beat inside a step, is a re-render with no reload and no flash.
A URL per screen (`app.html?screen=today`, `app.html?screen=add`) still works, but the query is part of the URL, so the page reloads on every screen change.

When the next screen is a different page, the explorer loads it behind the one on show and swaps when the new page reports its first anchors (or shortly after it loads, for a page that reports none).
Playback waits for the swap.
A page should draw nothing before its first message when it is inside the explorer, so a default screen never shows for a moment.

**Errors.**
When the page's render callback throws, `screen-client.js` logs it with `console.error` and posts `{ type: "journeys:error", message }` to the explorer, which shows the message over the preview until a later render succeeds.
A broken preview looks broken instead of showing a plausible stale screen.
A `#je=` hash that does not parse is logged as a bad hash, separately.
A page that does not use `screen-client.js` can post the same message itself; it must then also post `{ type: "journeys:anchors", anchors: {} }` (with its anchors, if any) after each render that succeeds, because that is what clears the error.

`fixtures` is the project's sample data: an optional `fixtures` object in `project.json` (the tasks, books or accounts the use cases are walked on), sent unchanged with every step.
Screens render from it, and a step's `state` stays a small patch for its moment: which task is ticked, what was just added.
A project whose previews import the app's own sample data, as the todo example does, needs no `fixtures`.

`ext` carries host-specific step data untouched (for example animation scripts).

**A mock built from the app's code.**
A preview page hand-built beside the app is a second copy of its layout, styles, sample data and rules, and the two drift apart: by the first Live review the mock and the app differ in ways nobody chose.
The recommended preview is the app's own screens: write each screen as a function that renders from data, and have the preview page import those functions, the app's stylesheet and the app's sample data, turn the step's `state` into app data, and add only the walkthrough's motion (a sheet's progress, a pulse, a loading flag).
`serve` serves the project folder at `/files/`, so a preview page can import the app's modules by relative path.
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

Start a step with a short hold and do not end with one: **Play** adds the pause between steps.
That pause is 300 ms after a step with beats, once per boundary; a step that does end on a hold gets no extra pause.
A step without beats has nothing to play, so it stays up long enough to read: 1.5 s, or 2 s for a missing-screen card.
All of them shorten or lengthen with the playback speed.

**Anchors.** `tap` targets are named. Mark elements in a preview page with
`data-je-anchor="save"`; `screen-client.js` reports their rectangles after every
render. Screens without a preview can list `anchors` in `project.json`.

**Player.** Each step autoplays. Play or pause, seek by clicking or dragging the beat
bar, jump to a beat in the list, change speed (0.5×, 1×, 2×), or **Play** to run
every step in order.
The message to the preview also has `chrome.keyboard` (keyboard height in px) so a
screen can move its content above the keyboard.

## Check the previews

`journeys validate` reads files.
It cannot see whether a preview page renders, or whether an anchor that a page reports at runtime is really there.
`journeys check` can: it opens every step's preview in a headless browser, the way the explorer does, and fails on what a reviewer would otherwise find by playing every use case.

```bash
journeys check                          # every use case's main scenario, and each reached screen state
journeys check --use-case uc-tasks-01,uc-tasks-03
journeys check --shots shots/           # and a screenshot of each reached screen state
```

For every step on a screen with a preview, on every frame (phone, desk) the step applies to, it loads the preview with the step's state in the URL hash, then sends the state at each beat by `postMessage`, folded by the same code the explorer plays.
It fails when:

- a preview does not load (an HTTP error),
- the page throws, reports a render error (`journeys:error`), or logs a console error or warning,
- a `tap` names an anchor that is not on the screen current at that beat exactly once.
  The anchor may be reported by the page (`data-je-anchor`) or fixed in `screens.<name>.anchors`.
  An anchor on two elements fails, and so does one on a hidden element.
  A tap on a point (`{x, y}`) needs no anchor.

Each failure names the use case, the step, the beat and the screen, and the last line is a summary:

```
uc-tasks-01  phone  ok       2 steps, 2 taps                    Capture a task
uc-tasks-03  phone  FAILED   1 step, 4 taps                     Clear today's list
              step 1, beat 4, Today: anchor "check:2" not found

2 use cases, 3 steps checked: 2 ok, 1 failed (1 failure).
```

It exits 1 on any failure, so it can gate a commit.
Steps on screens with no preview (missing, or built without one) are counted as skipped.
`--shots DIR` writes `<screen>-<state>-<frame>.png` once for each screen state any scenario reaches, so an author can look at every state without clicking through.
`--timeout` is how long to wait for a tap's anchor to appear (default 1000 ms), for pages that render late.

`check` starts its own server on a free local port, as `serve` does, and stops it when done: previews import modules, and browsers block those over `file://`.
A preview with an absolute URL is loaded from where it is.
It needs the `playwright` package, in the project or installed globally (`npm i -D playwright && npx playwright install chromium`).

`check` looks at the mocks; `journeys drift` (below) walks the real app.

## Tests and drift

A use case's main scenario is most of an end-to-end test. Three additions make it one:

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

`journeys export --playwright [-o DIR]` writes one spec per use case (default `e2e/journeys/<id>.spec.ts`): one `test.step` per step, the first screen's route as `page.goto`, `tap` beats as clicks on anchors, `type` beats as typing, `screen` beats as URL checks (when the screen has a `route`), checks as assertions, notes as TODOs.
The first `page.goto` uses the use case's `start`: its `params` fill the route, its `seed` is added to the query, and its `storage` is written before the app loads.
Each step's `response` is a comment above its code.
Steps on missing screens throw, so a use case is red until its screens exist; `--fixme` exports wanted use cases and use cases with gaps as `test.fixme` instead.
Export sets each use case's `test` field to its spec and never overwrites a spec without `--force`.

Specs run at the mock's pace.
Export works out from each step's beats when each tap and each typed character happens and how long the step lasts, and the spec waits for those times, so the recording of a step lasts as long as the step does in the walkthrough.
The times are written into the spec: after changing a use case's beats, export it again.
Set `JOURNEYS_PACE=0` to run without the waits (`JOURNEYS_PACE=0 npx playwright test`), for quick runs while building; record the runs meant for review at the mock's pace.

Specs record evidence as they run: a screenshot at each step start, after each action and at each step end, where and when each tap landed, and a video.
Screenshots are taken with CSS animations at their end state, so a sheet that is still sliding in is captured fully open, and the end of one step matches the start of the next.
The video is recorded at the size of the surface's viewport, not shrunk to Playwright's 800 px default.
Specs and `drift` run in the surface's `colorScheme`, so the app's `prefers-color-scheme` styles match the mock; after changing it, export again.
With Playwright's JSON reporter (`["json", { outputFile: "test-results/journeys.json" }]`), `journeys results` saves the run to `.journeys/runs/` (git-ignored; `--keep` runs per use case).

`journeys drift` walks each use case on the running app with Playwright and reports what no longer matches: anchors not found, the wrong screen after a step, failed checks.
A missing anchor is reported on the screen current at that point of the step, which a `screen` beat may have changed.
A failed action stops that use case; a failed check does not.
It exits 1 on drift.
It needs the `playwright` package in the project or installed globally; the `test` skill also covers walking a use case with Playwright MCP.
Drift starts each use case from its `start`, as a spec does.
Drift runs are saved as evidence too, recorded at the mock's pace like a spec's; `--no-pace` (or `JOURNEYS_PACE=0`) walks at full speed, and `--no-capture` saves nothing and is never paced.

On a screen with twice the pixel density, Live video is softer than Frames: Playwright records video at one device pixel per CSS pixel.

## The loop

Step by step, with a toy app: [docs/tutorial.md](docs/tutorial.md), or interactively in the explorer: `journeys tutorial`.

1. **Interview.** Notes go to `.journeys/notes/<date>-<subject>.md`; the interview ends with a draft of the model (`interview`, `author`).
2. **Decide.** The Inbox and Coverage list the questions the model asks that no extension answers. Draft an extension, decide it, or close many with a rule.
3. **Mock.** Preview pages render each screen and its states; the Walkthrough plays each scenario (`screens`, `beats`).
   `journeys check` then loads every main step and every reached state headlessly and fails on a page that throws or a tap with no anchor.
4. **Comment.** Readers of the built file comment on a use case or a step; "Copy comments for Claude", then `journeys comments import <file>`.
   Claude reads them with `journeys comments` and replies with `journeys comments reply <id> <text> --status addressed` (`review`).
5. **Build test-first.** Export red specs from the main scenarios, build until they pass, `journeys results` after runs (`implement`).

## Working with Claude

For the product model (`.journeys/project.json` and `.journeys/use-cases/<id>.json`; `journeys init` writes a minimal one), `journeys serve` is where the owner edits and Claude proposes.

- **Start and write by hand.** An empty model opens on **Start your model**: a persona, a goal and a first use case typed as one step per line. **New use case** and **New goal** on the Use cases page add more, and each step in Definition can move up or down, take a step after it, or be deleted. **Add extension** in Definition, and **Write it myself** on an open question (in the Map, Coverage and the Inbox), write an extension: the step, when, its steps and how it ends. A written extension can change where it starts and how it ends, or be deleted. A step's **details** set who acts, its screen, what is entered and which object states it changes; these are what the model reads to ask its questions. A use case can move to another goal or be deleted; a goal nothing serves and a persona with no goal can be deleted. The rest is edited in its lens: **People** holds personas, their roles and actors; a step's **More details** set its screen state, where it leaves the person, the role it needs, the actors and limits it uses, what others see, and a use case it stands for; an extension's form sets how it runs and its condition; screens, objects, object states, conditions, limits and rules each have a delete control, objects take a **New transition**, and Coverage has a **Rules** tab where a rule's text, what it decides and its scope are changed. Surfaces (Screens), product areas (Use cases), a screen's surface, kind, route and preview, a condition's values, and a step's animation beats are edited the same way. An extension can cover a range of steps, start at any step or inside another extension, and continue in another use case. A removal that something still points to is refused, and the message names what points to it.
- **Guide and Project.** **Guide** in the rail is a checklist of how a model grows: twelve steps, ticked from the model, each with a link to where it is done. (The guided tutorial is `journeys tutorial`.) **Project** holds the product's name and description, the running app's settings and the fixtures.
- **Edit directly.** Titles, steps, reasons and decisions save from the explorer, one file per edit. A save whose target changed on disk since the page loaded is refused and shows both values. Every edit goes to History (`.journeys/history.jsonl`) and can be undone there.
- **Ask Claude.** New use cases, extensions, answers to open questions and anything typed into Ask become requests in `.journeys/requests/`. In a Claude Code session, `/journeys:work` (the `work` skill) works the queue: `journeys queue next --wait --pid $PPID` claims the next request and keeps a heartbeat, so the explorer shows that Claude is listening; if that session closes, the request goes back to the queue.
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
`journeys build --theme FILE` puts a theme into the built file; `serve` does not load one yet.
By convention a project keeps its theme at `.journeys/theme.css`.

## Keys

`⌘K` / `Ctrl+K` go to anything · on a use case `1` Definition, `2` Walkthrough, `3` Map · in the Walkthrough `←` `→` steps, `Space` play or pause · in an Ask box `⌘↵` / `Ctrl+↵` sends.

## Layout

```
cli/journeys.mjs           CLI: init, status, validate, coverage, history, draft, queue, serve, check, build, export, results, drift, comments
src/product/               the product model: load, validate, derive (scenarios, candidates, coverage), edits, drafts, queue, serve's API
src/app/                   the explorer (Preact + htm, vendored in src/vendor/): one file per lens
src/model.js               the flat document legacy.js turns each main scenario into, for export, drift, check and results
src/beats.js               beat timeline (no DOM)
src/e2e.js                 main scenario -> test plan and Playwright spec (no DOM)
src/drift.js               walk the main scenarios on the running app with Playwright (Node)
src/check.js               load every preview with Playwright: errors, tap anchors, screenshots (Node)
src/runs.js                test runs and evidence in runs/: Playwright report ingest (Node)
src/comments.js            review comment changes (no DOM)
src/review.js              review/comments.json (Node)
src/tokens.css             theme tokens (override these)
src/screen-client.js       helper for preview pages
index.html                 the explorer's page (serve and build)
schema/                    JSON Schemas: project.schema.json (project.json) and use-case.schema.json (use-cases/<id>.json)
examples/todo/             sample project: .journeys/ (the product model), app/ (a small real app) and screens/ (previews that draw the app's views)
skills/                    plugin skills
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
