---
name: test
description: Turn Journeys use cases into Playwright end-to-end tests and check the running app for drift - step checks, screen routes, anchor names, `journeys export --playwright`, `journeys drift`, `journeys results`, `journeys check`. Use when a use case needs an E2E test, or when asked whether the app still matches its use cases.
argument-hint: "[use case id] [--url http://localhost:3000]"
---

# Use cases as tests

A use case already says who does what on which screen. Add what must be true after each step, and its main scenario is most of an end-to-end test. Tests cover **main scenarios only**: extensions are not exported or walked.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below). Node 18+.

Changes to `project.json` and `use-cases/*.json` (routes, checks, start data) go in a draft (see the `author` skill), checked with `journeys draft check .journeys/drafts/<id>`, unless the owner asks you to edit directly.

## 1. Connect the model to the app

In `.journeys/project.json`:

```json
"app": { "url": "http://localhost:3000", "anchorAttr": "data-testid" },
"screens": {
  "Today":       { "surface": "phone", "preview": "../screens/app.html", "route": "/" },
  "Task detail": { "surface": "phone", "preview": "../screens/app.html", "route": "/tasks/:id" }
}
```

- `route`: the screen's path in the real app. `:name` matches one segment, `*` anything. The first step opens its route; later steps check the URL when the screen changes.
- A use case whose first screen has `:name` in its route needs the value in its `start`: `"start": { "params": { "id": "burning" } }`. Without it the first route cannot open.
- `anchorAttr`: the attribute that names elements in the app. Default `data-je-anchor` (what previews use). With `data-testid`, specs use `page.getByTestId`.
- Anchor names in `tap` beats and in checks must exist in the app under that attribute. Read the app's code; add the attribute to the app, or rename the anchors in the use case, and say which you did.

## 2. Give each use case its own data

Each test starts with a fresh browser. A use case that needs data says so in `start`:

```json
"start": { "seed": "reading-02" }
"start": { "storage": { "books": [{ "id": "burning", "title": "Burning Chrome" }] } }
```

- `seed`: a named data set. The spec opens the first screen with `?seed=reading-02` (`app.seedParam` renames the parameter). The app's dev mode must load that data set.
- `storage`: `localStorage` entries written before the app loads.
- Do not change which task or list a use case is about to fit another use case's data. Give it its own start.

## 3. Add checks to steps

`checks` on a main step: what must be true after it. One verb per check.

| Check | Means |
|---|---|
| `{ "visible": "Book the dentist" }` | text visible |
| `{ "visible": "Inbox", "in": "row:new" }` | text visible inside an anchor |
| `{ "hidden": "Add task" }` | text not visible (`in` works too) |
| `{ "anchor": "row:new" }` | the anchored element is visible |
| `{ "url": "/today" }` | the URL matches the route |
| `{ "note": "The count went up by one." }` | written by hand; exported as a TODO |

- Check the step's outcome, not its setup. One to three checks per step.
- Prefer `visible … in` an anchor over bare text when the text could appear twice.
- What the user cannot see (a database row, an email sent) is a `note`.
- Beats become actions: `tap` on an anchor clicks it, `tap` on a point clicks there, `type` types into the focused field, `screen` checks the URL against that screen's `route`. Other beats are visual only. Before a `type` into another field, add a `tap` on its anchor.

## 4. Export specs

```bash
journeys export --playwright                                  # every use case -> e2e/journeys/<id>.spec.ts
journeys export --playwright --use-case uc-tasks-01 -o tests/e2e
```

- One `test` per use case, named `<id>: <title>`, one `test.step` per main step ("2. Sam: Save."). Steps on screens with no preview throw, so the test is red until the screen exists. `--fixme` exports wanted use cases and use cases on missing screens as `test.fixme` instead.
- Specs run at the mock's pace: the time of each tap and step comes from the beats. Export again with `--force` after changing beats. `JOURNEYS_PACE=0 npx playwright test` runs without the waits.
- Specs record evidence: screenshots per step and action, where and when each tap landed, and video. Do not add waits, screenshots or a video size by hand.
- Export sets the use case's `test` path unless `--no-link`. A use case with `test` set exports to that path. Existing spec files are kept; `--force` overwrites.
- Specs use relative `page.goto` routes: the project's Playwright config needs `use.baseURL`.

## 5. Record runs

With the JSON reporter writing `test-results/journeys.json`, after a run:

```bash
journeys results            # reads the report into .journeys/runs/
journeys results --report other.json --keep 5
```

A test whose title starts with a use case id is that use case's main scenario. Runs keep the screenshots and video as evidence.

## 6. Check for drift

With the app running:

```bash
journeys drift                                             # uses app.url
journeys drift --url http://localhost:3000 --use-case uc-tasks-01,uc-tasks-02
journeys drift --json
```

It walks each use case's main scenario in Chromium, from its `start`, and saves the run (`--no-capture` to skip; `--no-pace` for full speed). It reports per use case `ok`, or `DRIFT` with the step and the reason, and the anchors not found by screen. A failed action stops that use case; a failed check is reported and the walk goes on. Wanted use cases are skipped unless `--wanted`. Exit code 1 on drift.

It needs the `playwright` package in the project or installed globally.

`drift` walks the real app. To check the mock previews instead, run `journeys check` (see the `beats` skill).

**Without the package, or to dig into one failure,** walk the main scenario with Playwright MCP: `browser_navigate` to the first route, `browser_snapshot`, `browser_click` and `browser_type` per beat, and compare with each step's checks.

## Report

Say which use cases drifted and why, one line each, with the step. For each, propose one fix: change the app (missing anchor attribute, broken route) or change the use case (renamed screen, new wording, as a draft). Do not change either without asking.
