# Judge report: question generator (derive5.py, spec revision 5)

Judged on the L4 snapshots with `--raw` (decisions and rules ignored, so "open" means "asked and no extension matched").
All classifications below were written before reading the modellers' notes; the last section compares.

Labels:

- **real**: a branch an owner would have to decide here. "real (rule)" = the modeller's own rule closes it in the non-raw run. "real†" = an extension in the same use case already answers it and the matcher did not link them.
- **duplicate**: the same branch is asked by another key in this use case, or the same product-level answer is asked again per use case.
- **noise**: not a sensible question here.
- Handled: **genuine** (the extension answers that question), **coincidence** (the key matched but the extension answers something else), **definition** (a product-wide extension counted as a candidate and as handled; not a question).
- Prediction rate = extensions with at least one genuine handled candidate key ÷ extensions. Extensions matched only by a screen state the modeller declared for them, or only by a coincidence, do not count.

Use cases judged: habit, all 6. Budget: uc-accounts-02 (most open, 22), uc-accounts-03 (fewest, 4), uc-split-02 (10) and uc-tx-01 (5) between. Learning: uc-enrol-02 (most, 11), uc-sub-02 (fewest, 1), uc-live-01 (10) and uc-grade-01 (6) between.

---

## Habit (6 use cases, 60 extensions)

| Measure | Count |
|---|---|
| Open candidates | 28: real 8, duplicate 12, noise 8 |
| Open screen questions | 1: real 1 |
| Handled candidates | 50: genuine 49 (4 of them second keys for a branch already counted), coincidence 1 |
| Extensions with a genuine key | 42 of 60 (70%); tool reports 47 (78%). 5 of the 42 only through a variant the modeller declared |
| Matched only by coincidence | 2 (no-widget, both-devices) |
| Matched only by a declared screen state | 3 (same-name, all-done, several) |
| Unpredicted | 13: (a) 6, (b) 7 |

Per layer (candidates of the L4 snapshot by the layer where the key first appeared):

| Layer | Real | Not real | Notes |
|---|---|---|---|
| L1 | 1 | 0 | plus 17 screen questions, 2 open (both real); unpredicted 47 → 38 |
| L2 | 13 | 2 | unpredicted 38 → 31 |
| L3 | 28 | 16 | unpredicted 31 → 17 |
| L4 | 15 | 3 | unpredicted 17 → 13; 9 screen questions fold into bound keys |

### Open candidates

uc-habits-01 Create a habit
- `after:habit:archived`: duplicate. Archiving is uc-habits-04; nothing about it is specific to creating.
- `after:habit:deleted`: duplicate. Same.
- `condition:changed-elsewhere`: noise. The habit does not exist yet, so no other device can have changed it; in scope only because creation "changes" the object.

uc-habits-02 Check off from the widget
- `object:habit:active`: noise. "Habit may be active, not active": the self-loop `active → active` asked as a state. Generator bug; the spec says such a transition asks nothing.
- `object:habit:deleted`: duplicate. Same branch as `object:habit:archived` (handled by archived-elsewhere): the habit is gone on refresh.
- `backout@see`: noise. The optional last step; skipping it is the normal end.
- `object:day:skipped`: real. Can a day be skipped from the widget, or only in the app? Nothing says.

uc-habits-03 Skip a day
- `object:habit:active`: noise. Same bug.
- `object:habit:archived`: duplicate. Same "gone on the other device" answer as uc-habits-02.
- `object:habit:deleted`: duplicate. Same.
- `after:day:pending`: duplicate of the `reverse:` key below.
- `reverse:day:skipped>pending`: real. Undo a skip without ticking, and get the skip back; the written `unskip` goes to ticked. Also the uncaused transition `day:skipped>pending`.
- `condition:first-run`: noise. With no habits there is nothing to skip.
- `condition:zone-changed`: duplicate. Same "today is where I am now" answer as uc-habits-02 travel.
- `variant:schedule:weekdays`: noise. On a due day a weekdays habit skips exactly like a daily one.

uc-habits-04 Edit or archive
- `object:habit:deleted`: duplicate of "deleted on the other device" (written in uc-sync-01). The real branch here, deleting from the form, is written and went unmatched (see unpredicted).

uc-remind-01 Reminder
- `after:day:pending`: duplicate of the `reverse:` key.
- `reverse:day:ticked>pending`: duplicate. Undo of a tick is written in uc-habits-02; nothing differs here.
- `object:habit:active`: noise. Same bug.
- `object:habit:deleted`: duplicate of `object:habit:archived` (handled): no notification.

uc-sync-01 Use the tablet as well
- `backout@signin`: real (minor). Not signing in on the tablet: local-only use.
- `object:habit:active`: noise. Same bug.
- `object:habit:archived`: real. A tick on the tablet for a habit archived on the phone meanwhile; the deleted case is written, this one is not.
- `after:day:pending`: duplicate of the `reverse:` key.
- `reverse:day:ticked>pending`: real. Undo on one device against the written merge rule "a tick beats no tick".
- `object:day:missed`: real. A tick made on time that syncs after midnight: ticked or missed?
- `object:day:skipped`: real†. Answered inside `conflict` ("a tick beats a skip"), not linked.
- `condition:first-run`: real (minor). Sign-in finds no habits; the unpredicted `no-account` is the neighbour.

Screen: `screen:Today:all-done`: real. Unreached; only the widget's all-done is shown.

### Handled candidates

- uc-habits-01: `input:name@name` genuine (no-name). `backout@remind` genuine (no-reminder). `object:reminder:off` genuine, second key for no-reminder. `external:notifier@remind` genuine, second key for notif-off. `condition:notifications-off` genuine. `condition:first-run` genuine. `variant:schedule:weekdays`, `variant:schedule:times-a-week` genuine, declared.
- uc-habits-02: `external:widget-host@look` genuine. `object:habit:archived` genuine. `object:streak:broken` genuine. `object:day:missed` genuine. `reverse:day:ticked>pending` genuine (undo); `after:day:pending` genuine, second key. `object:day:ticked` genuine through other-device only; the matches with weekly-target, travel, no-widget and lost-day are coincidences (their first step takes the main path's own transition). `condition:changed-elsewhere`, `condition:first-run`, `condition:zone-changed` genuine. Two variant keys genuine, declared.
- uc-habits-03: `object:skips:none-left`, `object:streak:broken`, `object:day:missed` genuine. `object:day:skipped` genuine through double-skip (skip-past is a coincidence). `object:day:ticked` genuine (already-done, unskip). `condition:changed-elsewhere` genuine. `variant:schedule:times-a-week` genuine, declared.
- uc-habits-04: `object:habit:archived` genuine (restore). `object:reminder:off` **coincidence**: restore starts with the reminder off because the habit is archived; nobody answered "the reminder is off when editing". `condition:changed-elsewhere` genuine.
- uc-remind-01: `object:day:missed`, `object:day:skipped`, `silent:pat@done`, `external:notifier@fire`, `object:habit:archived`, `object:reminder:off`, three conditions: genuine. `object:day:ticked` genuine through already-ticked; both-devices and late-done match by coincidence.
- uc-sync-01: two `input:` keys, `object:habit:deleted`, `object:sync:failed`, `object:sync:pending`, four conditions: genuine. `object:day:ticked` genuine through conflict; offline and signed-out match by coincidence.

### Unpredicted extensions (13)

- uc-habits-01 not-today: (b).
- uc-habits-01 cancel: (a) **abandon**: a main scenario with input steps before its first committing transition asks "leaves midway".
- uc-habits-01 long-name: (a) **link**: `input:name@name` is asked at that step; an extension at a step with `inputs` should be offered that key, and one key should take several extensions.
- uc-habits-04 archive: (a) **look through a gate**: the first step ends on a `kind: confirm` screen and the transition is in the second step.
- uc-habits-04 delete: (a) same; `object:habit:deleted` is asked and stays open beside it.
- uc-habits-04 reminder-only: (b).
- uc-habits-04 streak-changes: (b).
- uc-habits-04 cancel: (a) abandon.
- uc-remind-01 open-app: (b).
- uc-remind-01 not-due: (a) **product-level variant**: it lists `variant:schedule:weekdays`, which this use case does not declare; a variant that belongs to an object (the habit's schedule) should be asked wherever the object is held.
- uc-remind-01 snooze: (b).
- uc-sync-01 no-account: (b).
- uc-sync-01 tablet-has-data: (b).

Also effectively unpredicted: uc-habits-02 no-widget and uc-remind-01 both-devices (coincidence only). Both (b).

### Real branches nobody wrote and nothing asked

1. The device clock is changed by hand, or daylight saving shifts it (the zone condition covers travel only).
2. The app is reinstalled or the phone replaced with no account: everything is lost, or restored from a backup.
3. Signing out on purpose, or deleting the account: what stays on the device.
4. Ticking or skipping a day before the habit was created, or a future day, on the calendar.
5. Times-a-week habits: which day starts the week, and a tick beyond the target.

### Noise by candidate-table row (asked / duplicate / noise / coincidence)

| Row | Asked | Dup | Noise | Coinc. |
|---|---|---|---|---|
| Already moved | 19 | 5 | 4 | 1 |
| After | 6 | 5 | 0 | 0 |
| Condition | 18 | 1 | 2 | 0 |
| Reverse | 4 | 1 | 0 | 0 |
| Backout | 3 | 0 | 1 | 0 |
| Variant | 6 | 0 | 1 | 0 |
| Other ways out 10, already there 5, external 3, input 3, silent 1 | 22 | 0 | 0 | 0 |

---

## Budget (4 of 11 use cases, 36 of 93 extensions)

| Measure | Count |
|---|---|
| Open candidates | 41: real 20, duplicate 13, noise 8 |
| of the 20 real | 9 closed by the modeller's rules; 9 already answered by an unlinked extension (†) |
| Open screen questions on these screens | 0 |
| Handled candidates | 24: genuine 18, coincidence 2, definition 4 |
| Extensions with a genuine key | 18 of 36 (50%); tool reports 27 (75%) |
| Matched only by coincidence | 3 (refused, imported, new-split) |
| Matched only by a declared screen state | 6 (gap, splits, bills, partial, two-cats, refund-rate) |
| Unpredicted, whole product | 23: (a) 17, (b) 6 |

| Layer | Real | Not real | Notes |
|---|---|---|---|
| L1 | 2 | 2 | plus 17 screen questions, 1 open (real); unpredicted 30 → 15 |
| L2 | 8 | 4 | unpredicted 15 → 17 (two extensions added, none matched) |
| L3 | 16 | 11 | unpredicted 17 → 9 |
| L4 | 12 | 10 | unpredicted 9 → 9 |

### Open candidates

uc-accounts-02 Renew an expired bank connection (22)
- `after:category:confirmed`: duplicate. That is uc-tx-01's main scenario.
- `after:transaction:excluded`: duplicate. uc-tx-01 transfer.
- `after:transaction:hidden`: duplicate. uc-tx-01 dup.
- `agent:categoriser@backfill`: real (rule r-guess).
- `external:aggregator@backfill`: real (rule r-aggregator); `gap` answers part of it, unlinked.
- `object:category:uncategorised`: duplicate of `agent:categoriser@backfill` (no guess).
- `object:transaction:pending`: real (rule r-pending).
- `object:transaction:refunded`: noise. A refund arriving later is not a branch of renewing a connection.
- `backout@consent`: real†. `refused` ("or the member says no") answers it; not linked.
- `external:aggregator@consent`: duplicate of `external:bank@consent`: one step, one failure.
- `external:bank@consent`: real†. `refused` ("the bank sign-in fails").
- `condition:offline`: real (rule r-offline).
- `external:aggregator@expire`: duplicate. Third question about the same actor in one use case.
- `object:account:none`: noise. No account, no connection to renew.
- `object:account:private`: noise. Privacy does not change the renewal.
- `backout@notify`: noise. A system push step on an external screen; nobody backs out of it.
- `external:push@notify`: duplicate of `condition:notifications-off` (handled by no-push).
- `backout@open`: duplicate of `silent:dan@open`.
- `silent:dan@open`: real†. `ignored` answers it; not linked.
- `condition:changed-elsewhere`: noise. In scope because the import "changes" category.
- `condition:currency=foreign`: duplicate. Product-level answer; nothing specific to renewal.
- `condition:private-account`: duplicate. Same.

uc-accounts-03 Keep an account private (4)
- `backout@confirm`: real†. `back-out` is written and unlinked.
- `object:account:closed`: noise. An external final state unrelated to this goal.
- `object:account:none`: real. Unlinking instead of making private is the obvious alternative; no use case covers it.
- `condition:offline`: real (rule).

uc-split-02 Settle up (10)
- `object:split:disputed`: real. Dan disputes a split instead of confirming.
- `object:split:none`: real (minor). A split is removed while the settlement waits.
- `silent:dan@confirm`: real†. `no-confirm` is written and unlinked.
- `condition:offline`: real (rule).
- `external:push@pay`: real (rule r-push).
- `input:amount@pay`: real. `partial` answers "less"; more than owed, or zero, is not answered.
- `condition:changed-elsewhere`: real. Both members record the payment at once; the rule "last save wins" is wrong for a settlement.
- `condition:no-data`: duplicate of `object:split:settled` (nothing).
- `condition:notifications-off`: duplicate of `external:push@pay`.
- `condition:private-account`: noise for settling up.

uc-tx-01 Review new transactions (5)
- `backout@always`: noise. Skipping an optional tick changes nothing.
- `object:category:confirmed`: duplicate of `condition:changed-elsewhere` (both).
- `agent:categoriser@open`: real†. `no-guess` is written and unlinked.
- `condition:offline`: real (rule).
- `condition:no-data`: real (minor). Nothing linked yet is not the same as "nothing new" (none).

### Handled candidates

- uc-accounts-02: `extension:signed-out` definition. `object:account:closed` genuine. `object:connection:revoked` genuine. `condition:notifications-off` genuine. `object:connection:expired` **coincidence**: "already expired" is the main path itself; refused and no-push merely end on the bound screen state.
- uc-accounts-03: `extension:signed-out` definition. `object:account:private`, `reverse:account:private>shared`, `after:account:shared`: genuine, three keys for one extension (share).
- uc-split-02: `extension:signed-out` definition. `object:settlement:rejected` genuine. `object:settlement:confirmed` genuine through owed-marks (imported is a coincidence). `object:split:settled` genuine through nothing (owed-marks and imported are coincidences). `object:split:open` **coincidence**: a self-loop asked as a way out, matched by a new instance being created. Two condition values genuine, declared.
- uc-tx-01: `extension:signed-out` definition. Four `object:transaction:*` keys and three conditions genuine.

### Unpredicted extensions, whole product (23)

- uc-accounts-01 no-bank: (a) **start-of-step screen state**: the first step shows `Bank list:no-results` and has `ends`, so only the end screen is read.
- uc-accounts-01 cancel: (a) link: `backout@consent` open at that step.
- uc-accounts-01 slow: (a) link: `external:aggregator@import` open at that step.
- uc-accounts-02 early: (b).
- uc-accounts-02 ignored: (a) link: `silent:dan@open`.
- uc-accounts-02 dupes: (b).
- uc-accounts-03 back-out: (a) link: `backout@confirm`.
- uc-accounts-03 budgets: (a) **bystander**: a persona of the use case who takes no main step asks "what does she see afterwards?".
- uc-accounts-03 admin: (a) bystander.
- uc-bills-01 suggest: (a) start-of-step screen state (`Bills:suggestion`).
- uc-bills-01 first: (a) start-of-step screen state (`Bills:empty`, bound to the open `condition:no-data`).
- uc-budget-02 storm: (b).
- uc-budget-02 wrong: (a), weak: `agent:categoriser@import` asks "is wrong"; the extension sits at a later step.
- uc-household-01 has-account: (b).
- uc-household-01 bounced: (a) link: `external:email@email`.
- uc-household-02 back-out: (a) link: `backout@confirm`.
- uc-household-02 joint: (b).
- uc-household-02 back: (b).
- uc-split-01 cash: (a) **start object**: an object the use case starts with may not exist ("there is none").
- uc-split-01 edit: (a) **edit afterwards**: a self-loop on the end state (`open → open`) should ask under `after:`.
- uc-split-02 no-confirm: (a) link: `silent:dan@confirm`.
- uc-tx-01 none: (a) start object ("there is none").
- uc-tx-01 no-guess: (a) link: `agent:categoriser@open`.

### Real branches nobody wrote and nothing asked

1. Members whose accounts have different home currencies, or the household changes its currency.
2. A member deletes their own account (data, splits and balances left behind).
3. A category is renamed, deleted or merged while budgets, merchant rules and bills use it.
4. The budget period is not the calendar month (payday to payday).
5. The bank reissues an account under a new id: history splits in two, or imports twice.

### Noise by candidate-table row

| Row | Asked | Dup | Noise | Coinc. | Definition |
|---|---|---|---|---|---|
| Condition and condition value | 18 | 4 | 2 | 0 | 0 |
| External | 6 | 3 | 0 | 0 | 0 |
| Backout | 5 | 1 | 2 | 0 | 0 |
| After | 4 | 3 | 0 | 0 | 0 |
| Other ways out | 10 | 1 | 1 | 1 | 0 |
| Already moved | 6 | 0 | 2 | 0 | 0 |
| Already there | 3 | 1 | 0 | 1 | 0 |
| While held | 1 | 0 | 1 | 0 | 0 |
| Product-wide extension (not a table row) | 4 | 0 | 0 | 0 | 4 |
| Agent 2, input 1, not yet 2, reverse 1, silent 2 | 8 | 0 | 0 | 0 | 0 |

---

## Learning (4 of 21 use cases, 33 of 144 extensions)

| Measure | Count |
|---|---|
| Open candidates | 28: real 15, duplicate 8, noise 5 |
| of the 15 real | 5 closed by the modeller's rules; 4 already answered by an unlinked extension (†) |
| Open screen questions on these screens | 0 |
| Handled candidates | 28: genuine 19, coincidence 1, definition 8 |
| Extensions with a genuine key | 18 of 33 (55%); tool reports 26 (79%) |
| Matched only by a declared screen state | 8 (already-enrolled, code-revoked, drops, scan-fails, no-submission, nothing-submitted, not-started, instructor-absent) |
| Unpredicted, whole product | 27: (a) 13, (b) 14 |

| Layer | Real | Not real | Notes |
|---|---|---|---|
| L1 | 1 | 2 | plus 16 screen questions, 1 open; unpredicted 19 → 11 |
| L2 | 10 | 5 | unpredicted 11 → 9 |
| L3 | 16 | 4 | unpredicted 9 → 8 |
| L4 | 7 | 11 | unpredicted 8 → 7; 8 of the 11 are the product-wide extension counted twice |

### Open candidates

uc-enrol-02 Join with an invite code (11)
- `input:expiry@code`: real (rule r-inputs). An expiry in the past.
- `input:uses@code`: duplicate. Same generic answer.
- `object:code:used-up`: real†. `expired-code` says "or all its uses are taken"; its `start` names only `expired`.
- `object:course:draft`: real. Joining a course that was unpublished.
- `object:course:ended`: real (rule r-term-over).
- `after:code:revoked`: real†. `code-revoked` starts in `code: revoked`; a start state answers `object:` but not `after:`.
- `object:enrolment:completed`: duplicate of `object:course:ended`.
- `object:enrolment:dropped`: real. How a student who joined by code drops; registration does not know them.
- `object:enrolment:pending`: noise. A creation by the registration system offered as an alternative to the student's own action.
- `condition:enrolment-kind=registered`: real†. `already-enrolled` and `both-ways` answer it; neither has `on`.
- `condition:screen-reader`: duplicate. One product rule; asked in all 21 use cases.

uc-sub-02 Upload a file (1)
- `condition:screen-reader`: duplicate.

uc-grade-01 Grade with the rubric (6)
- `input:feedback@mark`: real (rule), minor. Is feedback required?
- `object:assignment:closed`: noise. Grading after the assignment closes is the normal case.
- `object:assignment:open`: real. Grading before the deadline, while students can still resubmit.
- `object:submission:submitted`: noise. "May be submitted, not submitted": the self-loop bug.
- `external:mail`: duplicate. One rule, asked per use case.
- `condition:screen-reader`: duplicate.

uc-live-01 Join a live session (10)
- `external:video@begin`: real. The provider fails when the instructor starts; only the student's join is written.
- `silent:ines@begin`: real†. `instructor-absent` answers it from another step.
- `backout@end`: noise. An external screen; the same as `silent:ines@end`.
- `external:video@end`: duplicate. Fifth question about the provider in one use case.
- `silent:ines@end`: real (minor). The instructor never ends the session.
- `agent:captioner@recording`: real. Captions wrong or missing on the recording.
- `backout@remind`: noise. A timer step on an external screen.
- `external:mail`: duplicate.
- `input:time@schedule`: real (rule), minor.
- `condition:time-zone`: real (rule). It matters for a live session.

### Handled candidates

- uc-enrol-02: `extension:session-expired` and `condition:session-expired` definition (one product-wide extension, two keys). `object:code:expired`, `object:enrolment:requested`, `input:code@enter` genuine.
- uc-sub-02: two definition keys. `input:file@pick`, `condition:quota-full` genuine.
- uc-grade-01: two definition keys. `object:report:pending`, `object:grade:withheld`, `permission:teach@release`, `silent:ines@release`, `condition:other-device` genuine.
- uc-live-01: two definition keys. `backout@attend`, `object:session:cancelled`, `external:video@join`, `silent:sam@join`, `external:video@recording`, `object:session:no-recording` (second key), `condition:mic-denied`, `condition:offline`, `condition:screen-reader` genuine. `external:video@attend` **coincidence**: connection-lost lists it in `answers`, but it is the student's connection that drops, not the provider.

### Unpredicted extensions, whole product (27)

- uc-assign-01 has-extension: (a) **start object**: an object that starts as `none` and that the path never creates may already exist (`none → granted`). The generator skips every start object in state `none`.
- uc-assign-02 after-submitting: (a) start object, same, two transitions away.
- uc-course-01 change-after-publish: (a) edit afterwards (self-loop `scheduled → scheduled`).
- uc-course-03 wrong-question: (b).
- uc-course-04 not-their-course: (b).
- uc-enrol-01 never-opens: (a) link: it lists `silent:sam@open`, which is not generated because the step before is an `include` by the same persona.
- uc-enrol-02 both-ways: (a), weak: link to the open `condition:enrolment-kind=registered`.
- uc-enrol-02 no-codes-yet: (a) start-of-step screen state (`Invite codes:none`).
- uc-enrol-03 mid-quiz: (b).
- uc-enrol-03 forum-posts: (b).
- uc-forum-01 similar-exists: (b).
- uc-forum-02 escalate: (b).
- uc-forum-02 many-flags: (b).
- uc-forum-02 ta-post: (b).
- uc-grade-01 waive-penalty: (b).
- uc-grade-01 regrade: (a) edit afterwards (self-loop `released → released`).
- uc-grade-02 missing-grades: (a) start-of-step screen state (`Gradebook:gaps`).
- uc-integrity-01 grade-already-sent: (b).
- uc-live-01 live-captions: (b).
- uc-live-01 recording-ready: (b).
- uc-quiz-01 time-up: (a) **several causes**: `running → submitted` has causes actor and timer; ask each cause the main path does not use.
- uc-quiz-01 extra-time: (a) start object (`accommodation: none → active`).
- uc-quiz-01 closes-browser: (a) abandon.
- uc-quiz-02 mid-attempt: (b).
- uc-quiz-02 past-window: (b).
- uc-quiz-02 ta-view: (a) **permission from the screen**: a product persona who reaches the step's screen but lacks the role of the screen it ends on. The rule looks only at the use case's personas and at `requires` on the step.
- uc-sub-02 cancel: (a) abandon.

### Real branches nobody wrote and nothing asked

1. A student joins after a deadline or a quiz window has already passed.
2. The platform itself is down during a timed quiz or at a deadline (only outside systems are asked about).
3. One person with two accounts (university sign-in and a personal email used with a code).
4. The similarity report comes back flagged after the grade was released.
5. Staff record a submission or a grade for a student (paper hand-in, upload failed at the deadline).

### Noise by candidate-table row

| Row | Asked | Dup | Noise | Coinc. | Definition |
|---|---|---|---|---|---|
| Condition | 13 | 3 | 0 | 0 | 4 |
| Product-wide extension (not a table row) | 4 | 0 | 0 | 0 | 4 |
| External | 7 | 3 | 0 | 1 | 0 |
| Backout | 3 | 0 | 2 | 0 | 0 |
| Already moved | 4 | 0 | 2 | 0 | 0 |
| Other ways out | 5 | 0 | 1 | 0 | 0 |
| While held | 4 | 1 | 0 | 0 | 0 |
| Input | 6 | 1 | 0 | 0 | 0 |
| After 1, agent 1, condition value 1, not yet 2, permission 1, silent 4 | 10 | 0 | 0 | 0 | 0 |

---

## Across the three products

### Real share of open

| Product | Open judged | Real | Share | Real and not already closed by a rule or an unlinked extension |
|---|---|---|---|---|
| Habit | 28 | 8 | 29% | 7 |
| Budget | 41 | 20 | 49% | 5 |
| Learning | 28 | 15 | 54% | 7 |

Half or more of what is asked and left open is not a question. Of the real ones, most in budget and learning are already answered: by a rule (`--raw` hides it) or by an extension the matcher did not link. New, undecided, real questions: 19 of 97 open.

### Prediction rate

| Product | Extensions | Genuine key | Rate | Tool's figure |
|---|---|---|---|---|
| Habit (all) | 60 | 42 | 70% | 78% |
| Budget (4 use cases) | 36 | 18 | 50% | 75% |
| Learning (4 use cases) | 33 | 18 | 55% | 79% |

The tool's figure is 8 to 25 points too kind. The difference is extensions matched only by a screen state the modeller declared for that very extension (17), and by coincidence (5). Habit's 70% includes 5 extensions matched only by a declared variant.

### Which layer paid off

| Layer | Real | Not real | Verdict |
|---|---|---|---|
| L1 Screens | 4 | 4 | Few candidates. Screen questions (50 on these screens) cut "unpredicted" by a third to a half, but they restate states the modeller wrote for extensions already written: bookkeeping, not prediction. 4 open, 3 real. |
| L2 People and systems | 31 | 11 | Best precision (74%). `silent:`, `input:`, `agent:`, `permission:` are almost always real. Its losses are `external:` repeated per step and `backout` on external or system steps. |
| L3 Objects | 60 | 31 | Most real questions and the largest drop in unpredicted, with a third wasted: `after:`, "already moved", the self-loop bug. |
| L4 Conditions | 34 | 24 | Worst. Habit did well (15 of 18) because its conditions were scoped tightly and no rules were written. In budget and learning a condition is asked again in every use case that changes a concerned object, and the product-wide extension is counted as one or two handled candidates per use case. It moved unpredicted least (habit 17 → 13, budget 9 → 9, learning 8 → 7). |

Best: L3 for yield, L2 for precision. Worst: L4.

### The three costliest noise sources

1. **Product-level facts asked per use case** (28 of the 86 not-real items): conditions in scope only because the path "changes" a concerned object (16, including `condition:session-expired` handled by definition), the product-wide extension as a candidate (8), `external:mail` and `screen-reader` repeated where one rule answers.
2. **"Already moved" and its relatives** (17): the self-loop asked as a state ("habit may be active, not active", 6 times across 3 products), `deleted` beside `archived` in every use case that holds the object, external final states (`closed`, `none`).
3. **Second keys for one branch** (22): `after:` beside `reverse:` (8 `after:` duplicates, 1 `reverse:`), `external:<x>` beside the condition that is the same failure, `external:` per step for one actor (6), `backout` beside `silent:` or on a step nobody can back out of (6).

### The three rule changes that would predict most of (a)

Of 63 unpredicted extensions, 36 are (a) and 27 are (b).

1. **Link by anchor** (12): an extension with no key whose `at` is the anchor of an open step-anchored key (`backout@`, `silent:`, `external:`, `agent:`, `input:`) is offered as its answer, and one key may take several extensions. Also generate `silent:` across an `include` step. These questions were asked; the extension and the question sit side by side, one "open" and one "unpredicted". This also clears 13 of the open-real items marked †.
2. **Read more of the first step** (7): count the screen state the first step starts on, not only where it `ends`; look through a first step that ends on a `confirm` or `prompt` screen to the transition behind it; let a `start` state answer the `after:` key; read `start.conditions` given as a map (uc-tx-01 refund-rate is dropped by the code).
3. **Ask about start objects** (5, and it makes 5 screen-only matches genuine): an object in `start.objects` may not exist ("there is none": nothing to review, nobody submitted); an object that starts as `none` and that the path does not create may already exist (an accommodation, an extension, an existing enrolment). The generator skips start objects in state `none` entirely, including the spec's "already there" row for them.

Next: abandon midway (4), edit afterwards from a self-loop (3), bystander persona (2), several causes on one transition (1, plus one coincidence made genuine).

Generator faults against the spec, found on the way:
- A `from = to` transition is asked as "already moved" and as "other way out" (spec: asks nothing).
- "Already there" is not asked for objects that start as `none`.
- `extension:<id>` is emitted as a candidate and counted handled (spec: product-wide extensions are not candidates). With `on`, the condition is counted again.
- `start.conditions` as a map yields an empty key in `ext_answers`.

### Agreement with the modellers' notes

Read after everything above was written. Nothing above was changed afterwards.

**Where we agree**

- Layers: all three modellers say L3 found the most and cost the most, L1's derived output found almost nothing (its screen questions are circular), and L4 mostly spread conditions they had brought themselves. Learning calls L2 "best value per word"; habit would stop after L2 plus one object. Same ranking as mine.
- The tool's prediction figure flatters. Habit names the same false "handled" through `object:day:ticked`; learning counts 27 extensions predicted only by a screen state declared for them and 10 only by a declared condition. My 50 to 70% against the tool's 75 to 79% is the same finding.
- Noise sources: the self-loop asked as a state, `after:` beside `reverse:`, `backout` on external screens and on optional steps, `external:` repeated per step and `external:mail` per use case, conditions pulled in by `concerns: object:` on import steps, `extension:<id>` as a candidate. All three list these.
- Generator faults: all four I list are in their notes (self-loop, start objects in `none` skipped, product-wide extension as candidate, `start.conditions` as a map), plus `start` not answering `after:` and the `include` step hiding a wait.
- Budget's remark that 18 of the 39 L2 candidates "already had" an extension, and habit's on `long-name`, support the link-by-anchor change. All three ask for grouping by key across use cases, which is my first noise source.

**Where we differ**

- Habit `variant:schedule:weekdays` in skip: I called it noise; the modeller counts it as a real L2 find (skip on a day that is not due). Theirs is the better reading.
- Habit `condition:changed-elsewhere` in create: I called it noise; the modeller first did too, then read it as "the same habit made on both devices while offline". Real. With these two, habit's real share is 10 of 28 (36%), not 29%.
- Habit `condition:zone-changed` in skip: modeller real, I duplicate. Habit `object:day:skipped` in skip: the modeller says nothing answers "today is already skipped"; I credited double-skip. A judgement call either way.
- Budget `object:account:private` in uc-accounts-02: modeller real (an expired connection on a private account), I noise. Budget `object:account:none` in uc-accounts-03: modeller lists it as noise there, though the same key is in their list of real L3 finds ("no way to unlink one account"); I kept it real.
- Budget `object:split:settled` ("may still be settled, not open"): the modeller says the sentence means nothing. I counted it genuine through `nothing`. They are right about the sentence; that makes it a third coincidence in budget (genuine 17, not 18; prediction rate unchanged, since `nothing` has no other key it would drop to 17 of 36, 47%).
- (a) or (b). Budget puts `early` and `dupes` under (a) (a reminder before a timer transition; creating something that exists) and `suggest`, `budgets`, `admin` under (b). I had them the other way round. Learning puts five "dependent object" extensions (mid-attempt, mid-quiz, forum-posts, grade-already-sent, wrong-question) and `similar-exists`, `live-captions` under (a), while saying the model has no such link; I kept them (b) because no simple rule exists in today's model. Learning puts `ta-view` under (b), I under (a). Habit puts `no-account` under (a) with `on: condition:signed-out`; I do not think that condition means "never had an account".
- The modellers judged their final, triaged models for the unpredicted lists (budget 14, learning 25); I judged L4 (23 and 27), so the lists do not line up item for item.
- Counting: the modellers call a key repeated per use case "repetition, not noise" and put noise at 15% (habit) to a third (budget). I count repeats as duplicates, which is why my not-real share of open is 46 to 71%.
