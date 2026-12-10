# Journeys modelled in Journeys: findings

Spec: `docs/superpowers/specs/2026-12-09-product-model-design.md`, revision 2.
Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/journeys-self/.journeys/` (2 personas, 3 actors, 6 goals, 13 screens, 8 objects, 6 conditions, 5 rules, 11 use cases, 69 extensions, 18 decisions).
Generator (not part of the model): `/tmp/claude-0/s/790147121819/scratchpad/stress/journeys-self-gen/gen.py` with `decisions.json`.
Numbers come from `derive2.py`, unedited.

Short verdict: the use-case shape (main scenario, Cockburn extensions, `end`) fits Journeys well. Three things do not: Journeys' objects come in several instances at once, its most important states are derived rather than caused, and the draft design breaks on its own happy path. The candidate rule still produces about 80% repeats and noise here, and still misses 45% of the extensions I wrote.

The use cases:

| Id | Title |
|---|---|
| uc-model-01 | Get a first model from an interview |
| uc-queue-01 | Have Claude draft an extension for an open branch, and accept it |
| uc-queue-02 | Deal with a draft that went stale |
| uc-queue-03 | Answer Claude's question so it can finish a draft |
| uc-queue-04 | Take back an accept |
| uc-cov-01 | Clear the open branches in one sitting (bulk decisions, a rule, "not here") |
| uc-walk-01 | Play a use case, an extension and a draft |
| uc-edit-01 | Fix a line of text where I'm reading it (conflict as 2a) |
| uc-screens-01 | Get a missing screen drawn and its unreached state walked |
| uc-live-01 | Find out the app no longer matches the main scenario, and put it right |
| uc-review-01 | Show a use case to someone and act on what they say |

---

## 1. Where the spec could not express Journeys' own behaviour

### 1.1 Two instances of one object in one use case

The spec defers "object instances and collections". Journeys needs them in 5 of 11 use cases.

- **uc-queue-02** (stale draft, Re-draft): the old draft becomes replaced and a new draft becomes ready; the old request is done and a new one is queued. `start.objects` holds one state per object type. I wrote `request: null → queued` while the request was `done`, and in step 6 `draft: null → ready` where the truth is "draft B: ready → accepted". The file carries a note saying the step is wrong.
- **uc-queue-01 4a** (Revise): same, two drafts and two requests.
- **uc-cov-01**: four branches go to not-applicable in step 2, others go to `rule` in step 4, one goes back to open in step 5. With one `branch` object, step 4 had to state `from: open` against the tracked state `not-applicable`.
- **uc-walk-01**, **uc-screens-01**: one screen has four states, each reached or not. I made `screen-state` an object and could describe only one of them.

Needs, at the least: named instances inside a use case (`start.objects: { "draft:old": "ready", "draft:new": null }`, transitions name the instance). Candidates stay per object type.

### 1.2 Derived states have no cause

Branch (open, handled, rule, gone), screen state (reached, unreached), draft (stale) and value (unconfirmed) are the states the product is about. None is stored and no step "does" them: they follow from another write. `cause` allows `actor`, `timer`, `external` only.

What I did: attached `branch: open → handled` and `screen-state: unreached → reached` by hand to every Accept step (4 use cases), and marked `draft: ready → stale` as `external`. `external` is wrong for the three most common causes of stale, which are the owner's own acts inside the product (in-place edit, adding a rule, accepting a sibling draft).

Needs: `"cause": "derived"` with an `on` reference (`"on": "object:draft:accepted"`), so the transition is taken wherever its source is, and is neither uncaused nor hand-copied.

### 1.3 `include` is all or nothing and passes no state back

- "Click Accept…, then Accept" is the tail of uc-queue-01. uc-queue-02 and uc-queue-03 need only that tail. `include` stands for a whole main scenario, so I wrote the steps again in both. Their candidates repeat too: 4 of the 15 open candidates in uc-queue-03 are the tail's candidates from uc-queue-01 (I decided them `elsewhere` by hand).
- Splitting out "Review and accept a draft" would fix this, but it is a sub-function, not a goal-level use case, and every use case must name a `goal`. The spec's own dogfood list ("review a draft, decide a branch, play a scenario") is three sub-functions.
- uc-screens-01 step 4 and uc-review-01 step 5 include uc-queue-01. After the include, the including use case does not know the branch is handled or the state reached. I repeated the transitions on the next step, with a note.

Needs: sub-function use cases (no goal, not listed under personas), `include` of a step range, and the included use case's end states applied to the includer's object states.

### 1.4 The hand-off that matters most makes no candidate

`silent:<n>` fires only when one persona follows another. Journeys has one persona. Its real hand-offs are Claude → owner (question waiting, draft waiting) and owner → Claude (request waiting).

- uc-queue-03 2a "the owner does not answer for days": answers no candidate.
- uc-live-01 8a "the owner never re-runs drift": answers no candidate.
- The two `silent` candidates the model does produce are both in uc-review-01, the only use case with a second person.

Needs: `silent:<n>` whenever the acting party changes to a persona, whatever acted before (agent, system, external).

### 1.5 A person acting through a tool the product does not own

uc-queue-02 step 1: the owner edits the file in their editor. The actor is either `owner` (then no `external:` candidate, and the step has no product screen) or the external actor `worktree` (then the model loses who did it). I chose `worktree` with `viewer: owner`. The same choice came up for git checkout and for Claude outside the queue, so the one actor `worktree` stands for three different things.

Related: the terminal. The interview, `/journeys:work`, `drift`, `build` and `comments import` all happen in a terminal or Claude Code. Journeys owns the words, not the screen. I marked `Terminal` as `external: true`, which means it can have no states, is never missing and never unreached. Four of the six steps in uc-model-01 are on it, so the "first model" use case is nearly invisible to Screens and Coverage.

Needs: a surface kind for "text the product writes on a screen it does not own" (CLI output, a skill's conversation), or accept that such use cases are outside the model and say so.

### 1.6 Product invariants are not rules

"Claude writes only the draft folder while working a request" and "nothing writes without naming the file" are the two rules Journeys most depends on. A rule must `decide` a candidate key. These decide nothing, so they are text only (`r-draft-only`, `r-no-silent-writes` in the model), which the spec's own anti-goal ("an entity that only stores text does not go in") forbids.

### 1.7 Alternative start states are not candidates

Revision 2 makes object candidates only from states one transition away from the current one. "The screen has no preview" (uc-walk-01 2a) is not a transition from `built`; it is a different start. Same for "the draft is already stale when I open it". Both are real extensions that answer no candidate. Revision 1 caught these and drowned; revision 2 loses them. A cheap middle: `start.variants: [{ "screen": "missing" }]` named by the author, each one a candidate.

### 1.8 "The owner wants something else here"

13 of the 31 uncandidated extensions are the owner wanting an action the screen lacks or another route: undo after a reload, get the draft back after undo, reopen a decision, accept from the Walkthrough, ask in the Ask box for a preview, reply instead of change. No candidate kind asks "what else might this person want to do at this step?". This is Cockburn's ordinary alternate flow; the rule only asks about states and about other actors failing.

### 1.9 Smaller ones

- **Positional keys.** `agent:3`, `silent:4`, `permission:6`, extension ids (`2a`), comment anchors (`"2"`), request scope (`"step": 1`), decision lists (`"extensions": ["1a"]`) all carry step numbers. Insert one step and every one of them points at the wrong step, silently where the new step also has an agent or a hand-off. The spec calls Inbox keys "stable". uc-review-01 3a is this bug happening to a comment. Steps need ids that survive reordering; numbers are for display.
- **Id of a `*` or range extension.** Not defined. I used `*a`.
- **Two transitions of one object in one step.** "Claim the request and fix it" is queued → working → done. The spec does not allow or forbid it; `derive2.py` keeps the last. I split the step (uc-live-01 steps 6 and 7), which the old validate warning about consecutive same-actor steps would have told me to merge.
- **`views` with the same viewer.** uc-queue-01 step 3: the owner sees "Claude is drafting" in the browser and Claude working in the terminal. `views` is defined as "other people's screens". I used it anyway.
- **No timer anywhere.** I defined no `timer` actor or transition because the spec gives Journeys none. It needs at least two (see 2.2, 2.6).
- **Screen states that are modes.** Walkthrough `extension`, `two-viewers`, `live-match`; Map `editing`; Coverage `selection`. They are states of the screen, but not "what else could be true at this step". Each becomes a candidate at every step that shows the screen (see section 3).
- **Lists of things in different states.** The Inbox is rows of nine kinds; the Screen page is tiles each reached or not. A screen state describes the whole screen. I gave Inbox only `rows`, `empty`, `question-open`, `first-run`, which says nothing about what makes the Inbox hard.

---

## 2. Where the spec's own design looks wrong or incomplete

### 2.1 The draft design breaks on the mockup's own happy path

A draft holds the full proposed contents of each file, and `base` is a hash of the whole file. So:

- **Two drafts on one use case.** The Loop mockup accepts 1b and offers "Next: 3b draft →". Both change `uc-lists-01.json`. By the spec, 3b is stale the moment 1b is written. Every time. (uc-queue-02 1a.)
- **"Ask Claude to draft all 9"** (Coverage mockup; not in the spec): nine drafts over about six files. Plan the week has 4 open branches, so 3 of its 4 drafts go stale on the first accept. (uc-cov-01 6a.)
- **`project.json` is one hot file.** Any draft that adds a screen state or an object state changes it. So does every direct add the spec allows (persona, goal, screen, state, object, condition, rule), every bulk "turn into a rule", and Claude setting a screen to `built`. Each of these stales every open draft that touches `project.json`. (uc-cov-01 4b, uc-screens-01 3b, uc-queue-02 1b.)
- **Review anyway is per file.** "Take the draft" overwrites the owner's edit; "keep mine" drops the draft's extension. For the common case (the owner fixed a word in step 1; the draft adds extension 1b) neither is right, and the third choice is another round trip to Claude. (uc-queue-02 3a.)
- **In-place edits do not warn.** Saving a field that a ready draft is based on makes it stale with no notice beforehand (uc-edit-01 2b). The anti-goal says no silent writes; this is a silent side effect.

Stale should be the exception. With whole-file drafts it is the normal result of having two drafts or of editing while Claude works, which is exactly what the Loop tells the owner to do ("You keep working").

### 2.2 The request has states nothing gets it out of

- **`working` forever.** If the session dies after `next --wait` claims a request, the file says `working` and the lane counts up. There is no timeout, no heartbeat, no "claimed by", no `working → queued`. The only exit is the owner noticing and cancelling. (uc-queue-01 3c.)
- **`queued` with nobody listening.** Nothing tells the owner that no session is running `/journeys:work`. The lane says "Queued" in both cases. (uc-queue-01 2a; `condition:no-worker` is a candidate in 5 use cases.)
- **`failed → queued` (Retry)** is in the Inbox table but not in the status sentence.
- **Cancel**: from which states? What happens to a draft that arrives after it? (I wrote rule `r-cancel`; the spec is silent.)
- **`done` means "with draft".** Three planned requests produce no model draft: fix drift when the app is wrong (code), address a comment with a reply, and anything typed into the Ask box that is not a model change ("build the Share sheet preview", "why is this open?"). There is no `done` without a draft and no place for Claude's answer. (uc-live-01 step 7, uc-screens-01 2a.)
- **`question` with no answer** has no exit except Cancel. The mockup offers "Not applicable…" on a question (decides the branch and ends the request); the spec offers Answer, Cancel, Retry. (uc-queue-03 2b, 2c.)
- **Two workers.** "`next --wait` claims it" does not say how a claim is made atomic on a file queue.

### 2.3 The draft's states are never listed

The spec lists request statuses but not draft states. I inferred ready, stale, accepted, rejected, replaced, undone. Open questions that fall out:

- Re-draft: is the stale draft removed at once, when the new one lands, or kept beside it?
- "Keep mine" for every file in Review anyway: is that an accept or a reject? What is logged?
- "Ask Claude to merge": what comes back, and what is the old draft meanwhile?
- stale → ready when the file is put back (uc-queue-02 2a): implied by hashing, not stated.
- Accept re-checks `base` at click time, not when the dialog opened? (uc-queue-01 7a.)
- May Accept write a model that fails `validate`? `condition:invalid-model` is open in 9 of 11 use cases; the spec never says what the explorer shows when a file does not parse.

### 2.4 Decisions cannot be taken back, and "not here" cannot be stored

- The spec says a decision in a use case overrides a rule there ("not here"). The decision values are `handled`, `not-applicable`, `elsewhere`, `rule`. None means "open in spite of the rule". (uc-cov-01 step 5 uses a transition `rule → open` the files cannot hold.)
- No action removes or changes a decision. A wrong "Not applicable" is permanent unless the owner edits JSON. Coverage shows "decision history" but offers no Reopen. (uc-cov-01 5a.)
- The reason on a not-applicable decision is editable in place, but the example decision has no `reason` field.
- `"decision": "rule"` in a use case file duplicates what the rule already derives. Two sources for one fact.
- Status order puts a rule before a written extension. In uc-queue-01, `object:request:cancelled` showed as "rule r-cancel" although extensions 2b and 2b.1a handle it there; I had to add an explicit decision. A written extension should beat a general rule.
- Bulk Not applicable writes N files. The spec says one edit is one POST that writes one file. One conflict in four: three written and one not? (uc-cov-01 2b.)
- Bulk decide on a branch that has a draft or a running request: the draft and request are left with nothing to answer. (uc-cov-01 2a.)
- A rule's reach is shown only after it is saved. A pattern like `condition:*` can close branches the owner never ticked. It needs the same "closes N in M use cases" preview that Accept has. (uc-cov-01 4a.)

### 2.5 Inbox items with no clearing action

| Item | Problem |
|---|---|
| Drift | "See Live" and "Ask Claude to fix" do not clear it. Only a new run does, and the row does not say so. Runs are git-ignored, so the row also depends on what is on this machine. (uc-live-01 8a) |
| Unreached state bound to a condition that a rule decides | `Inbox: first-run` and `Use cases: empty` are bound to `condition:empty-model`, which `r-empty` closes everywhere. No extension will ever show them. The actions are "Draft an extension" and "Remove the state"; neither is right. They stay in the Inbox for good. |
| Goal with no use case | "Propose use cases" and "Plan an interview" do not clear it until a use case is accepted. No "not this round". Goal `understand` (the guest's) sits there. |
| Open branch → "Ask in interview" | Puts a line in the question list. The branch stays open and nothing ties the eventual answer back to it. Is the row still in the Inbox? |
| Open branch | "Elsewhere" is a direct decision in Editing but is missing from the Inbox table. |
| Uncaused transition of a derived object | `branch: * → gone` (a decision whose candidate no longer exists) is uncaused in my model. The spec makes it a `validate` warning only: no Inbox row, no action to remove the dead decision. |
| Comment | "Reply" does not clear; only "Mark addressed" does. The person who commented never sees the reply (2.8). |
| Request done without a draft | No row kind (2.2). |

Counted twice: an unbound, unreached screen state is one Inbox row (`state:Inbox:empty`) and also one open branch per use case that shows the screen (`branch:<uc>:screen:Inbox:empty`, 4 rows here). The Screen mockup links the two ("Open branch on Share a list with Alex, step 1 →"), but the spec only merges a branch with its draft.

Inbox size: this model gives 84 open branches + 11 unconfirmed rows + 6 unreached + 6 uncaused + 1 goal = **108 rows** before any draft, request, comment or drift, for 11 use cases. The spec says one row per branch; the Inbox mockup shows one row for all branches ("11 branches not decided, in 6 use cases → Decide in Coverage"). The mockup is right.

### 2.6 Undo is thinner than it looks

- Undo lives on a bar after Accept. After a reload, or the next day, it is gone and no screen lists `log.jsonl`. (uc-queue-04 1b.)
- Undo is refused once "a later write has touched those files". With `project.json` in most drafts, the next direct add anywhere kills it. (1a.)
- After Undo the draft is gone (Accept deleted the folder, the log holds the old contents). The owner cannot change one line and accept again; they ask Claude again. (2a.)
- The Loop mockup offers Undo on a reject. The spec deletes the draft folder on reject, so that needs the log to keep the whole draft. (1c.)
- "How long Undo is offered" is left to the builder. It is a product decision and the model's only natural `timer`.
- `log.jsonl` is committed and holds previous file contents for undo. It grows by whole files per accept and will conflict in git.

### 2.7 Unconfirmed covers the wrong things

Only frequencies and decisions can be unconfirmed, and only if Claude sets the flag itself. After an interview (uc-model-01) Claude has written every use case, step, outcome, extension, screen and object directly. The owner sees blue on 14 values in 11 rows (every use case has an unconfirmed frequency), and everything else looks like their own. The anti-goal is "Claude's guesses passing as facts"; the first model is all guesses. Text "is never unconfirmed because the owner sees it" holds for a line, not for forty files.

Also: accepting a draft "confirms everything in it", including changes to other use cases the owner did not open. And Claude editing outside the queue can leave a confirmed value changed with no mark (`value: confirmed → unconfirmed` is uncaused under strict matching).

### 2.8 Review comments have no path in

- The spec says the built file is "read-only: no editing, no queue" and that there are "no users other than the owner". The Inbox mockup shows "Jordan on Plan the week, step 2".
- Today a shared page keeps comments in the reader's browser, then "Copy comments for Claude" and `comments import`. The spec keeps `comments` but does not say whether the built file still takes comments. I modelled today's route (uc-review-01).
- If the owner shows the served page instead, the guest has every pencil and Accept button. `permission:1` is the candidate; the spec has no roles of its own to answer it with. (2b.)
- Replies never reach the commenter.

### 2.9 Bound screen states are "reached" without being shown

A state bound with `when` to an object state counts as reached when that object state is entered anywhere. I bound `Walkthrough: stale-draft` to `object:draft:stale` and never showed it in any step. `derive2.py` reports it reached, as the spec says it should. The same would hold for `Map: stale-lane`, `Accept dialog: per-file` or `Screen: missing` if no step showed them. Unreached exists to find "designed but never walked"; binding switches it off for exactly the states that depend on object state, which are the interesting ones. A bound state should fold as a candidate (keep that) but still need a step that shows it to be reached.

### 2.10 Flows the mockups imply and the spec does not define, or the reverse

| Mockup | Spec |
|---|---|
| Loop 5: "Then it commits", "Accepted 1b. Committed to your branch." | "Accept never commits." |
| Loop 5: Accept writes "project.json · Share sheet 'Already shared' reached" | "Accept never writes derived data." |
| Map header "14 of 16 branches decided"; Use cases column "Branches decided 19 of 20" and "Scenarios" | No ratio of decided to candidates; columns are Extensions and Open |
| Inbox filter "Estimates" | Term is "Unconfirmed"; "estimated" is retired |
| Coverage row "Persona · Alex as viewer"; intro text "…and its personas" | Persona candidates dropped in revision 2 |
| Rail "Lenses": Inbox, Use cases, Screens, Objects, Coverage 49 | Rail split Work / Model; Conditions is a lens; Coverage sits under Work |
| Inbox: all branches as one row | One row per branch |
| Inbox: "Ask Claude to work through the drafts" | Not defined. Claude accepting its own drafts would break the whole design. |
| Coverage: "Ask Claude to draft all 9" | Not defined (and see 2.1) |
| Loop 6: question card with "Not applicable…" | Answer, Cancel, Retry |
| Loop 6: Undo on a rejection | Not defined |
| Walkthrough: no Accept, Revise or Reject on a draft scenario | Not stated either way; the owner must go back to the Map (uc-walk-01 4b) |
| Inbox filters: no Requests, Unreached or Uncaused | Three row kinds in the table |
| No mockup | Conflict view (both versions), stale Review anyway (per-file choice), failed request, no-worker, Conditions, Definition, serve cut off |

Spec-only gaps found by modelling:

- **Walkthrough draft scenario.** "A '<id> draft' scenario" assumes a draft is one extension. A draft that reorders main steps, adds a use case, or changes three use cases has no single scenario. (uc-walk-01 4a.)
- **SSE while typing.** "The page reloads the document" on every change event. What happens to a half-typed field, an open Accept dialog, a ticked selection in Coverage? (uc-edit-01 2d.)
- **Conflict "shows both versions"**: of the field or of the file?
- **serve cut off.** `condition:serve-stopped` is open in 10 of 11 use cases. The page's behaviour when the event stream drops is not defined.
- **A preview that ignores `screenState`.** All states share one preview. Nothing records whether the preview draws a given state, so four identical tiles look like four drawn states, and "reached" reads as "done". `check --shots` loads each state but cannot tell. (uc-walk-01 2b, uc-screens-01 3a.)
- **"Ask Claude to fix" drift**: fix the spec or the app? Only one of them can be a draft. (uc-live-01 5a, 5b.)
- **`use-case: wanted → exists`** is uncaused: nothing in the spec says what flips a use case's status.
- **Who decides `elsewhere`?** Uncaused in my model; no use case of mine reaches for it except as a cleanup for repeats, which suggests `include`/sub-functions would remove most of its use.

---

## 3. Derived data

`python3 derive2.py journeys-self/.journeys --verbose`

| | Before decisions | With the 18 decisions |
|---|---|---|
| Candidates | 158 | 158 |
| Open | 99 | 84 |
| Handled | 35 | 36 |
| Rule | 24 | 23 |
| Not applicable | 0 | 6 |
| Elsewhere | 0 | 9 |

By kind: condition 54, object 60, screen 25, agent 12, permission 3, external 2, silent 2.

Per use case, with decisions:

| Use case | Cands | Open | Handled | N/A | Rule | Elsewhere | Exts |
|---|---|---|---|---|---|---|---|
| uc-cov-01 | 11 | 6 | 2 | 0 | 2 | 1 | 7 |
| uc-edit-01 | 7 | 2 | 3 | 0 | 2 | 0 | 6 |
| uc-live-01 | 16 | 10 | 3 | 0 | 3 | 0 | 5 |
| uc-model-01 | 11 | 7 | 3 | 0 | 1 | 0 | 6 |
| uc-queue-01 | 26 | 8 | 11 | 2 | 2 | 3 | 12 |
| uc-queue-02 | 20 | 12 | 5 | 0 | 3 | 0 | 9 |
| uc-queue-03 | 21 | 10 | 3 | 1 | 3 | 4 | 5 |
| uc-queue-04 | 11 | 8 | 1 | 0 | 2 | 0 | 4 |
| uc-review-01 | 11 | 6 | 2 | 2 | 1 | 0 | 4 |
| uc-screens-01 | 12 | 7 | 3 | 0 | 2 | 0 | 5 |
| uc-walk-01 | 12 | 8 | 0 | 1 | 2 | 1 | 6 |

- Extensions: 69. **Answering no candidate: 31 (45%).** Revision 1 measured 33–41% on the five products; revision 2 does not do better on Journeys. Rough split of the 31: the owner wants another action or route (13); a side effect on an object or instance the main scenario does not touch, mostly "a draft goes stale" (5); shape of the data being shown, such as a `*` extension or a draft that is not one extension (5); waiting on a person after a non-person, or time passing (4); other (4).
- Unreached screen states: 6 (`Inbox: empty`, `Inbox: first-run`, `Ask box: empty`, `Walkthrough: live-match`, `Coverage: empty`, `Use cases: empty`). Two can never be cleared (2.5). One more state, `Walkthrough: stale-draft`, is reported reached though no step shows it (2.9).
- Uncaused transitions: 6 by the script (`branch: open → elsewhere`, `branch: * → gone`, `use-case: wanted → exists`, `screen: null → missing`, `screen: * → removed`, `screen-state: null → unreached`); 8 by the spec's wording (adds `branch: elsewhere → open`, `value: confirmed → unconfirmed`). The three `screen` ones are my gap: I did not model direct adds.
- Unconfirmed: 14 values in 11 rows. Goals with no use case: 1. Warnings: 0.
- Repeats: the 99 open candidates are about 32 distinct keys. `condition:serve-stopped` is open in 10 use cases, `condition:invalid-model` in 9, four `object:branch:*` keys in 5–7 each (27 with a fifth), `screen:Map:editing` and `screen:Inbox:empty` in 4 each.

### Real share of open candidates, three use cases (before decisions)

"Repeat" = a real question, but the same one already asked in another use case, so answering it here is clerical work.

| Use case | Open | Real | Repeat | Noise |
|---|---|---|---|---|
| uc-queue-01 | 13 | 5 (38%) | 1 | 7 |
| uc-queue-03 | 15 | 2 (13%) | 9 | 4 |
| uc-walk-01 | 10 | 2 (20%) | 3 | 5 |
| Total | 38 | 9 (24%) | 13 (34%) | 16 (42%) |

- **uc-queue-01.** Real: serve cut off mid-request; the branch stops being a candidate while a request is running (`branch:gone`); the branch is decided not applicable while Claude drafts; Undo unavailable; the draft's files fail validate. Repeat: `branch:rule` (same question as not applicable). Noise: `branch:elsewhere`, `Map:editing`, four Walkthrough modes (`extension`, `two-viewers`, `live-match`, `live-differs`), `screen-state:removed`.
- **uc-queue-03.** Real: no worker when the owner answers; the branch goes away while the question is pending. Repeat: the tail copied from uc-queue-01 (`draft:stale`, `draft:rejected`, `draft:replaced`, `Accept dialog:refused`), `request:failed`, `branch:rule`, and the three global conditions. Noise: `agent:1` (step 1 is itself the agent's deviation), `Inbox:empty` (it cannot be empty: a question is in it), `Map:editing`, `branch:elsewhere`.
- **uc-walk-01.** Real: the draft being played goes stale; it is replaced by a revision mid-play. Repeat: three global conditions. Noise: two Live modes, `screen:removed`, `draft:accepted`, `draft:rejected`.

24% real is inside revision 1's 11–30% band. The noise has moved: it is now screen modes, an actor's own alternative buttons read as "the object can become X", and global conditions repeated per use case.

Other candidate observations:

- `permission:` fired at 3 steps of uc-review-01, all owner-only terminal steps, because the guest lacks the role. The step's actor is named and has the role. One was real (the guest at the owner's served page), two were noise.
- `agent:` fired 12 times and 8 were handled by real extensions. It is the best new kind for Journeys.
- `external:` fired twice, both useful.
- `object:branch:*`: when the object is a decision the actor makes, "it can become X" is just the other buttons. 27 open candidates, about 3 real.

### `derive2.py` against the spec

1. Uncaused: the script lets a creation step (`from: null`) count as taking any transition to the same state, so `branch: elsewhere → open` and `value: confirmed → unconfirmed` are missed. The spec says only an omitted `from` is a wildcard.
2. `permission:` uses the goal's personas plus the use case's personas; the spec says the goal's.
3. The script accepts `appliesTo.notUseCases` and a list in `decides`; neither is in the spec.
4. An `include` step's own transitions are skipped for state tracking but still count as "entered by the main scenario".
5. Start states count as "states the main scenario enters" (so never candidates). Reasonable; the spec does not say.
6. Several transitions for one object in a step: the script keeps the last; the spec is silent.
7. The script does not derive scenarios, Inbox rows or unconfirmed counts; those numbers above are mine.
8. Rule before derived-handled matches the spec. I think the spec is wrong here (2.4).

---

## 4. Top 5 changes, ranked

### Changes to Journeys' planned features

**F1. Stop drafts going stale by design. (First overall.)**
Evidence: the Loop mockup's "Accepted 1b… Next: 3b draft" is stale under the spec; "draft all 9" stales most of its own output; every direct add and every rule write hits `project.json`; uc-queue-02 has three ordinary causes (1a, 1b, 1c) and uc-edit-01 2b, uc-cov-01 4b, 6a and uc-screens-01 3b all continue into it. Review anyway forces a whole-file choice that loses work either way.
Change: a draft is a list of operations on the model (add extension 1b to uc-lists-01; add state `already-shared` to Share sheet; set decision K), each with a base for the part it touches. Apply them to the current file at accept. Stale only when an operation's own target changed. Failing that: split `project.json` per entity and re-base automatically when the changes do not overlap. Also warn before an in-place save that would stale a draft.

**F2. Finish the request and draft lifecycles. (Third overall.)**
Evidence: uc-queue-01 2a, 3c; uc-queue-03 2a–2c; uc-live-01 step 7; uc-screens-01 2a; `condition:no-worker` in 5 use cases.
Change: list draft states as request statuses are listed. Add a worker heartbeat so the page can say "No Claude session is listening" and return a dead `working` request to `queued`. Add `done` with a reply and no draft. Say where Cancel is allowed and what happens to a late draft. Add Retry to the status list. Let a question be closed by a decision.

**F3. Make decisions reversible and the Inbox clearable. (Fifth overall.)**
Evidence: uc-cov-01 step 5 and 5a; 108 Inbox rows for 11 use cases; the table in 2.5; uc-queue-04 1b, 2a.
Change: a stored "open despite the rule"; Reopen on any decision; a written extension outranks a rule; a preview of what a rule closes before saving; branches as one Inbox row; a way to set aside any row ("not this round"); merge an unreached state with its branch rows; a log screen with Undo that survives reload and keeps the draft.

### Changes to the model

**M1. Instances and derived transitions. (Second overall.)**
Evidence: 5 of 11 use cases needed two instances of one object (1.1); four use cases carry hand-copied `branch` and `screen-state` transitions (1.2); bound states read as reached without being shown (2.9).
Change: named instances within a use case; `cause: derived` with an `on` reference; a bound state still needs a step that shows it.

**M2. Fix what the candidate rule asks. (Fourth overall.)**
Evidence: 45% of extensions answer no candidate; 24% of open candidates real in three use cases; 99 open are about 32 distinct keys; the agent → owner wait produces nothing; `permission` 2 of 3 noise; `object:branch:*` 27 open, about 3 real.
Change, in order of yield:
1. `silent:` on any change of acting party to a persona.
2. Mark screen states as modes (`"candidate": false`) so they are not offered at every step.
3. Conditions with no scope become one project-level question that proposes a rule, not one row per use case.
4. No object candidate for a transition the step's own actor chooses on that screen (the other buttons).
5. Sub-function use cases and `include` of a range with state passed back, so tails are not copied and their candidates not repeated.
6. `permission:` only when the step's actor lacks the role, or once per use case.
7. Step ids that survive reordering, used in every key.

Not ranked, but decide before building: whether the first model after an interview is shown as unconfirmed as a whole (2.7), and whether the built file takes comments (2.8).
