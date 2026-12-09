---
name: implement
description: Build or change the app test-first from its journeys - export red Playwright specs, implement until journeys pass, record runs as live evidence for the explorer. Use when the user approves a batch of journeys and asks to build it, says "implement these journeys", or asks which journeys still fail.
argument-hint: "[journey id,...]"
---

# Build the app from journeys (TDD)

Journeys are the spec. Each journey becomes one Playwright test. Tests start red and go green as you build. Each run is saved as evidence: screenshots per beat and a video, which the explorer shows under Live.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (below: `$J`).

## 1. Make the journeys testable

Use the `test` skill: `app.url`, a `route` per screen, anchor names, and 1-3 `checks` per step. Do this for the journeys in the batch (`$J batch` lists them) before writing app code.

## 2. Export red specs

```bash
$J export --playwright --journey j-tasks-03,j-tasks-04
```

Steps on missing screens throw, so a new journey fails until its screens exist. That is the point: do not use `--fixme` for journeys you are about to build. Existing specs are kept; when a journey changed in this batch, re-export it with `--force` only if its spec has no hand edits, otherwise update the spec by hand to match.

The project needs a Playwright config with the JSON reporter, so runs can be recorded:

```ts
// playwright.config.ts
export default {
  use: { baseURL: "http://localhost:3000", actionTimeout: 5000 },   // a missing anchor fails in 5 s, not 30
  reporter: [["list"], ["json", { outputFile: "test-results/journeys.json" }]],
};
```

## 3. Red, green, record

Loop per journey, smallest first:

```bash
npx playwright test e2e/journeys/j-tasks-03.spec.ts   # see it fail for the right reason
# build the screen, route, anchors and behavior the failing step needs
npx playwright test e2e/journeys/j-tasks-03.spec.ts   # until it passes
$J results                                            # record the run in .journeys/runs/
$J status                                             # passing / failing k of n / stale per journey
```

Rules:
- Fix the app, not the test. Change a spec or a journey's checks only when the journey itself was wrong, and say so.
- Each test starts with a fresh browser: no stored data. A journey that needs data (a book to open) names it in its `start` (a `seed` the app's dev mode loads, or `storage`; see the `test` skill) or has an earlier step that creates it. One journey's data must not constrain another's.
- While building, run with `JOURNEYS_PACE=0` to skip the pacing waits. Run without it before `$J results` for a run the reviewer will watch: an unpaced video is too fast to follow, and Live then opens on Frames.
- When you build a screen that was `missing`, set it to `"status": "built"` (and give it a `route`), then re-export that journey with `--force`: its steps were exported as throws. Keep any hand edits.
- When a wanted journey passes, set its `"status": "exists"`.
- Run `$J results` after every full run you want the reviewer to see. `status` marks a journey stale when its steps changed since the last run.
- When all batch journeys pass, run the whole suite once, then `$J results`.

## 4. Hand back for review

Tell the user which journeys pass, which fail and at which step. They review in the explorer (`$J serve`): Live shows what the tests saw, step by step, and Mock shows the proposal. Comments they leave come back through the `review` skill. Do not merge or deploy until they approve.
