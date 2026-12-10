---
name: implement
description: Build or change the app test-first from its Journeys use cases - export red Playwright specs from main scenarios, implement until they pass, record runs as evidence. Use when the user asks to build or implement use cases, or asks which use cases still fail.
argument-hint: "[use case id,...]"
---

# Build the app from use cases (TDD)

Use cases are the spec. Each use case's main scenario becomes one Playwright test. Tests start red and go green as you build. Each run is saved as evidence in `.journeys/runs/`: screenshots per step and action, and a video.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below).

Extensions are not exported. To test one, it must become part of a main scenario, or be tested by hand.

## 1. Make the use cases testable

Use the `test` skill: `app.url`, a `route` per screen, anchor names, and 1 to 3 `checks` per main step. Do this for the use cases you are about to build, before writing app code. Model changes go in a draft (`author` skill) the owner accepts.

## 2. Export red specs

```bash
journeys export --playwright --use-case uc-tasks-03,uc-tasks-04
```

Steps on screens with no preview throw, so a new use case fails until its screens exist. That is the point: do not use `--fixme` for use cases you are about to build. Existing specs are kept. When a use case changed, re-export it with `--force` only if its spec has no hand edits; otherwise update the spec by hand.

The project needs a Playwright config with the JSON reporter, so runs can be recorded:

```ts
// playwright.config.ts
export default {
  use: { baseURL: "http://localhost:3000", actionTimeout: 5000 },   // a missing anchor fails in 5 s, not 30
  reporter: [["list"], ["json", { outputFile: "test-results/journeys.json" }]],
};
```

## 3. Red, green, record

Loop per use case, smallest first:

```bash
npx playwright test e2e/journeys/uc-tasks-03.spec.ts   # see it fail for the right reason
# build the screen, route, anchors and behaviour the failing step needs
npx playwright test e2e/journeys/uc-tasks-03.spec.ts   # until it passes
journeys results                                        # record the run in .journeys/runs/
```

Rules:
- Fix the app, not the test. Change a spec or a step's checks only when the use case itself was wrong, and say so.
- Each test starts with a fresh browser. A use case that needs data names it in its `start` (`seed` or `storage`; see the `test` skill). One use case's data must not constrain another's.
- While building, run with `JOURNEYS_PACE=0` to skip the pacing waits. Run without it before `journeys results`, for a run the reviewer will watch.
- When you build a screen that was missing (no `preview`), give it a `route` and, in the same draft, a `preview` (or `"status": "built"` if it has no mock). Then re-export its use cases with `--force`: their steps were exported as throws. Keep any hand edits.
- When a wanted use case passes, propose `"status": "exists"` for it in a draft.
- When all the use cases you build pass, run the whole suite once, then `journeys results`.
- `journeys drift` walks the running app against every main scenario; run it before you hand back.

## 4. Hand back for review

Tell the user which use cases pass, which fail and at which step, and which drafts wait in the explorer (`journeys serve`). Comments they leave come back through the `review` skill. Do not merge or deploy until they approve.
