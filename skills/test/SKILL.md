---
name: test
description: Turn Journeys into Playwright end-to-end tests and check the running app for drift - step checks, screen routes, anchor names, `journeys export --playwright`, `journeys drift`, Playwright MCP. Use when a journey needs an E2E test, when asked whether the app still matches its journeys, or when status shows journeys with no test.
argument-hint: "[journey id] [--url http://localhost:3000]"
---

# Journeys as tests

A journey already says who does what on which screen. Add what must be true after each step, and it is most of an end-to-end test.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (below: `$J`). Node 18+.

## 1. Connect journeys to the app

In `.journeys/project.json`:

```json
"app": { "url": "http://localhost:3000", "anchorAttr": "data-testid" },
"screens": {
  "Today":     { "status": "built", "surface": "phone", "route": "/today" },
  "Task detail": { "status": "built", "surface": "phone", "route": "/tasks/:id" }
}
```

- `route`: the screen's path in the real app. `:name` matches one segment, `*` anything. The first on-screen step opens its route; later steps check the URL when the screen changes.
- A journey whose first screen has a `:name` in its route needs the value in the journey's `start`: `"start": { "params": { "id": "burning" } }`. `validate` warns when it is missing. Do not rewrite the journey to start on another screen just to reach it.
- `anchorAttr`: the attribute that names elements in the app. Default `data-je-anchor` (what previews use). With `data-testid`, specs use `page.getByTestId`.
- Anchor names in `tap` beats and checks must exist in the app under that attribute. Read the app's code to find them; add the attribute to the app, or rename the anchors in the journey, and say which you did.

## 2. Give each journey its own data

Each test starts with a fresh browser. A journey that needs data (a book to open) says so in `start`, so that no two journeys compete for one shared seed:

```json
"start": { "seed": "reading-02" }
"start": { "storage": { "books": [{ "id": "burning", "title": "Burning Chrome" }] } }
```

- `seed`: a named data set. The spec opens the first screen with `?seed=reading-02` (`app.seedParam` renames the parameter). The app's dev mode must read it and load that data: build that into the app once, and add a data set per journey that needs one.
- `storage`: `localStorage` entries written before the app loads. Use it when the app keeps its data there; it needs nothing from the app.
- Prefer `seed` when several journeys share a starting state or the data is large; `storage` when the state is small and reads well in the journey file.
- Do not change which book, task or list a journey is about to fit another journey's data. Give it its own start.

## 3. Add checks to steps

`checks` on a step: what must be true after it. One verb per check.

| Check | Means |
|---|---|
| `{ "visible": "Book the dentist" }` | text visible |
| `{ "visible": "Inbox", "in": "row:new" }` | text visible inside an anchor |
| `{ "hidden": "Add task" }` | text not visible (`in` works too) |
| `{ "anchor": "row:new" }` | the anchored element is visible |
| `{ "url": "/today" }` | the URL matches the route |
| `{ "note": "The count went up by one." }` | write by hand; exported as a TODO |

Rules:
- Check the step's outcome, not its setup. One to three checks per step.
- Prefer `visible ... in` an anchor over bare text when the text could appear twice.
- State the user can't see (a database row, an email sent) is a `note`.
- Beats map to actions: `tap` (anchor) clicks, `tap` (x, y) clicks a point, `type` types into the focused field, `screen` checks the URL against that screen's `route` (a missing screen stops the step there). Other beats are visual only. If typing needs a field focused first, add a `tap` on its anchor before the `type` beat; `validate` warns when a `type` beat changes field with no `tap` before it.

## 4. Export specs

```bash
$J export --playwright                 # every journey -> e2e/journeys/<id>.spec.ts
$J export --playwright --journey j-tasks-01 -o tests/e2e
$J status                              # "Tests: n of m", lists journeys with no test
```

- One `test` per journey, one `test.step` per step. Steps on missing screens throw, so the test is red until the screen exists (test-first; see the `implement` skill). `--fixme` exports wanted journeys and journeys with gaps as `test.fixme` instead.
- Specs run at the mock's pace: export writes each tap's and each step's time from the beats, so the video of a step lasts as long as the step in the walkthrough. After changing a journey's beats, export it again. `JOURNEYS_PACE=0 npx playwright test` runs without the waits; use it while building, not for the run you record for review.
- Specs record evidence: a screenshot at each step start, after each action and at each step end (with CSS animations at their end state), where and when each tap landed, and a video at the viewport's size. Specs run in the surface's `colorScheme` (light unless `project.json` says dark), the same one the mock is shown in. Do not add waits, tap markers, screenshot options, a video size or a color scheme by hand: export writes them. `$J results` reads the Playwright JSON report into `.journeys/runs/`; the explorer shows it under Live, and `status` shows passing, failing or stale per journey.
- Export sets the journey's `test` path (relative to the journeys folder) unless `--no-link`. A journey with `test` set exports to that path.
- Existing spec files are kept; `--force` overwrites. After export, specs belong to the app: edit them, then keep the journey's checks in step with real changes.
- Specs use relative `page.goto` routes: the project's `playwright.config` needs `use.baseURL`.

## 5. Check for drift

With the app running:

```bash
$J drift                       # uses app.url
$J drift --url http://localhost:3000 --journey j-tasks-01,j-tasks-02
$J drift --json                # machine-readable
```

It walks each journey in Chromium and saves the run as evidence (`--no-capture` to skip), at the mock's pace (`--no-pace` for full speed): sets up the journey's `start`, opens the first screen, clicks and types the beats, checks the URL on screen changes, and runs the checks. It reports, per journey, `ok`, `DRIFT` with the step and reason, and "Anchors not found, by screen". A failed action stops that journey (later steps "not reached"); a failed check is reported and the walk goes on. A missing screen ends the walk without counting as drift. Wanted journeys are skipped unless `--wanted`. Exit code 1 on drift.

It needs the `playwright` package in the project (`npm i -D playwright && npx playwright install chromium`) or installed globally.

A missing anchor is reported on the screen current at that point of the step: after a `screen` beat, that is the new screen.

`drift` walks the real app. To check the mock previews instead (every step's state renders, every tap has its anchor), run `$J check`; see the `beats` skill.

**Without the package, or to dig into one failure,** walk the journey with Playwright MCP: `browser_navigate` to the first route, `browser_snapshot` to read the page, `browser_click` / `browser_type` per beat, and compare the snapshot with each step's checks. Report the same way: step, expected, found. Use the snapshot to suggest the right anchor or check text.

## Report

Say which journeys drifted and why, in one line each. For each drift, propose one fix: change the app (missing anchor attribute, broken route) or change the journey (renamed screen, new wording). Do not change either without asking.
