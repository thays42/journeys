# Wanderlist (trip planner): revision 3 findings

Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/wanderlist-v3/.journeys` (10 use cases, 79 extensions, as before).
Rule: `/tmp/claude-0/s/790147121819/scratchpad/stress/derive3.py`, not edited.
Upgrade scripts (read v2, write v3): `/tmp/claude-0/s/790147121819/scratchpad/stress/tools3/up3_lib.py`, `up3_wl.py`, `dec3_wl.py`; measures: `measure3.py`, `types3.py`, `touches.py`; edit test: `edit_test.py`.

Short version: revision 3 gave back most of what revision 2 lost. Seven of round 1's eight real finds are open rows again (round 2 had three). Unpredicted extensions fell from 24 to 14, and the real share of the rows the owner reads in the two sample use cases went from 16% to 35%. The cost is 35% more candidates and 60% more open rows than round 2. And the rule still does not ask the question this product is about: what if another member changes the thing while I hold it. `membership: removed`, `trip: deleted`, `expense: reopened` and `guide: unpublished` are candidates in no use case.

## 1. Measures

### 1.1 The table

| | Round 1 (rev 1) | Round 2 (rev 2, v2 files) | Rev-3 rule on v2 files, untouched | Round 3 (rev 3, v3 files) |
|---|---|---|---|---|
| Candidates | 397 | 144 | 186 | 194 |
| Open before triage | 289 | 75 | 105 | 102 |
| Open after triage | 223 | 57 | 105 | 91 |
| Unpredicted extensions | 20 of 79 | 24 of 79 | 22 of 79 | 14 of 79 |
| Unreached screen states | 7 | 3 | 5 | 5 |
| Uncaused transitions | 18 | 14 | 19 | 18 |
| Stale decisions | 2 | 0 (66 pruned by hand) | 13 | 0 (4 dropped by hand, 14 carried) |
| Warnings | – | 0 | 29 | 3 |

"Open before triage" is open plus the 11 not-applicable decisions I made this round (10 in the two sample use cases, 1 on a `silent:` key). 14 decisions were carried from round 2.

How the 22 became 14. Three were pure key migration (`permission:1` to `permission:owner@share`, `agent:2` to `agent:reader@read`, `external:1` to `external:airline@change`). Two came from `inputs` (both date extensions of "new trip"). One came from "already there" (`trip-not-over` answers `object:trip:in-progress`). Two came from `answers` on something a later step or a `views` entry shows (`same-item` shows the conflict banner on Ben's phone; `no-download` ends on the no-offline-copy map).

How much of "predicted" is my own word. 17 of the 65 predicted extensions match a candidate only through `answers` or `on`. Without those links 31 are unpredicted, not 14; that is worse than round 1's 20. Eight of the 17 are `on: condition:…`, which is what `on` is for. The rule alone sees 48 of 79.

### 1.2 Where the candidates come from

| Type of candidate | Total | Handled | Open | Decided | Rule |
|---|---|---|---|---|---|
| Object, other ways out | 22 | 14 | 5 | 3 | 0 |
| Object, while held (timer, external) | 10 | 0 | 6 | 4 | 0 |
| Object, already there: "not yet" | 30 | 8 | 15 | 7 | 0 |
| Object, already there: "already done" | 2 | 2 | 0 | 0 | 0 |
| Object, key ends in `:none` | 12 | 1 | 6 | 5 | 0 |
| Screen, unbound state | 49 | 16 | 29 | 4 | 0 |
| Screen, bound state whose key is not a candidate here (fallback) | 20 | 3 | 16 | 1 | 0 |
| Condition (incl. values) | 31 | 17 | 7 | 0 | 7 |
| External | 7 | 4 | 3 | 0 | 0 |
| Input | 6 | 2 | 4 | 0 | 0 |
| Agent, permission, silent, variant | 5 | 4 | 0 | 1 | 0 |

- **Other ways out** works: 14 of 22 answered.
- **While held** is 0 for 10. All ten are "the trip's dates arrive" (`planning → in-progress`, `in-progress → past`) or a booking changing in a use case that is not about bookings.
- **"Not yet"**: 30 asked, 8 closed by an extension, but only 2 of the 8 are the question asked (`trip-not-over`, `viewer`). The other 6 are a key coincidence: `object:item:removed` is asked as "the item is not yet scheduled" (because `removed → scheduled` is the undo) and closed by `deleted-under`, where Ben deletes it. The answer is real; the question was something else.
- **`:none`**: 12 candidates such as `object:trip:none` ("the trip does not exist yet") in a use case that starts inside the trip. 11 are noise. The twelfth, `object:offline-copy:none`, is a real key that means three different things (download failed; wiped after removal; never downloaded).
- **The Itinerary screen** has 8 states and is shown in 8 use cases: 40 candidates, 5 handled, 31 open. A third of all open rows. `ask: false` does not help; none of the states is a mode.

### 1.3 Hand classification, same two use cases as before

uc-plan-02 and uc-road-01. Rows the owner has to read (open before triage):

| | Rows | Real | Duplicate | Noise | Real share |
|---|---|---|---|---|---|
| Round 1 | 76 | 8 | – | – | 11% |
| Round 2 | 19 | 3 | – | – | 16% |
| Round 3: uc-plan-02 | 8 | 2 | 0 | 6 | |
| Round 3: uc-road-01 | 12 | 5 | 2 | 5 | |
| Round 3: both | 20 | 7 | 2 | 11 | 35% |

All candidates of the two use cases, whatever their status: round 1, 34 real of 102 (33%); round 2, 17 of 35 (49%); round 3, 21 of 47 (45%), 3 duplicate, 23 noise.

uc-plan-02:
- Real (2): `object:route:optimized` (Ben's move undoing Ana's optimised order), `external:maps@push-ana` (the routes provider failing when the day is recomputed; I put `uses: ["maps"]` on that step).
- Noise (6): `object:item:none`, `object:trip:none`, `object:route:none`, `object:membership:invited`, `object:route:stale`, `screen:Itinerary:reservation-changed`.

uc-road-01:
- Real (5): `object:membership:viewer`, `object:route:stale`, `screen:Map:no-route`, `screen:Map:search-failed`, `screen:Itinerary:changed-by-other`.
- Duplicate (2): `condition:other-editor`, `screen:Itinerary:conflict-banner` (both are the written `conflict` extension).
- Noise (5): `object:membership:invited`, `object:item:none`, `object:item:visited`, `object:route:none`, `screen:Itinerary:reservation-changed`.

Round 1's 8 real, unwritten finds: 7 are open rows now. Round 2 had 3 open, 1 hidden, 4 gone.
- Back through "already there": the viewer ticking Visited offline (`membership:viewer`).
- Back through the bound-state fallback: no route offline (`Map: no-route`, bound to `route:unavailable`).
- Back because I removed the `maps-down` condition and its binding: searching offline (`Map: search-failed`).
- No longer hidden: `Itinerary: changed-by-other`. A `views` entry does not count as handling any more.
- Still gone: the sign-in expiring during days offline. `account` is scoped to the two screens a signed-out person reaches; that is the honest scope.

Two of the seven came back through the two rules that are otherwise the noisiest (fallback, "not yet"). See 4.1.

### 1.4 The 14 unpredicted extensions

(a) a candidate kind could reasonably predict it; (b) a choice or idea no rule should derive.

| Use case | Extension | Class | Which kind |
|---|---|---|---|
| uc-plan-02 | removed-member: Ana removed Ben an hour ago | a | object: another person's transition on a state this path holds (`membership: editor → removed`) |
| uc-money-02 | corrected: an expense already settled is corrected | a | object: a person's transition out of the state the path ends in (`settled → reopened`) |
| uc-plan-02 | same-second: both add Belém Tower | a | concurrency (deferred); the condition `other-editor` is assumed at the start, so it cannot be asked |
| uc-res-01 | duplicate: Ben already forwarded it | a | "already there" for an object that starts as `none`: it already exists |
| uc-money-01 | outsider: a friend not on the trip | a | collections (a participant who is not a member) |
| uc-money-02 | late-taxi: an expense a week after settling | a | collections (the set changes after it was closed) |
| uc-road-01 | added-later: place added after the download | a | collections (some items are in the copy, some are not) |
| uc-guide-01 | comes-back: leaves the form, returns next day | b | |
| uc-money-01 | ana-edits: thinks the amount is wrong | b | |
| uc-money-02 | short-payment: sends $100, not $112.30 | b | a value in the outside world |
| uc-plan-01 | forwarded: the link reaches a third person | b | |
| uc-plan-02 | let-go: Ana chooses Discard | b | a choice inside an extension |
| uc-res-01 | day-zero: the flight leaves before Day 1 | b | a value rule |
| uc-road-02 | timed-tickets: Sintra is booked for today | b | a domain fact |

7 are (a): 2 another person's transition, 1 concurrency, 1 already exists, 3 collections. 7 are (b).

### 1.5 Collections

Still deferred. It hurts more here than in the store, because a trip is a set of items, members, expenses and bookings.

- 3 of the 14 unpredicted extensions, 4 with `duplicate`.
- 14 instance names in 6 use cases (`item#market`, `item#belem`, `trip#ana`, `trip#copy`, `reservation#flight`, `reservation#hotel`, `expense#taxi`, …). They took the walk warnings from 29 to 3. They cannot say "one of the five": uc-road-01 `flaky` ("three of five changes are sent") is still one object in one state before and after.
- `repeat` on uc-plan-03 ("until five places are on Day 2") is read by nothing. The walk plays the loop once.
- Uncaused: 18 transitions, 11 of them ordinary edits of one member of a set (unschedule an item, change a member's role, delete an expense). The list has not changed since round 1.
- Settling up is over 23 expenses; the model has one `expense`.

## 2. Edit test

uc-plan-01 (new, invite, link, join; 8 extensions), then one swap each in uc-plan-02 and uc-plan-03. `tools3/edit_test.py`.

| Edit | Decisions stale | `answers` dead | References broken | Silent changes |
|---|---|---|---|---|
| Insert a person step (`cover`) between `new` and `invite` | 0 | 0 | 0 | none |
| Insert a system step (`remind`: "send Ben a reminder") between `invite` and `link` | 0 | 1 | 0 | `silent:ben@link` stops being a candidate, because the step before Ben's is now a system step. `late-link` still lists it in `answers`. Nothing reports it. The wait is still there; the question is gone. |
| Swap `link` and `join` | 0 | 1 | 0 | `silent:ben@link` (handled) is replaced by `silent:ben@join` (open). `already-member` now replaces `link`. 1 warning. |
| Swap `new` and `invite` | 0 | 0 | 0 | `view-only` and `no-connection` lose their prefix (they now start the scenario); 2 warnings |
| uc-plan-02: swap `ana-opens` and `ben-drags` | 0 | 0 | 0 | new open `silent:ana@ana-opens` (the `views` entry that said Ben was present is now on the second step); the 5 scenarios that leave at `ben-drags` lose their prefix |
| uc-plan-03: swap `search` and `add` (inside `repeat: search..add`) | 0 | 0 | 0 | the repeat is backwards and nothing says so; 3 extensions lose their prefix |

Round 2, one inserted step in the same kind of use case: 7 decisions stale, 2 silently re-attached. Round 3: no decision breaks on an insert. Fixed.

What is left:

1. **`silent:` depends on the step before.** Its key names its own step, but whether it exists is decided by the previous step's actor, viewer and `views`. Adding a system step in front removes it without a trace. Had it carried a decision, the decision would go stale, which is at least visible. An `answers` entry that points at a key that no longer exists is reported nowhere.
2. **Presence is positional.** `views` suppresses `silent:` only from the step directly before. I had to add the same `views` entry to two steps of uc-plan-02 to say "Ben is there the whole time".
3. **Ranges and repeats are not checked for order.**

## 3. Round-2 findings: fixed, partly, not

Numbers are the items of my round-2 file.

### Fixed

- **3.1 states reached at creation; chained transitions; "main enters".** `route: none → unavailable` is an "other way out" of `none`; `no-route` is predicted from the model alone.
- **3.2 `views` closing another person's question.** `changed-by-other` in uc-road-01 is open again.
- **3.3 step-number keys.** See the edit test. The 13 hand edits that uc-plan-03's `repeat` cost in round 2 would be none now.
- **3.4 external only when the system has its own step.** `uses: ["maps"]` on five steps; `search-down` and `routes-down` are predicted; three more rows are open, all real.
- **3.4 permission.** `requires: "owner"` on the Publish screen leaves one candidate, on the step that opens it from the Itinerary, and `editor-tries` answers it. Round 2 had 2 candidates.
- **3.4 silent on people who are both present.** `views` removes it (2 not-applicable decisions deleted). But see edit test, point 2.
- **3.5 `start.conditions` polarity.** `plan: [paid, free]`, `account: [signed-in, signed-out]`. `signed-in` (Rui already has an account) is now the non-assumed value and is asked properly; in round 2 it was "handled by its opposite".
- **`null`.** `offline-copy` had a state called `none`; it is now the reserved `"none"` and the model is simpler for it.

### Partly fixed

- **3.1 bound state never a candidate.** Fallback returned `Map: no-route` and `Itinerary: read-only`. It also returned 16 open rows, 3 handled.
- **3.2 derived "handled" over-credits.** Better, but a bound `when` on the first step's screen still credits by coincidence: in uc-res-01 `object:reservation:confirmed` ("she adds the booking by hand") is closed by `ambiguous-date`, whose first step shows the "we added your flight" email. Six of the eight "not yet" closures are the same kind.
- **3.4 agent.** One candidate for the reader's one step, answered by five extensions. That is right, and it is all there is: "refuses, is wrong, answers in part, or doesn't answer" are four questions under one key, and I had five extensions for them. One row hides which of the four is not covered.
- **3.5 the main scenario cannot continue; `continues` cannot name a step.** Outcome on `continues` is there; the rest is not. (No `continues` in this model.)

### Not fixed

- **3.5 conditions have no person.** `account` in uc-plan-01 is Ben's; in uc-guide-01 it is Rui's and the start value is `signed-out`, while Ana in the same use case is signed in. `offline` in uc-res-02 is Ben's, not Ana's. One value per use case.
- **3.5 conditions that change during the use case.** uc-road-01 starts on hotel wifi and goes offline at step 2. `start.conditions: ["offline"]` assumes it for all five steps, so `condition:offline` is never asked, and the download step is "offline".
- **3.5 roles are static per persona; people who are not personas (Cleo); attribute changes; uncaused list is mostly edits.** Unchanged.
- **3.1 `concerns` scoping removes a real find silently.** Unchanged (the sign-in expiring offline).
- **Concurrency.** Deferred, and named so. uc-plan-02 is this product's central use case; 3 of its 8 extensions are unpredicted and its open list has 2 real rows of 8.

## 4. New problems in revision 3

### 4.1 Another person acting on the thing I hold is not asked

Revision 2 asked every state one transition away, which was too much. Revision 3 asks other ways out only where the path itself leaves a state, and asks "while held" only for timer, external and derived causes. A transition a *person* takes, on an object this path is holding, is asked nowhere.

In a shared trip that is the main source of branches. These states are candidates in none of the ten use cases: `membership: removed`, `membership: left`, `trip: deleted`, `expense: reopened`, `guide: unpublished`. Two of my four rules (`r-removed-member`, `r-deleted-trip`) decide keys that are never generated. Two unpredicted extensions are exactly this (Ana removes Ben; a settled expense is corrected). `guide: unpublished` is reached only because the screen state for it happens to fall back.

I could get them by marking those transitions `external`. That is a lie about the cause, and it would make them uncaused-proof as well. The honest construct is missing: a transition another persona of the product takes, asked wherever a path holds the from-state and the use case has more than one member in play.

### 4.2 The noisy rules also found things

In the store model the fallback, "not yet" and "while held" were 82 of 158 open rows and nearly all noise. Here they are 37 of 91 open rows, and they also returned two of round 1's real finds. So they cannot simply go. What separates the good from the bad in this model:

- "Not yet" was right when the earlier state is one the *same person* could be in for the same goal (a viewer, not an editor; a trip still in progress). It was wrong for `none`, for states of other objects' lifecycles, and for undo arrows.
- The fallback was right when the main path shows the same screen in another bound state (the Map with a route; the Map with no route). It was wrong for a screen shown in its default state.
- "While held" was 0 for 10. The clock moving a trip from planning to in-progress is true of every use case and a branch of none.

### 4.3 `answers` makes the key number self-reported

17 of 65 predictions rest on a link I wrote. The clear ones: `editor-tries` answers `permission:owner@share`. The judgement calls: `no-download` answers `object:offline-copy:none`, where the candidate's question was "the download fails" and the extension is "she never downloaded". Same key, different question. Object keys name a state, not the transition that was asked about, so one key collects unrelated answers, and one answer closes unrelated questions.

Report unpredicted both ways (31 by the rule alone, 14 with declared answers).

### 4.4 Product-wide extensions and sub-functions did not fit

I used neither.

- Offline is written five times (uc-money-01, uc-plan-01, uc-plan-02, uc-res-02, uc-road-02) and each is different: queue the expense, refuse the invite, miss the push, save locally. A product-wide extension has one set of steps. What these share is a *condition*, and they already hang on `condition:offline`.
- "Removed while away" is written twice (uc-plan-02, uc-road-01), with different steps and ends.
- No tail is shared by two use cases. "Push the change to the other person" is one system step in four use cases; a sub-function for one step is not worth a file.

For what the store model found when it did use them, see `/tmp/claude-0/s/790147121819/scratchpad/stress/gap-v3-findings.md`, 4.3 and 4.7.

### 4.5 Conditions with values

Good for `plan` and `account`. Two problems beyond "whose" (section 3):

- Screen states bind to `condition:plan=free`. The key format now has two shapes (`condition:offline`, `condition:plan=free`) and a rule pattern has to know which.
- I dropped `maps-down` because the provider is an `external:` candidate now. `Map: search-failed` was bound to it. An `external:` key carries a step id of one use case, so a screen state in `project.json` cannot bind to it. The state is unbound and asked wherever the Map is shown.

### 4.6 `inputs`

Two extensions predicted (`bad-dates`, `no-dates` both answer `input:dates@new`). Four open rows, all real and small. One key per field holds "empty", "out of range" and "malformed" together: "no dates yet" (empty, and allowed) and "end before start" (out of range, and refused) are opposite answers to one row.

### 4.7 Walk warnings

3, down from 29 on the v2 files. All three are the walk meeting an extension that replaces a step and rejoins later (2) or a retry that replays a creating step (1). None is a modelling error. See the store findings, 4.8, for the same two causes at larger scale.

### 4.8 Where `derive3.py` and the spec disagree

As in the store findings (4.10): product-wide extension status; included candidates asked here; "at that step" not checked for step-bound keys; `:none` keys; middle states counted as held; `ask: false` states still unreached; "never asked" and "touches" not computed; `level`, `repeat` and `derived` `on` not read; `notUseCases` and list `decides` only in the script; unknown references resolve to nothing silently.

Seen in this model in particular:

1. **`:none` keys**: 12 candidates. Spec: `s` is a state with a transition into the start state.
2. **A dead `answers` entry** (a key the rule does not generate) is allowed by the spec and "counts as unpredicted, with that key as its label". The script counts the extension as unpredicted only if *no* listed key matches, and never lists dead entries. After the edit test, `late-link` carries one and nothing shows it.
3. **`repeat`** is not read; the spec gives it no effect on the walk either.
4. **Screen "shown by the main path"**: the script does not count `views`. The spec says views make no candidates but not whether a state shown in a view still needs asking. In uc-plan-02 the main path shows Ben the Itinerary in `views`; had it been `conflict-banner`, the script would still ask it.

## 5. Top 5 remaining changes

1. **Ask about another person's transitions on a held object.** A transition whose cause is a persona other than the step's actor (or a role: `"by": "owner"`), asked where the path holds the from-state. Evidence: 5 object states that are candidates nowhere; 2 rules deciding keys that are never generated; 2 of the 7 class-(a) unpredicted extensions; the central use case (uc-plan-02) has 3 of 8 extensions unpredicted.
2. **Narrow "not yet", the fallback and "while held" rather than drop them.** "Not yet": never `none`, never across an undo arrow. Fallback: only when the main path shows that screen in a bound state. "While held": timer only when the timer runs inside the use case's span, or drop it for objects the path never changes. Evidence: 0 of 10 while held; 2 real of 30 "not yet" with 6 coincidental closures; 3 of 20 fallback; 12 `:none` keys; and yet 2 of round 1's finds came back through them.
3. **Make `silent:` and presence independent of the previous step.** Presence should be a fact of the use case ("Ben is present from step 1"), and a wait should be asked whenever the next person to act is not present, whatever sits in between. Report `answers` entries that match no candidate. Evidence: one inserted system step removed a real question silently; one swap reopened an answered one under a new key; two `views` entries to say one thing.
4. **Conditions need a person and a span.** `{"account": {"rui": "signed-out"}}`, and a condition that starts at a step (`offline` from `open` on). Evidence: uc-guide-01, uc-plan-01 and uc-res-02 each assume one person's condition for everybody; uc-road-01's download step is modelled as offline.
5. **Report unpredicted without declared answers, and key object candidates by the transition asked.** `object:offline-copy:none` is three questions; `object:item:removed` is asked as "not yet scheduled" and answered by a delete. Evidence: 31 unpredicted by the rule alone against 14 declared; 6 of 8 "not yet" closures are key coincidences.

Collections remain the largest deferred item for this product: 3 or 4 of 7 class-(a) unpredicted extensions, 11 of 18 uncaused transitions, a `repeat` nothing reads, and "three of five" still unsayable.
