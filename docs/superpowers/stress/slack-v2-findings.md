# Stress test, round 2: the Slack-like model in revision 2

Upgraded model: `/tmp/claude-0/s/790147121819/scratchpad/stress/slack-v2/.journeys/` (round-1 model untouched in `/tmp/claude-0/s/790147121819/scratchpad/stress/slack/.journeys/`).
Spec: `/home/user/journeys/docs/superpowers/specs/2026-12-09-product-model-design.md`, revision 2.
Round-1 findings: `/tmp/claude-0/s/790147121819/scratchpad/stress/slack-findings.md`. Item numbers below (1.4, 4.3, ...) refer to it.

How the upgrade was made: by script, so it can be re-run and read (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools2/up_slack.py`, helpers in `up_common.py`). Same 11 use cases, 56 main steps, 86 extensions, same step text. Numbers come from `derive2.py` (not edited) plus `tools2/measure.py`, `tools2/exp.py` and `tools2/rejoin.py`, which import its functions.

What the upgrade used: 4 actors (`push`, `deploybot`, `partner-admin`: external; `clock`: timer), roles on personas and `requires` on 15 steps, `start.objects` on all 11 use cases and `start.conditions` on one, `when` on 23 of 88 screen states, `from: null` on 26 step transitions, `"*"` once, `cause: timer` on 7 transitions, `viewer` on 32 steps, `views` on 10, `ends` on 87, `mode: after` on 5 extensions, a range `at` on 2, `repeat` once, `end.continues` once, `concerns` on 4 conditions, `appliesTo` on 2 rules, 57 extensions with a `candidates` list. Not used, because nothing fitted honestly: `include`, `at: "*"`, `elsewhere`, external screens.

## 1. Measures

| | Round 1 (rev 1 rule, rev 1 files) | Rev 2 rule on round-1 files | Rev 2 rule on upgraded files |
|---|---|---|---|
| Total candidates | 493 | 206 | 186 |
| Open before not-applicable triage (open + my not-applicable) | 426 | 138 | 118 |
| Open after | 346 | 110 | 96 |
| Extensions answering no candidate | 35 of 86 | 38 of 86 | 30 of 86 |
| Unreached screen states | 13 of 88 | 13 | 10 |
| Uncaused transitions | 20 of 55 | 20 | 13 (14 if counted strictly, see 3.12) |
| Validate warnings | not measured (1 known error) | 21 unknown-state warnings, plus 59 stale decisions and 16 extension keys that are no longer candidates | 0 unknown-state; 0 stale because I deleted 68 stale decisions; 10 extension keys name non-candidates (errors by the spec's wording) |
| Inbox rows (open + unreached + uncaused + 11 unconfirmed) | 470 | 154 | 130 |

By kind, upgraded files: screen 87 (52 open), object 46 (22 open), condition 31 (16 open), silent 13, permission 6, external 3.

The rule change did almost all of the work (493 to 206). Re-expressing the model in the new constructs took off only another 20. Without the `when` bindings the upgraded model would have 239 candidates; with them 186. The new `ends` and `views` fields added candidates back: +6 from `ends`, +9 from `views` (3.9).

### Hand classification, same two use cases

| | uc-msg-01 | uc-connect-01 | Both | Round 1 (both) |
|---|---|---|---|---|
| Candidates | 24 | 25 | 49 | 106 |
| Real (handled, open, or generic) | 13 | 11 | 24 (49%) | 22 (21%) |
| Closed by a rule, correctly | 1 | 0 | 1 (2%) | 4 (4%), 2 of them wrong |
| Duplicate of another key | 4 | 2 | 6 (12%) | 14 (13%) |
| Noise | 6 | 12 | 18 (37%) | 66 (62%) |

The real share went from one in five to one in two. Dismissals per real hit fell from about four to under one.

uc-msg-01, all 24:

| Key | Status | What it is |
|---|---|---|
| `condition:offline` | handled 2a | real |
| `object:channel:archived` | handled 2b | real |
| `object:channel:public` | not-applicable | noise (other use case) |
| `screen:Composer:everyone-warning` | handled 1b | real |
| `screen:Composer:not-in-channel-warning` | handled 1a | real |
| `object:message:scheduled` | not-applicable | noise |
| `screen:Channel:empty`, `screen:Channel:preview-not-member` | not-applicable | noise (2) |
| `condition:dnd` | handled 3a | real |
| `condition:notifications-off` | open | real |
| `external:3` | open | real but generic (the push never arrives) |
| `object:notification:suppressed` | handled 3a | duplicate of `condition:dnd` |
| `screen:Push:dm`, `screen:Push:huddle` | not-applicable | noise (2) |
| `screen:Push:thread-reply` | handled 5a | duplicate of `silent:6` |
| `object:message:deleted` | rule | closed by rule |
| `object:message:edited` | handled 6a | real |
| `object:notification:cleared` | handled 3b | duplicate of `condition:multi-device` |
| `silent:4` | handled 4b | real (new) |
| `screen:Thread:empty` | handled 4b | duplicate of `silent:4` |
| `screen:Thread:new-replies` | open | real |
| `silent:6` | handled 5a | real (new) |
| `condition:multi-device` | handled 3b | real |
| `condition:session-expired` | open | real but generic |

uc-connect-01, all 25: real 11 (`condition:offline` open, `object:channel:archived` open, `object:channel:private` 5b, `permission:1` open, `screen:Invite people:needs-approval` 1a, `silent:3` 3a, `screen:Connect invite:choose-workspace` 4a, `screen:Admin: Approvals:denied` 5a, `silent:5` open, `condition:free-plan` open, `condition:session-expired` open); duplicates 2 (`object:membership:none`, which is `silent:3` again as a timer transition; `screen:Admin: Approvals:approved`); noise 12 (`permission:5`, `silent:7`, `screen:Invite people:guest-options`, two `Email` states, `screen:Admin: Approvals:empty`, three `Channel` states, three `Composer` states).

Real questions from round 1 that are no longer candidates in these two use cases: 3 of 10.
- `screen:Composer:external-warning`: now bound to `object:channel:shared`, which is the start state, so nothing is generated.
- `screen:M Thread:send-failed` (Omar's reply fails to send): bound to `object:message:failed`, which is not a candidate, because the reply is created and sent inside one step (3.1).
- `persona:gwen` in uc-msg-01: the kind is gone and no step there has a role gate.

### The round-1 extensions that answered no candidate (35)

12 now answer one; 23 still do not. But 7 extensions that had a key in round 1 now answer nothing, so the net is 35 to 30.

Now answered, by a new kind or a `candidates` list (7): uc-msg-01 `4b` (`silent:4`) and `5a` (`silent:6`); uc-huddle-01 `3a` (`silent:3`); uc-app-01 `4a` and `5a` (`external:5`); uc-search-01 `3b` (`object:channel:public`, listed); uc-msg-03 `2b` (enters `message:deleted`).

Now answered only by accident (5): each shows or enters a state that happens to be someone else's key. uc-msg-01 `1a.2a` and uc-msg-03 `1b.1a` reuse their parent's key; uc-search-01 `2c` ("in a private channel she is not in") counts as answering `screen:Search:no-results`, the exact conflation round 1 complained about (1.12); uc-admin-01 `2b` and uc-connect-01 `4b.1a` enter a state that is a candidate for another reason.

Still not answered (23), with why:

| Why | Extensions |
|---|---|
| Nested: extension steps make no candidates (4) | uc-huddle-01 `3a.1a`, `5a.1a`; uc-notif-01 `3a.1a`; uc-offline-01 `3a.1a` |
| A person chooses differently, or one more actor joins (7) | uc-msg-01 `4a`; uc-connect-01 `4b`, `7a`; uc-huddle-01 `5b`, `6a`; uc-msg-02 `5a`; uc-guest-01 `5a` |
| Depends on data, a special case or a mistake (7) | uc-connect-01 `1b`; uc-guest-01 `3a`; uc-msg-02 `4a`, `6a`; uc-admin-01 `4a`; uc-app-01 `6b`; uc-msg-03 `2c` |
| A setting or a role held in prose (3) | uc-huddle-01 `3b`; uc-notif-01 `1d`; uc-admin-01 `1a` |
| "Already in that state" (1) | uc-huddle-01 `4a` |
| Screen touched only by the extension (1) | uc-guest-01 `4b` |

Newly unanswered (7), all caused by revision 2's own mechanics:

| Extension | Round-1 key | Why it is no longer a candidate |
|---|---|---|
| uc-app-01 `1a` (app already approved) | `object:app:approved` | the main scenario enters `approved`, so it is excluded (3.3) |
| uc-huddle-01 `1b` (a huddle is already running) | `object:huddle:live` | same |
| uc-notif-01 `5a` (PDF too large) | `object:file:failed` | the file is created and shared in one step (3.1); its screen state is bound, so no screen key either (3.2) |
| uc-offline-01 `4a` (delete her own message) | `object:message:deleted` | no step touches the message after it is sent (3.4) |
| uc-admin-01 `2a`, `3a`; uc-guest-01 `4a` | huddle, app, composer keys | object or screen appears only in extension steps |

So 13 of the 30 unanswered extensions are unanswered because of how the rule counts, not because a candidate kind is missing.

## 2. Round-1 findings: fixed, partly fixed, not fixed

Fixed:
- **1.10** `start.conditions`: uc-offline-01 no longer gets `condition:offline`.
- **1.5** actors: DeployBot, the push service and the partner admin are actors, not `system` (but see 3.6 on kinds).
- **4.4** rules: `appliesTo` works. Rule closures went from 17 (7 wrong) to 5 (none wrong). The offline rule now closes nothing it should not.
- **2.1, 2.2, 2.3** (main steps only; states the main scenario shows or enters): settled, and the largest part of the cut.
- **2.7, 2.8, 2.13, 2.14, 2.17** (`mode`, backward rejoin, several extensions per decision, several candidates per extension, whose screen): settled.
- **4.3** presence transitions: `cause: timer` removes the four that could never be caused.
- **4.2** in part: `Composer/empty` and `Connect invite/accept` are reached through `ends`, `Composer/uploading` through its binding.
- **5.10** coverage number: fixed on paper; nothing to measure.

Partly fixed:
- **1.1 viewer.** `viewer` and `views` express "Maya shares, Omar sees". Three gaps: a viewer must be a persona (Dan, whose phone uc-admin-01 `2b` is about, cannot be named); several screens of one viewer changing at once (uc-admin-01 step 3) can only be written as `views` that repeat the viewer; and the derived scenario still rejoins onto the wrong device (uc-msg-01 `3b` leaves Omar on his desktop and rejoins step 4, "tap the push").
- **1.4 creation.** `from: null` exists; `to: null` does not, so my `membership:none` state stays as "invite expired or declined". And writing creation honestly removes candidates (3.1).
- **1.6 / 5.3.** Ranges exist. An extension still cannot be triggered by another actor's transition: "Raj archived the channel while she was typing" is prose, and the three archive transitions are still uncaused. `silent:` gives the "never acts" half.
- **1.7 loops.** `repeat` exists and has no derived effect; my stand-in step 5 of uc-msg-02 stays because I may not remove steps.
- **1.8 time.** Timer actor, timer transitions and `silent:` cover expiry and no-shows. There is still no duration ("14 days", "two minutes").
- **1.9 permissions.** Roles and `requires` cover role gates: 6 `permission:` candidates, 4 of them real. Settings are deferred, so "only admins may delete", "huddles with external people are off", "muted channel" remain prose.
- **1.11.** `end.continues` exists but cannot also carry an outcome (3.10). One goal per use case is unchanged.
- **4.1.** The spec now says a backward rejoin plays the tail once more. `mode: after` fixes "reconnecting comes before the step it interrupts" for a single step, not for a range (3.10).
- **4.5.** uc-app-01 `6a` now answers `permission:6`, but only because `derive2.py` adds the use case's personas to the goal's. By the spec's text it would not (3.12).
- **2.15.** "A decision overrides a rule" is stated; there is still no decision value meaning "the rule does not answer this here, keep it open".

Not fixed:
- **1.2** instances and per-viewer state; **1.3** state dimensions (both deferred). Instances are now worse in one respect: the rule tracks one current state per object, so uc-msg-01 step 4 (Omar's reply, a new message) is examined in the first message's state.
- **1.12** data-dependent branches and things that are absent: 7 unanswered extensions.
- **1.13** components and one screen on two surfaces.
- **2.6, 2.11, 2.12, 2.16, 2.18, 2.19, 2.20**: persona in the use case but not in the goal; default state when `screenState` is omitted; whether condition scope reads extension steps; "accepted scenario"; whether a step's surface must match its screen's; "Add a rule" on an uncaused transition; several transitions of one object in one step. The last now changes the candidate list (3.1).
- **4.2** `Channel/offline-banner` is still unreached while `condition:offline` is handled by an extension that shows a different state.
- **4.3** the archive gap is still three rows for one fact.

## 3. New problems the revision introduced

**3.1 A step that creates an object and moves it on makes no candidates for it.** The rule asks what the object can become from "the state at that step", and the reference script reads that as the state before the step. At the creating step that is "does not exist". 8 of 56 main steps chain two or more transitions of one object; 7 of them start with a creation. So "send a message" (`null → draft → sending → sent`) never asks "what if sending fails", and "upload a file" never asks "what if it is rejected". Splitting uc-msg-01 step 2 into two steps makes `object:message:failed` appear. The candidate list now depends on how finely the modeller cut the steps, and the spec does not say whether "the state there" is before, after or during.

**3.2 A bound screen state can hide a real question.** A state with `when` is "not a separate candidate". If the key it is bound to is not a candidate in that use case, the question vanishes: `M Thread/send-failed`, `Composer/external-warning`, `Composer/upload-failed`. In round 1 these surfaced as screen candidates. Nothing warns.

**3.3 "Not a state the main scenario enters" removes every "it is already in that state" branch.** uc-app-01 `1a` (already approved), uc-huddle-01 `1b` (already running), `4a` (already sharing). The spec's own example has this hole: `uc-lists-01` enters `list:shared` in step 3, so `object:list:shared` is not a candidate by the rule, yet the request example asks to draft an extension for `"candidate": "object:list:shared"` ("the list is already shared"), and `Share sheet/already-shared` is bound to it.

**3.4 "Touches" against "holds".** The model section says a timer or external transition "can happen during any use case that holds the object in its `from` state". The Candidates table says "a step touches object `o`". The script follows the table. An object left in a state by its last touching step then generates nothing: after uc-offline-01 step 3 the message is `sent`, no later step lists it, and `sent → deleted` (extension `4a`) is not a candidate.

**3.5 `silent:` fires on every change of persona.** 13 candidates: 6 answered by an extension, 3 real and open, 4 noise. The noise is a live call (uc-huddle-01 steps 4, 5, 6: both people are present, nobody is waiting) and a closing step nobody depends on (uc-connect-01 step 7). It also duplicates a timer transition: `silent:3` and `object:membership:none` in uc-connect-01 are the same fact, "Omar never opens the invite". And it only asks "never or late": uc-msg-01 `4a` (Omar answers in the wrong place) and uc-connect-01 `7a` are another person acting differently, and nothing predicts them.

**3.6 Actor kinds do not fit two of my four actors.** The spec says a bot is an `agent` ("it can answer differently each time"). DeployBot is a third-party server whose real questions are "slow, fails" (extensions `4a`, `5a`), so I made it `external`; a modeller following the text would get `agent:5` and the wrong prompt. The partner company's admin is a person who is not a persona; there is no kind for that, and I used `external`.

**3.7 `permission:` fires for the one persona who has the role.** uc-connect-01 step 5 and uc-app-01 step 2 are an admin approving on an admin-only screen. Both produce a candidate because other personas lack the role. 2 of 6 are this noise. The rule cannot tell a button everyone sees (uc-app-01 step 6, real) from a screen only admins reach.

**3.8 Step-number keys are positional.** `silent:4`, `external:3`, `permission:6` name a step by its index. The upgraded model has 10 such keys in decisions and 11 in extension `candidates` lists. I inserted one step after step 2 of uc-msg-01: `external:3`, `silent:4`, `silent:6` became `external:4`, `silent:5`, `silent:7`; the `candidates` lists on `4b` and `5a` then name keys that no longer exist, and both extensions drop back to "answers no candidate". Where the same kind lands on the old number the decision silently moves to a different step. Extension ids have the same problem by design (Cockburn), but an extension carries its `at`; a decision key carries nothing else. The key also has no actor in it, so a rule cannot say "the push service is best-effort" (`external:*` would also close DeployBot).

**3.9 `ends` and `views` add screens, and screens add candidates.** "`screen` is where the action happens, `ends` is the result" is clear and I could convert every step by rule plus 17 hand corrections. But a step now shows up to two screens, and each `views` entry one more; every unbound non-default state of each is a candidate. `ends` added 6, `views` added 9 (5 of them in uc-admin-01 step 3, where I listed two of the six screens that change). The honest use of `views` is punished with noise.

**3.10 Extension mechanics.**
- `ends` has no `surface`. Steps that start on a push or an email and end in the app (uc-msg-01 step 4, uc-notif-01 step 2, uc-guest-01 step 3, uc-connect-01 step 3) can show only one side. `Email/guest-invite` stays unreached for this reason.
- A range with a rejoin: uc-huddle-01 `5a` is `at: "3-6"`, rejoin 5. The scenario "leaves at the first step of the range", so it plays 1, 2, 3, 5a.1, 5, 6 and skips step 4, where the screen is shared. A ranged extension needs "resume where it left".
- `end.continues` excludes `outcome`. uc-msg-01 `1a.2a` is a failure that continues in uc-connect-01; I had to drop the failure.
- `mode: after` with `rejoin` to the same step replays the step; the spec does not say whether that is meant.
- With `screen` now meaning where the action happens, 19 of 47 rejoins land on a step whose `screen` is not where the extension left that viewer (`tools2/rejoin.py`). Some are harmless hops; some are the wrong-device case. Nothing checks it.

**3.11 Decisions do not survive a rule change.** Moving my round-1 files to revision 2 left 59 stale decisions; the upgrade left 68, which I deleted. Some survivors keep a reason that no longer fits the key: `object:membership:none` in uc-connect-01 was "the main scenario already passes through this state" and now means "invite expired or declined". Timer transitions also bring their own noise: `object:account:away` and `object:account:dnd` are candidates in uc-admin-01 and uc-guest-01 (4 rows).

**3.12 Where `derive2.py` and the spec disagree.**
- `permission:`: the spec says "a persona of the use case's goal"; the script also counts the use case's own personas. Under the spec's text uc-app-01 loses `permission:2` and `permission:6`, and `6a` is unanswered again.
- Uncaused: the script treats a step transition with `from: null` (a creation) like an omitted `from`, so it "causes" any transition to the same state. `file:failed > uploading` (retry an upload) is reported as caused by the step that creates a file. Strict count: 14, not 13.
- `appliesTo.notUseCases` and a list in `decides` are in the script, not in the spec. The spec does not say whether several `appliesTo` keys are and-ed; the script and-s them.
- Start states count as "entered by the main scenario" in the script; the spec does not say so. No effect on this model.
- The spec says validate reports stale decisions and unknown candidate references; the script reports neither. I computed both.
- A screen state bound to a condition counts as reached only if a step shows it; the spec speaks only of object-bound states.
- Status order (rule before derived-handled) matches the spec. Its effect: a candidate an extension answers reads "rule", not "handled", wherever a rule matches.

## 4. Top 5 remaining spec changes

1. **Make object candidates independent of step granularity, and keep "already in that state".** For every transition a main step takes, ask about the other transitions out of the state it leaves (so `sending → failed` is asked inside "send"). Keep asking until the use case ends, not only at steps that list the object. Exclude a state only where the main path enters it at that step; "it was already there at the start" is its own candidate. Evidence: 3.1, 3.3, 3.4; 7 extensions lost their key in the upgrade; 13 of 30 unanswered extensions are mechanical; the spec's own `object:list:shared` example.

2. **A bound screen state folds only into a key that exists in that use case; otherwise it stays a screen candidate.** And `validate` should warn when a bound state is shown by an extension whose target key is not a candidate. Evidence: 3 of 10 real open questions from round 1 vanished (3.2).

3. **Stable keys for step-anchored kinds, with the actor in them.** Give steps ids, or key by actor and occurrence (`silent:omar#1`, `external:push#1`). Evidence: 21 references in this model, 2 broken and 3 renumbered by one inserted step (3.8); no way to write a rule for one external actor.

4. **Narrow `silent:` and `permission:`, and fix the actor kinds.** `silent:` only where the next actor was not already present (no candidate when the persona is in the previous step's `views` or was the viewer), and merge it with a timer transition on the same hand-off. `permission:` not on screens only that role can reach (a screen-level `requires`). A kind for a person who is not a persona; say plainly that a third-party bot is `external`. State whether `permission:` reads the goal's personas or the use case's. Evidence: 4 of 13 `silent:` and 2 of 6 `permission:` are noise; 3.6; 3.12.

5. **Let an extension declare what it answers when the rule derives nothing, and count those.** 30 of 86 extensions still answer no candidate; 17 of them are choices, data, mistakes and settings that no rule will derive. Listing a non-candidate key is a validate error today. Make owner-declared branches legal, show "extensions the rule did not predict" as a number beside Open, and treat it as the measure of what the candidate rule misses. Settings (deferred) would remove 3 more.

Smaller: `surface` on `ends`; a non-persona viewer; `views` that do not generate screen candidates; `rejoin: "resume"` for ranges; `continues` together with an outcome; `to: null`.
