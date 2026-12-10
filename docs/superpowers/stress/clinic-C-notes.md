# clinic-C: modelling notes

Model: `clinic-C/.journeys/` (final), `clinic-C-before/.journeys/` (main scenarios plus my own extensions, before running derive3.py).
Nine use cases: book, reschedule, cancel, waitlist, reminders (with the telehealth video link), check insurance, mark no-show, override fee, set availability.

## derive3 summary

| | Before | After |
|---|---|---|
| Candidates | 52 | 52 |
| Open | 35 | 1 |
| Handled | 17 | 27 |
| Not applicable | 0 | 8 |
| Elsewhere | 0 | 5 |
| Rule | 0 | 11 |
| Extensions | 32 | 36 |
| Unpredicted | 12 | 7 |
| Unreached / uncaused / stale / warnings | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |

Kinds (both runs): object 33, screen 8, variant 4, external 4, input 2, condition 1. No `silent:`, `agent:`, `permission:` or `extension:` candidates.

After the run I added 4 extensions (waitlist `short-notice` and `sms-fails`, fee `no-reason`, availability `bad-hours`), `answers` on 6 extensions, 13 decisions and 2 rules.
The one candidate left open is `object:appointment:within-24h` in Reschedule: the brief does not say whether moving an appointment inside 24 hours costs the fee, is refused, or is free.

## Choices the spec left open

"Guide" says whether the Modelling guide decided it.

| # | Fork | Taken | Guide? |
|---|---|---|---|
| 1 | Which 9 of about 11 use cases | Dropped "front desk books on behalf of a patient" (near copy of Book) and a separate "join a telehealth visit" | No |
| 2 | Telehealth video link: own use case, or a branch | Extension of Reminders (`mode: after`), answering `variant:reason:telehealth`; `reason` is declared as a variant in both Book and Reminders | Partly: the guide makes reason a variant, but not where the link lives |
| 3 | "Within 24 hours" | Object state `appointment: booked → within-24h`, cause timer | Yes |
| 4 | Fee override | Own use case; Cancel's `waive` extension `continues` into it | Yes |
| 5 | The fee itself: an appointment state (`cancelled-late`), a field, or an object | Separate object `fee` (charged, waived, reduced) | No |
| 6 | "Override": waive only, or also change the amount; a variant or an object state | Waive in the main scenario, `reduced` as an object state and extension. I first had both a variant and a state, which asks the same question twice | No (guide's two definitions both fit) |
| 7 | Insurance check: automatic at booking, timed, or started by the front desk | Front desk starts it per visit; insurer in `uses`, not its own step | Half: `uses` is from the guide; who starts it is not |
| 8 | Insurer "slow, fails, or disagrees": one candidate, three branches | `insurer-down`, `no-match` and `not-covered`; the first two list `external:insurer@check` | No |
| 9 | Reminders: whose use case, and how time acts | Patient goal, `clock` (timer) as actor of both steps with `viewer: pat`. No timer transition, because a reminder changes no object | Partly: "use a timer transition" does not fit when nothing changes state |
| 10 | Waitlist: who makes the slot open | Actor `another-patient`, kind `person`, although a patient is served by the product (the definition of `person` says otherwise). Alternatives: `system`, a second patient persona | Partly: "make them the actor of the next step" |
| 11 | The 30-minute limit | Timer transition `offered → expired` | Yes |
| 12 | "Slot is full": slot as an object, a screen state, or a condition | Object `slot` (open, full), with `slot#old` and `slot#new` in Reschedule | Yes for object state; instances from the spec |
| 13 | Rescheduling: a transition or none | Self-transition `booked → booked` | No |
| 14 | A branch that starts in another object state (late cancel) | The extension's first step carries the timer's transition `booked → within-24h`, so the walk is right and the branch counts as handled. The step did not really cause it | No: an extension has no `start` of its own |
| 15 | Screens used on both web and phone | A screen has one `surface`: patient screens phone, staff screens web. The web patient app is not modelled | No |
| 16 | One staff "Visit" screen with insurance, no-show and fee states, or three screens | Three screens (Visit, Insurance, Fee); one screen made 3 noise screen candidates per use case | No (several state sets are deferred) |
| 17 | Conditions | Only `self-pay` (no insurance on file), which is not in the brief. No offline, no product-wide extension | Guide says what a condition is, not whether to add any |
| 18 | Roles | `front-desk` and `clinician` on screens (`requires`), none on steps | Spec, not guide |
| 19 | `surfaces` format in project.json | An object keyed by surface id; the spec lists the key but shows no example | No |
| 20 | Actor of an extension's first step | Always written out. The default ("previous step's actor") does not say what "previous" is there; derive3 takes the use case's first persona | No |
| 21 | Systematic noise: rule or decisions | Two rules (`object:*:none`, `screen:Appointment:video-ready`) in place of 11 decisions | No |
| 22 | A real question the brief cannot answer | Left open with no decision, as a decision of `open` is for overriding a rule | No |
| 23 | Policy the brief does not state | Invented and written as extensions: booking inside 24 hours is allowed with a warning; an availability change that hits booked appointments is refused; an undelivered SMS flags the visit for the front desk. Not invented: a no-show fee, payment of the fee | No |
| 24 | Trivial back-out branches | Written only where a fee is at stake (`keep`) | No |

## Candidates I had not thought of (real ones)

- `object:appointment:within-24h` in Waitlist: the slot that opens is often under 24 hours away, because late cancellations free it. Added `short-notice`.
- `object:appointment:within-24h` in Reschedule: does a late move cost the fee? Left open for the owner.
- `external:sms@opens` in Waitlist: the offer SMS fails while the 30 minutes run. Added `sms-fails`.
- `input:reason@override` and `input:hours@set`: added `no-reason` and `bad-hours`.
- `object:appointment:booked` in Cancel (from the reschedule self-transition): Pat wants another time, not none. Decided `elsewhere` (Reschedule).
- `object:appointment:cancelled` in Mark no-show: a cancellation in the last minutes. Decided `elsewhere` (Cancel).

## Noise and misses

- "Already there" from `none` (`object:<o>:none`, 6 use cases) is never a real question; closed by one rule. `object:fee:none` is closed with it, though "waive before it is charged" could be real.
- `object:slot:open` "while held" in Book and Reschedule asks about a cancellation after the use case has ended.
- No `silent:pat@accept` in Waitlist, the brief's clearest wait: Pat is the `viewer` of the step before, so the rule counts Pat as present. The timer state `expired` raised the question instead.
- Coincidental "handled": Book `same-day` closes `object:slot:full` (its first step fills the slot); No-show `undo` closes `object:appointment:no-show` through the bound screen state on its first step (right answer, by luck).
- Still unpredicted after the run (7): double booking, asking for a waiver, a single day off, a visit booked under two days ahead, a visit moved after the first reminder, cancelling from the SMS link, someone ahead on the waitlist. Several are about a second instance or a queue, which the spec defers.
