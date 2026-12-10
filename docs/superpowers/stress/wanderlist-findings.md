# Stress test: a Wanderlog-like trip planner ("Wanderlist") in the product model

Model files: `/tmp/claude-0/s/790147121819/scratchpad/stress/wanderlist/.journeys/` (`project.json`, ten files in `use-cases/`).
The spec's rules were applied by a script that follows it literally (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools/compute.py`), with the guesses in section 2. Every number below comes from that script run on these files. There is no validator to test against.

Size of the model: 3 personas, 5 goals, 18 screens with 70 states, 8 objects with 41 states and 66 transitions, 8 conditions, 4 rules, 10 use cases with 43 main steps, 79 extensions (2 nested) holding 97 more steps, and so 89 derived scenarios.

## 1. Where the model could not express something

**1.1 Two people acting at the same moment.**
`uc-plan-02` is "Two people rearrange the same day at once". Steps are one ordered list with one actor each, so "at once" exists only in the words:
extension 2a, `"at": 2, "when": "Ana is dragging the same item to Day 4 at that moment."`, with two steps, "Drop the item on Day 3." and "Drop the item on Day 4, half a second later."
and 4a: "Ben adds Belém Tower to Day 2 in the same second", with my note "Two actors each doing step 4. The steps are one ordered list; 'at the same moment' is only in the words."
Three things are lost: (a) the other order of the same two actions, which is a different result under last-write-wins, would be a second extension that looks unrelated; (b) each step shows one screen on one surface, but a concurrent edit is interesting on *both* devices: step 3 shows Ana's laptop, and what Ben's phone shows at that instant has no place; (c) `surface: "phone"` does not say whose phone. In `uc-road-02` step 4 the "phone" is Ben's, in step 3 it is Ana's.
Needs: a step that can hold a view per actor (`views: [{ actor, surface, screen, screenState }]`), and a way to mark two steps as unordered.

**1.2 Changes that are not a change of state.**
Most of what collaborators do is edit attributes: move an item to another day (`uc-plan-02` step 2, note: "The item changes day, not state. Transitions cannot show it."), change an amount (`uc-money-01` 4a: "An edit that changes no state."), move a flight's time. The Object page, uncaused transitions and candidates see only states, so the product's central activity is invisible to all derived data. I was tempted to invent states (`moved`, `edited`) to make it show.
Needs: a step being able to say it *changes* an object (`changes: ["item.day"]`) apart from reading it, with "someone else changed the same thing" derived from two steps that change the same field.

**1.3 States nobody causes: the clock, and another person elsewhere.**
- The trip becomes `in-progress` at midnight in Lisbon and `past` after the last day. I hung `planning → in-progress` on Ana opening the app (`uc-road-02` step 1, note: "Nobody did that; it is put on this step so it is not 'uncaused'.") and left `in-progress → past` uncaused.
- Ana's offline copy becomes `stale` when Ben saves on his phone in a different use case. `uc-road-01` 2b puts `fresh → stale` on Ana opening the trip, with the note "The step that shows it is not the step that caused it."
- An invite expires on day 7; the transition sits on Ben's tap on day 9 (`uc-plan-01` 3b).
- Rui finds a guide removed; `published → unpublished` is Ana's act a week earlier in a flow I did not write, and it sits on Rui's step (`uc-guide-01` 3a).
Needs: `cause` on a transition (`actor`, `timer`, `external`, `derived from <object>`), so that these are not reported as uncaused and not faked.

**1.4 A condition that is the main scenario.**
`uc-road-01` is about being offline, so `condition:offline` has no extension to name; it stayed open until I wrote `not-applicable: "Reached by the main scenario."`, which is false on its face. `uc-guide-01` is written for a signed-out reader; the `signed-out` candidate is "handled" by extension 4a, which is the signed-*in* case. Conditions have a polarity the model does not record.
Needs: a use case declaring the conditions it assumes (`given: ["offline"]`); the candidate then becomes the opposite.

**1.5 One object per device, per person, per trip.**
`offline-copy` is one phone's copy of one trip. `uc-res-02` 2b and `uc-road-02` 4a are about Ben's copy; `uc-road-01` is about Ana's. A `membership` is one person on one trip; `uc-plan-01` 3c creates two memberships from one invite. The transitions cannot say whose.

**1.6 Collections.**
- A trip is a list of days, a day a list of items. There is no day in the model; `uc-plan-03` step 3 is "Add four more places the same way." with the note "There is no way to say 'repeat'."
- `uc-money-02` step 2 settles 23 expenses in one tap (`expense: logged → settled`, once). The thing really being acted on, a payment between two people, is not an object; a part payment (2a) leaves "some of the 23 expenses settled and some not, or one part-settled".
- `uc-res-01` 2f: one forwarded email becomes five reservations; two of them fall outside the trip.
- `uc-road-01` 5b: three of five pending changes sync. The copy is `pending-changes` before and after.
15 of 89 derived scenarios fail a simple "do the transitions chain" check for these reasons, 8 of them in `uc-plan-03`.

**1.7 Other systems that are slow, wrong or silent.**
The email reader, the airline, the maps and routes provider. All are `system`.
- Slow: `uc-res-01` 2e (the reading queue is 20 minutes behind) was only writable because I had given `Import inbox` a `processing` state.
- Wrong: 2b (05/12), `uc-res-02` 1c (a change read as a new booking, so two flights home).
- Silent: `uc-res-02` 1a, the airline tells Ana only in its own app. The real branch is that *nothing happens* and the trip is wrong. I wrote the case where Ana notices, with the note "There is no step for something that does not happen."
- A step done in someone else's software: forwarding from Ana's own mail app (`uc-res-01` step 1) is on surface `email` with no screen and an empty response. The README says a thing done away from every surface is not a step, but this is the step that creates the reservation.

**1.8 Time zones.**
The only hook is a condition, `device-tz-differs`, scoped by surface. It became a candidate in all 10 use cases and the rule `r-place-time` decided it in 8, including settling expenses and publishing a guide, where it means nothing. The cases that are actually hard had no candidate and are plain extensions: a flight that leaves the evening before Day 1 and lands the next morning (`uc-res-01` 4a), "today" for a phone still on New York time (`uc-road-01` 2c, `uc-road-02` 1a). A trip that crosses zones mid-way I did not manage to place at all.
Needs: nothing special for time zones, but conditions scoped to objects or fields ("anything showing a time").

**1.9 Permission.**
Owner, editor, viewer. I modelled it as `membership` states, which works for viewer (`uc-plan-02` 2c). It fails for "only the owner can publish" (`uc-guide-01` 1a) and "who may mark a debt paid" (`uc-money-02` 2b): I tagged those `persona:ben`, and the script reports both as stale decisions, because Ben is either not on the goal or already on the use case, so `persona:ben` is not a candidate there. The persona rule produced 12 candidates in this model; none of the three I triaged led to a real branch, and the two real permission branches are ones it did not produce.

**1.10 People who are not personas.**
Cleo joins through a forwarded link (`uc-plan-01` 3c, actor `system`), is a name in a split (`uc-money-01` 2b) and leaves owing money (`uc-money-02` 1a).

**1.11 A choice early that changes a later step.**
`uc-plan-01` 2a: Ana picks Can view. The only difference is at step 4 (`invited → viewer`, not `editor`). An extension at 2 cannot rejoin 3, because step 4 would then make Ben an editor. Note in the file: "it had to repeat steps 3 and 4."

**1.12 A rule that contradicts an extension.**
`r-last-write` ("the later save wins") decides `condition:other-editor`. `uc-road-01` 5a is a conflict sheet where Ana chooses, the opposite. Both stand; the status of the candidate there is `rule(r-last-write)`. In `uc-money-01` last-write-wins is simply wrong (3a: two people log the same dinner, and it is counted twice).

## 2. Where the spec is ambiguous (and what I guessed)

1. **`screen` is where the step starts, or where it ends?** The README says starts; the spec's example extension uses the result. I mixed, as the example does: main steps mostly start screens, steps that push a change to another device name what that device then shows. See 4.2.
2. **An extension replaces step `at`.** Followed; see 4.1 for where that is wrong.
3. **Extension steps add candidates.** Guess: yes. This matters much more here than in the store model: 318 candidates from main steps only, 397 with extensions (+25%).
4. **"Persona with more than one role."** No such field; I added `roles` to Ana ("organiser (owner)", "traveller").
5. **No `screenState` means the default state.**
6. **Creation is `"from": null`.**
7. **A state the main scenario reaches** gets `not-applicable`, reason "Reached by the main scenario." (also used for 1.4).
8. **`handled` names one extension.** `condition:weak-signal` in `uc-road-01` is handled by 1c and 5b; the file records 1c.
9. **A nested extension may rejoin a main step.**
10. **A transition placed on a step that only reveals it** (1.3). Guess: allowed. The spec says "an object transition is uncaused when no step … lists it", so listing is all that counts.
11. **A transition the object does not declare.** `uc-road-01` 5c wanted `pending-changes → none` (removed from the trip while offline). `validate` makes an unknown transition an error, so a step cannot propose one; I used the nearest declared one, which is wrong.
12. **A rule decides one key.** `r-deleted-trip` is about the trip, its guide and every member's copy. I could point it at one.
13. **Unconfirmed frequency**: `unconfirmed: true` (example) or `by/confirmed` (text). Used the second.
14. **An actor outside the use case's personas** in an extension (Ben in `uc-guide-01`). Allowed.
15. **Is a goal's persona list the only source of persona candidates?** Yes by the text. Rui is on one goal, so he is never a candidate anywhere else.

## 3. Scale

| Use case | Main steps | Extensions | Candidates | object / screen / condition / persona | Open after writing the extensions |
|---|---|---|---|---|---|
| uc-plan-01 | 4 | 8 | 37 | 11 / 17 / 8 / 1 | 24 |
| uc-plan-02 | 5 | 8 | 45 | 27 / 9 / 8 / 1 | 34 |
| uc-plan-03 | 5 | 9 | 43 | 16 / 17 / 8 / 2 | 31 |
| uc-res-01 | 4 | 8 | 38 | 12 / 17 / 8 / 1 | 26 |
| uc-res-02 | 4 | 7 | 41 | 18 / 14 / 8 / 1 | 32 |
| uc-road-01 | 5 | 11 | 57 | 26 / 21 / 8 / 2 | 42 |
| uc-road-02 | 4 | 9 | 45 | 27 / 9 / 8 / 1 | 36 |
| uc-money-01 | 4 | 6 | 26 | 11 / 6 / 8 / 1 | 17 |
| uc-money-02 | 3 | 6 | 33 | 16 / 8 / 8 / 1 | 26 |
| uc-guide-01 | 5 | 7 | 32 | 13 / 12 / 6 / 1 | 21 |
| **Total** | 43 | 79 | **397** | 177 / 130 / 78 / 12 | **289** |

73% open after writing 79 extensions. 20 of the 79 extensions answer no candidate.

**Noise against real.** Hand triage of `uc-road-01` and `uc-plan-02` (appendix), 102 candidates:

| Verdict | Count |
|---|---|
| Already decided when the extensions were written (20 handled, 6 by rule) | 26 |
| Noise | 42 |
| The state or condition the main scenario itself reaches | 18 |
| Same branch as another candidate | 7 |
| Real, but another use case's | 1 |
| **Real and not yet written** | **8** |

8 of 76 open ones were real (11%), the same rate as the store model. The eight: a route that is stale or missing offline, a viewer trying to tick Visited offline, other people's changes arriving at sync, searching while offline, the sign-in expiring during days offline, Ben's move undoing Ana's optimised order, the routes provider failing after someone else's move.

Where the noise comes from here:
- **The Itinerary screen is in every use case** and has seven non-default states, so 7 screen candidates arrive with it each time. `uc-plan-02` touches a reservation once (to clash with it) and inherits its 7 states.
- **Conditions**: all 8 are candidates in 9 or 10 of the 10 use cases. `free-plan` and `maps-down` have to be answered for settling up.
- **Extensions feeding candidates**: 79 candidates (20%) exist only because an extension step touched something. `uc-road-02`'s extensions touch `reservation` and `offline-copy`; that added 13 object candidates, and 12 open ones have no main step to anchor to.

**The Inbox.** 289 open branches + 4 unconfirmed decisions + 10 unconfirmed frequencies + 7 unreached + 18 uncaused = **328 rows**; 262 after I triaged two use cases by hand.

**The Map.** `uc-res-01` has six extension lanes at step 2 (the reader) before any open candidates; `uc-road-02` has five at step 2 plus 13 open. Across the ten use cases 44 open candidates have no main-step anchor.

**The file.** `uc-road-01.json` after triage: 91 lines of steps, 323 of extensions, 232 of decisions.

**Verdict.** The same as for the store: the rule surfaces a real gap about once in ten rows and buries it. It is also aimed at the wrong thing for this product: the hard branches here are about *who else* and *when* (1.1 to 1.3), and no candidate type speaks of either except the single blunt condition `other-editor`, which a rule then closed in 5 use cases at once.

## 4. Derived data that came out wrong or useless

**4.1 Scenarios.**
- `uc-road-01` 2a, "She never downloaded the trip", derives to `1 → 2a.1 → 2a.2`: step 1 is the download. An extension that is really a different starting state cannot drop an earlier step.
- 1c (wifi drops at 60%) rejoins 1 and derives to `1c.1 → 1 → 2 → …`: the stall comes *before* the tap on Download that it interrupts, because an extension replaces its step and a rejoin replays it.
- `uc-plan-02` 2b.3a (Ana discards her note) derives to "⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told." The outcome after a rejoin is always the main one.
- `uc-plan-02` 1a derives to the single step `1a.1`; it was anchored at 1 only because `at` could not say "any time Ben acts".
- No scenario has both people's edits in the other order (1.1).

**4.2 Unreached screen states (7 of 70).**
- Three are end states of a step that the next step does not start on: `Offline download: done`, `Invite sheet: sent`, `Email: reservation-changed` (the email exists; the main scenario shows the push instead).
- Two are honest small gaps: `Trips: empty`, `Budget: empty` (first run).
- `Import inbox: instructions` is the default state of a screen whose use case starts in the mail app.
- `Map: no-route` is in fact covered by `uc-plan-03` 4a, which shows it on the Itinerary screen.
So one or two of seven deserve a row.

**4.3 Uncaused transitions (18 of 66).** This list is the most misleading output in the model:
- 1 is the clock: `trip: in-progress → past`.
- 15 are ordinary edits that nobody would write a use case for (`item: unscheduled → scheduled`, `membership: editor → viewer`, `expense: logged → deleted`, `trip: past → archived`).
- 2 are the phone catching up with the server (`offline-copy: stale → fresh`).
And the "caused" ones include the four I planted on the wrong step (1.3). The action offered is "Propose use case, Add a rule, Remove the transition". For `in-progress → past` none of the three is right.

**4.4 Stale decisions.** Two warnings, both for `persona:ben`, both on real branches (1.9). The warning reads as an error in my file; it is a hole in the candidate rule.

**4.5 Rules as decisions.** `r-place-time` shows 8 use cases as decided for time zones. That is the Coverage screen saying time zones are handled in 8 places, on the strength of one sentence, while the actual time-zone branches sit in extensions that no candidate points to.

## 5. Ranked spec changes

1. **Narrow the candidate rule and stop extensions feeding it.** Evidence: 397 candidates, 73% open, 11% of open ones real; +25% candidates from extension steps; 44 open candidates with no anchor. Candidates from main steps only; object states limited to those reachable around the step's own transition; conditions scoped to objects or screens; main-scenario states and assumed conditions (`given`) excluded.
2. **Give transitions a cause, and steps a "changes" list.** Evidence: 1.2, 1.3, 4.3. 18 uncaused of 66 with perhaps 2 worth a row; four transitions faked onto revealing steps; item moves and expense edits invisible. `cause: actor | timer | external | derived`; `changes: ["item.day"]` on steps.
3. **Model concurrency directly.** Evidence: 1.1; the whole of `uc-plan-02`, plus 9 other extensions across 7 use cases whose condition is that someone else acted at, or just before, the same time ("while…", "a moment before…", "already…"). Per-actor views on a step; an "unordered with" mark; and a derived candidate "another actor changes the same object between these two steps", in place of a project-wide condition.
4. **Instances and collections.** Evidence: 1.5, 1.6; 15 of 89 scenarios do not chain. Named instances on steps; a `many` marker on an object within a use case with standard candidates (none, one, many, some succeed and some fail).
5. **Decide what `screen` on a step means and count end states as reached.** Evidence: section 2 item 1; 3 of 7 unreached states are end states.
6. **Scenario derivation: `after` as well as `instead`, alternative starts, and an outcome per scenario.** Evidence: 4.1. An extension should say whether it replaces or follows its step; a "different start" should be a variant of `start`, not an extension at step 1; a rejoining extension should be able to state its own outcome.
7. **Rules with scope, and several keys.** Evidence: 1.12, 4.5; `r-last-write` closing a candidate where the use case does the opposite.
8. **External actors.** Evidence: 1.7. Named, with slow / wrong / silent as the candidates they bring to the steps that use them. "Silent" needs a step kind for "nothing happens and the model is now wrong".
9. **Permission as a first-class candidate source** (an action on a step, and who may do it), replacing the persona rule. Evidence: 1.9, 4.4.

## Appendix: full candidate lists and scenarios for two use cases

### uc-plan-02: Two people rearrange the same day at once

Candidates: 45. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.

| # | Candidate | Status per spec | Verdict |
|---|---|---|---|
| 1 | `object:trip:planning` | not-applicable | main scenario |
| 2 | `object:trip:in-progress` | not-applicable | noise |
| 3 | `object:trip:past` | not-applicable | noise |
| 4 | `object:trip:archived` | not-applicable | noise |
| 5 | `object:trip:deleted` | rule(r-deleted-trip) | decided by a project rule |
| 6 | `object:item:unscheduled` | not-applicable | noise |
| 7 | `object:item:scheduled` | not-applicable | main scenario |
| 8 | `object:item:visited` | not-applicable | noise |
| 9 | `object:item:skipped` | not-applicable | noise |
| 10 | `object:item:removed` | handled(2b) | handled when the extensions were written |
| 11 | `object:route:computed` | not-applicable | main scenario |
| 12 | `object:route:optimized` | open | real and unwritten (left open) |
| 13 | `object:route:stale` | not-applicable | main scenario |
| 14 | `object:route:unavailable` | not-applicable | noise |
| 15 | `object:membership:invited` | not-applicable | noise |
| 16 | `object:membership:editor` | not-applicable | main scenario |
| 17 | `object:membership:viewer` | handled(2c) | handled when the extensions were written |
| 18 | `object:membership:left` | not-applicable | noise |
| 19 | `object:membership:removed` | rule(r-removed-member) | decided by a project rule |
| 20 | `object:membership:expired` | not-applicable | noise |
| 21 | `object:reservation:received` | not-applicable | noise |
| 22 | `object:reservation:parsed` | not-applicable | noise |
| 23 | `object:reservation:needs-review` | not-applicable | noise |
| 24 | `object:reservation:failed` | not-applicable | noise |
| 25 | `object:reservation:confirmed` | handled(4b) | duplicate of a handled candidate |
| 26 | `object:reservation:changed` | not-applicable | noise |
| 27 | `object:reservation:cancelled` | not-applicable | noise |
| 28 | `screen:Itinerary:empty-day` | not-applicable | noise |
| 29 | `screen:Itinerary:read-only` | handled(2c) | handled when the extensions were written |
| 30 | `screen:Itinerary:offline` | handled(3a) | duplicate of a handled candidate |
| 31 | `screen:Itinerary:conflict-banner` | handled(2a) | handled when the extensions were written |
| 32 | `screen:Itinerary:changed-by-other` | not-applicable UNCONFIRMED | handled when the extensions were written |
| 33 | `screen:Itinerary:time-clash` | handled(4b) | handled when the extensions were written |
| 34 | `screen:Itinerary:reservation-changed` | not-applicable | noise |
| 35 | `screen:Trips:empty` | not-applicable | noise |
| 36 | `screen:Trips:offline` | not-applicable | noise |
| 37 | `condition:offline` | handled(3a) | handled when the extensions were written |
| 38 | `condition:weak-signal` | handled(3a) | duplicate of a handled candidate |
| 39 | `condition:other-editor` | handled(2a) | handled when the extensions were written |
| 40 | `condition:device-tz-differs` | rule(r-place-time) | decided by a project rule |
| 41 | `condition:free-plan` | not-applicable | noise |
| 42 | `condition:signed-out` | not-applicable | noise |
| 43 | `condition:maps-down` | open | real and unwritten (left open) |
| 44 | `condition:notifications-off` | not-applicable | noise |
| 45 | `persona:ana` | not-applicable | noise |

Tally: noise: 24; handled when the extensions were written: 8; main scenario: 5; decided by a project rule: 3; duplicate of a handled candidate: 3; real and unwritten (left open): 2.

Derived scenarios (9):

```
main    1 → 2 → 3 → 4 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
2a      1 → 2a.1 → 2a.2 → 4 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
2b      1 → 2b.1 → 2b.2 → 2b.3 → 4 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
2b.3a   1 → 2b.1 → 2b.2 → 2b.3a.1 → 4 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
2c      1 → 2c.1   ⇒ failure: Ben's change is not made.
3a      1 → 2 → 3a.1 → 3a.2 → 3a.3 → 4 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
4a      1 → 2 → 3 → 4a.1 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
4b      1 → 2 → 3 → 4b.1 → 5   ⇒ success: Both see the same Day 2 and Day 3, and neither lost an edit without being told.
1a      1a.1   ⇒ failure: Ben's change is not made.
```

### uc-road-01: Download the trip and use it without signal

Candidates: 57. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.

| # | Candidate | Status per spec | Verdict |
|---|---|---|---|
| 1 | `object:offline-copy:none` | handled(2a) | handled when the extensions were written |
| 2 | `object:offline-copy:downloading` | not-applicable | main scenario |
| 3 | `object:offline-copy:fresh` | not-applicable | main scenario |
| 4 | `object:offline-copy:stale` | handled(2b) | handled when the extensions were written |
| 5 | `object:offline-copy:pending-changes` | not-applicable | main scenario |
| 6 | `object:offline-copy:conflicted` | handled(5a) | handled when the extensions were written |
| 7 | `object:trip:planning` | not-applicable | noise |
| 8 | `object:trip:in-progress` | not-applicable | main scenario |
| 9 | `object:trip:past` | not-applicable | noise |
| 10 | `object:trip:archived` | not-applicable | noise |
| 11 | `object:trip:deleted` | rule(r-deleted-trip) | decided by a project rule |
| 12 | `object:item:unscheduled` | not-applicable | noise |
| 13 | `object:item:scheduled` | not-applicable | main scenario |
| 14 | `object:item:visited` | not-applicable | main scenario |
| 15 | `object:item:skipped` | not-applicable | noise |
| 16 | `object:item:removed` | handled(5a.1a) | handled when the extensions were written |
| 17 | `object:route:computed` | not-applicable | main scenario |
| 18 | `object:route:optimized` | not-applicable | noise |
| 19 | `object:route:stale` | open | real and unwritten (left open) |
| 20 | `object:route:unavailable` | open | real and unwritten (left open) |
| 21 | `object:membership:invited` | not-applicable | noise |
| 22 | `object:membership:editor` | not-applicable | main scenario |
| 23 | `object:membership:viewer` | open | real and unwritten (left open) |
| 24 | `object:membership:left` | not-applicable | noise |
| 25 | `object:membership:removed` | rule(r-removed-member) | decided by a project rule |
| 26 | `object:membership:expired` | not-applicable | noise |
| 27 | `screen:Offline download:downloading` | handled(1c) | duplicate of a handled candidate |
| 28 | `screen:Offline download:done` | not-applicable | main scenario |
| 29 | `screen:Offline download:no-space` | handled(1a) | handled when the extensions were written |
| 30 | `screen:Offline download:paywall` | handled(1b) | handled when the extensions were written |
| 31 | `screen:Trips:empty` | not-applicable | noise |
| 32 | `screen:Trips:offline` | not-applicable | main scenario |
| 33 | `screen:Itinerary:empty-day` | not-applicable | noise |
| 34 | `screen:Itinerary:read-only` | open | duplicate of another open candidate |
| 35 | `screen:Itinerary:offline` | not-applicable | main scenario |
| 36 | `screen:Itinerary:conflict-banner` | handled(5a) | duplicate of a handled candidate |
| 37 | `screen:Itinerary:changed-by-other` | open | real and unwritten (left open) |
| 38 | `screen:Itinerary:time-clash` | not-applicable | noise |
| 39 | `screen:Itinerary:reservation-changed` | not-applicable | real but another use case's |
| 40 | `screen:Map:route` | not-applicable | main scenario |
| 41 | `screen:Map:no-route` | open | duplicate of another open candidate |
| 42 | `screen:Map:offline-no-tiles` | handled(2a) | handled when the extensions were written |
| 43 | `screen:Map:search-failed` | open | real and unwritten (left open) |
| 44 | `screen:Place sheet:closed-that-day` | not-applicable | noise |
| 45 | `screen:Place sheet:already-on-trip` | not-applicable | noise |
| 46 | `screen:Place sheet:offline-no-details` | handled(3a) | handled when the extensions were written |
| 47 | `screen:Sync conflicts:orphan-note` | handled(5a.1a) | handled when the extensions were written |
| 48 | `condition:offline` | not-applicable | main scenario |
| 49 | `condition:weak-signal` | handled(1c) | handled when the extensions were written |
| 50 | `condition:other-editor` | rule(r-last-write) | decided by a project rule |
| 51 | `condition:device-tz-differs` | handled(2c) | handled when the extensions were written |
| 52 | `condition:free-plan` | handled(1b) | handled when the extensions were written |
| 53 | `condition:signed-out` | open | real and unwritten (left open) |
| 54 | `condition:maps-down` | not-applicable | noise |
| 55 | `condition:notifications-off` | not-applicable | noise |
| 56 | `persona:ben` | not-applicable | noise |
| 57 | `persona:ana` | not-applicable | noise |

Tally: noise: 18; main scenario: 13; handled when the extensions were written: 12; real and unwritten (left open): 6; decided by a project rule: 3; duplicate of a handled candidate: 2; duplicate of another open candidate: 2; real but another use case's: 1.

Derived scenarios (12):

```
main    1 → 2 → 3 → 4 → 5   ⇒ success: She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.
1a      1a.1   ⇒ failure: No offline copy.
1b      1b.1   ⇒ failure: No offline copy.
1c      1c.1 → 1 → 2 → 3 → 4 → 5   ⇒ success: She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.
2a      1 → 2a.1 → 2a.2   ⇒ failure: She has the name and address only.
2b      1 → 2b.1 → 3 → 4 → 5   ⇒ success: She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.
2c      1 → 2c.1 → 3 → 4 → 5   ⇒ success: She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.
3a      1 → 2 → 3a.1 → 4 → 5   ⇒ success: She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.
5a      1 → 2 → 3 → 4 → 5a.1 → 5a.2   ⇒ success: Synced, with one choice made.
5a.1a   1 → 2 → 3 → 4 → 5a.1a.1   ⇒ success: Synced; the visit is not recorded.
5b      1 → 2 → 3 → 4 → 5b.1 → 5   ⇒ success: She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.
5c      1 → 2 → 3 → 4 → 5c.1   ⇒ failure: Her changes are dropped.
```
