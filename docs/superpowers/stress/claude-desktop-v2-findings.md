# Stress test, round 2: the AI chat desktop model in revision 2

Upgraded model: `/tmp/claude-0/s/790147121819/scratchpad/stress/claude-desktop-v2/.journeys/` (round-1 model untouched in `/tmp/claude-0/s/790147121819/scratchpad/stress/claude-desktop/.journeys/`).
Spec: `/home/user/journeys/docs/superpowers/specs/2026-12-09-product-model-design.md`, revision 2.
Round-1 findings: `/tmp/claude-0/s/790147121819/scratchpad/stress/claude-desktop-findings.md`. Item numbers below refer to it.

How the upgrade was made: by script (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools2/up_cd.py`, helpers in `up_common.py`). Same 10 use cases, 49 main steps, 73 extensions, same step text. Numbers come from `derive2.py` (not edited) plus `tools2/measure.py`, `tools2/exp.py`, `tools2/rejoin.py`. Points shared with the Slack model are in `/tmp/claude-0/s/790147121819/scratchpad/stress/slack-v2-findings.md` and only summarised here.

What the upgrade used: 3 actors (`assistant`: agent; `drive`: external; `clock`: timer) on 20 steps, roles and `requires` on 5 steps, `start.objects` on all 10 use cases, `when` on 34 of 69 screen states, 2 external screens, `from: null` on 27 step transitions, `"*"` once, `cause` on 3 transitions, `viewer` on 33 steps, `views` on 2, `ends` on 68, `mode: after` on 12 extensions, `repeat` on 3 use cases, `end.continues` once, one `elsewhere` decision, `concerns` on 4 conditions, `appliesTo` on 2 rules, 53 extensions with a `candidates` list. Not used, because nothing fitted: `include`, `at` ranges and `"*"`.

## 1. Measures

| | Round 1 (rev 1 rule, rev 1 files) | Rev 2 rule on round-1 files | Rev 2 rule on upgraded files |
|---|---|---|---|
| Total candidates | 423 | 216 | 115 |
| Open before not-applicable triage (open + my not-applicable) | 349 | 130 | 54 |
| Open after | 287 | 117 | 48 |
| Extensions answering no candidate | 24 of 73 | 29 of 73 | **31 of 73** |
| Unreached screen states | 6 of 69 | 6 | 1 |
| Uncaused transitions | 9 of 55 | 9 | 8 |
| Validate warnings | not measured (2 known errors) | 10 unknown-state warnings, plus 54 stale decisions and 17 extension keys that are no longer candidates | 0 unknown-state; 0 stale because I deleted 72 stale decisions; 18 extension keys name non-candidates (errors by the spec's wording) |
| Inbox rows (open + unreached + uncaused + 10 unconfirmed) | 374 | 142 | 67 |

By kind, upgraded files: condition 49 (18 open), object 32 (20 open), screen 18 (6 open), agent 8, permission 5, silent 2, external 1.

The list is a quarter of its round-1 size and mostly real. It also predicts fewer of my written branches than revision 1 did. Both are true and section 3 explains why: half the screen states are now bound to object states, and the object states they are bound to are often not candidates.

### Hand classification, same two use cases

| | uc-chat-01 | uc-tool-01 | Both | Round 1 (both) |
|---|---|---|---|---|
| Candidates | 15 | 15 | 30 | 91 |
| Real (handled, open, or generic) | 8 | 12 | 20 (67%) | 25 (27%) |
| Closed by a rule, correctly | 1 | 1 | 2 (7%) | 4 (4%) |
| Duplicate of another key | 3 | 2 | 5 (17%) | 19 (21%) |
| Noise | 3 | 0 | 3 (10%) | 43 (47%) |
| Extensions of this use case that answer no candidate | 4 of 10 | 3 of 12 | 7 of 22 | 6 of 22 |

uc-chat-01, all 15:

| Key | Status | What it is |
|---|---|---|
| `screen:Composer:editing-earlier` | not-applicable | noise |
| `object:quota:warning` | elsewhere uc-limit-01 | real but generic |
| `permission:2` | handled 2b | real (new) |
| `object:response:awaiting-tool` | not-applicable | noise |
| `object:response:stopped` | handled 3a | real |
| `object:response:errored` | handled 3b | duplicate of `condition:overloaded` |
| `agent:3` | open | duplicate of `agent:4` (one turn, two steps) |
| `object:response:cut-off` | not-applicable | noise |
| `agent:4` | handled 4a | real (new) |
| `condition:offline` | handled 3c | real |
| `condition:overloaded` | handled 3b | real |
| `condition:session-expired` | rule | closed by rule |
| `condition:free-plan` | handled 2b | duplicate of `permission:2` |
| `condition:org-policy` | open | real |
| `condition:in-background` | handled 3d | real |

Missing from that list: the file is rejected (`1a`), the allowance is used up (`2a`), the prompt is too long (`2c`). In round 1 all three had keys. They are the three most ordinary failures of the product's main use case.

uc-tool-01, all 15: real 12 (`object:connector:disabled-by-admin` 1a, `screen:OAuth consent:denied` 2a, `external:3` 3a, `screen:Permission prompt:write-action` 6b, `object:tool-call:denied` 5a, `object:response:stopped` open, `object:response:errored` open, `agent:6` handled by 4a, 6a, 6b, 6c, `condition:offline` open, `condition:overloaded` open, `condition:free-plan` open, `condition:in-background` 5b); rule 1 (`condition:session-expired`); duplicates 2 (`screen:Connectors:auth-failed` is `external:3`; `condition:org-policy` is `connector:disabled-by-admin`); noise 0.

Real open questions from round 1 that are gone or wrongly closed in these two use cases: 4 of 9.
- `screen:Composer:disabled-offline` (offline before sending): bound to `condition:offline`, which reads "handled" by `3c`, the mid-stream case. Closed by folding, never answered. It is also the one unreached state left.
- `screen:Permission prompt:org-blocked`: bound to `condition:org-policy`, which reads "handled" by `1a`, a different branch.
- `screen:Chat:length-warning` (a fetched document is too long): bound to `object:conversation:at-length-limit`, not a candidate in uc-tool-01.
- `screen:Chat:limit-warning`: bound to `object:quota:warning`; `quota` is not listed in uc-tool-01.

### The round-1 extensions that answered no candidate (24)

6 now answer one; 18 still do not; and 13 that had a key in round 1 now answer nothing. Net: 24 to 31.

Now answered (6): uc-tool-01 `4a`, `6a`, `6c` (all `agent:6`); uc-art-01 `1a`, `3a` (`agent:2`); uc-art-01 `2a.2a` by accident (it shows its parent's bound state).

Still not answered (18):

| Why | Extensions |
|---|---|
| The person chooses differently, uses another device, or two things run at once (9) | uc-chat-02 `1a`, `4a`; uc-sync-01 `2a`, `5a`; uc-tool-02 `5a`; uc-auth-01 `2a`; uc-proj-01 `5a`; uc-admin-01 `4b`; uc-tool-01 `2b` |
| Data, a setting, a remembered choice, an outside effect (7) | uc-chat-01 `1b`; uc-limit-01 `4a`, `5a`; uc-tool-01 `4b`; uc-tool-02 `4a`; uc-chat-02 `2a`; uc-admin-01 `4a` |
| Nested (1) | uc-tool-02 `2a.1a` |
| Object only in extension steps (1) | uc-limit-01 `3b` |

Newly unanswered (13), all from revision 2's mechanics:

| Extension | Round-1 key | Why it is no longer a candidate |
|---|---|---|
| uc-chat-01 `1a` file rejected | `object:attachment:rejected` | the attachment is created and made ready in one step; its composer state is bound |
| uc-proj-01 `2a` over capacity, `2b` one file rejected | `project:over-capacity`, `attachment:rejected` | same: `empty → indexing → has-knowledge` in one step |
| uc-limit-01 `3a` cut off mid-stream | `object:response:cut-off` | the response is created and completed in one step |
| uc-chat-01 `2a` allowance used up | `object:quota:exhausted` | two transitions from `ok`; the rule looks one transition ahead |
| uc-chat-01 `2c` too long | `conversation:at-length-limit` | no step lists the conversation after it becomes `active` |
| uc-proj-01 `5b` file removed; uc-tool-01 `5c` token expired | `attachment:removed`, `connector:auth-expired` | same: the object is left in a state and no later step lists it |
| uc-art-01 `5b` changed after publishing; uc-proj-01 `3a` asked while indexing | `artifact:published`, `project:indexing` | the main scenario enters that state, so it is excluded |
| uc-chat-02 `2b`, `2c`; uc-admin-01 `2a` | artifact, quota, tool-call keys | the object appears only in extension steps |

15 of the 31 unanswered extensions are unanswered because of how the rule counts.

## 2. Round-1 findings: fixed, partly fixed, not fixed

Fixed:
- **1.8 / 5.7 external screens.** `OAuth consent` and `Checkout` are `external`: never missing, never unreached; `OAuth consent/denied` is still a candidate, which is what I asked for.
- **4.4 rules.** 27 closures, 8 wrong, became 17, none wrong (`r-session` 10, `r-offline` 3, `r-overloaded` 4). `concerns` on `overloaded` put the question back where it is real: it is open again in uc-tool-02, where a busy service hits a half-finished run.
- **4.2 unreached.** 6 to 1. `Composer/empty`, `Sign in/start`, `Usage/meters` are reached through `screen` against `ends`; `Composer/uploading` through its binding; `OAuth consent/denied` is external. The one left, `Composer/disabled-offline`, is the real one.
- **2.1 / 2.7.** The assistant is an `agent` actor, not `system`. The old "merge consecutive steps" warnings are dropped, so the streaming and finished steps can stay apart.
- **4.1 in part.** `mode: after` fixes "Stop derives a path with no streaming": `3a` is now step 3, then Stop. 12 extensions use it.
- **1.5 in part.** A decision lists several extensions: `agent:6` names four.
- **4.5** coverage number: fixed on paper.

Partly fixed:
- **1.1 / 5.2 agent.** `agent:<n>` exists and found 5 of the round-1 misses. It has no outcomes: one key stands for "refuses, is wrong, or answers in part". `agent:6` is "handled" by four extensions, none of which is a refusal (3.5).
- **1.2 / 5.3 duration.** `mode: after` attaches after a step. There is still no "during": the stream is one step that either happened or was replaced, and uc-tool-02 step 2 still stands for ten minutes and forty tool calls.
- **1.3 loops.** `repeat` exists on 3 use cases and derives nothing. 23 of 50 rejoins go to the same or an earlier step.
- **1.10 clock.** Timer actor and timer transitions cover "resets at 3 pm". A threshold ("a warning appears when a number crosses a line") is still a `system` step.
- **1.12 role as screen state.** `requires` covers the gate (`permission:4`, `permission:5`). `Project/view-only` is still a screen state, because `when` cannot bind a state to a role.
- **2.3** must an extension's key be a current candidate: still an error by the spec's wording, and now 18 extension keys fail it.

Not fixed:
- **1.4 / 5.4 account-wide facts** (plan, allowance, organisation policy): deferred, and now worse. The free plan is a missing role and a condition (extension `2b` answers `permission:2` and `condition:free-plan`). The allowance is still an object listed in 3 of 10 use cases, and the screen states that surfaced it elsewhere in round 1 (`Chat/limit-reached`, `Composer/disabled-limit`) are bound to it and so silent. `r-quota`, the rule an owner most obviously wants ("when the allowance is exhausted, sending is disabled everywhere"), now matches no candidate in any use case.
- **1.5** condition candidates are still one per use case, anchored at "the first step on a matching surface". None of the 49 sits on the step where it matters; offline before sending and offline mid-stream are one key.
- **1.6** branches and instances; **1.7** two things at once (deferred); **1.9** outside effects; **1.11** data-dependent outcomes; **1.13** a use case with no goal.
- **4.3** "caused" is still satisfied by any step: `response:thinking > awaiting-tool` is caused, though whether it happens is the assistant's choice.

## 3. New problems the revision introduced

**3.1 A step that creates an object and moves it on makes no candidates for it.** Same as Slack 3.1, and worse here: 17 of 49 main steps chain two or more transitions of one object, 12 of them starting with a creation. Uploading a file, sending a prompt, indexing a project and running a tool call are all written as one step, because that is how a person experiences them. Splitting uc-chat-01 step 1 into "drop the file" and "the upload finishes" makes `object:attachment:rejected` appear. The rule rewards chopping steps up, the opposite of what a readable main scenario wants.

**3.2 Binding hides questions, and can close them.** 34 of 69 screen states are bound; that took candidates from 216 to 115. Two failure modes:
- The target key is not a candidate in that use case, so the question vanishes (`Chat/length-warning`, `Chat/limit-warning`, `Composer/attachment-rejected`, `Project/near-capacity`).
- The target key is a candidate and is already handled by another extension, so the state reads as answered (`Composer/disabled-offline` under `condition:offline`, `Permission prompt/org-blocked` under `condition:org-policy`). A condition has one key per use case; every screen state bound to it shares one status.
The bound states are exactly the ones worth asking about. In round 1 I wrote that the candidates are as good as the state lists; in revision 2 the better a state list is tied to objects, the fewer questions it asks.

**3.3 One transition ahead is too short where a state is a countdown.** `quota` goes `ok → warning → exhausted`. From `ok`, only `warning` is a candidate. "The allowance is used up when she presses Enter" (`2a`, the branch that hands over to uc-limit-01) is two transitions away and not generated.

**3.4 "Enters" and "holds".** As Slack 3.3 and 3.4. Here: "she changes the artifact after publishing", "he asks while the files are still indexing" (the main scenario enters those states); "the token has expired", "a cited file is removed", "the conversation is too long" (the object sits in a state no later step lists).

**3.5 `agent:` candidates.** 8 candidates, 4 handled, 4 open.
- One assistant turn written as two steps (uc-chat-01 steps 3 and 4; uc-tool-02 steps 2 and 4) gives two keys for one question. 2 of the 8 are such duplicates.
- "Refuses, is wrong, or answers in part" are three questions under one key. Handling one closes all three.
- The assistant's choices often show at a step the person performs: `4a` ("it answers without using the drive") is at step 4, whose actor is Nina. I listed `agent:6` on it; the anchor is two steps away.
- uc-chat-02 and uc-sync-01 each get an open `agent:3` with the same answer as everywhere. A rule on `agent:*` can close them, but then it closes the real ones too (3.7).

**3.6 `silent:` and `permission:`.** Both `silent:` candidates here are noise (uc-admin-01 step 4, uc-proj-01 step 5: a second persona's step that shows a consequence, with nobody waiting). The waits this product really has are not hand-offs between personas: the permission prompt sits unanswered (uc-tool-01 `5b`), she does not see it for an hour (uc-tool-02 `2a.1a`), the app is closed when the reset fires. The agent waits on the same person who acted last, so `silent:` does not fire. `permission:1` in uc-admin-01 is noise: the admin console is reachable only by the role that step requires.

**3.7 Step-number keys.** 12 in decisions, 14 in extension `candidates` lists. Splitting uc-chat-01 step 1 in two turned `permission:2` into `permission:3` and `agent:3`, `agent:4` into `agent:4`, `agent:5`. The decision on `agent:4` ("handled by 4a, the answer misses the point") is then silently attached to the streaming step, and `agent:5` appears as a new open row. No warning is possible, because `agent:4` still exists.

**3.8 Conditions are now the biggest kind, and `concerns` is a hand-kept list.** 49 of 115 candidates, 18 of the 48 open. `concerns: ["object:connector", ...]` on `free-plan` makes it a candidate in uc-admin-01 (the admin switches a connector off), which is noise; leaving a reference out silently removes the condition from a use case. The owner has to keep four reference lists in step with ten use cases.

**3.9 `cause` and `"*"`.**
- `cause` is one value per transition. `quota: exhausted → ok` is a timer in the main scenario and a payment in `5c`.
- Marking `extra-usage → ok` as a timer removed it from Uncaused, though no use case shows extra usage ending. A timer transition is "never uncaused", so nothing asks whether anyone sees it happen.
- `"*"` fitted once (`connector: * → disabled-by-admin`). It cannot say "any state but the terminal ones", which is what most "from anywhere" transitions mean.

**3.10 Steps, screens, scenarios.**
- `ends` has no `surface`: uc-tool-02 step 5 starts on an OS notification and ends in the app; uc-limit-01 `5c` ends in the browser.
- With `screen` meaning where the action happens, 20 of 50 rejoins land on a step whose `screen` or `screenState` is not where the extension left the person: after `1a` (file rejected, rejoin 1) step 1 still says `Composer/empty`. A step's `screenState` is true on the main path only; replayed in a scenario it can be false. The Walkthrough will show the wrong state.
- `end.continues` cannot carry an outcome: `2a` of uc-chat-01 was "failure, continues in uc-limit-01".

**3.11 Decisions do not survive.** 54 decisions went stale when the rule changed and 72 after the upgrade (31 in uc-chat-01, 28 in uc-tool-01: nearly all of my round-1 triage). Stale decisions are a warning, and a draft that changes one step can strand a dozen.

**3.12 Where `derive2.py` and the spec disagree.** As Slack 3.12. In this model: `permission:1` in uc-admin-01 exists only because the script adds the use case's personas to the goal's; the script treats start states as "entered" (it hides `connector: connecting → available` in uc-tool-01, the transition both `2a` and `3a` take), where the spec's text does not; the script checks `external` on a state while the spec puts it on the screen (no effect on counts).

## 4. Top 5 remaining spec changes

1. **Make object candidates independent of step granularity; look along the whole path.** Ask about alternatives at every transition a main step takes, including the ones inside a create-and-finish step. Keep asking while the use case holds the object. Do not exclude a state the main scenario reaches later ("already published", "still indexing" are start-of-step facts, not the main path). Evidence: 17 of 49 main steps chain transitions; 13 extensions lost their key in the upgrade; 31 of 73 answer nothing, against 24 in round 1; the main chat use case no longer asks about a rejected file, an exhausted allowance or an over-long prompt.

2. **Binding must never remove or close a question.** A bound screen state folds into its target only if the target is a candidate in that use case; otherwise it stays a screen candidate. A bound state counts as handled only when an extension shows that state or enters the target at that point, not because the target key is handled somewhere else. Evidence: 4 of 9 real open questions from round 1 gone or falsely closed; `Composer/disabled-offline` both "handled" and unreached.

3. **Account-wide facts need a home (deferred in revision 2; it should not be).** A fact with values and a declared reach ("every step that sends a prompt"), so that allowance, plan and policy are asked where they apply and one rule can answer them. Evidence: `r-quota` matches nothing; `quota` is in 3 of 10 use cases; the free plan is still modelled twice; `concerns` lists are a manual stand-in for this and already wrong in one place; conditions are 43% of all candidates.

4. **Stable keys with the actor in them, and outcomes for agents.** Step ids or actor-and-occurrence keys instead of positions; `agent:` split by outcome (`agent:assistant#1:refuses`, `:wrong`, `:partial`, plus outcomes the modeller names such as "asks a question" or "uses another tool"); one key per agent turn, not per step. Evidence: 26 positional references; one split step moved three keys and silently re-pointed a decision; 2 of 8 agent keys are duplicates; `agent:6` handled with refusal never asked.

5. **Waiting on the person, and declared branches.** Fire `silent:` when a step by an agent, timer or `system` needs the person to act next (a prompt, a notification), not only on persona-to-persona hand-offs; drop it where the second persona only observes. Let an extension declare what it answers when nothing is derived, without a validate error, and show "extensions the rule did not predict" beside Open. Evidence: both `silent:` candidates are noise while three real waits go unasked; 16 of the 31 unanswered extensions are choices, devices, data and settings that no rule will derive, and 18 extension keys would be errors today.

Smaller: `surface` on `ends`; `continues` with an outcome; a `when` that can bind a screen state to a role; a `cause` list on a transition; a warning when a scenario rejoins a step whose `screen` is not where the person was left.
