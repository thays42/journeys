# Holdout: fitness tracker ("Stride") against spec revision 4

Files: `before/.journeys` (my own judgment, frozen), `.journeys` (after triage).
`build_before.py` wrote the before model. `triage.py` is every change made in step 3. `check_refs.py` is my own reference check (see "Script and spec disagree", 7).
Size: 12 goal-level use cases plus 1 sub-function (`uc-upload-01`). That is one file over the brief's 12.

## 1. Numbers

Before = `derive4.py before/.journeys --raw`. After = `derive4.py .journeys`.

| | Before | After |
|---|---|---|
| Candidates | 204 | 199 |
| Open | 114 | 0 |
| Handled by an extension | 90 | 116 |
| Not applicable / elsewhere / rule | 0 / 0 / 0 | 22 / 10 / 51 |
| Extensions | 119 | 132 |
| Unpredicted | 35 | 34 |
| Unreached screen states | 5 | 0 |
| Uncaused transitions | 12 | 7 |
| Warnings | 0 | 0 |
| Stale decisions, unscoped conditions | 0, 0 | 0, 0 |

Step 2 fixes: none. The script reported no warning. It cannot report unknown references (see 7 below), so I checked them myself; none.

What the 114 open candidates turned into:

- 26 handled. About 15 were new to me. The rest were extensions I had already written that the script did not credit (4 because it ignores `start`, 3 "take it back" keys, some folded into an existing extension with `answers`).
- 51 closed by 6 rules. 22 not applicable. 10 elsewhere.
- 6 gone: 4 were a script bug (self-transitions), 2 were a screen state I deleted. One new candidate came from a state I added.

So about 13% of the open candidates (15 of 114) told me something new. About 73% (83) were dismissed.
The 5 unreached states and 12 uncaused transitions were worth more per item than the candidates: 4 real extensions came from them (paid analysis, renewal fails, resubscribe after lapse, cancel a running challenge). "Paid analysis" is in the brief and I had missed it entirely.

Read the before "handled 90" with care. At least 6 are coincidence (section 3c).
Read the after "unpredicted 34" with care too: 3 extensions left the list only because I added `answers` to work around the script ignoring `start`.

## 2. Forks: places the spec let me go more than one way

| Fork | What I chose | Did the guide decide it? |
|---|---|---|
| No GPS signal: condition, external actor with `askOnce`, or `mode` object | External actor `gps`, `askOnce` | No. All three rows of the guide fit. It is "a fact about the world", "an engine called at many steps" and "a connection". |
| Offline: condition or `mode` object | Condition | Half. The checklist says condition. The spec's own example of a mode object is "a connection". |
| Heart-rate strap: object, external actor, or both | Both: object `sensor`, mode object `link`, and actor `strap` in `uses` | No. Three things for one strap. |
| Subscription: condition `plan` with values, object with states, or a role with `requires` | Condition `plan` (who is looking) and object `subscription` (trial, grace, lapsed) | The guide says both. "Account-wide fact" means condition. "Something causes the change" means object state. A lapse is both. I had to set both in `start`, and nothing ties them. |
| Who can see an activity: second state set, variant, or condition | A second object `visibility` | No. The spec lists "several state sets on one object" as deferred. A variant fits the save step and nothing else. |
| Sport (run, ride, treadmill) | Variant | Yes. |
| Moderator review: next step in the flagger's use case, or its own use case | A step in `uc-segments-02` | The guide says both. "Someone else must act next: make them the actor" and "another persona for their own goal is its own use case". |
| Safety contact with no account: persona or `person` actor | Persona `jo` | Forced, not decided. A non-persona cannot be a `viewer`, so their screen could not be shown. |
| A start date arriving in the main scenario | A step whose actor is `clock`, taking the timer transition | No. The guide says a timer step is for "nothing changes". It does not say how the main path takes a timer transition. |
| Upload and processing shared by three use cases | Sub-function, included (once with `from`/`to`) | Yes. |
| The save steps reused by the beacon use case | `include` of a goal-level use case with `from`/`to` | Allowed ("usually a sub-function"). Not guided. |
| Session expired on web: condition or product-wide extension | Product-wide extension only | Yes for the form. The checklist says "decide it in project.json" and does not say an extension counts as deciding. |
| First run with no data (checklist) | Not added. Empty feed is a screen state | Yes ("add it or don't"). |
| Another device changes the same thing (checklist) | Condition `other-device`, scoped to `recording` | Yes. But the real effect (a duplicate) shows up at upload, which the scope misses. |
| Offline closed by rule or by extensions | Extension where it changes the path (record, upload, kudos, beacon). One rule for the rest | Yes. |
| Duplicate of an outing | Extension in the sub-function, plus `continues` from the import use case | No. `continues` into a sub-function is not mentioned. |
| An extension that needs two taps before the state shows (address not found, then drop a pin) | Cut into two steps so the first one ends on the state | Yes, but it forces the cut. My natural one-step version did not count. |
| Extension that starts in another state | `start` | Yes. The script does not honour it. |
| Auto-pause: cause `actor` or `derived` | `actor` | No. "Derived" needs an `on` fact and there is none. |
| Rule `decides` with several keys | One rule per key or pattern | Spec says one key or pattern. The script takes a list. |

## 3. Candidates

### a. Real candidates I had not thought of

- `reverse:visibility:followers>public@who`: she goes back to public later. Do past activities follow? A real product decision.
- `external:strap@wstart`, `condition:bluetooth-denied`, `object:sensor:none` (watch ride): no strap at the start. Three keys, one extension.
- `object:recording:discarded` on the watch: discard there.
- `external:sync@grant`: the maker's sign-in fails or grants only part.
- `external:gps` and `condition:offline` in the beacon use case: Jo's page before any position; a start with no data.
- `object:effort:removed` in "see my rank": her own effort was removed.
- `object:activity:deleted` and `object:follow:none` in kudos: gone for other reasons than "made private".
- `external:maps` at route planning: routing does not answer.
- `input:name@set`, `input:target@set`: small, folded into "bad dates".
- From unreached and uncaused, not from candidates: paid analysis, renewal fails, resubscribe, cancel a running challenge.

### b. Noise, by row of the candidate table

Open before, and what happened to them.

| Row | Open | New and real | Noise and why |
|---|---|---|---|
| Screen state bound to an object key | 15 | 0 | All 15. The Activity page binds `queued`, `processing`, `failed`. Every use case that shows a ready activity was asked all three. One rule closed 14. |
| Screen, unbound state | 17 | 2 | "No map" and "No longer available" asked in 7 use cases. `Segment:hazard`, `Notifications:empty` asked wherever the screen appears. A shared screen multiplies its states by its use cases. |
| Condition | 19 | 3 | Scope by `concerns: object:recording` pulled location, storage and other-device into the beacon use case. `actor:push` pulled notifications-off into 5 use cases. Offline on phone was asked in 7 where one sentence answers. `plan=subscriber` asked in 3 where it means nothing. |
| Already moved | 19 | 4 | 4 were the self-transition bug. `visibility` asked for its two other values in 3 use cases. |
| External (mostly `askOnce` push) | 10 | 4 | `external:push` 5 times. `askOnce` makes it once per use case, not once per product. |
| Other ways out | 9 | 1 | `none -> public`, `none -> uploading`, `none -> queued`: alternative ways to create an object, asked at every creation. |
| While held | 5 | 0 | Real questions, but about another use case (effort flagged after upload). All "elsewhere" or rule. |
| Take it back | 5 | 1 | 3 were extensions I had (pause and resume, appeal). They duplicate an "other way out" key for the same transition. |
| Silent | 5 | 0 | All 5. After a `clock` step, after Jo opens the link, and "the last actor never reads the result". |
| Variant | 4 | 0 | All 4. I declared them. Same path. |
| Input | 4 | 2 | Optional post, reply text. |
| Not yet | 2 | 0 | Both. A failure transition back to the start state (`uploading -> queued`) reads as "may still be uploading". `trial -> active` gave "may still be trial". |

### c. Handled by coincidence (before)

- `object:effort:flagged` ("already flagged by someone") was closed by "no note" and "appeal". The real question went unseen until I looked.
- `object:recording:recording` ("resume after Stop") was closed by four extensions whose first step merely sits on the Recording screen. A bound screen state answers its object key just by being the place.
- `object:challenge:upcoming` closed by "nobody joins" the same way.
- `object:follow:blocked` ("blocked before he opens the feed") closed by "she reports and blocks later".
- `object:follow:none` ("declined") also counted "unfollow" and "removed as follower" as predicted.
- One key holds several questions. `silent:jo@watch` is "never acts, or acts late": "never opens" took it, "opens late" stayed unpredicted. `external:store@pay` is "slow, fails, or disagrees": "declined" took it, "charged but not unlocked" stayed unpredicted.

## 4. Extensions the script did not predict (35 before)

Not a spec miss, the script ignores `start` (3): `private-rides`, `no-zone`, `not-public`.

**(a) A rule could predict it (14)**

| Extension | The rule that would |
|---|---|
| `forget` (sensor), `remove-zone`, `disconnect`, `undo-kudos` | "Take it back" for a creation (`none -> x`, and `x -> none` exists). The script skips `from: none`. The spec row does not say to. |
| `delete-comment` | "While held", when the other party is another persona of the same use case. |
| `late-join` | A timer transition the main path takes later may already have happened at an earlier step by a person. |
| `cancel-trial` | An actor transition out of a state the main path ends in. Nothing asks about the end state. |
| `opens-late` | Split `silent:` into "never" and "late", or ask a final state at the other party's step. |
| `not-unlocked` | Split `external:` into "fails" and "disagrees". |
| `deny`, `back-out` | A step on an `external` screen: the person backs out there. |
| `paid-filter` (and `analysis`, added after) | A restriction on the first value of a condition. Only non-first values are asked, so "free user hits the paywall" has no key unless the use case starts as subscriber. |
| `slow` | An object sitting in a middle state inside one step: "it stays there". |
| `phone-away` | A wait on a device, not a party. No `silent:` for a system step. |

After triage, `renewal-fails` joins this class: it hangs off an extension, and candidates come from the main scenario only.

**(b) Only an interview would find it (18)**

`wrong-sport`, `manual` (hand-entered or car rides in a challenge), `late-upload` (a ride from the last day arrives two days later), `many` (six straps in a gym), `work-too` (second zone), `segment-inside` (segments inside the zone leak home), `many-activities`, `backfill` (90 days of imports flooding feeds), `also-recorded`, `watch-only` (no beacon without the phone), `forwarded` (beacon link passed on), `leader-hidden`, `own` (the suspicious effort is hers), `too-many` (flag limit), `batch` (thirty kudos), `no-trial`, `duplicate`, `impossible` (car speeds caught at upload).

These are the product. Most of the safety, fairness and privacy substance is in this list.

## 5. What the model could not express

- **A recording that runs for hours.** It is one step. Everything that happens during it (pause, signal lost, battery, app killed, strap drops, beacon lost, subscription lapses) is an extension at that step ending in `retry`. Two at once (paused and no signal) cannot be said. A scenario is the main path with one extension.
- **Watch and phone at once.** I used a condition `other-device`. Two `recording` instances are possible, but there are no concurrent steps. `views` can show the second screen, but a view makes no candidate and answers none. I had to list `screen:Beacon link:waiting` in `answers` because the state is on Jo's screen.
- **Two state sets on one object.** Activity has upload state and audience. As a second object, `visibility` gave 12 candidates (2 real) and 4 of the 7 remaining uncaused transitions. Nothing says the two belong together.
- **A condition derived from an object.** `plan = free` follows from `subscription: lapsed`. I set both by hand in `start`.
- **Other people's things.** The leader's activity, the rival's effort and my own are one type. Candidates are per type, `start.objects` is per instance. "Her effort" and "the effort she flags" look the same to the rule.
- **Collections.** 2,000 past activities, thirty kudos, a feed, 90 days of imports.
- **Things queued offline.** A kudos given offline and sent later has no state unless kudos gets one.
- **A choice inside an extension.** After a crash: resume or finish what there is. That needs a nested extension, so `recording: interrupted -> stopped` stays uncaused.
- **The same use case on another surface.** Subscribing on the web with a card. Starting the beacon run on the watch. Neither a variant nor a condition.
- **Quality.** "Trust the numbers" (GPS drift, short distance) is not a branch.
- **A non-persona's screen.** A `person` actor cannot be a viewer.

Ceremony that felt pointless:

- `start.objects: "none"` for every object a use case creates (five in the record use case), only to avoid a walk warning.
- Copying a chain of transitions into each extension that replaces the step. The watch's Stop step has five; three extensions repeat them.
- Cutting an extension's first step so it "ends on" the state.
- `answers` for `reverse:` keys. The spec's list for `answers` does not include `reverse:`, yet the first step cannot show one.
- Declaring `variants` and `inputs` and then dismissing 6 of the 8 candidates they made.
- Six rules and 32 decisions to say "not here" 83 times.

## 6. Where derive4.py and the spec disagree

1. **Extension `start` does not answer.** Spec, status step 2: "or its `start` puts the object in that state". `ext_answers` never reads `start`. 3 extensions wrongly unpredicted, 4 candidates wrongly open. `start.conditions` on an extension is ignored too.
2. **Self-transitions ask.** Spec: `to` equal to `from` "asks nothing by itself". The script raised `object:activity:ready` ("may be ready, not ready") 3 times, `object:zone:active` and `object:challenge:upcoming`.
3. **"Take it back" skips creations.** The script drops `from: none`. The spec row does not. 4 extensions unpredicted for it.
4. **Product-wide extensions.** Spec: "not candidates". The script emits `extension:<id>` and counts it in candidates and handled (3 here). Their first step does not answer object, screen or condition keys as the spec says. Their transitions are not walked for uncaused.
5. **`everywhere: true`** conditions are never asked. They are skipped with the unscoped ones, and also reported as scoped.
6. **`at` as a list** gives one scenario (first member). Spec: one per member.
7. **No reference checks.** An unknown screen, state, actor, `at`, `rejoin`, `continues` or an undeclared transition passes silently. An unknown actor becomes kind `unknown` and simply asks nothing. The task text expects the script to report these.
8. **"Declared" is not counted apart.** Extensions predicted only by a variant or condition value are plain "predicted".
9. **"Never asked"** (timer transitions whose `from` no use case holds) is declared and never filled.
10. **Rules.** `decides` may be a list and `appliesTo.notUseCases` exists in the script only.
11. **"While held, another party"** subtracts every persona of the use case, so a second persona of the same use case never counts as another party. The spec says "some other party".
12. Docstring and usage still say revision 3 and `derive3.py`. A scenario with `start` prints a step called `None`.

Agreeing with the spec but worth a look: a first step that has `ends` answers only through `ends`; a first step without `ends` answers through the bound state of the screen it stands on. That second half is the main source of coincidental "handled".
