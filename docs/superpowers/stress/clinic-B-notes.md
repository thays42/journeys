# Clinic B: choices the spec left open

Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/clinic-B/.journeys/` (written by `clinic-B/gen.py`).
Spec: revision 2. Derived data from `derive2.py`, unedited.

## derive2.py summary

```
use case         cands  open  hand   n/a  rule  else  exts
uc-booking-01        5     0     5     0     0     0     5
uc-booking-02        3     0     2     0     1     0     3
uc-changes-01        8     0     3     0     4     1     3
uc-changes-02        5     0     1     0     3     1     4
uc-schedule-01       1     0     1     0     0     0     2
uc-visits-01         7     0     3     1     3     0     3
uc-visits-02         6     0     3     1     2     0     5
uc-waitlist-01       8     0     5     1     2     0     5
TOTAL candidates 43 {'handled': 23, 'kind:object': 20, 'kind:screen': 6, 'kind:condition': 12, 'rule': 15, 'elsewhere': 2, 'kind:external': 4, 'not-applicable': 3, 'kind:permission': 1}
extensions 30, answering no candidate 7
unreached 0, uncaused 0, warnings 0
```

Extensions answering no candidate: booking-01 `4b.2a` (self-pay), booking-02 `1a` (wanted time is full), changes-02 `2a.3a` (card declined) and `2a.3b` (fee override), schedule-01 `1a` (closing hours), visits-02 `4b` (telehealth) and `4b.3a` (clinician late).

Size: 3 personas, 4 actors, 4 goals, 17 screens (2 external), 5 objects, 4 conditions, 6 rules, 8 use cases, 30 extensions.

## 1. Use case or extension

| Brief item | Options | Taken |
|---|---|---|
| Cancel within 24 h, $40 fee | own use case; extension of Cancel | Extension `2a` of Cancel. The free cancel is the main scenario. |
| Front desk overrides a fee | own use case (front desk's goal); extension | Nested extension `2a.3b` (`mode: after`) inside Cancel. It was the item cut to stay within 8. Cost: it is a front-desk goal buried in a patient use case, it answers no candidate, and its `requires: staff` makes no permission candidate because candidates come from main steps only. |
| Mark a no-show | own use case; extension | Extension `5a` of "Be reminded and turn up" (the patient does not arrive). Same cost as above. |
| Telehealth video link 15 min before | own use case; main scenario of the reminders use case; extension | Extension `4b` (`mode: after`) of the reminders use case. Main scenario is the in-person visit. The spec has no "variant by reason" idea, so the telehealth branch answers no candidate. |
| Join waitlist, and accept an offered slot | two use cases (join; accept offer); one | One use case, four steps, spanning days. Booking's "full" extension ends with `continues` into it. |
| Book on behalf of a patient | own use case; extension of Book; a use case that `include`s Book | Own use case with its own screens. `include` did not fit: different actor, surface and screens. |
| Reschedule | own use case; cancel followed by book | Own use case; the appointment stays `booked` throughout. |
| Insurance check | step inside Book; own use case | Own use case, started by the system after booking. Booking only creates the check (`null → pending`). |
| Reminders | own use case with timer steps; a rule; nothing (background) | Own use case, merged with arrival so it ends in a goal ("turn up"), not in a text message. |
| Set availability | own use case; leave out and accept `slot: null → open` as uncaused | Own use case. |
| "Changed her mind" at a confirm dialog | extension; not modelled | Modelled once (`2a.2a` in Cancel), not elsewhere. No rule in the spec says when to write these. |

## 2. Condition, object state, screen state or persona

| Fact | Options | Taken |
|---|---|---|
| Less than 24 hours before the visit | condition; appointment state (`booked → imminent`, timer); screen state only | Condition `late-change`, with `concerns: ["group:changes"]` to keep it out of the other use cases. Screen states `Appointment:late` and `Cancel appointment:fee-warning` are bound to it. |
| Slot is full | slot state `taken`; unbound screen state; condition | Both: object state `slot:taken` and an unbound screen state `Pick a time:full`. Binding `full` to `object:slot:taken` would have removed the candidate, because the main scenario of Book enters `taken` itself. The unbound state is what produces the "full, go to waitlist" candidate. |
| Slot taken by someone else while confirming | object candidate; unbound screen state | Unbound screen state `Confirm booking:slot-gone`. `object:slot:closed` (clinician withdraws) was folded into the same extension in Book and into a rule elsewhere. |
| No insurance on file | condition; state of the insurance-check object; persona attribute | Condition `no-insurance`, `concerns: ["object:insurance-check"]`. Self-pay is also an object state (`insurance-check:self-pay`). |
| No mobile number, texts opted out | condition; covered by `external:<n>` on the SMS step | Both. Condition `sms-off` (closed by rule) is "can never text"; `external:<n>` is "this text failed". |
| Visit reason (check-up, follow-up, telehealth) | object states; three objects; a condition; text only | Text only, on the appointment's description. Telehealth as a branch has nothing to hang on. |
| Waitlist offer declined | state `declined`; transition back to `waiting` | Transition `offered → waiting` (she stays on the list). So "declines" is not a candidate. |
| 30-minute expiry, no cancellation before the day | timer transitions; `silent:<n>` | Timer transitions (`offered → expired`, `waiting → lapsed`). `silent:` never fires here: the patient acts before and after, so there is no hand-off between personas. |
| Patient who does not turn up | `silent:<n>`; object state `no-show` | Object state. I removed a "patient arrives" step because it produced `silent:` on the front-desk step, the wrong way round. |
| Front desk, clinician | personas with roles; one "staff" persona with two roles; actors | Two personas, each with one role (`staff`, `clinician`). Patient has no roles. |
| "Other patient who cancels" in the waitlist | second patient persona; `system` | `system` step. A second patient persona would have created `silent:` candidates and a persona with no goals. |

## 3. Actor kinds

| Actor | Options | Taken |
|---|---|---|
| Insurer | external | `external`. |
| SMS | external carrier; part of `system` | `external` (`sms`). Each delivery is its own step, so every text produces `external:<n>`. |
| Card processor | external; `system` | `external` (`payments`). It appears only in extension steps, so it makes no candidate. |
| Video provider | external actor; external screen only | External screen `Video visit` only; no actor. |
| Time (2 days, 2 hours, 15 min, 30 min) | `timer` actor steps; `cause: timer` transitions; text | Both. A `clock` actor does the "it is two days before" steps; expiry and lapse are `cause: timer` transitions, and the `clock` actor also performs them in the extensions. The spec gives timer actors no candidate kind, so the clock steps generate nothing. |
| Insurer's answer: who causes the transition | `cause: external` on the transition; an insurer step with `cause: actor` | Insurer step, default cause. With `cause: external` it would never be uncaused and would produce candidates wherever the check is pending. |

## 4. Screens and screen states

- A screen has one surface, but the patient app is "web and phone". Taken: patient screens are `phone` only; staff and clinician screens are `web`. Patient-on-web is not modelled.
- SMS: surface `sms` with one screen `Text message`, marked `external: true` (the messaging app is not the product's). Alternative was no screen at all on SMS steps.
- States that a list-style screen could have (empty Home, loading, errors) were left out; each unbound state becomes a candidate in every use case that shows the screen. Only states an extension needs were added.
- To avoid a "join ready" state on `Appointment` becoming a candidate in three use cases, the telehealth lobby is its own screen (`Join visit`).
- Bound states used heavily (12 of 17 non-default states) to keep candidates down. A state bound to a condition (`Appointment:late`) is not reached by entering anything, so an extension step must show it explicitly; a state bound to an object state is reached without any step showing it. I relied on both.
- `Confirm booking` is reused for reschedule; `Pick a time:full` is the starting screen of the waitlist use case.
- All screens `status: missing`.
- Steps by `system` or `clock` with nothing on anyone's screen have no `screen` at all. The spec does not say whether that is allowed.

## 5. Anchoring and step fields

- `screen`/`screenState` is where the actor acts; `ends` is where it leaves them. Followed as written. For steps by `sms`, `insurer`, `payments`, `clock`, I set `viewer` and put the screen the viewer sees as `screen` (there is no "where it acts").
- `objects` on a step: listed where the step reads or depends on the object, not only where it changes it. This choice sets the anchor and which states are "one transition away", and the spec gives no test for "touches". Example: Reschedule step 1 lists `appointment`, so the `cancelled/completed/no-show` candidates anchor at step 1.
- Two instances of one object (old and new slot in Reschedule; the slot being closed in Availability while `start` says `null`). Taken: `start.objects.slot` is the new slot; the old one is mentioned in response text; extension transitions give `from` explicitly.
- Transition with `from` omitted (`fee → waived` in the override): used so one step covers both `due → waived` and `paid → waived`. The spec reads two ways: "from is the current state in the scenario" and "takes any transition to its to".
- `at: "*"` for offline in Book; id written `*a` (the spec gives no id form for `*` or range extensions).
- Nested extensions used seven times (`4b.2a`; `2a.2a`, `2a.3a`, `2a.3b` in Cancel; `2a.2a` in the insurance check; `1a.1a`; `4b.3a`); rejoin to a nested step id (`"rejoin": "4b.4"`) used once.
- Extension `candidates` listed only for keys not derivable from steps (`condition:*` not bound to a shown state, `external:<n>`).

## 6. Decisions and rules

- Zero open candidates: I decided everything, as an owner finishing a pass would. Another modeller might leave real questions open (for example, whether a late reschedule is charged).
- Owner calls not in the brief: rescheduling inside 24 h is blocked in the app (call the desk); no-show carries no fee; declining an offer keeps the patient on the waitlist; expiry removes them; accepting an offer never asks for insurance; a declined card leaves the fee owed; clinicians cannot close hours with booked visits.
- Rule or per-use-case decision: used rules for `offline`, `sms-off`, `slot:closed`, `appointment:cancelled` (scoped to group `visits`), `appointment:completed`, `appointment:no-show`. A rule's `decides` is one key or pattern, so "visit is over" needed two rules; `object:appointment:*` would also have swallowed `cancelled`.
- `handled` versus `rule` for the same fact: Book handles `slot:closed` with an extension; the two other use cases take the rule. No-show is a rule everywhere and `handled` in the reminders use case (decision overrides rule).
- `elsewhere` used twice (`appointment:cancelled` in Reschedule, `slot:offered` in Cancel), where an extension ending in `continues` would also have fitted.
- `permission:5` in the reminders use case is noise from putting a front-desk step in a patient goal; closed as not applicable. In "Book for a patient" I listed only `frontdesk` in `personas`, which avoids the same candidate.
- Unconfirmed: every `frequency` is `{"cadence", "by": "claude", "confirmed": false}`. The spec's example uses `"unconfirmed": true`, its text uses `by`/`confirmed`; I followed the text. All decisions are `by: owner`.

## 7. Things with no home in the model

- The numbers ($40, 24 h, 30 min, 2 days, 2 h, 15 min) live only in step and rule text. A rule must `decide` a candidate, so "late cancel costs $40" could not be a rule.
- Use-case `personas` versus goal `personas`: the reminders use case lists three personas under a patient-only goal. The spec does not say which is authoritative.
- A system-triggered use case (insurance check) needs a persona and goal; I gave it to the front desk ("keep the schedule accurate and paid for").
- `project.json` top-level shape beyond the spec's "additions" (surfaces, groups, version) copied from the existing todo example.
