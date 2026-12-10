# Stress test: an AI chat desktop app (Claude Desktop-like)

Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/claude-desktop/.journeys/` (`project.json`, 10 use cases).
Spec under test: `docs/superpowers/specs/2026-12-09-product-model-design.md`.

Size of the model: 4 personas, 6 goals, 15 screens with 69 states, 8 objects with 55 transitions, 6 conditions, 4 rules, 10 use cases, 49 main steps, 73 extensions (4 nested), 83 derived scenarios.

How the numbers were made: as for the Slack model, the spec's rules are written once as a script (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools-sc/derive.py`; its output for this model is in `/tmp/claude-0/s/790147121819/scratchpad/stress/claude-desktop-derived.txt`) and run over the files; guesses are in section 2 (and in section 2 of the Slack findings, which I do not repeat here). Noise-or-real classification is by hand for two use cases (91 candidates).

## 1. Where the model could not express something

### 1.1 An actor that decides for itself (the assistant)

Case: the assistant may answer from memory or call a tool; may write an artifact or a code block; may make one tool call or six; may ask which of three files is meant; may give up on a failing source and carry on. None of this is a condition of the world or a state of an object before the step. It is the actor's choice, different on each run.

What I did: made the assistant `system`, with a note on 5 steps ("The assistant is the actor here; written as system"), and wrote each choice as an extension whose `when` describes the choice:

```json
{ "id": "4a", "at": 4, "when": "The assistant answers from what it knows without using the drive.",
  "steps": [ { "actor": "nina", "action": "Reply \"look in my drive\".", "response": "Now it asks to use the search tool." } ],
  "end": { "rejoin": 4 } }
```

No candidate kind produces these. In `uc-tool-01`, 5 of 12 extensions have no candidate key, and 4 of the 5 are the assistant choosing (`4a`, `6a`, `6c`) or its memory of an earlier choice (`4b`). The same in `uc-art-01` `1a` and `uc-tool-02` `2b`.

Needs: an actor kind for agents (the assistant, a bot), and on a step by such an actor a short list of `outcomes` ("uses the tool", "answers without it", "asks a question", "refuses"). Each outcome other than the first is a candidate. This is the one candidate rule that would have found real branches here that nothing else does.

### 1.2 A step that takes time, and things that happen during it

Case: a response streams for up to a minute. Stop, a dropped connection, closing the window, the allowance running out, a second message being typed: all happen during the stream, not before or after it.

What I did: split the response into two `system` steps so extensions had something to attach to (`uc-chat-01`):

```json
{ "actor": "system", "action": "The assistant streams its answer.", "screen": "Chat", "screenState": "streaming" },
{ "actor": "system", "action": "The answer finishes.",              "screen": "Chat", "screenState": "complete" }
```

This fights the existing validation, which warns about "a `system` step right after a user's step, on the screen that step ended on: it is probably that step's `response`" and "two steps in a row by the same actor on the same screen". Both warnings would fire, and following them would merge away the only place where `3a` (Stop), `3c` (connection drops), `3d` (window closed) can attach. Because an extension at step 3 replaces step 3 (Slack findings, ambiguity 7), each of them then describes the streaming again in its own words.

`uc-tool-02` step 2 is worse: "One step stands for 10 minutes and about 40 tool calls."

Needs: a step with duration (`"lasts": "5-60 s"`), states it passes through (`thinking → streaming → complete`), and extensions that attach "during" a step instead of replacing it.

### 1.3 Loops

Case: a chat is a loop. Every turn repeats prompt, think, stream, finish. Building an artifact repeats ask, regenerate, try. A tool run repeats propose, permit, run.

What I did: `uc-chat-01` step 5 is "Ask a follow-up. Steps 3 and 4 happen again" with a note "LOOP: every turn repeats 2-4. Written once." Tool permission is an extension that rejoins an earlier step (`6a` → 5). 22 of the 73 extensions rejoin their own step or an earlier one; the derived scenarios then repeat steps (section 4.1). "The fix fails too, three times running" (`uc-art-01` `2a.2a`) is a count the model cannot hold.

Needs: `repeat` on a span of steps, with an optional exit condition, drawn as a loop on the Map.

### 1.4 Account-wide facts: is it a persona, a condition, an object state or a screen state?

Case: the plan (free, paid, team), the usage allowance, and the organisation's policy each change behaviour on almost every screen.

What I did: modelled each several ways, because each entity type gives a different candidate and none is right.
- The free plan is persona `leo` and condition `free-plan`. In `uc-chat-01`, extension `2b` answers both `persona:leo` and `condition:free-plan`.
- Organisation policy is persona `tom`, condition `org-policy`, object state `connector:disabled-by-admin`, and four screen states (`Connectors/admin-disabled`, `Permission prompt/org-blocked`, `Artifact panel/publish-blocked`, `Usage/extra-usage-blocked`). In `uc-tool-01`, extension `1a` answers four keys at once.
- The allowance is object `quota` (so I could draw `ok → warning → exhausted → extra-usage`), with a description admitting "Not really an object". An object is a candidate only where a step lists it. I listed `quota` in 3 use cases. In the other 7, where a message is also sent, running out is not a candidate at all. `uc-chat-02` `2c` ("Her allowance runs out as she saves") declares `"candidate": "object:quota:exhausted"` and validation rejects it, because no step of that use case touches `quota`.

Needs: a place for facts about the account or the workspace that are not per-use-case objects: named, with values, with a declared reach ("every step that sends a prompt"). This is the same need as Slack's settings (Slack findings 1.9). Today the choice is between a condition (a candidate in every use case) and an object (a candidate only where someone remembered to list it).

### 1.5 The same failure at every step, with a different right answer at each

Case: offline, service busy, session expired. In `uc-chat-01` offline matters before sending (Send disabled), during upload, and mid-stream (half an answer). In `uc-tool-01` it matters during the browser hand-off and during a tool call.

What I did: one extension per condition per use case, because the decision for `condition:offline` names one extension. `uc-chat-01` handles offline with `3c` (mid-stream). The pre-send case exists only as screen state `Composer/disabled-offline`, which stayed open by luck of my having named that state.

A condition candidate is "anchored to the use case as a whole". That is the wrong grain: the useful question is per kind of step (typing, sending, waiting on the server, waiting on a third party).

Needs: condition candidates per step kind, or at least a decision that can list several extensions and say which steps it covers. A project rule keyed to a step kind ("offline while waiting on the server: …") would be the real saving.

### 1.6 Conversations branch; objects are flat

Case: editing an earlier prompt forks the conversation. A conversation is a tree; the visible branch is a per-device choice; artifact versions belong to branches.

What I did: `response` has a state `superseded`, and `uc-chat-02` step 2 notes: "Two later responses are superseded at once and one new one starts: three instances of the same object in one step." Extension `2b`: "The artifact panel follows the branch. It shows version 1 again; versions 2 to 4 are only reachable from the old branch." `4a` ends with "Branch selection is per device."

Needs: object instances and relations (a response belongs to a branch of a conversation; an artifact version belongs to a response). At minimum, instance names on transitions (Slack findings 1.2).

### 1.7 Two things at once

Case: in `uc-tool-02` Nina starts a ten-minute research run, then works in another conversation while it runs. A permission prompt for the first run arrives while she is in the second.

What I did: step 3 is "Open another conversation and work there" with a note: "Two things now happen at once: this use case and whatever she does in the other chat."

Needs: a way to say a use case is suspended while another runs, and an interrupt from one into the other. Scenarios are single lines.

### 1.8 Screens that are not ours

Case: the drive's consent page, the sign-in email, the company's SSO page, the OS "open this app?" dialog, the checkout page, the OS notification.

What I did: `OAuth consent` and `Checkout` are screens on surface `browser` with `"status": "missing"`, so they would rank in "screens to build" for ever. In `uc-auth-01` I gave up and pointed the email and browser steps at our own `Sign in` screen with a note: "The email and the browser page are not screens of ours." Extension `2a` of `uc-tool-01` is "handled" for candidate `screen:OAuth consent:denied`, but its step shows our `Connectors/oauth-pending` (what our app does while the person is on the other page), so `OAuth consent/denied` is unreached (section 4).

Needs: `"external": true` on a screen: can be shown in a walkthrough as a placeholder, never missing, its states never unreached, but its states still generate "what do we show when they come back from this" candidates.

### 1.9 Effects outside the product

Case: the old branch created a calendar event through a connector; the new branch starts clean and the event still exists (`uc-chat-02` `2a`). The allowance runs out after three of five emails are sent (`uc-limit-01` `3b`). Nina connects her personal drive instead of the work one and the app shows only "Connected" (`uc-tool-01` `2b`).

What I did: response text. `tool-call` ends in `succeeded`; nothing models what it changed.

Needs: probably nothing structural, but these are the branches with real consequences and no candidate rule can find them. An "irreversible" flag on a transition or step would let a rule ask, for every extension that abandons or repeats a path, "what about the irreversible steps already done?".

### 1.10 Steps caused by a clock or a threshold

Case: "At 3 pm the allowance resets" (`uc-limit-01` step 6); "After an answer, a warning appears" when a number crosses a line (step 1).

What I did: `system` steps with notes ("A step caused by the clock"). `6a`: "The app is closed at 3 pm."

Needs: a trigger on `system` steps (`"on": "time" | "threshold" | "server event"`), which also feeds the "what if the app is not running when it fires" candidate.

### 1.11 Outcome depends on data no state describes

Case: a scanned PDF is read as images and costs more (`uc-chat-01` `1b`); three files share a name (`uc-tool-01` `6c`); whether a run survives quitting the app depends on which tools it was using (`uc-tool-02` `3a`, written as a step with no surface and "The outcome depends on which tools the run was using").

What I did: `when` text. None has a candidate key.

Needs: a fourth candidate source: per step, the inputs it depends on (`"inputs": ["file type", "result count"]`) with the question "none / one / many / too big / wrong kind".

### 1.12 Role shown as a screen state

Case: the project page differs for its owner and for a "can use" member (`uc-proj-01` step 5).

What I did: screen state `Project/view-only`, with a note "Same project, different page for owner and for a can-use member". The role became a screen state because there is nowhere else to put it; it then appears as a candidate (`screen:Project:view-only`) in every use case that shows the Project screen.

Needs: viewer and role on a step (Slack findings 1.1 and 1.9).

### 1.13 Use cases with no goal

Case: sign-in (`uc-auth-01`) serves every goal and none. It is filed under `answer`. The persona candidate rule then reads the goal's personas: `persona:leo` is a candidate for sign-in only because of where I filed it.

Needs: enabling use cases with no goal, or several goals.

## 2. Where the spec is ambiguous (and what I guessed)

The 20 points in the Slack findings apply here unchanged. Ones this model added:

1. **Is the assistant `system`?** The spec keeps `system` built in and folds `actors` into `personas`. Guess: yes, `system`. A persona "Claude" with no goals would be removable by the spec's own rule ("a persona with no goals").
2. **An extension step by a persona who is not in the use case's `personas`** (`leo` in `uc-chat-01` `2b`, `tom` in `uc-tool-01` `1a`). Allowed? Does it make them a persona of the use case? Guess: allowed, and not added, so that `persona:leo` remains a candidate that the extension can answer. If they must be added, the candidate disappears the moment it is handled and the decision becomes stale. `uc-auth-01` `1a` shows that outcome: Tom is in `personas`, so `"candidate": "persona:tom"` is an unknown candidate.
3. **Must an extension's `candidate` be a current candidate?** `validate` lists unknown candidate references as errors. `uc-chat-02` `2c` handles running out of allowance, which is real, in a use case whose steps do not list `quota`. Guess: error as written; I left it. The owner's fix would be to add `"objects": ["quota"]` to a step purely to make the key exist, which adds 3 more candidates.
4. **Does `handled` require the extension to reach the state in the key?** `screen:OAuth consent:denied` is handled by `2a`, which never shows that state. Guess: no check.
5. **Do third-party screens count as missing, and their states as unreached?** Guess: yes as written.
6. **Scope of a condition with surfaces `[desktop, os]`** (`in-background`): in scope for a phone-only use case? Guess: no; there is none here.
7. **Do the old step warnings still apply** (system step after a user step; two steps by one actor on one screen)? The spec says "existing warnings that still apply carry over". Guess: they do, and they fire on every streamed response.
8. **Which frequency orders the Inbox for an extension that is itself rare?** `uc-chat-01` is daily; its `2c` (file too long for the model) is rare. Guess: the use case's frequency.

## 3. Scale

### Per use case

| Use case | Main steps | Extensions | Extensions with no candidate key | Candidates | of which object / screen / condition / persona | Candidates if only main steps count |
|---|---|---|---|---|---|---|
| uc-chat-01 | 5 | 10 | 1 | 46 | 21 / 17 / 6 / 2 | 45 |
| uc-chat-02 | 5 | 5 | 3 | 56 | 22 / 26 / 6 / 2 | 36 |
| uc-limit-01 | 6 | 8 | 3 | 41 | 18 / 17 / 6 / 0 | 34 |
| uc-art-01 | 5 | 7 | 3 | 35 | 12 / 16 / 6 / 1 | 25 |
| uc-tool-01 | 6 | 12 | 5 | 45 | 19 / 19 / 6 / 1 | 43 |
| uc-tool-02 | 5 | 8 | 3 | 59 | 26 / 26 / 6 / 1 | 49 |
| uc-proj-01 | 5 | 6 | 1 | 43 | 22 / 14 / 6 / 1 | 43 |
| uc-admin-01 | 4 | 6 | 2 | 43 | 19 / 18 / 6 / 0 | 35 |
| uc-auth-01 | 3 | 6 | 1 | 15 | 0 / 8 / 6 / 1 | 15 |
| uc-sync-01 | 5 | 5 | 2 | 40 | 18 / 14 / 6 / 2 | 34 |
| **Total** | **49** | **73** | **24** | **423** | | **359** |

After writing all 73 extensions and 4 rules, before hand triage: 47 handled, 27 closed by rule, **349 open**. 8.6 candidates per main step.

The `Chat` screen has 11 states and appears in 9 of 10 use cases; it alone contributes 10 candidates to each, 90 of the 423. `response` (8 states) is touched in 9 use cases: 72 more. Two entities produce 38% of all candidates.

### Noise against real: two use cases classified by hand (91 candidates)

| | uc-chat-01 | uc-tool-01 | Both |
|---|---|---|---|
| Real, predicted, extension written (key on the extension) | 9 | 7 | 16 (18%) |
| Real, still open | 2 | 4 | 6 (7%) |
| Real but generic: wants a rule | 1 | 2 | 3 (3%) |
| Closed by a project rule | 1 | 3 | 4 (4%) |
| Duplicate: another key for an extension already written, or for another open candidate | 11 | 8 | 19 (21%) |
| Noise: the main scenario already passes through this state | 14 | 16 | 30 (33%) |
| Noise: sibling state that cannot arise here | 8 | 5 | 13 (14%) |

About one in four is a real question; a third are states the main scenario itself walks through (`object:response:streaming`, `screen:Chat:thinking`, `object:connector:connected`). This app is a single-user state machine with well-named states, so the rule does better than on Slack: in `uc-chat-01` it predicted 9 of 10 extensions. That is partly circular. I wrote `response`'s eight states (`stopped`, `errored`, `cut-off`, `superseded`…) knowing the branches; the candidates are as good as the state lists, and the state lists are written by whoever already knows the branches. Where the branch comes from the assistant's choice or from data (`uc-tool-01`), 5 of 12 were missed.

### The full lists

**uc-chat-01, Ask about a PDF and get a streamed answer**

| # | Candidate key | Anchor | Status after my pass | What it really is |
|---|---|---|---|---|
| 1 | `object:attachment:uploading` | 1 | not-applicable | noise: main scenario already passes through it |
| 2 | `object:attachment:processing` | 1 | not-applicable | noise: main scenario already passes through it |
| 3 | `object:attachment:ready` | 1 | not-applicable | noise: main scenario already passes through it |
| 4 | `object:attachment:rejected` | 1 | handled:1a | real: predicted, extension written |
| 5 | `object:attachment:removed` | 1 | not-applicable | noise: cannot arise here / other use case |
| 6 | `object:conversation:new` | 2 | not-applicable | noise: main scenario already passes through it |
| 7 | `object:conversation:active` | 2 | not-applicable | noise: main scenario already passes through it |
| 8 | `object:conversation:at-length-limit` | 2 | handled:2c | real: predicted, extension written |
| 9 | `object:conversation:deleted` | 2 | not-applicable | noise: cannot arise here / other use case |
| 10 | `object:response:thinking` | 2 | not-applicable | noise: main scenario already passes through it |
| 11 | `object:response:streaming` | 2 | not-applicable | noise: main scenario already passes through it |
| 12 | `object:response:awaiting-tool` | 2 | not-applicable | noise: cannot arise here / other use case |
| 13 | `object:response:complete` | 2 | not-applicable | noise: main scenario already passes through it |
| 14 | `object:response:stopped` | 2 | handled:3a | real: predicted, extension written |
| 15 | `object:response:errored` | 2 | handled:3b | duplicate: second key for an extension already written |
| 16 | `object:response:cut-off` | 2 | not-applicable | noise: cannot arise here / other use case |
| 17 | `object:response:superseded` | 2 | handled:4a | real: predicted, extension written |
| 18 | `object:quota:ok` | 2 | not-applicable | noise: main scenario already passes through it |
| 19 | `object:quota:warning` | 2 | **open** | REAL but generic (same answer in every use case) |
| 20 | `object:quota:exhausted` | 2 | handled:2a | real: predicted, extension written |
| 21 | `object:quota:extra-usage` | 2 | not-applicable | noise: cannot arise here / other use case |
| 22 | `screen:Composer:uploading` | 1 | not-applicable | noise: main scenario already passes through it |
| 23 | `screen:Composer:with-attachments` | 1 | not-applicable | noise: main scenario already passes through it |
| 24 | `screen:Composer:attachment-rejected` | 1 | handled:1a | duplicate: second key for an extension already written |
| 25 | `screen:Composer:editing-earlier` | 1 | not-applicable | noise: cannot arise here / other use case |
| 26 | `screen:Composer:disabled-limit` | 1 | handled:2a | duplicate: second key for an extension already written |
| 27 | `screen:Composer:disabled-offline` | 1 | **open** | REAL, undrafted |
| 28 | `screen:Chat:thinking` | 2 | not-applicable | noise: main scenario already passes through it |
| 29 | `screen:Chat:streaming` | 2 | not-applicable | noise: main scenario already passes through it |
| 30 | `screen:Chat:complete` | 2 | not-applicable | noise: main scenario already passes through it |
| 31 | `screen:Chat:stopped` | 2 | handled:3a | duplicate: second key for an extension already written |
| 32 | `screen:Chat:error` | 2 | handled:3b | duplicate: second key for an extension already written |
| 33 | `screen:Chat:limit-warning` | 2 | not-applicable | duplicate of another open candidate |
| 34 | `screen:Chat:limit-reached` | 2 | handled:2a | duplicate: second key for an extension already written |
| 35 | `screen:Chat:length-warning` | 2 | handled:2c | duplicate: second key for an extension already written |
| 36 | `screen:Chat:tool-running` | 2 | not-applicable | noise: cannot arise here / other use case |
| 37 | `screen:Chat:branched` | 2 | handled:4a | duplicate: second key for an extension already written |
| 38 | `screen:Model picker:plan-locked` | 2b.1 | handled:2b | duplicate: second key for an extension already written |
| 39 | `condition:offline` | uc | handled:3c | real: predicted, extension written |
| 40 | `condition:overloaded` | uc | handled:3b | real: predicted, extension written |
| 41 | `condition:session-expired` | uc | rule:r-session | closed by project rule |
| 42 | `condition:free-plan` | uc | handled:2b | duplicate: second key for an extension already written |
| 43 | `condition:org-policy` | uc | **open** | REAL, undrafted |
| 44 | `condition:in-background` | uc | handled:3d | real: predicted, extension written |
| 45 | `persona:leo` | uc | handled:2b | real: predicted, extension written |
| 46 | `persona:tom` | uc | not-applicable | noise: cannot arise here / other use case |

Lanes per anchor on the Map (candidates only): {'1': 11, '2': 26, '2b.1': 1, 'uc': 8}

Extensions the candidate rule did not predict: ['1b']

Derived scenarios:

```
  main: 1 > 2 > 3 > 4 > 5  => main outcome
  1a: 1a.1 > 1 > 2 > 3 > 4 > 5  => main outcome
  1b: 1b.1 > 2 > 3 > 4 > 5  => main outcome
  2a: 1 > 2a.1  => FAILURE: Not asked. Continues in uc-limit-01.
  2b: 1 > 2b.1 > 2 > 3 > 4 > 5  => main outcome
  2c: 1 > 2c.1  => FAILURE: Not asked; she has to cut the file down.
  3a: 1 > 2 > 3a.1 > 5  => main outcome
  3b: 1 > 2 > 3b.1 > 3b.2 > 3 > 4 > 5  => main outcome
  3c: 1 > 2 > 3c.1  => FAILURE: Half an answer.
  3d: 1 > 2 > 3d.1 > 5  => main outcome
  4a: 1 > 2 > 3 > 4a.1 > 4 > 5  => main outcome
```


**uc-tool-01, Connect a drive and have the assistant find a document**

| # | Candidate key | Anchor | Status after my pass | What it really is |
|---|---|---|---|---|
| 1 | `object:connector:available` | 1 | not-applicable | noise: main scenario already passes through it |
| 2 | `object:connector:connecting` | 1 | not-applicable | noise: main scenario already passes through it |
| 3 | `object:connector:connected` | 1 | not-applicable | noise: main scenario already passes through it |
| 4 | `object:connector:auth-expired` | 1 | handled:5c | real: predicted, extension written |
| 5 | `object:connector:disabled-by-admin` | 1 | handled:1a | real: predicted, extension written |
| 6 | `object:tool-call:proposed` | 4 | not-applicable | noise: main scenario already passes through it |
| 7 | `object:tool-call:awaiting-permission` | 4 | not-applicable | noise: main scenario already passes through it |
| 8 | `object:tool-call:running` | 4 | not-applicable | noise: main scenario already passes through it |
| 9 | `object:tool-call:succeeded` | 4 | not-applicable | noise: main scenario already passes through it |
| 10 | `object:tool-call:failed` | 4 | handled:5c | duplicate: second key for an extension already written |
| 11 | `object:tool-call:denied` | 4 | handled:5a | real: predicted, extension written |
| 12 | `object:response:thinking` | 4 | not-applicable | noise: main scenario already passes through it |
| 13 | `object:response:streaming` | 4 | not-applicable | noise: main scenario already passes through it |
| 14 | `object:response:awaiting-tool` | 4 | not-applicable | noise: main scenario already passes through it |
| 15 | `object:response:complete` | 4 | not-applicable | noise: main scenario already passes through it |
| 16 | `object:response:stopped` | 4 | **open** | REAL, undrafted |
| 17 | `object:response:errored` | 4 | **open** | REAL but generic (same answer in every use case) |
| 18 | `object:response:cut-off` | 4 | not-applicable | noise: cannot arise here / other use case |
| 19 | `object:response:superseded` | 4 | not-applicable | noise: cannot arise here / other use case |
| 20 | `screen:Connectors:oauth-pending` | 1 | not-applicable | noise: main scenario already passes through it |
| 21 | `screen:Connectors:auth-failed` | 1 | handled:3a | real: predicted, extension written |
| 22 | `screen:Connectors:needs-reauth` | 1 | handled:5c | duplicate: second key for an extension already written |
| 23 | `screen:Connectors:admin-disabled` | 1 | handled:1a | duplicate: second key for an extension already written |
| 24 | `screen:OAuth consent:denied` | 2 | handled:2a | real: predicted, extension written |
| 25 | `screen:Permission prompt:write-action` | 4 | handled:6b | real: predicted, extension written |
| 26 | `screen:Permission prompt:org-blocked` | 4 | **open** | REAL, undrafted |
| 27 | `screen:Chat:thinking` | 5 | not-applicable | noise: main scenario already passes through it |
| 28 | `screen:Chat:streaming` | 5 | not-applicable | noise: main scenario already passes through it |
| 29 | `screen:Chat:complete` | 5 | not-applicable | noise: main scenario already passes through it |
| 30 | `screen:Chat:stopped` | 5 | not-applicable | duplicate of another open candidate |
| 31 | `screen:Chat:error` | 5 | not-applicable | duplicate of another open candidate |
| 32 | `screen:Chat:limit-warning` | 5 | **open** | REAL but generic (same answer in every use case) |
| 33 | `screen:Chat:limit-reached` | 5 | not-applicable | noise: cannot arise here / other use case |
| 34 | `screen:Chat:length-warning` | 5 | **open** | REAL, undrafted |
| 35 | `screen:Chat:tool-running` | 5 | not-applicable | noise: main scenario already passes through it |
| 36 | `screen:Chat:branched` | 5 | not-applicable | noise: cannot arise here / other use case |
| 37 | `screen:OS notification:permission-needed` | 5b.1 | handled:5b | duplicate: second key for an extension already written |
| 38 | `screen:OS notification:limit-reset` | 5b.1 | not-applicable | noise: cannot arise here / other use case |
| 39 | `condition:offline` | uc | rule:r-offline | closed by project rule |
| 40 | `condition:overloaded` | uc | rule:r-overloaded | closed by project rule |
| 41 | `condition:session-expired` | uc | rule:r-session | closed by project rule |
| 42 | `condition:free-plan` | uc | **open** | REAL, undrafted |
| 43 | `condition:org-policy` | uc | handled:1a | duplicate: second key for an extension already written |
| 44 | `condition:in-background` | uc | handled:5b | real: predicted, extension written |
| 45 | `persona:tom` | uc | handled:1a | duplicate: second key for an extension already written |

Lanes per anchor on the Map (candidates only): {'1': 9, '4': 16, '2': 1, '5': 10, '5b.1': 2, 'uc': 7}

Extensions the candidate rule did not predict: ['2b', '4a', '4b', '6a', '6c']

Derived scenarios:

```
  main: 1 > 2 > 3 > 4 > 5 > 6  => main outcome
  1a: 1a.1  => FAILURE: Cannot connect.
  2a: 1 > 2a.1  => FAILURE: Not connected.
  2b: 1 > 2b.1 > 3 > 4 > 5 > 6  => main outcome
  3a: 1 > 2 > 3a.1 > 1 > 2 > 3 > 4 > 5 > 6  => main outcome
  4a: 1 > 2 > 3 > 4a.1 > 4 > 5 > 6  => main outcome
  4b: 1 > 2 > 3 > 4b.1 > 6  => main outcome
  5a: 1 > 2 > 3 > 4 > 5a.1  => FAILURE: No document.
  5b: 1 > 2 > 3 > 4 > 5b.1 > 5 > 6  => main outcome
  5c: 1 > 2 > 3 > 4 > 5c.1 > 5c.2 > 2 > 3 > 4 > 5 > 6  => main outcome
  6a: 1 > 2 > 3 > 4 > 5 > 6a.1 > 5 > 6  => main outcome
  6b: 1 > 2 > 3 > 4 > 5 > 6b.1 > 5 > 6  => main outcome
  6c: 1 > 2 > 3 > 4 > 5 > 6c.1 > 6  => main outcome
```


### How the Inbox and the Map look at this size

- **Inbox: 374 rows** on first derivation (349 open branches, 6 unreached states, 9 uncaused transitions, 10 unconfirmed frequencies) for 10 use cases; 312 after I triaged two use cases with 62 hand decisions.
- The daily use case comes first: 36 open rows for `uc-chat-01`, starting `object:attachment:uploading`, `object:attachment:processing`, `object:attachment:ready`: the three states of its own step 1.
- **Map.** `uc-chat-01` step 2 carries 26 candidate lanes (4 conversation states, 8 response states, 4 quota states, 10 Chat states), because step 2 is the first to touch all four, though most of those states can only occur at steps 3 and 4. Step 3, where 4 of the real extensions attach, has none.
- **Rules** closed 27 of 423: `r-session` closed session expiry in all 10 use cases, which is the case rules were made for and worked. `r-overloaded` and `r-offline` closed 16 more, 8 of them wrongly (4.4).
- **Does the candidate rule help or drown?** It helps more here than on Slack (it prompted `Composer/disabled-offline`, the org-blocked permission prompt, the length warning on a fetched document, stopping during a tool call). It still costs two to three dismissals per real hit (62 hand decisions for 25 real questions), and 46 of them are the same three stock sentences.

## 4. Derived data that came out wrong or useless

### 4.1 Scenarios

- **Loops unrolled once, oddly.** `uc-tool-01` `5c` (token expired, reconnect): `1 > 2 > 3 > 4 > 5c.1 > 5c.2 > 2 > 3 > 4 > 5 > 6`. The path asks for the document twice (step 4 twice), though in the product the person reconnects and the same request continues. `3a` (hand-back fails, start again): `1 > 2 > 3a.1 > 1 > 2 > 3 > 4 > 5 > 6`.
- **`6a` (a second tool needs permission): `… 5 > 6a.1 > 5 > 6`.** Step 5 ("Click Always allow") plays before the prompt that `6a.1` raises and again after it. The first is for the search tool and the second for the read tool; the path cannot say so.
- **Extensions that replace a streaming step lose the stream.** `3a` (Stop) derives `1 > 2 > 3a.1 > 5`: thinking, then stopped, with no streaming step in the path, because `3a` replaces step 3.
- **A scenario per extension overstates and understates.** 83 scenarios, but a chat is a loop and each turn can take any branch; and the assistant's choices mean the main scenario is one sample of many. "Scenario" here is an illustration, not a path that can be asserted in a test. The spec's non-goal (tests on the main scenario only) hides this for now; it will not survive "tests for every scenario".

### 4.2 Unreached states (6 of 69)

- `Composer/empty`, `Sign in/start`, `Usage/meters`: default or resting states passed through inside a step. Artefacts of one state per step.
- `Composer/uploading`: happens inside `uc-chat-01` step 1 ("A chip shows upload progress, then the file name"); the step records `with-attachments`.
- `OAuth consent/denied`: a third-party page; and the decision for `screen:OAuth consent:denied` says handled. The two reports disagree.
- `Composer/disabled-offline`: the only real one, and it contradicts `condition:offline` being handled or closed by rule in every use case.

One useful row in six.

### 4.3 Uncaused transitions (9 of 55)

This list is good: `conversation:active>deleted`, `connector:connected>available` (disconnect), `connector:disabled-by-admin>available` (re-enable), `project:has-knowledge>archived`, `response:awaiting-tool>errored`, `quota:extra-usage>ok` are all real holes in my use cases. Uncaused transitions were the most useful derived data in this model.

Two caveats:
- "Caused" is satisfied by a `system` step. `response:thinking>awaiting-tool` is caused in the model, but whether it happens is the assistant's choice on the day. For an agent's transitions, "some step lists it" is weak.
- `connector:connected>disabled-by-admin` is caused by one step by Ada (`uc-admin-01` step 2) and stands for 42 objects, one per member. `quota:ok>warning` is caused by a step that nobody performs.

### 4.4 Rules

- `r-offline` ("Send is disabled with 'No connection'… nothing is queued") closed `condition:offline` in `uc-tool-01` (offline during the browser hand-off, or mid tool call), `uc-tool-02` (the laptop sleeps ten minutes into a research run: the largest open question in that use case), `uc-proj-01` (offline while 30 files upload), `uc-auth-01` (offline at sign-in), `uc-art-01`, `uc-chat-02`, `uc-limit-01`. The sentence answers the question in the last three at most.
- `r-overloaded` ("the response slot shows an error with Retry") closed `condition:overloaded` in `uc-auth-01`, `uc-proj-01` and `uc-admin-01`, which have no response slot at the point of failure, and in `uc-tool-02`, where the question is what happens to a half-finished run.
- `r-quota` decides `object:quota:exhausted`, but that key exists only in the 3 use cases that list `quota`. The rule that should apply everywhere applies almost nowhere, and the two that should not apply everywhere do.

### 4.5 Coverage number

`uc-chat-01`: "10 of 46 decided" with ten extensions written and one branch missing; "43 of 46" after 33 hand decisions, 23 of them dismissals. `uc-auth-01`: "7 of 15" though its 6 extensions cover sign-in well; its 8 open rows are `Sign in/code-sent` and `browser-handoff` (the main scenario), `Sign in/sso` (reached by `1a`, whose own key was rejected), `Sidebar/running-elsewhere`, `persona:leo` and three conditions.

## 5. Ranked spec changes

1. **Stop generating candidates for states the main scenario passes through, and group keys that one extension answers.** Evidence: 30 of 91 hand-classified candidates (33%) are main-scenario states; 19 (21%) are second keys for one branch (`2b` answers `persona:leo`, `condition:free-plan` and `screen:Model picker:plan-locked`; `1a` of `uc-tool-01` answers four keys). These two changes alone remove over half of the list with no loss.
2. **Agent actors with outcomes.** An actor kind for the assistant and bots; a step by one lists alternative outcomes; each is a candidate. Evidence: 1.1; the 4 unpredicted extensions of `uc-tool-01`; `uc-art-01` `1a`; `uc-tool-02` `2b`. Without it the model treats the least predictable actor in the product as the most predictable (`system`).
3. **Steps with duration and pass-through states; extensions that attach during a step.** Evidence: 1.2; the split steps 3 and 4 that existing validation would tell me to merge; `3a` deriving a path with no streaming; 4 of 6 unreached states being pass-through artefacts.
4. **Account-level facts as an entity with a declared reach** (plan, allowance, organisation policy, and Slack's workspace settings). Evidence: 1.4; `r-quota` applying in 3 of 10 use cases; the rejected candidate on `uc-chat-02` `2c`; the free plan modelled as both persona and condition; organisation policy modelled four ways.
5. **Condition candidates per step kind, and scoped rules.** Evidence: 1.5; 8 wrong rule closures of 27; offline needing two extensions in one use case with room for one in the decision. A rule should say which step kinds or use cases it covers, and a decision should be able to name several extensions.
6. **`repeat` spans.** Evidence: every use case here is a loop; 22 of 73 extensions rejoin backwards; the derived scenarios in 4.1.
7. **External screens.** `external: true`: never missing, never unreached, shown as a placeholder. Evidence: `OAuth consent`, `Checkout`, the email and SSO pages; the handled-but-unreached contradiction.
8. **Instances and relations on objects.** Evidence: 1.6 (three responses in one step), 42 connectors in one step, 30 attachments in one step.
9. **Triggers on `system` steps** (time, threshold, server event) and an "irreversible" mark on steps with outside effects. Evidence: 1.9, 1.10.
10. **Make validation consistent with the new model.** Decide whether the old step-merging warnings survive (they conflict with 3), whether an extension's actor must be a use-case persona, and whether an extension may handle something that is not a derived candidate (it should be allowed: the owner knows a branch the rule does not).
