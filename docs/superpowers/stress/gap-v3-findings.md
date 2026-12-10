# Gap.com-like store: revision 3 findings

Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/gap-v3/.journeys` (10 use cases, 91 extensions in use-case files plus 1 product-wide extension, the same 92 as before).
Rule: `/tmp/claude-0/s/790147121819/scratchpad/stress/derive3.py`, not edited.
Upgrade scripts (read v2, write v3): `/tmp/claude-0/s/790147121819/scratchpad/stress/tools3/up3_lib.py`, `up3_gap.py`, `dec3_gap.py`; measures: `measure3.py`, `types3.py`, `touches.py`; edit test: `edit_test.py`, `edit_test2.py`; sub-function experiment: `subfn.py` (writes a scratch copy under `tools3/subfn-gap`).

Short version: revision 3 fixed the things round 2 complained about most (keys that break on insert, questions that vanish, permission noise, outside systems with no candidate). It predicts far more of what I wrote: unpredicted extensions went from 32 to 13. It paid for that with volume. Candidates went from 172 to 314 and open rows from 73 to 158, and the real share of the rows the owner has to read did not move (35% in round 2, 36% now). Ten of the 78 predicted extensions are predicted only because I wrote the link by hand.

## 1. Measures

### 1.1 The table

| | Round 1 (rev 1) | Round 2 (rev 2, v2 files) | Rev-3 rule on v2 files, untouched | Round 3 (rev 3, v3 files) |
|---|---|---|---|---|
| Candidates | 553 | 172 | 300 | 314 |
| Open before triage | 458 | 92 | 191 | 189 |
| Open after triage | 354 | 73 | 191 | 158 |
| Unpredicted extensions | 36 of 92 | 32 of 92 | 19 of 92 | 13 of 91 (+1 product-wide, not measured) |
| Unreached screen states | 8 | 5 | 7 | 7 |
| Uncaused transitions | 9 | 4 | 5 | 5 |
| Stale decisions | 0 | 0 (109 pruned by hand) | 15 | 0 (3 dropped by hand, 16 carried) |
| Warnings | 0 | 0 | 78 | 20 (18 distinct) |

"Open before triage" is open plus the 31 not-applicable or elsewhere decisions I made this round (29 in the two sample use cases, 2 on the product-wide extension). 16 decisions were carried from round 2; every `handled` decision was dropped because revision 3 derives it.

How the 19 became 13. Two were pure key migration (`external:5` to `external:carrier@deliver1`, `silent:3` to `silent:dee@pick`). One came from `uses` (the warehouse at cancel). One came from a condition with values (`account=guest`). One came from `answers` on a later step (`early` shows `not-ready` in its second step). One came from a new timer state I added because the modelling guide says to (`order: return-closed`).

How much of "predicted" is my own word. 10 of the 78 predicted extensions match a candidate only through `answers` or `on`. Take those links away and 23 are unpredicted, not 13. The rule sees 68 of 91 from the model alone.

### 1.2 Where the candidates come from

| Type of candidate | Total | Handled | Open | Decided | Rule |
|---|---|---|---|---|---|
| Object, other ways out | 53 | 25 | 18 | 8 | 2 |
| Object, while held (timer, external) | 31 | 6 | 20 | 2 | 3 |
| Object, already there: "not yet" | 23 | 2 | 18 | 3 | 0 |
| Object, already there: "already done" | 11 | 8 | 1 | 1 | 1 |
| Object, key ends in `:none` | 5 | 0 | 3 | 2 | 0 |
| Screen, unbound state | 56 | 22 | 23 | 11 | 0 |
| Screen, bound state whose key is not a candidate here (fallback) | 64 | 7 | 44 | 13 | 0 |
| Condition (incl. values) | 34 | 9 | 15 | 3 | 7 |
| External | 14 | 9 | 4 | 1 | 0 |
| Input | 8 | 1 | 7 | 0 | 0 |
| Variant | 6 | 6 | 0 | 0 | 0 |
| Extension (product-wide) | 7 | 1 | 4 | 2 | 0 |
| Permission, silent | 2 | 1 | 0 | 1 | 0 |

Read by hit rate:

- **Other ways out** is the best object rule so far: 25 of 53 answered by an extension I had already written.
- **Fallback screen states** are the worst: 64 candidates, 7 answered. 56 of the 64 are the Email screen. I modelled each email as a state of one `Email` screen, bound to the object state that sends it. Every use case that shows any email is now asked about all the others ("checkout shows the back-in-stock email?"). 40 of the 158 open rows are these.
- **"Not yet"** is nearly all noise: 23 asked, 2 answered. "The order is not yet delivered" at the start of a return is not a branch of returning.
- **While held** is mostly noise here too (6 of 31), because every bag line can change price or stock at any time and every use case that holds a line is asked three times.
- **Variants** are 6 for 6, but that is circular: I only wrote a variant where I already had the extension.
- **Inputs** are 1 for 8. The seven open ones are real but small (empty address, malformed card).

### 1.3 Hand classification, same two use cases as before

uc-checkout-01 and uc-pickup-01. Rows the owner has to read (open before triage):

| | Rows | Real | Real, answered elsewhere | Duplicate | Noise | Real share |
|---|---|---|---|---|---|---|
| Round 1 | 122 | 13 | – | – | – | 11% |
| Round 2 | 26 | 9 | – | – | – | 35% |
| Round 3: uc-checkout-01 | 21 | 9 | 1 | 2 | 9 | |
| Round 3: uc-pickup-01 | 29 | 7 | 1 | 5 | 16 | |
| Round 3: both | 50 | 16 | 2 | 7 | 25 | 36% |

All candidates of the two use cases, whatever their status: round 1, 38 real of 147 (26%); round 2, 28 of 50 (56%); round 3, 39 of 91 (43%), 14 duplicate, 38 noise.

So revision 3 asks 11 more real questions in these two use cases than revision 2 did and 30 more that are not.

The rows, uc-checkout-01:
- Real (9): `object:cart:empty`, `object:cart:merged`, `object:line:price-changed`, `object:line:quantity-reduced`, `condition:slow-network`, `screen:Sign in:wrong-password`, `input:email@guest`, `input:address@address`, `input:card@pay`. The first six are round-1 finds. The three inputs are new and real.
- Real, elsewhere (1): `condition:account=member` (uc-checkout-02).
- Duplicate (2): `condition:sale-boundary` (same as price-changed), `extension:session-expired` (the product-wide extension itself, see 3.3).
- Noise (9): 7 Email states, `screen:Checkout payment:reward-applied`, `object:line:none`.

uc-pickup-01:
- Real (7): `object:order:in-review`, `screen:Checkout shipping:pickup-unavailable`, `condition:account=guest`, `object:variant:low-stock`, `external:processor@pick`, `extension:session-expired` (here it stands for the handheld session, which the checkout steps do not cover), `screen:Associate order lookup:not-found` (kept open by an `open` decision).
- Real, elsewhere (1): `object:variant:out-of-stock`.
- Duplicate (5): `object:payment:challenge`, `object:payment:declined` (both arrive through the include), `object:line:unavailable`, `object:line:price-changed`, `object:line:quantity-reduced`.
- Noise (16): 4 cart states, `object:line:none`, `object:line:saved-for-later`, 2 address states, 2 parcel states, `object:order:return-closed`, 5 Email states.

Round 1's 13 real, unwritten finds: 12 are open rows now and 1 needed a decision to stay open. Round 2 had 9 open, 1 hidden, 3 gone. The three that were gone are back: `order:in-review` and `pickup-unavailable` through "other ways out" and the include carrying state; the guest who picks up as `condition:account=guest`. "Capture fails at Ready" survived only because I put `uses: ["processor"]` on the pick step. The hidden one (`Associate order lookup: not-found`) is still derived as handled by `handheld-offline`; revision 3 let me reopen it with `"decision": "open"`.

### 1.4 The 13 unpredicted extensions

(a) a candidate kind could reasonably predict it; (b) a choice or idea no rule should derive.

| Use case | Extension | Class | Which kind |
|---|---|---|---|
| uc-checkout-01 | has-account: the email already has an account | a | `input:` if it also asked "already known to the system / not known" |
| uc-orders-01 | no-match: number or email does not match | a | `input:` on an extension step (candidates are main-only) |
| uc-shop-01 | bad-email: the email is mistyped | a | `input:` on an extension step |
| uc-checkout-02 | code-already-on: a code is already on the bag | a | "already there", if the promo code were an object; I had it as screen states only |
| uc-pickup-01 | mixed-bag: one item cannot be picked up | a | collections (lines of one bag differ) |
| uc-returns-01 | bundle-discount: returns one of "buy 3" | a | collections (part of a set) |
| uc-shop-02 | too-few: 3 pairs, 400 asked | a | collections (quantity against demand) |
| uc-bag-01 | notify-me: wants the sold-out item later | b | a want |
| uc-checkout-02 | pays-twice: thinks it failed, pays again | b | a misunderstanding |
| uc-orders-01 | lookup: lost the email | b | another way in |
| uc-orders-01 | no-fit: something does not fit | b | the next goal |
| uc-orders-02 | change-size: wants a size change, not a cancel | b | a different want |
| uc-pickup-01 | too-small: tries it on at the counter | b | the next goal |

7 are (a): 3 input, 3 collections, 1 "already there" on something that is not an object. 6 are (b). The (b) list is what the spec says the interview should find, and it reads that way: wants, next goals, other ways in.

### 1.5 Collections

Still deferred. What it costs here:

- 3 of the 13 unpredicted extensions.
- Instances carry part of the load. I used 12 instance names in 4 use cases (`line#gone`, `line#dearer`, `line#kept`, `cart#guest`, `cart#account`, `shipment#1..3`, `reward#this`, `reward#next`, `order#second`, `order#new`, `payment#difference`). With them, and with `"none"` and a few start states, the 78 walk warnings the v2 files produced fell to 20. They are fixed names, though: uc-orders-01 `lost` makes a replacement parcel `shipment#3`, then rejoins `deliver1`, which names `shipment#1`. One warning, and no way to say "whichever parcel is current".
- "Partly" states (`partially-shipped`, `partially-cancelled`, `partially-captured`, `partially-refunded`) are collections flattened into one state. 3 of the 18 distinct warnings come from them.
- Candidates are per object type, so three bag lines in different states are still asked as one `line`.

## 2. Edit test

uc-checkout-01, six main steps, 12 extensions, 19 decisions, 9 `answers` entries. `tools3/edit_test.py`.

| Edit | Decisions stale | `answers` dead | References broken | Silent changes |
|---|---|---|---|---|
| Insert a person step (`gift`) between `address` and `delivery` | 0 | 0 | 0 | none; 1 new candidate `input:note@gift` |
| Insert a system step (`tax`) before `pay` | 0 | 0 | 0 | none; 1 new candidate |
| Swap `address` and `delivery` | 0 | 0 | 0 | 3 scenarios change meaning: `has-account` rejoins `address` and now skips `delivery`; `address-suggested` and `address-unknown` rejoin `delivery` and now play `delivery` and `address` a second time. No warning. |
| Swap `pay` and `authorise` | 2, in **uc-pickup-01** | 0 | 0 | uc-pickup-01 includes `from: pay, to: email`. Its slice changes: 2 candidates gone, 1 new, 4 moved anchor. 17 new from-state warnings, 6 of them in uc-pickup-01. |
| Swap `authorise` and `email` | 2, in uc-pickup-01 | 0 | 0 | The include now stops before `authorise`. In uc-pickup-01 the order is never placed. Shown only as 6 from-state warnings there. |
| Insert a step at the front of extension `declined` | 0 | 0 | 0 | none here (the new step shows the same state) |
| uc-bag-01: insert a neutral step at the front of `fewer-left` | 0 | 0 | 0 | `object:line:quantity-reduced` goes from handled to open; `fewer-left` is now credited with `object:cart:merged`, which it has nothing to do with |
| uc-checkout-02: swap `checkout` and `choose` (extension `sale-ended` is at `checkout..choose`) | 0 | 0 | 0 | the range is now backwards and still accepted; all 16 scenarios change; 5 new warnings |

Round 2, same use case, one inserted step: 7 decisions stale and 4 of 12 silently re-attached. Round 3: none. That is fixed.

What is left is not about keys. It is that a step id is stable but what the id means depends on order:

1. `rejoin` means "from this step to the end", so a reorder changes what an extension skips or repeats, with no warning.
2. `include` with `from`/`to` is a slice by position in another file. Reordering the included use case breaks the including one, and nothing in the included file says who includes it.
3. A range `a..b` is not checked for order.
4. "Handled" hangs on which step of an extension is first. Putting a step in front of it reopens a candidate and can credit the extension with a different one.

## 3. Round-2 findings: fixed, partly, not

Numbers are the items of my round-2 file.

### Fixed

- **3.1.2 "main enters" too wide; 3.1.3 chained transitions.** "Other ways out" at each transition, middle states included. `order:in-review` is back. Best hit rate of any object rule (25 of 53).
- **3.3 step-number keys.** See the edit test.
- **3.4 permission fires for any persona lacking the role.** Screen-level `requires` on the three handheld screens: 6 noise candidates to 0. The rule `r-staff-only` that existed only to silence them is now an invariant.
- **3.4 outside systems with no step of their own.** `uses` gave Afterpay, the address check, the warehouse at cancel, and the processor at refund and at capture their candidates. 9 of 14 `external:` candidates are answered by extensions; 4 are open and real.
- **3.4 silent between people at the same counter.** `views` on the previous step removes the candidate (2 not-applicable decisions deleted).
- **3.5 `include` all or nothing; `continues` drops the outcome; `ends` has no surface; `start.conditions` has no polarity; `null` meaning two things.** `from`/`to`, outcome on `continues`, `ends.surface`, `account: [member, guest]`, `"none"`.
- **3.2 cannot reopen a derived "handled".** `"decision": "open"` works; used once.
- **3.6.7 stale decisions not counted.** Counted.

### Partly fixed

- **3.1.1 bound screen state never a candidate.** Fixed by the fallback, and over-corrected: 64 candidates, 7 answered, 44 open. See 4.1.
- **3.1.4 `include`.** State now continues and a part can be included. But the script asks the included part's object questions in the including use case (9 in uc-pickup-01), which the spec says it should not. And the include is fragile under reorder (edit test).
- **3.2 derived "handled" over-credits.** First step only, and `views` no longer credit. It still over-credits through the first step: `object:cart:converted` ("the bag was already checked out") is closed by `late-auth` and `fraud-hold`, whose first steps repeat the main path's own transitions; `Associate order lookup: not-found` is closed by `handheld-offline`; `object:line:unavailable` in uc-bag-01 is credited to `fewer-left` because its first step lands on `Cart: has-unavailable`. Later steps are "touches", which the script does not list (I computed them: 6 in this model, 1 worth an `answers`).
- **3.2 three places to say handled.** Now derived, `answers`, or `on`. No stored `handled`. Still three.
- **3.4 silent misses system-to-person waits.** "After any party that is not system" covers agent and timer. A person waiting after a system step is still not asked: Jordan never coming to the store is predicted only because I have a timer state for it.
- **3.5 value rules.** Invariants exist, but they make no candidates. Two still-unpredicted extensions are value rules (bundle discount, 3 pairs for 400 people).

### Not fixed

- **3.5 no "given" on an extension.** uc-orders-02 `one-shipped` needs the order to start `partially-shipped`. Now it is also a warning.
- **3.5 unknown outcome.** `no-answer` ("the order may or may not exist") is still `failure`.
- **3.5 `continues` cannot name a step.** `under-minimum` wants "uc-checkout-01 from its pay step". `include` got `from`; `continues` did not.
- **3.5 roles are static per persona; people who are not personas; attribute changes; timer actor steps.** Unchanged.
- **3.1 one `when` per state.** Unchanged, and now worse: a state cannot bind to an `external:` key at all, because those keys carry a step id of one use case. `Checkout payment: timed-out` was bound to `condition:processor-down`. I removed that condition (the processor is an `external:` candidate now), so the state is unbound and asked as a screen candidate in every use case that shows the payment page.

## 4. New problems in revision 3

### 4.1 The volume came back

172 to 314 candidates, 73 to 158 open. Three rules do most of it:

1. **Fallback for bound states** (64, 44 open). A state bound to a key that is not a candidate here is exactly a state the rule has just decided is not in play. Falling back to asking it anyway undoes the binding. The lost real questions of round 2 were cases where the bound key was *wrongly* not a candidate; that is fixed by the new object rules, and the fallback is no longer needed for them. In this model the fallback returned 2 real rows (`pickup-unavailable`, `not-ready`) and 44 open noise rows.
2. **"Already there: not yet"** (23, 2 answered). It asks every state that has a transition into the start state. For `order: delivered` that is `shipped`; for `payment: captured` it is `authorized` and `partially-captured`. Almost never a branch of the use case.
3. **While held** (31, 6 answered). Right for deadlines (`pickup-expired`, `reward:expired`, `return-closed`). Wrong as a blanket: every external change to a bag line is asked in every use case that starts with a bag.

A modeller will respond by not binding states, not declaring `start.objects`, and not marking causes. All three make the model worse.

### 4.2 `answers` makes the key number self-reported

10 of 78 predictions rest on a link I wrote. Some are plainly right (`not-picked` answers `silent:dee@pick`). Some are a judgement: `too-late` answers `object:order:return-closed`, a state I added this round so that it could. A modeller under pressure to lower "unpredicted" will write `answers` generously, and nothing checks that the extension is about the question. The spec's rule that silent, external, permission and input keys must be answered "at that step" is not in the script: `declined`, `3ds` and `no-answer` sit at `pay` and answer `external:processor@authorise`.

Report unpredicted two ways: by the rule alone (23 here) and with declared answers (13).

### 4.3 Product-wide extensions

I moved uc-checkout-01's "idle for 30 minutes" (it was at steps 1 to 4) to `project.json`.

- A product-wide extension cannot say where it goes back to. The real behaviour is "back at the bag, start checkout again". The choices are `resume`, which is wrong, or an outcome, which is also wrong.
- The script makes a candidate `extension:session-expired` in each of the 7 use cases it applies to and leaves it **open**. Nothing closes it except a decision. The spec says the key exists so a use case can turn the extension off; it does not say what its status is when it is on. As implemented, one product-wide extension adds one open row per use case.
- Its steps cannot name an actor or a start screen, so its one step is "Tap continue" with only `ends`.
- It is not counted in extensions or in unpredicted.
- uc-checkout-02 has its own written version (`timed-out`, lands on sign-in). I pointed it at `extension:session-expired` with `answers`. That is the only use case where the row is closed. There is no stated way for a use case to override a product-wide extension with its own steps.
- In uc-pickup-01 the row stands for a different thing (the associate's handheld session). One key, two questions.

### 4.4 Conditions with values: whose?

`account: [member, guest]` fixed the polarity problem and predicted two extensions. It has no person. uc-pickup-01 has Jordan (member) and Dee (staff); `account=guest` is asked once for the use case. `start.conditions: {"account": "guest"}` in uc-checkout-01 means Maya; in a two-persona use case it means nobody in particular.

"Has an account but is not signed in" (`has-account`) is a third value. With two values the extension is unpredicted. With three, every Jordan use case gets two more rows.

### 4.5 Variants are for data the user picks

Four of my six variants are data the user does not pick here: how the order was paid (uc-orders-02, uc-returns-01, uc-returns-02). It was picked at checkout, days ago. The guide's sentence ("data the user picks that changes the path") does not cover inherited data, and the alternative, an object state, is wrong (the payment is `captured` either way). I used variants and they worked. The guide should say so, or say what to use.

Variants are also per use case. `paid-with` is declared three times with three spellings of the same list.

### 4.6 `inputs` only on main steps, and only "malformed"

2 of the 13 unpredicted extensions are a bad input on an extension's step. 1 is an input that is well-formed and already known to the system. The question text ("empty, out of range, or malformed") leaves out the two commonest lookup results: not found, and already exists.

### 4.7 Sub-functions

I did not put one in the deliverable: carving "pay by card" out of uc-checkout-01 moves 9 of its 12 extensions to another file and changes the use case I am measuring. I tried it in a scratch copy (`tools3/subfn.py`):

- Candidates go up by 20 (314 to 334). The sub-function asks its own 32. uc-checkout-01 and uc-pickup-01 are each asked `payment:challenge`, `payment:declined` and four more at the include step, and they are **open** there, because the extensions that answer them live in the sub-function.
- `sold-out` rejoined `guest` (go back to the bag). `guest` is not in the sub-function. The script resolves the rejoin to nothing and says nothing. An extension inside a sub-function cannot rejoin a step of the use case that includes it.
- 8 decisions in uc-checkout-01 went stale, because the Email step moved.
- A sub-function has no goal, so `personas` must be written by hand; the script does not read `level`.

### 4.8 Walk warnings

20 warnings, 18 distinct. One is a real modelling error revision 3 caught: uc-bag-01 `old-bag` is at step `open`, after the guest bag has already merged. The other 17 are the walk meeting things the model cannot say:

| Cause | Count |
|---|---|
| An extension replaces a step, the step's transitions never happen, and it rejoins further on | 8 |
| A backward rejoin replays a step whose `from` was true the first time (retry a payment) | 7 |
| The extension needs a different start state | 1 |
| A later step names a fixed instance | 1 |

The first two are how extensions work. They will fire on any model with retries. Either the walk should not warn on a replayed step, or a transition needs a way to say "from whatever it is now" that still creates candidates (omitting `from` does the first and loses the reader).

### 4.9 Smaller things

- A state named `none` is now reserved. Fine, but `object:<o>:none` appears as a candidate key (5 here: "the line does not exist yet"). "Not yet" should skip `none`.
- `ask: false` on `Size guide: fit-finder` removes the candidate but the state is still listed as unreached. The Inbox says "Mark as mode" clears an unreached state.
- Unreached went from 5 to 7 because binding no longer counts as reached. That is honest: `Order status: shipped` and `ready-for-pickup` are bound and no step shows them.
- Step ids must be unique across main steps and extension steps of a use case, and the spec says only "stable within the use case". I used `<extension>_<n>` for extension steps. The script treats an id of the form `<extension>.<n>` as a position, not an id; a tool that writes ids that way gets round 2's re-pointing back.

### 4.10 Where `derive3.py` and the spec disagree

1. **Product-wide extension status.** Script: `extension:<id>` is open unless decided. Spec: silent.
2. **Include.** Spec: "the included use case's candidates are asked there, not here". Script: object candidates of the included transitions are asked here, at the include step; actor, input and screen candidates of the included steps are not.
3. **"At that step".** Spec: silent, agent, external, permission and input keys are handled by an extension at that step that lists the key. Script: any extension that lists the key.
4. **`:none` keys.** Script emits `object:<o>:none` for "not yet" and for `* → none`. Spec: `s` is a state.
5. **While held.** Spec: "every state the object sits in". Script: also middle states inside one step.
6. **Unreached and `ask: false`.** Script lists them.
7. **"Never asked"** (timer or external transition from a state nobody holds) is in the spec, not in the script.
8. **Touches** are in the spec, not in the script.
9. **`level: "subfunction"`, `repeat`, `derived` `on`** are not read.
10. **`appliesTo.notUseCases`, `decides` as a list** are in the script, not in the spec (same as round 2).
11. **References.** A `rejoin` or `at` that names no step resolves to nothing without a message. The spec makes it a `validate` error; the script is not `validate`, but its scenario for such an extension is silently short.
12. **Other ways out of `none`.** Script asks other creations (`none → s`); the spec's wording ("out of a state `c`") does not clearly include them. The script is right; the spec should say so.

## 5. Top 5 remaining changes

1. **Cut the three noisy rules back.** Drop the fallback for bound states, or limit it to states of screens the main path shows in a *bound* state. Drop "not yet" (or keep only the direct predecessor on the object's main line, and never `none`). Limit "while held" to timer transitions plus external ones the modeller marks. Evidence: fallback 7 answered of 64; "not yet" 2 of 23; while held 6 of 31; together 82 of the 158 open rows; real share of the owner's rows flat at 36% while rows went from 26 to 50 in the sample.
2. **Make order-dependence visible.** On any reorder, list the extensions whose scenario changed and the use cases that include this one. Check range order. Give `include` a list of step ids or a named part in place of a positional slice. Evidence: four swaps, 0 keys broken in the edited file, 3 and then 16 scenarios silently changed, another file broken twice.
3. **Report unpredicted without declared answers next to the declared number, and check `answers` for the step-bound kinds.** Evidence: 13 with, 23 without; three extensions at `pay` answering a key at `authorise`.
4. **Finish product-wide extensions and sub-functions, or hold them back.** A product-wide extension needs a status when it is on (handled), a return target that is not `resume` (`start`, or a named step by role), and a way for a use case to override it with its own steps. A sub-function's answered questions must count as answered where it is included, and its extensions need a way out into the including use case. Evidence: 4 open rows that are the extension itself; +20 candidates and a silently dead rejoin in the sub-function trial.
5. **Inputs on extension steps, with "not found" and "already exists"; conditions that belong to a person; variants for inherited data.** Evidence: 3 of the 7 class-(a) unpredicted extensions are inputs; `account` has no owner in a two-persona use case and needs a third value; 4 of 6 variants are data nobody picks in that use case.

Collections stay the largest deferred item: 3 of 7 class-(a) unpredicted extensions, 4 of 18 warnings, and every "partly" state in the order and payment lifecycles.
