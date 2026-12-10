# Holdout 3: retail online bank, blind modeller notes (spec rev 6, derive6.py)

Files: `l0.py`..`l5.py` are the passes (each only adds to the one before), `build.py N` writes the snapshot, `L0`..`L4/.journeys` are frozen, `final/.journeys` is the triaged model. `show.sh <dir> [--raw]` lists every candidate. Each extension carries a non-spec field `layer` (the layer it was written at).

20 use cases (17 with a goal, 2 sub-functions `uc-access-03` Confirm it's you, `uc-pay-06` Send a payment, and 1 more than planned because the payment tail had to be shared). 163 extensions written unaided at L0, plus 2 product-wide (`session-expired`, `offline`).

## Numbers per pass (derive6.py --raw; "before" = as the layer was added, "after" = with the extensions I wrote for its questions; the frozen snapshot is "after")

| Pass | Words | Ext. | Cand. | Open | Handled | Screen q (open) | Cond. q (open) | Unpredicted | Linked by position | Screen-only | Ref. errors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| L0 | 7,482 | 163 | 0 | 0 | 0 | 0 | 0 | 163 | 0 | 0 | 0 |
| L1 before | 9,095 | 163 | 18 | 1 | 17 | 97 (1) | 0 | 119 | 44 | 81 | 0 |
| L1 after | 9,122 | 164 | 18 | 1 | 17 | 97 (0) | 0 | 120 | 44 | 82 | 0 |
| L2 before | 10,021 | 164 | 77 | 5 | 72 | 97 (0) | 0 | 51 | 113 | 32 | 0 |
| L2 after | 10,452 | 172 | 77 | 4 | 73 | 103 (0) | 0 | 51 | 114 | 32 | 0 |
| L3 before | 11,867 | 172 | 162 | 53 | 109 | 88 (0) | 0 | 39 | 73 | 26 | 0 |
| L3 after | 12,475 | 183 | 162 | 46 | 116 | 89 (0) | 0 | 41 | 73 | 27 | 0 |
| L4 before | 12,639 | 183 | 209 | 81 | 128 | 89 (0) | 2 (0) | 38 | 67 | 25 | 0 |
| L4 after | 13,007 | 190 | 209 | 74 | 135 | 91 (0) | 2 (0) | 38 | 67 | 25 | 0 |
| Final (not raw) | 13,739 | 190 | 209 | 1 (kept open on purpose) | 135 | 91 (0) | 2 (0) | 37 | 40 | 25 | 0 |

Final status: handled 135, rule 42 (9 deciding rules + 1 invariant), not-applicable 18, elsewhere 13, open 1; 2 uncaused transitions left as Inbox items (`dispute:open>closed`, `chat:message>ended`); 1 "stale decision" that is a derive bug (see Bugs 4). L3 also had 6 walk warnings and 6 uncaused before fixes.
Extensions written per layer: L0 163, L1 1, L2 8, L3 11, L4 7 (27 of 190 = 14% came from the generator).

**Read the L2 row with care.** 72 of 77 "handled" is linking by position, not coverage. I judged every key by hand: 44 were really answered by an L0 extension, 28 were false links, 5 open. So the true open count at L2 was 33, not 5. Details under "Linked by position".

## What each layer raised

### L1 screens: 18 `backout` + 97 screen questions. Real and new: 1 (small)
- Real: `screen:Account:no-results` (I had only said it in a response). Wrote `uc-accounts-01 no-results`.
- Hidden real one: `backout@review` in `uc-pay-06` (cancel at the review screen) shows handled, linked by position to `purpose`, `duplicate`, `joint`, none of which is backing out.
- Noise: every step on the external `Notification` screen asks `backout` (`uc-pay-03 backout@due`, `uc-deposit-01 backout@clear`, `uc-cards-03 backout@outcome`, `uc-fraud-01 backout@alert`); `uc-access-03 backout@pass` and `uc-joint-01 backout@request` (system or pre-commit steps on a confirm screen); `backout@open`/`backout@see` duplicate the later `silent:` keys.
- The 97 screen questions carried no information: 96 handled at once because I declared each state for the extension that shows it (82 extensions "screen only").

### L2 people and systems: +59 (29 external, 24 input, 4 silent, 1 agent, 1 permission). Real and new: 9, wrote 8
- `uc-access-01 input:username@creds` (unknown user name must look like a wrong password) → `unknown-user`.
- `uc-cards-01 external:cards-proc@unfreeze` → `unfreeze-fail`.
- `uc-cards-03 input:attachment@evidence` → `bad-file`.
- `uc-fraud-01 external:fraud-engine@flag` (fail open or closed when the engine is down: the best question of the run) → `engine-down`; `external:cards-proc@yes` → `release-fail`.
- `uc-joint-03 input:name|email|date-of-birth@invite` (the person who accepts is not the person entered) → `mismatch`; `external:idcheck@check` slow/down → `id-down`.
- `uc-pay-03 input:amount@setup` → `over-limit-setup`.
- Not written (minor): `uc-cards-02 external:cards-proc@arrive`.
- Real but answered elsewhere: `uc-access-02 input:code@signin`, `input:password@signin`, `uc-access-01 external:core`, `uc-joint-01 external:network@send` (should have been includes).
- Noise: `external:messaging` in 7 use cases (askOnce is still once per use case; closed later by one rule), `uc-joint-03 permission:holder@invite`, `uc-cards-03 input:note@evidence`, `external:cards-proc@review`, `external:messaging` and `backout@outcome` there, `uc-pay-01 input:name@new`, `uc-pay-06 input:reference@amount`, `uc-deposit-01 external:core`.
- Precision by my judgement: of the 33 truly unanswered keys, 9 real new, 4 real-elsewhere, 20 noise.

### L3 objects: +85 (82 object, 2 after, 1 race), 6 uncaused, 6 walk warnings. Real and new: 11, wrote 11
- `uc-joint-02 object:request:withdrawn` → `withdraw`.
- `uc-pay-06 object:payment:failed` (refused outright) → `refused`; `object:payment:scheduled` → `later`.
- `uc-pay-03 object:payee:new` (does the first-day cap apply to a later date?) → `new-payee`.
- `uc-support-01 race:chat:ended` (idle time-out) → `idle`.
- `uc-pay-04 object:payment:none` (nothing scheduled) → `nothing`.
- `uc-cards-02 object:card:frozen` + uncaused `card:frozen>cancelled` → `was-frozen`.
- Uncaused `payment:queued>cancelled` → `uc-pay-06 cancel-queued`; `account:restricted>joint` → `uc-joint-02 lift-both`; `deposit:manual-review>rejected` → `uc-deposit-01 manual-rejected`.
- Found while writing the object, not by the generator: cheque bounces after clearing (`cleared>bounced`) → `bounced-late`. The generator hid it: its key `object:deposit:bounced` already existed from `held>bounced` and was handled.
- The walk warnings were all real modelling errors from L0: 10 extensions written as `instead … next` that only add a notice skipped the step's state change (`uc-fraud-01 push-off`, `many`, `late`; `uc-joint-01 scheduled`; `uc-joint-03 overdraft`; `uc-support-01 signed-out`, `leaves`; `uc-pay-03 limit-on-day`; `uc-pay-01 close`, `check-down`) → `alter`; 3 in `uc-cards-03` → `after`.
- Noise: `object:payment:awaiting-approval|processing|scheduled` "already exists" in `uc-pay-01`, `uc-pay-02`, `uc-pay-05` (9 keys, Bugs 2); `object:payee:deleted` in `uc-pay-03`, `-05`, `-06`; `object:card:expired` in `uc-cards-01`, `-02`, `uc-fraud-01`; `uc-pay-05 object:payee:new`; `uc-pay-01 object:payee:established`; `uc-pay-03 object:payment:processing`; `uc-pay-04 object:payment:cancelled`, `:failed`; self-transition keys (Bugs 1); `uc-joint-01 object:payment:held|queued|returned` (real, elsewhere in `uc-pay-06`).
- Of the 53 open before writing: 11 real new, about 8 real-elsewhere or already written but not matched (see "first step" below), about 34 noise.

### L4 conditions: +47 condition keys (13 handled at once, 34 open) + 2 product questions (both handled by the L0 product-wide extensions). Real and new: 7 extensions + 3 rules
- `condition:recent-device` → `uc-pay-06 recent-device`, `uc-joint-01 approve-new-device`; kept open in `uc-pay-03` (set-up or on the day?).
- `condition:other-session` → `uc-joint-01 changed-meanwhile`, `uc-joint-02 both-propose`, rule `r-first-wins`.
- `condition:daily-limit=reached` in `uc-joint-01` (which day counts) → `limit-at-approval`.
- `condition:instant-payments=unavailable` in `uc-pay-03` → `non-instant`; `condition:non-working-day` in `uc-deposit-01` → `cut-off`.
- Rules: `r-notify` (closes 8 `condition:notifications-off` + 7 `external:messaging`), `r-camera`, `r-working-days`.
- Noise: `condition:notifications-off` ×8, `condition:other-session` ×9 (3 real), `uc-joint-01 condition:account-type=sole` (the assumed value flipped), `uc-pay-01 condition:instant-payments=unavailable` and `condition:non-working-day` (the network actor is there for the name check), `uc-pay-04 condition:daily-limit=reached`, `condition:recent-device`, `uc-pay-03 condition:first-run`.

## Where I would stop for this product
- Layer 2 everywhere: cheapest and most precise once false links are removed.
- Layer 3 for `payment`, `card`, `deposit`, `request`, `dispute`: it found the most (11) and its walk caught 13 wrongly attached L0 extensions. Not worth it for `chat`, `alert`, `device`, `transaction`, `payee`, `account`: 1 real question between them, most of the noise.
- Layer 1 only as needed for previews. Declare states only where a screen is shared.
- Layer 4: keep the four conditions with values or a narrow object scope (`daily-limit`, `instant-payments`, `account-type`, `recent-device`) and the two broad ones; write `notifications-off`, `other-session`, `non-working-day`, `camera-denied` straight as rules. They cost 24 questions to arrive at 4 sentences.

## Linked by position (the main finding)
1. It closes almost everything. Any extension at a step answers every step key there: `uc-joint-03 input:email@invite` "handled" by `already-joint`; `uc-pay-03 external:messaging` by `short-on-day`; `uc-cards-01 external:cards-proc@unfreeze` by `declined`. 28 of 72 L2 closures false.
2. It is unstable across layers. At L3 the extensions `decline`, `no-answer`, `withdraw` in `uc-joint-01` gained object keys, so they stopped linking, and `silent:dev@see`, `backout@see`, `backout@approve` reopened although `no-answer` and `decline` answer them. Same in `uc-cards-03` and `uc-deposit-01`. Linked fell 114 → 73 → 67 without anything being confirmed.
3. No stored form for Confirm or Unlink. I confirmed with `answers` (47 keys in `l5.py`) and unlinked with decisions; a falsely linked key cannot be closed by a rule (extension beats rule), so `uc-access-01 external:core` needed a decision although `r-core` covers it.
4. The genuine answer is often at another step: `external:messaging` is anchored at `creds`, its answer `no-code` is at `code`.

## Spec: unclear, contradictory, or forcing something unnatural
- **A step needs an `action`**; half my extension steps are the system showing something, so they have an empty action and a response. 120+ steps with `"action": ""`.
- **Actor default = previous step's actor**: after every system step the persona must be restated; I set extension-step actors by script. A better default: empty-action step is `system`, the next returns to the viewer.
- **Sub-functions have no personas** (no goal), so step actors default to nothing; I had to list all three personas on `uc-access-03` and `uc-pay-06`.
- **`include` takes no state in and gives odd state out.** `uc-pay-06` must assume `payee: established`; in `uc-pay-01` the payee is new, which is the whole cooling-off rule. The includer must declare `payment: none` in `start` or the walk warns, and then is asked "already exists". An includer cannot attach an extension to a step inside the include (`uc-pay-05 late` hangs on the include step).
- **`continues` carries no object state**: `uc-cards-01 never-found` continues in `uc-cards-02`, which starts `card: active`.
- **Default `mode: instead` with `rejoin: next`** reads naturally at L0 as "show a notice, carry on" but skips the step; nothing says so until objects exist.
- **`answers` is limited** to variant/input/external/silent/agent/permission, but I needed it for `race:` (nothing else can answer it), `backout`, and object keys when the extension `continues` elsewhere (`uc-pay-06 later`, `uc-pay-03 cancel`) or when the transition is on its second step (`uc-pay-03 short-on-day`) or chained (`uc-joint-01 below` ends in `sent`; the question is `processing`).
- **"The first step's starting screen state counts"** gives coincidences: `uc-cards-01 object:card:frozen` (already frozen) handled by `what` and `never-found`, which merely start on the frozen card; `uc-access-02 object:device:removed` by `remove-old`.
- **One key per target state** merges different questions: `held>bounced` and `cleared>bounced`; decline and withdraw (`payment:cancelled`).
- **Cause vs actor**: is a transition taken in a step by a timer or external actor (`uc-pay-03 due` by `clock`, `uc-pay-01 match` by `network`) cause `actor` or `timer`/`external`? The guide says a timer that changes something is a timer transition, but the main path needs a step to take it.
- **Condition values assumed in `start.conditions`**: not said whether the first value is then asked (`uc-joint-01 condition:account-type=sole`).
- **Broad conditions**: "notifications denied" is the spec's own example of ask-once, yet scoping it honestly (`concerns: actor:messaging`) makes it per use case (8 questions).
- **Layers table** puts "more than one persona" at layer 2, but a sketch names its personas; an L0 model is reported as having the People layer.
- **`askOnce`** is once per use case; for `core` and `messaging` that is still 7 to 9 identical questions.
- **Surfaces**: with two surfaces and screens on both, the surface default gives nothing; I pinned step 1 of every use case to `phone`.

## Could not express
- A use case that runs on both surfaces, with per-surface differences (web: no biometrics, no camera).
- One persona on two devices at once (`uc-access-02 approve`: old phone acts, new phone continues).
- A state of every screen (offline banner): the product-wide step has no screen.
- Limits as numbers (daily limit, £250 first-day cap, approval limit, device limit): prose in rules only; `r-sca` is an invariant nothing checks.
- A branch on an amount threshold (`uc-joint-01 below`): not a variant (not picked), not a condition, not an object state.
- A wait on the outside world with no actor (card in the post, `uc-cards-02 arrive`): no `silent:`.
- The merchant's side of a held card payment; a card that is blocked while its alert is open (two objects kept in step by hand).
- "The same as in uc-pay-06" for `uc-joint-01 send` and `uc-pay-03 due` other than by `elsewhere` decisions per key (5 + 3).
- The layer an extension was written at (my `layer` field).

## derive6.py vs the spec
1. Self-transitions are asked as "other way out": `uc-cards-02 object:card:ordered`, `uc-pay-03` and `uc-pay-04 object:payment:scheduled`. Spec: a transition with `from` = `to` asks nothing. Side effect: `reverse:payment:cancelled>scheduled` in `uc-pay-04` is suppressed; no `reverse:` key appeared in the whole model.
2. "Already exists" fires for an object created inside an `include` (`created` ignores included transitions): 9 keys in `uc-pay-01`, `-02`, `-05`.
3. Position links attach to any step key, not only open ones, so an unrelated extension still shows next to a confirmed key (`input:code@code` handled by `wrong-code, new-device, blocked`) and is counted "linked" instead of unpredicted. Ranges are not expanded (`biometric` at `creds..code`).
4. A decision on `extension:<id>` (turning a product-wide extension off, `uc-access-01 extension:session-expired`) is reported as a stale decision; product-wide scenarios ignore it.
5. `at` as a list makes one scenario (first member), not one per member (`uc-deposit-01 blurry`).
6. `layers` marks Conditions for every use case as soon as the project has one condition, and People for any use case with two personas.
7. Reference checks miss: `screenState` not declared, `uses`, `requires`, `include`/`continues`/`elsewhere` targets, `start.objects`, `when` bindings, rule patterns matching nothing.
8. "Screen only" extensions are counted inside unpredicted (25 of the 38 at L4), not apart from it as the Coverage section says.
9. Docstring and usage still say revision 3 / `derive3.py`.
