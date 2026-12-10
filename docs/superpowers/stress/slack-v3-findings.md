# Stress test, round 3: the Slack-like model in revision 3

Model: `slack-v3/.journeys` (11 use cases, 86 extensions, unchanged in substance from rounds 1 and 2).
Upgrade scripts: `tools3/up_slack3.py`, `tools3/slack_dec.py` (they rebuild `slack-v3` from `slack-v2`).
Reference script: `derive3.py`, not edited.

Short version: revision 3 predicts more of what I wrote (30 unpredicted extensions down to 21), and stable ids stop the silent re-pointing. But the candidate count is back up, the real share did not move (49% to 47%), and three of the new rules lose questions revision 2 found: other people acting on an object at rest, waits behind a notification step, and "already exists" for anything the use case creates.

## 1. Measures

| | Round 1 (rev 1) | Round 2 (rev 2, upgraded files) | Rev 3 rule on the round-2 files | Round 3 (rev 3, upgraded files) |
|---|---|---|---|---|
| Candidates | 493 | 186 | 216 | 216 |
| Open before my triage | 426 | 118 | 135 | 116 |
| Open after | 346 | 96 | 135 | 62 |
| Unpredicted extensions (of 86) | 35 | 30 | 33 | **21** |
| Unreached screen states | 13 | 10 | 11 | 11 |
| Uncaused transitions | 20 | 13 | 14 | 14 |
| Stale decisions | n/a | 68 (deleted) | 17 | 9 found after key migration, deleted; 0 left |
| Validate warnings | n/a | 0 | 56 | 7 |

Notes on the table.

- "Open before triage" in round 3 is 62 open plus the 54 not-applicable decisions I added this round. 13 round-2 not-applicable decisions still matched a key and were kept.
- Kinds in round 3: screen 77, object 78 (other ways out 44, already there 33, while held 1), condition 38, input 7, silent 6, external 4, permission 4, variant 2.
- The 7 warnings left cannot be removed without changing what the extensions say (3.4).
- The 56 warnings on the round-2 files are nearly all the one-instance problem; named instances removed them (13 instance names).

### How the 65 predicted extensions are predicted

- 57 by structure (the extension's first step enters a state or shows a screen state that is a candidate, or its `on`/`answers` names a derived key).
- 8 only because I declared the fact after knowing the extension: 2 variants (`channel: general`, `person: primary-owner`) and 6 settings written as conditions with values (`external-invites`, `edit-window`, `who-deletes`, `external-huddles`, `account-source`, `channel-muted`). These are honest uses of the new constructs, but they are declarations, not predictions. Nothing in the model would have made me write `who-deletes` before I had heard "only admins may delete". Without them the number is 29 unpredicted, against 30 in round 2.
- 3 more come from scoping `session-expired` to the desktop and phone surfaces (in round 2 it was unscoped and silently asked nowhere).
- At least 5 are predicted by coincidence: `no-answer` and `away` (uc-msg-01) lost their `silent:` keys and are counted only because their first steps happen to show `Thread/empty` and `Push/thread-reply`; `private` (uc-connect-01) closes `object:channel:shared` ("already shared") because its first step enters `shared`; `in-channel` closes `object:message:sent`; `new-mention` (uc-msg-02) closes `object:notification:queued`.

### Hand classification, same two use cases (uc-msg-01, uc-connect-01)

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Candidates in the two use cases | about 100 | 49 | 59 |
| Real | 21% | 49% (24) | 47% (28) |
| Duplicate | | | 5 |
| Noise | | | 26 |

Of the candidates still open before my triage in these two use cases (23): 11 real (48%), 2 duplicate, 10 noise.

uc-msg-01 (30): real 14 (dnd, multi-device, offline, channel archived, @channel warning, not-in-channel, thread-reply push, no answer, session expired by rule, channel muted, notifications off, push fails, new replies, parent deleted); duplicate 3 (`message:failed` and `notification:suppressed` repeat offline and dnd; `notification:cleared` repeats no-answer); noise 13 (`message:sent` as "other way out of none", `message:scheduled`, `channel:public`, `channel:private`, `input:text`, `Composer/external-warning` which is the main path's own state, six screen states).

uc-connect-01 (29): real 14; duplicate 2; noise 13 (7 screen states carried as not-applicable from round 2, `message:scheduled`, `message:sent`, two upload states, `membership:member` and `Approvals/approved`, the last two closed by coincidence).

The revision found 4 more real questions in these two use cases and 6 more that are not.

### The 21 unpredicted extensions

(a) a candidate kind could reasonably predict it; (b) a choice or idea for the interview.

| Use case | Extension | Class | Which kind, or why not |
|---|---|---|---|
| uc-admin-01 | `in-huddle` (Dan is in a huddle) | a | A cascade: deactivating the account ends his part in other objects. A `derived` transition is asked only where its object is held, never in the use case that causes its `on` fact. |
| uc-admin-01 | `installed-bot` | a | Same cascade (`app: installed → removed` on deactivation). |
| uc-app-01 | `already-approved` | a | "Already there", but the app starts as `none`. The rule asks "already done" only for objects that exist at the start, and only for the first transition. |
| uc-app-01 | `double-click` | b | Two admins at once. |
| uc-connect-01 | `partner-approval` | a | A setting of the other company; a condition with values would do it, if someone thinks to declare it. |
| uc-guest-01 | `mentions-outsider` | b | Something else she might do. |
| uc-guest-01 | `searches` | b | Same. |
| uc-guest-01 | `extended` | b | Someone pre-empts a timer. No kind asks "can this deadline be moved?". |
| uc-huddle-01 | `nobody-joins` | a | `silent:`. Lost in revision 3: a `system` step ("members see a huddle is on") sits between Maya's step and Omar's. Predicted in round 2. |
| uc-huddle-01 | `unavailable` (nested) | a | `silent:` or `condition:dnd`, but it hangs off `nobody-joins`. |
| uc-huddle-01 | `already-sharing` | a | "Already done by someone else" at a mid-path transition (`live → sharing`). |
| uc-huddle-01 | `third-joins` | b | |
| uc-msg-01 | `reply-edited` | a | Another person's transition on a message at rest (`sent → edited`). Predicted in round 2, lost in revision 3. |
| uc-msg-02 | `msg-deleted` | a | Same (`sent → deleted`). Predicted in round 2. |
| uc-msg-02 | `answered` | b | |
| uc-msg-02 | `undo` | b | A mistake and its undo. |
| uc-msg-03 | `new-mention` | b | Depends on what she typed. |
| uc-notif-01 | `msg-deleted` | a | As uc-msg-02. Predicted in round 2. |
| uc-notif-01 | `still-unsent` (nested) | b | A follow-up inside an extension; candidates come from the main scenario only. |
| uc-offline-01 | `keep-text` (nested) | b | |
| uc-offline-01 | `duplicate` | b | |

10 are (a), 11 are (b). Four of the ten were predicted by revision 2 and are not by revision 3.

## 2. Round-2 findings: fixed, partly fixed, not fixed

Numbers are the sections of `slack-v2-findings.md`.

**Fixed**

- **3.1** (create-and-move-on steps asked nothing): fixed. `message:failed`, `file:failed`, `notification:suppressed` are candidates again and answered.
- **3.2** (binding hid questions): fixed. A bound state now falls back to a screen candidate: `archived` (uc-msg-01), `removed` (uc-msg-02), `file-deleted` (uc-search-01) are predicted that way. Unreached is honest again (10 to 11).
- **3.6** (actor kinds): `person` fits the partner admin. `uses` gives DeployBot a candidate at the slash command (`external:deploybot@s4`) separate from its own step.
- **3.7** (`permission:` for the only role): fixed by `requires` on the two admin screens. 4 candidates left, 3 handled, 1 open and real.
- **3.10** (`continues` with an outcome, `resume` for a range): both exist and I used both.
- **2 / 1.2** instances: 13 names. uc-msg-01 step 4 no longer needs its apology note.
- **2 / 1.4** `to: "none"`: the `membership:none` pseudo-state is gone.

**Partly fixed**

- **3.3** ("already in that state"): works when the object exists at the start (`already-running` in uc-huddle-01). Not for objects the use case creates (`already-approved`), not mid-path (`already-sharing`). And the other half of the rule, "not yet `c`", is noise: see 3.2 below.
- **3.5** (`silent:` on every change of persona): the noise is gone (three huddle decisions and one in uc-connect-01 became stale and were deleted). But it over-corrects: 13 candidates became 6, and of the 6 that extensions answered in round 2, 3 are lost (3.1 below).
- **3.8** (positional keys): ids fix re-pointing after an insert. Keys still depend on the neighbouring step (edit test, 3.6).
- **3.9** (`ends` and `views` add screen candidates): `ask: false` removed 11 mode states; `views` no longer make candidates. Screens are still 77 of 216, and 34 of my 67 not-applicable decisions are screen states of shared screens.
- **2 / 1.9** settings: conditions with values express six of them, by declaration.
- **2 / 1.12** data-dependent branches: `variants` covers 2 of 7.

**Not fixed**

- **3.4** ("touches" against "holds"): settled as "holds", but only for timer, external and derived transitions. Another person's action on a held object is not asked at all (3.1 below). The three archive transitions are still uncaused.
- **3.11** (decisions do not survive a rule change): 17 of the round-2 decisions were stale under revision 3 before I touched a file, 9 after key migration. I then needed 54 new not-applicable decisions. Three rounds, three full triages.
- **2 / 1.7** loops: `repeat` still derives nothing, and a backward rejoin now produces a walk warning (3.4 below).
- **2 / 1.8** durations ("14 days", "two minutes") are still prose.

## 3. New problems in revision 3

**3.1 Three rules lose questions revision 2 asked.**

- *Other people's actions on an object at rest.* "While held" covers timer, external and derived causes. "Other ways out" covers only states the main path leaves. So `sent → deleted` by someone else is asked only in use cases where the main path itself takes a transition out of `sent`. Lost: `reply-edited`, `msg-deleted` twice. `object:channel:archived` is no longer a candidate in uc-msg-01 or uc-offline-01; both extensions survive only through the bound screen state. The rule `r-archived` now matches no candidate in the four groups it applies to, and `validate` does not say so.
- *A wait behind a notification.* `silent:` needs the previous step to be by a non-system party, and exempts a persona who was the previous step's viewer. In uc-huddle-01 a `system` step announces the huddle, so "nobody joins" has no candidate. In uc-msg-01 the push step has Omar as its viewer (it is his phone), so "nobody answers for a day" has none either. Being shown a notification is not being present. The modelling guide makes this worse: it says to give a notification its own step when "its answer is a separate moment the person sees", which is exactly what removes the candidate.
- *"Already exists" for created objects.* See 3.3 in section 2.

**3.2 "Already there: not yet `c`" is mostly noise.** For every start object the rule asks about each state with a transition into the start state. uc-admin-01 gets "Dan's membership is not yet member" three ways and "his messages are not yet sent" twice. Across the model: 33 "already there" candidates; 17 I marked not-applicable, 7 are open, 9 are handled, several by coincidence. About 8 are real, and those are almost all the "already done" half.

**3.3 Creation makes its own noise.** Every step that posts a message takes `none → draft → sending → sent`, and "other ways out" then asks `none → sent` and `draft → scheduled` each time, and `membership: none → member/invited` where someone is invited: 16 candidates in 7 use cases, none a real question (5 are closed by coincidence, 11 I marked not-applicable).

**3.4 The scenario walk needs three things it does not have.** It is a good check: it found real mistakes (six nested extensions that needed `mode: after`, one extension that skipped a transition). The 7 warnings left are not mistakes:

- an extension that assumes a different start state (`private` in uc-connect-01, `already-approved`, `already-running`, `already-sharing`): there is no way to say "in this extension the channel is private", so the walk reports a disagreement (5 warnings);
- a backward rejoin replays steps that create or advance an object, and the walk sees the old instance (`no-answer` in uc-msg-01, `new-mention` in uc-msg-02: 2 warnings). Every retry loop will warn;
- a range (`s3..s6`) is walked only from its first step, so `no-reconnect` had to drop its `from`.

**3.5 `inputs` and screen states of shared screens.** 7 `input:` candidates, none answered by any of my 86 extensions, 2 real (a malformed email, an unknown slash command). The Channel screen appears in 9 use cases and each time asks `empty`, `history-limited`, `preview-not-member`, `archived`: 30 candidates, 3 handled, 18 not-applicable, 9 open. A rule cannot say "not applicable"; there is no way to say once "ask `Channel/empty` only in group msg".

**3.6 Edit test (uc-connect-01).** I inserted a `system` step ("the email is delivered", viewer Omar) after `s2`, and swapped `s4` and `s5`.

- Insert: no decision went stale and no `at` or `rejoin` re-pointed. That is the fix working. But `silent:omar@s3` ceased to exist, because the step before `s3` is now a `system` step. The extension `not-opened` still lists that key in `answers`; nothing reports it. It stays "predicted" only because it also enters `membership: none`.
- Swap: a new `silent:omar@s4` appeared. `silent:raj@s5` kept its key and changed its meaning (Raj now waits on Omar's email click, not on his accept). `object:membership:none` moved its anchor from `s4` to `s5`. Two walk warnings appeared, correctly.
- Swap, scenarios: `declined` and `private` (at `s5`) silently lost `s4` from their paths. `partner-approval` (after `s4`, rejoin `s5`) became a backward rejoin and now plays `s5`, `s4` twice. `validate` says nothing about any of the three; the spec's rejoin-screen warning is not in the script.
- Summary: ids stop references from breaking. Three things still move without notice: `silent:` keys (they depend on the neighbour), extension paths (they depend on order), and `answers` keys that no longer exist.

**3.7 Dead keys in `answers` and `on` are invisible.** 15 extensions list a key the rule does not derive. 9 of them are unpredicted and show it. 6 are counted as predicted through some other key, and the dead key is dropped without a word. The spec says an underived key makes the extension "unpredicted, with that key as its label"; that only happens when nothing else matches.

**3.8 Where `derive3.py` and the spec disagree.**

1. "Already there" is skipped for an object whose start state is `none`; the spec does not exclude it.
2. "While held" includes a transition whose `to` is the held state (`account: deactivated → deactivated` from `* → deactivated`).
3. For `silent:`, `agent:`, `external:`, `permission:`, `input:` the spec says the extension must be at that step and list the key. The script counts the key wherever the extension is.
4. An `include` step: the spec says the included use case's candidates are asked there. The script still raises object candidates from the included transitions here, and drops the actor-driven ones (see the Claude Desktop findings, 3.6).
5. `decides` as a list and `appliesTo.notUseCases` are read by the script and not in the spec.
6. `start.objects` keyed by instance (`notification#rest`) works in the script; the spec does not say whether it is allowed. I needed it once.
7. Not implemented: the rejoin-screen warning, "never asked", the Inbox item for an unscoped condition (it is silently skipped), warnings for dead `answers` keys.
8. A transition `from: "*"` or with no `from` on a step is accepted by the script; the spec defines `*` only for object transitions.

## 4. Top 5 remaining changes

1. **Ask about other parties' transitions on a held object.** For each object the main path holds, ask each `actor` transition out of that state that the main path does not take, when the object is one more than one persona can act on. Keep it to one candidate per target state. Evidence: 4 extensions predicted in round 2 and lost now; 2 more kept only by screen binding; one rule left matching nothing.
2. **Repair `silent:`.** A wait exists whenever the next person to act is not the previous person to act, whatever `system` or notification steps lie between. Exempt only a persona who acted in the previous step or shared a live screen in its `views`. Evidence: 3 of the 6 round-2 answers lost; the key appears and disappears when a neighbouring step is inserted.
3. **Keep "already done", drop "not yet".** Ask "already done" for every state the main path enters, including objects it creates (`already approved`, `already sharing`). Drop "not yet `c`" and the `none → x` alternatives at creation. Evidence: 49 candidates from these two sources (33 and 16), about 8 real; 3 unpredicted extensions that "already done" would catch.
4. **Give the walk what extensions need.** An extension-level `assumes` (start states and conditions that differ), fresh instances on a backward rejoin, and a range walked from each step it names. Evidence: 7 of 7 remaining warnings.
5. **Make `validate` report what moved.** Dead keys in `answers` and `on`; a rule that matches no candidate; an extension whose path changed length after a reorder; a rejoin that became backward. And give shared screens a scope for their states so one line replaces 18 decisions. Evidence: 3.5, 3.6, 3.7.
