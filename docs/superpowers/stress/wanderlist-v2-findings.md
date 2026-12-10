# Revision 2 against the trip planner ("Wanderlist"): what it fixed, what it broke

Upgraded model: `/tmp/claude-0/s/790147121819/scratchpad/stress/wanderlist-v2/.journeys/`. Round-1 model, untouched: `/tmp/claude-0/s/790147121819/scratchpad/stress/wanderlist/.journeys/`.
The upgrade is scripted (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools2/up_wl.py`, `up_lib.py`, `dec_wl.py`): it reads the round-1 files and writes the v2 files.
All numbers come from `derive2.py` (not edited) or from scripts in `tools2/` that call its functions (`measure.py`, `nocand.py`, `ablate.py`, `verdicts2.py`, `check.py`).
`check.py` finds no broken reference in the upgraded files.

Same 10 use cases and 79 extensions. Main steps went from 43 to 42: uc-plan-03's step 3 ("Add four more places the same way") became a `repeat`, which renumbered five extensions (3.3).

## 1. Measures

### 1.1 The table

| | Round 1 (rev-1 rule, round-1 files) | Rev-2 rule on round-1 files | Rev-2 rule on upgraded files |
|---|---|---|---|
| Total candidates | 397 | 212 | **144** |
| Open before not-applicable triage | 289 | 126 | 75 |
| Open after | 223 | 108 | **57** |
| Extensions answering no candidate (of 79) | 20 | 23 | **24** |
| Unreached screen states | 7 of 70 | 7 | 3 of 71 |
| Uncaused transitions | 18 of 66 | 13 | 14 of 67 |
| Validate warnings | 2 (stale `persona:ben`) | 17 (object state unknown) | 0 |

Notes on the rows:

- "Open before triage" is open + not-applicable + elsewhere, old or new. On the upgraded files that is 57 + 16 + 2. This round I added 2 not-applicable (`silent:2`, `silent:4` in uc-plan-02) and 2 elsewhere (uc-res-01, pointing at uc-res-02); the other 14 carry over from round 1. Counting only this round's dismissals, the figure is 61.
- "Answering no candidate": round 1 counted extensions with no `candidate` field (20). `derive2.py` counts extensions that neither declare nor derive a key that is a candidate (23 on the same files). The upgrade did not improve it: 24. See 1.4.
- `derive2.py` does not report stale decisions. I counted them: 66 of 151 round-1 decisions name a key that is no longer a candidate under the new rule; 86 after the upgrade. I deleted them; the v2 files hold 72 decisions.
- Uncaused went 13 to 14 because I removed two transitions that round 1 had planted on the wrong step (1.3 in round 1); they are now honestly uncaused. The script also hides 5 (3.6, item 3): strictly it is 19.
- By kind, upgraded: object 54, screen 47, condition 34, silent 4, permission 2, external 2, agent 1.

| Use case | Candidates | Open | Handled | N/A | Rule | Elsewhere | Extensions |
|---|---|---|---|---|---|---|---|
| uc-plan-01 | 13 | 5 | 6 | 0 | 2 | 0 | 8 |
| uc-plan-02 | 15 | 2 | 4 | 7 | 2 | 0 | 8 |
| uc-plan-03 | 18 | 8 | 9 | 0 | 1 | 0 | 9 |
| uc-res-01 | 14 | 6 | 3 | 0 | 3 | 2 | 8 |
| uc-res-02 | 16 | 8 | 7 | 0 | 1 | 0 | 7 |
| uc-road-01 | 20 | 1 | 10 | 9 | 0 | 0 | 11 |
| uc-road-02 | 13 | 7 | 6 | 0 | 0 | 0 | 9 |
| uc-money-01 | 7 | 3 | 4 | 0 | 0 | 0 | 6 |
| uc-money-02 | 9 | 7 | 1 | 0 | 1 | 0 | 6 |
| uc-guide-01 | 19 | 10 | 7 | 0 | 2 | 0 | 7 |
| **Total** | **144** | **57** | 57 | 16 | 12 | 2 | 79 |

The Inbox is now 57 open branches + 10 unconfirmed frequencies + 3 unreached + 14 uncaused = **84 rows**. Round 1 had 328 (262 after triage).
`uc-road-01.json` went from 667 lines to 608: decisions 232 to 110, extensions 323 to 362.

### 1.2 Where the drop comes from

Ablation on the upgraded files (`ablate.py`):

| Variant | Candidates | Open | Extensions answering none |
|---|---|---|---|
| Upgraded, as written | 144 | 57 | 24 |
| Without any `when` binding | 190 | 87 | 21 |
| With round-1 conditions (no `concerns`) | 185 | 95 | 24 |
| Without `start.conditions` | 147 | 58 | 22 |
| Without `start.objects` | 124 | 43 | 21 |

The rule change alone takes 397 to 212. `concerns` on conditions removes 41 more (every condition used to be a candidate in 9 or 10 use cases). Bindings remove 46 and cost 3 extensions their candidate.

### 1.3 Hand classification, same two use cases as round 1

Full lists in the appendix.

| | Round 1 | Revision 2 |
|---|---|---|
| Candidates in uc-plan-02 + uc-road-01 | 102 | 35 |
| Real (an extension answers it, a rule answers it, or it is a real gap) | 34 (33%) | **17 (49%)** |
| Noise | 60 (42 noise + 18 main-scenario) | 16 |
| Duplicate | 7 | 2 |
| Real, but another use case's | 1 | 0 |
| Rows the owner has to read (open + not-applicable + elsewhere) | 76 | 19 |
| of which real and unwritten | 8 (11%) | **3 (16%)** |

The list is a third of its size and half of it is real. But look at what happened to round 1's 8 real, unwritten finds:

- 3 still surface as open: Ben's move undoing Ana's optimised order (`route:optimized`), the routes provider failing (`maps-down`), a route gone stale offline (`route:stale`).
- 1 is still a candidate but shown as **handled** when it is not: `screen:Itinerary:changed-by-other` in uc-road-01 (other people's changes arriving at sync). I gave step 5a.2 a `views` entry for Ben's phone ("Ben is told"), which shows that state, so the derived status closes Ana's question. See 3.2.
- 4 are gone:
  - `object:route:unavailable`: the route can only be created unavailable (`null → unavailable`), and a state reached at creation is never a candidate.
  - `object:membership:viewer` (a viewer ticking Visited offline): no main step touches the membership; round 1 only had it because extension steps fed the rule. `Itinerary: read-only` is bound to it, so the screen candidate is gone too.
  - `screen:Map:search-failed` (searching while offline): bound to `condition:maps-down`, which round 1 had marked not applicable here. One binding, two different questions.
  - `condition:signed-out` (the sign-in expiring during days offline): I scoped the condition to the two screens a signed-out person can reach. That was the honest scope and it removed a real find.

Revision 2 surfaced no new real gap anywhere in this model. All three real candidates of the new kinds point at extensions I had already written.

The 9 candidates of the new kinds, across all ten use cases: 3 real, 4 duplicate, 2 noise.

| Candidate | Verdict |
|---|---|
| `agent:2` uc-res-01 (the email reader) | Real. Answers 2c and 2f, which had no candidate, plus 2a, 2b, 2e. |
| `external:1` uc-res-02 (the airline) | Real. Answers 1a and 1c, which had no candidate. |
| `permission:1` uc-guide-01 | Real. Answers 1a (Ben tries to publish), which round 1 could only tag with a stale `persona:ben`. |
| `permission:2` uc-guide-01 | Duplicate of `permission:1`: the same owner-only rule on the next step. |
| `external:2` uc-res-02 (push) | Duplicate of `condition:offline` and `notifications-off`. |
| `silent:3` uc-plan-01 | Duplicate of `object:membership:expired` (Ben opens the link late). |
| `silent:3` uc-guide-01 | Duplicate of `object:guide:unpublished` (Rui arrives late). |
| `silent:2`, `silent:4` uc-plan-02 | Noise. Two people editing at once is not a hand-off. |

### 1.4 Round-1 extensions that answered no candidate

Of the 20: **7 now answer one, 13 still do not.** And 11 extensions that had a candidate in round 1 lost it, so the count went up, 20 to 24.

Of the 7, four are due to the new kinds: uc-res-01 2c and 2f (`agent:2`), uc-res-02 1a and 1c (`external:1`). The other three (uc-res-01 1a, uc-res-02 1d, uc-road-02 2c) count only because status is now derived from what a step shows or enters.

The 13 that still answer nothing:

| Extension | Why no candidate |
|---|---|
| uc-plan-02 4a, Ben adds the same place in the same second | Concurrency. Deferred by the spec. |
| uc-plan-02 1a, Ana removed Ben an hour ago | No main step touches the membership. The removal is another person's act in an unwritten use case. |
| uc-road-01 5c, Ana removed from the trip while offline | Same. |
| uc-money-02 2a, Ben sends $100, not $112.30 | Another person's act outside the product, inside Ana's step. No hand-off between steps, so no `silent:`. A value. |
| uc-money-01 4a, Ana edits the amount | An attribute edit; no state changes. |
| uc-money-02 3a, a taxi a week later | Something after the end. |
| uc-money-01 2b, a friend not on the trip | A person who is not a persona. |
| uc-plan-01 3c, the link is forwarded to a friend | Same; one invite, two memberships. |
| uc-plan-01 1b, no dates yet | A data variant. |
| uc-road-02 2b, timed tickets | Depends on an attribute of a reservation. |
| uc-guide-01 5a, leaves the form, returns next day | A gap in time inside one persona's steps. |
| uc-plan-02 2b.3a, Ana lets it go | Nested; a choice. |
| uc-road-02 3a, skipped the wrong one | A slip and an undo. |

The 11 that lost their candidate:

| Extension | Round-1 candidate | Why it is gone |
|---|---|---|
| uc-plan-02 2c, Ben can only view | `object:membership:viewer` | No main step touches the membership. `requires: editor` does not help: roles belong to the persona, and Ben is an editor. |
| uc-plan-03 3a (was 4a), no walking route | `object:route:unavailable` | A state reached at creation is never a candidate. |
| uc-money-02 1a, a member left owing money | `object:membership:left` | I bound `Settle up: member-left` to it; the main scenario does not touch memberships, so neither key exists. Unbound, it would be a candidate and handled. |
| uc-money-02 1b, the trip is not over | `object:trip:in-progress` | A different starting state. |
| uc-road-01 2a, never downloaded | `object:offline-copy:none` | `none` is the start state. A different start. |
| uc-guide-01 4a, Rui is signed in | `condition:signed-out` | The use case assumes signed-out; the opposite gets no candidate. |
| uc-money-02 2b, Ben marks it paid himself | `persona:ben` | Kind dropped. "The person who is owed" is not a role a persona has. |
| uc-plan-01 1a, uc-res-01 2d, uc-res-01 4a, uc-road-01 3a | screen keys | The screen (New trip, Import inbox, Reservation, Place sheet) appears only in extension steps. Candidates come from main steps only. |

## 2. Round-1 findings: fixed, partly fixed, not fixed

### Fixed

- **1.3 states nobody causes.** `cause: timer | external`. I removed six planted transitions (uc-road-02 step 1 and 1a, uc-plan-01 3b, uc-road-01 2b, uc-plan-02 1a, uc-guide-01 3a). `trip: in-progress → past` is no longer uncaused. Two that were hidden by planting (`membership: editor → removed`, `guide: published → unpublished`) are now correctly reported: no use case removes a member or unpublishes a guide.
- **1.12 a rule that contradicts an extension.** `r-last-write` scoped to the plan and res groups; it no longer closes uc-road-01 or uc-money-01.
- **2.1, 2.3, 2.4, 2.6, 2.7, 2.8, 2.9**: what `screen` means, extension steps and candidates, roles, creation, main-scenario states, several extensions per candidate, nested rejoin.
- **2.11 a transition the object does not declare.** `"from": "*"` made it cheap: I added `* → none` to the offline copy and uc-road-01 5c now uses the right transition.
- **4.4 stale `persona:ben`.** `permission:1` replaces it in uc-guide-01.
- **Ranked 1, 5, 7** (narrow the rule; what `screen` means; scoped rules).

### Partly fixed

- **1.1 two people at once.** `viewer` says whose phone (29 steps). `views` shows the other person's screen (4 steps). Unordered steps are deferred, the other order of two edits is still a second unrelated extension, and uc-plan-02 4a still has no candidate. The new `silent:` kind misfires on exactly this use case.
- **1.4 a condition that is the main scenario.** `start.conditions` removes the false "not applicable" in uc-road-01, uc-guide-01 and uc-plan-02. It has no polarity (the signed-in case gets no candidate), no step ("offline from step 2 on"; step 1 is on wifi) and no person (signed-out is true of Rui, not of Ana in the same use case).
- **1.6 collections.** `repeat` fits uc-plan-03. Settling 23 expenses at once, five reservations from one email and partial sync are deferred.
- **1.7 other systems.** The reader as an `agent` and the airline as `external` work well: 2 candidates, 8 extensions answered. The maps provider is never a step's actor (it answers inside Ana's steps), so it gets no candidate and the old condition still does that job. "Nothing happens and the trip is wrong" is asked by `external:1` but still has no step.
- **1.8 time zones.** `concerns` on the condition: 10 use cases to 8, because the Itinerary screen is nearly everywhere. The rule still closes 6 of them on one sentence (round-1 item 4.5).
- **1.9 permission.** uc-guide-01 works, by accident: the candidate fires because Rui, a stranger, lacks the owner role, not because Ben does (Ben is not on that goal). Roles per trip (editor here, viewer there) and roles relative to an object (the person owed) cannot be said.
- **2.2 replaces or follows.** `mode`. Neither value fits uc-road-01 1c (the wifi drops during step 1): the stall is still derived before the tap it interrupts.
- **2.12 a rule decides one key.** A pattern now; the script also takes a list, the spec does not say so.
- **4.2 unreached.** 7 to 3. `ends` fixed two (`Offline download: done`, `Invite sheet: sent`). Two more left the list because their bound object state is entered somewhere, though no step shows them. Two honest gaps remain, plus one default-state artefact (`Import inbox: instructions`).
- **4.3 uncaused.** The clock is out. 12 of the 14 are still ordinary edits nobody writes a use case for (archive a trip, change a role, delete an expense), and the Inbox still offers "propose a use case, add a rule, remove the transition" for each.

### Not fixed

- **1.2 changes that are not a change of state.** No `changes`. Moving an item to another day, the main thing collaborators do, is still invisible to every derived number.
- **1.5 one object per device and person.** Deferred. Ben's offline copy and Ana's are one object.
- **1.10 people who are not personas.** Cleo is still a `system` step.
- **1.11 an early choice that changes a later step.** uc-plan-01 2a still repeats steps 3 and 4.
- **2.13 unconfirmed frequency.** Example and text still disagree.
- **4.1 scenarios.** A different start is still a detour (uc-road-01 2a still passes through the download). A rejoin still claims the main outcome (uc-plan-02 2b.3a, the lost note). No scenario has the two edits in the other order.
- **Ranked 2 (second half), 3, 4, 6**: `changes`; concurrency as a source of candidates; instances; alternative starts and an outcome per scenario.

## 3. New problems

### 3.1 Candidates vanish without a word

1. **A bound screen state is never a candidate, even when its bound key is not one.** `Itinerary: read-only` is bound to `membership:viewer`. Seven use cases show the Itinerary and none of their main steps touches a membership, so "what does a viewer see here?" is asked nowhere. 21 (use case, bound state) pairs fall in this hole; about half were real questions in round 1.
2. **Main steps only.** Right as a rule (round 1 asked for it), but four screens exist only inside extensions and their states are now asked nowhere.
3. **A state reached at creation is never a candidate.** `null → unavailable` for a route, `null → pending-sync` for an expense.
4. **Scoping a condition is a judgement that deletes rows.** Mine removed a real one (sign-in expiring offline). Nothing shows what a `concerns` list excluded.
5. **One binding per state.** `Map: search-failed` means offline or provider down. Bound to one, the other question is gone, and it inherits the first one's decision.

### 3.2 Derived "handled" is blind to who is looking, and cannot be undone

A candidate raised by Ana's step is marked handled because an extension shows that state on Ben's phone in a `views` entry. The spec says "one of its steps shows that screen state" and does not mention the viewer. No decision can reopen it. Three handled statuses here are derived only; one is wrong, and it hid a round-1 real find.

### 3.3 Step-number keys

- Turning uc-plan-03 step 3 into a `repeat` removed a step. I had to change 5 extension ids, 5 `at` values, 2 rejoins and 1 decision: 13 edits. A missed one would not be reported, because `4a` still exists afterwards; it is just a different extension.
- I inserted one step at the front of each use case that has numbered keys (5 use cases, 9 keys, all decided): 7 decisions go stale, **2 silently attach to another step**, 7 new numbered keys open.
- The upgrade orphaned 13 declared `candidates` entries on extensions, which `validate` would report as errors.

### 3.4 The new kinds fire on the wrong thing

- **`silent:`** fires on every change of persona. In the one use case about two people (uc-plan-02) both are noise. The other two duplicate a timer or object candidate. It does not fire where the wait is real: after a push, Ana has to notice it (uc-res-02 step 3 follows a system step, so there is no "previous persona"); and "after Ben's bank transfer arrives" is inside one step (uc-money-02).
- **`permission:`** is one candidate per step that carries `requires`, so one rule on two consecutive steps is two rows. It checks goal personas, not who could be on the screen.
- **`external:` and `agent:`** work when the system has its own step, and that is a matter of writing style. The failure lists overlap: the reader is an agent that is also slow (2e), which is the external list.

### 3.5 Constructs that were awkward

- **`ends`.** 50 added (21 main, 29 extension). 14 of the 21 main ones were generated from the next step's `screen`.
- **`screen` as where the action happens.** "Open the app", "tap the link" have no such screen. Step 1 of uc-res-01 happens in Ana's mail app; an `external` screen fits that well.
- **Extensions have no "given".** Once the planted transitions are gone, an extension cannot say "in this branch the copy is already stale". It relies on a screen binding or on the `candidates` list. Modellers will plant the transition again to get "handled".
- **Ids after a `repeat` or a range.** uc-plan-02 `1a` is now `at: 2`; renaming it means editing decisions.
- **`appliesTo`.** And or or between keys is not stated.
- **Timer actor.** I declared none: no step needs one once timer transitions exist. The kind makes no candidates and drives nothing here.
- **`decisions.extensions` and `extension.candidates`** say the same thing in two places; the upgrade had to keep both in step.

### 3.6 Where `derive2.py` and the spec disagree

1. **Permission**: the script adds the use case's `personas` to the goal's. No effect in this model (2 either way).
2. **Start states**: the script treats every state in `start.objects` as entered by the main scenario. This removes `offline-copy:none` in uc-road-01.
3. **`from` omitted and `from: null`** are the same to the script in the uncaused check, so a creation counts as taking every transition into that state. Strictly 19 transitions are uncaused, not 14: `item: unscheduled → scheduled`, `scheduled → unscheduled`, `visited → scheduled`, `guide: unpublished → published`, `trip: in-progress → planning` are hidden.
4. **`decides` as a list** and **`appliesTo.notUseCases`** are in the script only.
5. **`repeat`** is ignored by the script; the spec does not say whether a repeated span changes candidates.
6. **Stale decisions** are not counted by the script.

## 4. Top 5 remaining spec changes

1. **Stop candidates vanishing silently.** A bound screen state falls back to a screen candidate when its bound key is not a candidate in that use case; states reached at creation count; a state may have more than one `when`; the Conditions screen shows what a `concerns` list excluded. Evidence: 11 extensions lost their candidate; extensions with none went up, 20 to 24; 4 of round 1's 8 real finds are gone; `read-only` asked in 0 of the 7 use cases that show the Itinerary.
2. **Ask "who else, and when" directly.** Replace "a different persona acts" with two things: a marked wait between steps (someone has to notice, answer or pay, whether the previous actor was a person or a system), and "another actor changes an object this step holds". Evidence: 4 `silent:` candidates, 0 new information, 2 pure noise in the use case about two people; uc-plan-02 4a, uc-money-02 2a and the notice-the-push wait get nothing; `condition:other-editor` is still the only hook and I had to assume it away in uc-plan-02.
3. **Derived "handled" must respect the viewer and be reopenable.** Evidence: 3.2.
4. **Starts and roles in context.** An extension that states the object states and conditions it assumes (a `given`), with the opposite of an assumed condition as a candidate; roles that come from an object's state (membership: viewer) or relation (the person owed). Evidence: uc-road-01 2a, uc-money-02 1b, uc-guide-01 4a, uc-plan-02 2c and uc-money-02 2b all lost or never had a candidate; six planted transitions removed with nothing to replace them.
5. **Stable step ids, and an uncaused list that separates gaps from plain edits.** Evidence: 13 edits to remove one step; 7 stale and 2 misattached decisions from one insertion; 12 of 14 uncaused rows are edits nobody will write a use case for, and 5 more are hidden by the `from: null` conflation.

## Appendix: every revision-2 candidate of the two hand-classified use cases

Status is what `derive2.py` gives on the upgraded files. "derived" means no decision and no `candidates` entry: the status comes only from an extension step showing that state.

### uc-plan-02: Two people rearrange the same day at once (15 candidates)

| # | Anchor | Candidate | Status | Verdict |
|---|---|---|---|---|
| 1 | 1 | `condition:offline` | handled(3a) | real |
| 2 | 1 | `object:item:removed` | handled(2b) | real |
| 3 | 1 | `object:item:skipped` | not-applicable | noise |
| 4 | 1 | `object:item:unscheduled` | not-applicable | noise |
| 5 | 1 | `object:item:visited` | not-applicable | noise |
| 6 | 1 | `object:trip:deleted` | rule(r-deleted-trip) | real: answered by rule |
| 7 | 1 | `object:trip:in-progress` | not-applicable | noise |
| 8 | 1 | `screen:Itinerary:conflict-banner` | handled(2a) | real |
| 9 | 1 | `screen:Itinerary:empty-day` | not-applicable | noise |
| 10 | 1 | `screen:Itinerary:time-clash` | handled(4b) | real |
| 11 | 2 | `silent:2` | not-applicable | noise: two people editing at once is not a hand-off |
| 12 | 3 | `object:route:optimized` | open | real: unwritten: Ben's move undoes Ana's optimised order |
| 13 | 4 | `silent:4` | not-applicable | noise: two people editing at once is not a hand-off |
| 14 | uc | `condition:device-tz-differs` | rule(r-place-time) | real: answered by rule |
| 15 | uc | `condition:maps-down` | open | real: unwritten |

Tally: real: 8; noise: 7.

### uc-road-01: Download the trip and use it without signal (20 candidates)

| # | Anchor | Candidate | Status | Verdict |
|---|---|---|---|---|
| 1 | 1 | `condition:other-editor` | handled(5a) | duplicate: of offline-copy:conflicted |
| 2 | 1 | `condition:weak-signal` | handled(1c) | real |
| 3 | 1 | `object:trip:past` | not-applicable | noise |
| 4 | 1 | `object:trip:planning` | not-applicable | noise |
| 5 | 1 | `screen:Offline download:no-space` | handled(1a) | real |
| 6 | 2 | `screen:Itinerary:changed-by-other` | handled(5a) derived | real: unwritten (others' changes arriving at sync), but shown as handled: 5a.2 shows this state on Ben's phone |
| 7 | 2 | `screen:Itinerary:conflict-banner` | handled(5a) | duplicate: of offline-copy:conflicted |
| 8 | 2 | `screen:Itinerary:empty-day` | not-applicable | noise |
| 9 | 2 | `screen:Itinerary:time-clash` | not-applicable | noise |
| 10 | 2 | `screen:Trips:empty` | not-applicable | noise |
| 11 | 3 | `object:item:removed` | handled(5a.1a) | real |
| 12 | 3 | `object:item:skipped` | not-applicable | noise |
| 13 | 3 | `object:item:unscheduled` | not-applicable | noise |
| 14 | 3 | `object:route:optimized` | not-applicable | noise |
| 15 | 3 | `object:route:stale` | open | real: unwritten |
| 16 | 4 | `object:offline-copy:stale` | handled(2b) | real |
| 17 | 5 | `object:offline-copy:conflicted` | handled(5a) | real |
| 18 | uc | `condition:device-tz-differs` | handled(2c) | real |
| 19 | uc | `condition:free-plan` | handled(1b) | real |
| 20 | uc | `condition:maps-down` | not-applicable | noise: offline covers it; it also swallowed Map:search-failed, which was real |

Tally: duplicate: 2; real: 9; noise: 9.
