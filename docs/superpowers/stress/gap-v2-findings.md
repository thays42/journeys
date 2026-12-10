# Revision 2 against the Gap-like store: what it fixed, what it broke

Upgraded model: `/tmp/claude-0/s/790147121819/scratchpad/stress/gap-v2/.journeys/`. Round-1 model, untouched: `/tmp/claude-0/s/790147121819/scratchpad/stress/gap/.journeys/`.
The upgrade is scripted (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools2/up_gap.py`, `up_lib.py`, `dec_gap.py`): it reads the round-1 files and writes the v2 files, so every change is listed in one place.
All numbers come from `derive2.py` (not edited) or from scripts in `tools2/` that call its functions (`measure.py`, `nocand.py`, `ablate.py`, `verdicts2.py`, `check.py`).
`check.py` finds no broken reference in the upgraded files.

Same 10 use cases, 49 main steps, 92 extensions. Nothing added or removed.

## 1. Measures

### 1.1 The table

| | Round 1 (rev-1 rule, round-1 files) | Rev-2 rule on round-1 files | Rev-2 rule on upgraded files |
|---|---|---|---|
| Total candidates | 553 | 281 | **172** |
| Open before not-applicable triage | 458 | 199 | 92 |
| Open after | 354 | 158 | **73** |
| Extensions answering no candidate (of 92) | 36 | 26 | **32** |
| Unreached screen states | 8 of 80 | 8 | 5 of 82 |
| Uncaused transitions | 9 of 76 | 8 | 4 |
| Validate warnings | 0 | 17 (object state unknown) | 0 |

Notes on the rows:

- "Open before triage" is open + not-applicable + elsewhere, old or new, so the three columns compare. On the upgraded files that is 73 + 17 + 2. Only 4 of the 17 not-applicable decisions are new this round (`external:1` in uc-shop-02, `permission:3` in uc-checkout-02, `silent:6` in uc-pickup-01, `silent:2` in uc-returns-02); the rest carry over from the round-1 triage of two use cases. Counting only this round's dismissals, the figure is 77. Five more `permission:` candidates are closed by a rule I wrote this round (`r-staff-only`).
- "Answering no candidate" changed definition. Round 1 counted extensions with no `candidate` field (36). `derive2.py` counts extensions that neither declare nor derive a key that is a candidate (26 on the same files). The upgrade made it worse, 26 to 32; see 1.4.
- `derive2.py` does not report stale decisions. I counted them: 77 of the 177 round-1 decisions name a key that is no longer a candidate under the new rule, before any upgrade. After the upgrade 109 were stale; I deleted them, moved 1, and the v2 files hold 74 decisions.
- By kind, upgraded: object 55, screen 52, condition 46, external 9, permission 6, silent 4. No `agent` actor exists in this product.

| Use case | Candidates | Open | Handled | N/A | Rule | Elsewhere | Extensions |
|---|---|---|---|---|---|---|---|
| uc-shop-01 | 11 | 6 | 3 | 0 | 2 | 0 | 7 |
| uc-shop-02 | 11 | 6 | 2 | 1 | 2 | 0 | 4 |
| uc-bag-01 | 12 | 6 | 6 | 0 | 0 | 0 | 8 |
| uc-checkout-01 | 28 | 7 | 10 | 10 | 1 | 0 | 13 |
| uc-checkout-02 | 29 | 18 | 8 | 1 | 2 | 0 | 15 |
| uc-pickup-01 | 22 | 3 | 10 | 4 | 3 | 2 | 12 |
| uc-orders-01 | 18 | 6 | 10 | 0 | 2 | 0 | 10 |
| uc-orders-02 | 11 | 9 | 1 | 0 | 1 | 0 | 6 |
| uc-returns-01 | 14 | 7 | 6 | 0 | 1 | 0 | 9 |
| uc-returns-02 | 16 | 5 | 6 | 1 | 4 | 0 | 8 |
| **Total** | **172** | **73** | 62 | 17 | 18 | 2 | 92 |

The Inbox is now 73 open branches + 10 unconfirmed frequencies + 5 unreached + 4 uncaused = **92 rows**. Round 1 had 486 (382 after triage).
`uc-checkout-01.json` went from 874 lines to 793: decisions 297 to 124, extensions 467 to 532 (`ends`, `viewer`, `candidates`).

### 1.2 Where the drop comes from

Ablation on the upgraded files, removing one construct at a time (`ablate.py`):

| Variant | Candidates | Open | Extensions answering none |
|---|---|---|---|
| Upgraded, as written | 172 | 73 | 32 |
| Without any `when` binding | 267 | 151 | 25 |
| With round-1 conditions (no `concerns`) | 197 | 98 | 32 |
| Without `start.conditions` | 177 | 78 | 32 |
| Without `start.objects` | 164 | 68 | 33 |

The rule change alone halves the list (553 to 281). `when` bindings do most of the rest: 95 candidates, 78 of them open. Nearly all of those are the Email screen's "states" (really ten different emails) and Order status mirroring the order. Bindings also cost 7 extensions their candidate.

### 1.3 Hand classification, same two use cases as round 1

Full lists in the appendix.

| | Round 1 | Revision 2 |
|---|---|---|
| Candidates in uc-checkout-01 + uc-pickup-01 | 147 | 50 |
| Real (an extension answers it, a rule answers it, or it is a real gap) | 38 (26%) | **28 (56%)** |
| Noise | 86 (64 noise + 22 main-scenario states) | 16 |
| Duplicate of another candidate | 17 | 4 |
| Real, but another use case's | 6 | 2 |
| Rows the owner has to read (open + not-applicable + elsewhere) | 122 | 26 |
| of which real and unwritten | 13 (11%) | **9 (35%)** |

What happened to round 1's 13 real, unwritten finds:

- 9 still surface as open: bag emptied in another tab, guest signs in mid-checkout, price change, quantity cut, wrong password, slow connection (all uc-checkout-01); store loses stock, handheld session expires, capture fails at Ready (uc-pickup-01).
- 1 is still a candidate but shown as **handled** when it is not: `screen:Associate order lookup:not-found` (a code for another store). Extension 6c (handheld offline) happens to show that state, so the derived status closes it. See 3.2.
- 3 are gone: `object:order:in-review` and `screen:Checkout shipping:pickup-unavailable` (lost because step 2 is now an `include`, which makes no candidates), and `persona:maya` (a guest picking up; the persona kind was dropped and nothing replaces it).

Revision 2 surfaced no new real gap in these two use cases. Across all ten it surfaced two: `external:1` in uc-orders-01 (nothing ships for days) and `external:3` in uc-returns-01 (posted, never scanned). I left both open.

The 19 candidates of the new kinds, classified across all ten use cases: 6 real, 4 duplicate, 9 noise.

| Kind | Count | Real | Duplicate | Noise |
|---|---|---|---|---|
| external | 9 | 5 | 3 | 1 |
| permission | 6 | 0 | 0 | 6 |
| silent | 4 | 1 | 1 | 2 |

### 1.4 Round-1 extensions that answered no candidate

Of the 36: **13 now answer one, 23 still do not.** And 9 extensions that had a candidate in round 1 lost it, so the net is 36 to 32.

Of the 13, only 3 are due to the new kinds: uc-orders-01 4a (`external:4`), 5b (`external:5`: the carrier says delivered and nothing is there), uc-pickup-01 3b (`silent:3`). The other 10 count only because the status is now derived: they show a screen state or enter an object state that a sibling extension already answered (uc-checkout-02 1b and 1d show `promo-rejected` like 1a; uc-checkout-01 4a.1a enters `declined` like 4a). No candidate asked for them; the bookkeeping just stopped excluding them.

The 23 that still answer nothing:

| Extension | Why no candidate |
|---|---|
| uc-bag-01 1b, same variant in both bags | A rule about values (quantities add up). No state. |
| uc-bag-01 2b, every line sold out | A count over a collection. `line:unavailable` is entered by the main scenario, so it is never a candidate. |
| uc-checkout-01 1a, the email already has an account | Depends on data typed in. |
| uc-checkout-02 1c, a code is already on the bag | Value rule: one code per order. |
| uc-checkout-02 3b, reward worth more than the total | Value rule. |
| uc-checkout-02 4a, under Afterpay's $35 minimum | Value rule: a threshold. |
| uc-pickup-01 2a, a bag item cannot be picked up | Data; and it hangs on the `include` step, which makes no candidates. |
| uc-returns-01 2b, "buy 3" discount shared out | Value rule. |
| uc-shop-01 1b, filter says in stock, only in another colour | Data mismatch. Its screen state is bound to `variant:out-of-stock`, which is two transitions from `in-stock`, so not a candidate. |
| uc-shop-02 1a, 3 pairs and 400 people | A threshold over a collection. |
| uc-returns-01 1b, delivered more than 30 days ago | A deadline that is not a state change. `timer` only helps when the deadline is a transition. |
| uc-shop-01 4c, last pair sells before the tap | External transition `low-stock → out-of-stock`; the use case holds `in-stock`, two transitions away. |
| uc-checkout-02 5b, Jordan closes the Afterpay tab | Step 5's actor is Jordan, so no `external:5`; same persona as step 4, so no `silent:5`. |
| uc-orders-02 2b, paid with Afterpay | A payment-method variant; Afterpay is never a step's actor here. |
| uc-returns-01 4b, paid with a reward and Afterpay | Payment-method variant. |
| uc-checkout-01 4c.1a, the authorisation did go through | Nested. Candidates come from main steps only, so second-order branches never have one. |
| uc-checkout-02 5c.1a, pays again by card | Nested; a misunderstanding by the shopper. |
| uc-bag-01 3a, wants the sold-out item later | A side goal, not something going differently. |
| uc-orders-01 3a, lost the email, looks the order up | Another way in. |
| uc-orders-02 1b, wants a different size | A feature that is missing. |
| uc-shop-02 2c, no longer wants it | The shopper's own choice. |
| uc-orders-01 7a, something does not fit | A continuation, not a branch. |
| uc-pickup-01 6d, the shirt is too small | A continuation. |

Ten of the 23 are value or data rules, the same hole as round-1 item 1.11.

The 9 that lost their candidate:

| Extension | Round-1 candidate | Why it is gone |
|---|---|---|
| uc-shop-01 4b, size out of stock | `object:variant:out-of-stock` | Two transitions from `in-stock`; and the screen state is bound to it, so no screen candidate either. The most important branch of the use case now answers nothing. |
| uc-pickup-01 6b, code already used | `object:order:picked-up` | The main scenario enters `picked-up` at step 6, so it is never a candidate. But "already picked up before this scan" is a real branch. |
| uc-pickup-01 5a, arrives before the Ready email | `screen:…:not-ready` | I bound it to `order:processing`, which the main scenario enters. |
| uc-orders-02 2c, one parcel already shipped | `object:order:partially-shipped` | A different starting state, more than one transition from `placed`. |
| uc-orders-01 3b, Jordan is signed in | `persona:jordan` | Kind dropped. It is the opposite of the assumed `signed-out`; an assumed condition makes no candidate for its opposite. |
| uc-orders-02 1c, Maya has no account | `persona:maya` | Kind dropped. |
| uc-orders-01 3a.1a, uc-shop-01 4b.2a, uc-orders-01 5a.2a | screen and object keys | Nested. Their screens and states are only reached inside extensions; candidates come from main steps only. |

## 2. Round-1 findings: fixed, partly fixed, not fixed

### Fixed

- **2.2** extension replaces or follows: `mode`. Used on uc-checkout-01 4c.1a and uc-checkout-02 5c.1a; the timeout is now in 4c.1a's path.
- **2.3** extension steps add candidates: no longer. Has a cost, see 3.1.
- **2.4, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11**: roles defined, `from: null`, main-scenario states are not candidates, several extensions per candidate, rejoin to any step, decision overrides a rule.
- **1.8** things that happen at any step: `at` as a range. Used twice (uc-checkout-01 3a at `1-4`, uc-checkout-02 4c at `2-4`). `*` fitted nothing in this model.
- **4.3** uncaused transitions: 9 to 4, and all four are honest small gaps (`cart: active → empty`, `cart: abandoned → active`, `line: in-bag → removed`, `payment: partially-refunded → refunded`). The merchandiser and the clock are no longer in the list.
- **4.5** coverage numbers: no ratio.
- **Ranked 1** (narrow the rule): done, all five parts. **Ranked 2** (scoped rules, patterns, `elsewhere`): done.

### Partly fixed

- **1.4 other systems.** Actors with a kind exist; Afterpay's page is an `external` screen. But an `external:` candidate appears only where the system has a step of its own. I got 9: 5 of them in uc-orders-01, where round 1 happened to write warehouse and carrier steps. Afterpay (the centre of uc-checkout-02), the address check and the bank get none, because they answer inside a shopper's step. Disagreement between two systems still cannot be stated: the object has one state. `processor-down` is now a candidate in 6 use cases, not 10.
- **1.5 time.** `cause: timer` works where the deadline is a transition (`pickup-expired`, `return: expired`, `order: placed → processing`). A deadline that is not a state change gets nothing (uc-returns-01 1b). A `timer` actor makes no candidates. Gaps between steps are still invisible.
- **1.7 across use cases.** `start.objects` and `end.continues` both used (6 continues). Three holes: `continues` cannot name a step (uc-checkout-02 4a wants uc-checkout-01 from step 4); it replaces the outcome, so "nothing in the bag, and continues" loses the first half; and a main scenario cannot continue (uc-bag-01 ends "Continues in uc-checkout-02" in prose). Nothing checks that any use case produces the states a `start` asks for.
- **1.9 loops.** Backward rejoin is legal, `repeat` exists for the main scenario. "Third decline in a row" is still inexpressible; the derived path still has one decline.
- **1.12 roles and two people at one device.** `requires`, `viewer`, `views` all used. But the keyholder override sits on an extension step, where `requires` does nothing; all 6 permission candidates are noise; and Jordan showing a code while Dee scans is still two steps, which now also produces a noise `silent:6`.
- **1.14 rules.** `r-offline-web` scoped to mobile and desk surfaces now skips uc-returns-02. It still applies to uc-pickup-01, which mixes mobile and handheld, so I kept the override. "Applies here except at step 6" is still impossible: a condition is one candidate per use case. "Double tap creates one order" still has no key to decide.
- **1.3 screen states that repeat object states.** `when` removes the double listing (30 of 82 states bound). A screen in several states at once is not addressed.
- **2.1 what `screen` means.** The text is now clear. In practice, see 3.6.
- **4.1 scenarios.** Nested "swallows its step" is fixed by `mode: after`. A rejoin still claims the main outcome (uc-pickup-01 3a.1a still ends "Jordan leaves with the shirt" with one item missing). A different start is still a detour. Combinations are still not derived.
- **4.2 unreached.** 8 to 5. `ends` fixed `Returns: label-ready`. Four honest gaps remain. `Category page: results` (a default state the use case never starts on) is still an artefact. `Order status: shipped` and `ready-for-pickup` left the list because their bound object state is entered somewhere; no step shows them, so their tiles will have no scenario.

### Not fixed

- **1.1, 1.2** instances and parts (deferred by the spec). `derive2.py` keeps the last transition per object per step, so uc-bag-01 step 2 (two lines, two transitions) and the two parcels of uc-orders-01 are still wrong.
- **1.6** variation points. `include` exists but did not fit the one place I wanted it (3.5). Apple Pay is still a detour that skips step 5's transitions.
- **1.10** an outcome that is unknown. Still success or failure only (uc-checkout-01 4c, uc-returns-02 4a, uc-orders-02 2a).
- **1.11** value rules. 10 of the 23 extensions with no candidate.
- **1.13** a screen on two surfaces. Not mentioned.
- **2.12** unconfirmed frequency. The example still says `"unconfirmed": true`; the text still says `"by": "claude", "confirmed": false`.
- **2.5, 2.13, 2.14, 2.15**: default state when `screenState` is absent, "accepted scenario", an actor outside the use case's personas, a step with a surface and no screen. Still unstated.
- **4.4** stale decisions. Worse: see 3.3.

## 3. New problems

### 3.1 Candidates vanish without a word

Four separate mechanisms, each reasonable alone:

1. **A bound screen state is never a candidate, even when its bound key is not one either.** `Product page: size-out-of-stock` is bound to `variant:out-of-stock`. In uc-shop-01 the variant is `in-stock`, and `out-of-stock` is two transitions away. Result: neither key exists, and extension 4b answers nothing. 62 (use case, bound state) pairs fall in this hole; most are wanted (other emails), at least 3 are not.
2. **"Not a state the main scenario enters" is too wide.** It should mean "not the state the object is in after this step". uc-pickup-01 6b (already picked up before the scan) and uc-shop-02 2a (sold out again) are real branches into a state the main scenario also holds at another moment.
3. **One transition away depends on how finely the lifecycle was drawn.** I had `in-stock → low-stock → out-of-stock`; a modeller who drew `in-stock → out-of-stock` gets the candidate. And a step with two chained transitions on one object (`in-transit → received → refunded`) never asks about the middle state: `return: rejected` (uc-returns-01 4a) is no longer a candidate.
4. **`include` makes no candidates and leaves no state behind.** uc-pickup-01 step 2 as an `include` costs 8 candidates against the same step written out, two of them round-1 real finds. Objects created inside the included use case do not exist for the steps after it.

### 3.2 Derived "handled" over-credits and cannot be undone

Status 3 marks a candidate handled when any extension step shows that screen state. uc-pickup-01 6c shows `not-found` as the offline fallback; `screen:Associate order lookup:not-found` is now handled, though the real question (a code for another store) is unwritten. There is no decision that says "open": decisions are handled, not-applicable, elsewhere, rule. Seven handled statuses in this model are derived only; one is wrong.
There are also three places to say "handled" (the decision's `extensions`, the extension's `candidates`, derivation), and nothing says what happens when they disagree.

### 3.3 Step-number keys

`silent:3`, `external:5`, `permission:6` are positions. I inserted one step at the front of each use case that has such keys (7 use cases, 19 keys, 12 with a decision): 7 decisions go stale (a warning), **4 silently attach to a different step**, 1 survives by luck, and 14 new numbered keys open. Example: in uc-orders-01, `external:5 handled [5a, 5b, 5c]` (carrier, parcel 1) becomes a decision about the second warehouse.
Extension ids, `at`, `rejoin` and `candidates` lists have the same problem. The upgrade itself orphaned 11 declared `candidates` entries, which `validate` would report as errors ("unknown candidate references").

### 3.4 The new kinds fire on the wrong thing

- **`permission:`** fires when any persona of the goal lacks the role. Shopper and associate share a use case, so every handheld step fires: 6 candidates, 0 real. The one real permission branch (keyholder override, uc-returns-02 3c) is on an extension step and makes nothing.
- **`silent:`** fires on every change of persona. Two of four are people standing at the same counter. Of the other two, one duplicates a timer candidate (`silent:5` = `order:pickup-expired`). One was new information (`silent:3`, nobody picks the order).
- **`external:`** depends on writing style (round-1 item 1.4, in section 2) and duplicates the conditions that already described those systems: `external:5` with `condition:processor-down` in uc-checkout-01, `external:2` with `condition:carrier-silent` in uc-orders-01. The spec's own example keeps such a condition (`notifications-off` concerns `actor:push`), so it invites the twin.

### 3.5 Constructs that were awkward

- **`include`.** uc-checkout-01's main scenario is a guest paying by card, shipped home. uc-pickup-01 needs a member with a saved card choosing a store. `include` takes the main scenario or nothing. An extension can hang on an include step (2a does); the spec does not say what that means.
- **`ends`.** I added 69 (23 on main steps, 46 on extension steps). 13 of the 23 main ones were generated: they repeat the next step's `screen`. Two fields to keep in sync. `ends` has no surface, so "tap the email link, land on the product page" changes surface silently.
- **`screen` as "where the action happens".** Steps that arrive from nowhere (open the site, open the bag) have no such screen; I left the result in `screen`, as in round 1. Steps with three actions ("close the guide, pick a size, tap Add") start on one screen and act on another.
- **`start.conditions`.** `signed-out` is assumed in 5 use cases. The opposite case gets no candidate (uc-orders-01 3b). It cannot say "until step 1" (uc-bag-01: Jordan signs in at step 1).
- **`when`.** One binding per state. `Order status: delayed` is shown for a silent carrier and for a delivery exception; I left it unbound, so it is a candidate in 3 use cases, noise in 2.
- **`cause: external`** had to cover "another shopper bought it", which is neither a system nor outside the product.
- **Ids for range extensions.** uc-checkout-01 `3a` is now `at: "1-4"`. The id rule (step number plus letter) has no answer for ranges or `*`.
- **`appliesTo`.** Nothing says whether several keys are and or or. A surface scope matches a whole use case that merely contains the surface.
- **One unbound state on a shared screen.** `Email: pickup-reminder` is the only Email state I could not honestly bind. It is a candidate in 8 use cases, noise in 7.

### 3.6 Where `derive2.py` and the spec disagree

1. **Permission.** Spec: a persona of the use case's goal lacks the role. Script: goal personas plus the use case's `personas`. By the spec this model has 3 permission candidates, by the script 6 (uc-returns-02's three exist only in the script).
2. **Start states.** Spec: not a state "the main scenario itself enters". Script: also excludes every state in `start.objects`. This is what removes "sold out again" in uc-shop-02.
3. **`from` omitted and `from: null`.** The spec gives them different meanings (current state; created). The script cannot tell them apart in the uncaused check: a creation counts as taking every transition into that state. Strictly, uncaused is 5 here, not 4 (`line: saved-for-later → in-bag` is hidden).
4. **`appliesTo.notUseCases`** and **`decides` as a list** are in the script, not in the spec.
5. **`include`.** The script skips the step entirely, including its effect on object state. The spec does not say.
6. **Several transitions for one object on one step.** The script keeps the last. The spec does not say.
7. **Stale decisions** are a `validate` warning in the spec; the script does not count them.

## 4. Top 5 remaining spec changes

1. **Make every disappearance of a candidate visible, and close the four holes in 3.1.** A bound screen state should fall back to a screen candidate when its bound key is not a candidate in that use case. "Main scenario enters" should compare with the state at that step only. A step with chained transitions should ask about each state it passes. `include` should carry the included use case's end states and say what happens to its candidates. Evidence: 9 extensions lost their candidate, among them the main out-of-stock branch; 3 of 13 round-1 real finds gone; `include` costs 8 candidates; net extensions with no candidate 36 to 32, and only 3 of the 13 gains are from the new kinds.
2. **Let a step name the systems and people it depends on, and take external, silent and permission candidates from that.** Something like `uses: ["afterpay"]` on a shopper's step, a wait marked explicitly between two steps, and `requires` checked against who could plausibly be the actor, on extension steps too. Evidence: 9 external candidates, 5 of them in the one use case where I had written system steps and 0 for Afterpay; 6 of 6 permission candidates noise; 2 of 4 silent candidates are two people at one counter; 4 of 19 new-kind candidates duplicate an older one.
3. **Stable step ids.** Keys, extension ids, `at`, `rejoin` and comments should name a step id that survives insertion. Evidence: one inserted step silently re-attaches 4 of 12 decisions and stales 7.
4. **Derived "handled" needs the owner's eye.** Show it as a separate status ("shown by 6c") until confirmed, allow a decision that reopens it, and keep one place where "handled" is recorded. Evidence: 1 of 7 derived statuses wrong, and it hid a round-1 real find.
5. **Value rules, variants and an unknown outcome.** A rule tied to a step or object and not to a candidate key; named alternatives for a step (pay by card, wallet, pay-in-4) or an `include` with parameters; a third outcome. Evidence: 10 of the 23 extensions with no candidate are value rules; `include` misfit in 3.5; three extensions end "unknown" and are filed as failure.

## Appendix: every revision-2 candidate of the two hand-classified use cases

Status is what `derive2.py` gives on the upgraded files. "derived" means no decision and no `candidates` entry: the status comes only from an extension step showing that state.

### uc-checkout-01: Check out as a guest with a card, shipped home (28 candidates)

| # | Anchor | Candidate | Status | Verdict |
|---|---|---|---|---|
| 1 | 1 | `condition:offline` | rule(r-offline-web) | real: answered by the scoped rule |
| 2 | 1 | `condition:session-expired` | handled(3a) | real |
| 3 | 1 | `condition:slow-network` | open | real: unwritten |
| 4 | 1 | `object:cart:abandoned` | not-applicable | noise: 30-day timer |
| 5 | 1 | `object:cart:empty` | open | real: unwritten: emptied in another tab |
| 6 | 1 | `object:cart:merged` | open | real: unwritten: signs in mid-checkout |
| 7 | 1 | `object:line:price-changed` | open | real: unwritten |
| 8 | 1 | `object:line:quantity-reduced` | open | real: unwritten |
| 9 | 1 | `object:line:removed` | not-applicable | noise: bag housekeeping |
| 10 | 1 | `object:line:saved-for-later` | not-applicable | noise: bag housekeeping |
| 11 | 1 | `object:line:unavailable` | handled(4d) | real |
| 12 | 1 | `screen:Checkout shipping:address-invalid` | handled(2b) | real |
| 13 | 1 | `screen:Checkout shipping:address-suggested` | handled(2a) | real |
| 14 | 1 | `screen:Checkout shipping:pickup-store-chooser` | not-applicable | noise: another way to receive |
| 15 | 1 | `screen:Checkout shipping:pickup-unavailable` | not-applicable | noise: another way to receive |
| 16 | 1 | `screen:Sign in:locked` | not-applicable | noise: a guest never reaches it |
| 17 | 1 | `screen:Sign in:wrong-password` | open | real: unwritten |
| 18 | 3 | `screen:Checkout payment:bnpl-redirect` | not-applicable | noise: another way to pay |
| 19 | 3 | `screen:Checkout payment:wallet-sheet` | not-applicable | noise: another way to pay |
| 20 | 5 | `external:5` | handled(4a,4b,4c) | duplicate: of payment:declined, payment:challenge and condition:processor-down |
| 21 | 5 | `object:payment:challenge` | handled(4b) | real |
| 22 | 5 | `object:payment:declined` | handled(4a) | real |
| 23 | 6 | `object:order:cancelled` | handled(5a.2a) | real |
| 24 | 6 | `object:order:in-review` | handled(5a) | real |
| 25 | 6 | `object:order:processing` | not-applicable | noise: 30 minutes later |
| 26 | 6 | `screen:Email:pickup-reminder` | not-applicable | noise: another email |
| 27 | uc | `condition:processor-down` | handled(4c) | real |
| 28 | uc | `condition:sale-boundary` | open | duplicate: of line:price-changed |

Tally: real: 16; noise: 10; duplicate: 2.

### uc-pickup-01: Buy online and pick up in store today (22 candidates)

| # | Anchor | Candidate | Status | Verdict |
|---|---|---|---|---|
| 1 | 1 | `condition:offline` | handled(6c) | real |
| 2 | 1 | `condition:session-expired` | open | real: unwritten |
| 3 | 1 | `condition:slow-network` | not-applicable | noise |
| 4 | 1 | `object:variant:discontinued` | rule(r-discontinued) | real: answered by rule |
| 5 | 1 | `object:variant:low-stock` | open | real: unwritten: store loses stock before checkout |
| 6 | 1 | `screen:Product page:all-sold-out` | elsewhere(uc-shop-01) | real, another use case's |
| 7 | 1 | `screen:Product page:pickup-unavailable` | handled(1a) | real |
| 8 | 1 | `screen:Product page:size-unselected` | elsewhere(uc-shop-01) | real, another use case's |
| 9 | 3 | `permission:3` | rule(r-staff-only) | noise: a shopper is never at the handheld |
| 10 | 3 | `screen:Associate pickup queue:empty` | not-applicable | noise |
| 11 | 3 | `screen:Associate pickup queue:item-not-found` | handled(3a) | real |
| 12 | 3 | `silent:3` | handled(3b) | real: new kind; found 3b, which no round-1 candidate asked for |
| 13 | 4 | `object:order:pickup-expired` | handled(5b) | real |
| 14 | 4 | `screen:Email:pickup-reminder` | handled(5b) | duplicate: of order:pickup-expired |
| 15 | 5 | `silent:5` | handled(5b) | duplicate: of order:pickup-expired (Jordan never comes) |
| 16 | 6 | `permission:6` | rule(r-staff-only) | noise: a shopper is never at the handheld |
| 17 | 6 | `screen:Associate order lookup:id-mismatch` | handled(6a) | real |
| 18 | 6 | `screen:Associate order lookup:not-found` | handled(6c) derived | real: unwritten (a code for another store), but shown as handled: 6c happens to show this state |
| 19 | 6 | `silent:6` | not-applicable | noise: same counter, no wait |
| 20 | uc | `condition:processor-down` | open | real: unwritten: capture fails at Ready |
| 21 | uc | `condition:sale-boundary` | not-applicable | noise |
| 22 | uc | `condition:store-closed` | handled(1b) | real |

Tally: real: 12; noise: 6; real, another use case's: 2; duplicate: 2.
