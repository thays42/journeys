# Journeys as a product model: design

Date: 2026-12-09 (revision 7: 2026-12-10)
Status: draft for approval

Mockups: the canvas "Journeys: product model explorer mockups" (https://claude.ai/artifact/DCpi9P8AkzcD3jpJUxRVUW).
The design has been tested by modelling products in it: see "Stress tests folded in" at the end.

## Intent

Journeys becomes a product development environment: an IDE whose model is the product, not the code.
The owner builds a model of a product (personas, goals, use cases, screens, objects) and then builds the product with an agent (Claude), working inside that model.

Today Journeys stores single paths ("journeys") and names them by goals.
Nothing holds the goal itself, the set of paths under it, or the points where paths split.
So error states, alternate paths and conditions such as offline go unmodelled, and nothing says they are missing.

This round fixes the model and makes completeness visible:

- a use case holds a main scenario and its extensions (branches); scenarios are derived paths;
- screens and objects have states; conditions, personas and other actors are named;
- from these, the model computes which branches each use case may need (candidates), and tracks a decision for each;
- the explorer shows the model through several lenses, and an Inbox lists what needs the owner;
- the owner edits text in place, and asks Claude for anything that touches several things; Claude answers with drafts the owner accepts or rejects.

There are no users other than the owner. No migration is needed: the example is rewritten, and old formats can be dropped.

## Goals

1. A model with these entities: Persona (with roles), Actor (agent, external system, timer, person), Goal, Use case (main scenario, extensions, decisions), Screen (with states), Object (with states and transitions), Condition, Rule.
2. Derived data, computed deterministically: scenarios, candidates, coverage, unreached screen states, uncaused transitions, Inbox items.
3. An explorer with these screens: Inbox, Coverage, History, Use cases, Use case (Definition, Walkthrough, Map), Screens, Screen, Objects, Object, Conditions.
4. Editing as decided (option C): text in place, simple additions directly, everything else through Claude as drafts.
5. A file queue between the explorer and a Claude Code session: requests in, drafts and replies out.
6. The todo example rewritten in the new model, with Sam and Alex and list sharing.
7. Journeys modelled in itself (`.journeys/` at the repo root) as the first real use, once the above works.

## Non-goals (this round)

- Tests and drift for every scenario. Export, drift and Live keep working on each use case's main scenario only.
- Features or capabilities as entities, success metrics, usage data. Later rounds.
- A "build this screen" action. The implement loop is unchanged this round.
- The server calling Claude itself (Agent SDK). The queue is designed so this can be added behind it later.
- Migration of old `journeys/` folders or `journeys.json`.
- The git batch: New / Changed / Removed markers, the Before | After switch, `journeys batch`, `build --compare`, the `batch:` keyword and column, and `/git/<sha>/` serving. Drafts carry the review loop this round.
- Deferred model features (see "Stress tests folded in"): collections (a cart of lines each in its own state), several independent state sets on one object, visibility per persona (a private account the others cannot see), a full mode × command table for tools such as IDEs (this round has only the `mode` flag on an object), settings as an entity, explicitly concurrent steps, leaving an extension in the middle of a step.

## Anti-goals

- **Model rot.** Every entity must drive a view, a derived count, a check, or something executable. An entity that only stores text does not go in.
- **Claude's guesses passing as facts.** Anything Claude wrote that the owner has not reviewed must look different everywhere it is shown.
- **Silent writes.** Nothing changes the spec without the owner seeing what it writes: an in-place edit names its file; Accept lists what it changes and the count changes.
- **Being bound to the agent for small fixes.** Every text field the owner reads, the owner can edit without Claude.
- **Ceremony for small products.** A tip calculator must stay a few lines per use case. Everything not needed has a default, and a product can stop at any layer (see Layers).

## Constraints

- Node 18+, no npm dependencies. The UI library is vendored into the repo (see Approaches).
- No build step: the browser loads ES modules directly, as today.
- `journeys build` still writes one self-contained HTML file. That file is read-only: no editing, no queue. Readers can still leave comments in it, as today.
- `serve` listens on 127.0.0.1 by default; writes are accepted only from the page (JSON content type, matching Origin), as `/__review__` does today. The served page is for the owner only.
- The model lives in JSON files under `.journeys/`, one file per use case, so diffs stay small and Claude can edit one use case without loading the rest.
- Screen previews (`screen-client.js`, the `#je=` hash and `postMessage` protocol) and beats (`src/beats.js`) carry over.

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
| Sub-function | A use case that other use cases include; it has no goal of its own | |
| Main scenario | The ordered steps when nothing goes differently | happy path |
| Extension | A branch: at a step, under a condition, alternate steps that rejoin, end, or continue in another use case | alternate flow, variant |
| Scenario | A derived path: the main scenario with one extension substituted | |
| Actor | Who or what acts in a step: a persona, an agent (AI or bot), an external system, a timer, a person who is not a persona, or `system` (the product's own back end) | |
| Viewer | The persona whose screen a step shows | |
| Candidate | A question the model asks of a use case ("what if …?"), computed from the model | cell |
| Open | A candidate with no decision, no extension answering it and no rule closing it | |
| Decision | The owner's answer to a candidate: `not-applicable` (with a reason), `elsewhere` (another use case answers it), `open` (keep asking, even if a rule would close it) | |
| Unpredicted | An extension that answers no derived candidate: a branch the rule did not foresee | |
| Draft | Claude's proposed change, not yet in the spec | proposal, proposed |
| Missing | A screen with no preview | gap, to build |
| Unreached | A screen state no scenario shows | |
| Uncaused | An object transition no scenario takes | |
| Unreviewed | Something Claude wrote that the owner has not reviewed | estimated, unconfirmed |

## The model

### Files

```
.journeys/
  project.json             project, surfaces, personas, actors, goals, groups, screens, objects, conditions, rules, extensions (product-wide), fixtures, app
  use-cases/<id>.json      one use case per file; file name = id
  requests/<id>.json       requests to Claude (git-ignored)
  requests/.worker         heartbeat of the Claude session working the queue (git-ignored)
  drafts/<id>/             one folder per draft (see Drafts)
  history.jsonl            accepted, rejected and undone drafts, direct edits, replies, one JSON object per line (git-ignored)
  later.json               Inbox items the owner set aside ("not this round")
  .serve-state.json        hashes of the model files as serve last wrote or saw them (git-ignored)
  notes/                   interview notes and the interview question list
  review/comments.json     review comments
  runs/                    test runs, as today (git-ignored)
  theme.css                optional, as today
```

`journeys/` (the old one-file-per-journey folder) and `journeys.json` are no longer read.

### Defaults and what is required

The smallest valid use case is an id, a title and steps, each with an action. A step by `system`, a timer or an outside actor may have only a `response`. Everything else is optional or has a default:

| Field | Default |
|---|---|
| step `id` | written by the tool on first save (`s1`, `s2`, …; never renumbered) |
| step `actor` | the previous step's actor; on step 1, the only persona, else the use case's first persona |
| step `surface` | the screen's `surface`, else the only surface, else the previous step's |
| step `screen` | the previous step's `ends.screen`, else its `screen`; none in a layer-0 use case |
| an extension's first step | "previous step" is the step at `at`: its actor and surface; its `screen` (`mode: instead`) or where it ends (`mode: after`) |
| use case `personas` | the goal's personas, else the only persona |
| use case `goal`, `group` | none; with no goals, the Use cases list groups by product area; `group` is read from the id `uc-<group>-<nn>` |
| `status` | `wanted` |
| `personas`, `actors`, `goals`, `objects`, `conditions`, `rules`, `groups` | empty; `init` writes none of them |
| screen `states` | one default state; a screen named by a step but not declared is created on save |
| screen `status` | derived: missing when it has no preview |

### Layers

A model starts light and gets heavier as the product settles, the way a program gains types. Each layer is optional. A use case's layers are read from what it contains; there is no setting.

| Layer | Written | Turns on |
|---|---|---|
| 0. Sketch | use case title, `trigger`, `outcome`; steps with `action` (and `response`); extensions with `at`, `when`, steps and `end` | scenarios, the Map, a text Walkthrough, Unpredicted |
| 1. Screens | `screen` on steps; screen states | previews, Live, missing screens, unreached states, screen questions |
| 2. People and systems | more than one persona, actors, `uses`, `requires`, `inputs`, `optional`, `checks` | `silent:`, `agent:`, `external:`, `permission:`, `input:`, `limit:`, `backout` |
| 3. Objects | `transitions` on steps, `start.objects` | object questions, uncaused transitions, the Object lens |
| 4. Conditions and rules | conditions, rules | condition questions; one decision closing many |

- **Missing means unknown, not none.** A use case with no objects is not asked object questions, and it is not shown as having none. Coverage and the Use cases list show the layers a use case has as chips, and a missing layer as "not modelled", never as zero open.
- **Strict.** `"strict": true` on a goal or a group makes each missing layer an Inbox item ("Checkout: objects not modelled"). Use it where the product is settled.
- **New questions come together.** When a change to the model adds candidates in use cases the owner has not touched (the first object, a new condition), they arrive as one Inbox item, "List added: 14 new questions in 5 use cases", not as 14 rows. Opening it lists them; until then they do not count in the rail.
- **Claude proposes the next layer** when the text supports it: a noun named in three use cases with no object ("the order"), a screen named in prose but not declared, "if offline" in an extension's `when`. Each proposal is a draft.
- Layer 0 is enough for a first interview. In every test, the modeller's own judgement at layer 0 wrote most of the extensions; later layers add the questions people miss. Objects (layer 3) found the most new real questions; screens (layer 1) the fewest. For a small product, stop at layer 2 plus the one or two objects that matter.

### project.json

```json
{
  "surfaces": {
    "phone": { "label": "Phone" },
    "desk":  { "label": "Desk app" }
  },
  "personas": {
    "sam":  { "label": "Sam",  "description": "Owner of the lists", "roles": ["owner"] },
    "alex": { "label": "Alex", "description": "Sam's partner, edits shared lists" }
  },
  "actors": {
    "push":  { "label": "Push service", "kind": "external", "askOnce": true },
    "clock": { "label": "Clock", "kind": "timer" }
  },
  "goals": {
    "promises":  { "title": "Stay on top of what I've promised people", "personas": ["sam"] },
    "household": { "title": "Run the household together", "personas": ["sam", "alex"] }
  },
  "screens": {
    "Share sheet": {
      "surface": "phone",
      "states": {
        "contacts":       { "label": "Contacts", "default": true },
        "not-on-todo":    { "label": "Person not on Todo" },
        "offline":        { "label": "Offline", "when": "condition:offline" },
        "already-shared": { "label": "Already shared", "when": "object:list:shared" },
        "searching":      { "label": "Searching", "ask": false }
      }
    }
  },
  "objects": {
    "list": {
      "label": "List", "description": "A named set of tasks; can be shared",
      "states": { "private": {}, "shared": {}, "archived": {}, "deleted": { "final": true } },
      "transitions": [
        { "from": "none",     "to": "private" },
        { "from": "private",  "to": "shared" },
        { "from": "shared",   "to": "private" },
        { "from": "shared",   "to": "archived" },
        { "from": "*",        "to": "deleted" },
        { "from": "archived", "to": "deleted", "cause": "timer" }
      ]
    }
  },
  "conditions": {
    "offline":   { "label": "Offline", "surfaces": ["phone", "desk"] },
    "first-run": { "label": "First run", "concerns": ["group:onboarding"] },
    "plan":      { "label": "Plan", "values": ["family", "free"], "concerns": ["object:list"] }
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
  },
  "extensions": [
    { "id": "crash", "at": "*", "when": "The app crashes.", "appliesTo": { "surfaces": ["phone"] },
      "steps": [ { "id": "c1", "actor": "system", "action": "Restart.", "response": "Unsaved text is restored.", "screen": "List" } ],
      "end": { "rejoin": "resume" } }
  ]
}
```

- **Personas** are the people the product serves. `roles` name what they may do; a step's or a screen's `requires` names a role.
- **Actors** are everything else that acts. `kind` is:
  - `agent`: an AI model or a bot that decides what to answer. It can refuse, be wrong, answer in part, or not answer.
  - `external`: a system the product does not own (payment processor, carrier, insurer, a third-party bot). It can be slow, fail, or disagree.
  - `timer`: time passing, a deadline.
  - `person`: someone who acts but is not served by the product (a partner company's admin).

  The actor `system` (the product's own back end) is built in.
  `askOnce: true` on an external or agent actor asks "slow, fails or disagrees" once per use case (key `external:<actor>`), not at every step that uses it. Use it for an engine the product calls all the time (an R session, a search index).
- **Instances of a persona.** A step's actor may be `"patient#other"`: another person with the same persona (the patient who cancels and frees a slot). It counts as a different party for `silent:`.
- **Screen states** may be bound with `when` to an object state (`object:list:shared`), a condition (`condition:offline`) or a condition value (`condition:plan=free`): the state is that fact seen on this screen. `"ask": false` marks a state that is a mode of the screen, not a question (searching, selection, editing): it is never a candidate. A screen may be `"external": true` (a page the product does not own: a payment page, an identity provider, a terminal): it is never missing or unreached. A screen may `requires` a role: only that role reaches it. A screen may have `kind`: `confirm`, `prompt` or `sign-in` (a gate the user can back out of).
- **Objects**: a state may be `final`. `"mode": true` marks an object whose states are modes the product is in rather than results of what the user does (an R session: idle, busy, debugging; a connection). A mode object is asked only what timers, outside systems and derived facts can do to it, never every exit the user could take. A transition has:
  - `from`: a state, `"none"` (the object is created), or `"*"` (any state that is not final); `except` lists states `*` leaves out;
  - `to`: a state, or `"none"` (the object is destroyed); `to` may equal `from` (rescheduling changes the time, not the state); such a transition asks nothing by itself;
  - `cause`: `actor` (default: a step takes it), `timer`, `external`, or `derived` with `on` (another fact: `"on": "object:draft:accepted"`). Timer and external transitions may name `surfaces` where they can happen. A transition may list several causes.
- **Conditions** are facts about the world, the device or the account, not about one object. `surfaces` limits a condition to use cases on those surfaces. `concerns` (a list of `object:`, `screen:`, `actor:`, `group:` references) limits it to use cases that change that object, show that screen, use that actor, or are in that group. `values` makes the condition a setting with several values; the first is assumed in main scenarios.
- **Conditions with no scope.** A condition that truly applies everywhere sets `"everywhere": true` and is asked in every use case; otherwise it needs `surfaces` or `concerns` before it is asked.
- **Rules** decide candidates for many use cases at once with one sentence. `decides` is a candidate key or a pattern (`object:order:*`, `external:carrier@*`). `appliesTo` limits it by `groups`, `goals`, `useCases`, `surfaces` (all given must match). A rule with no `decides` is an **invariant**: a statement drafts must not break; `validate` checks the ones it can.
- **Decisions on screen questions** live in `project.json` under `decisions`, because a screen question is asked once per screen (see Candidates).
- **Product-wide extensions** in `project.json` (`at: "*"`, with `appliesTo`) are written behaviour that can happen at any step: steps the user sees. They appear in every use case they apply to, as one collapsed lane and one scenario, and they are handled by definition. Their first step answers object, screen and condition keys in every use case they apply to. A use case turns one off with a decision `not-applicable` on `extension:<id>`. Choose a rule when one sentence decides it ("offline, lists are read-only"); choose a product-wide extension when there are steps to show (crash and restore).

### Use case file

```json
{
  "id": "uc-lists-01",
  "title": "Share a list with Alex",
  "goal": "household",
  "personas": ["sam", "alex"],
  "status": "wanted",
  "origin": "interview",
  "trigger": "Alex keeps asking what we need from the shop.",
  "outcome": "Both see the list; ticks on one phone show on the other.",
  "frequency": { "cadence": "rarely" },
  "start": { "seed": "lists-01", "objects": { "list": "private" } },
  "steps": [
    { "id": "open",   "actor": "sam", "action": "Open the list, tap Share.", "response": "The share sheet opens.",
      "surface": "phone", "screen": "List", "objects": ["list"],
      "ends": { "screen": "Share sheet", "screenState": "contacts" } },
    { "id": "pick",   "action": "Pick Alex.", "response": "Alex gets an invite.",
      "screen": "Share sheet", "screenState": "contacts", "requires": "owner", "uses": ["push"],
      "views": [{ "viewer": "alex", "surface": "phone", "screen": "Invite" }] },
    { "id": "accept", "actor": "alex", "action": "Alex accepts.", "response": "The list is on both phones.",
      "screen": "Invite", "ends": { "screen": "List" },
      "transitions": [{ "object": "list", "from": "private", "to": "shared" }] }
  ],
  "extensions": [
    { "id": "offline", "at": "open", "when": "There is no connection.",
      "steps": [ { "id": "o1", "action": "Tap Share.", "response": "Share is greyed out: needs a connection.",
                   "screen": "List", "ends": { "screen": "Share sheet", "screenState": "offline" } } ],
      "end": { "outcome": "failure", "text": "Not shared." } },
    { "id": "no-account", "at": "pick", "when": "Alex has no Todo account.",
      "steps": [ "...two steps..." ],
      "end": { "rejoin": "next" } },
    { "id": "archived", "at": "open", "when": "The list was archived.",
      "start": { "objects": { "list": "archived" } },
      "steps": [ "...Share is not offered; Sam can restore the list..." ],
      "end": { "outcome": "failure", "text": "Not shared." } },
    { "id": "no-answer", "at": "accept", "when": "Alex doesn't answer the invite.",
      "steps": [ "...Sam sees \"Invite sent 3 days ago\", can resend or cancel..." ],
      "end": { "outcome": "failure", "text": "Not shared yet." } },
    { "id": "already", "at": "open", "when": "The list is already shared with Alex.",
      "steps": [ "...Share sheet shows Alex as a member; Sam can stop sharing..." ],
      "end": { "outcome": "success", "text": "Nothing to do." } }
  ],
  "decisions": {
    "object:list:deleted":   { "decision": "open", "reason": "Deleting while the invite is pending needs its own answer.", "by": "owner" },
    "permission:owner@pick": { "decision": "elsewhere", "useCase": "uc-lists-03", "by": "owner" },
    "external:push@pick":    { "decision": "not-applicable", "reason": "The invite also shows in the app; push is a nicety.", "by": "claude", "reviewed": false }
  }
}
```

**Steps.** A step keeps every field it has today (`actor`, `action`, `response`, `surface`, `screen`, `state`, `beats`, `checks`, `highlight`, `note`, `ext`), and has:

- `id`: stable within the use case; every reference to a step uses it (`at`, `rejoin`, decision keys, comments, request scope). Display numbers (1, 2, 3; 2a, 2a.1) are derived from position and never stored.
- `screen`, `screenState`: **where the action happens**, the screen the actor sees when acting.
- `ends`: `{ surface, screen, screenState }`, where the step leaves the viewer, when it differs.
- `viewer`: whose screen this is, when the actor is not a persona. Defaults to the previous step's viewer; on step 1 it must be given if the actor is not a persona.
- `views`: other screens at the same moment, each `{ viewer, surface, screen, screenState }` (another person's, or the same person's second screen). `views` never make candidates.
- `objects`, `transitions`. A transition's object may name an instance: `"object": "draft#new"`. Instances are tracked separately within a scenario; candidates are per object type. A step may take several transitions of one object in order (`none → sending → sent`).
- `uses`: external or agent actors the step depends on without them being its actor ("Click Push" uses `git-host`).
- `inputs`: fields the actor enters (`["bill", "people"]`).
- `requires`: a role the actor needs.
- `optional`: the actor may skip this step (a prompt, an optional field).
- `include`: a use case id (usually a sub-function), with optional `from` and `to` step ids. The step stands for that part of the included main scenario: shown collapsed; object states continue from the included path's end; the included use case's candidates are asked there, not here.

An extension's steps have the same shape, so beats and previews work on them unchanged.

**Extensions.**

- `id`: stable, short (`offline`, `no-answer`). Cockburn labels (`1a`, `3b`, `2a.1a`, `*a`) are derived for display.
- `at`: a step id, a step id inside an extension (nested), a range `"pick..accept"`, a list of step ids, or `"*"` (any main step). A list derives one scenario per member.
- `start`: `{ "objects": …, "conditions": … }` when the extension begins from a state the main path is not in at that step (the appointment is already within 24 hours; there is no repo). The walk takes it from there.
- `mode`: `instead` (default: the extension replaces step `at`), `after` (step `at` happens, then the extension), or `alter` (step `at` happens with its state changes, but differently: the extension's steps replace its action, response and screens, and do not repeat its transitions).
- `end`: one of
  - `{ "rejoin": <step id> }`: any step, earlier ones included (go back); `"next"`: the step after the one where the extension left (for a range, list or `*`, after the step it left at; `"resume"` is the same); `"retry"`: the step where it left, again. Prefer `next` and `retry` to a step id: they survive inserting and reordering steps;
  - `{ "outcome": "success" | "failure", "text": "..." }`;
  - `{ "continues": "<use case id>", "outcome": "...", "text": "..." }`: the path carries on in another use case; the outcome is optional.
- `answers`: candidate keys this extension answers that the rule cannot see from its first step (most are derived; see Candidates). Any key kind may be listed; use it for keys the first step cannot show (`variant:`, `input:`, `external:`, `silent:`, `agent:`, `permission:`, `limit:`, `race:`, `backout`), and when accepting a position suggestion. A key here that the rule does not generate is allowed: the extension then counts as unpredicted, with that key as its label, and `validate` lists the key.
- `on`: a condition key, when the extension is "when this condition holds" (`"on": "condition:offline"`).
- `frequency`, `status` (`exists` or `wanted`), like a use case.

**Use case fields.** `goal` (one), or `level: "subfunction"` (no goal; not listed under personas; meant to be included). `trigger` (a string or a list, each item with its own `frequency` and `evidence`), `frequency` with `cadence` and `rate`, `evidence`, `statusNote`, `origin`, `start`, `test` carry over from today. `touches` is dropped. `repeat` marks loops in the main scenario: `[{ "from": "edit", "to": "look", "until": "The plot answers the question." }]`.
`variants` names data the user picks that changes the path: `{ "reason": ["check-up", "follow-up", "telehealth"] }`; the first value is the main scenario's.
`start.objects` gives each object's state when the use case starts (`"none"`: it does not exist yet). `start.conditions` gives conditions assumed (`["signed-in"]`) or condition values (`{ "plan": "family" }`).

**Decisions.** `not-applicable` (with `reason`), `elsewhere` (with `useCase`: the question is real here and that use case answers it), or `open` (with `reason`: keep it open even though a rule or a coincidental extension would close it). Each has `by` (`owner` or `claude`) and, when `by` is `claude`, `reviewed`. There is no stored `handled` or `rule`: both are derived. Reopening a decision deletes it.

**Unreviewed.** Claude writes the model only through drafts, so the owner reviews everything Claude writes once, at Accept. Two things stay marked after that: decisions and frequencies Claude marked as guesses inside a draft (`"by": "claude", "reviewed": false`), and files Claude changed outside the queue (shown as "Changed outside Journeys" in the Inbox until the owner marks them seen). The first model after an interview arrives as a draft, so it is reviewed like any other.

### Modelling guide

Two modellers given the same brief made different choices at the same forks. The guide settles them; the `author` and `interview` skills follow it.

| Fork | Rule |
|---|---|
| Use case or extension | An extension shares the use case's goal and main actor. Another persona doing something for their own goal (front desk overrides a fee) is its own use case; the extension ends with `continues` into it. |
| Object state, condition, variant or screen state | **Object state**: the object behaves differently and something causes the change (`appointment: booked → within-24h`, cause timer). **Condition**: a fact about the world, device or account, not about one object (offline, plan). **Variant**: data the user picks that changes the path (visit reason). **Screen state**: only how one screen looks; bind it with `when` if it shows one of the above. |
| A wait | If someone else must act next, make them the actor of the next step (gives `silent:`); another person with the same persona is `persona#name`. If time decides and something changes, use a `timer` transition. If time decides and nothing changes (a reminder), make the timer the actor of a step with the persona as `viewer`; the persona's next step then gives `silent:`. |
| A shared moment (a chat turn, a payment) used by many use cases | A sub-function, included. Its branches are asked and answered once, there. |
| Which conditions to consider | Go through this list once per product and decide each in `project.json` (add it with a scope, or don't): offline per surface; signed out or session expired; the OS denies a permission (notifications, location, camera); first run with no data; storage or quota full; another device or tab changes the same thing. |
| Rescheduling, renaming, editing | A transition with `from` equal to `to` when the object matters to the path; otherwise none. |
| A value the user enters | `inputs` when it can be empty, out of range or malformed (typed text, amounts, dates). Not a pick from a fixed list. |
| An extension that begins in another state | `start` on the extension, not a fake transition on its first step. |
| An object that is a mode (session, connection) | `"mode": true`. |
| An engine called at many steps | `askOnce: true` on the actor. |
| An outside system answering inside a step | Name it in `uses`. Make it the actor of its own step only when its answer is a separate moment the person sees. |
| A shared tail of several use cases | A sub-function, included with `from`/`to`. |
| Something that can happen at any step | One sentence decides it: a rule with a pattern. Steps to show: a product-wide extension with `appliesTo`. |
| Marking an extension as the answer | Let its first step show it (the state it ends in, the screen it ends on). Use `on` for a condition. Use `answers` only for keys a step cannot show. |
| One use case continues another | `continues`, also for the same persona, when the rest is already a full use case; add `outcome` when this path is finished either way. |
| A screen state that is a mode (searching, selecting) | `"ask": false`. |

## Derived data

All derived data is computed in `src/model.js` (shared by CLI, server and explorer), never stored.

### Scenarios

One for the main scenario, plus one per extension: the main steps up to the step before `at` (or up to and including `at` when `mode` is `after`), the extension's steps, then the steps from `rejoin` on, the end, or the link to the continued use case.
For a range or `*`, the scenario leaves at the first step it names; for a list, there is one scenario per member. `rejoin: "next"` returns to the successor of the step it left at; `"retry"` to that step.
A rejoin to an earlier step plays the steps from there to the end once more; it does not loop. Instances created again on the replay are fresh.
An extension with `start` sets those object states and conditions before its first step.
A nested extension's scenario includes its parent extension's path.
A product-wide extension makes one scenario per use case it applies to.
Each scenario is walked: each object instance's state starts from `start.objects` and follows each transition; a transition whose `from` disagrees with the walked state is a `validate` warning, and a transition with `from` omitted takes the walked state.

### Candidates

Candidates come from the **main scenario only**, so writing extensions never adds open items. Each asks one question.

Walking the main scenario (states as above). Steps inside an `include` raise nothing here: the sub-function asks them once.

| Key | Asked | Anchor |
|---|---|---|
| `object:<o>:<c>><s>` | **Other ways out.** At every transition the main path takes out of a state `c` (including middle states inside one step), each other transition `c → s` (also `* → s`), within the transition's `surfaces`. For a `mode` object, only timer, external and derived ones. | the step taking the transition |
| `object:<o>:<c>><s>` | **While held.** For every state `c` the object sits in between steps, each `timer`, `external` or `derived` transition `c → s` (within its `surfaces`), and each `actor` transition that some other party takes in another use case (someone else acts on it meanwhile). | the step where it entered `c` |
| `object:<o>:<s>` | **Already moved.** For each object in `start.objects` in state `c`: each transition `c → s` the main path does not take (any cause; for a `mode` object, not `actor`). | the first step that touches it |
| `object:<o>:<s>` | **Not yet.** For each object in `start.objects` in state `c`: each `s` with a transition `s → c` caused only by a timer, outside system or derived fact (it may not have happened yet); not for `mode` objects. And the `to` of the main path's first transition of that object (it is already done). | the first step that touches it |
| `race:<o>:<s>` | **Time or someone else first.** The step takes `c → s` by a transition that also has a `timer` or `external` cause (the quiz is submitted, or time runs out). | that step |
| `object:<o>:none` | **There is none.** An object in `start.objects` in state `c` that is created (`none → c`): it may not exist yet (nothing to review). | the first step that touches it |
| `object:<o>:<s>` | **Already exists.** An object in `start.objects` as `none` that the path does not create: each `s` with `none → s` (an enrolment, an accommodation already there). | as above |
| `reverse:<o>:<t>><c>` | **Takes it back.** The path takes `c → t` (a creation `none → t` included), an `actor` transition `t → c` exists, the path does not take it later, and neither `object:<o>:<t>><c>` nor `object:<o>:<c>` is already asked here (undo, reopen, unshare, forget). Not for `mode` objects. | that step |
| `after:<o>:<s>` | **Afterwards.** For each object the path changes, the actor transitions out of the state it ends in (edit after saving, delete, leave). Not for `mode` objects, not if already asked. | the last step |
| `backout@<step>` | **Backs out or skips.** A step by a persona that is marked `optional`, is the first of a run of steps on an external screen, or is on a screen of `kind` `confirm`, `prompt` or `sign-in`. Not on steps by `system`, a timer or an outside actor. | that step |
| `object:<o>:<s>` from a screen | A screen state bound to an object key asks that key, when the use case changes or holds that object; otherwise it asks nothing here. | that step |
| `condition:<c>` | Only for a condition with `"ask": "per-use-case"`: in each use case in its scope (`surfaces`, `concerns`, `everywhere`) where it is not assumed in `start.conditions`. Every other condition is asked once per product; see below. A condition with no scope is one Inbox item, "Where does this apply?", until scoped. | first step in scope |
| `condition:<c>=<v>` | Each non-first value of a condition with `values`, when in scope. | as above |
| `variant:<name>:<v>` | Each non-first value of a use case's `variants`. | the use case |
| `silent:<party>@<step>` | A step by a persona (or persona instance) when the last party to act other than `system` was someone else, and the persona did not act in the previous step: a wait. Notifications and system steps between do not remove it. | that step |
| `agent:<actor>@<step>` | The first step of each run of steps by an agent, or a step naming it in `uses`: "it refuses, is wrong, answers in part, or doesn't answer". | that step |
| `external:<actor>@<step>` | Each step whose actor is external or that `uses` one: "it is slow, fails, or disagrees". `external:<actor>` once per use case for an `askOnce` actor. | that step; the first use |
| `permission:<role>@<step>` | A step `requires` a role that one of the use case's or goal's personas lacks, and the step's screen does not itself require that role. | that step |
| `input:<field>@<step>` | Each field in a step's `inputs`: "empty, out of range, or malformed". | that step |
| `limit:<id>@<step>` | Each limit in a step's `checks` (see Limits): "the limit is reached". | that step |
| `edit:<o>` | The path holds an object that has an `actor` self-transition (`active → active`, renew, change the time): "they change it again". | the step that holds it |

A key is made once per use case (its first anchor). Object questions have two key shapes. A **move** (other ways out, while held) is `object:<o>:<c>><s>`: while the object is `c`, it may become `s`. A **start state** (already moved, not yet, there is none, already exists, a bound screen state) is `object:<o>:<s>`: at the start, or on that screen, the object may be `s`. Before 0.6 both shapes were `object:<o>:<s>`, so the first question found hid the others and one decision closed all of them; `journeys migrate` rewrites older keys in decisions, extension answers, requests and drafts. An extension that shows the object reaching `s` (its first step's transition, its `start`, or a bound screen state) answers both shapes for `s`. A rule that names `object:<o>:<s>` decides every move into `s` as well. Rules and decisions can address a family with patterns (`silent:*`, `external:carrier@*`). Product-wide extensions are not candidates; they are handled where they apply. A transition whose `from` equals its `to` asks no `object:` question anywhere (other ways out, while held, already moved); it asks `edit:` instead.

**Limits.** `project.json` may hold `"limits": { "max-stay": { "label": "Maximum stay in the zone", "about": "object:session" } }`. A step lists the limits it enforces in `checks`. Limits belong to layer 2. They hold numbers and thresholds that the model otherwise had no place for (maximum stay, daily transfer limit, loans per card); the value itself lives in the label or the product, not in the model.

**Conditions are asked once per product.** "Offline", "signed out", "notifications denied" are asked as one question each: "How does the product behave offline?". It is answered, in this order, by a decision in `project.json`, a product-wide extension, or a rule with no `appliesTo`. An extension `on` it in one use case is an exception there, not the answer for the product. Choosing "It varies by use case" sets `"ask": "per-use-case"`, and the question is then asked in each use case in scope. In every test, conditions asked per use case were the noisiest layer; most were closed by one product rule.

**Screen questions are asked once per screen, not per use case.** For each screen some main step shows, each state that is not default, not `ask: false`, not bound with `when`, and not shown by any main scenario is one question, `screen:<sc>:<st>`, on the Screen page and in Coverage under the screen. It is handled when any scenario (any use case's extension, or a product-wide extension) shows it; otherwise it is decided once, in `project.json`. A screen used by twelve use cases asks its states once, not twelve times. An extension whose only match is a screen state that no main scenario shows is counted apart as "screen only", not as predicted: the state was most likely declared for that extension.

**Status**, in order:

1. a decision in the use case (`not-applicable`, `elsewhere`, `open`);
2. **handled**, if an extension answers it: it lists the key in `answers`; or its **first** step ends in that object state (the last state of each object in the step, not states passed through; this also answers the `after:` key, and the `reverse:` key of that transition) or ends on that screen state (`ends`, else `screen`), or a state bound to the key; or its `on` is the key; or its `start` puts the object in that state (which also answers `after:` for it) or assumes that condition (a list or a map). Every transition of the first step counts, not only each object's last. The first step's starting screen state (`screen`, `screenState`) counts as well as where it ends; when the first step ends on a `confirm` or `prompt` screen, the second step is read too, except for a state the main path itself reaches.
   **Suggested by position.** An extension that answers no key by the above, at a step that anchors open step keys (`silent:`, `external:`, `agent:`, `input:`, `limit:`, `race:`, `backout`, `permission:`), is shown beside them as a suggestion: "Does 3a answer *Alex never answers*?" with Yes (adds the key to `answers`) and No (stores nothing). A suggestion does not handle the key and the extension stays unpredicted until the owner says Yes. In holdout 3, 53 of 75 judged links were wrong; counted as answers they hid real questions. A product-wide extension's first step answers in every use case it applies to. Later matches inside the extension are shown as "touches" for the owner to confirm, not counted;
3. a rule that applies (`rule`);
4. **open**.

A written extension beats a rule. A decision beats both, so "not here" is a decision of `open`.

### Coverage numbers

Per use case and per project, shown side by side, never as a ratio:

- **Extensions** written;
- **Open** candidates;
- **Dismissed** (not applicable, elsewhere, rule);
- **Unpredicted** extensions (answer no derived candidate). This is the measure of what the rule misses; the interview's "what else might this person want to do here?" is expected to find these. Extensions predicted only by a variant or condition value declared for them ("declared"), only by a screen state ("screen only"), or only by position ("linked") are counted apart, so the number stays honest.

The Use cases list shows Extensions and Open.

### Unreached and uncaused

Computed by walking every accepted scenario:

- A screen state is unreached when no step of any scenario (product-wide extensions included) shows it (`screen`, `ends`, `views`). Binding does not make a state reached: something must show it. A default state is reached when its screen is shown with no state. External screens and `ask: false` states are never unreached.
- A transition is uncaused when its cause is `actor` and no scenario takes it. Timer, external and derived transitions are never uncaused; one whose `from` state no use case ever holds is listed as "never asked".

### Inbox items

One list, each item with a stable key, a kind, a status and actions that clear it. Items group so the list stays short: all open branches of one use case are one row ("6 open branches in Plan the week"), opening into Coverage.

| Kind | Key | Cleared by |
|---|---|---|
| Draft ready or stale | `draft:<id>` | Accept, Accept the rest, Reject, Re-draft |
| Request waiting, stalled, failed, or asking | `request:<id>` | Answer, Decide (closes the branch it asks about), Cancel, Retry |
| Reply from Claude | `reply:<request id>` | Mark read |
| Open branches of a use case | `branches:<use case>` | Decide in Coverage, Ask Claude to draft them. Branches kept open on purpose (a decision `open`) are counted apart and do not keep the row |
| New questions from a model change | `new:<change id>` | Show them (they join their use cases' rows), Later |
| Missing layer in a strict goal or group | `layer:<use case>:<layer>` | Ask Claude to draft it, Not strict here |
| Next layer proposed by Claude | a draft | as drafts |
| Unreviewed Claude values of a use case | `unreviewed:<use case>` | Review all, review one, change |
| Changed outside Journeys | `outside:<file>`, or `outside:git` for many files at once | Mark seen |
| Goal with no use case | `goal:<goal>` | Propose use cases, Plan an interview |
| Condition with no scope | `scope:<condition>` | Set scope, Applies everywhere, Make it a product-wide extension |
| Unreached screen state | `state:<screen>:<state>` | Draft an extension, Mark as mode, Remove the state |
| Uncaused transition | `transition:<object>:<from>:<to>` | Propose a use case, Set its cause (timer, external, derived), Remove the transition |
| Review comment | `comment:<id>` | Mark addressed (Reply and Ask Claude keep it open) |
| Drift | as today, main scenario only | Clears on the next passing run; Run drift, Ask Claude to fix the app, Ask Claude to fix the spec |

When one key is open in three or more use cases (`condition:offline`, `external:payments@*`), the Inbox shows it as one row, "Offline is open in 12 use cases", with Decide for all (a rule) and Open each. New questions from a model change are grouped the same way, by key as well as by change.
An unreached state that is also an open branch is one item. Items other than drafts, questions and replies can be set aside with **Later** (stored in `later.json`, shown under a Later filter with Bring back). A grouped row comes back when a new key joins it; any other item when its key changes. Items set aside do not count in the rail.
Ordering: drafts, questions and replies first, then by the use case's frequency.

## Editing and the queue

### What the owner edits directly

In place, with a pencil (and the field focusable by keyboard): titles, triggers, outcomes, step action and response, extension `when`, goal titles, persona labels and descriptions, screen state labels, object state labels, condition labels, rule text, the reason on a decision.
Added directly: a persona, an actor, a goal, a screen, a screen state, an object, an object state, a condition, a rule.

Set directly, with a list or a tick: a use case's level, status and frequency, its start state (object states, conditions, seed), a second trigger; a screen's required role, whether it is external, and its anchors. The Project page holds the product's name, description and subject, the `app` block and the fixtures (as JSON).

The Guide page is the in-app tutorial. It is an ordered checklist derived from the model (a persona, a goal, a use case, an extension, screens on steps, step details, an object change, a condition or actor, a preview, a decision, a rule, a request or draft). It stores no progress.
Decided directly: Not applicable (with a reason), Elsewhere (pick the use case), Keep open, Reopen (deletes a decision), Review on an unreviewed value. Coverage can select several rows and decide them at once (one reason), or turn the selection into a rule; before a rule is saved, the page shows what it would close ("closes 9 branches in 4 use cases").

Each edit is one `POST` to `serve`, which writes the one file it names and answers with the new document. A bulk decision writes each file in turn and reports any that failed.
The field says where it saves ("Saves to .journeys/use-cases/uc-lists-01.json").
If the edit's target changed on disk since the page loaded it, the save is refused and the page shows that field's two values.
If a ready draft is based on that field, the field warns before saving ("The draft 'already' changes this step; saving will make it stale").
Each direct edit is recorded in `history.jsonl` with its old value, so it can be undone from History.

**Changed outside Journeys.** `serve` keeps the hash of each model file as it last wrote or saw it (`.serve-state.json`). On start and on each change it compares: a file that differs and that serve did not write is an item; when many files change at once (a pull, a branch switch), it is one item, "The model changed in git (N files)". There is nothing to undo; git holds the history.

Written directly: a use case as a sketch (a title and one action per line), steps (add, move, delete), an extension (the step, when, its steps, how it ends; later its start and its end), and a step's details (who acts, its screen and screen state, where it leaves the person, what is entered, the object states it changes, the role it needs, the actors and limits it uses, what others see, a use case it stands for). An extension's mode and condition, personas with their roles, actors, limits and object transitions are also written directly. So are surfaces, product areas, a screen's surface, kind, route and preview, a condition's values, a rule's decides and scope, an extension's range of steps and its "continues in", and a step's beats. A use case's goal is changed directly.
Removed directly: anything nothing refers to, including an extension, a use case (the page asks once more), a goal no use case serves, a persona that holds no goal, an actor, a screen, an object, an object state, a condition, a limit, a rule, a surface and a product area. If something refers to it, the removal is refused and the message names what refers to it.

### What goes to Claude

New use case, new or changed extension, drafting answers to branches (one or many), proposing use cases for a goal, fixing drift, addressing a comment, and anything typed into an Ask box. An Ask may be answered with a reply instead of a draft ("why is this open?").

### Requests

The explorer writes `.journeys/requests/<id>.json`:

```json
{ "id": "rq-20261209-0007", "created": "2026-12-09T23:40:00Z",
  "scope": { "useCase": "uc-lists-01", "step": "open", "candidates": ["object:list:shared"] },
  "kind": "draft-extension",
  "text": "Draft an extension for: the list is already shared with Alex. Show who it's shared with and let Sam change it.",
  "status": "queued" }
```

| Status | Means | Leaves by |
|---|---|---|
| `queued` | waiting for a worker | a worker claims it → `working`; Cancel |
| `working` | claimed (`claimedBy`, `heartbeat`) | `done`; `failed`; `question`; the worker's process gone → back to `queued` (shown "stalled, re-queued"); after 2 re-queues → `failed`; Cancel |
| `question` | Claude asks the owner (`question`) | Answer → `queued`; a decision on an asked branch removes it from the scope, and `cancelled` only when none is left; Cancel |
| `done` | with `draft` (a draft id), `reply` (text), or both | Mark read (the reply moves to History) |
| `failed` | with `error` | Retry → `queued`; Cancel |
| `cancelled` | by the owner | a draft that arrives later is discarded to History |

A worker claims a request by renaming its file (`<id>.json` → `<id>.working.json`), which is atomic, so two workers cannot claim one request. The file name is the status while working; the `status` field is written only by the party that holds the file.
The heartbeat is not Claude's: `journeys queue next --wait --pid <session pid>` starts a small background process that writes `requests/.worker` every 30 seconds while that process is alive. Claude thinking for ten minutes is not a stall; the session closing is. With no heartbeat for 2 minutes, the page shows "No Claude session is listening" and the command to start one (`/journeys:work`). `done` is refused from a worker that no longer holds the claim; its draft goes to History as discarded.

### Drafts

A draft is a folder `.journeys/drafts/<id>/` with `draft.json`:

- id, request id, created, Claude's summary, the candidates it answers;
- `ops`: the changes, as operations on model entities, each with the value it expects to replace:
  - `{ "op": "add", "file": "use-cases/uc-lists-01.json", "path": "/extensions/-", "value": { … } }`
  - `{ "op": "replace", "file": "project.json", "path": "/screens/Share sheet/states/already-shared/label", "base": "Already shared", "value": "Already shared with them" }`
  - `{ "op": "remove", "file": …, "path": …, "base": … }`, `{ "op": "create-file", … }`, `{ "op": "delete-file", "base": <hash> }`.

Paths address entities by key or id (`/steps/@open/action`, `/extensions/@offline`), never by array position, except `-` for append. Unrelated edits to the same file therefore do not collide.
- `{ "op": "insert", "path": "/steps", "after": "pick", "value": { … } }` and `{ "op": "move", "path": "/steps/@pick", "after": "open" }` change order without replacing the whole list.
- `add` and `insert` expect the id to be absent: a second draft adding the same id is stale.
- Each op lists `refs`: the ids it relies on (`at`, `rejoin`, a screen, a state). An op whose ref is gone is stale even if its own target is unchanged.
- Ops are in `groups`, each with a label ("Extension already", "Screen state view-only"). A group applies whole or not at all.
- A draft lists the candidates it answers; if they are no longer open (decided, closed by a rule, gone), the draft says "nothing left to close" and stays acceptable.

| Draft state | Means |
|---|---|
| `ready` | every op applies |
| `stale` | some op's target changed (its `base` no longer matches, or its parent is gone) |
| `accepted`, `rejected`, `replaced`, `discarded` | final; recorded in History |

- **Accept**: re-checks every op at the click; applies them in order; validates the result (no unknown references, the walk still runs) and refuses with the errors if it fails; writes the files; records the ops and their inverses in History; deletes the draft folder. The confirmation shows what it writes, the items it closes and the count changes, computed by deriving the model with and without the draft. Groups can be accepted one by one at any time; what is left stays a draft. A draft that creates several use cases (the first model after an interview) is accepted per use case. Accept writes only the model, never derived data, and never commits.
- **Stale**: shown amber, with the groups that no longer apply. Actions: Re-draft (a new request with the same scope; the stale draft is `replaced` when the new one lands), Accept the rest (apply only the groups that still apply), Reject. A draft becomes `ready` again if its targets are put back.
- Drafts are not edited. To change one: Revise, or accept it and edit in place.
- **Reject**: optional reason; recorded in History with the whole draft; the item it answered stays open, carrying the reason.
- **Revise**: a new request scoped to the draft; its answer replaces it.
- **Undo**, from the toast after Accept or any time from History: applies the inverse ops if their targets are unchanged and nothing accepted later refers to what they remove; otherwise it is refused, naming what changed since, with "Ask Claude to undo it". Undoing an accept brings the draft back as `ready`.
- A draft with no request (from an interview, or typed into Claude Code) carries its own scope: the use cases and candidates it touches.

**Accepted, not opened.** A use case accepted from a draft is marked "new from Claude" in the Use cases list until the owner opens it.

The explorer shows a draft applied wherever it changes something: on the Map (blue dashed lane), in the Walkthrough (a draft scenario per extension it adds, with Accept, Revise and Reject), on the Screen and Object pages, and in the Inbox. A draft that changes main steps shows the changed main scenario as a draft scenario.

### Claude's side

- CLI: `journeys queue` with `list`, `next --wait --pid <pid>` (blocks until a request is queued, claims it, prints it, and keeps the heartbeat for that process), `done <id> [--draft <dir>] [--reply <text>]`, `fail <id> <message>`, `ask <id> <question>`.
- Skill and command: `/journeys:work` runs a loop: wait for the next request, do it with the existing skills' rules (author, interview, screens, beats), write the draft folder or a reply, mark the request done, repeat.
- Claude writes the model only through drafts, inside and outside the queue: an interview ends with a draft of the model; "add an extension" typed into Claude Code produces a draft. Direct edits by Claude are possible but show as "Changed outside Journeys".

### Live updates

`serve` watches `.journeys/` and pushes a change event to the page (Server-Sent Events). The page reloads the model and extras without losing a half-typed field, an open dialog or a selection; if what they refer to changed, the page says so on them.
When the event stream drops, the page shows "Disconnected from serve; read-only until it is back" and retries.

### Previews and screen states

A preview receives `screenState` with each step (a new field beside `screen`). A preview declares which states it draws by answering the first message with `{ "states": [...] }`; the Screen page marks states the preview does not draw as "not drawn", so a reached state that looks like the default is visible.

## The explorer

The mockups are the reference for layout and copy. Fixed rules:

### Navigation

- A rail, split in two: **Work** (Inbox, Coverage, History) and **Model** (Use cases, Screens, Objects, Conditions).
- Each rail item shows a count that means something: Inbox rows; open branches; use cases; missing screens; objects with uncaused transitions; conditions with no scope. History shows none.
- The header (breadcrumb, Go to anything ⌘K, worker status, theme toggle) and the rail stay in place while the page scrolls. Below 900 px the rail stacks above the page.
- Worker status in the header: "Claude listening", "Claude working on 1", or "No Claude session" (with the command).
- Breadcrumb: Project › Lens › (group or goal, when filtered) › item. The project name goes to the Inbox.
- A lens with nothing in it is hidden in the built file (a tip calculator has no Objects or Conditions). On a served page it stays in the rail and says "add", so the owner can add the first screen, object or condition by hand.

### Screens

- **Inbox.** The single queue (see Inbox items). Filter buttons by kind with counts, plus Later. Each row has its clearing actions.
- **Coverage.** Branch items, open by default, grouped by use case or by candidate (so one rule can close a key across use cases). Shows the four coverage numbers. Rows can be selected and decided together, or turned into a rule with a preview of its reach. Each decided row has Reopen. Keywords: `uc:`, `candidate:`, `kind:` (`object`, `reverse`, `after`, `screen`, `condition`, `variant`, `silent`, `agent`, `external`, `permission`, `input`, `limit`, `edit`, `race`, `backout`), `layer:`, `decision:` (`open`, `handled`, `not-applicable`, `elsewhere`, `rule`, `draft`), `by:`, `reviewed:`. A second tab lists **Unpredicted** extensions.
- **History.** Accepted, rejected and undone drafts and direct edits, newest first, each with what it changed and Undo where possible.
- **Use cases.** One list, grouped by Persona › Goal (default), Product area, or None, with the filter field and keywords as today. Columns: use case (title, then id), status, layers (chips: Screens, People, Objects, Conditions; a missing one is outlined, "not modelled"), extensions, open, screens (walkable or missing count). Sub-functions are listed under their own heading. No frequency column.
- **Use case.** Tabs: Definition `1`, Walkthrough `2`, Map `3`.
  - *Definition*: everything in the file, including extensions and decisions.
  - *Walkthrough*: as today (step list, stage, player, Mock | Live, Frames | Video, surface switch, the "Why this use case" panel), plus a Scenario switch. Drafts appear as blue dashed scenarios with Accept, Revise and Reject. Steps with `views` offer a viewer switch. Live and Frames | Video apply to the main scenario only this round.
  - *Map*: main steps down the left; each extension a lane beside the step where it starts, listing its steps and how it ends, rejoins or continues; open branches and drafts as lanes at their step. Lanes collapse. Extensions at a range, list or `*`, and product-wide extensions, sit in a band above step 1. Repeats and backward rejoins are back arrows. An include is one collapsed step linking to the sub-function. Steps with `views` show each viewer's screen. Every step and lane can take keyboard focus and has a pencil.
- **Screens / Screen.** Missing first, ranked as screens to build is today. A screen shows its states as tiles, with the scenarios that reach each; unreached, not-drawn and draft states marked. A state that is an open screen question has its actions on the tile: Draft an extension (pick the use case), Not applicable, Mark as mode.
- **Objects / Object.** States and transitions. The Object page draws the lifecycle as a lane-style or list layout, not a free diagram; each transition names the steps that take it, or its cause; uncaused ones are items.
- **Conditions.** List with scope (surfaces, concerns, values) and, per condition, the use cases where it is a candidate and their decisions. Add, rename, change scope directly.

### Visual rules

- Blue (`#2F6FDE`, dashed border, light blue fill) means Claude only: drafts, requests, replies, unreviewed values. Buttons that send to Claude are blue outline.
- The owner's edit field: 2 px solid dark border, no tint.
- Red dashed: open, needs a decision. Rust: an extension in the spec. Amber: stale or stalled.
- Borders that carry meaning meet 3:1 contrast. No meaning by color alone: every state also has a word (Open, Draft, Stale).
- Animation (beats, the pending spinner) respects `prefers-reduced-motion`.
- Keys are shown on the controls that have them, as today.

## CLI and skills

- `validate` and `status` learn the new model: errors for unknown references (goal, persona, actor, role, screen, state, object, transition, step id, use case in `include`, `continues` or `elsewhere`), bad `at`, `rejoin` or `when`; warnings for decisions on keys that are no longer candidates, `answers` and `on` keys that are not derived, rules that match no candidate, a range or `repeat` whose ends are in the wrong order, a rejoin that goes backward, a scenario whose steps changed since the extension was last accepted, transitions whose `from` disagrees with the walked state, rejoins that land on a step whose screen is not where the viewer was left, unreached states, uncaused transitions, goals with no use case, conditions with no scope. The old warnings about merging consecutive steps are dropped.
- `export --playwright`, `drift`, `results`, `check`: on each use case's main scenario. `check --shots` loads each reached state once.
- `init` writes a minimal `project.json` and `use-cases/`.
- `split` and `join` are removed, and so are `batch` and `build --compare`.
- `comments` stays. A comment anchors to a use case and a step id (main or extension), or none for the use case as a whole. Comments live in `review/comments.json`. The built file still collects comments in the reader's browser, with "Copy comments for Claude" and `comments import`, as today.
- New: `journeys queue …` (above), `journeys coverage [uc]` (open items and unpredicted extensions as text), `journeys history`.
- Skills: `author` and `interview` updated for use cases, extensions, decisions and the modelling guide. `interview` gains the extension pass, which walks the candidates and also asks at each step "what else might this person want to do here?" (the question the rule cannot derive); it ends with a draft. New `work` skill for the queue. `review` handles comments on extensions.

## Example and dogfood

- `examples/todo` is rewritten: personas Sam and Alex; the goals; seven use cases including Share a list with Alex and Archive a finished list; objects List, Task, Person; conditions offline, first run, notifications off; a few extensions and decisions open, decided, by rule and unreviewed, so every screen has something to show.
- Then Journeys is modelled in `.journeys/` at the repo root. This is the acceptance test for the model: anything awkward to express there is a defect in this design. A first version was written in the stress tests (`journeys-self`).

## Testing

- `node --test`, as today.
- Layers: a layer-0 model (actions only) validates and derives scenarios with no candidates; adding the first object produces one "new questions" item.
- Model: scenario derivation (rejoin forward, back, next and retry, end, continues, nested, `after`, range, list per member and `*`, product-wide, include with `from`/`to`, extension `start`), the walk (instances, chained transitions, self-transitions, `from` omitted and disagreeing), candidates per kind and per question, status order, unreached and uncaused, Inbox keys and grouping, coverage numbers on the example.
- The stress-test models are kept as fixtures (`test/fixtures/stress/`); tests pin their candidate and unpredicted counts, so a change to the rule shows its effect.
- Drafts: ops apply, stale per op, accept the rest, undo and redo, reject.
- Queue: claim by rename, heartbeat tied to a process, re-queue cap, `done` without the claim, cancel with a late draft.
- Edit test: insert and reorder steps in a fixture; every decision, `answers` key and scenario either still holds or is reported by `validate`.
- Server: edit endpoint (write, conflict, Origin check), SSE on change.
- Explorer: the existing explorer tests ported to the new screens.
- The rewritten example validates with no errors.

## Review findings folded in

From the UI/UX review of the first mockups:

- The Inbox is the single queue; a draft and the branch it answers are one item.
- Blue is reserved for Claude; unreviewed Claude values are marked everywhere.
- The request → draft → accept loop is designed end to end, including pending, stale, question, failed and rejected states.
- A draft shows on every screen it changes.
- One decision (a rule) can close a candidate across use cases.
- The Map is lane-based, not a free diagram.
- Conditions get a screen. The interview question list is where "Ask in interview" goes.
- Terms are fixed (Terms, above); keys `1` and `2` keep their current meaning.

## Stress tests folded in

The model was tested by modelling products in it and computing its derived data with a reference script. Models and findings are kept with the tests.

**Round 1** (revision 1; five products: team messenger, AI chat app, clothing store, trip planner, data-analysis IDE; 10–14 use cases and 73–92 extensions each).
What held: use cases with nested extensions, one file per use case, `end` as rejoin or outcome, decision-then-rule-then-open, uncaused transitions as a signal. What failed: the candidate rule produced 400–600 candidates per product, 11–30% real; it missed 33–41% of the extensions modellers wrote (another person acting or not, outside systems, the AI's own choices, permissions, deadlines); writing extensions raised the open count; rules closed candidates where they were wrong; step meaning was unclear; loops and any-step failures had no form.
Revision 2 added actors, main-steps-only candidates, one-transition reachability, `when` bindings, `silent:`/`agent:`/`external:`/`permission:`, scoped rules, `ends`/`views`, and backward rejoin, `repeat`, ranges, `include`, `continues`.

**Round 2** (revision 2; the five products re-expressed, plus Journeys itself, two small products, and one brief modelled by two people independently).
Candidates fell by 55–75% and the real share of open candidates rose (messenger 21% → 49%, AI chat 27% → 67%, clothing store 26% → 56%, trip planner 33% → 49%, IDE 35% → 44%). But the rule predicted no more of the written extensions than before; the AI chat app went from 24 to 31 unpredicted.

| Finding (revision 2) | Evidence | Change (revision 3) |
|---|---|---|
| "States the main path enters are not candidates" removed real branches | "slot already full", "already shared", "acts while R is busy"; the spec's own `object:list:shared` example failed its rule | Ask at each transition the path takes, about the other ways out of that state; no use-case-wide exclusion |
| Alternative start states were lost | "package not installed", "no git repo", "draft already stale" | "Already there" candidates from `start.objects` |
| A step that creates an object and moves it on asked nothing | "send fails", "file rejected" disappeared; 17 of 49 AI-chat steps chain transitions | Middle states inside a step are asked |
| Objects left in a state were never asked about | "the token expired", "the conversation is too long" | "While held" candidates from timer, external and derived transitions |
| Binding hid or falsely closed questions | 3 of 10 (messenger) and 4 of 9 (AI chat) real questions lost; bound states counted as reached without being shown | A bound state folds only into a key that is a candidate here; reached only when shown |
| Derived "handled" was too generous | at least 5 of 10 closures coincidental (IDE) | Only the extension's first step, its bound `when`, or `answers` |
| Step-number keys silently re-pointed after an insert | one inserted step re-attached 4 of 12 decisions (clothing store) | Stable step and extension ids; keys carry the actor and step id |
| `external:` and `silent:` depended on how steps were cut; `silent:` missed agent-to-person waits | Journeys' own Claude → owner wait made no candidate; live calls made noise; buy-now-pay-later got no `external:` | `uses`; `silent:` after any non-system party, not when the persona was already present |
| `permission:` fired for the only role that reaches a screen | 6 of 6 noise (clothing store), 2 of 6 (messenger) | Screen-level `requires` |
| Small products: 60% of what was written was structure; bad input and a failing catalogue had no candidate | tip calculator, reading log | Defaults table; `inputs`; `uses` |
| Data that changes the path had no home | telehealth visits answered no candidate in both clinic models | `variants` |
| Two modellers split at the same forks | "within 24 hours" a state in one, a condition in the other; fee override buried in a patient use case | Modelling guide |
| Account-wide facts modelled four ways | plan, quota, policy | Conditions with `values` and `concerns` |
| One instance per object | Journeys needed two drafts or two slots at once in 5 of 11 use cases | Named instances (`draft#new`) |
| Shared tails copied | the accept tail written three times | Sub-functions and `include` with `from`/`to` |
| `null` meant two things | creation and "any" confused | `"none"` |
| Whole-file drafts were stale by design | the mockup's own "Accepted 1b, next: 3b" was stale; any direct add to `project.json` staled every draft | Drafts as operations with per-op bases; Accept the rest |
| Requests could hang; no reply without a draft; decisions not reversible; Inbox items with no exit | Journeys modelled in itself | Request table with heartbeat and claim-by-rename; replies; Reopen and "keep open"; Later; grouped Inbox; History |

**Round 3** (revision 3; the same products upgraded, Journeys itself, the small products, and the clinic brief modelled again by two new people).
Prediction improved: unpredicted extensions fell to 7 of 78 (IDE, from 21), 11 of 73 (AI chat, from 31), 21 of 86 (messenger, from 30). The small products lost 40–60% of their words. The two new clinic modellers chose the same 9 use cases and the same appointment states. But candidates rose again (IDE 241 → 388; Journeys itself 158 → 249, real share of open 24% → 12%), from new sources.

| Finding (revision 3) | Evidence | Change (revision 4) |
|---|---|---|
| Product-wide extensions sat open in every use case and answered nothing | `extension:crash` open in 10 use cases (IDE), 25 open (Journeys) | Handled where they apply; their first step answers in each use case; one scenario each |
| Bound screen states came back where their object is absent | IDE Source states 29 → 56 candidates | A bound state asks its key only where the object is touched |
| "Already there" asked every neighbour of a reversible object | 36 open, mostly noise (Journeys); 33 "not yet" (messenger) | "Not yet" only through timer, external or derived transitions; "already moved" for objects held from the start; never `none` |
| Other people's actions on an object at rest were lost | 4 messenger extensions predicted in round 2, lost in round 3 (channel archived) | "While held" includes actor transitions another party takes elsewhere |
| `silent:` missed the waits it was meant to catch | Claude → owner (Journeys); the other patient (both clinic models); waits behind notifications (AI chat) | After the last non-system party, whoever sat between; persona instances |
| Session states multiplied across use cases | 98 session candidates, a quarter of all (IDE) | `mode` objects |
| Included steps were asked again in the includer | 18 open (Journeys); 55 `elsewhere` decisions for a shared chat turn (AI chat) | Included steps raise nothing in the includer |
| Undo, reopen and unshare were never asked | 4 unpredicted (Journeys) | "Takes it back" candidates |
| Extensions could not start in another state | 14 of 15 remaining walk warnings (AI chat); both clinic models faked it | Extension `start` |
| Edits moved meaning silently | 3 of 6 extension scenarios changed with no warning after an insert and a swap (IDE) | `rejoin: next / retry`; list `at` per member; `validate` reports moved paths, inverted ranges, dead `answers` keys, rules matching nothing |
| "Predicted" was flattered by coincidence | 12 of 71 (IDE) | First-step match on end states only; declared variants counted apart |
| An engine asked at every step | 35 `external:r@…` keys (IDE) | `askOnce` |
| Modellers split on conditions | 52 vs 73 candidates on the same brief; offline closed by a rule against the guide | A condition checklist in the guide; rule vs product-wide extension clarified |
| Heartbeat could not be written by a thinking model; re-queue without limit; `done` from a lost claim | Journeys modelled in itself | Heartbeat tied to the session process; 2 re-queues then failed; `done` needs the claim |
| Drafts: no insert or move; `add` with no base; partial accepts broke dependencies; stale only by path | Journeys modelled in itself | `insert`, `move`, `refs`, `groups`; Accept validates |
| "Changed outside" had no baseline; kept-open branches pinned rows; Later undefined; History in git conflicted | Journeys modelled in itself | `.serve-state.json`; kept open counted apart; Later per kind; History git-ignored |

Revision 4's rule on the round-3 models, before decisions and rules (reference script `derive4.py`):

| Model | Open, rev 3 rule | Open, rev 4 rule | Unpredicted, rev 3 → rev 4 |
|---|---|---|---|
| Messenger | 139 | 132 | 21 → 16 of 86 |
| AI chat | 152 | 146 | 11 → 16 of 73 |
| Clothing store | 217 | 193 | 13 → 13 of 91 |
| Trip planner | 123 | 115 | 14 → 17 of 79 |
| IDE (session marked `mode`) | 272 | 198 | 7 → 7 of 78 |
| Journeys itself | 198 | 123 | 21 → 21 of 72 |
| Clinic C / D | 24 / 30 | 23 / 38 | 7 / 8 → 9 / 8 |

Unpredicted rises in three products because matching is now strict (end states only), not because questions were lost. The models were written to revision 3; they do not yet use `start`, `askOnce`, `mode`, `next` or persona instances, which revision 4 adds for them.

**Holdout** (revision 4; three products none of the revisions had seen: a graphing calculator, a fitness tracker, a food delivery marketplace; each modelled blind before running the rule, then judged by a separate reviewer).
Real share of open candidates: 28% (calculator), 30% (fitness), 20% (delivery). The rule predicted 52%, 69% and 69% of the written extensions; 83 of 88 handled keys were genuine. Of 82 unpredicted extensions, 37 were within reach of a simple rule and 45 needed an interview (poles and huge values; a forwarded safety link; stacked offers, alcohol, fraud). The modellers' and the judge's classifications agreed on about four in five items.

| Finding (revision 4) | Evidence | Change (revision 5) |
|---|---|---|
| A screen shared by many use cases had its states asked in each | 34 of 69 noise candidates (judge); 17 of 25 open (calculator) | Screen questions asked once per screen |
| Conditions scoped by an object reached every use case touching it | 11 noise (judge) | `concerns: object:x` means use cases that change `x` |
| "Not yet" on mode objects and two-cause transitions | 8 noise (judge) | Not yet only through non-actor causes; not for mode objects |
| The rule missed how the actor leaves what the path made | 8 unpredicted (forget, undo kudos, cancel trial, edit after) | "Takes it back" for creations; "Afterwards" |
| Backing out at a gate was never asked | 6 unpredicted (walks away, deny, no promo) | `backout`, screen `kind`, step `optional` |
| "Takes it back" duplicated "other ways out" | 4 of 5 judged | Not asked when the same state is already asked |
| The reference script ignored `everywhere`, extension `start`, product-wide answers; self-transitions asked; no reference checks | all three modellers | Fixed in `derive5.py` |
| Heavy structure for small products; the calculator was half structure | calculator | Layers |

Revision 5's rule, before decisions and rules (`derive5.py`); the holdout products are now in-sample:

| Model | Open, rev 4 → rev 5 | Unpredicted, rev 4 → rev 5 |
|---|---|---|
| Calculator | 25 → 11 | 13 → 10 of 29 |
| Fitness tracker | 114 → 92 | 35 → 26 of 119 |
| Food delivery | 243 → 170 | 34 → 34 of 115 |
| Messenger | 132 → 101 | 16 → 13 of 86 |
| Clothing store | 193 → 160 | 13 → 13 of 91 |
| Trip planner | 115 → 90 | 17 → 14 of 79 |
| IDE | 254 → 186 | 8 → 8 of 78 |
| Journeys itself | 123 → 109 | 21 → 21 of 72 |

Not yet expressible, from the holdout: three parties acting on one object at one moment (the same order transitions written in three use cases with nothing checking they agree), a recording that runs for hours, the watch and phone at once, per-stage cancellation fees.

**Holdout 2** (revision 5; a habit tracker, a household budget app, a university learning platform; each built in passes from layer 0 to layer 4, with a frozen copy after each pass, then judged).

| Layer added | Words (habit / budget / learning) | Open questions after it | What it found |
|---|---|---|---|
| 0. Sketch | 2,280 / 3,100 / 5,970 | 0 / 0 / 0 | the modeller wrote 47 / 82 / 104 extensions unaided |
| 1. Screens | +790 / +720 / +2,030 | 1 / 13 / 7 | almost nothing; its screen questions mostly answered by extensions written for them |
| 2. People and systems | +260 / +560 / +1,660 | 3 / 51 / 41 | the most precise layer (judge: 31 real, 11 not) |
| 3. Objects | +690 / +1,050 / +2,210 | 24 / 93 / 94 | the most real new questions (about 11 per product; judge: 60 real, 31 not) |
| 4. Conditions | +230 / +610 / +1,010 | 28 / 127 / 124 | the worst: the same product-wide conditions asked in each use case (learning: 88 questions for 3) |

Judged real share of open questions: 29% (habit), 49% (budget), 54% (learning). Judged prediction: 70%, 50%, 55% (the tool claimed 78%, 75%, 79%; the gap was screen states declared for the extension that matched them, and coincidence).

| Finding (revision 5) | Evidence | Change (revision 6) |
|---|---|---|
| Questions sat open beside the extension written for them | 18 of 39 layer-2 questions already had an extension (budget); 12 unpredicted (judge) | Linked by position, confirmed by the owner |
| The first step was read too narrowly | 7 unpredicted: the starting screen state, a confirm screen before the change, `start` and `after:` | Read the starting state, through confirm screens; `start` answers `after:` |
| Objects that may not exist, or already exist, were never asked | 5 unpredicted (nothing to review, an existing enrolment, an accommodation) | "There is none", "Already exists" |
| A transition time can also cause asked nothing | the timed quiz's time-up | `race:` |
| Broad conditions flooded every use case | 80 of 88 layer-4 questions were four keys (learning) | Broad conditions once per product; "varies by use case" opts in |
| Screen-only matches flattered prediction | 17 extensions (judge) | Counted apart as "screen only" |
| A step that happens differently had to repeat its state changes | 12 of 17 walk warnings (learning) | `mode: "alter"` |
| The reference script asked self-transitions and listed product-wide extensions as questions | all three | Fixed in `derive6.py` (the self-transition fix was incomplete; see holdout 3) |
| Layer 1 alone is not enough for a small product | habit: one question at layer 1 | Guidance: layer 2 plus the objects that matter |

Revision 6's rule, before decisions and rules (`derive6.py`); all products are now in-sample:

| Model | Open, rev 5 → rev 6 | Unpredicted, rev 5 → rev 6 |
|---|---|---|
| Habit tracker | 28 → 32 | 13 → 5 of 60 |
| Budget | 126 → 81 | 23 → 6 of 93 |
| Learning | 124 → 104 | 27 → 26 of 144 |
| Food delivery | 170 → 131 | 34 → 29 of 115 |
| Fitness | 92 → 92 | 26 → 13 of 119 |
| Calculator | 11 → 2 | 10 → 9 of 29 |
| Messenger | 101 → 93 | 13 → 18 of 86 (10 now "screen only") |
| IDE | 186 → 178 | 8 → 9 of 78 |

Each product also gains 1–3 product-level condition questions and its screen questions (8–73, mostly handled).

**Holdout 3** (revision 6; a street-parking payment app, a public library app, an online bank; built from layer 0 to layer 4 as in holdout 2, then judged on 159 extensions and 194 keys).

| | Parking | Library | Bank |
|---|---|---|---|
| Use cases / extensions | 6 / 54 | 12 / 135 | 20 / 190 |
| Extensions written at layer 0, unaided | 89% | 92% | 86% |
| Real share of open questions (judged) | 48% | 13% | 52% |
| Prediction, judged (tool) | 68% (83%) | 53% (72%) | 66% (78%) |
| Position links correct / wrong (judged) | 15 / 25 | 3 / 8 | 4 / 20 |
| Where the modeller would stop | layer 2 plus two objects | layer 2 plus three objects | layer 2; layer 3 for five objects |

Across products: 42% of open questions real; 63% of extensions predicted (the tool claimed 78%); of the 59 unpredicted, 24 a rule could predict and 35 only an interview would find. Layer 3 again found the most real questions (60 of 89); layer 1 the fewest (4 of 16).

| Finding (revision 6) | Evidence | Change (revision 7) |
|---|---|---|
| Position links were mostly wrong and hid real questions | 53 of 75 judged pairs wrong; 21 keys falsely handled | Suggestions only; Yes writes `answers` |
| Self-transitions were still asked | 11 keys (`object:loan:active` in four use cases) | Ask nothing; ask `edit:` instead |
| `backout` on system, timer and outside steps | 12 keys | Persona steps only; once per run of an external screen |
| One extension closed a product condition | parking offline, library offline | An extension `on` it is an exception; the product answer comes from a decision, product-wide extension or rule |
| Conditions asked per use case were noise | library: 13 of 17 open were `concerns` firing broadly | Once per product unless "varies by use case" |
| Only each object's last transition was read; the look-ahead matched the main path | 11 real† keys; 4 unpredicted | Every transition of the first step; look-ahead skips the main path's own states |
| No home for limits | 6 of 9 parking unpredicted; daily limits, loans per card | `limits` and step `checks`, key `limit:` |
| `answers` limited to six kinds | bank needed `race:`, `backout`, object keys | Any key kind |
| System steps needed an empty `action` | 128 steps (bank) | `response` alone is enough for non-persona steps |
| Reference-script faults: creation inside `include` asked "already exists"; `extension:` decisions reported stale; condition layer shown everywhere | all three | Fixed in `derive7.py` |

Revision 7's rule on all 17 models (`derive7.py`, `--raw`) asks 10–35% fewer questions than revision 6. Unpredicted counts rise (bank 38 → 106 of 190, library 33 → 64 of 135) because position suggestions no longer count; these are the honest figures and match the judge's.

Deferred from holdout 3: a key for `include` steps (fails, abandoned); impossible start states (`object:session:none` when extending); a "during" key for a `mode` object's timer transitions; suggesting "elsewhere" for keys another use case's main path covers; collections; visibility per persona; one use case on two surfaces.

Still deferred: collections, several state sets on one object, the full mode × command table, settings as an entity, concurrent steps, leaving an extension mid-step. The use-case model fits transaction-shaped work well and the core edit-run loop of an IDE less well; Journeys targets the former.

## Calls made in writing this (to confirm)

- Rules are in this round.
- Claude writes the model only through drafts; the first model after an interview is a draft.
- Direct removal of anything unreferenced; removal of referenced things, reordering and removing a use case go through Claude.
- `screenState` is sent to previews; screen states share the screen's preview; previews declare which states they draw.
- Personas and actors are separate.
- Stable ids for steps and extensions; display numbers derived.
- Requests, History and `.serve-state.json` are git-ignored (History is a local undo log; git is the durable record); drafts and Later are not.
- Accept never commits.
- `split` and `join` are dropped with the old formats.
- (Decided by the owner) The git batch is dropped this round; comments stay.

## Left to the builder

- Component structure, routing, state management inside the Preact app.
- The exact file-watching and SSE implementation.
- How the Map lays out many lanes at one step (wrap, scroll, collapse by default).
- How Definition presents extensions and decisions.
- Which invariant checks `validate` can run.
- Error and empty states not described here, following the visual rules.
