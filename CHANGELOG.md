# Changelog

## Unreleased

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
- `beats`: the Check section says to run `journeys check` after every change to beats or previews and before review, in place of "check taps by playing them"; playing stays, for feel.
- `validate` also runs `journeys check` when the project has previews and Playwright, and reports its failures; `test` points from `drift` (the real app) to `check` (the mocks).

### Explorer

- Definition shows every trigger of a trigger list with its own frequency and quote, and the journey's total frequency; the journey list and filter use the same.
- A rate shows in words wherever frequency appears ("Every other month", "3 × a week", "About 1.4 × a day" for a total).
- A step's `response` shows after its action in the step list, the Definition view and the step detail.
- Playback follows `screen` beats: the preview changes to the new screen mid-step (or shows its gap card), and steps list the screens they move on to.
- The `journeys:step` message and the `#je=` hash carry `fixtures`, and `screen` is the screen current at that moment rather than always the step's own.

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
