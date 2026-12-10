# Judge report: question generator (derive6.py, spec revision 6), holdout 3

Judged on the L4 snapshots with `--raw` (decisions and rules ignored, so "open" means "asked and no extension matched").
All classifications in the product sections were written before reading the modellers' notes; the last section compares.

Labels:

- Open: **real** (an owner would have to decide this here), **real†** (an extension in this use case already answers it; the matcher missed it), **duplicate** (same branch asked by another key here, or a product-level answer that lives in another use case asked again), **noise**.
- Handled: **genuine** (the matched extension answers that question), **coincidence** (key matched, the extension answers something else). Keys matched only "by position" are counted apart: **link-correct** (at least one linked extension answers it) or **link-wrong** (none does). Links are also counted as (extension, key) pairs.
- Prediction rate = extensions with at least one genuine or link-correct key ÷ extensions. Not counted: coincidence, link-wrong, screen states (the tool's "screen-only"). The tool's claim = (extensions − its "unpredicted") ÷ extensions.
- Per layer: "real" = open real/real† + handled genuine/link-correct; "not real" = duplicate, noise, coincidence, link-wrong-only. Layer = first snapshot in which the key appears.
- Screen questions (once per screen: 11 / 71 / 91, all handled) were not judged one by one; nearly all are states declared for the extension that shows them.

Use cases judged: **parking** all 6. **Library** (4 of 12): uc-desk-03 (most open, 8), uc-fines-01 (fewest, 0), uc-holds-02 (5) and uc-desk-01 (2) between. **Bank** (5 of 20): uc-joint-01 (most open, 13), uc-accounts-01 (fewest, 0), uc-pay-03 (11), uc-cards-03 (6) and uc-pay-06 (3) between.

---

## Parking (6 use cases, 53 extensions)

| Measure | Count |
|---|---|
| Open candidates | 25: real 8, real† 4, duplicate 4, noise 9 |
| Handled candidates | 44: genuine 23, link-correct 11, coincidence 2, link-wrong only 8 |
| Position links | 20 extensions, 40 pairs: 15 correct, 25 wrong. 13 extensions have a correct link, 7 have none |
| Extensions with a genuine key | 36 of 53 (68%); tool reports 44 (83%) |
| Unpredicted | 17: (a) 13, (b) 4 |

Per layer:

| Layer | Real | Not real | Notes (whole product, tool's unpredicted) |
|---|---|---|---|
| L1 | 2 | 5 | all `backout@`; 48 → 34 (screen states) |
| L2 | 13 | 6 | 34 → 14, mostly position links |
| L3 | 22 | 12 | 14 → 12; open 2 → 22 |
| L4 | 9 | 0 | 12 → 9 |

### Open candidates

uc-enforce-01 Check whether a parked car has paid
- `backout@next`, `backout@scan`: noise. Every step on the external Handheld gets a backout; "move on" is the end.
- `silent:officer@next`: noise. Nothing waits on the officer.
- `object:session:running`: noise. "May be running, not running": the self-loop `running → running` asked as a state (bug).
- `input:plate@scan`: real (weak). What the service answers for a misread or partial plate.
- `object:zone:no-parking`: real. `free` is written for the free hours; nothing says what the handheld shows in no-parking hours.

uc-park-01 Start a session
- `after:session:ended`: real†. `wrong` ("picked the wrong zone", continues uc-park-03) is exactly this; the transition is in the continued use case, so the matcher sees nothing.
- `condition:other-device`: real†. `already` ("that plate already has a running session") is the answer for a second phone.
- `object:session:ended` (from the Session screen state): duplicate of `after:session:ended`.
- `object:session:expired`: duplicate. Expiry is uc-park-02 (`ignored`, `too-late`).

uc-park-02 Extend
- `object:session:ended`: real. They tap an old warning after ending early; `too-late` covers only expired.
- `object:zone:no-parking`: real. Extending into no-parking hours; uc-park-01 has `into-no-parking`, this use case only has `into-free`.
- `object:session:none`: noise. No session, no warning.

uc-park-03 End early
- `condition:other-device`: real. Written for extend (uc-park-02 `elsewhere`), not for end.
- `object:payment:disputed`: duplicate of the same key in uc-pay-01.
- `object:payment:none`, `object:payment:refunded`, `object:session:none`: noise. A running session has a charged payment; with no session there is nothing to end (`expired` says so).
- `object:session:running`: noise. "Other way out: running → running" (self-loop bug).

uc-park-04 By text message
- `after:payment:refunded`: real†. `stop` ends by text and says the unused time is refunded.
- `condition:other-device`: real†. `already` answers a second text for the same plate.
- `object:payment:disputed`: real. A disputed phone-bill charge is its own channel.
- `object:session:expired`: real. The whole text lifecycle is in this use case, and nothing says what is sent at expiry.

uc-pay-01 Pay (sub-function)
- `after:payment:refunded`: duplicate. Refunds are uc-park-03.
- `object:payment:disputed`: real. Chargeback on a paid session.

### Handled candidates

- Genuine 23: all `object:zone:*` (6), `object:session:expired|ended|none` by `start` (5), `after:session:ended` (stop), `object:payment:declined` (2), conditions (6: `first-run` ×2, `location-off`, `notifications-off`, `other-device`, `refunds=none`), `external:city@extended`, `external:carrier@charge`, `silent:driver@open` (declared in `answers`).
- Coincidence 2: uc-park-02 `object:session:running` (self-loop key matched by `city-down`'s self-loop transition); uc-park-03 `object:session:ended` "already ended" matched by `no-refund` and `too-small`, whose second step simply repeats the main path's `running → ended` (the confirm-screen look-ahead).
- Link-correct 11: `external:city@lookup` (down), `external:city@started` (city-down), `input:zone-number@zone` (not-found), `backout@confirm` (keep), `external:payments@refund` (refund-fails), `external:carrier@reply` (no-answer), `input:zone|plate|minutes@send` (unknown-zone, bad-format, no-minutes, over-max), `backout@review` (cancel), `external:payments@charge` (slow, bank-check).
- Link-wrong only 8: `backout@lookup`, `backout@result` (other-zone, typo), `external:push@warn` (early), `external:city@confirm` (keep), `external:carrier@send` (all five extensions at `send`), `external:carrier@warn` (more), `external:city@reply` (no-answer), `backout@charge` (slow, bank-check; the step is the system's).
- Worst case: at `send` in uc-park-04, 5 extensions × 4 keys = 20 pairs, 6 correct.

### Unpredicted (17)

- (a) 13: uc-park-01 `already`, uc-park-04 `already` (it already exists, for an object the path creates); `over-max`, uc-park-02 `at-max`, `capped` (a picked quantity out of range; in uc-park-04 where minutes is an `input` the same branch was linked); `into-free` ×2, `into-no-parking` (timer transition of a `mode` object during the session: the key `object:zone:free` exists but is spent on "already free"); `wrong` (matcher: `continues` into the use case that takes the transition); uc-park-02 `pay-fails` (the included sub-function fails at the `include` step); `early` (the path starts with a timer's prompt; the person comes on their own); uc-park-04 `more` (self-loop after the end state: extend); `other-car` (a pick from saved items: the one wanted is not there; needs a marker).
- (b) 4: `other-zone`, `typo` (uc-enforce-01), `too-small` (uc-park-03), `other-method` (uc-pay-01).

---

## Library (4 of 12 use cases, 47 of 135 extensions)

| Measure | Count |
|---|---|
| Open candidates | 15: real 2, real† 0, duplicate 6, noise 7 |
| Handled candidates | 30: genuine 25, link-correct 0, coincidence 3, link-wrong only 2 |
| Position links | 9 extensions, 11 pairs: 3 correct, 8 wrong. 3 extensions have a correct link, 6 have none |
| Extensions with a genuine key | 25 of 47 (53%); tool reports 34 (72%) |
| Unpredicted | 22: (a) 4, (b) 18 |

Per layer:

| Layer | Real | Not real | Notes (whole product, tool's unpredicted) |
|---|---|---|---|
| L1 | 1 | 2 | 124 → 112 |
| L2 | 6 | 1 | 112 → 54 |
| L3 | 13 | 11 | 54 → 41; open 3 → 19 |
| L4 | 7 | 4 | 41 → 33; open 19 → 35 |

### Open candidates

uc-desk-03 Check in a returned item
- `condition:notifications-off`: real. The member is told the hold is ready by the notifier; nothing says what happens when that fails (the key `external:notifier@shelve` is hidden by a wrong link).
- `object:hold:cancelled`, `object:hold:ready`: duplicate of `object:hold:none` (`no-hold`: nobody needs this copy).
- `object:hold:waiting`: duplicate of `object:hold:lapsed` (`never-collected`: the shelf is cleared).
- `after:hold:collected`: duplicate. Collecting is uc-holds-02.
- `condition:blocked`, `condition:card-expired`, `condition:card-type=child`: noise. A return does not depend on the member's standing; in scope only because the conditions concern `object:loan`.

uc-fines-01: none open.

uc-holds-02 Collect a ready hold
- `condition:card-expired`: real. `blocked-since` is written for fines; the same question for an expired card is not.
- `backout@notify`: noise. The notifier's step on an external screen.
- `condition:card-type=child`, `object:hold:collected`, `object:loan:active`: noise.

uc-desk-01 Check out at the desk
- `after:loan:returned`, `object:loan:overdue`: duplicate. uc-desk-03 and uc-loans-01.

### Handled candidates

- Genuine 25: uc-fines-01 all 8; uc-holds-02 7 (`condition:blocked`, `condition:notifications-off`, `external:notifier@notify`, `object:hold:cancelled|lapsed|waiting`, `silent:maya@see`); uc-desk-03 6 (`external:catalogue` by `catalogue-down`, `object:hold:frozen|lapsed|none`, `object:loan:none|overdue`); uc-desk-01 4.
- Coincidence 3: uc-desk-03 `object:loan:active` ("active → active", the self-loop key) matched by `by-mistake`, which is really the reverse `returned → active`; the self-loop key suppresses `reverse:loan:returned>active`, which would have been the right key. uc-desk-03 `object:loan:returned` ("already returned") matched by `late` and `found-after-lost`, which return it from another state. uc-desk-01 `object:loan:active` (self-loop key) matched by `own-hold`, which takes the main transition.
- Link-wrong only 2: `external:notifier@shelve` (other-branch), `backout@see` (reminder, more-time; both are correct for `silent:maya@see`).
- Other wrong pairs: `external:catalogue` ← damaged, parts-missing (uc-desk-03), no-card, lost-card, proxy (uc-desk-01).

### Unpredicted (22)

- (a) 4: uc-desk-03 `by-mistake` (reverse key shadowed by the self-loop bug), `found-after-lost` (already moved, two timer steps on: `active → overdue → lost`); uc-desk-01 `loan-limit` (quota: on the guide's condition list, not declared), `wont-scan` (a scan is an input).
- (b) 18: uc-desk-03 `other-branch`, `damaged`, `parts-missing`; uc-fines-01 `pay-one`, `still-out`, `childs-fines`, `lost-item`, `too-small`; uc-holds-02 `proxy`, `wrong-branch`; uc-desk-01 `no-card`, `lost-card`, `held-for-other`, `own-hold`, `reference`, `proxy`, `wrong-item`, `not-found`.

---

## Bank (5 of 20 use cases, 59 of 190 extensions)

| Measure | Count |
|---|---|
| Open candidates | 33: real 10, real† 7, duplicate 11, noise 5 |
| Handled candidates | 47: genuine 32, link-correct 4, coincidence 0, link-wrong only 11 |
| Position links | 11 extensions, 24 pairs: 4 correct, 20 wrong. 4 extensions have a correct link, 7 have none |
| Extensions with a genuine key | 39 of 59 (66%); tool reports 46 (78%) |
| Unpredicted | 20: (a) 7, (b) 13 |

Per layer:

| Layer | Real | Not real | Notes (whole product, tool's unpredicted) |
|---|---|---|---|
| L1 | 1 | 5 | all `backout@`; 163 → 120 |
| L2 | 8 | 11 | 120 → 51; 8 of the 11 are wrongly linked `external:`/`input:` keys |
| L3 | 25 | 6 | 51 → 41; open 4 → 46 |
| L4 | 19 | 5 | 41 → 38; open 46 → 74 |

### Open candidates

uc-joint-01 Approve a joint payment
- `silent:dev@see`: real†. `no-answer` ("Dev does not answer") is the answer; it matched `object:payment:expired` only.
- `backout@approve`: real†. `decline` and `no-answer` cover leaving the confirm screen.
- `object:payment:processing`: real†. `below` (at or below the limit: sent at once) takes `none → processing → sent` in one step; the matcher keeps only the last state.
- `object:payment:scheduled`: real†. `scheduled` (mode `alter`, no transition) is the answer.
- `condition:notifications-off`: real. Dev learns of the request only by notification.
- `object:payment:held`: real. Who gets the fraud alert on a payment one owner asked for and the other approved.
- `backout@see`: duplicate of `silent:dev@see`.
- `external:network@send`, `object:payment:queued`, `object:payment:returned`, `condition:instant-payments=unavailable`, `condition:non-working-day`: duplicate. The sending tail is answered in uc-pay-06 (`net-down`, `returned`, `next-day`).
- `condition:account-type=sole`: noise. The use case assumes `joint` in `start.conditions`; the other value is asked anyway.

uc-accounts-01: none open.

uc-pay-03 Schedule a payment
- `object:payment:cancelled`: real†. `cancel` (continues uc-pay-04).
- `object:payment:failed`: real†. `short-on-day` takes `scheduled → failed` in its second step.
- `object:payee:deleted`: real. The payee is deleted before the date.
- `condition:notifications-off`: real. "Add money by 3pm" and "Paid" are notifications.
- `condition:other-session`, `condition:recent-device`, `condition:first-run`: real (the last weak: no payee yet).
- `condition:account-type=joint`, `object:payment:awaiting-approval`: duplicate. One branch, answered in uc-joint-01 `scheduled`.
- `object:payment:returned`: duplicate (uc-pay-06).
- `object:payment:processing`: noise. "Send now" is uc-pay-06.

uc-pay-06 Send a payment
- `condition:other-session`: real (weak).
- `condition:non-working-day`: duplicate of `condition:instant-payments=unavailable` (`next-day`).
- `object:payee:deleted`: noise.

uc-cards-03 Dispute a transaction
- `external:cards-proc@review`: real†. `rejected` (the merchant shows the charge is valid) is the processor disagreeing.
- `condition:notifications-off`: real. The 10-day request for more evidence arrives by notification.
- `condition:non-working-day`: real (weak). Whether the 10 days count weekends.
- `external:messaging`: duplicate of `condition:notifications-off`.
- `backout@outcome`: noise (the disputes team's step). `input:note@evidence`: noise (optional note).

### Handled candidates

- Genuine 32: every matched `object:` key (19; all by a real transition or `start`), all 11 matched `condition:` keys, `input:amount@setup`, `input:attachment@evidence` (declared), plus uc-pay-03 `object:payment:scheduled`: this is a self-loop key the spec says should not exist, but `edit` (change it before it runs) does answer it.
- Link-correct 4: `external:core` (stale), `input:amount@request` (below), `external:network@send` (unknown-result), `input:amount@amount` (short).
- Link-wrong only 11: uc-joint-01 `backout@request`, `external:messaging` (below, scheduled); uc-pay-03 `backout@due`, `external:fraud-engine@due`, `external:messaging`, `external:network@due` (all ← short-on-day, which is none of them; the real answers `held-on-day` and `net-down-day` matched object keys), `input:date@setup` (recurring); uc-pay-06 `backout@review` (purpose, duplicate: nobody wrote "cancel at review", and the wrong link hides it), `external:core`, `external:fraud-engine@send` (unknown-result, wrong-person), `input:reference@amount` (short).

### Unpredicted (20)

- (a) 7: uc-joint-01 `scheduled`, uc-pay-03 `cancel`, `short-on-day` (matcher: the key exists and is open); uc-pay-06 `duplicate`, uc-cards-03 `already` (it already exists / done twice, for an object the path creates); uc-pay-06 `small` (the `include` step is skipped), `cancel-queued` (nested: a declared actor transition out of the state the parent extension ends in).
- (b) 13: uc-accounts-01 `differs`, `search`, `statement`, `unknown`, `no-results`; uc-pay-03 `recurring`; uc-pay-06 `purpose`, `scam`, `wrong-person`; uc-cards-03 `too-old`, `transfer`, `fraud`, `merchant-first`.

---

## Across products

| | Parking | Library (4) | Bank (5) | Total |
|---|---|---|---|---|
| Open | 25 | 15 | 33 | 73 |
| real + real† | 8 + 4 | 2 + 0 | 10 + 7 | 20 + 11 = 31 (42%) |
| duplicate / noise | 4 / 9 | 6 / 7 | 11 / 5 | 21 / 21 |
| Handled | 44 | 30 | 47 | 121 |
| genuine / link-correct | 23 / 11 | 25 / 0 | 32 / 4 | 80 / 15 |
| coincidence / link-wrong only | 2 / 8 | 3 / 2 | 0 / 11 | 5 / 21 |
| Link pairs correct / wrong | 15 / 25 | 3 / 8 | 4 / 20 | 22 / 53 |
| Prediction, judged | 36/53 (68%) | 25/47 (53%) | 39/59 (66%) | 100/159 (63%) |
| Prediction, tool | 44 (83%) | 34 (72%) | 46 (78%) | 124 (78%) |
| Unpredicted (a) / (b) | 13 / 4 | 4 / 18 | 7 / 13 | 24 / 35 |

**Real share of open: 31 of 73 (42%); 20 (27%) without the matcher misses.** Of what the tool calls handled, 26 of 121 (21%) is not answered.

**By layer** (194 keys): L1 4 real / 12 not (25%); L2 27 / 18 (60%); L3 60 / 29 (67%); L4 35 / 9 (80%).
- Best: L3 by yield (60 real keys, most matched by a transition or `start` with nothing declared for them); L4 by precision, but 22 of its 35 real keys are handled conditions the modeller declared with the extension in mind, and its open keys are 13 real of 22.
- Worst: L1. Its only candidates are `backout@` (4 real of 16). L2 looks like the big step in the tool's numbers (unpredicted falls 34 → 14, 112 → 54, 120 → 51) but that fall is position links, and 53 of 75 judged link pairs are wrong.
- By kind: `condition` 35/44 real, `object` 57/83, `input` 10/13, `external` 14/28, `backout` 4/16.

### Generator bugs confirmed

1. **Self-loops are asked as states.** The spec says a transition with `from` = `to` asks nothing. 11 keys in the three products: `object:session:running` (uc-enforce-01, uc-park-02, uc-park-03), `object:loan:active` (uc-desk-01, -02, -03, uc-loans-01), `object:eloan:active` (uc-ebook-02), `object:card:ordered` (uc-cards-02), `object:payment:scheduled` (uc-pay-03, uc-pay-04). Of the 6 judged: 2 noise, 3 coincidence, 1 useful (uc-pay-03 `edit`). It also suppresses the right key: uc-desk-03 `reverse:loan:returned>active` is never made because `object:loan:active` "is already asked".
2. **`backout@` on steps nobody can back out of.** 12 keys on steps whose actor is not a persona (uc-enforce-01 `backout@lookup`, `backout@result`; uc-pay-01 `backout@charge`; uc-holds-02 `backout@notify`; uc-pay-03 `backout@due`; uc-cards-03 `backout@outcome`; also uc-holds-03 `@thaw`, uc-loans-01 `@remind`, uc-access-03 `@ask`, `@pass`, uc-deposit-01 `@clear`, uc-fraud-01 `@alert`), plus every persona step on an external screen (`backout@next`, `backout@scan`; `backout@see` twice, each a duplicate of the `silent:` key at the same step).
3. **Position links attach every unmatched extension at a step to every step key there.** uc-park-04 `send`: 20 pairs, 6 right. uc-pay-03 `short-on-day` closes four keys and answers none. A wrong link also hides a real open question (uc-pay-06 `backout@review`, uc-park-04 `external:carrier@send`, uc-desk-03 `external:notifier@shelve`).
4. **Confirm-screen look-ahead matches the main path's own transition.** uc-park-03 `object:session:ended` "already ended" ← `no-refund`, `too-small`. Same shape without the look-ahead: uc-desk-03 `object:loan:returned` ← `late`; uc-desk-01 `object:loan:active` ← `own-hold`.
5. **Only the last transition of the first step is read**, so a state passed through is missed (uc-joint-01 `below` → `object:payment:processing`), and nothing after the first step is read (uc-pay-03 `short-on-day` → `object:payment:failed`).
6. **A condition value assumed in `start.conditions` still asks the other value**: uc-joint-01 `condition:account-type=sole`.
7. **"Already there" for the main path's first transition** is asked for objects that cannot be in that state at the start: uc-park-03 `object:payment:refunded`, uc-holds-02 `object:hold:collected`; and "there is none" for objects the use case cannot run without: `object:session:none` (uc-park-02, uc-park-03), `object:payment:none` (uc-park-03).

### Top changes for revision 7

Counts are from the judged use cases unless marked "all" (whole products, by script).

1. **Make position links typed and single.** Link an extension to one key, chosen by who acts first in it: the system or the outside actor answering → `external:`; a refusal on the same screen → `input:`; the persona leaving → `backout`; a timer → `silent:`. Never link an extension that has `start`, a transition or `continues`. Show the rest as suggestions and do not count them as handled or predicted. Fixes 53 wrong pairs, 21 falsely handled keys and 20 falsely predicted extensions (all: 117 linked extensions, 198 pairs, 51 extensions linked to more than one key).
2. **Widen the matcher** (11 real† keys, 4 unpredicted extensions): read every transition of the first step, and later steps when the first matches nothing (`below`, `short-on-day`; all: 2); let `continues` into a use case answer the `after:`/`object:` key whose transition that use case's main path takes (`wrong`, `cancel`, `stop`; all: 21 unmatched extensions end in `continues`); let an extension at a `silent:` step whose first step is a timer or system step answer the `silent:` key (`no-answer`); a mode-`alter` extension should be asked for `answers` by `validate` (`scheduled`).
3. **Ask "it already exists / done twice" for an object the path creates** (`object:<o>:<end state>` at the creating step). Predicts 4 extensions (`already` ×3, `duplicate`); all: 11 extensions have a `start` state no key asks for, 5 of them unpredicted.
4. **Stop the self-loop keys and ask the edit instead.** Drop `from = to` from "already moved", "other ways out" and "while held" (removes 11 keys, all); add `edit:<o>:<s>` once per use case when an actor self-loop exists on a state the path holds or ends in. Predicts `more`, `more-time`, `edit`, and frees `reverse:` for `by-mistake` (4 extensions).
5. **`backout` only for a persona's step, and not on an external notification screen when `silent:` is asked there.** Removes 12 keys (all) plus 4 judged persona-on-external keys; 10 of the 16 judged `backout` keys.
6. **Close product-level repeats by default.** When the transition behind an `after:` or timer "while held" key is on the main path of another use case, set it to "elsewhere (suggested)"; ask a shared sending/paying tail once (sub-function). Fixes about 12 of the 21 duplicates (`after:session:ended`, `after:payment:refunded`, `after:loan:returned`, `after:hold:collected`, `object:loan:overdue`, `object:session:expired`, `object:payment:returned|queued` in uc-joint-01 and uc-pay-03).
7. **A key for `include` steps**: `include:<uc>@<step>` "it fails, is abandoned, or is not needed". Predicts `pay-fails`, `small` (all: 6 of the 9 extensions at include steps are unpredicted).
8. **Quantities and scans are inputs.** Guide: a picked duration or amount with a limit, and a scan, go in `inputs`. Predicts `over-max`, `at-max`, `capped`, `wont-scan`; with the quota condition from the guide's list declared, `loan-limit` (5).
9. **Timer transitions of a `mode` object get a second key** (`during:<o>:<s>`: it changes while the thing the use case made is still running), apart from "already in that state". Predicts `into-free` ×2, `into-no-parking` (3).
10. **Drop impossible start states**: no "there is none" / "already there" for an object the trigger presupposes, and no other value of a condition fixed in `start.conditions`. Removes 7 noise keys. Narrow object-scoped conditions to use cases that create or change the object as the persona the condition is about: removes the 5 judged noise conditions (uc-desk-03 ×3, uc-holds-02, uc-joint-01).
11. Smaller: candidates for nested extensions' end states (`cancel-queued`; all: 13 of 16 nested extensions unpredicted); follow timer chains in "already moved" (`found-after-lost`); a path that opens with a timer's prompt asks "they come without it" (`early`).

What stays with the interview: 35 of the 59 unpredicted extensions (domain rules such as `too-small` in two products, `other-branch`, `proxy`, `merchant-first`, and "what else would they do here": `search`, `statement`, `pay-one`, `recurring`).

---

## Comparison with the modellers' notes (read after everything above was written)

**Where we agree**

- Position links are the main fault. Parking: "about half the links are wrong". Library: "about 20 of the 30 position links are coincidence, so the honest figure is about 80 of 135 (59%)"; I get 53% on four use cases. Bank: "28 of 72 L2 closures false". My pair count (53 wrong of 75) is harsher because it counts every (extension, key) pair.
- The matcher misses I marked real† are the ones the bank modeller lists: `silent:dev@see`, `backout@see`, `backout@approve` (uc-joint-01), `below` (chained transition), `short-on-day` (second step), `cancel` and `later` (`continues`). Parking names the confirm-screen look-ahead on uc-park-03 `object:session:ended`, as I did.
- Same bugs: self-loops asked (all three; bank adds that it suppressed every `reverse:` key in the model), `backout@` on timer, system and external steps (all three), "already exists" not asked for a created object (parking 5), nothing asked at an `include` step (parking 6), the assumed condition value flipped (bank), "screen only" counted inside unpredicted (all three).
- Same duplicates: lifecycle keys that belong to another use case (library: "eight `elsewhere` decisions"; parking: three "that taught nothing"; bank: uc-joint-01 `held|queued|returned` "real, elsewhere in uc-pay-06").
- Layers: all three found nothing at L1 and would stop at L2 plus chosen objects. L3 gave each modeller their best finds. That matches L1 worst, L3 best by yield.

**Where we differ**

| Key | Modeller | Mine | Comment |
|---|---|---|---|
| uc-park-03 `object:payment:none` | real, "the best find of the test" (a session paid on the phone bill has no card payment to refund) | noise | The question is real; the key as asked is not, since uc-park-04 `charge` does create a payment. It was a prompt, not a prediction. Counting it real makes parking 9 + 4. |
| uc-park-01, uc-park-04 `condition:other-device` | noise | real† (`already`) | Either way nothing new. |
| uc-park-04 `object:session:expired`, uc-park-02 `object:session:ended` | noise ("the normal end") | real, real (weak) | I may be generous. |
| uc-desk-03 `condition:notifications-off`, uc-holds-02 `condition:card-expired` | noise (one product rule each: `r-notify`, `r-expired`) | real | By the modeller's count the library sample has 0 real open of 15. |
| `condition:notifications-off` in uc-joint-01, uc-pay-03, uc-cards-03 | noise (closed by `r-notify`) | real | Real once per product, then a repeat; my label overstates it. |
| uc-pay-03, uc-pay-06 `condition:other-session`; uc-pay-03 `condition:first-run`, `object:payee:deleted`; uc-cards-03 `external:cards-proc@review` | noise | real (weak), real, real† | I stand by `object:payee:deleted` in uc-pay-03 (the payment outlives the payee). |
| Links `lost-card` → `external:catalogue`, `not-ours` → same | defensible; not | wrong; correct | A wash. |

If every disagreement goes the modellers' way, real + real† is 7 (parking), 0 (library), 9 (bank): **16 of 73 (22%)** against my 31 (42%). Most of the gap is conditions that the modeller answered with one product rule and then called noise per use case; the earlier judge report counted such keys as "real (rule)". The honest range is 22–42%, and the L4 line of my layer tables is the least firm: by the modellers' reading about 3 of the 22 open L4 keys are real, not 13.

**What the modellers saw that a judge of one snapshot cannot**

- Links are unstable across layers: an extension linked at L2 loses the link at L3 when its first step gains an object key, and answered questions reopen (uc-park-02 `silent:driver@open`, uc-joint-01 `silent:dev@see`). This is where most of the real† keys come from. Linked counts fall 35 → 22 → 20, 53 → 36 → 30, 114 → 73 → 67 with nothing confirmed.
- A broad condition is closed for the whole product by one extension `on` it (parking `no-signal`, library uc-find-01 `offline`). I counted `no-signal` as predicted and did not flag the false closure. Add it to the revision 7 list: a product condition question needs a rule, a product-wide extension or a decision.
- The real gains per layer, which the snapshots hide because 89–92% of extensions were written at L0: parking L2 1, L3 5 questions, L4 2; library L1 1, L2 2, L3 2–4, L4 3; bank L1 1, L2 9, L3 11, L4 7 extensions + 3 rules. Bank is the only product where L2 paid, and its best question (`external:fraud-engine@flag`) is in a use case I did not sample.
- Bugs I can confirm in the code but did not find from the output: position links attach to keys that are already answered, not only open ones (`status()` filters by anchor only); product condition questions let a rule beat an extension (`cond_questions` tests `ruled` first); a creation inside an `include` is not counted, so the includer is asked "already exists" (uc-holds-02 `object:loan:active`; 9 keys in uc-pay-01, -02, -05); `askOnce` is once per use case, not per product (`external:messaging` in 7 use cases).
- Limits, counters and time windows have no place in the model (parking: 6 of its 9 unpredicted; library: all five limit extensions). I put these under change 8 as inputs; the modellers' point is stronger: it needs an attribute on the object, not a guide note.
