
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
