# Journeys modelled in Journeys, round 3 (spec revision 3)

Spec: `docs/superpowers/specs/2026-12-09-product-model-design.md`, revision 3.
Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/journeys-self-v3/.journeys/` (2 personas, 4 actors, 6 goals, 15 screens, 10 objects, 3 conditions, 4 rules, 2 product-wide extensions, 13 use cases of which 1 sub-function, 72 extensions, 12 decisions).
Generator (not part of the model): `/tmp/claude-0/s/790147121819/scratchpad/stress/journeys-self-gen/gen3.py` with `decisions3.json`.
Numbers come from `derive3.py`, unedited. Real/noise shares and the (a)/(b) classes are my judgement.

Short verdict. The planned features are much better: most of last round's F1–F3 are fixed and the model was pleasant to write (stable ids, instances, the sub-function, `ask: false`, defaults). The candidate rule got worse on this product: more candidates, more open, and a lower real share, from four identifiable causes. Unpredicted extensions fell from 45% to 29%. Drafts as operations, the heartbeat, Later and "Changed outside Journeys" each open a new hole that needs a decision before building.

## 1. What changed in the model

| Use case | Round 2 | Round 3 |
|---|---|---|
| uc-model-01 | interview, Claude writes files | interview ends in one draft; accept it; review guessed values |
| uc-queue-01 | ask, draft, accept (7 steps) | ask, draft, then `include` uc-queue-05 |
| uc-queue-05 | – | **new sub-function**: Review and accept a draft (play, confirm, accept) |
| uc-queue-02 | stale draft, Re-draft | stale draft, **Accept the rest** as the main path |
| uc-queue-03 | answer a question | same, tail replaced by `include` |
| uc-queue-04 | Undo from the toast | Undo from **History**; the draft comes back |
| uc-queue-06 | – | **new**: Get Claude listening again (header, heartbeat) |
| uc-cov-01 | bulk, rule, "not here" | bulk, rule with preview, Keep open, Reopen, one request for many branches |
| uc-walk-01, uc-edit-01, uc-screens-01, uc-live-01, uc-review-01 | | same flows, revision 3 behaviour |

What worked well, and I would keep exactly as specified:

- **Stable ids.** No key in the model carries a position. The round-2 comment-renumbering extension disappeared.
- **Instances.** `draft#new`, `request#rev`, `branch#repeat` removed every hand-written note about "the wrong draft". Zero walk warnings.
- **Sub-function with `include from/to`.** The accept tail is written once and included by three use cases (`from: confirm` in uc-model-01, where there is nothing to play).
- **`ask: false`.** 13 mode states stopped being candidates.
- **Modelling guide.** It moved three of my round-2 conditions: "no worker" became an object (`worker`, with a timer transition), "read-only build" became its own screen, "serve stopped" became a product-wide extension.
- **Extension beats rule.** `r-cancel` now closes 7 candidates and no longer hides the extension that handles cancelling in uc-queue-01.

What was still awkward:

- **Derived transitions are declared but not walked.** `branch: open → handled` is `derived`, `on: object:draft:accepted`. The spec's walk follows only transitions written on steps, so after the accept step the branch is still `open` in every scenario. Either the walk applies a derived transition when its `on` fact is entered, or the author writes it on the step, which is what `derived` was meant to end. I left them off the steps.
- **`on` names a fact; the commonest cause is an act.** A draft goes stale because the owner saved a field. That is a step, not an object state. I wrote `on: object:draft:accepted` (the sibling-draft case) and a note. "Later comes back when its content changes" has the same problem.
- **Two state sets on one object, in Journeys itself.** A screen state is reached or unreached, and drawn or not drawn. Revision 3 adds "not drawn" as a feature and defers "several state sets on one object". The `screen-state` object can hold only one of them.
- **A state entered twice with different meaning.** "Stalled, re-queued" is `queued` again, shown amber. `object:request:queued` is one key for three questions (stalled, answered, retried); a key is made once per use case, so two of them are never asked.
- **A range extension leaves at its first step.** Cancel is at `claim..draft`. The scenario takes `queued → cancelled`, so `working → cancelled` is reported uncaused although the extension covers it.
- **Persistent chrome.** The header's worker status is on every page. A step is on one screen, so `Header: listening` and `Header: working` are unreached unless I add `views` of the header to every step.
- **Lists.** The Inbox is still rows of twelve kinds in different states (collections are deferred). The model says nothing useful about the screen the product turns on.
- **A sub-function's `start.objects` are assumptions the includer may not meet.** uc-model-01 includes uc-queue-05, which starts with `branch: open`; uc-model-01 has no branch. Nothing checks.

## 2. Measurements

`python3 derive3.py journeys-self-v3/.journeys --verbose`

| | Round 2 (derive2, rev-2 model) | Rev-2 model under derive3 | Round 3 before decisions | Round 3 with 12 decisions |
|---|---|---|---|---|
| Use cases | 11 | 11 | 13 | 13 |
| Extensions | 69 | 69 | 72 | 72 |
| Candidates | 158 | 198 | 249 | 249 |
| Open | 99 (84 after decisions) | 142 | 191 | 181 |
| Handled | 35 | 31 | 51 | 50 |
| Rule | 24 | 14 | 7 | 7 |
| Not applicable / elsewhere | 0 (6 / 9) | 2 / 9 | 0 / 0 | 7 / 4 |
| Unpredicted | 31 (45%) | 36 (52%) | 21 (29%) | 21 (29%) |
| Unreached | 6 | 7 | 13 | 13 |
| Uncaused | 6 (8 strict) | 9 | 6 | 6 |
| Warnings | 0 | 35 | 0 | 0 |

By kind, round 3: object 120, screen 86, extension 26, agent 8, condition 2, external 2, silent 2, variant 2, input 1.

Per use case, with decisions:

| Use case | Cands | Open | Handled | N/A | Elsewhere | Rule | Exts | Unpredicted |
|---|---|---|---|---|---|---|---|---|
| uc-cov-01 | 20 | 17 | 3 | 0 | 0 | 0 | 6 | 4 |
| uc-edit-01 | 13 | 10 | 3 | 0 | 0 | 0 | 5 | 2 |
| uc-live-01 | 16 | 9 | 5 | 0 | 0 | 2 | 5 | 1 |
| uc-model-01 | 19 | 18 | 1 | 0 | 0 | 0 | 6 | 4 |
| uc-queue-01 | 21 | 9 | 7 | 3 | 2 | 0 | 8 | 0 |
| uc-queue-02 | 21 | 16 | 5 | 0 | 0 | 0 | 8 | 0 |
| uc-queue-03 | 26 | 18 | 4 | 3 | 1 | 0 | 4 | 1 |
| uc-queue-04 | 17 | 14 | 3 | 0 | 0 | 0 | 6 | 1 |
| uc-queue-05 (sub-function) | 27 | 21 | 6 | 0 | 0 | 0 | 8 | 2 |
| uc-queue-06 | 18 | 12 | 5 | 0 | 0 | 1 | 4 | 1 |
| uc-review-01 | 20 | 17 | 1 | 0 | 0 | 2 | 3 | 2 |
| uc-screens-01 | 23 | 16 | 5 | 0 | 0 | 2 | 5 | 1 |
| uc-walk-01 | 8 | 4 | 2 | 1 | 1 | 0 | 4 | 2 |

Other counts: unreviewed values 14 in 12 rows; goals with no use case 1; conditions with no scope 1 (`invalid-model`). Inbox estimate with grouping: about 46 rows (13 branch groups, 12 unreviewed, 13 unreached, 6 uncaused, 1 goal, 1 scope), against 108 last round.

### Where the 191 open candidates come from

| Source | Open | Verdict |
|---|---|---|
| "Already there" object candidates | 36 | Mostly noise here. For a reversible object every neighbour state is asked: an open branch gets "not yet open: it is elsewhere / rule / not applicable / none". 7 of them are `object:branch:none`. |
| Unbound screen states | 27 | Mixed. `Map: stale-warning`, `Map: stalled`, `Inbox: empty`, `Inbox: reply-open` at every step on that screen. |
| Bound screen state, its object not in the use case | 26 | Noise. `Map: drafting / queued / question / failed` (bound to request states) asked in use cases that hold no request. |
| Product-wide extension itself (`extension:disconnected`, `extension:outside`) | 25 | Not questions. They are written answers, listed as open. |
| Bound screen state, its key not asked here | 23 | Mostly noise. `Map: conflict`, `Inbox: first-run`. |
| "While held" object candidates | 20 | The best new source: `draft: stale`, `worker: absent`, `branch: gone`. About half real. |
| Object candidates asked in the includer for an included step | 18 | Script against spec (see below). Repeats. |
| "Other ways out" | 13 | Mixed; about a third real. |
| agent, silent | 3 | |

So about 70 of 191 (the product-wide 25, the bound-without-object 26, the include leak 18) are mechanical and would go with three small rule changes. That leaves about 120, still above round 2's 99.

### Real share of open candidates, same three use cases (before decisions)

| Use case | Open | Real | Repeat | Noise | Round 2 |
|---|---|---|---|---|---|
| uc-queue-01 | 13 | 2 (15%) | 5 | 6 | 5 of 13 (38%) |
| uc-queue-03 | 22 | 2 (9%) | 10 | 10 | 2 of 15 (13%) |
| uc-walk-01 | 6 | 1 (17%) | 2 | 3 | 2 of 10 (20%) |
| Total | 41 | 5 (12%) | 17 | 19 | 9 of 38 (24%) |

- **uc-queue-01.** Real: the branch stops being a candidate while a request runs (`branch:gone`); something else handles it meanwhile (`branch:handled`). Repeat: the two product-wide extensions; `draft: rejected / replaced / stale` leaked from the include. Noise: four "not yet open" branch states, `Map: conflict`, `Map: stale-warning`. The eight handled candidates are all real questions (worker absent, stalled, cancelled, failed, question, re-queued, late draft, agent), so the rule now finds this use case's real branches; it just buries the two that remain.
- **uc-queue-03.** Real: `worker: absent` when the owner answers; `branch: gone` while the question waits. Repeat: 10 (product-wide ×2, include leak ×3, `request: failed`, `request: queued`, `branch: handled`, `Map: stalled`, `draft: discarded`). Noise: `agent:claude@ask` (asking is the deviation), three "not yet open" states, `request: done`, three Inbox states, two Map states.
- **uc-walk-01.** Real: the draft being played goes stale. Round 2's other real one ("replaced mid-play") is no longer asked: `ready → replaced` is an actor transition, so it is not a "while held" candidate, and the main path takes no draft transition, so it is not an "other way out" either.

### The 21 unpredicted extensions

(a) a rule could predict it; (b) interview territory.

| Extension | Class | Which rule |
|---|---|---|
| uc-queue-03 `no-answer` (the owner does not answer Claude for days) | a | `silent:`. Not made, because the owner is the viewer of Claude's step. See below. |
| uc-model-01 `dont-know` (the owner cannot answer Claude's question) | a | same |
| uc-cov-01 `reopen` | a | **reverse**: the step takes `open → not-applicable` and `not-applicable → open` exists. Ask "they take it back" where a taken transition has a reverse. |
| uc-edit-01 `undo` | a | reverse (as a product-wide "undo from History") |
| uc-queue-04 `redo` | a | reverse |
| uc-queue-05 `regret` (undo right after accept) | a | reverse: `accepted → ready` exists |
| uc-cov-01 `later` | a | a product-wide extension, if `appliesTo` could say "steps on screen Inbox" |
| uc-queue-06 `not-now` | a | same |
| uc-walk-01 `not-drawn` | a | an object candidate, if `screen-state` could hold a second state set |
| uc-cov-01 `wider` (rule closes more than ticked) | b | |
| uc-cov-01 `some`, uc-model-01 `part` (accept part of a draft) | b | |
| uc-model-01 `unread` (forty files accepted unread) | b | |
| uc-model-01 `wrong-value` | b | |
| uc-edit-01 `not-text`, uc-review-01 `reply-only`, uc-screens-01 `mode`, uc-queue-05 `tweak` | b | the other button on the same screen |
| uc-live-01 `in-extension`, uc-walk-01 `live-ext` | b | a limit of this round |
| uc-review-01 `gone-step` | b | |

9 (a), 12 (b). One more was predicted only because I declared `variants` on the sub-function (draft is one extension / changes main steps / adds use cases). `variants` earns its place.

**`silent:` still misses the Claude → owner wait.** Revision 3 says it fixed this ("after any non-system party"), then excludes the case where the persona "was the previous step's actor, viewer or in its views". A step by an agent needs a viewer, and in a one-person product that is always the owner. So the exclusion removes exactly the case the fix was for. Both silent candidates in the model are, again, in uc-review-01. Being the viewer of someone else's step should not exclude; having been the previous actor should.

### `derive3.py` against the spec

1. `extension:<id>` candidates come out `open`. The spec does not say a product-wide extension answers its own key. It should: status handled, with a decision only to turn it off.
2. An `include` step's transitions are asked as "other ways out" in the includer. The spec says the included use case's candidates "are asked there, not here". 18 open.
3. Unreached and uncaused ignore product-wide extension scenarios, though the spec says each makes one scenario per use case. `Header: disconnected` is reported unreached and is shown by the `disconnected` extension.
4. "Already there" emits `object:<o>:none`. The spec says "each state s with a transition s → c"; `none` is not a state.
5. A condition with no scope is skipped silently; the "Where does this apply?" item is not counted.
6. `answers` is honoured on any extension, wherever it is attached; the spec wants `silent:`/`agent:`/`external:`/`permission:`/`input:` keys answered only by an extension at that step.
7. `appliesTo.notUseCases` is still read; it is not in the spec.
8. Derived transitions are not applied by the walk. The spec is silent; see section 1.

## 3. Feature review

### 3.1 Last round's problems

| Round 2 | Status | Note |
|---|---|---|
| **F1** drafts stale by design (whole-file hash) | **Fixed** | Ops with per-op bases; unrelated edits no longer collide. New holes in 3.2. |
| Review anyway was per file | Fixed | Accept the rest, per op. |
| In-place edit staled a draft silently | Fixed | The field warns. A sibling draft's Accept dialog is not said to warn (uc-queue-02 `sibling`). |
| `project.json` a hot file | Fixed | Ops address entities; screen `status` is derived, so Claude no longer writes it. |
| **F2** `working` forever | Fixed in form | Heartbeat and re-queue. See 3.3: the heartbeat as specified cannot be trusted. |
| `queued` with nobody listening | Fixed | Header status and the command. |
| Retry missing, Cancel undefined, late draft | Fixed | In the table; late draft discarded to History. |
| `done` only with a draft | Fixed | `reply`. |
| Question with no answer | Fixed | Decide closes the branch and cancels. |
| Two workers | Fixed | Claim by rename. |
| Draft states not listed | Fixed | Table. `accepted` is called final and Undo leaves it. |
| Accept re-check at click | Fixed | |
| May Accept write a model that fails validate? | **Not fixed** | Invariants exist; nothing says Accept runs them or what it does on failure (uc-queue-05 `breaks`). |
| A model file that does not parse | Not fixed | What the explorer shows is still undefined. |
| **F3** "not here" could not be stored | Fixed | Decision `open`. |
| No Reopen | Fixed | |
| Rule outranked a written extension | Fixed | |
| Rule reach shown only after saving | Fixed | Preview. |
| Bulk decide over N files | Fixed | Writes in turn, reports failures. |
| Bulk decide on a branch with a draft or request | Partly | A `question` request is cancelled. A ready draft or a working request is not mentioned. |
| 108 Inbox rows | Fixed | Grouped; about 46 here. |
| Unreached state counted twice | Fixed | One item. |
| Drift row with no clearing action | Fixed | Clears on a passing run. "Run drift" in the browser is new and undefined (3.6). |
| Unreached state behind a rule | Partly | "Mark as mode". But `ask: false` only stops the candidate; by the definition of unreached the state still is. Say that modes are not listed as unreached. |
| Goal with no use case had no exit | Fixed | Later. |
| "Ask in interview" tied to nothing | Not fixed | No longer in the Inbox table at all; the review section still says the question list "is where Ask in interview goes". |
| Dead decisions (`gone`) | Partly | A validate warning; still no Inbox item or one-click removal. |
| Undo lost on reload; draft gone after Undo; Undo of a reject | Mostly fixed | History; the draft returns. Undo of a reject, and Redo, are implied (History keeps the whole draft; the tests say "undo and redo") but not stated. |
| Unconfirmed covered only two fields | Partly | The first model is now a draft. See 3.5. |
| Comments had no way in | Fixed | The built file collects comments; the served page is owner only. Replies still never reach the commenter. |
| Bound states reached without being shown | Fixed | `Walkthrough: stale-draft` is now correctly unreached here. |
| Walkthrough had no Accept; draft = one extension | Mostly fixed | A draft that adds use cases, or touches several, still has no defined place to be seen or played. |
| SSE while typing; conflict of field or file; serve cut off | Fixed | |
| A preview that ignores `screenState` | Fixed | Self-declared. The Walkthrough is not said to mark "not drawn" (uc-walk-01 `not-drawn`). |
| `wanted → exists` uncaused | Not fixed | Nothing says what flips a use case's or an extension's `status`. |
| Positional keys; id of a `*` extension; chained transitions; same-viewer `views`; no timer | Fixed | |
| Product invariants were not rules | Fixed in form | A rule with no `decides`. "Which invariant checks validate can run" is left to the builder, so both of mine are still text only. |
| A person acting through an outside tool | Partly | `Terminal` and `Editor` are external screens with `requires`. The owner editing a file is still either `owner` on an external screen or the external actor `worktree`. |

### 3.2 New holes: drafts as operations

1. **No operation inserts or moves.** Paths are by id, "except `-` for append". A draft cannot put a step between two steps or reorder them. The only way is `replace /steps` with the whole array as base, which is stale on any step edit: the whole-file problem again, for main-scenario changes.
2. **`add` has no base.** Two drafts that each add extension `already`, or state `view-only`, both apply. What does the second do: overwrite, refuse, go stale? Claude picks ids, so collisions will happen.
3. **Ops depend on each other; Accept the rest ignores that.** A draft adds a screen state and an extension that shows it. If the extension's op is stale, the rest writes a state nothing shows (uc-queue-02 `orphans`). Ops need groups ("these apply together or not at all").
4. **Stale by reference, not by path.** A draft adds an extension `at: pick`. The owner removes step `pick`. No op's target or parent changed, so the draft is `ready`, and Accept writes a dangling reference. Same for a decision that names a use case that was removed. Needs each op to list what it refers to, or Accept to validate the result.
5. **Stale by meaning.** The draft answers candidate X. Meanwhile X is decided not applicable, closed by a rule, or gone. The draft is `ready` and its Accept "closes" nothing.
6. **After Accept the rest.** What state is the draft in, and where do the skipped ops go? `accepted` loses them; the branch they answered may still be open with no draft.
7. **Editing a draft.** "Undoing an accept brings the draft back as ready, so the owner can edit it and accept again." Nothing else says a draft can be edited, or how (uc-queue-05 `tweak`). If it can, the pencil on a blue lane writes to `drafts/<id>/draft.json` and the "Saves to…" label must say so.
8. **Partial accept of a fresh draft.** One request may now carry many candidates ("draft them"). Nine extensions come back as one draft with one Accept (uc-cov-01 `some`); the first model is one draft of forty files (uc-model-01 `part`). Per-op or per-group accept exists only when the draft is stale.
9. **Undo order.** Undo applies inverse ops "if their targets are unchanged". Undoing an extension that a later accept nested inside is allowed by that test and leaves an orphan (uc-queue-04 `depends`). A refused Undo names what changed but offers no way on.
10. **A draft with no request.** Interview drafts and "add an extension" typed into Claude Code have no request id. Revise and Re-draft need a scope from somewhere.
11. **`history.jsonl` is committed and holds whole rejected and discarded drafts and inverse ops.** It grows without limit and will conflict in git on any two branches.

### 3.3 New holes: the request table and the heartbeat

1. **Who writes the heartbeat?** "`heartbeat` (run by the work loop)", every 30 seconds. The work loop is Claude. A model does not run anything while it is thinking or inside a long tool call, and a draft takes minutes. Either the heartbeat is Claude's own (then healthy requests are declared stalled after 2 minutes, re-queued, and the header says "No Claude session" while it works: uc-queue-06 `thinking`), or it is a background process started by `next --wait` (then it outlives a hung session and never detects one). The spec has to pick, and say what `done` from a worker that lost its claim does: today that path gives a lost draft or two drafts for one request.
2. **No cap on re-queue.** A request that kills its worker is re-queued forever (uc-queue-06 `poison`). After N stalls it should fail.
3. **`failed` leaves only by Retry.** The Inbox table offers Cancel; the status table does not. A failed request not worth retrying has no exit but Later.
4. **A question on a request with several candidates.** "A decision on the asked branch → cancelled." Deciding one of nine cancels the other eight.
5. **`done` requests and replies.** Nothing removes them. "Mark read" has to be stored somewhere; requests are git-ignored, so a reply is lost on another machine, and with it the only record of work Claude did outside the model (a code fix, a preview).
6. **Status in two places.** The claim renames the file to `<id>.working.json`; the JSON also has `status`. Cancel on a working request races the worker's next write.
7. **Cancel does not reach the worker.** Claude keeps working until `done`, and the draft is discarded. Acceptable, but History will fill with discarded drafts.

### 3.4 New holes: Later, the grouped Inbox, Changed outside, scope

1. **"Changed outside Journeys" has no baseline.** To know a file changed outside, serve must remember what it last wrote; no file in the list holds that. As written, every `git pull`, branch switch, or edit made while serve was down either goes unseen or floods the Inbox with one row per file. Its second action, "Undo from History", cannot work: History records drafts and direct edits, not outside changes. I wrote no use case for this flow, so `outside-change: unseen → seen` and `→ none` are uncaused in the model.
2. **A branch kept open on purpose keeps its row forever.** Decision `open` means "keep asking". The row `branches:<use case>` clears when no branch is open. One deliberate `open` (I have one, in uc-queue-01) pins the row and the Coverage count for good. "Kept open, seen" needs to count apart from "not looked at".
3. **Later: what is "content"?** A grouped row's content changes whenever any branch in that use case opens or closes, so it returns at once or, read the other way, never. Per kind, the spec should say what brings an item back.
4. **Later has no way back by hand** (a "Bring back" under the filter is not stated), and nothing says whether set-aside items still count in the rail.
5. **Later on a question hides a blocked request** (uc-queue-03 `no-answer`); Later on a draft lets it go stale unseen. Requests and drafts should not take Later, or should return on a timer.
6. **Condition with no scope → "Set scope".** Some conditions do apply everywhere (`invalid-model` here). The only exits are a false scope or rewriting it as a product-wide extension. The item needs "applies everywhere" or "make it a product-wide extension".
7. **Product-wide extensions show as 25 open candidates** in this model (script reading; the spec is unclear). In Coverage that is two rows in every use case for things already written.

### 3.5 Unreviewed

Formally fixed: Claude writes only through drafts, so everything passes an Accept. In practice the first model is one draft of every file, shown in one dialog with one button (uc-model-01 `unread`). After that click nothing is blue except the values Claude chose to mark. The anti-goal ("anything Claude wrote that the owner has not reviewed must look different") is met by definition, not by looking. Two cheap fixes: per-use-case accept for a draft that creates files, and "accepted, not yet opened" as a mark on a use case until the owner opens it.

### 3.6 States with no exit, items with no clearing action

| Thing | Problem |
|---|---|
| Request `failed` | Only Retry (3.3). |
| Request `question`, set aside with Later | Out of sight, blocked for good. |
| Request re-queued by stall | No cap. |
| Draft after Accept the rest | State undefined; skipped ops lost. |
| Inbox `branches:<use case>` with a kept-open branch | Never clears (3.4). |
| Inbox `outside:<file>` | "Undo from History" has nothing to undo. |
| Inbox `scope:<condition>` for a truly global condition | No honest clearing action. |
| Inbox unreached state marked as mode | Still unreached by definition. |
| Inbox Drift → "Run drift" | serve would have to launch Playwright against the app; not designed, and "the implement loop is unchanged this round". |
| Inbox comment on a step that no longer exists | Import behaviour undefined (uc-review-01 `gone-step`). |
| Decision on a key that is no longer a candidate | Validate warning only. |

### 3.7 Mockups against revision 3

Every mockup needs: the rail split into Work (Inbox, Coverage, History) and Model (Use cases, Screens, Objects, Conditions) with the new counts; the worker status in the header; "unreviewed" for "estimate" and "unconfirmed"; stable names with derived labels (`already`, shown as "1b").

| Mockup | Must change |
|---|---|
| **Inbox** | One row per use case for open branches, not one for all ("11 branches not decided, in 6 use cases"). Filters: add Requests, Replies, Changed outside, Scope, Unreached, Uncaused, Later; "Estimates" → Unreviewed, one row per use case. Remove "Ask Claude to work through the drafts". Drift row: "See Live / Ask Claude to fix" → "Run drift / Ask Claude to fix the app / Ask Claude to fix the spec". Comment row: add Mark addressed. Later on every row. Draft rows: a stale variant with Accept the rest. |
| **UseCaseMap** | "14 of 16 branches decided" → Extensions, Open, Dismissed, Unpredicted. "Persona · Alex as viewer" is no longer a candidate kind. Open branch actions: add Elsewhere and Keep open; drop "Ask in interview" or define it. Lane states for a request: queued, drafting, stalled, question, failed. Stale draft lane listing ops. A band above step 1 for product-wide extensions. The stale warning on an edited field. |
| **Walkthrough** | Accept, Revise, Reject on a draft scenario. A viewer switch (the mockup shows two phones side by side). "Not drawn" on the stage, if the spec adopts it. |
| **Coverage** | Intro text still lists personas as a source. Counts "Open 11 / Drafted 2 / Decided 104 / Decided by Claude, unconfirmed 6" → the four numbers. "Ask Claude to draft all 9" → "Ask Claude to draft them" (one request). Reopen on decided rows; Keep open; Elsewhere; the rule form with "closes N in M"; the bulk bar and its failure report; group by candidate; the Unpredicted tab. Rail position under Work. |
| **Loop** | Step 5: remove "Then it commits" and "Committed to your branch". "Writes: project.json · Share sheet 'Already shared' reached" is derived data; show ops instead. "Decided 14 → 15" → Open and Extensions. Step 2: header status, "No Claude session", stalled. Step 6: "Re-draft / Review anyway" → "Re-draft / Accept the rest / Reject" with the op list; question card "Answer / Not applicable…" → "Answer / Decide / Cancel"; Undo on a rejection → define or remove. Add a Reply card. After Undo, show the draft back as ready. |
| **Main** (Use cases) | Columns "Scenarios" and "Branches decided 19 of 20" → Extensions and Open. A Sub-functions heading. |
| **Screen** | "Not drawn" tiles. "Mark as mode" on an unreached tile. "Open branch … step 1" → a step label from its id. Status is derived. |
| **ScreenList** | The header says 5 unreached states, the filter says 4. Add a not-drawn count. |
| **Object**, **ObjectList** | Each transition names its cause (actor steps, timer, external, derived). Actions on an uncaused one: "Propose a use case / Set its cause / Remove the transition" (the mockup has "Add a rule"). Final states marked. |
| **Missing mockups** | History; Conditions (with the scope item); Definition; the Accept dialog in its "rest" form; the field conflict (two values); the disconnected banner; a Reply row; a Changed-outside row; the Later filter; the Unpredicted tab. |

## 4. Top changes for revision 4, ranked

### Planned features

1. **Decide who beats the heart, and what a late `done` does.** Evidence: 3.3 item 1; uc-queue-06 `thinking` and `poison`. A background heartbeat tied to the session process, a stall cap that ends in `failed`, and `done` refused from a worker that no longer holds the claim.
2. **Give ops groups, references and an insert.** Evidence: 3.2 items 1–6, 8; uc-queue-02 `orphans`, uc-cov-01 `some`, uc-model-01 `part`. Ops in named groups that apply together; each op lists the ids it refers to; `insert after <id>` and `move`; Accept validates the result and refuses on failure; any group can be accepted or left, stale or not.
3. **"Changed outside Journeys" needs a baseline, or should be cut this round.** Evidence: 3.4 item 1. Either serve stores the hashes of what it wrote (a new file) and treats a git checkout as one item, or the feature waits.
4. **Separate "kept open" from "not looked at", and define Later per kind.** Evidence: 3.4 items 2–5.

### The model

1. **Three small rule changes remove about 70 of 191 open candidates.** A product-wide extension answers its own key. A screen state bound to an object is not asked in a use case that does not hold that object. An included step's candidates stay in the sub-function (script fix).
2. **Trim "already there".** 36 open, mostly noise. Ask only "it is already done" (the `to` of the main path's first transition), and ask "not ready yet" only for states the author names; never emit `none`.
3. **Fix `silent:` for the agent → owner wait.** Drop "viewer" and "in its views" from the exclusion; keep "was the previous actor". Two unpredicted extensions become predicted.
4. **Add a "takes it back" candidate.** Where a step takes a transition that has a reverse, ask it. Four unpredicted extensions (Reopen, Undo, Redo, regret).
5. **Walk derived transitions**, and let `on` name a step or an op kind as well as a fact.

With model changes 1–4 applied by hand to this model: open falls from 191 to roughly 90, and unpredicted from 21 to 15 (21%).
