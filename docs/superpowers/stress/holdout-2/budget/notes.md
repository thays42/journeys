# Budget app holdout: notes

Model: `budget/.journeys` (final, triaged). Snapshots: `budget/L0` to `budget/L4`. Build scripts, one per pass: `budget/build/l0.py` to `l4.py`, then `t1.py` and `t2.py` (triage).
11 use cases. Numbers below are from `derive5.py --raw --verbose` on each snapshot. "Words" is the size of that pass's build script, so it includes a little code.

## Per pass

| Pass | Words | Candidates | Open | Handled | Unpredicted / extensions | Unreached | Uncaused | Ref errors |
|---|---|---|---|---|---|---|---|---|
| L0 sketch | 3100 | 0 | 0 | 0 | 82 / 82 | 0 | 0 | 0 |
| L1 screens | +720 | 9, plus 53 screen questions | 9 + 4 | 0 + 49 | 37 / 85 | 4 | 0 | 0 |
| L2 people | +560 | 48, plus 53 | 48 + 3 | 0 + 50 | 40 / 88 | 3 | 0 | 0 |
| L3 objects | +1050 | 124, plus 43 | 91 + 2 | 33 + 41 | 23 / 91 | 3 | 17 | 0 (4 walk warnings) |
| L4 conditions | +610 | 184, plus 32 | 126 + 1 | 58 + 31 | 23 / 93 | 3 | 17 | 0 (4 warnings) |
| Triaged, not raw | +990 | 185, plus 32 | 4 + 0 | 93 + 31 | 14 / 101 | 1 | 9 | 0 (0 warnings) |

Triaged status: handled 93, rule 60, elsewhere 8, not-applicable 20, open 4 (all four kept open on purpose).
Screen questions fall from 53 to 32 because binding a state with `when` turns it into an object or condition key.

### Real questions each pass found that I had not thought of

- **L0.** None from the script; it has nothing to ask. All 82 extensions came from the brief and my head.
- **L1.** None from the script. 49 of 53 screen questions were "handled" because I made each state from an extension I had already written, so the check is circular. The 4 open ones were states I had added myself. The 9 `backout` keys were known or noise. Writing screens (not the output) gave 3 new extensions: bank returns no usable account, invitee opens an expired link, empty Bills.
- **L2.** Two or three from 39 new candidates: the import fails part way after linking (`external:aggregator@import`); the removed member never gets the email (`external:email@told`); sign-up field validation. Writing actors gave 3 more: categoriser has no guess, invite email bounces, push is off for a reconnect notice.
- **L3.** The most. From candidates: no way for a member to unlink one account (`object:account:none`); settling while a split is disputed (`object:split:disputed`); a split removed while a settlement waits (`object:split:none`); an expired connection on a private account (`object:account:private`); a pending transaction tipping a budget (`object:transaction:pending`). From uncaused: restore a hidden duplicate, undo a transfer mark, answer a dispute, pay again after "not received", resend an expired invite, hand over admin. From walk warnings: two real authoring bugs (`bounced` and `partial` replaced a step and silently skipped its transition). Writing the objects gave 3 more: a pending hold that never posts, consent revoked early, a late bill payment.
- **L4.** Two from 49 condition candidates: both members record the same settlement at once (`condition:changed-elsewhere` in settle up); two members add the same bill. Walking the checklist gave 3 more: a refund at a different exchange rate, paying back in local currency, and "read-only offline is wrong for cash expenses abroad" (kept as an `open` decision).

## Which layer paid most and least

- **Most: L3 objects.** About 11 real new questions, 2 bugs caught, and 17 uncaused transitions that showed which behaviour lived only in prose. It also cost the most to write and made the most noise (76 new candidates, 58 open).
- **Least: L1 screens**, as derived output. Zero unthought questions. It was cheap, and the act of naming states did prompt extensions. L2 is close: 39 new candidates for 2 or 3 real ones, and none closes without hand labelling.
- L0 carried most of the value for this product: 82 of the final 101 extensions were written there.

## Did a layer flood me? Would "new questions arrive together" help?

- Yes, three times. L2 added 39 (all open). L3 added 76. L4 added 60.
- L4: "together" helps a lot. One condition lands in up to 11 use cases (`offline`), and one rule closes them. One Inbox item per condition is the right shape.
- L3: it helps if grouped per object, not per change. `transaction` alone added about 20 candidates in 5 use cases, and one rule (`r-after-import`) closed most. If they came as 20 rows I would have decided them one by one.
- L2: it helps least. The 39 are different kinds at different steps and each needs an `answers` label on one extension. What would help is the tool proposing which existing extension answers each key (18 of the 39 already had one).
- Grouping hides the noise share. About a third of final candidates were noise (below). A group of 14 that is 10 noise still costs reading.

## Forks the spec left open

| Fork | My choice | Did the guide decide it? |
|---|---|---|
| A bank connection: `mode` object or ordinary object | `mode: true` | Yes ("session, connection"). Doubtful here: the connection lifecycle is the subject of a use case, and `mode` drops the actor questions (reconnect after revoke, unlink). |
| An object state that matters in use cases that do not hold the object (private account, expired connection) | A condition that repeats the object state (`private-account`, `out-of-date`) | No. The other way is `start.objects` in every use case, which also asks every other state of that object. |
| Foreign currency: an attribute of one transaction | Condition with `values` | No. It is not a world fact, not a user pick, not a state with a cause. |
| A thing with several independent state dimensions (pending/posted, visible/hidden, guessed/confirmed) | Two objects, `transaction` and `category` | No. |
| Budget: the setting, or where spending stands (under/close/over) | Status states with `derived` transitions | Partly (object state rule fits). |
| An OS notification: a screen, a `views` entry, or only `uses: push` | An external screen "Notification" | No. This choice made 5 noise `backout` keys. |
| A system event as a step (consent expires, a payment imports) | A step by `aggregator` or `system` that takes a transition declared `timer`/`external` | Partly ("A wait"). Spec does not say whether a step may take a timer transition. |
| A screen that exists on phone and web | One surface per screen; no surface on Sign in | No. |
| The invitee: a third persona or an instance (`dan#new`) | Persona `noor` | Partly. |
| A member leaving by choice: extension or own use case | Extension `self` | Yes: other persona, own goal, so own use case. I wrote it at L0, where there are no personas to make me notice. |
| Import, used by four use cases | Repeated steps | Yes: a sub-function. I only saw the cost at L3, when the import steps spawned object questions in every use case. Restructuring that late is expensive, so I used a rule. |
| Categoriser asked in every importing use case | Rule `r-guess` | Partly. `askOnce` is per use case, not across use cases. |
| A refund: its own transaction or a state of the original | State `refunded` on `transaction#original` | No. |
| Recurring bill: one object or one per due date | Instance `bill#next` | No. |
| Marking an extension as the answer to `backout`, `reverse`, `after` | `answers` | No. The spec allows `answers` for six kinds and these are not among them, and a first step cannot show them. |
| "Answered in another use case" for a whole family | A rule (`r-after-import`) | No. `elsewhere` exists only per key per use case. |
| Hand over admin: new use case or nested extension | Nested extension `hand-over` | By the guide it is an extension (same actor, same goal). It still feels like a use case. |
| Extension tied to a condition value: `on`, a bound screen state, or `start.conditions` | Mixed | Partly ("use `on` for a condition"). |

## Noise candidates and their source row

About 60 of 185.

- **Backs out, external screen**: 5. `backout@notify`, `@remind`, `@alert`, `@open` twice. Source: "Notification" marked external.
- **Backs out, optional step with no consequence**: 3 (`always`, `alert`, `link`).
- **While held (actor, other party) and Afterwards**, on objects an import creates: 11. `object:transaction:hidden/excluded/refunded`, `object:category:confirmed`, `after:transaction:*`, `after:category:confirmed` in accounts-01, accounts-02, budget-02.
- **agent:** repeated in each importing use case: 3.
- **Not yet** on a derived transition that is part of a cycle: 2. "budget may still be close, not under"; "split may still be settled, not open". Neither sentence means anything.
- **Other ways out / While held with from equal to to**: 3 (`object:budget:under` twice, `object:split:open`). Spec says these ask nothing; the script asks.
- **Other ways out / Already moved** on objects a cascade step touches: 10. Removing a member unlinks the account, so it asks connection expired/revoked and account private/closed; also `account:closed/none` in accounts-03, `account:none` in accounts-02, `transaction:hidden/excluded` in split-01, `member:gone`.
- **condition: via `concerns: object:`**: 11. currency, private-account and changed-elsewhere asked in the two linking use cases because an import "changes" the object; no-data asked wherever Balances or Budgets is shown.
- **extension:signed-out** counted as a candidate in all 11 use cases (script only).
- **external:** on a step whose actor is the outside system being the event (`external:aggregator@expire`): 1.
- **input:** name and password at sign-up: 2.

## Unpredicted extensions (14 in the final model)

(a) A rule could predict it:
- `uc-accounts-02 early`: a reminder before a timer transition fires.
- `uc-accounts-02 dupes`: a creation (`none → posted`) of something that already exists.
- `uc-tx-01 none`: a list screen with nothing in it.
- `uc-split-01 cash`: an object in `start.objects` that does not exist yet.
- `uc-split-01 resolve`, `uc-split-02 pay-again`, `uc-tx-01 restore`: nested extensions that take a transition out of the state their parent ends in. Candidates come from the main scenario only, so a nested extension can never be predicted. An extension that clears an uncaused transition should count.
- `uc-accounts-01 no-bank`: a pick from a list where the wanted item is missing.

(b) Interview only:
- `uc-bills-01 suggest` (the app proposes bills).
- `uc-budget-02 storm` (many imports at once).
- `uc-accounts-03 budgets` (knock-on to another object's totals).
- `uc-accounts-03 admin` (the admin has no override).
- `uc-household-02 joint` (a joint account another member holds).
- `uc-household-02 back` (invited back later).

## What the model could not express

- **Who sees what.** Privacy is the heart of this product. There is no per-persona visibility on an object or a screen. It is a prose rule (`r-private`) and a few `views`.
- **Amounts.** Pending against posted amount, part refunds, part payments, shares that must add up, 80% and 100% thresholds. States only; no quantities.
- **Independent state dimensions** on one object.
- **Cascades.** A member goes, so accounts unlink, bills lose their payer, budget totals drop. `derived` transitions are declared but the walk never fires them, so I wrote the cascade by hand on one step.
- **Counts.** Two to four members, exactly one admin, at most four, a batch of transactions, a ring of debts. Invariants are prose.
- **Two people acting at the same moment**, except as a condition.
- **One screen on two surfaces.**
- **Use cases that start with a system event** and no persona. `silent:` is not derived when nobody acted before, so "nobody opens the alert" and "nobody pays the bill" are never asked.
- **Anything after an extension.** Questions come from the main scenario only, so the life of a dispute or a rejected settlement is invisible.

## Where derive5.py and the spec disagree

1. `from` equal to `to`: spec says it asks nothing. The script raises it under Other ways out and While held (`derive5.py` lines 302–311, 320–331).
2. Product-wide extensions: spec says they are not candidates. The script adds `extension:<id>` as a handled candidate per use case (line 461), which adds 11 to "handled".
3. Nested extensions: spec says the scenario includes the parent's path. The script does not apply the parent's `start` (lines 187–192); I had to repeat it.
4. `start.conditions` on an extension given as values (`{"currency": "foreign"}`): the script reads the key only and builds `condition:currency` (line 519).
5. `answers`: spec limits it to six kinds. The script takes any key. Without that, `backout`, `reverse` and `after` keys cannot be closed by an extension that starts on the same screen.
6. `decides` as a list and `appliesTo.notUseCases`: the script accepts both; the spec shows one key or pattern.
7. Layers: the script marks every use case as having the conditions layer once the project has any condition (line 668); spec says layers are read from what the use case contains.
8. Unreached ignores decisions: `Household:alone` is decided not-applicable and still listed. The spec does not say which is right.
9. Inside the spec: a screen question is handled when any step of any scenario shows the state; a bound key is handled only when the extension's first step ends on it. The `first` extension (empty Bills, then moves on) answered the first and not the second.
10. The script's header and usage still say `derive3.py` and revision 3.
