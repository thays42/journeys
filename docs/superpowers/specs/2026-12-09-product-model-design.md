# Journeys as a product model: design

Date: 2026-12-09
Status: draft for approval

Mockups: the canvas "Journeys: product model explorer mockups" (https://claude.ai/artifact/DCpi9P8AkzcD3jpJUxRVUW).
A UI/UX review of the first mockups is summarised in "Review findings folded in", below.

## Intent

Journeys becomes a product development environment: an IDE whose model is the product, not the code.
The owner builds a model of a product (personas, goals, use cases, screens, objects) and then builds the product with an agent (Claude), working inside that model.

Today Journeys stores single paths ("journeys") and names them by goals.
Nothing holds the goal itself, the set of paths under it, or the points where paths split.
So error states, alternate paths and conditions such as offline go unmodelled, and nothing says they are missing.

This round fixes the model and makes completeness visible:

- a use case holds a main scenario and its extensions (branches); scenarios are derived paths;
- screens and objects have states; conditions and personas are named;
- from these, the model computes which branches each use case may need, and tracks a decision for each;
- the explorer shows the model through several lenses, and an Inbox lists what needs the owner;
- the owner edits text in place, and asks Claude for anything that touches several objects; Claude answers with drafts the owner accepts or rejects.

There are no users other than the owner. No migration is needed: the example is rewritten, and old formats can be dropped.

## Goals

1. A model with these entities: Persona, Goal, Use case (main scenario, extensions, decisions), Screen (with states), Object (with states and transitions), Condition, Rule.
2. Derived data, computed deterministically: scenarios, candidate branches, coverage, unreached screen states, uncaused transitions, Inbox items.
3. An explorer with these screens: Inbox, Use cases, Use case (Definition, Walkthrough, Map), Coverage, Screens, Screen, Objects, Object, Conditions.
4. Editing as decided (option C): text in place, simple additions directly, everything else through Claude as drafts.
5. A file queue between the explorer and a Claude Code session: requests in, drafts out.
6. The todo example rewritten in the new model, with Sam and Alex and list sharing.
7. Journeys modelled in itself (`.journeys/` at the repo root) as the first real use, once the above works.

## Non-goals (this round)

- Tests and drift for every scenario. Export, drift and Live keep working on each use case's main scenario only.
- Features or capabilities as entities, success metrics, usage data. Later rounds.
- A "build this screen" action. The implement loop is unchanged this round.
- The server calling Claude itself (Agent SDK). The queue is designed so this can be added behind it later.
- Migration of old `journeys/` folders or `journeys.json`.
- The git batch: New / Changed / Removed markers, the Before | After switch, `journeys batch`, `build --compare`, the `batch:` keyword and column, and `/git/<sha>/` serving. Drafts carry the review loop this round; branch review may come back later.

## Anti-goals

- **Model rot.** Every entity must drive a view, a derived count, a check, or something executable. An entity that only stores text does not go in.
- **Claude's guesses passing as facts.** Anything Claude set that the owner has not confirmed must look different everywhere it is shown.
- **Silent writes.** Nothing changes the spec without the owner seeing what it writes: an in-place edit names its file; Accept lists files, closed items and count changes.
- **Being bound to the agent for small fixes.** Every text field the owner reads, the owner can edit without Claude.

## Constraints

- Node 18+, no npm dependencies. The UI library is vendored into the repo (see Approaches).
- No build step: the browser loads ES modules directly, as today.
- `journeys build` still writes one self-contained HTML file. That file is read-only: no editing, no queue.
- `serve` listens on 127.0.0.1 by default; writes are accepted only from the page (JSON content type, matching Origin), as `/__review__` does today.
- The model lives in JSON files under `.journeys/`, one file per use case, so diffs stay small and Claude can edit one use case without loading the rest.
- Screen previews (`screen-client.js`, the `#je=` hash and `postMessage` protocol) and beats (`src/beats.js`) carry over unchanged.

## Approaches

### UI foundation

| | Approach | Trade-off |
|---|---|---|
| A | Extend the current plain-JS explorer (`src/explorer.js`, ~1,300 lines) with a module per lens | Keeps zero dependencies exactly; hand-written DOM updates for edit states, drafts and live refresh get fragile; likely triples in size |
| **B (chosen)** | Rebuild the explorer on Preact + htm, vendored (~5 KB), no build step | Screens become components that redraw from state, which suits editing, drafts and live updates; costs a rewrite of the current explorer |

Chosen: B. The new screens are mostly state. The beats player and `screen-client.js` are ported as they are, not rewritten.

### Agent channel

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | File queue: explorer writes requests to `.journeys/requests/`; a Claude Code session picks them up and writes drafts to `.journeys/drafts/`; `serve` watches and pushes changes | No API key; drafts are files the owner can diff and commit; reuses the plugin's skills. Needs a running Claude session to answer |
| B | `serve` runs Claude through the Agent SDK and streams answers | Smoothest; needs an API key and billing, duplicates Claude Code, drafts are harder to inspect |

Chosen: A. B can be added later as another worker for the same queue.

## Terms

One word per idea, used everywhere (UI, CLI, schema, skills):

| Term | Meaning | Not |
|---|---|---|
| Use case | A goal-level unit of behaviour: main scenario plus extensions | journey |
| Main scenario | The ordered steps when nothing goes differently | happy path |
| Extension | A branch: at a step, under a condition, alternate steps that rejoin a step or end | alternate flow, variant |
| Scenario | A derived path: the main scenario with one extension substituted | |
| Candidate | Something that may need a branch in a use case, computed from the model | cell |
| Open | A candidate with no decision | |
| Decision | `handled` (names an extension), `not-applicable` (with a reason) or `rule` (decided by a project rule) | |
| Draft | Claude's proposed change, not yet in the spec | proposal, proposed |
| Missing | A screen with no preview | gap, to build |
| Unreached | A screen state no scenario reaches | |
| Uncaused | An object transition no step causes | |
| Unconfirmed | A value Claude set that the owner has not confirmed | estimated |

## The model

### Files

```
.journeys/
  project.json             project, surfaces, personas, goals, groups, screens, objects, conditions, rules, fixtures, app
  use-cases/<id>.json      one use case per file; file name = id
  requests/<id>.json       requests to Claude (git-ignored)
  drafts/<id>/             one folder per draft (see Drafts)
  log.jsonl                accepted and rejected drafts, decisions, one JSON object per line
  notes/                   interview notes and the interview question list
  review/comments.json     review comments (one file, no longer per branch)
  runs/                    test runs, as today (git-ignored)
  theme.css                optional, as today
```

`journeys/` (the old one-file-per-journey folder) and `journeys.json` are no longer read.

### project.json additions

```json
{
  "personas": {
    "sam":  { "label": "Sam",  "description": "Owner of the lists" },
    "alex": { "label": "Alex", "description": "Sam's partner, edits shared lists" }
  },
  "goals": {
    "promises":  { "title": "Stay on top of what I've promised people", "personas": ["sam"] },
    "household": { "title": "Run the household together", "personas": ["sam", "alex"] },
    "mine":      { "title": "Know what's mine to do", "personas": ["alex"] }
  },
  "screens": {
    "Share sheet": {
      "status": "missing", "surface": "phone",
      "states": {
        "contacts":       { "label": "Contacts", "default": true },
        "not-on-todo":    { "label": "Person not on Todo" },
        "offline":        { "label": "Offline" },
        "already-shared": { "label": "Already shared" }
      }
    }
  },
  "objects": {
    "list": {
      "label": "List", "description": "A named set of tasks; can be shared",
      "states": { "private": {}, "shared": {}, "archived": {}, "deleted": {} },
      "transitions": [
        { "from": "private", "to": "shared" },
        { "from": "shared",  "to": "private" },
        { "from": "shared",  "to": "archived" },
        { "from": "shared",  "to": "deleted" }
      ]
    }
  },
  "conditions": {
    "offline":   { "label": "Offline", "surfaces": ["phone", "desk"] },
    "first-run": { "label": "First run" },
    "notifications-off": { "label": "Notifications off", "surfaces": ["phone", "watch"] }
  },
  "rules": {
    "r-deleted-shared": {
      "text": "Deleting a shared list removes it for everyone; the others see \"Sam deleted this list\".",
      "decides": "object:list:deleted"
    }
  }
}
```

- `actors` is replaced by `personas`. The actor `system` stays built in.
- `groups` stay, as product areas, for filtering and the "Product area" grouping.
- Screen states have no previews of their own: every state is drawn by the screen's preview. The step's `screenState` is sent to the page with each message (a new `screenState` field beside `screen`; the rest of the protocol is unchanged), and the step's `state` still carries the moment's data. `check --shots` loads each reached state once.
- A condition with `surfaces` is in scope only for use cases whose steps use one of those surfaces; without it, everywhere.
- A rule decides one candidate key (see Candidates) in every use case where it appears.

### Use case file

```json
{
  "id": "uc-lists-01",
  "title": "Share a list with Alex",
  "goal": "household",
  "personas": ["sam", "alex"],
  "group": "lists",
  "status": "wanted",
  "origin": "interview",
  "trigger": "Alex keeps asking what we need from the shop.",
  "outcome": "Both see the list; ticks on one phone show on the other.",
  "frequency": { "cadence": "rarely", "unconfirmed": true },
  "start": { "seed": "lists-01" },
  "steps": [
    { "actor": "sam", "action": "Open the list, tap Share.", "response": "The share sheet opens.",
      "surface": "phone", "screen": "List", "objects": ["list"], "beats": [] },
    { "actor": "sam", "action": "Pick Alex.", "response": "Alex gets an invite.",
      "surface": "phone", "screen": "Share sheet", "screenState": "contacts" },
    { "actor": "alex", "action": "Alex accepts.", "response": "The list is on both phones.",
      "surface": "phone", "screen": "List",
      "transitions": [{ "object": "list", "from": "private", "to": "shared" }] }
  ],
  "extensions": [
    { "id": "1a", "at": 1, "when": "There is no connection.", "candidate": "condition:offline",
      "steps": [ { "actor": "sam", "action": "Tap Share.", "response": "Share is greyed out: needs a connection.",
                   "surface": "phone", "screen": "Share sheet", "screenState": "offline" } ],
      "end": { "outcome": "failure", "text": "Not shared." } },
    { "id": "2a", "at": 2, "when": "Alex has no Todo account.",
      "steps": [ "...two steps..." ],
      "end": { "rejoin": 3 } }
  ],
  "decisions": {
    "condition:offline":        { "decision": "handled", "extension": "1a", "by": "owner" },
    "object:task:deleted":      { "decision": "not-applicable", "reason": "Sharing acts on lists, not tasks.", "by": "claude", "confirmed": false },
    "object:list:deleted":      { "decision": "rule", "rule": "r-deleted-shared", "by": "owner" }
  }
}
```

- Ids: `uc-<group>-<nn>`. Extension ids follow Cockburn: step number plus a letter (`2a`, `2b`). An extension of an extension attaches to its step: `"at": "2a.1"`, id `2a.1a`.
- A step keeps every field it has today (`actor`, `action`, `response`, `surface`, `screen`, `state`, `beats`, `checks`, `highlight`, `note`, `ext`), and gains `screenState`, `objects` and `transitions`. An extension's steps have the same shape, so beats and previews work on them unchanged.
- `end` is `{ "rejoin": <step> }` or `{ "outcome": "success" | "failure", "text": "..." }`. `<step>` is a main step number (`3`) or, for a nested extension, a step of its parent extension (`"2a.2"`).
- `candidate` on an extension says which candidate it handles, so the decision can be filled in automatically when the extension is accepted.
- Use-case fields from today's journeys carry over unchanged: `trigger` (a string or a list, each item with its own `frequency` and `evidence`), `frequency` with `cadence` and `rate`, `evidence`, `statusNote`, `origin`, `start`, `test`. `touches` is dropped (objects and groups replace it). `estimated` is replaced by `unconfirmed` (below).
- **Unconfirmed values.** Only these fields can be unconfirmed: a `frequency` (the use case's or a trigger's) and a decision. They carry `"by": "claude", "confirmed": false`. A value is unconfirmed when Claude wrote it outside the queue (for example during an interview), or when Claude marked it as a guess inside a draft. Accepting a draft confirms everything else in it, because the owner reviewed it. Text fields (titles, actions, outcomes) are never unconfirmed: the owner sees them and edits them in place.

## Derived data

All derived data is computed in `src/model.js` (shared by CLI, server and explorer), never stored.

### Scenarios

One per use case's main scenario, plus one per extension (main up to the step before `at`, the extension's steps, then either the main steps from `rejoin` on or the end).
A nested extension's scenario includes its parent extension's path.
Each scenario has an id (`main`, `2a`, `2a.1a`), its steps in order (each marked main or extension, with where it leaves and rejoins), and its end.

### Candidates

For each use case, candidate keys are:

- `object:<object>:<state>` for every state of every object its steps touch (`objects` or `transitions`);
- `screen:<screen>:<state>` for every non-default state of every screen its steps show;
- `condition:<condition>` for every condition in scope for its surfaces;
- `persona:<persona>` for every persona of its goal that is not already one of the use case's personas, and every persona with more than one role (this rule is a first cut; see Left to the builder).

A candidate's status is its entry in `decisions`, else a matching project rule (`decision: rule`), else **open**.

A candidate's **anchor** (where it sits on the Map, and the `step` in a request's scope) is derived: for `object:` and `screen:` candidates, the first main step that touches that object or shows that screen; for `condition:` and `persona:` candidates, the use case as a whole (a lane above step 1). When Claude drafts the extension, it picks the real `at`.
A decision for a key that is no longer a candidate is reported by `validate` as a warning.

### Coverage numbers

Per use case: candidates, decided, open, unconfirmed. Per project: the sums.
"Branches decided" on the Use cases list is decided of candidates.

### Unreached and uncaused

- A screen state is unreached when no step in any accepted scenario has that `screen` and `screenState`.
- An object transition is uncaused when no step in any accepted scenario lists it in `transitions`.

### Inbox items

One list, one row per item, each with a stable key, a kind, a status and the actions that clear it:

| Kind | Key | Cleared by |
|---|---|---|
| Draft ready | `draft:<draft id>` | Accept, Reject |
| Request waiting, failed, or asking a question | `request:<id>` | Answer, Cancel, Retry |
| Open branch | `branch:<use case>:<candidate>` | Draft an extension, Not applicable, Ask in interview |
| Unconfirmed Claude value | `unconfirmed:<use case>:<path>` | Confirm, Change |
| Goal with no use case | `goal:<goal>` | Propose use cases, Plan an interview |
| Unreached screen state | `state:<screen>:<state>` | Draft an extension, Remove the state |
| Uncaused transition | `transition:<object>:<from>:<to>` | Propose use case, Add a rule, Remove the transition |
| Review comment | `comment:<id>` | Reply, Ask Claude to address, Mark addressed |
| Drift | as today, main scenario only | See Live, Ask Claude to fix |

An open branch that has a draft or a running request is one item, shown with that state; it is not counted twice.
The Inbox count is the number of rows.
Ordering: drafts and questions first, then by how often the use case happens (frequency, as screens to build is ranked today).

## Editing and the queue

### What the owner edits directly

In place, with a pencil (and the field focusable by keyboard): titles, triggers, outcomes, step action and response, extension `when`, goal titles, persona labels and descriptions, screen state labels, object state labels, condition labels, rule text, the reason on a not-applicable decision.
Added directly: a persona, a goal (inside a persona), a screen, a screen state, an object, an object state, a condition, a rule.
Decided directly: Not applicable (with a reason), Confirm on an unconfirmed value.

Each edit is one `POST` to `serve`, which writes the one file and answers with the new document.
The field says where it saves ("Saves to .journeys/use-cases/uc-lists-01.json").
If the file changed on disk since the page loaded it (Claude or an editor wrote it), the save is refused with a conflict and the page shows both versions.

Removed directly: anything nothing refers to (a state, a transition, a condition, a rule, a screen, an object, a goal with no use cases, a persona with no goals, an extension whose steps nothing else refers to). If something refers to it, the removal is refused with the list of references and a button that asks Claude to remove it and update them. Reordering steps and removing a use case go to Claude.

### What goes to Claude

New use case, new or changed extension, deciding a branch by drafting, proposing use cases for a goal, fixing drift, addressing a comment, and anything typed into an Ask box.

### Requests

The explorer writes `.journeys/requests/<id>.json`:

```json
{ "id": "rq-20261209-0007", "created": "2026-12-09T23:40:00Z",
  "scope": { "useCase": "uc-lists-01", "step": 1, "candidate": "object:list:shared" },
  "kind": "draft-extension",
  "text": "Draft an extension for: the list is already shared with Alex. Show who it's shared with and let Sam change it.",
  "status": "queued" }
```

Status moves `queued` → `working` → `done` (with `draft`), or `failed` (with `error`), or `question` (with `question`; the owner's answer is appended and status returns to `queued`), or `cancelled`.
Contextual buttons fill one Ask box with their scope and text; the owner can add to it before sending.

### Drafts

A draft is a folder `.journeys/drafts/<id>/`:

- `draft.json`: id, request id, created, Claude's summary, the candidate(s) it decides, and `base`: for each file it changes, a hash of that file's content when Claude read it.
- the proposed full contents of each changed or new model file, at its path relative to `.journeys/` (`use-cases/uc-lists-01.json`, `project.json`);
- in `draft.json`, a `deletes` list of model files the draft removes.

A new file has `base: null` (stale if the file appears meanwhile); a deleted file's base is its current hash. Undo restores deleted files and removes created ones.

The explorer loads the model with a draft applied to show it: on the Map (blue dashed lane), in the Walkthrough (a "<id> draft" scenario), on the Screen and Object pages it touches, and in the Inbox.
Accept's confirmation shows the files it writes, the items it closes and the count changes, computed by deriving the model with and without the draft.

- **Accept**: if every changed file still matches `base`, write the proposed files, append to `log.jsonl`, delete the draft folder. Offer Undo, which restores the previous contents from the log entry, while no later write has touched those files.
- **Stale**: if a file no longer matches `base`, the draft is shown as stale (amber), with Re-draft (a new request with the same scope) and Review anyway (accept is then a three-way choice per file: keep mine, take the draft, or ask Claude to merge).
- **Reject**: optional reason; append to the log; delete the draft folder. The item it answered stays open, carrying the reason.
- **Revise**: a new request scoped to the draft, which Claude answers with a new draft that replaces it.

Accept writes files only. Committing stays with the owner (or Claude when asked). Accept never writes derived data: "Already shared is now reached" is a count change it reports, not something it stores.

### Claude's side

- CLI: `journeys queue` with `list`, `next --wait` (blocks until a request is queued, claims it, prints it), `done <id> --draft <dir>`, `fail <id> <message>`, `ask <id> <question>`.
- Skill and command: `/journeys:work` runs a loop: wait for the next request, do it with the existing skills' rules (author, interview, screens, beats), write the draft folder, mark the request done, repeat.
- Claude never writes the spec directly while working a request; it writes only the draft folder. (Outside the queue, Claude editing files directly stays allowed, as today; the page then sees the change on its next refresh.)

### Live updates

`serve` watches `.journeys/` and pushes a change event to the page (Server-Sent Events). The page reloads the document and the extras. A draft, a request's status, or a direct edit by Claude or an editor appears without a reload.

## The explorer

The mockups are the reference for layout and copy. Fixed rules:

### Navigation

- A rail, split in two: **Work** (Inbox) and **Model** (Use cases, Screens, Objects, Conditions). Coverage sits under Work, as the Inbox filtered to branches plus their decision history.
- Each rail item shows a count that means something: Inbox rows; use cases; missing screens; objects with uncaused transitions; conditions.
- The header (breadcrumb, Go to anything ⌘K, theme toggle) and the rail stay in place while the page scrolls. Below 900 px the rail stacks above the page.
- Breadcrumb: Project › Lens › (group or goal, when filtered) › item. The project name goes to the Inbox.

### Screens

- **Inbox.** The single queue (see Inbox items). Filter buttons by kind with counts. Each row has its clearing actions.
- **Use cases.** One list, grouped by Persona › Goal (default), Product area, or None, with the filter field and keywords as today. Columns: use case (title, then id), status, scenarios, branches decided, screens (walkable or missing count). No frequency column. A shared goal is shown under a heading naming its personas, not as a persona.
- **Use case.** Tabs: Definition `1`, Walkthrough `2`, Map `3`.
  - *Definition*: everything in the file, including extensions and decisions.
  - *Walkthrough*: as today (step list, stage, player, Mock | Live, Frames | Video, surface switch, the "Why this journey" panel), plus a Scenario switch. Drafts appear in it as blue dashed scenarios. Live and Frames | Video apply to the main scenario only this round.
  - *Map*: main steps down the left; each extension a lane beside the step where it starts, listing all its steps and how it ends or rejoins; open branches and drafts as lanes at their step. Lanes collapse. Every step and lane can take keyboard focus and has a pencil.
- **Coverage.** Branch items, open by default, grouped by use case or by candidate (so one rule can close a candidate across use cases). Keywords: `uc:`, `candidate:`, `decision:` (`open`, `handled`, `not-applicable`, `rule`, `draft`), `by:` (`owner`, `claude`), `confirmed:`.
- **Screens / Screen.** Missing first, ranked as screens to build is today, with a warning when the ranking rests on unconfirmed frequencies. A screen shows its states as tiles, with the scenarios that reach each; unreached states and draft states marked.
- **Objects / Object.** States and transitions. The Object page draws the lifecycle as a lane-style or list layout, not a free diagram; each transition names the steps that cause it; uncaused ones are items.
- **Conditions.** List with scope (surfaces) and, per condition, the use cases where it is a candidate and their decisions. Add, rename, change scope directly.

### Visual rules

- Blue (`#2F6FDE`, dashed border, light blue fill) means Claude only: drafts, requests, unconfirmed values. Buttons that send to Claude are blue outline.
- The owner's edit field: 2 px solid dark border, no tint.
- Red dashed: open, needs a decision. Rust: an extension in the spec. Amber: stale.
- Borders that carry meaning meet 3:1 contrast. No meaning by color alone: every state also has a word (Open, Draft, Stale).
- Animation (beats, the pending spinner) respects `prefers-reduced-motion`.
- Keys are shown on the controls that have them, as today.

## CLI and skills

- `validate` and `status` learn the new model: errors for unknown goal, persona, screen, state, object, transition or candidate references, bad `at` or `rejoin`; warnings for stale decisions, unreached states, uncaused transitions, goals with no use case. Existing warnings that still apply carry over (duplicate paths now compare scenarios).
- `export --playwright`, `drift`, `results`, `check`: on each use case's main scenario.
- `init` writes the new `project.json` and `use-cases/`.
- `split` and `join` are removed, and so are `batch` and `build --compare`.
- `comments` stays. A comment anchors to a use case and a step id: `"1"` for a main step, `"2a.1"` for an extension step, or none for the use case as a whole. Comments live in `review/comments.json`, not per branch; the `comments:` keyword and column stay on the Use cases list.
- New: `journeys queue …` (above), `journeys coverage [uc]` (open items as text).
- Skills: `author` and `interview` updated for use cases, extensions and decisions; `interview` gains the extension pass ("at each step, what else can happen?") and reads the interview question list from `notes/`; new `work` skill for the queue; `review` handles comments on extensions.

## Example and dogfood

- `examples/todo` is rewritten: personas Sam and Alex; the four goals; seven use cases including Share a list with Alex and Archive a finished list; objects List, Task, Person; conditions offline, first run, notifications off; a few extensions and decisions open, decided, by rule and unconfirmed, so every screen has something to show.
- After that, Journeys is modelled in `.journeys/` at the repo root: its own personas, goals and use cases (review a draft, decide a branch, play a scenario). This is the acceptance test for the model: anything awkward to express there is a defect in this design.

## Review findings folded in

From the UI/UX review of the first mockups:

- The Inbox is the single queue; a draft and the branch it answers are one item; counts are rows.
- Blue is reserved for Claude; unconfirmed Claude values are marked everywhere.
- The request → draft → accept loop is designed end to end, including pending, stale, question, failed and rejected states.
- A draft shows on every screen it changes.
- One decision (a rule) can close a candidate across use cases.
- The Map is lane-based, not a free diagram.
- Conditions get a screen. The interview question list is where "Ask in interview" goes.
- Terms are fixed (Terms, above); keys `1` and `2` keep their current meaning.

## Testing

- `node --test`, as today.
- Model: scenario derivation (rejoin, end, nested), candidates per rule, decision status with rules, unreached and uncaused, Inbox item keys and de-duplication, coverage numbers on the example.
- Drafts: apply, accept, stale detection, undo, reject.
- Server: edit endpoint (write, conflict, Origin check), queue files, SSE on change.
- Explorer: the existing explorer tests ported to the new screens.
- The rewritten example validates with no errors.

## Calls made in writing this (to confirm)

- Rules are in this round (they give Object and Coverage a way to decide once for many use cases).
- Accepting a draft confirms what is in it; only frequencies and decisions can be unconfirmed.
- Direct removal of anything unreferenced; removal of referenced things, reordering, and removing a use case go through Claude.
- `screenState` is sent to previews; screen states share the screen's preview.
- Open branches are anchored to the first step that touches their object or screen; conditions and personas to the whole use case.
- `actors` merges into `personas`; `system` stays built in.
- Requests are git-ignored; drafts and the log are not.
- Accept never commits.
- `split` and `join` are dropped with the old formats.
- (Decided by the owner) The git batch is dropped this round; comments stay.

## Left to the builder

- Component structure, routing, state management inside the Preact app.
- The exact file-watching and SSE implementation.
- The persona candidate rule beyond the first cut, refined against the example and the dogfood model.
- How the Map lays out many lanes at one step (wrap, scroll, collapse by default).
- How Definition presents extensions and decisions.
- Undo depth and how long Undo is offered.
- Error and empty states not described here, following the visual rules.
