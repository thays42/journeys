# Hold-out test: food delivery marketplace (spec revision 4)

17 use cases (16 goal-level, 1 sub-function), 4 surfaces, 4 personas, 5 actors, 11 objects, 8 conditions, 1 product-wide extension.
Files: `before/.journeys` (frozen first model), `.journeys` (after triage).
Scripts kept outside the model: `gen_project.py`, `gen_ucs.py` (the before model), `fixes.py` (step 2), `triage1.py`, `triage2.py` (step 3), `lint.py` (my own reference check).
Outputs: `before.json`, `after.json`.

## 1. Numbers

| | Before (`--raw`) | After |
|---|---|---|
| Candidates | 345 | 348 |
| Open | 243 | 2 (both kept open on purpose, decision `open`) |
| Handled by an extension | 102 | 136 |
| Closed by a rule | – | 121 |
| Elsewhere | – | 40 |
| Not applicable | – | 49 |
| Extensions | 115 | 130 |
| Unpredicted | 34 | 32 |
| Unreached | 4 | 0 |
| Uncaused | 3 | 0 |
| Warnings | 11 | 0 |

Read these with care.
- The candidate count rose by 3 while I only wrote extensions and decisions. The spec says that cannot happen (section 6, "While held").
- 53 of the 121 rule closures come from one rule (`r-one-status-screen`) that exists only to silence noise. It also hides real questions (see section 3).
- 15 `answers` lists were added only because the script does not see what the spec says it should see. Without them unpredicted would be 39, not 32.
- Of the 243 open before: 34 ended handled (about 17 real and new to me; the rest were extensions I already had that the script could not link without `answers`), 40 real but answered in another use case, 68 real questions with one product-wide answer (conditions, externals, inputs: the rules), 2 kept open, and about 100 noise (53 by the mute rule, 49 not-applicable).

## 2. Step 2: what the script reported and what I fixed

The script reported 11 walk warnings. It reported no unknown references at all; three existed (found with `lint.py`).

| Fix | Cause |
|---|---|
| `uc-courier-02` `no-camera` and `id-refused`: `at` changed from `door.p1` / `alcohol.i1` to `p1` / `i1` | I guessed a dotted form for a step inside an extension. The script resolved neither, said nothing, and walked the scenario from an empty prefix (4 warnings far from the cause). |
| `uc-support-03` `accident`: rejoin `no-answer.n1` to `n1`; later removed a transition taken twice | Same guess; then a real double transition. |
| `uc-checkout-02` `change`: rejoin `slot` replaced by an edit step and `retry`; added `scheduled -> scheduled` | Going back replayed "create the order". Spec says replayed instances are fresh; the script warns. |
| `uc-courier-01` `gone`: rejoin `offer` replaced by a failure end | "Wait for the next offer" is a different delivery. The walk follows one instance. |
| `uc-courier-02` `not-ready`: added the restaurant's "ready" step | My error: `start` put the order in `accepted` and nothing moved it on. |
| `uc-order-01` `just-accepted`: rejoin `retry` to `k2` (a step inside the `cooking` extension) | Retrying the same step in a new state is wrong; the path belongs to another extension. |
| `uc-pay-01` `confirm`: dropped `from` | `declined` then `retry` disagrees with `from: none`. Any `retry` after a failed attempt forces this. |
| `uc-support-01` `appeal`: moved from `at: tell` with `start` to `at: d1`, `mode: after` | An appeal follows the deny extension, not the main path. |

Warnings found after triage (my own new extensions): a range extension with default `mode: instead` silently dropped the first step's transitions (`no-signal`); `start` on an extension is applied at `at`, after the prefix, so "the payment was already part-refunded before the dispute" cannot be said with `start` (`uc-support-02` `double`).

## 3. Forks: where the spec let me go more than one way

| Fork | What I chose | Did the guide decide it? |
|---|---|---|
| Dispatch: `system`, `agent` or `external` | `agent` (a bot that decides). It gave two good candidates (no courier, no offers). | No. The brief calls it "a system"; the guide defines agent as "AI or bot that decides". Either reading is defensible. |
| The customer's tracking view: steps by restaurant and courier as actors, `system` steps with `viewer`, or `include` the other sides' use cases | Other personas as actors, with `views` for the customer. | Partly ("a wait: make them the actor"). It does not say what to do when the same events are also the main scenario of two other use cases. I wrote accept, ready, pickup, hand-over three times. |
| Who takes `ready -> picked-up`: restaurant or courier | Both, each in their own use case. | No. |
| Out-of-stock on a live order: order state, item object, or a request object | A `substitution` object (requested, answered, expired) plus `menu-item`. | No. "Object state" fits all three. |
| Alcohol: variant, condition, object state, or extension | Variant `contents` on the courier use case; a plain unpredicted extension at checkout. | No. The guide says a variant is "data the user picks". The courier does not pick it. |
| Leave at door: variant or extension | Variant `handover` on the courier use case. | Same problem: the customer picked it in another use case. |
| Customer cancels: use case, extension, or product-wide extension | Its own use case (`uc-order-01`), plus a product-wide extension for "it is cancelled under you" in five other use cases. | Partly. "Something that can happen at any step" covers the second half. Nothing says how the two relate. |
| Restaurant open/closed: object, `mode` object, or condition | Plain object. | Partly. It is not "about one object" from the customer's side, and not a "mode the product is in". |
| Courier online/offline | `mode: true` object `shift`. | Yes. |
| Offline: one condition or one per surface | `offline` for the two phones, `tablet-offline` apart (different consequence). | The checklist says "offline per surface" but not whether that means one condition or several. |
| First run with no data | `no-payment-method`, scoped to `screen:Checkout`. | Yes (checklist). |
| Storage full | Left out. | Yes (checklist lets me decline). |
| Restaurant never answers: `silent:` or timer transition | Both: timer transition `placed -> cancelled` and an extension with `answers: silent:restaurant@accepted`. | No. The "wait" row gives both and they produce two keys for one question. |
| Courier offline mid-delivery: timer transition on delivery, the `shift` object, or the `offline` condition | Timer transition `picked-up -> lost`. | No. Three rows fit. |
| Payment: sub-function or steps | Sub-function `uc-pay-01`, included 3 times and once inside an extension. | Yes. |
| Group order checkout | `include` a whole goal-level use case. | Not clearly. "usually a sub-function" allows it. |
| Step id inside an extension: `p1` or `door.p1` | Guessed `door.p1`; wrong for the script. | No. The spec never says ids are unique across a use case's extensions, and the script's default ids for extension steps are dotted. |
| Role needed only above a threshold (refund over the agent's limit) | A screen state `over-limit` and an extension. | No. `requires` is per step, so the main step would need the role always. |
| A second person with the same persona | `customer#friend`. | Yes. |
| Refund auto-approved or sent to an agent | Main path auto; extension `continues` into `uc-support-01`. | Yes. |

## 4. Candidates

### Real, and I had not thought of them (extension written unless noted)

- `silent:courier@hand`: the courier hands over and never swipes Delivered.
- `object:order:delivered` at the start of "rescue a stuck delivery": the phone died but the food arrived.
- `object:payment:disputed` in the refund claim, and again in the agent's refund decision: refund plus chargeback pays twice.
- `external:payments@handed`: the capture fails after the food is eaten.
- `object:order:scheduled` in "accept an order": does the kitchen see scheduled orders ahead?
- `object:cart:stale` in the group order: the restaurant closes while friends choose.
- `condition:camera-denied` in the refund claim (photo of the food).
- `condition:offline` in pick-up-and-deliver: the swipes must survive a dead zone.
- `object:payment:refunded` in rating: tip on a refunded order.
- `input:amount@approve`: an agent refunds more than was paid.
- `object:payment:partially-refunded` in the refund decision: a second claim on the same order (this also cured an uncaused transition).
- `screen:Cart:empty`: removing the last item.
- `object:order:cancelled` and `object:order:undelivered` in the refund claim: a customer contesting a late-cancel fee or an "undeliverable" charge. Kept `open`; this needs an owner.
- `condition:notifications-denied` (9 use cases): real, one rule.
- `condition:tablet-offline`, `condition:other-device`, `external:payments@*` on void and refund: real, one rule each.

### Noise, by row of the candidate table

| Source row | About how many | What happened |
|---|---|---|
| `screen:` non-default states | 53 | `Order status` has 11 states, `Drop-off` 5, `Order ticket` 5. Every use case that shows the screen at one stage is asked about every other stage. Closed with a pattern rule that says nothing about the product. |
| `screen:` state bound with `when` to an object the use case touches | 18 | Same thing, but the key becomes `object:order:scheduled` and the like, so no pattern can close it safely. 14 single decisions with the same reason; 2 were elsewhere; 2 turned out real (kept open). |
| "Other ways out" and "already moved" with `from` = `to` | 5 | `cart open -> open`, `order accepted -> accepted`. One read "order may be accepted, not accepted". The spec says a self-transition asks nothing. Two of the five were in fact useful (edit a scheduled order, kitchen needs more time). |
| "Not yet" | 5 of 8 | Mostly nonsense for transitions with two causes (`offered -> searching` is actor and timer): "delivery may still be offered" to another courier. |
| "Already there" | 5 of 7 | Idempotent swipes and buttons that are not shown. |
| "While held" | 12: 8 elsewhere, 4 not applicable | Correct but repetitive: after `placed`, every use case is asked accept, reject, cancel. All answered by `uc-track-01`. |
| `silent:` | 4 noise and 4 elsewhere, of 19 | Fires on the customer's optional steps (`watch`, `done`) and on the last step of a hand-back between two personas. |
| `condition:` through `concerns: screen:` | 6 | A step by another persona drags that persona's screen conditions in (the customer's one step in the courier use case). Also `no-payment-method` is asked in each use case that includes Pay, as well as in Pay. |
| `permission:` | 1 | Asked because the customer is listed in the use case's personas as someone who sees the result. |
| `reverse:` | 2 of 5 | Asks the same thing as "other way out" under a second key (`offered -> searching`). |
| `external:` not `askOnce` | 3 | The processor as actor of a step (`alert`, `result`) is asked "slow or fails" about its own notification. |

## 5. Extensions the script did not predict (32)

(a) A rule could predict it:
- `uc-pay-01 bank-check`: an external actor "answers with a question" (step-up). Any `uses` of an external could ask "it asks the person for more".
- `uc-checkout-01 not-sent`, `double-tap`: a step that creates an object could ask "the create fails after the previous step succeeded" and "it is sent twice".
- `uc-checkout-01 no-promo`, `uc-rate-01 skip`, `uc-order-01 keep`: an optional step or input could ask "skipped"; a confirm step could ask "backs out".
- `uc-track-01 wants-cancel`, `uc-rest-01 swamped`, `uc-track-01 substitute`, `uc-rest-01 item-out`: another use case starts from a state this one holds (its `start.objects`). "They start that one from here" is derivable.
- `uc-courier-02 no-camera`: the condition is scoped by a screen that only an extension shows. Scoping reads main steps only.
- `uc-support-03 before-pickup`, `unfilled`: the use case's start state has siblings (other states that reach the same trigger). Only `start`-on-extension shows it and the script does not read it.
- `uc-support-01 appeal`: a transition out of an extension's end state (`denied -> escalated`). Candidates come from the main path only.
- `uc-group-01 friend-item-gone`: `menu-item` is not in this use case's objects. A "derived" link from cart to item would give it.

(b) Only an interview would find it:
- `uc-checkout-01 address-detail`, `alcohol`
- `uc-courier-01 stacked`
- `uc-courier-02 cant-find`, `bag-wrong`
- `uc-group-01 friend-no-account`
- `uc-rate-01 low`
- `uc-refund-01 credit`
- `uc-rest-01 wrong-courier`
- `uc-rest-02 several`
- `uc-support-01 ask-more`, `fraud`
- `uc-support-02 fraud-account`
- `uc-support-03 accident`, `customer-asks`
- `uc-track-01 change-address`, `contact-courier`

Split: 15 (a), 17 (b).

## 6. What the model could not express, and ceremony

Could not express:
- **A cart or an order of items in different states.** One item out of stock, one substituted, one refunded. I used a single `substitution` object and plain text for "several at once". Partial refunds per item are prose.
- **Three parties at one moment.** A step has one actor and one screen. Hand-over at the door is one event for courier, customer and (for money) the processor; I wrote it as a courier step in one use case, a customer step in another, with `views`. `views` make no candidates, so the other side's questions are only asked if I duplicate the step in their use case. The same four transitions are written in three use cases and nothing checks they agree.
- **The product-wide extension across three surfaces.** It has one step list and one viewer. Each party needs different steps (customer: refund; kitchen: stop cooking; courier: part fee). I put two of them in `views`.
- **Cancellation from any stage with a different price at each.** `* -> cancelled` says it can happen. The fee table (free, food charged, not allowed) is a function of the state; I wrote it as three extensions with `start` in one use case and a sentence in the product-wide extension.
- **A loop that waits for another instance.** "Decline, wait for the next offer" and "missed order, next order rings". Rejoin replays the same instance and warns.
- **An extension of an extension's outcome** (appeal after deny) works only as a nested `at`, and nested steps raise no candidates.
- **`start` meaning "before the use case began"** for an extension that branches at a later step.
- **A role needed only under a condition** (refund over the limit).
- **A deadline that belongs to a step** (30 seconds to accept, 3 minutes to substitute, 5 minutes at the door). Each became a timer transition or a clock step by hand; the model has no "this step has a time limit".
- **Who pays.** Restaurant, courier, platform: money moving between parties has no object unless I invent one per party.
- **A variant chosen in another use case** (alcohol, leave at door).

Ceremony that felt pointless:
- 14 decisions saying "this screen state belongs to another stage".
- Decisions `elsewhere` for accept, reject, cancel in every use case that leaves an order in `placed`.
- `answers` on every extension whose `start` already says which state it is about.
- `start.objects` in every use case for objects that are only context (`restaurant: open`), each of which then asks "already closed? already paused?".
- Listing a persona in `personas` so `views` have someone to show, which then switches on `permission:` and goal-level noise.
- A rule whose only job is to mute a screen.

## 7. Where derive4.py and the spec disagree

1. **Extension `start` does not answer.** Spec, Status 2: "or its `start` puts the object in that state". `ext_answers` never reads `start`. Six of my extensions stayed unpredicted until I added `answers`.
2. **Product-wide extensions do not answer.** Spec: "Their first step answers object, screen and condition keys in every use case they apply to". The script only marks its own `extension:<id>` key handled. `object:order:cancelled` and `object:delivery:cancelled` stayed open in the use cases it applies to; I closed them with decisions that say so.
3. **Product-wide extensions are counted as candidates.** Spec: "Product-wide extensions are not candidates". The script adds `extension:<id>` (5 of the 345).
4. **Self-transitions ask.** Spec: `to` equal to `from` "asks nothing by itself". The script raises them under "other ways out" and "already moved".
5. **Writing extensions added candidates.** Spec: "Candidates come from the main scenario only, so writing extensions never adds open items". `takers` is built from extension steps too, so a triage extension in `uc-support-03` created `object:delivery:picked-up` in `uc-courier-01`.
6. **Replayed instances are not fresh.** Spec: "Instances created again on the replay are fresh". The script warns "order is scheduled, step says from none".
7. **Unknown references are silent.** The task and the spec's `validate` expect them reported. An unresolved `at` gives an empty prefix and misleading walk warnings; an unresolved `rejoin` just ends the scenario. Unknown screens, states, actors, objects, `include` and `continues` targets are never checked.
8. **Product-wide extension scenarios are not walked.** Spec: "one scenario per use case it applies to". `reach` only collects their screens; their transitions never count as caused, and `from: "*"` in a step is handled only by accident.
9. **"Declared" is not counted apart.** Spec: extensions predicted only by a variant or condition value declared for them are counted separately. The script counts all 12 variant candidates as ordinary handled.
10. **"Never asked" is not listed** (timer or external transitions whose `from` no use case holds).
11. **`touches`** (later matches inside an extension) are not shown; an extension whose second step takes the transition (`unreachable`, `cooking`) looks unrelated to its candidate.
12. **Header says revision 3**, usage says `derive3.py`.
13. **Condition scope by `concerns: screen:`** reads `screen` and `ends` of main steps by any actor, so another persona's single step pulls their conditions in. The spec does not say whose screens count.
14. **Included use cases.** Spec: the included use case's candidates "are asked there, not here". Conditions and screen states of the screen the include happens on (`Checkout`) are still asked in the including use case.
