# clinic-D: modelling notes

Model: `clinic-D/.journeys/` (after), `clinic-D-before/.journeys/` (own judgement only, saved before the first derive3 run).
Spec: revision 3. "Guide" = the Modelling guide table. "Decided" = the guide or Defaults gave one answer; "open" = I had to pick.

## 1. Choices where the spec let me go more than one way

### Scope and use-case cut

| # | Fork | Taken | Decided by guide? |
|---|---|---|---|
| 1 | Which 6-9 use cases. The brief yields at least 11 (book, move, cancel, waitlist, reminders, join telehealth, insurance check, book on behalf, no-show, override fee, availability). | 9: book, move, cancel, waitlist, reminders, insurance, no-show, override fee, availability. Left out "book on behalf of a patient" (same path as booking plus a patient lookup) and folded "join a telehealth visit" into reminders. | Open. Nothing ranks use cases; the brief's cap did the cutting. |
| 2 | Waitlist: one use case (join, wait, offered, accept) or two (join; accept an offer). | One, `uc-waitlist-01`. | Open. "Shares the goal and main actor" is true either way. |
| 3 | Full slot while booking: an extension of booking that ends there, or `continues` into the waitlist use case. | Extension `full` with `continues: uc-waitlist-01`. | Half. The guide's `continues` row is about another persona; here it is the same persona and goal, so by the letter it should be an extension written in full. I used `continues` to avoid copying the waitlist path. |
| 4 | Fee override. | Own use case `uc-desk-03`; the late-cancel and late-move extensions end with `continues` into it. | Decided (guide names this case). But `continues` reads as "always carries on" while the override is occasional; I added `outcome: success` to say the patient path is finished. |
| 5 | Telehealth video link: variant of booking, variant of reminders, or its own use case ("Join a telehealth visit", patient + clinician). | `variants.reason` on both booking and reminders; the link is extension `telehealth` (`mode: after`) on reminders. | Half. Guide says visit reason is a variant, not where the 15-minute link lives. |
| 6 | Reminders: a use case with only timer steps, a timer transition on the appointment (`reminded-2d`, `reminded-2h` states), or responses inside booking. | A use case whose two main steps have actor `clock`, `viewer: patient`, `uses: [sms]`. | Open. The "wait" row says "if time decides, use a timer transition", which points to object states, but a reminder does not change how the appointment behaves, so the "object state" row says no. The two rows pull apart. |
| 7 | Insurance check: who is the primary actor ("the clinic checks")? Front desk does it by hand, or the system does it and front desk only sees problems. | System step (viewer front desk), then the insurer as actor of its own step, then front desk looks. Persona front desk, goal `desk`. | Half. The "outside system" row decided insurer-as-actor (its answer is a separate moment). Who starts the check is the brief's gap, not the spec's. |
| 8 | Booking and moving share a tail (pick a time, confirm). Sub-function with `include`? | Not shared; written twice. | Guide says sub-function. I did not follow it: the transitions differ (move frees the old slot), and an include would move the booking candidates out of the move use case. |
| 9 | Goals: one per persona, or finer. | Three goals, one per persona. | Open (goals are optional). |
| 10 | Groups. Read from the id, so the id is the choice: `uc-booking-*`, `uc-waitlist-*`, `uc-reminders-*`, `uc-desk-*`, `uc-calendar-*`. | As listed. Insurance sits in `desk`, not its own group. | Open. This matters because rules scope by group. |

### Objects, conditions, states

| # | Fork | Taken | Decided by guide? |
|---|---|---|---|
| 11 | "Within 24 hours". | Object state `appointment: booked -> within-24h`, cause timer. | Decided (guide's own example). |
| 12 | What the appointment looks like at visit time. `within-24h` then has to double as "due / time passed" for no-show. | No extra state; `within-24h -> no-show / attended`. | Open. A second timer state (`due`) was equally defensible. |
| 13 | Rescheduling: a transition of the appointment (`booked -> booked`), a new appointment, or no appointment transition. | No appointment transition; two slot instances (`slot#old`, `slot#new`). | Open. Self-transitions are not mentioned in the spec. |
| 14 | The fee: a state of the appointment (`cancelled-late`), or its own object. | Own object `fee` (`owed`, `waived`). No `paid`: the brief has no payment. | Open. "Several state sets on one object" is deferred, which pushed me to a second object. |
| 15 | The waitlist offer and its 30 minutes: state of the slot (`offered`), of a waitlist entry, or both. | Both: `waitlist-entry` (`waiting, offered, accepted, declined, expired`) and slot state `held`. The 30 minutes is a timer transition `offered -> expired`. | Timer: decided ("if time decides"). Which object carries it: open. |
| 16 | "Another patient cancels" inside the waitlist use case: a step by another persona instance (gives `silent:`), an `include` of cancel, or a system step. | System step `freed`; "nobody cancels" is the timer transition `waiting -> expired`. | Open. The "wait" row says "someone else must act next: make them the actor", but the someone is a second patient, and personas have no instances. So no `silent:` candidate was made. |
| 17 | Insurance result: object `coverage` per visit, or a condition on the account. | Object for the check (`pending, verified, rejected, unanswered`); condition `uninsured` for "no insurance on file". | Decided by the object/condition row, once you accept the check is per visit. |
| 18 | Transitions the insurer or clock cause but which a step also takes. | `cause: external` / `timer`, and the insurer's or clock's step still lists the transition. | Open. The spec says "actor (default: a step takes it)" but does not say whether a step by an external actor taking it makes the cause `actor` or `external`. |
| 19 | A cause that is sometimes derived and sometimes taken by a step (`held -> open`, `waiting -> offered`). | `cause: ["actor", "derived"]` with `on`. | Allowed ("may list several causes"), not guided. |
| 20 | No mobile number / SMS opt-out. | Condition `no-mobile`, `concerns: ["actor:sms"]`. | Decided (a fact about the account). |
| 21 | Offline. | Condition on surface `phone`, then one rule for the patient goal. | Decided for the condition. Rule versus a product-wide extension: the guide says "something that can happen at any step: a product-wide extension, not a rule", but the spec's own example closes offline with a rule. I took the rule. |
| 22 | Product-wide extensions (session timeout, crash). | None. | Open; left out as ceremony for this size. Note: derive3 leaves `extension:<id>` open in every use case until decided, so each one costs a decision per use case. |
| 23 | How an extension enters a timer state the main path never reaches (cancel when already within 24h). `start.objects` says `booked`. | First extension step lists `booked -> within-24h`. (Before: I wrote `from: within-24h` directly and got two walk warnings.) | Open. No way to give an extension its own start state. |
| 24 | A second instance that exists at the start (`slot#booked: full`, `slot#free: open` in availability). | Put in `start.objects` with instance names. | Open. The spec shows instances on transitions only. Each one adds "already there" candidates. |

### Steps, screens, surfaces

| # | Fork | Taken | Decided by guide? |
|---|---|---|---|
| 25 | "Web and phone" for patients. A screen has one `surface`. | Two surfaces: `phone` = patient app (both form factors), `web` = staff console. Patient screens are declared once. | Open. The shape of `surfaces` in project.json is not shown in the spec at all; I used a keyed object. |
| 26 | SMS: actor of its own step, or `uses`. | `uses: [sms]` everywhere; the SMS itself is the external screen `SMS`. | Decided ("name it in uses"). |
| 27 | Roles and `requires`. | `requires` on staff and clinician screens only; no step-level `requires`, so no `permission:` candidates. A manager-only override was not invented. | Decided by the screen-level rule, given no extra role. |
| 28 | `inputs`: are picks from a list (clinician, reason, time) inputs? | No. Only typed fields: `reason` (waive), `hours`, `policy-number`, `note`, `amount`. | Open ("fields the actor enters"). |
| 29 | Step granularity for booking (2, 3 or 4 steps; clinician and reason on one screen or two). | 4 steps, 4 screens. | Open. Changes the anchors of candidates, not their number. |
| 30 | Screen states: bound to object states, or free. | Bound where one exists (`full`, `within-24h`, `fee-warning`, `expired`, `insurance-problem`, `no-show`, `waived`); free for `none-free`, `slot-taken`, `conflict`; `loading` is `ask: false`. | Decided. But `ask: false` states still count as unreached (1 here), so "mark as mode" does not clear the Inbox item. |
| 31 | Two bound states for one key (`Appointment:within-24h` and `Cancel appointment:fee-warning`). | Both bound to `object:appointment:within-24h`. | Allowed, not guided. |
| 32 | `on` versus `answers` versus letting the first step derive it. | `on` when the `when` is exactly that fact; `answers` for `variant:`, `input:`, `external:` and for "already there" keys the first step cannot show. | Open; three ways to say the same thing. |
| 33 | `mode: after` versus `instead` for "no other open times" and "marked by mistake". | `after`. | Open. |
| 34 | Viewer of a step in an extension. Defaults do not cross from the main path into an extension in derive3. | Wrote actor and screen on every first extension step. | Spec defaults say "previous step"; it does not say which step precedes an extension's first step. |

### Product questions the brief left (not spec forks, but they changed the model)

- Is moving a visit within 24 hours a late cancellation? Taken: yes, $40.
- Does a no-show cost a fee? Taken: no (not in the brief).
- Does "override fees" include adding a fee, or changing the amount? Taken: waive is the main path, reduce is an extension, adding is left open (`object:fee:none`).
- Does a held slot show as full to others? Taken: yes.
- Who gets the video link, and how? Taken: SMS and the app, patient only; the clinician is a `views` entry.

## 2. Candidates derive3 raised that I had not thought of (real ones only)

| Use case | Key | What it made me write |
|---|---|---|
| Book | `object:slot:none` | The clinician withdraws the time while the patient is choosing (extension `withdrawn`). |
| Book | `variant:reason:follow-up` | Follow-up preselects the last clinician (extension `follow-up`). I had treated only telehealth as different. |
| Move | `object:slot:held` | The old time has a waitlist: it is held, not opened (`old-wanted`). I had this for cancel only. |
| Move | `object:slot:full` | The wanted new time is full: join its waitlist and keep the current visit (`want-full`). |
| Cancel | `object:appointment:cancelled` | Already cancelled by front desk or another device (`already`). derive3 showed it as handled by `waitlist`, a coincidence: that extension's first step also enters `cancelled`. |
| Waitlist | `object:appointment:within-24h` | The freed time is under 24 hours away, so accepting puts the patient straight into the fee window (`short-notice`). |
| Waitlist | `external:sms@freed`, `condition:no-mobile` | The offer SMS cannot reach the patient while the 30 minutes run (`no-text`). The most important one I missed. |
| Waitlist | `object:slot:held` | Joining while the time is held for someone else; folded into `not-first`. |
| Reminders | `condition:no-mobile`, `external:sms@*` | No number or opted out (`no-text`); undelivered SMS (`undelivered`). |
| Insurance | `object:appointment:within-24h` | Visit booked for tomorrow: no time for the check, flag at once (`too-late`). |
| Insurance | `external:insurer@request` | The insurer's service refuses the request outright. Left as an `open` decision: different from "no answer", and I have no answer. |
| Override fee | `object:fee:waived` | A colleague already waived it (`already`). |
| Override fee | `object:fee:none` | Can front desk add a fee where none was charged? Left `open`. |
| Override fee | `input:reason@waive` | Empty reason refused (`no-reason`). |
| Availability | `input:hours@set` | Overlapping or inverted hours (`overlap`). |

Raised and not real (13 not-applicable): `object:appointment:none` in five use cases ("not yet booked" for a use case that starts from an appointment), `object:slot:open` as "the booked slot is not yet full" (move, cancel), offline for SMS reminders, follow-up for reminders, `Find a time:none-free` in waitlist, a late-moved visit in no-show.

Things I wrote that derive3 did not predict (8 unpredicted after): insurer never valid cover; verified by phone; visit cancelled while the check is pending; visit moved after verification; marking a no-show before the visit time; reduce the fee instead of waiving; video provider cannot make a link; patient on a waitlist already holds another visit. Before, also "someone joined the waitlist earlier", "booked less than two days before" and "visit cancelled or moved before a reminder", which I later attached to keys with `answers` (a judgement call each time: the key was close, not identical).

## 3. derive3 summary

### Before (own judgement, no decisions, no rules)

```
use case           cands  open  hand   n/a  else  rule  exts  unpr
uc-booking-01         11     6     5     0     0     0     5     0
uc-booking-02         11     8     3     0     0     0     3     0
uc-booking-03          8     5     3     0     0     0     3     0
uc-calendar-01         6     4     2     0     0     0     2     0
uc-desk-01             7     4     3     0     0     0     5     2
uc-desk-02             6     4     2     0     0     0     2     0
uc-desk-03             5     5     0     0     0     0     1     1
uc-reminders-01        9     8     1     0     0     0     3     2
uc-waitlist-01        10     6     4     0     0     0     5     1
TOTAL candidates 73 status {'open': 50, 'handled': 23} kinds {'object': 39, 'condition': 12, 'variant': 4, 'external': 9, 'screen': 7, 'input': 2}
extensions 29, unpredicted 6
unreached 1, uncaused 0, stale decisions 0, warnings 2
warnings: uc-booking-02 l3 and uc-booking-03 l2, "appointment is booked, step says from within-24h" (fork 23).
```

### After (18 extensions added, 19 decisions, 2 deciding rules and 1 invariant)

```
use case           cands  open  hand   n/a  else  rule  exts  unpr
uc-booking-01         11     0     7     0     1     3     7     0
uc-booking-02         11     0     5     2     1     3     5     0
uc-booking-03          8     0     3     2     0     3     4     0
uc-calendar-01         6     0     5     0     1     0     3     0
uc-desk-01             7     1     5     1     0     0     8     4
uc-desk-02             6     0     2     3     1     0     3     1
uc-desk-03             5     1     2     0     0     2     3     1
uc-reminders-01        9     0     6     3     0     0     6     1
uc-waitlist-01        10     0     7     2     0     1     8     1
TOTAL candidates 73 status {'handled': 42, 'elsewhere': 4, 'rule': 12, 'not-applicable': 13, 'open': 2} kinds {'object': 39, 'condition': 12, 'variant': 4, 'external': 9, 'screen': 7, 'input': 2}
extensions 47, unpredicted 8
unreached 1, uncaused 0, stale decisions 0, warnings 0
```

Open after: `external:insurer@request` (uc-desk-01) and `object:fee:none` (uc-desk-03), both kept open on purpose with a reason.
Unreached after: `Find a time:loading`, an `ask: false` mode.
Model changes forced by the response: transition `coverage: verified -> pending`; `fee: none` added to the move use case's start; first-step timer transition in the two `late` extensions.
