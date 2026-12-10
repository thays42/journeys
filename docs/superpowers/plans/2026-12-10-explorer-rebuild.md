# Explorer rebuild (plan 3 of 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the journey explorer with a Preact explorer for the product model: rail and header, Inbox, Coverage, History, Use cases, Use case (Definition, Walkthrough, Map), Screens, Screen, Objects, Object, Conditions; editing in place and drafts through plan 2's API; a read-only built file; the CLI commands moved to the new model; the todo example rewritten; the old journey code removed.

**Architecture:** `src/app/` holds the new explorer as ES modules loaded straight by the browser. Preact and htm come from one vendored file, `src/vendor/preact-htm.js` (htm's `preact/standalone` build: exports `html`, `render`, `h`, hooks). State lives in one store (`src/app/store.js`) fed by plan 2's `GET /__product__` and `/__events__`; actions POST to plan 2's endpoints. In the built file the store is created from embedded data and every write action is hidden. The beats player and stage are moved out of `src/explorer.js` into `src/app/player.js` as a plain DOM module mounted from a Preact component, not rewritten. Old commands (`export`, `drift`, `check`, `results`) keep their code and read the main scenarios through an adapter that turns the product model into the old journey document.

**Tech Stack:** Node 18+, ES modules, Preact + htm vendored, `node:test`, Playwright (already used by `test/explorer.test.js`; tests skip without it).

**Spec:** `docs/superpowers/specs/2026-12-09-product-model-design.md` (revision 7): "The explorer", "Inbox items", "Editing and the queue", "CLI and skills", "Example and dogfood", "Testing". **Mockups:** `docs/superpowers/mockups/*.dc.html` (open them as HTML; they are the reference for layout and copy; the spec wins where they differ).

**Consumes:** plan 1 (`src/product/index.js`: `derive`, `coverage`; `validate.js`; `load.js`), plan 2 (`src/product/server.js` endpoints and their JSON, `inbox.js`, `drafts.js`, `queue.js`, `workspace.js`). Read plan 2's file and ledger notes for the exact names; use the code, not the plan, where they differ.

## Global Constraints

- Node 18+, no npm dependencies, no build step. The only third-party code is `src/vendor/preact-htm.js` with its two licence files beside it.
- Visual rules from the spec ("Visual rules"): blue `#2F6FDE` dashed with light blue fill is Claude only (drafts, requests, replies, unreviewed); the owner's edit field is a 2 px solid dark border, no tint; red dashed = open; rust = an extension in the spec; amber = stale or stalled; meaning never by colour alone (each state has a word); borders that carry meaning meet 3:1 contrast; animation respects `prefers-reduced-motion`; keys shown on the controls that have them.
- Header and rail stay fixed while the page scrolls; below 900 px the rail stacks above the page.
- Every text field the owner reads in the served explorer has a pencil (keyboard focusable) and says where it saves ("Saves to .journeys/use-cases/uc-lists-01.json").
- Colours and fonts come from `src/tokens.css` variables; new ones are added there.
- Routes are hash routes, so the built file works from `file://`: `#/inbox`, `#/coverage`, `#/history`, `#/use-cases`, `#/uc/<id>/definition|walkthrough|map`, `#/screens`, `#/screen/<name>`, `#/objects`, `#/object/<id>`, `#/conditions`.
- Plain-word copy in the spec's terms. No "journey" in the UI.

## Review Focus

1. **A half-typed field when a change event arrives** (Claude's draft lands while the owner edits a step): the field keeps its text; if its target changed, it shows "Changed since you started" with both values. Test: Task 2, `a live update keeps a half-typed field`.
2. **The event stream drops** (serve stopped): the page shows "Disconnected from serve; read-only until it is back", hides write actions, and recovers when serve returns. Test: Task 2, `disconnect makes the page read-only`.
3. **A product with only layer 0** (no screens, objects, conditions): lenses with nothing in them are hidden, the Walkthrough shows a text walkthrough, the Map still draws. Test: Task 5, `a layer-0 product shows only what it has`.
4. **Large use cases** (the bank fixture: 190 extensions) render the Map and Coverage in under 1 s and lanes collapse. Test: Task 5, `the bank fixture renders`.
5. **The built file** never shows a write action, and loads with no server. Test: Task 8, `the built file is read-only`.

---

### Task 1: Vendor, app shell, store, routing

**Files:**
- Create: `src/vendor/preact-htm.js`, `src/vendor/LICENSE-preact`, `src/vendor/LICENSE-htm` (copy from `/tmp/claude-0/s/790147121819/scratchpad/plan3/`; if missing, `npm pack htm@3` and take `package/preact/standalone.module.js`)
- Create: `docs/superpowers/mockups/` (copied with this plan)
- Create: `src/app/main.js`, `src/app/store.js`, `src/app/router.js`, `src/app/shell.js`, `src/app/ui.js` (shared small components), `src/app/app.css`
- Modify: `index.html` (boot `src/app/main.js`), `cli/journeys.mjs` (product `serve` serves this page instead of plan 2's placeholder; `window.JOURNEYS = { api: "/__product__", events: "/__events__", writable: true }`)
- Test: `test/app.test.js` (Playwright; skip when not installed, as `test/explorer.test.js` does)

**Interfaces:**
- `createStore({ api?, events?, data?, writable }) → store` with `store.state` (`{ data /* GET /__product__ */, connected, writable, error }`), `store.subscribe(fn)`, `store.reload()`, and actions that POST to plan 2's endpoints and return their JSON: `edit(edit)`, `decide(d)`, `decideMany(list)`, `review(r)`, `draft(action, id, opts)`, `undo(historyId)`, `request(action, body)`, `later(key, sig)`, `bringBack(key)`, `seen(body)`. In read-only mode actions throw.
- `useStore()` hook; `useRoute() → { lens, id, tab, params }`; `navigate(hash)`.
- `mount(root, { api, events, data, writable })` in `main.js`.
- Shell: header (breadcrumb `Project › Lens › (goal or group) › item`, project name links to Inbox; "Go to anything" ⌘K palette over use cases, screens, objects, conditions, goals; worker status "Claude listening" / "Claude working on N" / "No Claude session" with `/journeys:work`; theme toggle); rail split **Work** (Inbox, Coverage, History) and **Model** (Use cases, Screens, Objects, Conditions) with the spec's counts; empty lenses hidden.
- `ui.js`: `EditField({ value, file, onSave, multiline })` (pencil, Enter saves, Esc cancels, shows "Saves to …", conflict state with both values and "Use mine" / "Use theirs", warning when a ready draft targets the same path), `Chip`, `StatusWord`, `Button` (variant `claude` = blue outline), `Toast` (with Undo), `Empty`.

- [ ] **Step 1: Write the failing tests** (serve a temp copy of `test/fixtures/stress/parking/.journeys` through plan 2's handler): the page loads with the rail and counts; ⌘K finds a use case and navigates; `#/use-cases` deep link works; **`a live update keeps a half-typed field`**; **`disconnect makes the page read-only`**; rail stays fixed when the page scrolls (its bounding box does not move).
- [ ] **Step 2: Run** `node --test test/app.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** Lenses not built yet render an `Empty` placeholder with their name.
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: explorer shell on vendored Preact (store, routing, rail, header, edit field)`.

### Task 2: Use cases list and Definition

**Files:** Create `src/app/use-cases.js`, `src/app/definition.js`; Test `test/app.test.js`.

**Interfaces:**
- Use cases list: grouped by Persona › Goal (default), Product area, or None; filter field with keywords as the old list had (`status:`, `group:`, `persona:`, `goal:`, `layer:`); columns: use case (title, then id), status, layers (chips Screens, People, Objects, Conditions; a missing one outlined, "not modelled"), extensions, open, screens (walkable or missing count). Sub-functions under their own heading. "New from Claude" marker until opened (kept in `localStorage` by use case id + file hash).
- Definition tab: every field of the use case file with EditField where the spec says the owner edits directly (title, trigger, outcome, step action and response, extension `when`, decision reason); steps numbered (1, 2, 2a, 2a.1 derived); extensions with how they end; decisions with Reopen, Review (unreviewed), and reason editing; "Ask Claude" box (creates a request with `scope.useCase`). Goal title and persona labels edit in place where shown.

- [ ] **Step 1: Write the failing tests:** list groups by goal, switches to Product area; filter `layer:objects`; editing a step's action in Definition writes the use case file (read it from disk) and shows the toast with Undo, Undo restores it; a stale edit shows both values; Ask Claude creates a request file under `requests/`.
- [ ] **Step 2–4:** run (FAIL), implement, run the test and `node --test` (PASS).
- [ ] **Step 5: Commit** `feat: Use cases list and Definition with editing in place`.

### Task 3: Walkthrough and the player

**Files:** Create `src/app/player.js` (moved from `src/explorer.js`: stage layout, preview iframes, `screen-client.js` protocol, beats via `src/beats.js`, tick loop, comments pins), `src/app/walkthrough.js`; Test `test/app.test.js`.

**Interfaces:**
- `createPlayer(el, { steps, screens, baseUrl, extras, surface, onStep }) → { setSteps(steps), go(index), play(), pause(), destroy() }`. Steps are in the old step shape (actor, action, response, surface, screen, `screenState`, beats, highlight); the preview receives `screenState` with each step (spec "Previews and screen states") and its first-message `{ states: [...] }` answer is reported through `onStates(screen, states)`.
- Walkthrough tab: step list, stage, player controls as today; **Scenario** switch (Main, each extension by derived label `2a` and `when`, product-wide `*crash`, draft scenarios in blue dashed with Accept, Revise and Reject); the path's departure and rejoin marked in the step list; viewer switch on steps with `views`; Mock | Live and Frames | Video for the main scenario only; "Why this use case" panel (trigger, outcome, goal). A use case with no screens shows a text walkthrough (steps as cards) and no stage.
- Keyboard: `1` `2` `3` switch tabs; space plays; ← → steps.

- [ ] **Step 1: Write the failing tests:** choosing scenario `2a` shows its steps and marks where it leaves and rejoins; playing advances steps (reduced motion: no animation, steps still advance); the preview iframe receives `screenState`; a draft scenario shows Accept and accepting it calls `/__draft__`; a layer-0 use case shows the text walkthrough.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: Walkthrough with scenario switch; player moved to src/app/player.js`.

### Task 4: Map

**Files:** Create `src/app/map.js`; Test `test/app.test.js`.

**Interfaces:** main steps down the left; each extension a lane beside the step where it starts, listing its steps and its end ("Rejoins step 3", "Ends · failure: Not shared", "Continues in …"); open branches (red dashed, with Decide and Ask Claude) and drafts (blue dashed, with Accept, Revise, Reject) as lanes at their step; position-link suggestions ("Does 3a answer 'Alex never answers'?" Yes / No); lanes collapse (collapsed by default past 3 at one step); extensions at a range, list or `*`, and product-wide extensions in a band above step 1; repeats and backward rejoins drawn as back arrows (CSS, no free-form diagram); an include is one collapsed step linking to the sub-function; steps with `views` list each viewer's screen. Every step and lane is focusable and has a pencil for its text.

- [ ] **Step 1: Write the failing tests:** parking fixture `uc-pay-01` draws one lane per extension at the right step; a collapsed group expands; Yes on a suggestion adds the key to the extension's `answers` in the file; a backward rejoin shows a back arrow label.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: Map with lanes, open branches, drafts and suggestions`.

### Task 5: Inbox, Coverage, History

**Files:** Create `src/app/inbox.js`, `src/app/coverage.js`, `src/app/history.js`; Test `test/app.test.js`.

**Interfaces:**
- Inbox: plan 2's `inbox` items with filter buttons by kind (with counts) plus Later; each row's actions wired to the store (Accept, Accept the rest, Reject, Re-draft, Answer, Decide, Cancel, Retry, Mark read, Show them, Later, Bring back, Mark seen, …). Accept opens a confirmation listing what it writes, the items it closes and the count changes (`/__draft__` `preview`), then a toast with Undo.
- Coverage: branch items, open by default, grouped by use case or by candidate; the four coverage numbers (extensions written, open, dismissed, unpredicted; never a ratio); multi-select → decide together (one reason) or "Make a rule" with a live preview ("closes 9 branches in 4 use cases") before saving it to `project.json`; each decided row has Reopen; keywords `uc:`, `candidate:`, `kind:`, `layer:`, `decision:`, `by:`, `reviewed:`; a second tab **Unpredicted**; layer chips per use case ("objects not modelled").
- History: newest first; each entry says what it changed; Undo where plan 2's `undo` allows; refused undo shows the reason and "Ask Claude to undo it".

- [ ] **Step 1: Write the failing tests:** Inbox shows a grouped `key:` row on a fixture with one key open in 3 use cases and "Decide for all" writes a rule; Later hides a row and the rail count drops; Coverage multi-select decide writes each file; rule preview count matches `derive` after saving; **`the bank fixture renders`** (Coverage and the largest use case's Map in under 1000 ms); **`a layer-0 product shows only what it has`** (a temp product with two use cases of actions only: rail shows Inbox, Coverage, History, Use cases; no Screens, Objects, Conditions).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: Inbox, Coverage and History`.

### Task 6: Screens, Objects, Conditions

**Files:** Create `src/app/screens.js`, `src/app/objects.js`, `src/app/conditions.js`; Test `test/app.test.js`.

**Interfaces:**
- Screens list: missing first, ranked as "screens to build" was in the old explorer (by how many use cases need them, then frequency); counts of states and unreached states. Screen page: states as tiles with the scenarios that reach each; unreached, "not drawn" (from the preview's `{ states }` answer) and draft states marked; an open screen question's tile has Draft an extension (pick the use case), Not applicable, Mark as mode (`ask: false`). Add a state; edit state labels.
- Objects list: states, transitions, uncaused count. Object page: lifecycle as lanes or a list (not a free diagram): each state, its transitions, and for each transition the steps that take it or its cause; uncaused ones marked with their Inbox actions (Propose a use case, Set its cause, Remove). Add states; edit labels.
- Conditions: list with scope (surfaces, concerns, values, everywhere) and asked once or per use case; per condition, the use cases where it is a candidate and their decisions. Add, rename, change scope directly.

- [ ] **Step 1: Write the failing tests:** an unreached state shows "Unreached"; Mark as mode writes `ask: false`; an uncaused transition is marked and Set its cause → timer writes `cause`; changing a condition's scope writes `project.json` and the Coverage counts change.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: Screens, Objects and Conditions lenses`.

### Task 7: The CLI on the new model

**Files:**
- Create: `src/product/legacy.js`
- Modify: `cli/journeys.mjs`, `src/review.js`, `src/comments.js`
- Test: `test/cli.test.js`, `test/product-legacy.test.js`

**Interfaces:**
- `legacyDoc(project, useCases) → doc` in the old journeys document shape (`{ project, screens, journeys }`), one journey per use case = its main scenario (steps with ids, screens, `screenState`, beats, checks, highlight, `start`, `test`), so `planJourney`, `toPlaywrightSpec`, `drift`, `check`, `ingestPlaywright` run unchanged.
- `export --playwright`, `drift`, `results`, `check` run on product folders through `legacyDoc` (main scenario only). `check --shots` loads each reached screen state once.
- Comments: one file `review/comments.json`; a comment anchors to `useCase` and `step` (a step id, main or extension) or none. `comments` CLI (list, reply, resolve, import) works on it; the batch argument is gone.
- Removed: `split`, `join`, `batch`, `build --compare`, `/git/<sha>/` serving, the `batch:` keyword; their tests deleted; HELP updated.

- [ ] **Step 1: Write the failing tests:** `legacyDoc` on the parking fixture gives one journey per use case whose step ids equal the main scenario's; `export --playwright` on a product folder writes specs; `comments` add/list on an extension step id; `journeys split` prints "Unknown command".
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: export, drift, check and comments on the product model; old batch commands removed`.

### Task 8: Built file and removal of the old explorer

**Files:**
- Modify: `cli/journeys.mjs` (`build`), `index.html`
- Delete: `src/explorer.js`, `src/explorer.css`, `src/model.js`, `src/store.js`, `src/git.js` and tests that only cover them (`test/explorer.test.js` content moves to `test/app.test.js` where still meaningful; `test/batch.test.js`, `test/model.test.js`, `test/store.test.js`), after checking nothing else imports them
- Test: `test/app.test.js`, `test/cli.test.js`

**Interfaces:**
- `journeys build [--out file] [--theme css] [--evidence link|embed|none]` on a product folder writes one self-contained HTML: the vendored module, `src/app/*`, `beats.js`, the CSS, and the data (`GET /__product__`'s JSON computed at build time, previews rebased as today) inlined; the store starts with `writable: false`. Bundle by inlining each module as today's `wrap()` does, extended to `import … from "../vendor/preact-htm.js"` and the `src/app/` relative imports (or emit an import map with `data:` URLs; pick one and test it).
- Readers of the built file can add comments, kept in their browser, with "Copy comments for Claude", as today.

- [ ] **Step 1: Write the failing tests:** **`the built file is read-only`** (open it from `file://` in Playwright: Inbox renders, no pencil and no Accept anywhere, a use case's Walkthrough plays); `build` on an old-format folder exits 1 with "Not a product folder: run journeys init"; `node --test` has no test importing a deleted module.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: built file for the product explorer; old explorer and journey model removed`.

### Task 9: The todo example rewritten

**Files:** Replace `examples/todo/.journeys/` with the new model; keep `examples/todo/app` and `examples/todo/screens` (previews); update README examples; Test `test/cli.test.js`.

**Content (spec "Example and dogfood"):** personas Sam (owner role) and Alex; goals "Stay on top of what I've promised people" (Sam) and "Run the household together" (Sam, Alex); seven use cases including Capture a task, Get reminded when a task is due, Share a list with Alex, Archive a finished list; objects List, Task, Person; conditions offline, first run, notifications off; screens with states matching the existing previews; extensions and decisions so that every lens has something: open branches, a decision `not-applicable`, one `elsewhere`, one closed by a rule, one unreviewed (`by: "claude"`), one product-wide extension, one draft in `drafts/` (a ready draft adding an extension), one queued request, an unreached screen state and an uncaused transition. Step ids and `screenState` set so previews show the right state.

- [ ] **Step 1: Write the failing test:** `journeys validate examples/todo` exits 0 with no errors; `journeys coverage examples/todo` lists at least one open branch; the explorer on it shows every lens.
- [ ] **Step 2–4:** run (FAIL), write the example, run (PASS). Walk it in the explorer (Playwright screenshot of each lens at deviceScaleFactor 1) and fix anything that reads wrong.
- [ ] **Step 5: Commit** `feat: todo example in the product model`.
