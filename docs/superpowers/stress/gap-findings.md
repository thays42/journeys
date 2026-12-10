# Stress test: a Gap-like clothing store in the product model

Model files: `/tmp/claude-0/s/790147121819/scratchpad/stress/gap/.journeys/` (`project.json`, ten files in `use-cases/`).
The rules of the spec were applied by a script that follows it literally (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools/compute.py`), with the guesses listed in section 2. Every number below comes from that script run on these files. Nothing here was tested against a real validator, because there is none.

Size of the model: 3 personas, 6 goals, 16 screens with 80 states, 8 objects with 56 states and 76 transitions, 8 conditions, 4 rules, 10 use cases with 49 main steps, 92 extensions (14 nested) holding 109 more steps, and so 102 derived scenarios.

## 1. Where the model could not express something

Each item: the case, what I did, what the model would need.

**1.1 More than one instance of an object in a step.**
`uc-orders-01` is about two parcels. Step 4 ships the second one while the first is in transit:
`{ "object": "shipment", "from": null, "to": "label-created" }` on a step where "the" shipment is already `in-transit`. Step 6 then has to push parcel 2 through three states at once so it can end `delivered`.
`uc-bag-01` step 2 puts two transitions on the bag line, `in-bag → unavailable` and `in-bag → price-changed`, for two different lines out of six. `uc-checkout-02` step 6 has `reward: null → pending` right after `reward: applied → redeemed`: the reward spent and the reward earned.
What I did: wrote the transitions anyway and put "which one" in the step's `note`.
Cost: if anyone checks that a scenario's transitions chain (the obvious next check), 34 of 102 derived scenarios fail it, 11 of them in `uc-orders-01` alone, all false alarms.
Needs: a way for a step to name an instance (`"as": "parcel-2"`), or at least a marker that a use case holds several.

**1.2 A whole whose state is made of its parts.**
An order with three lines can be partly shipped and partly cancelled (`uc-orders-01` 4a), or partly cancelled and ready for pick-up (`uc-pickup-01` 3a.1a), or have a shipped part and a pick-up part (`uc-pickup-01` 2a). One `state` cannot hold these. I added `partially-shipped` and `partially-cancelled` as states, which already do not combine: after `3a.1a` the order is `partially-cancelled`, and main step 6 still says `ready-for-pickup → picked-up`. A return has the same problem (`uc-returns-01` 4a: rejected for one item, refunded for the other).
Needs: either order lines as their own object with the order's state said to be derived, or parallel state dimensions on one object (fulfilment / payment / return).

**1.3 A screen in several states at once.**
`uc-bag-01` step 2: the bag shows a merge notice, a sold-out line and two price changes together. A step takes one `screenState`; I chose `merged-notice` and wrote in the note: "The bag is in three states at once (merged-notice, has-unavailable, has-price-change)." The same bag in `uc-checkout-02` is `promo-applied` and may be `has-price-change` too.
Screen states as one flat list also force product states into the list: `Order status` has eight states that are the order's states over again, and `Email` has ten "states" that are really ten different emails.
Needs: state dimensions (or regions) on a screen, and a way to say "this screen shows object X in its current state" so the states are not listed twice.

**1.4 Other systems as actors, with their own screens and their own truth.**
The processor, the bank's 3-D Secure sheet, Afterpay, the carrier, the warehouse and the address checker all act. Only personas and `system` can be actors, so all of them are `system`. Three consequences:
- Afterpay's approval page is where `uc-checkout-02` step 5 happens. It is not our screen. I named our holding page (`Checkout payment` / `bnpl-redirect`) and put the truth in a note.
- Disagreement cannot be stated. `uc-orders-01` 5b: the carrier says delivered, the parcel is not there. `uc-orders-02` 2b: we say cancelled, Afterpay's app says payment due. The object has one state, so I kept the system's and wrote the other in the response text.
- Slowness is only expressible as a condition scoped by surface. `processor-down` has no surface, so it is a candidate in all 10 use cases, including browsing jeans.
Needs: external actors as named entities (with "slow", "fails", "disagrees" as standard candidates on the steps where that actor is used, and nowhere else).

**1.5 Time.**
Deadlines and timers drive much of the store: cancel within 30 minutes (`uc-orders-02` 1a), 3-D Secure within 5 minutes, stock held 10 minutes (`uc-checkout-02` 5b), pick-up within 7 days (`uc-pickup-01` 5b), return within 30 days (`uc-returns-01` 1b), rewards expiring, a sale ending at midnight. I wrote each as an extension whose `when` mentions the time and, where a state changes, as a `system` step with `"surface": null` ("Day 7: the order expires."). No candidate asked for any of them. Gaps between steps (step 3 to step 4 of `uc-returns-01` is a week) are invisible.
Needs: a transition property saying what causes it (`actor`, `timer`, `external`), and timers as a source of candidates ("what if the deadline passes at this step?").

**1.6 Different ways to do the same thing are not exceptions.**
Card, wallet and pay-in-4; ship or pick up; guest or member. That is 12 checkouts. The model offers two bad choices:
- separate use cases, which repeat the same steps (`uc-pickup-01` step 2 is all of checkout in one sentence, with six transitions on it and the note "This one step is all of uc-checkout-01. There is no way to include a use case.");
- extensions, which are single-entry, single-exit detours. `uc-checkout-02` 4b (Apple Pay) replaces steps 4 and 5, so it rejoins 6 and loses step 5's transitions (order placed, reward redeemed, cart converted).
Scenarios substitute one extension only, so "guest + pick-up + declined card" is never derived.
Needs: variation points (a step with named alternatives), and one use case being able to include another.

**1.7 Flows that run across use cases and sessions.**
An order is placed in `uc-checkout-01`, tracked in `uc-orders-01`, returned in `uc-returns-01`. The only link I could write was prose: `"start": { "seed": "order-delivered-5-days-ago", "note": "Needs an order in state delivered (uc-orders-01)." }` (`note` inside `start` is my addition). Six extensions end with "Continues in uc-…" (or "uc-… from step 4") inside an `end.text`, because `end` is only rejoin, success or failure. `uc-checkout-02` 4a wanted to rejoin step 4 of another use case.
Needs: `start` able to state object states ("order: delivered"), so the model can check that some use case produces them, and an `end` that hands over to a use case.

**1.8 Things that can happen at every step.**
Session timeout, a dropped connection, the price changing, a line selling out. `at` takes one step. `uc-checkout-01` 3a carries the note "Can happen at any step from 1 to 4. Anchored at 3 because `at` takes one step."
Needs: `at` as a range or `"*"` (Cockburn's `*a`).

**1.9 Loops and counts.**
"Third decline in a row" (`uc-checkout-01` 4a.1a), "fifth wrong password" (`uc-bag-01` 1a.1a), "add four more places". The derived scenario for 4a.1a is `1 → 2 → 3 → 4a.1a.1`: one decline, not three. An extension that rejoins an earlier step is the only loop there is, and the derived path walks it once.

**1.10 An end that is not known, or that changes later.**
`uc-checkout-01` 4c (the processor does not answer): `"end": { "outcome": "failure", "text": "Unknown. The order may or may not exist; the bag is kept." }`. It is not a failure; it is unknown, and 4c.1a resolves it to success four minutes later. `uc-orders-02` 2a is told "cancelled" and then, an hour later, "not cancelled". `uc-returns-02` 4a leaves the associate not knowing whether the exchange was saved.
Needs: a third outcome (`unknown` / `pending`), since these are exactly the cases that cause double charges.

**1.11 Branches that depend on data, which no candidate can suggest.**
36 of the 92 extensions answer no candidate at all. Examples: every promo rule (`uc-checkout-02` 1b nothing eligible, 1c codes do not stack, 1d already used), the Afterpay minimum (4a), a reward worth more than the total (3b), the "buy 3" discount being shared out on a return (`uc-returns-01` 2b), a filter that says a size is in stock when it is only in another colour (`uc-shop-01` 1b), 400 people waiting for 3 pairs (`uc-shop-02` 1a). These are the hard parts of the store, and the candidate rule is blind to them, because they are rules about values, not states.
A promo code has no lifecycle, so I did not make it an object; four different refusals share one screen state, `Cart: promo-rejected`.

**1.12 Roles, permission and two people at one device.**
Dee overrides the return window as keyholder (`uc-returns-02` 3c); nothing on the step says which role. Jordan shows a code and Dee scans it: two actors, one moment, so it became two steps, the first with an empty `response`. A step's `surface` is "handheld" or "email" but not whose: step 5 of `uc-pickup-01` is "email" meaning Jordan's phone held up at a till.

**1.13 Mobile web and desktop.**
A screen has one `surface`. I declared all store screens as `mobile`; `uc-bag-01` runs on `desk`. 12 of 158 steps sit on a screen declared for another surface, and nothing in the spec says whether that is an error. A branch that exists only on one surface (`uc-shop-01` 4a: on a phone the size picker is below the fold, so people tap Add to bag first) cannot be marked as such.

**1.14 Rules decide too much or too little.**
A rule decides one key in every use case. `r-offline-web` ("The website needs a connection…") is right for the shopper and wrong for the associate's handheld, where offline is a real branch (`uc-pickup-01` 6c). It applied silently in 7 use cases; I had to notice the two where it was wrong and override them. In the other direction, "double tap on Place order creates one order" is a rule I wanted and could not write: no candidate key exists for it.

## 2. Where the spec is ambiguous (and what I guessed)

1. **Is a step's `screen` where the step starts or where it ends?** The README says a step "starts on its `screen`". The spec's own example does both: main step 2 is on `Share sheet` (start), extension 1a "Tap Share" has `screen: Share sheet, screenState: offline` (result). I guessed: main steps name the start screen; a step that shows an error names the result, or the error state could never be on a step. This guess decides which states are "unreached" (see 4.2).
2. **Does an extension replace step `at`, or follow it?** The scenario rule says "main up to the step before `at`, the extension's steps", so it replaces it, and each extension has to repeat the step's action ("Tap Place order."). I followed that. For nested extensions the same rule gives wrong paths (4.1).
3. **Do an extension's steps add candidates?** "every state of every object its steps touch" does not say whether "its steps" includes extensions. Guess: yes. It changes the count from 512 to 553, and makes candidates that have no anchor (the anchor rule says "the first main step").
4. **"Every persona with more than one role."** Personas have no role field. Guess: I added `roles` to a persona, and a persona with two or more is a candidate in the use cases it takes part in. Read literally ("every" such persona in every use case) it adds more.
5. **A step with no `screenState`.** Guess: it shows the default state.
6. **`from` when an object is created.** The example always has a `from`. Guess: `"from": null`, declared the same way in `transitions`.
7. **A candidate that the main scenario itself reaches** (`object:order:placed` in checkout). `handled` must name an extension. Guess: `not-applicable` with the reason "Reached by the main scenario."
8. **A candidate handled by several extensions**, or one extension that handles several candidates. `candidate` is one string and `handled` names one extension. Guess: `candidate` holds one; the rest are extra entries in `decisions`. `Cart: promo-rejected` is handled by 1a, 1b and 1d; only 1a is recorded.
9. **Can a nested extension rejoin a main step?** The spec says a nested one rejoins "a step of its parent extension". `uc-checkout-01` 4b.2a needs to go back to main step 4. Guess: allowed.
10. **Rejoining the same or an earlier step.** Guess: allowed, and it is how a retry is written. 13 extensions do it.
11. **Does a use case's own decision beat a rule?** The status rule says "its entry in `decisions`, else a matching project rule", so yes. But a use case cannot say "the rule applies here except at step 6".
12. **How an unconfirmed frequency is written.** The example has `"frequency": { "cadence": "rarely", "unconfirmed": true }`; the text says unconfirmed values "carry `"by": "claude", "confirmed": false`". I used the second.
13. **"Accepted scenario."** Nothing marks a scenario accepted. Guess: every scenario in the files.
14. **An actor in an extension who is not one of the use case's personas** (`maya` in `uc-bag-01` 1c). Guess: allowed.
15. **A step with a surface and no screen** (Jordan holding up an email is on `Email`; the carrier scanning a parcel has `surface: null`). Guess: allowed.
16. **What a condition's surface scope is measured against**: main steps or all steps? Guess: all. Any use case with one email step and one phone step gets every condition.

## 3. Scale

| Use case | Main steps | Extensions | Candidates | of which object / screen / condition / persona | Open after writing the extensions |
|---|---|---|---|---|---|
| uc-shop-01 | 4 | 7 | 34 | 15 / 10 / 8 / 1 | 25 |
| uc-shop-02 | 3 | 4 | 38 | 15 / 14 / 8 / 1 | 33 |
| uc-bag-01 | 4 | 8 | 30 | 11 / 11 / 6 / 2 | 21 |
| uc-checkout-01 | 6 | 13 | 71 | 31 / 31 / 8 / 1 | 60 |
| uc-checkout-02 | 6 | 15 | 78 | 37 / 31 / 8 / 2 | 68 |
| uc-pickup-01 | 6 | 12 | 76 | 41 / 24 / 8 / 3 | 62 |
| uc-orders-01 | 7 | 10 | 53 | 27 / 17 / 8 / 1 | 43 |
| uc-orders-02 | 3 | 6 | 52 | 26 / 16 / 8 / 2 | 44 |
| uc-returns-01 | 5 | 9 | 67 | 38 / 20 / 8 / 1 | 57 |
| uc-returns-02 | 5 | 8 | 54 | 32 / 14 / 6 / 2 | 45 |
| **Total** | 49 | 92 | **553** | 273 / 188 / 76 / 16 | **458** |

So after a careful authoring pass with 92 extensions, 83% of candidates are still open.

**Noise against real.** I went through every candidate of `uc-checkout-01` and `uc-pickup-01` by hand (appendix). Of their 147 candidates:

| Verdict | Count |
|---|---|
| Already decided when the extensions were written (20 handled, 5 by rule) | 25 |
| Noise: cannot matter in this use case | 64 |
| The state the main scenario itself reaches | 22 |
| The same branch as another candidate (12 of a handled one, 5 of an open one) | 17 |
| Real, but it belongs to another use case | 6 |
| **Real and not yet written** | **13** |

Of the 122 open ones, 13 (11%) pointed at something I had missed. The other 109 each cost a click and, for not-applicable, a typed reason. If the rate holds, the project's 458 open rows hide about 50 real ones.

Where the noise comes from:
- **Long-lived objects.** Checkout touches `order` once, to create it, and inherits all 11 states: "what if the order is delivered, during checkout?" 12 of the 35 noise rows in `uc-checkout-01` are later order and payment states.
- **Screens that are really many things.** One `Email` step brings nine candidates (every other email).
- **Twins.** `object:payment:declined`, `screen:Checkout payment:card-declined`; `object:order:in-review`, `screen:Order confirmation:pending-review`; `condition:processor-down`, `screen:Checkout payment:timed-out`. One branch, two or three rows.
- **Conditions scoped only by surface.** Each of the 8 conditions is a candidate in 8 to 10 of the 10 use cases. `carrier-silent` is asked of the size guide.
- **Writing extensions adds candidates.** `uc-checkout-01` 3a sends the shopper back to the bag; the bag screen's six other states become six new candidates. Doing the work lowers "branches decided".

What the 13 real ones were (so the rule is not worthless): a bag that was emptied in another tab, a guest who signs in mid-checkout and has two bags merged, a price change and a quantity cut at Place order, a slow connection on Place order, a pick-up order held for a fraud check, the store losing stock between product page and checkout, a code for another store, the handheld's session expiring mid-pick, capture failing when the order is marked ready, and a guest picking up. Good finds, at roughly one per ten rows read.

**The Inbox at this size.** 458 open branches + 10 unconfirmed frequencies + 1 unconfirmed decision + 8 unreached states + 9 uncaused transitions = **486 rows for ten use cases**. A real store has well over a hundred use cases. Ordering by frequency puts the 45 open rows of `uc-returns-02` (daily) at the top, most of them noise. The filter buttons by kind do not help: 94% of rows are one kind.

**The Map at this size.** Anchoring at "the first main step that touches the object or screen" piles lanes onto early steps. Before triage, `uc-orders-01` step 1 gets 32 open lanes (order, parcel and payment are all first touched there, plus nine email states); `uc-checkout-02` has 16 open lanes at step 1 and 14 at step 4 beside four written extensions and their nested ones. At least 25 open candidates across the project come from screens or objects that only extension steps touch, so they have no anchor at all. Eight more per use case sit in the lane "above step 1".

**The file.** After triage, `uc-checkout-01.json` is 24 KB: 89 lines of steps, 467 of extensions, 297 of decisions, most of them `not-applicable`. The spec wants one file per use case "so diffs stay small"; the decisions block alone works against that, and a new object state adds a row to every use case that touches the object.

**Verdict on the candidate rule.** As written it drowns the owner. It is a cross product (every state of every touched thing), and the store's objects are touched by nearly everything. It finds real gaps at about 1 in 10, and it cannot find the gaps that matter most here (1.11), because those are not states.

## 4. Derived data that came out wrong or useless

**4.1 Scenarios.**
- *A nested extension swallows the step it hangs on.* 4c.1a is "after the timeout message, the payment turns out to have worked". `at: "4c.1"` plus the rule "up to the step before `at`" gives `1 → 2 → 3 → 4c.1a.1 ⇒ success`. The timeout, which is the whole point, is not in the path.
- *A rejoin claims the main outcome whatever happened.* `uc-pickup-01` 3a.1a (one of two items was not found) derives to "⇒ success: Jordan leaves the store with the shirt". `uc-orders-01` 4a (an item cancelled) ends "Both parcels arrive".
- *A different start is shown as a detour.* `uc-bag-01` 1c (Maya, who never signs in) and `uc-orders-02` 1c are other people starting elsewhere; the derived path still strings them onto the main steps.
- *Loops are walked once* (1.9), and `3a` derives to `1 → 2 → 3a.1 → 1 → 2 → 3 → 4 → 5 → 6`, eleven steps of which nine are a replay.
- *Combinations are never derived* (1.6). "Duplicate paths now compare scenarios" will also flag the many scenarios that differ from main by one step.

**4.2 Unreached screen states (8 of 80).** Three kinds, only one useful:
- Artefacts of the start-screen guess: `Returns: label-ready` is what step 2 of `uc-returns-01` ends on, but the next step is an email, so no step starts there. The default `Category page: results` is unreached because the main scenario begins already filtered.
- Honest gaps I had not written: `Product page: all-sold-out`, `Size guide: fit-finder`, `Associate pickup queue: empty`, `Checkout shipping: pickup-unavailable`.
- States that exist but no one in a use case looks at: `Order status: shipped` and `ready-for-pickup`.
The Inbox action is "Draft an extension" or "Remove the state". For the third kind neither is right.

**4.3 Uncaused transitions (9 of 76).** Again mixed:
- Caused by someone outside the product: `variant: in-stock → discontinued` (a merchandiser).
- Caused by the clock: `reward: pending → available`, `reward: reinstated → expired`.
- Small real gaps: `line: in-bag → removed`, `cart: active → empty`.
More telling is what is *not* in the list. 27 of the 67 "caused" transitions are caused only by `system` steps, many of them steps I added purely to carry the transition ("Another shopper buys the last pair.", "Day 7: the order expires."). 28 are caused only inside extensions. The check rewards writing a fake step and says nothing about whether the cause is right.

**4.4 Stale and silent.** A decision whose key stops being a candidate is a warning. Renaming a screen state orphans every `not-applicable` written against it, across all use cases, and the triage is lost.

**4.5 Coverage numbers.** "Branches decided" was 11 of 71 for `uc-checkout-01` after I had written 13 extensions, and 61 of 71 after an hour of typing "not applicable". Neither number says how well checkout is covered.

## 5. Ranked spec changes

1. **Make candidates narrow by construction.** Evidence: 553 candidates, 83% open after authoring, 11% of open ones real. Concretely: (a) an object contributes only states *reachable from the states the use case's steps name*, or only the states the step's own transition could have found the object in; a step that creates an order should not ask about `delivered`; (b) a screen state that is tied to an object state or a condition is one candidate, not two (needs `shows: object:payment:declined` on the screen state); (c) conditions scope to screens, objects or external actors, not just surfaces; (d) candidates come from main steps only, so that writing an extension cannot lower coverage; (e) the main scenario's own states are never candidates.
2. **Bulk and inherited decisions.** Evidence: 297 lines of decisions in one file; `r-offline-web` wrong in 2 of 9 use cases. Let a rule take a scope (group, surface, goal) and a pattern (`object:order:*` "not during checkout"); let the Coverage screen decide many rows at once; allow `"decision": "main"` and `"decision": "elsewhere", "useCase": …`.
3. **Instances and parts.** Evidence: 1.1, 1.2; 34 of 102 scenarios do not chain. Let a step name an instance, and let an object declare parts or parallel state dimensions.
4. **Say what causes a transition, and admit time and other systems.** Evidence: 1.4, 1.5, 4.3 (27 of 67 transitions "caused" only by `system`). Add external actors as entities and `cause: timer | external | actor` on transitions; derive "slow / fails / disagrees" and "deadline passes" candidates from them. These would have suggested many of the 36 extensions the current rule missed.
5. **Fix what a step's screen means, and what `at` means.** Evidence: section 2 items 1 and 2; the spec's example contradicts itself; 4.1 and 4.2 both hinge on it. Simplest: a step has `screen`/`screenState` (start) and optional `ends: { screen, screenState }`; "reached" counts both. An extension states `"replaces"` or `"after"`.
6. **Variation points and include.** Evidence: 1.6, 1.7; checkout rewritten inside pick-up as one step with six transitions; six "Continues in uc-…" ends. Add `include` as a step, `start.objects`, and `end.continues`.
7. **`at` as a range or `*`; an `unknown` outcome; rejoin to any step id.** Evidence: 1.8, 1.10, section 2 item 9, `uc-shop-01` 4c ("Wanted to rejoin 4b.1").
8. **A place for value rules.** Evidence: 1.11. A `rule` that is not tied to a candidate key but to a step or object ("one code per order", "refund is the price paid after shared discounts"), so that it drives a view (the steps it governs) and can be the reason an extension exists.
9. **Screens on more than one surface.** Evidence: 1.13.

## Appendix: full candidate lists and scenarios for two use cases

### uc-checkout-01: Check out as a guest with a card, shipped home

Candidates: 71. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.

| # | Candidate | Status per spec | Verdict |
|---|---|---|---|
| 1 | `object:cart:empty` | open | real and unwritten (left open) |
| 2 | `object:cart:active` | not-applicable | main scenario |
| 3 | `object:cart:abandoned` | not-applicable | noise |
| 4 | `object:cart:merged` | open | real and unwritten (left open) |
| 5 | `object:cart:converted` | not-applicable | main scenario |
| 6 | `object:line:in-bag` | not-applicable | main scenario |
| 7 | `object:line:saved-for-later` | not-applicable | noise |
| 8 | `object:line:unavailable` | handled(4d) | handled when the extensions were written |
| 9 | `object:line:price-changed` | open | real and unwritten (left open) |
| 10 | `object:line:quantity-reduced` | open | real and unwritten (left open) |
| 11 | `object:line:removed` | not-applicable | noise |
| 12 | `object:payment:pending` | not-applicable | main scenario |
| 13 | `object:payment:challenge` | handled(4b) | handled when the extensions were written |
| 14 | `object:payment:authorized` | not-applicable | main scenario |
| 15 | `object:payment:declined` | handled(4a) | handled when the extensions were written |
| 16 | `object:payment:captured` | not-applicable | noise |
| 17 | `object:payment:partially-captured` | not-applicable | noise |
| 18 | `object:payment:voided` | rule(r-voided) | decided by a project rule |
| 19 | `object:payment:partially-refunded` | not-applicable | noise |
| 20 | `object:payment:refunded` | not-applicable | noise |
| 21 | `object:order:placed` | not-applicable | main scenario |
| 22 | `object:order:in-review` | handled(5a) | handled when the extensions were written |
| 23 | `object:order:processing` | not-applicable | noise |
| 24 | `object:order:partially-shipped` | not-applicable | noise |
| 25 | `object:order:shipped` | not-applicable | noise |
| 26 | `object:order:delivered` | not-applicable | noise |
| 27 | `object:order:ready-for-pickup` | not-applicable | noise |
| 28 | `object:order:picked-up` | not-applicable | noise |
| 29 | `object:order:pickup-expired` | not-applicable | noise |
| 30 | `object:order:partially-cancelled` | not-applicable | noise |
| 31 | `object:order:cancelled` | handled(5a.2a) | handled when the extensions were written |
| 32 | `screen:Sign in:guest-option` | not-applicable | main scenario |
| 33 | `screen:Sign in:wrong-password` | open | real and unwritten (left open) |
| 34 | `screen:Sign in:locked` | not-applicable | noise |
| 35 | `screen:Checkout shipping:address-suggested` | handled(2a) | handled when the extensions were written |
| 36 | `screen:Checkout shipping:address-invalid` | handled(2b) | handled when the extensions were written |
| 37 | `screen:Checkout shipping:pickup-store-chooser` | not-applicable | noise |
| 38 | `screen:Checkout shipping:pickup-unavailable` | not-applicable | noise |
| 39 | `screen:Checkout payment:processing` | not-applicable | main scenario |
| 40 | `screen:Checkout payment:card-declined` | handled(4a) | duplicate of a handled candidate |
| 41 | `screen:Checkout payment:3ds-challenge` | handled(4b) | duplicate of a handled candidate |
| 42 | `screen:Checkout payment:wallet-sheet` | not-applicable | noise |
| 43 | `screen:Checkout payment:bnpl-redirect` | not-applicable | noise |
| 44 | `screen:Checkout payment:bnpl-declined` | not-applicable | noise |
| 45 | `screen:Checkout payment:reward-applied` | not-applicable | noise |
| 46 | `screen:Checkout payment:timed-out` | handled(4c) | duplicate of a handled candidate |
| 47 | `screen:Email:shipped` | not-applicable | noise |
| 48 | `screen:Email:delivered` | not-applicable | noise |
| 49 | `screen:Email:ready-for-pickup` | not-applicable | noise |
| 50 | `screen:Email:pickup-reminder` | not-applicable | noise |
| 51 | `screen:Email:order-cancelled` | handled(5a.2a) | duplicate of a handled candidate |
| 52 | `screen:Email:back-in-stock` | not-applicable | noise |
| 53 | `screen:Email:return-received` | not-applicable | noise |
| 54 | `screen:Email:refund-issued` | not-applicable | noise |
| 55 | `screen:Email:exchange-receipt` | not-applicable | noise |
| 56 | `screen:Cart:empty` | open | duplicate of another open candidate |
| 57 | `screen:Cart:has-unavailable` | handled(4d) | duplicate of a handled candidate |
| 58 | `screen:Cart:has-price-change` | open | duplicate of another open candidate |
| 59 | `screen:Cart:merged-notice` | open | duplicate of another open candidate |
| 60 | `screen:Cart:promo-applied` | not-applicable | noise |
| 61 | `screen:Cart:promo-rejected` | not-applicable | noise |
| 62 | `screen:Order confirmation:pending-review` | handled(5a) | duplicate of a handled candidate |
| 63 | `condition:offline` | rule(r-offline-web) | decided by a project rule |
| 64 | `condition:slow-network` | open | real and unwritten (left open) |
| 65 | `condition:signed-out` | not-applicable | main scenario |
| 66 | `condition:session-expired` | handled(3a) | handled when the extensions were written |
| 67 | `condition:processor-down` | handled(4c) | handled when the extensions were written |
| 68 | `condition:sale-boundary` | open | duplicate of another open candidate |
| 69 | `condition:store-closed` | not-applicable | noise |
| 70 | `condition:carrier-silent` | not-applicable | noise |
| 71 | `persona:jordan` | not-applicable | noise |

Tally: noise: 35; main scenario: 9; handled when the extensions were written: 9; real and unwritten (left open): 6; duplicate of a handled candidate: 6; duplicate of another open candidate: 4; decided by a project rule: 2.

Derived scenarios (14):

```
main    1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
1a      1a.1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
2a      1 → 2a.1 → 2a.2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
2b      1 → 2b.1 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
3a      1 → 2 → 3a.1 → 1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4a      1 → 2 → 3 → 4a.1 → 4a.2 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4a.1a   1 → 2 → 3 → 4a.1a.1   ⇒ failure: No order. The bag is kept.
4b      1 → 2 → 3 → 4b.1 → 4b.2 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4b.2a   1 → 2 → 3 → 4b.1 → 4b.2a.1 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4c      1 → 2 → 3 → 4c.1   ⇒ failure: Unknown. The order may or may not exist; the bag is kept.
4c.1a   1 → 2 → 3 → 4c.1a.1   ⇒ success: Order placed, 4 minutes late.
4d      1 → 2 → 3 → 4d.1 → 4d.2 → 1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
5a      1 → 2 → 3 → 4 → 5a.1 → 5a.2   ⇒ success: Order placed after review.
5a.2a   1 → 2 → 3 → 4 → 5a.1 → 5a.2a.1   ⇒ failure: Order cancelled; the hold on the card drops in a few days.
```

### uc-pickup-01: Buy online and pick up in store today

Candidates: 76. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.

| # | Candidate | Status per spec | Verdict |
|---|---|---|---|
| 1 | `object:variant:in-stock` | not-applicable | main scenario |
| 2 | `object:variant:low-stock` | open | real and unwritten (left open) |
| 3 | `object:variant:out-of-stock` | handled(1a) | duplicate of a handled candidate |
| 4 | `object:variant:discontinued` | rule(r-discontinued) | decided by a project rule |
| 5 | `object:cart:empty` | not-applicable | main scenario |
| 6 | `object:cart:active` | not-applicable | main scenario |
| 7 | `object:cart:abandoned` | not-applicable | noise |
| 8 | `object:cart:merged` | not-applicable | noise |
| 9 | `object:cart:converted` | not-applicable | main scenario |
| 10 | `object:line:in-bag` | not-applicable | main scenario |
| 11 | `object:line:saved-for-later` | not-applicable | noise |
| 12 | `object:line:unavailable` | not-applicable | noise |
| 13 | `object:line:price-changed` | not-applicable | noise |
| 14 | `object:line:quantity-reduced` | not-applicable | noise |
| 15 | `object:line:removed` | not-applicable | noise |
| 16 | `object:payment:pending` | not-applicable | main scenario |
| 17 | `object:payment:challenge` | not-applicable | real but another use case's |
| 18 | `object:payment:authorized` | not-applicable | main scenario |
| 19 | `object:payment:declined` | not-applicable | real but another use case's |
| 20 | `object:payment:captured` | not-applicable | main scenario |
| 21 | `object:payment:partially-captured` | handled(3a.1a) | duplicate of a handled candidate |
| 22 | `object:payment:voided` | rule(r-voided) | decided by a project rule |
| 23 | `object:payment:partially-refunded` | not-applicable | noise |
| 24 | `object:payment:refunded` | handled(5b) | duplicate of a handled candidate |
| 25 | `object:order:placed` | not-applicable | main scenario |
| 26 | `object:order:in-review` | open | real and unwritten (left open) |
| 27 | `object:order:processing` | not-applicable | main scenario |
| 28 | `object:order:partially-shipped` | handled(2a) | duplicate of a handled candidate |
| 29 | `object:order:shipped` | not-applicable | noise |
| 30 | `object:order:delivered` | not-applicable | noise |
| 31 | `object:order:ready-for-pickup` | not-applicable | main scenario |
| 32 | `object:order:picked-up` | handled(6b) | handled when the extensions were written |
| 33 | `object:order:pickup-expired` | handled(5b) | handled when the extensions were written |
| 34 | `object:order:partially-cancelled` | handled(3a.1a) | handled when the extensions were written |
| 35 | `object:order:cancelled` | handled(3a) | handled when the extensions were written |
| 36 | `object:reward:pending` | not-applicable | noise |
| 37 | `object:reward:available` | not-applicable | noise |
| 38 | `object:reward:applied` | not-applicable | noise |
| 39 | `object:reward:redeemed` | not-applicable | noise |
| 40 | `object:reward:reinstated` | rule(r-reward-back) | decided by a project rule |
| 41 | `object:reward:expired` | not-applicable | noise |
| 42 | `screen:Product page:size-unselected` | not-applicable | real but another use case's |
| 43 | `screen:Product page:size-out-of-stock` | not-applicable | real but another use case's |
| 44 | `screen:Product page:low-stock` | not-applicable | real but another use case's |
| 45 | `screen:Product page:all-sold-out` | not-applicable | real but another use case's |
| 46 | `screen:Product page:pickup-unavailable` | handled(1a) | handled when the extensions were written |
| 47 | `screen:Checkout shipping:address-suggested` | not-applicable | noise |
| 48 | `screen:Checkout shipping:address-invalid` | not-applicable | noise |
| 49 | `screen:Checkout shipping:pickup-store-chooser` | not-applicable | main scenario |
| 50 | `screen:Checkout shipping:pickup-unavailable` | open | real and unwritten (left open) |
| 51 | `screen:Associate pickup queue:empty` | not-applicable | noise |
| 52 | `screen:Associate pickup queue:item-not-found` | handled(3a) | handled when the extensions were written |
| 53 | `screen:Email:shipped` | not-applicable | noise |
| 54 | `screen:Email:delivered` | not-applicable | noise |
| 55 | `screen:Email:ready-for-pickup` | not-applicable | main scenario |
| 56 | `screen:Email:pickup-reminder` | handled(5b) | duplicate of a handled candidate |
| 57 | `screen:Email:order-cancelled` | handled(3a) | duplicate of a handled candidate |
| 58 | `screen:Email:back-in-stock` | not-applicable | noise |
| 59 | `screen:Email:return-received` | not-applicable | noise |
| 60 | `screen:Email:refund-issued` | not-applicable | noise |
| 61 | `screen:Email:exchange-receipt` | not-applicable | noise |
| 62 | `screen:Associate order lookup:not-found` | open | real and unwritten (left open) |
| 63 | `screen:Associate order lookup:not-ready` | handled(5a) | handled when the extensions were written |
| 64 | `screen:Associate order lookup:already-picked-up` | handled(6b) | handled when the extensions were written |
| 65 | `screen:Associate order lookup:id-mismatch` | handled(6a) | handled when the extensions were written |
| 66 | `condition:offline` | handled(6c) | handled when the extensions were written |
| 67 | `condition:slow-network` | not-applicable | noise |
| 68 | `condition:signed-out` | open | duplicate of another open candidate |
| 69 | `condition:session-expired` | open | real and unwritten (left open) |
| 70 | `condition:processor-down` | open | real and unwritten (left open) |
| 71 | `condition:sale-boundary` | not-applicable | noise |
| 72 | `condition:store-closed` | handled(1b) | handled when the extensions were written |
| 73 | `condition:carrier-silent` | not-applicable | noise |
| 74 | `persona:maya` | open | real and unwritten (left open) |
| 75 | `persona:jordan` | not-applicable | noise |
| 76 | `persona:dee` | not-applicable | noise |

Tally: noise: 29; main scenario: 13; handled when the extensions were written: 11; real and unwritten (left open): 7; duplicate of a handled candidate: 6; real but another use case's: 6; decided by a project rule: 3; duplicate of another open candidate: 1.

Derived scenarios (13):

```
main    1 → 2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
1a      1a.1 → 1a.2 → 2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
1b      1b.1 → 2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
2a      1 → 2a.1 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
3a      1 → 2 → 3a.1 → 3a.2   ⇒ failure: No shirt for tonight.
3a.1a   1 → 2 → 3a.1a.1 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
3b      1 → 2 → 3b.1 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
5a      1 → 2 → 3 → 4 → 5a.1 → 5a.2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
5b      1 → 2 → 3 → 4 → 5b.1 → 5b.2   ⇒ failure: Refunded after 7 days.
6a      1 → 2 → 3 → 4 → 5 → 6a.1   ⇒ failure: Not handed over. Jordan can add a pick-up person from the email.
6b      1 → 2 → 3 → 4 → 5 → 6b.1   ⇒ failure: Nothing to hand over.
6c      1 → 2 → 3 → 4 → 5 → 6c.1   ⇒ success: Handed over; recorded late.
6d      1 → 2 → 3 → 4 → 5 → 6d.1   ⇒ success: Continues in uc-returns-02.
```
