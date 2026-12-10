# Editing, queue and drafts (plan 2 of 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner change the product model safely and let Claude propose changes through a file queue: direct edits with conflict checks and undo, the draft op engine (apply, stale per op, groups, accept the rest, reject, undo), requests to Claude (claim by rename, heartbeat, re-queue cap), Inbox items, `serve` endpoints with live updates, and `journeys queue`, `journeys draft check`, `journeys history`, plus the `work` skill.

**Architecture:** Pure logic in `src/product/` works on an in-memory **file map** (`{ "project.json": obj, "use-cases/uc-x.json": obj }`, keys relative to `.journeys/`). Only `src/product/workspace.js` and `src/product/queue.js` touch the disk. `src/product/server.js` exports one request handler that `cli/journeys.mjs` mounts when the folder is a product folder (Plan 1's `isProductDir`). The page itself (Preact) is plan 3; this plan serves a placeholder page and the JSON API.

**Tech Stack:** Node 18+, ES modules, `node:test`, no npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-product-model-design.md` (revision 7). Read "Files", "Defaults", "Inbox items", "Editing and the queue" (all subsections) before starting.

**Consumes from plan 1:** `loadProduct(dir) → { project, useCases, sources, problems }` (`src/product/load.js`), `isProductDir(dir)`, `derive(project, useCases, { raw }) → { useCases: { [id]: { candidates, unpredicted, scenarios, layers, extensions, stale, … } }, screenQuestions, conditionQuestions, unreached, uncaused, refErrors, warnings }`, `coverage(derived, ucId?)`, `validateProduct(project, useCases) → { errors, warnings }`.

## Global Constraints

- Node 18+, no npm dependencies, no build step.
- Pure functions take and return file maps; they never mutate their inputs (clone with `structuredClone`).
- `serve` writes only on `POST` with `content-type: application/json` and, when sent, an `Origin` equal to `http://<host header>` (as `/__review__` does today). Any other write is `403`.
- File writes are atomic: write `<file>.tmp-<pid>` then `rename`.
- Paths in ops address array elements by id (`@<id>`), never by position, except `-` for append. Object keys are plain segments; `~1` encodes `/` and `~0` encodes `~` (JSON Pointer escaping).
- Step ids are written on first save: before any op is applied to a use case file, steps and extension steps without an `id` get the default id (`s<n>` for main steps, `<ext id>.<n>` for extension steps, 1-based position), as `applyDefaults` in `src/product/model.js` computes them.
- Accept and every write change only the model files named in the op. Nothing writes derived data; nothing commits.
- Git-ignored (add to the product folder's `.gitignore` when `serve` or `queue` first writes there): `requests/`, `history.jsonl`, `.serve-state.json`, `runs/`.
- Copy in messages: plain words, the spec's terms (draft, request, stale, open, unreviewed). Errors name the file.

## Review Focus

1. **Two writers at once** (two quick edits from the page; an edit while Claude's accept runs): `serve` applies writes one at a time; the second sees the first's result and is refused as a conflict only if it targets the same value. Test: Task 7, `edits are serialized`.
2. **A draft whose ops target a use case file without stored step ids**: ids are materialized first, so `@s2` means the same step as the default id the derived data showed. Test: Task 1, `ids are written on first save`.
3. **A crashed worker** (the `queue next` process killed mid-request): the request goes back to `queued` with `requeues` incremented; the third stall makes it `failed`. A `done` from the old worker is refused and its draft is recorded as discarded. Test: Task 5, `a stalled request is re-queued, then failed`.
4. **Undo after later changes**: undoing an accept whose added extension a later accepted draft rejoins is refused with the reason, and changes nothing. Test: Task 4, `undo is refused when a later change relies on it`.
5. **A malformed draft folder** (bad JSON, an unknown op, a path through a missing key): the draft is listed as `invalid` with the error; other drafts and the Inbox still load. Test: Task 4, `a malformed draft is invalid, not fatal`.

---

### Task 1: Paths and the op engine

**Files:**
- Create: `src/product/ops.js`
- Test: `test/product-ops.test.js`

**Interfaces:**
- Produces:
  - `parsePath(path: string) → string[]` (segments, unescaped; `""` → `[]`).
  - `getAt(doc, segments) → { found: boolean, value?, parent?, key? }`: a segment `@x` on an array selects the element whose `id` is `x` (or, for arrays of strings, the element equal to `x`); `-` is not readable.
  - `withIds(file: string, doc) → doc`: a clone with default step ids written (only for `use-cases/*.json`).
  - `checkOp(files, op) → null | string` (the reason it does not apply).
  - `applyOp(files, op) → { files, inverse }`; throws `Error(reason)` when `checkOp` fails.
  - `applyOps(files, ops) → { files, inverses }` (all or nothing; inverses in undo order, last op first).
- Op shapes (spec "Drafts"): `{ op: "replace", file, path, base?, value }`, `{ op: "add", file, path, value }` (path ends in `-` or a new object key), `{ op: "remove", file, path, base? }`, `{ op: "insert", file, path /* the array */, after /* id or null for first */, value }`, `{ op: "move", file, path /* the element */, after }`, `{ op: "create-file", file, value }`, `{ op: "delete-file", file, base /* sha256 hex of JSON.stringify(doc) */ }`. Any op may carry `refs: string[]`, each `"<file>#<path>"` or `"#<path>"` (same file); every ref must exist.
- Stale rules (`checkOp` reasons, exact text): `"<file> is missing"`, `"<file> already exists"`, `"<path> is missing in <file>"`, `"<path> changed in <file>"` (base differs, deep-equal compare), `"<id> already exists in <path> of <file>"` (add/insert with a `value.id` already present, or add to an existing object key), `"ref <ref> is missing"`, `"unknown op <op>"`.
- `inverse` of each op: replace → replace (base and value swapped); add → remove of the new element (`@<value.id>` or the key; for an id-less array append, `@<value>` for strings, else remove by position is not allowed, so add of an id-less object to an array has inverse `{ op: "remove-last", file, path, base: value }` and `checkOp` accepts it only when the last element deep-equals base); remove → insert (array, `after` = previous element's id or null) or add (object key); insert → remove; move → move back to the old `after`; create-file → delete-file; delete-file → create-file with the old doc.

- [ ] **Step 1: Write the failing tests** in `test/product-ops.test.js`:
  - `parsePath("/screens/Share sheet/states/a~1b")` → `["screens", "Share sheet", "states", "a/b"]`.
  - `replace` on `/steps/@open/action` with the right base changes only that field; with a wrong base `checkOp` returns `"/steps/@open/action changed in use-cases/uc-a-01.json"`.
  - `add` to `/extensions/-` with `{ id: "x", … }`; a second add of id `x` → `"x already exists in /extensions of use-cases/uc-a-01.json"`.
  - `insert` after `"pick"` lands right after it; `move` of `@pick` after `"open"`; each inverse applied restores the original doc (deep-equal) — **`every op's inverse restores the original`**, looping over all seven op kinds.
  - `refs: ["#/steps/@gone"]` → `"ref #/steps/@gone is missing"`.
  - **`ids are written on first save`**: a use case whose steps have no ids; `replace` on `/steps/@s2/action` changes the second step and the result stores `id: "s1"`, `"s2"`, … and extension steps `"<ext>.1"`.
  - `applyOps` with a failing second op returns nothing changed (throws; input map untouched).
- [ ] **Step 2: Run** `node --test test/product-ops.test.js`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `src/product/ops.js`.** Default ids: reuse the id rule from `applyDefaults` (`src/product/model.js`); export a small `fillIds(uc)` from `model.js` if that avoids duplicating it.
- [ ] **Step 4: Run** the test. Expected: PASS. Run `node --test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: draft op engine (paths, apply, stale reasons, inverses)`.

### Task 2: Workspace on disk

**Files:**
- Create: `src/product/workspace.js`
- Test: `test/product-workspace.test.js`

**Interfaces:**
- Consumes: `loadProduct`, `withIds` (Task 1).
- Produces:
  - `readFiles(dir) → Promise<{ files, problems }>`: `project.json` and every `use-cases/*.json` as a file map (problems as `loadProduct` reports them; bad files are left out).
  - `toModel(files) → { project, useCases }` (use cases sorted by file name, `$schema` removed).
  - `writeFiles(dir, before, after) → Promise<string[]>`: writes each file whose JSON differs, deletes files absent from `after`, creates folders; returns the relative names written. JSON is written with 2-space indent and a trailing newline.
  - `hashOf(text) → string` (sha256 hex). `hashFiles(dir) → Promise<{ [rel]: hash }>` over the model files (`project.json`, `use-cases/*.json`, `later.json`).
  - `loadState(dir)`, `saveState(dir, state)`: `.serve-state.json` = `{ hashes: {rel: hash}, outside: [{ file, at }], seenKeys: string[] | null }`.
  - `outsideChanges(state, hashes, now) → { state, changed: string[] }`: files whose hash differs from `state.hashes`; they are appended to `state.outside` (deduped) and `state.hashes` is updated. A call that writes through `writeFiles` must update `state.hashes` for what it wrote, so its own writes are never "outside".
  - `appendHistory(dir, entry) → Promise<entry>` (adds `id: "h-<n>"` and `at`), `readHistory(dir) → Promise<entry[]>` (oldest first; a bad line is skipped).
  - `readLater(dir)`, `writeLater(dir, later)`: `later.json` = `{ items: { [key]: { at, sig } } }`.
  - `ensureIgnore(dir)`: creates or extends `<dir>/.gitignore` with `requests/`, `history.jsonl`, `.serve-state.json`, `runs/` (each once).

- [ ] **Step 1: Write the failing tests** (temp dirs): round trip `readFiles` → `writeFiles` writes nothing when unchanged; a changed use case writes only that file; `outsideChanges` reports a file edited by hand and not one written by `writeFiles` after `state.hashes` was updated; `appendHistory` twice → ids `h-1`, `h-2`; a corrupt history line is skipped; `ensureIgnore` is idempotent.
- [ ] **Step 2: Run** `node --test test/product-workspace.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: product workspace (file map, atomic writes, serve state, history, later)`.

### Task 3: Direct edits

**Files:**
- Create: `src/product/edits.js`
- Test: `test/product-edits.test.js`

**Interfaces:**
- Consumes: Task 1, `validateProduct`, `toModel` (Task 2).
- Produces:
  - `applyEdit(files, edit) → { ok: true, files, entry } | { ok: false, conflict?: { path, current }, refused?: string[], error?: string }`. `edit` is one op (`replace`, `add`, `remove`, `insert`), as the page sends it. On success `entry` is `{ type: "edit", file, op, inverse }` for History.
  - A conflict is a stale op whose reason is "changed" or "missing": `conflict.current` is the value now on disk (or `undefined`).
  - **Removal check:** after applying a `remove`, run `validateProduct` on before and after; errors present after and not before refuse the edit: `refused` lists them ("Removing it would break: …"). Same check for any edit (an edit never adds a validation error).
  - `decide(files, { useCase, key, decision, reason, useCaseElsewhere, by: "owner" })` → an edit on `/decisions/<key>`: `add` when absent, `replace` otherwise; `decision: null` (Reopen) → `remove`. `decideMany(files, [..]) → { files, entries, failed: [{ useCase, key, error }] }`.
  - `review(files, { useCase, key })`: sets `reviewed: true` on a decision marked `by: "claude"`.
  - `undoEntry(files, entry) → { ok, files, entry? , error? }`: applies `entry.inverse` (or `entry.inverses` for an accept) if every op still applies and validation gains no error; else `error` names what changed.
- [ ] **Step 1: Write the failing tests:** edit a step's action (ok, entry has inverse); edit with a stale base → `conflict.current` equals the disk value; remove a screen that a step uses → `refused` contains `screen … not declared`; remove an unused screen → ok; `decide` add, replace, Reopen; `decideMany` with one bad use case id reports it in `failed` and applies the rest; undo of an edit restores the file; undo after the field changed again → error.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: direct edits, decisions, reference-safe removal, undo`.

### Task 4: Drafts

**Files:**
- Create: `src/product/drafts.js`
- Test: `test/product-drafts.test.js`
- Modify: `cli/journeys.mjs` (add `draft check <dir>`)

**Interfaces:**
- Consumes: Tasks 1–3, `derive`, `coverage`.
- Draft folder: `drafts/<id>/draft.json` = `{ id, request?, created, summary, answers: string[] /* candidate keys, as "<uc>:<key>" */, scope?: { useCases: string[] }, groups: [{ label, ops: Op[] }] }`. Other files in the folder (previews, notes) are allowed and ignored.
- Produces:
  - `readDrafts(dir) → Promise<Draft[]>` (each with `folder`; a folder whose `draft.json` is unreadable or has an unknown op is `{ id, state: "invalid", error }`).
  - `draftState(files, draft) → { state: "ready" | "stale", groups: [{ label, ok: boolean, reasons: string[] }] }`. Groups are checked in order against the files as earlier ready groups would leave them.
  - `previewAccept(files, draft, groupIdx?: number[]) → { ok, files, writes: string[], closes: string[] /* "<uc>:<key>" that go from open to handled */, counts: { before, after } /* coverage() totals plus scenarios */ , errors: string[] }`. `errors` are validation errors added by the draft.
  - `acceptDraft(dir, draftId, { groups?, rest? }) → Promise<{ ok, writes, closes, counts, historyEntry } | { ok: false, errors }>`: re-checks at the click, applies the chosen groups (`rest: true` = every group that still applies), refuses on added validation errors, writes the files, appends `{ type: "accept", draft /* full draft.json */, groups, inverses }` to History, and deletes the folder when no group is left (else rewrites `draft.json` with the remaining groups).
  - `rejectDraft(dir, draftId, reason?)`: History `{ type: "reject", draft, reason }`, folder deleted.
  - `undoAccept(dir, historyId)`: `undoEntry`; on success, writes the draft folder back (state `ready`) and appends `{ type: "undo", of: historyId }`.
  - `rejectedReasons(history) → { "<uc>:<key>": reason }` (latest reject per answered key; the Inbox shows it).
- CLI: `journeys draft check <folder>` prints each group's state and reasons and any validation errors the draft would add; exit 1 if stale, invalid or adding errors. Claude runs it before `queue done`.

- [ ] **Step 1: Write the failing tests** (temp product dirs from a small fixture with two use cases): a ready draft accepted writes one file, closes its key, `counts.after.open = counts.before.open - 1`, folder deleted, History has the accept; changing the targeted step makes it stale with the reason; `rest: true` applies the good group and keeps the stale one in the folder; reject records the reason and `rejectedReasons` returns it; **`undo is refused when a later change relies on it`** (accept A adds extension `x`, accept B adds an extension rejoining `x.1`; undo A → error, files unchanged); undo of the last accept restores files and the draft folder; **`a malformed draft is invalid, not fatal`**; a draft adding a step with an unknown screen is refused with the validation error.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `drafts.js` and the `draft check` command (add it to HELP).
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: drafts (state per group, accept, accept the rest, reject, undo) and draft check`.

### Task 5: The request queue

**Files:**
- Create: `src/product/queue.js`
- Test: `test/product-queue.test.js`
- Modify: `cli/journeys.mjs` (add `queue`)

**Interfaces:**
- Files under `requests/`: `<id>.json` (queued, question, done, failed, cancelled; status field), `<id>.working.json` (claimed), `.worker` (heartbeat JSON `{ pid, at }`).
- Produces (all take `dir`, the `.journeys` folder; `now` and `isAlive(pid)` are injectable for tests):
  - `newRequestId(now, existing) → "rq-YYYYMMDD-NNNN"`.
  - `createRequest(dir, { scope, kind, text }) → request` (`status: "queued"`, `created`, `requeues: 0`).
  - `listRequests(dir) → request[]` (a working file reads as `status: "working"`).
  - `claimNext(dir, { pid, now }) → request | null`: oldest queued by `created`; claims by renaming to `<id>.working.json` (an `ENOENT` on rename means another worker won: try the next); writes `claimedBy: pid`, `claimed` into the working file.
  - `finish(dir, id, { pid, draft?, reply? })`: refused (`Error("You no longer hold request <id>")`) unless the working file exists and `claimedBy === pid`; else writes `<id>.json` with `status: "done"` and removes the working file. When refused and a draft is given, appends History `{ type: "discard", request: id, draft }`.
  - `fail(dir, id, { pid, error })`, `ask(dir, id, { pid, question })` (status `question`), `answer(dir, id, text)` (appends to `answers`, back to `queued`), `cancel(dir, id)` (status `cancelled`; a working file is renamed back first), `retry(dir, id)` (failed → queued), `markRead(dir, id)` (done → History `{ type: "reply", request }`, file removed).
  - `sweep(dir, { now, isAlive }) → { requeued: string[], failed: string[] }`: a working request is stalled when `.worker` is missing, older than 120 s, or its pid is not alive; stalled → back to `<id>.json` `queued` with `requeues + 1` and `note: "stalled, re-queued"`; when `requeues` would reach 3 → `failed` with `error: "The Claude session stopped 3 times while working on this."`.
  - `workerStatus(dir, { now, isAlive }) → { listening: boolean, working: number, pid?, at? }`.
  - `startHeartbeat(dir, pid)`: spawns a detached `node` child (`process.execPath`, this file with `--heartbeat <dir> <pid>`) that writes `.worker` every 30 s while `pid` is alive, then exits. `cancelled` requests whose draft arrives later: `finish` on a cancelled request appends History `{ type: "discard" }` and returns `{ discarded: true }`.
- CLI `journeys queue`: `list` (table: id, status, kind, scope, age); `next --wait --pid <pid> [--timeout <s>]` (sweep, start the heartbeat, poll every second until a request is claimed, print it as JSON; exit 0 with `{}` printed on timeout); `done <id> --pid <pid> [--draft <dir>] [--reply <text>]` (with `--draft`, runs the `draft check` logic first and refuses a stale or invalid draft); `fail <id> --pid <pid> <message>`; `ask <id> --pid <pid> <question>`. `--pid` defaults to the parent process id (`process.ppid`).

- [ ] **Step 1: Write the failing tests** (temp dirs, injected `now`/`isAlive`): create → list shows queued; two `claimNext` calls on one request → one wins, the other gets `null`; **`a stalled request is re-queued, then failed`** (three sweeps with a dead pid: requeues 1, 2, then failed); `finish` from a pid that lost the claim throws and records the discarded draft; `ask` → `answer` → queued with the answer; cancel of a working request then `finish` → discarded; `workerStatus` false after 121 s without a heartbeat; `markRead` moves the reply to History. One CLI test: `queue next --wait --timeout 1` on an empty queue prints `{}` and exits 0.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: request queue (claim by rename, heartbeat, re-queue cap) and journeys queue`.

### Task 6: Inbox items

**Files:**
- Create: `src/product/inbox.js`
- Test: `test/product-inbox.test.js`

**Interfaces:**
- Consumes: `derive` output, drafts with states (Task 4), requests (Task 5), History, later, `state.outside`, worker status.
- Produces: `inbox({ model, derived, drafts, requests, history, later, outside, seenKeys }) → { items: Item[], later: Item[], newKeys: string[] }` where `Item = { key, kind, title, status?, useCase?, count?, keys?: string[], actions: string[], sig }`. Pure.
- Kinds and keys exactly as the spec's Inbox table: `draft:<id>` (status ready/stale/invalid), `request:<id>` (queued, working, stalled = `note`, failed, question), `reply:<request id>` (done with a reply, not read), `branches:<uc>` (open candidates of the use case; decisions `open` counted in `keptOpen`, not in `count`; no item when count is 0), grouped `key:<candidate key>` when one key is open in 3 or more use cases (those keys leave their `branches:` rows), `new:<n>` (open keys not in `seenKeys`, grouped into one item; they leave the other rows until shown; when `seenKeys` is null every key counts as seen), `layer:<uc>:<layer>` (strict goal or group, layer missing; layers are `screens`, `people`, `objects`, `conditions`), `unreviewed:<uc>` (decisions `by: "claude"` without `reviewed: true`), `outside:<file>` or one `outside:git` when 4 or more files, `goal:<goal>`, `scope:<condition>`, `state:<screen>:<state>` (unreached, unless the same `screen:` key is an open branch), `transition:<object>:<from>:<to>`.
- `actions` use the spec's verbs (`Accept`, `Accept the rest`, `Reject`, `Re-draft`, `Answer`, `Decide`, `Cancel`, `Retry`, `Mark read`, `Show them`, `Later`, …).
- `sig` is a stable string of what the item contains (for a grouped row, its sorted keys). Items in `later` whose `sig` matches stay in `later`; a changed `sig` brings them back. Drafts, requests and replies cannot be set aside.
- Order: drafts, requests with a question, replies, then the rest by the use case's frequency (`frequency` on the use case: `daily` > `weekly` > `monthly` > `rare` > none), then by key.
- A rejected draft's reason shows on the `branches:` row of the keys it answered (`reasons: { key: text }`).

- [ ] **Step 1: Write the failing tests** with small in-memory models: grouping into `key:` at exactly 3 use cases (2 stay per use case); `new:` grouping with `seenKeys`; strict goal missing `objects` → `layer:` item; later with same sig hidden, changed sig back; ordering; outside with 4 files → one `outside:git`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Inbox items`.

### Task 7: serve for product folders

**Files:**
- Create: `src/product/server.js`
- Test: `test/product-server.test.js`
- Modify: `cli/journeys.mjs` (`serve` mounts the product handler for product folders; old folders keep today's server)

**Interfaces:**
- Produces: `createProductHandler(dir, { now? }) → { handle(req, res) → Promise<boolean> /* true when handled */, close() }`. It keeps one write queue (a promise chain) for every write.
- Endpoints (JSON):
  - `GET /__product__` → `{ project, useCases, sources, problems, derived, drafts /* with draftState */, requests, worker, history /* newest first, last 200 */, inbox, comments? }`.
  - `POST /__edit__` `{ edit }` or `{ decide }` or `{ decideMany }` or `{ review }` → `{ ok, … }`; 409 with `conflict`; 422 with `refused`. Records History.
  - `POST /__draft__` `{ action: "accept" | "reject" | "preview", id, groups?, rest?, reason? }`.
  - `POST /__undo__` `{ history: id }`.
  - `POST /__request__` `{ action: "create" | "cancel" | "answer" | "retry" | "read", … }`.
  - `POST /__later__` `{ key, sig }` / `{ key, back: true }`; `POST /__seen__` `{ outside: file | "all" }` or `{ newKeys: true }` (adds the current open keys to `seenKeys`).
  - `GET /__events__` → Server-Sent Events: `event: change` with `data: {"files": [...]}` after any change under the folder (debounced 150 ms), `: ping` every 25 s.
- Watching: `fs.watch` on `.journeys/`, `use-cases/`, `drafts/` (and each draft folder), `requests/`, re-armed when a folder appears; on each change run `sweep`, `outsideChanges` (writes by this handler update `state.hashes` first, so they are not outside), and send `change`.
- First start: `seenKeys` is null → set to the current open keys, so an existing model does not arrive as "new".
- `GET /` serves a placeholder page (plan 3 replaces it): the project name and "The explorer for this model arrives in plan 3; the API is at /__product__."
- Write checks as Global Constraints.

- [ ] **Step 1: Write the failing tests** (start a server on port 0 with a temp product dir): `GET /__product__` returns derived data and an Inbox; an edit writes the file and History; a stale edit → 409 with `current`; a write without JSON content type → 403; a wrong Origin → 403; **`edits are serialized`** (two concurrent edits to different fields both land); an SSE client receives `change` after a file is edited by hand, and that file appears in `inbox` as `outside:` on the next `GET`; accept of a draft through `/__draft__`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** and mount it in `serve`.
- [ ] **Step 4: Run** the test and `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: serve the product model (edits, drafts, queue, Inbox, live updates)`.

### Task 8: History command, work skill, docs

**Files:**
- Modify: `cli/journeys.mjs` (`history [--json] [-n N]`; `init` writes a minimal product folder: `project.json` `{ "project": "<name>" }` and an empty `use-cases/`)
- Create: `skills/work/SKILL.md`
- Modify: `README.md` (a short "Working with Claude" section: serve, the queue, drafts)
- Test: `test/cli.test.js` (history and init)

**Interfaces:**
- `journeys history`: newest first, one line each: time, type, what (`accept draft <id> (<n> files)`, `edit <file> <path>`, `reject draft <id>: <reason>`, `undo h-<n>`, `reply <request>`, `discard <request>`).
- `skills/work/SKILL.md` (name `work`, user-invocable as `/journeys:work`): the loop from the spec's "Claude's side": run `journeys queue next --wait --pid $PPID` (Bash, long timeout); read the request; for a draft request write `drafts/<id>/draft.json` with groups of ops addressed by id and `refs` for every id it relies on, each `replace`/`remove` with its `base`; run `journeys draft check`; then `journeys queue done <id> --draft drafts/<id>` (or `--reply`); on a question, `journeys queue ask`; repeat. Rules: Claude never edits model files directly while working the queue; mark guessed decisions `"by": "claude", "reviewed": false`; use the existing `author` skill's modelling guide for content.

- [ ] **Step 1: Write the failing CLI tests:** `history` prints entries newest first; `init` in an empty folder creates `.journeys/project.json` and `.journeys/use-cases/`, and `validate` passes on it.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, write the skill and the README section.
- [ ] **Step 4: Run** `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: journeys history, init for product folders, work skill`.
