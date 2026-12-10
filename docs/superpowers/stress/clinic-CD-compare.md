# Clinic C vs D (rev 3, independent modellers, same brief)

## Converged
- Same 9 use cases; both dropped "book on behalf"; both folded telehealth link into Reminders as a `mode: after` extension with `variants.reason`.
- Appointment states identical: booked, within-24h (timer), cancelled, attended, no-show.
- Fee as its own object; fee override its own use case reached by `continues`.
- Waitlist entry with a 30-minute timer `offered -> expired`.
- 13 screens each.

## Diverged
- Slot: C open/full; D adds `held`.
- Coverage: C unverified/verified/rejected; D pending/verified/rejected/unanswered.
- Conditions: C only `self-pay`; D offline, no-mobile, uninsured. Biggest driver of the 52 vs 73 candidate gap.
- Reschedule: C self-transition booked->booked; D no appointment transition, two slot instances.
- "Another patient cancels": C actor `another-patient` (kind person); D system step.
- Offline: D closes with a rule; spec guide says product-wide extension. Spec contradicts itself.

## Spec gaps both hit (fix in rev 4)
1. An extension has no start state of its own (C14, D23): both faked it with a transition on the first step.
2. No `silent:` for a second person of the same persona (C noise, D16): personas have no instances; a previous-step viewer counts as present.
3. `surfaces` shape undefined (C19, D25).
4. Default actor/viewer/screen for an extension's first step undefined (C20, D34).
5. Self-transitions not covered (C13, D13).
6. Reminders: timer steps that change no object; "wait" row and "object state" row pull apart (C9, D6).
7. "Already there" from `none` is noise (C; also small-v3).
8. Three ways to mark handled: `on`, `answers`, first step (D32).
9. `ask:false` still counts as unreached (D30).
10. `continues` for same persona/goal and for occasional hand-offs (D3, D4).
11. Inputs: are picks from a list inputs? (D28)
12. Which conditions to consider: no checklist (C17).
