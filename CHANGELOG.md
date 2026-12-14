# Changelog

## Unreleased

### Simpler questions

- **Object questions no longer share keys.** A move ("while the list is archived, it may become deleted") is `object:list:archived>deleted`; a start state ("it may already be archived") stays `object:list:archived`. Before, eight kinds of object question all used `object:<type>:<state>`: the first one found hid the rest, and one decision closed all of them. Models now show the questions that were hidden (the todo example has 121 questions, up from 104; open goes from 22 to 23).
- **`journeys migrate`** rewrites older keys in decisions, extension answers, requests and drafts, and writes the answers below, so every question keeps its status. Run it once on an existing model.
- A rule that names a state (`object:task:done`) decides every move into it too.
- **An extension answers only what it says.** It counts as answering a question when its `answers` lists the key (or `on`, or `start`). What its first step shows (the state it ends in, the screen state) used to count silently; now it is a suggestion beside the extension on the Map ("Does 2a answer …?" Yes / No). `journeys migrate` writes the keys that used to count into `answers`, so statuses stay the same. The explorer and the scripted Claude already write `answers` when an extension comes from a question.
- **One name per idea.** The explorer and docs say *open question* (never *branch* or *candidate*) and *extension* for what else can happen at a step. Coverage's search keyword is `question:` (`candidate:` still works). The Map's lanes are grouped *At step N*. The Use cases page counts the same open questions as the rail. The README has a glossary.
- **Screens has two views.** *States* is the model: each screen's states and how many a scenario reaches. *Previews* is the drawing: which screens have a preview page (*Has preview* / *No preview*, no longer *Built* / *Missing*), ranked to draw next. A state bound to an object state or condition links to it (*List: Archived*). On a screen's page, preview page, route and anchors move to their own *Preview and tests* card. The rail's Screens count is the number of screens.
- **Less left over.** The eight schema parts that `project.schema.json` and `use-case.schema.json` both copied now live once in `schema/common.schema.json`. A step's limits are `limits`, no longer strings mixed into `checks` (which holds only test checks). The old aliases are gone: an extension's `candidates` / `candidate` (use `answers`) and `confirmed` (use `reviewed`). `journeys migrate` rewrites all three.
- Object questions carry their facts (`gen`, `type`, `from`, `to`, `causes`) in `coverage --json` and the explorer, so the question card can say them in words without parsing the text.

### Interactive tutorial

- **`journeys tutorial`** opens the explorer on a sandbox with a **coach panel**: 59 steps in four chapters, written to the writing-tutorials rules. It is one job, planning a todo app: *Sketch it* reaches the first question the model asks within 5 minutes; *Grow the model* adds inputs, objects and conditions, each with a prediction before the model asks; *Work with Claude* drafts, accepts, rejects and undoes on the learner's own model; *At scale* moves to the full todo example and ends on a task with no outline and no values. Every open question shows as a question card: the situation in one sentence, where it is, why the model asks, and one click to the Map.
- Help fades: chapter 1's steps give every value to type; later exercises give the goal, with the values behind **Show the values**; the final task gives neither. Each step outlines the control to use; when that control is on another page, the outline is on the way there first. Controls that only show on hover always show in the tutorial. While a step is open, every other control is off (dimmed, and clicks and shortcut keys are stopped); **Hide** turns them back on. **Next** unlocks only when the model shows the step done, with the exact text asked for; nothing moves on by itself. Each step has a start state and an end state: the server keeps a snapshot of the sandbox when a step starts. **Do this step for me** resets the step, then goes to the end state with the same clicks and typing, **Reset this step** goes back to the start, **Back** opens the previous step done, and the chapter menu opens a step at its start (steps not visited yet are replayed first). *Predict* steps ask what will happen before a reveal; quizzes explain each wrong answer. A click on a locked control says which step is open.
- **Scripted Claude.** A worker in the tutorial server works the request queue like a Claude session (heartbeat, claim, answer): canned drafts and a question for the todo example, generated drafts for any other open question, new use cases from a short description, and replies. No Claude Code session or network is needed.
- Progress is kept in the sandbox (`--dir`, default in the temp folder); `--fresh` starts over. Each chapter can load its own starting point.
- A browser test plays the whole tutorial with **Do this step for me**, so a change to the explorer that breaks a step fails the tests. Another checks the lock and the exact-text rule.

### The product model (breaking)

The model is no longer a flat list of journeys. It is a product model: `.journeys/project.json` and one file per use case in `.journeys/use-cases/`.
There is no migration from the old format; a folder in the old format is told to run `journeys init`.
The design is in `docs/superpowers/specs/2026-12-09-product-model-design.md`.

- **Use cases and extensions.** A use case has a main scenario and extensions: what else can happen at a step, and how it ends (`rejoin`, an `outcome`, or `continues` in another use case).
- **Goals, personas and actors.** Use cases group under goals; actors cover outside systems, timers and agents.
- **Screens with states, objects with lifecycles, conditions, rules and limits** in `project.json`.
- **Open questions.** From the main scenario the model derives the questions it asks. An extension, a decision or a rule answers one; the rest are open. `journeys status` and `journeys coverage` list them.
- **Layers.** A model starts as a sketch (actions only). Screens, people and systems, objects, then conditions and rules each turn on more questions.
- **New explorer** (Preact, vendored): Inbox, Coverage, History, Use cases, Screens, Objects and Conditions; a use case has Definition, Walkthrough and Map tabs. Fields save in place, with Undo.
- **Drafts and the request queue.** Claude changes the model only through drafts in `.journeys/drafts/`, which the owner accepts by group or rejects with a reason. Requests from the explorer go to a Claude Code session running `/journeys:work`.
- **New commands:** `status`, `coverage`, `history`, `draft check`, `queue`.
- **Removed:** the git batch (New, Changed and Removed markers, Before | After, `build --compare`). Review comments stay.
- `export`, `drift`, `check` and `results` run on each use case's main scenario.
- **Skills** rewritten for the product model; new `work` skill.
- **Examples:** a graphing calculator (`examples/calculator`), a todo app with shared lists (`examples/todo`) and Journeys itself (`.journeys/` at the repo root).

### Authoring by hand

- An empty model opens on **Start your model** in the explorer: one form makes the persona, the goal and the first use case.
- **New use case** writes a sketch from a title and one step per line; asking Claude is still offered beside it. **New goal** adds a goal and, if needed, its persona.
- In Definition, each step of the main scenario and of an extension can move up or down, take a new step after it, or be deleted. A step that an extension starts at or rejoins is not deleted, and the message names the extension.
- **Add extension** in Definition writes an extension by hand: the step it starts at, when, its steps and how it ends. **Write it myself** on an open branch in the Map opens the same form, starting from the question, and the saved extension answers that branch.
- A step's **details** set who acts, its screen, what is entered and the object states it changes. Each saves as it is set.
- A written extension can change the step it starts at and how it ends, and can be deleted.
- **Write it myself** is also on open questions in Coverage and on a use case's open branches in the Inbox, where the form asks which question.
- A use case can move to another goal, and can be deleted from Definition (the button asks once more). A goal nothing serves has **Delete goal**; personas that hold no goal are listed on the Use cases page with **Delete persona**. A removal that something still points to is refused, and the message names it.
- History says "Created the use case" and "Deleted the use case", with its title.
- A new **People** lens lists personas with their roles, and actors with their kind; each can be added, renamed and deleted.
- A step's **More details** set its screen state, the screen it leaves the person on, the role it needs, the actors it depends on, the limits it checks, what other people see, and a use case it stands for.
- An extension's form also sets how it runs (replace, after, alter) and the condition it is under.
- Screens, objects, object states, conditions, limits and rules can be deleted in the explorer. An object takes a **New transition** by hand. Conditions lists **Limits**; Coverage has a **Rules** tab.
- **Surfaces** (name, size, light or dark) are edited at the bottom of Screens; a screen's page has **Settings** for its surface, kind, route and preview.
- **Product areas** are edited at the bottom of Use cases; a use case's area is changed in its Definition.
- In the Rules tab, a rule's `decides` and its scope are changed. A condition's values are typed with commas.
- An extension's form covers a range of steps, any step, a step inside another extension, and "continues in another use case".
- A step's **Animation** lists its beats: add, reorder and delete.
- **Guide** (in the rail): an in-app tutorial. Twelve steps in the order a model usually grows, each ticked from the model itself, with a link to where the next one is done.
- **Project** (in the rail): the product's name, description and subject, the running app's address, anchor attribute and seed parameter, and the fixtures as JSON.
- A use case's Definition sets its level (use case or sub-function), status and status note, how often it happens, its evidence, more than one trigger, and **Starts from**: each object's state, the conditions already true, and the seed.
- A screen's Settings also set the role it needs, whether it is another product's page, and its anchors.
- `validate` reports a surface or a product area that is named but not declared.
- `validate` reports a step that ends on, or a view that shows, an undeclared screen, and an extension or screen state under an undeclared condition.
- `validate` reports a goal that names an unknown persona.
- On a served page, the Screens, Objects and Conditions lenses stay in the rail while empty and say "add". The built file still hides empty lenses.
- `validate` prints "1 use case", not "1 use cases".

### Safety

- `serve` refuses a draft or request id that is not a plain name. Before, rejecting a draft with the id `../..` removed the project folder.
- `serve` answers only requests addressed to `localhost`, an IP address or a `.local` name, so a web page on another site cannot reach it by pointing its own name at this machine.
- `validate`, `status` and `coverage` report a wrongly-typed model file (for example `"steps": "no"`) as an error that names the file, where before they stopped with a stack trace.

## Before the product model

The entries below describe the old journey format. They are kept as history.

### Schema and validation

- A journey's `trigger` can be a list of `{ "text", "frequency", "evidence" }` items, so one path through the product with several reasons to start it is one journey; a plain string still works.
- With a trigger list where every trigger has a frequency, the journey's frequency is the total of its triggers and a journey-level `frequency` is no longer required (one that is still given is ignored, with a warning).
- `frequency` accepts a numeric `rate`, `{ "per": "day" | "week" | "month" | "year", "times": n }`, beside or instead of `cadence`, so "every other month" no longer has to be filed under `rarely`; screens to build are ranked by the rate when there is one.
- A step can carry `response`: the app's reply to the user's action, in one sentence, in place of a separate `system` step.
- New beat `{ "screen": "<Screen name>" }` changes the screen inside a step, so "tap Save, the sheet closes, the list shows the book" is one step; add `"state": { ... }` to the beat to start the new screen from that state, or leave it out to keep the state so far.
- Screens reached through a `screen` beat count everywhere a step's own screen does: gaps, walkable, "screens to build", "not used by any step", and tap anchors are checked against the screen current at that beat.
- `project.json` accepts an optional `fixtures` object for sample data shared by every screen; previews receive it with every step.
- `validate` warns when two journeys walk the same path (same screens, tap targets, typed fields and screen changes, whatever the sample text); journeys with no screen or no tap, type or screen beat are not compared.
- `validate` warns on a step that could probably merge into the one before: a `system` step answering a user's step on the screen it ended on, or two steps in a row by the same actor on the same screen.
- `validate` warns on a step whose beats are only holds.
- `validate` warns on `"surface": null` for a step whose actor is not `system`: something the user does away from the product is not a step.
- The todo example follows the new step model: 8 journeys in 16 steps instead of 23, with a trigger list, rates, `response`, `screen` beats and `fixtures`, and no step ends on a hold.
- Fixed: `npm run example` and `npm run validate` pointed at a file that no longer exists.
- A journey can carry `start`, the state of the real app before its first step: `params` (values for the first screen's route, so a journey can start on `/books/:id`), `seed` (a named data set the app's dev mode loads, passed as `?seed=<name>`; `app.seedParam` renames the parameter) and `storage` (`localStorage` entries written before the app loads). Each journey can now have its own test data instead of sharing one seed.
- `validate` warns when a journey's first screen has a route parameter with no value in `start.params`, and when `start.params` names a parameter the route does not have.
- `validate` warns on a `type` beat into a different field from the last `type` beat with no `tap` between them: the mock fills the field, but a test types into whatever has focus.
- A surface with a viewport can set `"colorScheme": "light" | "dark"` (default light): the scheme its screens are shown in and tested in. `validate` rejects any other value.

### Skills

- `author` and `interview` define a journey as a distinct path through the product, not a distinct motive; journeys that differ only in their trigger are written as one journey with a trigger list.
- `author` has a new step rule: a step is either "the user acts and the app responds" or "the app gives feedback the user did not trigger"; write the fewest steps that tell the story, and merge any step that could join its neighbour without losing anything worth reviewing (worked example: saving a book goes from six steps to two).
- `author`: something the user does away from every surface is not a step; it goes in the trigger, or leads the next step's action ("Back from the bookstore, open the app…"), or in a note.
- `author`: the initial journeys are committed to the default branch; branches start with the second batch.
- `author` and `interview`: when the subject gives a number that fits no cadence, record it as a `rate`.
- `interview` pass 2 merges journeys whose steps match except for sample data, keeping every trigger and quote; the notes still keep them apart.
- `interview`: one question per message stays the rule while interviewing, but confirming proposals can be a single multi-select question.
- `interview`, `setup` and `screens`: sample data goes in `fixtures` in `project.json`; `screens` has a new section on rendering from fixtures and keeping each step's `state` a small patch over them.
- `beats`: "hold, act, hold" is replaced by "start with a short hold, do not end with one"; journey play adds the pause between steps.
- `beats` documents the `screen` beat and when to use it instead of starting a new step.
- `screens` recommends one page per surface registered under a single `preview` URL and switching on `message.screen`, instead of `?screen=` per screen, which reloads the page on every screen change; it also says to draw nothing before the first message and to let render errors throw.
- `beats`: the Check section says to run `journeys check` after every change to beats or previews and before review, in place of "check taps by playing them"; playing stays, for feel.
- `screens`: the Check section says to run `journeys check` after building or changing a preview, and that previews do not run over `file://`.
- `validate` also runs `journeys check` when the project has previews and Playwright, and reports its failures; `test` points from `drift` (the real app) to `check` (the mocks).
- `test` has a new section on giving each journey its own data through `start`, says to use `start.params` instead of rewriting a journey to begin on another screen, and says not to hand-edit waits, tap markers, screenshot options or video size into specs.
- `implement` says to run with `JOURNEYS_PACE=0` while building and at the mock's pace for the run recorded for review.
- `screens` has a new first section, "Build the mock from the app's code", and makes it the default: screens written as functions that render from data, sample data kept in the app as its dev seed and shared by previews and tests, `state` written as facts about the data with motion-only keys as the preview's own layer, and the app's modules imported through `/data/`. A hand-built HTML mock stays an option for early exploration, named as throwaway, with its cost stated.
- `setup` has a new step: decide how screens will be mocked before the first one is made; it also documents a surface's `colorScheme`.
- `beats`: to change screen and keep the data, follow a `screen` beat that has no `state` with a `state` beat, instead of repeating the data in the `screen` beat's `state`.
- `screens` documents `start` in the step message, and `chrome.theme` as the surface's color scheme rather than the explorer's theme.

### Explorer

- Definition shows every trigger of a trigger list with its own frequency and quote, and the journey's total frequency; the journey list and filter use the same.
- A rate shows in words wherever frequency appears ("Every other month", "3 × a week", "About 1.4 × a day" for a total).
- A step's `response` shows after its action in the step list, the Definition view and the step detail.
- Playback follows `screen` beats: the preview changes to the new screen mid-step (or shows its gap card), and steps list the screens they move on to.
- The `journeys:step` message and the `#je=` hash carry `fixtures`, and `screen` is the screen current at that moment rather than always the step's own.
- Fixed: "Journeys" in the breadcrumb kept the group filter, so the list it opened was still filtered. It and the project name now show every journey: they clear the group, the search text, Gaps only and Batch only. `Esc` still returns to the list as you left it.
- The list's breadcrumb shows the selected group as a crumb (Todo › Journeys › Tasks).
- Fixed: Play journey left a dead pause at every step boundary. The pause between steps is now 300 ms, once (it was 700 ms on top of the holds around it), and is skipped when the step already ends on a hold; steps without beats stay up 1.5 s (2 s for a missing-screen card) instead of 1.6 s and 2.6 s.
- Fixed: a screen change no longer blanks or flashes the preview. Screens that share one `preview` URL keep one document for the whole journey, across step boundaries and `screen` beats; when the next screen is a different page, the old one stays on show until the new one has rendered, and playback waits for it.
- The todo example's phone screens are one page under one `preview` URL that switches on `message.screen`, instead of `?screen=` per screen.
- Fixed: a preview whose render code threw looked like a plausible but stale screen, and was logged as "bad state in hash". `screen-client.js` now reports render errors as render errors (`console.error` and a `{ type: "journeys:error", message }` message), on first load and on every later step, and the explorer shows the error over the preview until a render succeeds.
- A journey opens on Walkthrough as soon as one of its steps is on a built screen, and on Definition before that; choosing a view, or a link that names one, still wins. `#/<id>` now opens the default view and `#/<id>/def` the Definition.
- Walkthrough has a collapsible panel above the step list with the journey's triggers (each with its frequency and quote), outcome, frequency and evidence; it replaces the field list at the bottom of the step detail, and stays collapsed or open for the browser session.
- In the walkthrough step list a step's `response` is on its own line under the action.
- Fixed: a step's review callout (`highlight`) stayed over every screen of a step that changes screen; it now shows only on the step's own screen.
- Live video shows the taps: the same marker as Frames and the mock, drawn over the video where and when the test tapped. Runs recorded before this have no tap times and play without markers.
- The Frames | Video switch is in the top bar beside Mock | Live (it was in the right panel under Comments), and `V` toggles it. It shows whenever the journey's run has a video; a step with no place in the video stays on Frames. Below 1200 px wide, Previous and Next leave the bar while the switch is there (`[` and `]` still work).
- Live opens on Video when the run was recorded at the mock's pace, and on Frames otherwise; a choice you make is kept.
- A journey's `start` shows as **Starts from** in the "Why this journey" panel and the Definition.
- The bar has two rows. The top row is global: the breadcrumb on the left, a search button and the theme button on the right. The second row is the page's own: the filters on the list, the switches on a journey.
- The **Open ⌘K** button is now a magnifying-glass button the size of the theme button; `⌘K` / `Ctrl+K` still opens the same search.
- A journey's switches no longer move when one is used. They sit left to right in a fixed order (Definition | Walkthrough, surface, Mock | Live, Frames | Video, Before | After), with Previous and Next at the right end; a switch that does not apply at the moment is greyed out in place instead of removed. Previous and Next no longer leave the bar below 1200 px.
- The list's filters moved from the top of the list into the bar's second row.
- The line between the bar's two rows is gone, and the bar, buttons and panel padding are tighter: the bar is 79 px tall (it was 97), so at 1440 × 900 a 390 × 844 phone is drawn at 315 × 681.
- Each control shows its own key, and the list of keys at the bottom of the right panel is gone: `1` and `2` on Definition and Walkthrough, `S`, `L`, `V` and `B` after their switches, `[` and `]` on Previous and Next, `←` and `→` on the step buttons, `Space` on Play, `J` on Play journey, `C` on Comment, `,` and `.` on the Beats heading. `⌘K` and `Esc` are in the tooltips of the search button and the Journeys crumb.
- **Copy ref** is a copy icon beside the reference; it shows a tick when the reference has been copied, and its tooltip carries the hint that sat under it.
- Mock | Live shows only on a journey that has a run, where it used to show on every journey once any had one; `L` follows.
- Definition remembers the surface the walkthrough was on, and shows it in the greyed surface switch.
- The second row costs the stage 22 px of height: at 1440 × 900 a 390 × 844 phone is drawn at 315 × 681, where it was 318 × 688.
- Between 1000 px wide and the point where a journey's switches fit, the second row scrolls sideways instead of wrapping; below 1000 px it wraps.
- Fixed: the device on the stage changed size between Mock and Live and at a screen beat (327 × 708 against 318 × 688 at 1440 × 900), because it was measured before the player bar below it had its height. The caption and the player bar now keep a fixed height, and the device's size depends only on the window and the surface.
- Changed: the mock no longer follows the explorer's theme. Previews are shown in their surface's `colorScheme`, the one the tests record in, so the same step is not dark in Mock and light in Live; the theme button changes the explorer around the device only.
- `screen-client.js` applies the color scheme to the preview page before each render (`color-scheme`, and the page's own `prefers-color-scheme` rules), so a mock that uses the app's stylesheet needs no theme code.
- The `journeys:step` message and the `#je=` hash carry the journey's `start`, so a mock can begin from the same named data as the test.
- The list is one table: a row per journey under a heading per group, with columns for id, title, status, frequency, surfaces, screens, tests, comments and batch. Rows are 32 px tall (they were 53), so about 22 journeys fit at 1440 × 900 where 14 did.
- The side panel is gone. Its numbers are the counts on the filter buttons (Exists, Wanted, Gaps, Walkable, Passing, Failing, No test); "journeys" is the count beside the filter field, and "gap steps" is in the tooltip of **Gaps**.
- **Screens to build** is a second table under the journeys instead of a list in the side panel.
- The batch no longer has its own section that repeats its journeys: each is an ordinary row marked New, Changed or Removed in the table's last column, and the tooltip of Changed says what changed. A removed journey is listed in the group it had.
- The filter field takes keywords beside plain words: `status:exists`, `status:wanted`, `screens:gaps`, `screens:walkable`, `test:passing`, `test:failing`, `test:stale`, `test:none`, `comments:open`, `batch:any`, `batch:new`, `batch:changed`, `batch:removed`, `freq:<daily|weekly|monthly|rarely|unknown>`, `group:<id>`, `surface:<id>`; a `-` in front turns one around.
- The filter buttons sit in a row under the field, each with its count, and each adds its keyword to the field as a chip. **Gaps only** and **Batch only** are now **Gaps** and **Batch**; Stale, Comments and the status and test filters are new.
- Plain words in the filter now each have to match, in any order; before, the whole text had to appear as typed.
- The filter field and buttons stay in place while the table scrolls, at every width; below 1000 px the bar used to scroll away with the page.
- The filter applies on `Enter`, not as you type: each word and keyword becomes a chip in the field, with an × to remove it; `Backspace` in the empty field removes the last chip.
- Every filter keyword is a kind and a value, and the kind names what the value describes (`status:`, `screens:`, `test:`, `comments:`, `batch:`, `freq:`, `group:`, `surface:`).
- A menu under the filter field suggests keywords as you type: the kinds first, then a kind's values with their counts. `Enter` or `Tab` takes a suggestion.
- A keyword the list does not know becomes a chip marked as unknown and filters nothing; it no longer empties the table.
- The list's Frequency column shows one of five values (Daily, Weekly, Monthly, Rarely, Unknown) instead of each journey's own wording, and the Journey column shows the title alone; the rate and the trigger are in tooltips and in Definition.
- On the list, `/` puts the cursor in the filter field, `↑` and `↓` move through the rows (or the menu, while it is open), `Enter` opens the marked row and `Esc` closes the menu, then clears unapplied text.
- The todo example has a small real app (`examples/todo/app/`: views, data and one stylesheet, served by `serve.mjs`), and its two previews draw that app's views instead of a hand-built copy. Its sample data moved from `fixtures` in `project.json` to the app.
- The todo example uses what this release adds: the desk surface is dark (`colorScheme`), screens have routes, "Give a task a due date" starts from `start.params`, and "Clear today's list" from `start.seed`. `journeys drift` passes on the app for every journey that exists today.
- In the todo example, "Get reminded when a task is due" opens the task with a tap on Today instead of starting on the task's screen.
- The README's three recordings are re-recorded on the current interface, and `tools/record-gifs.cjs` drives it.

### CLI

- `status` shows a rate or a trigger total in words in the frequency column.
- `export --playwright` writes each step's `response` and every trigger as comments; it and `drift` treat a `screen` beat as a URL check (or a missing-screen stop) at that point in the step.
- `comments` prints a step's `response` beside its action.
- New command `journeys check [path]`: loads every step's mock preview in a headless browser, the way the explorer does (state in the hash on load, then the state at each beat by `postMessage`, folded by the same code), on every frame the step applies to, and exits 1 when a preview does not load, a page throws or logs a console error or warning, or a tap's anchor is not on the screen current at that beat exactly once; each failure names the journey, step, beat and screen, and a last line gives the totals.
- `check --shots DIR` writes a screenshot of each step's end state, named `<journey>-s<step>-<frame>.png` so they sort in journey and step order; `--journey ID,...` limits the run; `--json` prints the results; `--timeout` is how long to wait for a tap's anchor (default 1000 ms).
- `check` starts and stops its own server on a free local port (previews do not run over `file://`), and needs the `playwright` package, like `drift`; without it, it says how to install it.
- Changed: `serve` listens on `127.0.0.1` only, where it used to listen on every network interface, so the explorer is no longer reachable from other machines by default; `--host 0.0.0.0` restores the old behaviour, and `--host` takes any address.
- `serve` prints the URL it answers on (`http://127.0.0.1:4321/`), with the real port when `--port 0` picks a free one, and says so plainly when the port is taken.
- Every command answers `--help` and `-h` with its own usage and options, and so does `journeys help <command>`; `journeys serve --help` used to print `Not found: --help`.
- `serve` no longer prints `batch: main vs main` on the base branch: it names a batch only on a branch, and on the base branch with nothing changed the explorer is given no batch.
- Fixed: `drift` reported an anchor missed after a `screen` beat as "not found on" the screen the step started on; it now names the screen current at that beat, in the message and in "Anchors not found, by screen".
- `drift` and `check` find the `playwright` package in the project being checked as well as in the current folder, so they work when run from elsewhere with a path.
- Exported specs run at the mock's pace: each tap, each typed character and each step's end waits for its time in the step's beats, so the recording of a step lasts as long as the step in the walkthrough (in reading-list, steps recorded at 0.3 s to 0.7 s against 2.4 s in the mock). `JOURNEYS_PACE=0` runs without the waits. The times are written at export, so re-export after changing beats.
- `drift` records at the mock's pace too when it saves a run; `--no-pace` or `JOURNEYS_PACE=0` walks at full speed, and `--no-capture` is never paced.
- Fixed: Live Frames jumped at step boundaries when a screenshot caught a CSS animation partway (a sheet half up at the end of one step, fully up at the start of the next). Specs and `drift` take screenshots with animations at their end state. A transient highlight that fades is gone from the screenshot; the video still shows it.
- Fixed: Live video was softer than Frames, because Playwright shrinks a recording to 800 px on its longest side. Specs record video at the surface's viewport size (`drift` already did). Still soft on a screen with twice the pixel density, where Playwright cannot record sharper.
- A step's recorded time in a run now starts when the step has arrived on its screen, not before the page load or URL check, so the first step's video no longer opens on a blank page.
- A tap on a point (`{ "x", "y" }`) is marked in Live like a tap on an anchor.
- Specs and `drift` record when each tap happened, and `results` keeps it in the run (`taps` per step, ms from the start of the video) with whether the run was paced.
- `export --playwright` and `drift` open the first screen from the journey's `start`: route parameters filled, `seed` in the query, `storage` written before the app loads.
- Specs and `drift` run in the surface's `colorScheme` (export writes it into `test.use`), and `check` loads each preview in it; re-export after changing it.
