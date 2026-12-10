# Journeys as a product model: design

Date: 2026-12-09
Status: draft for approval (revision 2, after the stress test)

Mockups: the canvas "Journeys: product model explorer mockups" (https://claude.ai/artifact/DCpi9P8AkzcD3jpJUxRVUW).
A UI/UX review of the first mockups is summarised in "Review findings folded in", below.
Revision 2 folds in a stress test: the model was used to describe five products (a team messenger, an AI chat app, a clothing store, a trip planner, a data-analysis IDE). See "Stress test folded in".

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

1. A model with these entities: Persona (with roles), Actor (agent, external system, timer), Goal, Use case (main scenario, extensions, decisions), Screen (with states), Object (with states and transitions), Condition, Rule.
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
| Actor | Anyone or anything that acts in a step: a persona, an agent (AI or bot), an external system, a timer, or `system` (the product's own back end) | |
| Viewer | The persona whose screen a step shows | |
| Open | A candidate with no decision | |
| Decision | `handled` (names extensions), `not-applicable` (with a reason), `elsewhere` (another use case covers it) or `rule` (decided by a project rule) | |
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
    "sam":  { "label": "Sam",  "description": "Owner of the lists", "roles": ["owner"] },
    "alex": { "label": "Alex", "description": "Sam's partner, edits shared lists", "roles": [] }
  },
  "actors": {
    "push":  { "label": "Push service", "kind": "external" },
    "clock": { "label": "Clock", "kind": "timer" }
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
        "offline":        { "label": "Offline", "when": "condition:offline" },
        "already-shared": { "label": "Already shared", "when": "object:list:shared" }
      }
    }
  },
  "objects": {
    "list": {
      "label": "List", "description": "A named set of tasks; can be shared",
      "states": { "private": {}, "shared": {}, "archived": {}, "deleted": {} },
      "transitions": [
        { "from": null,      "to": "private" },
        { "from": "private", "to": "shared" },
        { "from": "shared",  "to": "private" },
        { "from": "shared",  "to": "archived" },
        { "from": "*",       "to": "deleted" },
        { "from": "archived", "to": "deleted", "cause": "timer" }
      ]
    }
  },
  "conditions": {
    "offline":   { "label": "Offline", "surfaces": ["phone", "desk"] },
    "first-run": { "label": "First run" },
    "notifications-off": { "label": "Notifications off", "surfaces": ["phone", "watch"], "concerns": ["actor:push"] }
  },
  "rules": {
    "r-deleted-shared": {
      "text": "Deleting a shared list removes it for everyone; the others see \"Sam deleted this list\".",
      "decides": "object:list:deleted"
    },
    "r-offline-read": {
      "text": "Offline, lists and tasks are read-only; edits are refused with \"Needs a connection\".",
      "decides": "condition:offline",
      "appliesTo": { "groups": ["tasks"] }
    }
  }
}
```

- **Personas** are the people the product serves. `roles` name what they may do; a step's `requires` names a role.
- **Actors** are everything else that acts in a step. `kind` is `agent` (an AI model or bot: it can answer differently each time), `external` (a system the product does not own: it can be slow, fail or disagree) or `timer` (time passing, a deadline). The actor `system` (the product's own back end) stays built in. A step's `actor` is a persona or an actor.
- **Screen states** may be bound with `when` to an object state (`"object:list:shared"`) or a condition (`"condition:offline"`). A bound state is the same fact seen on that screen: it is not a separate candidate, and it is reached when its object state is entered. A screen may be marked `"external": true` (a page the product does not own, such as a payment page or an identity provider): it is never missing or unreached.
- **Transitions** may use `"from": null` (the object is created), `"from": "*"` (from any state) and `"cause"`: `actor` (default: a step causes it), `timer` or `external`. A `timer` or `external` transition is never uncaused; instead it can happen during any use case that holds the object in its `from` state, so it produces candidates there.
- `groups` stay, as product areas, for filtering and the "Product area" grouping.
- Screen states have no previews of their own: every state is drawn by the screen's preview. The step's `screenState` is sent to the page with each message (a new `screenState` field beside `screen`; the rest of the protocol is unchanged), and the step's `state` still carries the moment's data. `check --shots` loads each reached state once.
- A condition with `surfaces` is in scope only for use cases whose steps use one of those surfaces; without it, everywhere. A condition with `concerns` (a list of `object:`, `screen:`, `actor:` or `group:` references) is in scope only for use cases that touch one of them.
- A rule's `decides` is a candidate key or a pattern (`object:order:*`, `silent:*`). `appliesTo` limits it by `groups`, `goals`, `useCases` or `surfaces`; without it, everywhere. A decision in a use case overrides a rule there ("not here"). The explorer shows each rule closure in each use case, never silently.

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
  "start": { "seed": "lists-01", "objects": { "list": "private" }, "conditions": ["signed-in"] },
  "steps": [
    { "actor": "sam", "action": "Open the list, tap Share.", "response": "The share sheet opens.",
      "surface": "phone", "screen": "List", "objects": ["list"],
      "ends": { "screen": "Share sheet", "screenState": "contacts" }, "beats": [] },
    { "actor": "sam", "action": "Pick Alex.", "response": "Alex gets an invite.",
      "surface": "phone", "screen": "Share sheet", "screenState": "contacts", "requires": "owner",
      "views": [{ "viewer": "alex", "surface": "phone", "screen": "Invite" }] },
    { "actor": "alex", "action": "Alex accepts.", "response": "The list is on both phones.",
      "surface": "phone", "screen": "Invite",
      "ends": { "screen": "List" },
      "transitions": [{ "object": "list", "from": "private", "to": "shared" }] }
  ],
  "extensions": [
    { "id": "1a", "at": 1, "when": "There is no connection.", "candidates": ["condition:offline"],
      "steps": [ { "actor": "sam", "action": "Tap Share.", "response": "Share is greyed out: needs a connection.",
                   "surface": "phone", "screen": "List", "ends": { "screen": "Share sheet", "screenState": "offline" } } ],
      "end": { "outcome": "failure", "text": "Not shared." } },
    { "id": "2a", "at": 2, "when": "Alex has no Todo account.",
      "steps": [ "...two steps..." ],
      "end": { "rejoin": 3 } },
    { "id": "3a", "at": 3, "when": "Alex doesn't answer the invite.",
      "steps": [ "...Sam sees \"Invite sent 3 days ago\", can resend or cancel..." ],
      "end": { "outcome": "failure", "text": "Not shared yet." } }
  ],
  "decisions": {
    "condition:offline":   { "decision": "handled", "extensions": ["1a"], "by": "owner" },
    "silent:3":            { "decision": "handled", "extensions": ["3a"], "by": "owner" },
    "object:list:deleted": { "decision": "rule", "rule": "r-deleted-shared", "by": "owner" },
    "permission:2":        { "decision": "elsewhere", "useCase": "uc-lists-03", "by": "claude", "confirmed": false }
  }
}
```

- Ids: `uc-<group>-<nn>`. Extension ids follow Cockburn: step number plus a letter (`2a`, `2b`). An extension of an extension attaches to its step: `"at": "2a.1"`, id `2a.1a`.
- A step keeps every field it has today (`actor`, `action`, `response`, `surface`, `screen`, `state`, `beats`, `checks`, `highlight`, `note`, `ext`), and gains:
  - `screenState`: the state of `screen`. **`screen` and `screenState` are where the action happens**, the screen the actor sees when acting.
  - `ends`: `{ screen, screenState }`, the screen the step leaves the viewer on, when it differs. Both count as reached.
  - `viewer`: whose screen this is, when the actor is not a persona (defaults to the actor, else the previous step's viewer).
  - `views`: other people's screens at the same moment, each `{ viewer, surface, screen, screenState }`. This is how "Maya shares while Omar sees it arrive" is written.
  - `objects` and `transitions`. A transition's `from` may be omitted: it is then the object's current state in the scenario.
  - `requires`: a role the actor needs for this step.
  - `include`: a use case id. The step stands for that use case's main scenario; it is shown as one collapsed step, and the included use case's candidates are not repeated here.
- An extension's steps have the same shape, so beats and previews work on them unchanged.
- `at` is a step id (`2`, `2a.1`), a range of main steps (`"2-4"`), or `"*"` (any main step: a crash, a disconnect). `mode` is `instead` (default: the extension replaces step `at`) or `after` (step `at` happens, then the extension).
- `end` is one of:
  - `{ "rejoin": <step> }`: any step id, earlier ones included (retry, go back);
  - `{ "outcome": "success" | "failure", "text": "..." }`;
  - `{ "continues": "<use case id>" }`: the path carries on in another use case, shown as a link.
- `candidates` on an extension lists the candidates it answers. Most are derived anyway (see Candidates); the list is for those that are not, such as a condition.
- `repeat` on a use case marks loops in the main scenario: `[{ "from": 4, "to": 5, "until": "The plot answers the question." }]`. The Map draws a back arrow; the scenario plays the span once.
- `start.objects` gives each object's state when the use case starts (`null`: it does not exist yet). `start.conditions` lists conditions assumed true; they are not candidates here.
- Use-case fields from today's journeys carry over unchanged: `trigger` (a string or a list, each item with its own `frequency` and `evidence`), `frequency` with `cadence` and `rate`, `evidence`, `statusNote`, `origin`, `start`, `test`. `touches` is dropped (objects and groups replace it). `estimated` is replaced by `unconfirmed` (below).
- **Unconfirmed values.** Only these fields can be unconfirmed: a `frequency` (the use case's or a trigger's) and a decision. They carry `"by": "claude", "confirmed": false`. A value is unconfirmed when Claude wrote it outside the queue (for example during an interview), or when Claude marked it as a guess inside a draft. Accepting a draft confirms everything else in it, because the owner reviewed it. Text fields (titles, actions, outcomes) are never unconfirmed: the owner sees them and edits them in place.

## Derived data

All derived data is computed in `src/model.js` (shared by CLI, server and explorer), never stored.

### Scenarios

One per use case's main scenario, plus one per extension (main up to the step before `at` (or up to and including `at` when `mode` is `after`), the extension's steps, then either the steps from `rejoin` on, the end, or the link to the continued use case).
For a range or `*`, the scenario leaves at the first step of the range and is labelled "at any of 2–4" or "at any step".
A rejoin to an earlier step plays the steps from there to the end once more; it does not loop.
A nested extension's scenario includes its parent extension's path.
Each scenario has an id (`main`, `2a`, `2a.1a`), its steps in order (each marked main or extension, with where it leaves and rejoins), and its end.

### Candidates

Candidates come from the **main scenario only**, so writing extensions never adds open items. The rule asks two kinds of question: "what if the thing is in another state here?" and "what if whoever acts here doesn't act as expected?". Walking the main steps in order, with each object's state starting from `start.objects` and updated by each step's transitions:

| Key | Generated when | Anchor |
|---|---|---|
| `object:<o>:<s>` | A step touches object `o`, which is in state `c` there, and a transition `c → s` (or `* → s`) exists. Not when `s` is a state the main scenario itself enters. | that step |
| `screen:<sc>:<st>` | A step shows screen `sc`, and `st` is a non-default state that is not bound by `when` and that the main scenario does not show. | that step |
| `condition:<c>` | `c` is in scope (`surfaces`, `concerns`) and not assumed in `start.conditions`. | first step on a matching surface, else the use case |
| `silent:<n>` | Step `n` is done by a persona other than the persona who acted last: a hand-off. "They never act, or act late." | step `n` |
| `agent:<n>` | Step `n` is done by an `agent` actor. "It refuses, is wrong, or answers in part." | step `n` |
| `external:<n>` | Step `n` is done by an `external` actor. "It is slow, fails, or disagrees." | step `n` |
| `permission:<n>` | Step `n` `requires` a role that a persona of the use case's goal lacks. | step `n` |

If an object's state at a step is unknown (not in `start.objects`, no earlier transition, no `from` on the step's own transition), no object candidates are made for it there and `validate` warns.
A `timer` or `external` transition counts like any other: an order that can expire produces `object:order:expired` wherever the use case holds it in the `from` state.
A step that `include`s another use case makes no candidates.

A candidate's status is, in order:
1. its entry in `decisions`;
2. else a matching project rule that applies here (`rule`);
3. else `handled`, if an extension answers it: the extension lists it in `candidates`, or one of its steps enters that object state, or shows that screen state (or a screen state bound to it);
4. else **open**.

A decision names its extensions as a list, so one candidate can be answered by several extensions (an outside system that is slow in one and refuses in another), and one extension can answer several candidates.
`elsewhere` names the use case that covers it.
A decision for a key that is no longer a candidate is reported by `validate` as a warning.

### Coverage numbers

Per use case: extensions written, open candidates, dismissed (not applicable, rule, elsewhere), unconfirmed. Per project: the sums.
These are shown side by side; no ratio of decided to candidates is shown as progress, because dismissing noise would read as design work done.
The Use cases list shows "Open" (count of open candidates) and "Extensions".

### Unreached and uncaused

- A screen state is unreached when no step in any accepted scenario shows it (`screen`, `ends` or `views`), and, for a bound state, its object state is never entered. External screens are never unreached.
- An object transition is uncaused when its cause is `actor` and no step in any accepted scenario takes it (a step's transition with no `from` takes any transition to its `to`).

### Inbox items

One list, one row per item, each with a stable key, a kind, a status and the actions that clear it:

| Kind | Key | Cleared by |
|---|---|---|
| Draft ready | `draft:<draft id>` | Accept, Reject |
| Request waiting, failed, or asking a question | `request:<id>` | Answer, Cancel, Retry |
| Open branch | `branch:<use case>:<candidate>` | Draft an extension, Not applicable, Ask in interview |
| Unconfirmed Claude values | `unconfirmed:<use case>` (one row per use case, listing them) | Confirm all, Confirm one, Change |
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
Decided directly: Not applicable (with a reason), Elsewhere (pick the use case), Confirm on an unconfirmed value. Coverage can select several rows and decide them at once (one reason), or turn the selection into a rule.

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
- **Use cases.** One list, grouped by Persona › Goal (default), Product area, or None, with the filter field and keywords as today. Columns: use case (title, then id), status, extensions, open, screens (walkable or missing count). No frequency column. A shared goal is shown under a heading naming its personas, not as a persona.
- **Use case.** Tabs: Definition `1`, Walkthrough `2`, Map `3`.
  - *Definition*: everything in the file, including extensions and decisions.
  - *Walkthrough*: as today (step list, stage, player, Mock | Live, Frames | Video, surface switch, the "Why this journey" panel), plus a Scenario switch. Drafts appear in it as blue dashed scenarios. Live and Frames | Video apply to the main scenario only this round.
  - *Map*: main steps down the left; each extension a lane beside the step where it starts, listing all its steps and how it ends or rejoins; open branches and drafts as lanes at their step. Lanes collapse. Extensions at a range or `*` sit in a band above step 1. Repeats and backward rejoins are back arrows. An included use case is one collapsed step that links to it. Steps with `views` show each viewer's screen. Every step and lane can take keyboard focus and has a pencil.
- **Coverage.** Branch items, open by default, grouped by use case or by candidate (so one rule can close a candidate across use cases). Rows can be selected and decided together. Keywords: `uc:`, `candidate:`, `kind:` (`object`, `screen`, `condition`, `silent`, `agent`, `external`, `permission`), `decision:` (`open`, `handled`, `not-applicable`, `elsewhere`, `rule`, `draft`), `by:` (`owner`, `claude`), `confirmed:`.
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

- `validate` and `status` learn the new model: errors for unknown goal, persona, actor, role, screen, state, object, transition, use case (`include`, `continues`, `elsewhere`) or candidate references, bad `at`, `rejoin` or `when`; warnings for stale decisions, unknown object state at a step, unreached states, uncaused transitions, goals with no use case. Existing warnings about merging consecutive steps are dropped. Existing warnings that still apply carry over (duplicate paths now compare scenarios).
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

## Stress test folded in

Three reviewers modelled five products in revision 1 (11–14 use cases each, 73–92 extensions each) and computed its derived data by script. What held: use cases with nested Cockburn extensions, one file per use case, `end` as rejoin or outcome, decision-then-rule-then-open, uncaused transitions as a signal.

What failed, and what changed:

| Finding (revision 1) | Evidence | Change |
|---|---|---|
| The candidate rule drowned the owner | 400–600 candidates per product; 11–30% real questions; most were states the main path already passes through, later lifecycle states, and screen/object pairs that are one fact | Main steps only; states the main scenario enters are not candidates; object states only one transition away from the state at that step; screen states bound with `when` fold into their object or condition |
| It missed the branches that matter | 33–41% of written extensions answered no candidate: another person acts or doesn't, outside systems, the AI's own choices, permissions, deadlines | Actors with kinds; `silent:`, `agent:`, `external:`, `permission:` candidates; `timer`/`external` transitions |
| Writing extensions raised the open count | +25% candidates from extension steps (trip planner) | Candidates from main steps only |
| No way to show two people's screens | "Maya shares while Omar views"; scenarios rejoining onto the wrong person's device | `viewer`, `views` |
| Rules closed candidates where they were wrong | The offline rule wrong in 5 of 11 messenger use cases; 8 of 27 closures wrong in the AI chat app | `appliesTo`, key patterns, per-use-case override shown in the UI |
| Step meaning unclear | `screen` was the start in one example step and the result in another | `screen` is where the action happens; `ends` is the result |
| Loops, any-step failures, shared sub-flows | 13–25 backward rejoins per product; "crash at any step" written as rules; "package missing" written four times | Backward `rejoin`, `repeat`, `at` range and `*`, `include`, `end.continues` |
| Coverage read as progress | "8 of 57 decided" with 11 extensions written; 51 of 57 after dismissing noise | Extensions, open and dismissed shown separately |
| Persona candidates were noise | 28 persona candidates in the IDE, none useful | Dropped; `permission:` replaces them |

Deferred (real, but each widens the model a lot): object instances and collections (a cart of lines in different states), several state dimensions on one object, a mode × command table for tools like IDEs, settings as an entity, and steps that are explicitly concurrent. The use-case model fits transaction-shaped work well and the core edit-run loop of an IDE poorly; Journeys targets the former.

## Testing

- `node --test`, as today.
- Model: scenario derivation (rejoin forward and back, end, continues, nested, `after`, range and `*`), candidates per kind, decision status (decision, scoped rule and pattern, derived handled), unreached and uncaused (bound and external states, timer and external transitions, `from` omitted), Inbox item keys and de-duplication, coverage numbers on the example.
- The five stress-test models (team messenger, AI chat, clothing store, trip planner, IDE) are kept as fixtures; tests pin their candidate counts so a change to the rule shows its effect.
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
- Personas and actors are separate: personas have goals and roles; actors (agent, external, timer) have a kind; `system` stays built in.
- (Revision 2) The candidate rule, the step and extension semantics and the rule scoping in "Stress test folded in".
- Requests are git-ignored; drafts and the log are not.
- Accept never commits.
- `split` and `join` are dropped with the old formats.
- (Decided by the owner) The git batch is dropped this round; comments stay.

## Left to the builder

- Component structure, routing, state management inside the Preact app.
- The exact file-watching and SSE implementation.
- How the Map lays out many lanes at one step (wrap, scroll, collapse by default).
- How Definition presents extensions and decisions.
- Undo depth and how long Undo is offered.
- Error and empty states not described here, following the visual rules.
