# Habit tracker: layered test of spec-rev5

Six use cases: create (uc-habits-01), tick from widget (02), skip (03), edit or archive (04), reminder (uc-remind-01), tablet sync (uc-sync-01).
Source is `content.py`; `build.py N` writes layer N; `build.py 5 --triage` writes the final model. Frozen copies are in `L0`..`L4` and `final`. `cands.sh <dir> [--raw]` lists every candidate.

## Numbers per pass (derive5.py --raw; words are cumulative and rough, JSON keys counted)

| Pass | Words | Exts | Candidates | Open | Handled | Screen questions (open) | Unpredicted | Unreached | Uncaused | Ref errors |
|---|---|---|---|---|---|---|---|---|---|---|
| L0 sketch | 2280 | 47 | 0 | 0 | 0 | 0 | 47 | 0 | 0 | 0 |
| L1 screens | 3070 | 51 | 1 | 1 | 0 | 17 (2) | 38 | 3 | 0 | 0 |
| L2 people | 3330 | 54 | 16 | 3 | 13 | 17 (2) | 31 | 3 | 0 | 0 |
| L3 objects | 4020 | 58 | 60 | 24 | 36 | 17 (2) | 17 | 3 | 2 | 0 (1 warning) |
| L4 conditions | 4250 | 60 | 78 | 28 | 50 | 8 (1) | 13 | 3 | 2 | 0 (1 warning) |
| Final, no --raw | 4920 | 69 | 78 | 0 | 57 | 8 (0) | 13 | 1 | 0 | 0 |

Final status: 57 handled, 12 by rule (4 rules), 5 elsewhere, 4 not-applicable. 9 extensions were written in triage.
One unreached state is left on purpose (`Archived list:empty`); the honest fix is to delete the state.

## Real questions each pass found that I had not thought of

- **L0**: none. There are no candidates at layer 0. All 47 extensions are "unpredicted", so that number says nothing here.
- **L1**: almost none. One candidate (`backout@signin`, weak). Two open screen questions, both states I had declared myself and not written (`Today:all-done`, `Habit page:archived`). The 15 "handled" screen questions are circular: I declared those states because I had already written the extension.
- **L2**: two. Skip on a day that is not due (`variant:schedule:weekdays` in skip). And the words "or acts late" on `silent:pat@done` made me ask about tapping Done on yesterday's notification after midnight. `backout@see` was noise.
- **L3**: four. Undo a skip (reverse key and the uncaused `day skipped -> pending`). Turn a reminder on for an existing habit (uncaused `reminder off -> on`). The habit was deleted on the other device (asked in five use cases; one rule). Do archived habits come down to the tablet.
- **L4**: three. The same habit made on both devices while offline (I first read it as noise). Which day is "today" when skipping while travelling. The tablet signs in to an account with no habits.

About nine real questions from about 2000 added words. My own judgement at L0 had already found 47.

## Where I would stop

After L2, plus one object: `day` (pending, ticked, skipped, missed). The whole product is that state machine plus the clock.
- L1 alone, which the spec says is enough for a small product, asked one question. For a product whose difficulty is time and state, not screens, L1 is not enough.
- L2 was cheap (260 words) and gave the variant, input, external and silent questions.
- L3 in full cost 700 words and 44 candidates for four new questions. `streak`, `skips` and `sync` as objects earned almost nothing. `habit` mostly produced "deleted" five times and the noise below.
- L4 cost little but only because the checklist conditions were ones I had written extensions for at L0.
The spec has no way to say "objects modelled, on purpose only this one", so a partial L3 looks the same as a full one.

## Flooding, and "new questions arrive together"

- L3 was the flood: +44 candidates, +21 open, in all six use cases at once. L4 added 18 candidates but only 4 open.
- "New questions arrive together" would turn that into one Inbox row. That hides it; it does not shrink it. The 24 open at L3 are about 8 distinct questions (habit deleted x5, undo x6, habit active noise x4). Grouping by key across use cases, with "answer once as a rule", would help more than one row per change.
- The spec says it applies to use cases "the owner has not touched". When you add a layer by hand you touch every use case, so I cannot tell whether it fires at all in this workflow.
- derive5.py does not implement it, so this is untested.

## Forks the spec left open

| Fork | My choice | Did the guide decide? |
|---|---|---|
| Schedule type (daily, some days, N a week) in use cases where the user does not pick it | `variants` on 01, 02, 03 | No. "Data the user picks" fits create only. In tick and skip it is a property of an existing object. |
| Which layer `variants` belongs to | L2 | No. `variant:` is not in the Layers table. |
| Day status: own object, or states of habit | Object `day` | No. Nothing on object granularity. |
| Streak (a derived number) | Object with `derived` transitions | No. |
| Skip allowance (a counter with a limit) | Object `skips`: some-left, none-left | Half. "Object state" fits, nothing on quantities. |
| Notifications off | Condition (checklist) and `uses: notifier` | Yes, twice. The result is the same question under two keys (`condition:notifications-off` and `external:notifier@...`) in two use cases. |
| Time zone change | Condition `zone-changed`, scoped to `object:day` | No. The checklist has no clock or locale item. |
| Midnight rollover | Timer transition pending -> missed | Yes. |
| Reminder firing | Timer as actor, persona as viewer | Yes. |
| Widget | A surface, a screen and an external actor `widget-host` | No. |
| `Today` on phone and tablet | No `surface` on the screen, set on steps | No. A screen has one surface. |
| Same person, second device | `views` plus condition `changed-elsewhere` | Half. The checklist names it. `persona#other` and `silent:` do not fit one person. |
| Sync back end failing | Mode object `sync` with cause `external` | No. `system` asks nothing and there is no cause for the product's own back end. |
| A step where nothing is shown (reminder suppressed) | Left `screen` off; the default then inherits the previous screen | No. There is no "no screen". |
| Edit, archive, delete: one use case or three | One, archive and delete as extensions | Yes (same goal, same actor). The result is poor: archive and delete are unpredicted. |
| Optional reminder: where the transition goes | On the `remind` step, not on `save` | No. An extension cannot change what a later main step does. |
| Time picker: `inputs` or a pick | Not an input | Unclear. The guide says dates are inputs and fixed lists are not. |
| How an extension answers `backout@` | `answers` | No. `backout` is not in the list of keys `answers` may carry, and a first step cannot show it. |
| Offline scope in a local-first app | `concerns: object:sync` | Half. "Offline per surface" would ask it in all six. |
| First-run scope | `concerns: screen:Today, screen:Widget` | No finer scope exists, so skip is asked "no habits yet". |
| Dismissing a noise key product-wide | A rule with the text "NOISE" | No. A rule is meant to be a behaviour sentence. |

## Noise candidates and their source row

| Key | Count | Source row |
|---|---|---|
| `object:habit:active` ("may be active, not active") | 4 | Already moved, from the edit transition active -> active. The spec says such a transition asks nothing. |
| `after:day:pending` next to `reverse:day:*>pending` | 3 pairs | Afterwards and Takes it back ask the same thing. |
| `condition:first-run` in skip | 1 | Condition row, scope by screen. |
| `backout@see` | 1 | Backs out, from `optional`. |
| `object:habit:archived` in skip | 1 | Already moved. |
| `condition:notifications-off` doubling `external:notifier@` | 2 | Condition row plus external row. |

About 12 of 78. `object:habit:deleted` x5 is repetition, not noise; one rule closed it.

False "handled" is the bigger problem. `object:day:ticked` ("already ticked") counts as handled by `travel`, `weekly-target` and `no-widget`, only because their first step repeats the main transition pending -> ticked. `object:day:skipped` in skip is "handled" by `skip-past`, which is about yesterday. Nothing in the model answers "today is already skipped". The same effect pushes Unpredicted down: 02 shows 0 unpredicted, but `travel` and `no-widget` were not foreseen by any rule.

## The 13 unpredicted extensions

(a) a rule could predict:
- `cancel` in 01 and 04: backing out of a form. `backout` covers only confirm, prompt, sign-in, optional and external.
- `archive`, `delete` in 04: the transitions exist on the object. Missed because the extension's first step is the confirm prompt (the transition is on step 2), and because the key `object:habit:archived` was already used for "it is already archived" and closed by `restore`. One key means two questions.
- `long-name` in 01: it is `input:name@name`; I left `answers` off. The key was already closed by `no-name`, so nothing pushed me to link it.
- `not-due` in the reminder: the variant, which I did not declare there.
- `no-account` in sync: could carry `on: condition:signed-out`.

(b) interview only:
- `not-today` (01), `streak-changes` (04), `reminder-only` (04), `open-app` and `snooze` (reminder), `tablet-has-data` (sync).

The hardest product questions (how far back can I tick, does a schedule change rewrite the streak, the lost day at the date line, merge rules) all came from judgement, not from candidates.

## Where derive5.py and the spec disagree

1. A transition with `from` equal to `to` raises "already moved" (`object:habit:active`). The spec says it asks nothing.
2. Condition candidates are anchored at `uc`. The spec says the first step in scope.
3. "Afterwards" is skipped only when `object:<o>:<s>` exists, not when the `reverse:` key asks the same. The spec's "not if already asked" is unclear.
4. No "declared" count: extensions predicted only by a variant or condition I declared for them are counted as predicted. Much of the fall in Unpredicted (47 to 13) is this.
5. "New questions come together", `strict`, and "touches" are not implemented.
6. `answers` accepts any key, `backout@` included. The spec lists the families it may carry.
7. Layer chips: 03 and 04 show "people" as not modelled. With one persona and no outside system there is nothing to write. Spec and script both cannot tell "nothing to say" from "not done".
8. `--verbose` prints candidates only with `--uc`. The docstring still says revision 3 and `derive3.py`.
9. Screens shown only inside extensions (the three confirm prompts, Archived list) raise no `backout` and no screen question. That follows the spec ("main scenario only") but means every confirm prompt in this model is never asked about.
