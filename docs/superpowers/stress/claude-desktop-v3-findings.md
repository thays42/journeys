# Stress test, round 3: the AI chat desktop model in revision 3

Model: `claude-desktop-v3/.journeys` (10 use cases, 73 extensions, unchanged in substance).
Upgrade scripts: `tools3/up_cd3.py`, `tools3/cd_patch.py`, `tools3/cd_dec.py` (they rebuild `claude-desktop-v3` from `claude-desktop-v2`).
Reference script: `derive3.py`, not edited.

Short version: this is where revision 3 does best. Unpredicted extensions fell from 31 to 11, and most of that is the rule, not my re-modelling (14 on the untouched round-2 files). The price is volume: 224 candidates against 115, and the real share fell from 67% to 56%. Most of the new volume is one chat turn asked again in every use case; I needed 55 "elsewhere" decisions to say so.

## 1. Measures

| | Round 1 (rev 1) | Round 2 (rev 2, upgraded files) | Rev 3 rule on the round-2 files | Round 3 (rev 3, upgraded files) |
|---|---|---|---|---|
| Candidates | 423 | 115 | 198 | 224 |
| Open before my triage | 349 | 54 | 128 | 128 |
| Open after | 287 | 48 | 128 | 57 |
| Unpredicted extensions (of 73) | 24 | 31 | 14 | **11** |
| Unreached screen states | 6 | 1 | 2 | 2 |
| Uncaused transitions | 9 | 8 | 8 | 8 |
| Stale decisions | n/a | 72 (deleted) | 14 | 3 found after key migration, deleted; 0 left |
| Validate warnings | n/a | 0 | 44 | 8 |

Notes on the table.

- Round-3 triage: 55 `elsewhere` and 16 `not-applicable` decisions added; 57 open remain. 10 of those 57 are `extension:session-expired`, which no decision can close without switching the extension off (3.3).
- Kinds in round 3: object 66, condition 59, screen 57, agent 15, extension 10, input 7, permission 4, external 3, variant 2, silent 1.
- 20 candidates are closed by rules (`r-quota` 13, `r-overloaded` 4, `r-offline` 3).
- Of the 62 predicted extensions, 2 are predicted only by a variant I declared knowing the extension (`scan`, `wrong-account`).
- To get from 44 warnings to 8 I named 10 instances, set `mode: after` on 4 extensions (and `instead` on one), and restated the transitions of 11 extension steps (3.4).

### Hand classification, same two use cases (uc-chat-01, uc-tool-01)

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Candidates in the two use cases | about 110 | 30 | 54 |
| Real | 27% | 67% (20) | 56% (30) |
| Duplicate | | | 17 |
| Noise | | | 7 |

Of the candidates open before my triage in these two use cases (22): 6 real (27%), 12 duplicate, 4 noise.

uc-chat-01 (21): real 13; duplicate 3 (`response:errored` repeats busy and offline; `input:file` repeats `attachment:rejected`; `agent:assistant@s5` repeats `@s3`); noise 5 (`awaiting-tool`, `cut-off`, `Chat/tool-running`, `input:question`, `extension:session-expired`).

uc-tool-01 (33): real 17; duplicate 14 (six generic chat-turn questions I marked elsewhere, `org-policy` and `plan=team` repeating `disabled-by-admin`, `overloaded`, two allowance values by rule, `tool-call:failed`, `Connectors/auth-failed`, `external:drive@s5`); noise 2.

The rule found 10 more real questions than in round 2 (file rejected, stop, errors, already connected, the drive's sign-in failing, the tool-call branches) and 14 more that are repeats or noise. The noise is now mostly duplication, not nonsense.

### The 11 unpredicted extensions

(a) a candidate kind could reasonably predict it; (b) a choice or idea for the interview.

| Use case | Extension | Class | Which kind, or why not |
|---|---|---|---|
| uc-auth-01 | `on-phone` (opens the email on her phone) | a | A condition "on another device", as the Slack model has. Three extensions here are this one fact; I had not declared it. |
| uc-chat-02 | `on-phone` | a | Same. |
| uc-tool-02 | `on-phone` | a | Same. |
| uc-tool-02 | `notifications-off` | a | A condition scoped to the OS notification surface; not declared. |
| uc-chat-02 | `artifact` (turns below had built an artifact) | a | A cascade: superseding a response affects objects made after it. `derived` transitions are asked where the object is held, not where the cause happens. |
| uc-proj-01 | `still-indexing` | a | "Still in a middle state": the step chains `empty → indexing → has-knowledge`; the rule asks other ways out of `indexing`, not "the next step starts before it leaves". |
| uc-proj-01 | `file-removed` | a | Another person's transition on an object at rest (`attachment: ready → removed`). Not asked in revision 3. |
| uc-tool-02 | `unseen` (nested) | a | A wait on the person after the assistant asks. It hangs off an extension, and candidates come from the main scenario only. |
| uc-proj-01 | `instructions-change` | b | Another person acts at the same time. |
| uc-sync-01 | `draft-missing` | b | |
| uc-sync-01 | `stale-view` | b | A race between two of her own screens. |

8 are (a), 3 are (b). Four of the eight need only a condition I did not think to declare, which is the same weakness as the Slack settings: conditions and variants predict what the modeller already knows.

## 2. Round-2 findings: fixed, partly fixed, not fixed

Numbers are the sections of `claude-desktop-v2-findings.md`.

**Fixed**

- **3.1** (create-and-move-on steps): fixed. 55 "other ways out" candidates; `rejected`, `stop`, `busy`, `dropped`, `deny`, `always-allowed`, `denied` are all predicted from transitions inside a step.
- **3.2** (binding hides or closes questions): fixed.
- **3.3** (one transition ahead on a countdown): fixed by moving the allowance to a condition with values. "Allowance used up when she presses Enter" is `condition:allowance=exhausted`, handled in 4 use cases and decided by `r-quota` in 5.
- **3.7** (step-number keys): ids. See the edit test for what is left.
- **3.6** in part: `permission:` noise is gone (`requires` on the admin console); the `silent:` on uc-admin-01 step 4 is gone.
- **2 / 1.4, top-5 no. 3** (account-wide facts): `plan` and `allowance` as conditions with values work, with the costs in 3.1 and 3.2 below.
- **3.4** in part: `token-expired` is predicted by "while held" (external), `changed-after` by "already there".

**Partly fixed**

- **3.4** the rest: `still-indexing` and `file-removed` are still unpredicted.
- **3.5** (`agent:`): still one key for "refuses, is wrong, answers in part, or doesn't answer". `uses` adds a candidate on every step where a person prompts: 15 candidates, 4 handled, 11 open, most of them the same question.
- **3.10** (steps and scenarios): `mode`, `resume` and instances help. Leaving in the middle of a step has no form (3.4).
- **3.9** (`cause`, `*`): cause lists and `except` work. I used each once.

**Not fixed**

- **3.8** (conditions are the biggest kind; `concerns` is hand-kept): worse. 49 became 59. A condition with three values makes two keys per use case in scope: `allowance` alone is 18 candidates. Every one is anchored at the use case, not at a step.
- **3.11** (decisions do not survive): 14 stale before I touched a file; 71 new decisions needed.
- **3.6** the rest: the waits this product has are the assistant waiting on the person (a permission prompt, a finished research run). The rule now allows `silent:` after an agent step, and then cancels it because the person is that step's viewer. uc-tool-02 `s3` and `s5`, uc-tool-01 `s5`: no candidate. `away` is predicted only through `condition:in-background`.
- **2 / 1.2** duration, **1.3** loops (`repeat` on 3 use cases still derives nothing), **1.10** thresholds.

## 3. New problems in revision 3

**3.1 One chat turn, asked nine times.** Eight use cases contain "the person sends a prompt and the assistant streams an answer". Each one now gets `response: errored / stopped / cut-off / awaiting-tool` and `Chat: thinking / streaming / branched / length-warning / tool-running`. That is 55 of my 71 new decisions, all `elsewhere`. A rule cannot say "elsewhere", so there is no way to say it once. This is what sub-functions are for; I did not add one because I may not add use cases. I did test `include` on a copy (3.6): it does not remove them.

**3.2 The allowance is modelled twice.** A condition cannot change inside a scenario, and uc-limit-01 is about it changing. So `quota` stays an object there and `allowance` is a condition everywhere else, with nothing linking them. In uc-limit-01 the rule asks `condition:allowance=low` although the main path is exactly that. The modelling guide does not settle it: "something causes the change" says object, "a fact about the account" says condition. The stress-test table says condition.

**3.3 A product-wide extension makes a candidate nobody can close.** I turned the round-2 rule `r-session` into a product-wide extension, as the guide says. It adds `extension:session-expired` to all 10 use cases with status open. The only decision the spec offers turns the extension off. So the honest state "yes, it applies here, nothing more to say" is 10 permanently open items. In round 2 the same fact was 10 rule closures. (In the Slack model I kept it as a scoped condition with a rule for comparison: 8 rule closures, 3 handled, 0 open.)

**3.4 Leaving in the middle of a step has no form.** 17 of 49 main steps chain transitions, and the rule now asks about the middle states, which is right. But an extension that answers one replaces the whole step. `rejected` (the upload fails) replaces `s1`, so it must restate `none → uploading` before `→ rejected`, or the walk warns. I restated transitions in 11 extension steps. Then the remaining 8 warnings:

- 7 are backward rejoins that replay a step creating a response or tool call (`rejected`, `retry`, `token-expired` twice, `second-tool`, `write`, `ambiguous`). 23 of 50 rejoins in this model go backward; every one that touches an object will warn.
- 1 is a real catch (`cut` in uc-art-01 rejoins a step that expects a rendered artifact). The walk also correctly found 4 extensions that should have been `mode: after`.

**3.5 `agent:` is anchored at the first step of a run; extensions attach where the answer is.** `retry` ("the answer misses the point") is after `s4`, where the answer finishes. The candidate is `agent:assistant@s3`. By the spec's text the extension must be at that step, so `retry` cannot answer it, and `agent:assistant@s3` stays open in uc-chat-01 although the extension exists. Its old key (`agent:assistant@s4`) is dead and nothing reports it.

**3.6 `include` (tested on a copy, `claude-desktop-v3-include`).** I replaced the chat turn in uc-proj-01, uc-admin-01 and uc-limit-01 with `include: uc-chat-01, from: s2, to: s4`.

- Candidates went from 224 to 217. The response candidates stayed: the script walks the included transitions and raises "other ways out" in the including use case. The spec says they are asked in the included use case.
- Chat screen candidates stayed wherever a later step shows Chat.
- Extensions attached at the include step lost their keys: `mid-call` and `habit` in uc-admin-01 became unpredicted, because `agent:assistant@s4` is not derived for an include step.
- The spec does not say whether an include step has its own `action`, `screen` and transitions, or what the next step's default screen is.

**3.7 `inputs`.** 7 candidates, none answered by an extension, 1 real (an empty project name). "Empty, out of range or malformed" does not fit a file or a prompt: the real questions there are size, type and length, and the object and screen candidates already ask them.

**3.8 Edit test.**

uc-tool-01: inserted an assistant step after `s3`, swapped `s5` and `s6`.

- Insert: nothing broke. One new key (`agent:assistant@s7`).
- Swap: no key changed, no decision stale, no warning. But `second-tool` and `write` (instead of `s6`, rejoin `s5`) changed from "go back and approve again, then finish" to a forward path that ends without the answer finishing (`… s4, second-tool-1, s5`). Six other extension paths changed order. Nothing reports any of it.

uc-chat-01: inserted an assistant step after `s2`, swapped `s3` and `s4`.

- Insert: `agent:assistant@s3` became `agent:assistant@s6`, because the key names the first step of the run. A decision or `answers` on the old key would go stale; the open question simply moves.
- Swap: the same key moved to `@s4`; three object candidates moved anchor; `retry` lost a second key; two walk warnings appeared, correctly.

Ids fix references. Keys for `agent:` runs and `silent:` still depend on neighbours, and extension paths depend on order.

**3.9 Where `derive3.py` and the spec disagree.** As the Slack findings, 3.8. In this model: the `include` behaviour above; `extension:<id>` has no way to be anything but open; `answers` with a step-anchored key is counted wherever the extension sits (I moved `no-tool` to `agent:assistant@s4` so it matches the spec's text); 9 extensions carry a dead key, 6 of them counted as predicted through another key.

## 4. Top 5 remaining changes

1. **One place to answer a shared turn.** Make sub-functions real: an include step raises no candidates of its own for the included part, extensions can attach inside it, and the included use case's answers count. Or let a rule decide `elsewhere`. Evidence: 55 of 71 new decisions; `include` as specified and scripted saved 7 candidates of 224 and un-predicted 2 extensions.
2. **A status for "applies, nothing more to say".** For product-wide extensions (10 unclosable open items here) and for condition values the main path itself shows (`allowance=low` in uc-limit-01). Either they are not candidates, or `handled` can be derived from the extension existing.
3. **Leaving mid-step, and replay.** Let an extension name the transition it leaves at (`at: "s1"`, `after: "attachment:uploading"`), so the walk keeps the step's earlier transitions; and give a backward rejoin fresh instances. Evidence: 11 restated steps, 7 of 8 remaining warnings.
4. **Waits on the person after an agent or a notification.** Viewer of the previous step is not "already there" when the step is an agent finishing, a prompt appearing or a notification. Anchor `agent:` at each step of a run that ends with something the person sees, or let an extension at any step of the run answer the run's key. Evidence: no `silent:` candidate for the three real waits; `retry` cannot answer the key it is about; keys move when a step is inserted.
5. **Conditions: anchor at steps, cap the volume, and report dead keys.** A condition should name the steps or the action it bites on ("any step that sends a prompt"), not the use case. Values should fold when one rule covers them. `validate` should list `answers` and `on` keys that are not derived, and rules that match nothing. Evidence: 59 condition candidates, all anchored at the use case; 9 dead keys unreported.
