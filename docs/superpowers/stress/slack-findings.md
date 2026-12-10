# Stress test: a Slack-like team messaging app

Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/slack/.journeys/` (`project.json`, 11 use cases).
Spec under test: `docs/superpowers/specs/2026-12-09-product-model-design.md`.

Size of the model: 4 personas, 6 goals, 20 screens with 88 states, 8 objects with 55 transitions, 6 conditions, 4 rules, 11 use cases, 56 main steps, 86 extensions (7 nested), 97 derived scenarios.

How the numbers were made: nothing in the spec is built, so I wrote the spec's rules down once as a script (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools-sc/derive.py`; its output for this model is in `/tmp/claude-0/s/790147121819/scratchpad/stress/slack-derived.txt`) and ran it over the files, so the counts are exact. Every place the script had to guess is listed in section 2. The classification of candidates as noise or real (section 3) is my judgement, made by hand for two use cases (106 candidates).

## 1. Where the model could not express something

Each item: the case, what I did, what the model would need.

### 1.1 The viewer of a step (same moment, different people, different screens)

Case: Maya shares her screen in a huddle. She sees `sharing-screen`; Omar, at the same moment, sees `viewing-screen`. A step has one `actor`, one `screen`, one `screenState`.

What I did (`uc-huddle-01`, step 4):

```json
{ "actor": "maya", "action": "Click Share screen and pick a window.",
  "response": "Omar sees her window; she sees a border round it.",
  "screen": "Huddle", "screenState": "sharing-screen",
  "note": "One moment, two viewers, two screen states: sharing-screen for Maya, viewing-screen for Omar. A step has one screenState." }
```

The same problem with `system` steps: "Omar's phone gets a push" (`uc-msg-01` step 3) is a `system` step on surface `push`. Nothing says the phone is Omar's. I wrote "This is Omar's device" or "Omar's view" in a `note` on step after step (the model has 23 notes; about a third say whose screen it is). The worst case is `uc-admin-01` step 3, where deactivating Dan changes Sidebar, Channel, Thread, the mention picker, Search and Huddle for every other member; it is one step on one screen, `Channel/messages`.

Needs: a `viewer` (persona) on a step, separate from `actor`; and a way for one step to show more than one viewer's screen (a list of `{viewer, surface, screen, screenState}`), since a real-time product is defined by what the other person sees.

### 1.2 Object instances, and state that differs per viewer or per device

Case: in `uc-msg-01` step 4, Omar's reply is a second message. Its transitions sit in the same list as his notification's:

```json
"transitions": [ {"object":"notification","from":"delivered","to":"read"},
                 {"object":"message","from":"draft","to":"sending"},
                 {"object":"message","from":"sending","to":"sent"} ]
```

Nothing says this `message` is not the one from step 2. In `uc-notif-01` extension `3a.1a` one message is `failed` on the phone and does not exist on the desktop. Read state, drafts, notification delivery and membership are all per person or per device. `uc-admin-01` step 2 changes one account; `uc-offline-01` step 2 writes three messages in one step.

What I did: wrote transitions with no instance, and put the rest in notes ("The message transitions here are for Omar's reply, a different message from step 2's").

Needs: a named instance on `objects`/`transitions` (`"message": "question"`, `"message": "reply"`), and a decision on per-viewer state: either model it as separate objects (I had to invent `membership` and `notification` for this reason) and say so in the spec, or let a transition carry `for: <persona>`.

### 1.3 One state list per object

Case: a channel is public or private, shared with another company or not, archived or not. These are three independent facts. The model gives an object one flat set of states.

What I did (`project.json`): `"states": { "public", "private", "shared", "archived", "deleted" }` and a description admitting it. In `uc-connect-01` extension `5b` a private channel becomes shared and stays private; I had to write `private>shared` and a note: "'shared' and 'private' are both true afterwards; the object has one state." `archived>public` is also wrong for a channel that was private before archiving. `account` mixes lifecycle (invited, active, deactivated) with presence (away, dnd) for the same reason.

Needs: several state dimensions per object (`visibility`, `sharing`, `lifecycle`), each with its own transitions. Without this the candidate list also gets worse: `object:channel:public` is a candidate in every use case that touches a channel.

### 1.4 Creation and deletion have no transition

Case: sending an invite creates a membership; requesting an app creates the app; a push creates a notification. A transition needs `from` and `to`, and validation rejects unknown transitions.

What I did: two different bends. For `membership` I added a fake state `none` (`none>invited`), which then shows up as candidate `object:membership:none` in every use case. For `app`, `account`, `notification`, `file`, `huddle` I left creation out and wrote a note ("Creates the app in state requested; no 'from' state exists"). Result: nothing in the derived data can tell that no step ever creates an object, and initial states like `app:requested` are entered by no caused transition.

Needs: `from: null` (created) and `to: null` (gone) as legal transitions, and "initial" marked on a state.

### 1.5 Actors that are not personas and not "the system"

Cases: DeployBot (a third-party bot that posts, edits its own message for four minutes, and mentions people); the partner company's admin, who must approve a Connect invite; "a teammate" who is not worth a persona; Dan, the person being deactivated.

What I did: bots became `system` with a note ("Actor is the bot, written as system. Many updates, one step"); the partner admin became `system` in `uc-connect-01` `4b` ("The partner admin is an actor with no persona"); Dan and Priya are only names in text. In `uc-app-01` step 3 the bot gets a `membership`, though it is no persona.

Needs: actors as a wider set than personas (as `actors` was before the merge): `personas` are the people the product is for; `actors` also holds bots, outside parties and extras. Folding `actors` into `personas` forces a choice between a persona that has no goals (and then "a persona with no goals" can be removed) and `system`.

### 1.6 "Someone else acts while I am in the middle" and "at any step"

Case: Raj archives the channel while Maya is typing (`uc-msg-01` `2b`); Omar edits his reply while Maya reads it (`6a`); a new mention arrives while she works through Activity (`uc-msg-02` `5a`); the network drops at any point in a huddle (`uc-huddle-01` `5a`).

What I did: put the other person's act into the extension's `when` text ("Raj archived the channel while she was typing"). The act itself (a `channel:public>archived` transition by Raj) is in no step, so it is uncaused (section 4). For "any step" I attached the extension to step 5 and wrote in `when`: "this can happen at any step from 3 to 6".

Needs: (a) `at` as a range or `*` (Cockburn's `*a` and `3-6a`), and (b) an extension trigger that is an event, not only a condition: `"on": { "actor": "raj", "transition": "channel:public>archived" }` or a link to the use case that does it. Then "another person's action" candidates could be derived: for each object a use case touches, every transition another use case causes on it.

### 1.7 Loops and repetition

Case: catching up means doing steps 3-5 once per Activity item, a dozen times (`uc-msg-02`). Writing three messages offline is one action repeated (`uc-offline-01` step 2).

What I did: a stand-in step with a note:

```json
{ "actor": "maya", "action": "Go back to Activity and do the same for each item.",
  "note": "LOOP: steps 3-5 repeat once per item (a dozen times). The model has no repeat; this step stands in for it." }
```

Extensions that rejoin an earlier step (`uc-msg-01` `4b`, nobody answers, bump, back to step 3) do produce a loop, and the derived scenario then walks step 3 twice (section 4).

Needs: a `repeat` marker on a span of steps ("for each item", "until happy"), shown as a loop on the Map and unrolled once in the Walkthrough.

### 1.8 Time, waiting, and things that do not happen

Case: "Omar does not open the invite for 14 days" (`uc-connect-01` `3a`), "nobody answers for a day" (`uc-msg-01` `4b`), "nobody joins for two minutes" (`uc-huddle-01` `3a`), the guest account expiring after 30 days (`uc-guest-01` step 5), a step that lasts minutes with no single response (`uc-huddle-01` step 5), and three days of waiting between steps 2 and 3 of `uc-connect-01`.

What I did: prose in `when` and `note`. The 30-day expiry is a `system` step with `"surface": null`.

Needs: an optional `after` on a step or extension (`"after": "14 days"`), and "timeout" as a named kind of extension trigger. A candidate rule could then ask, for every step where the actor changes to another person, "what if they never do it?". That rule would have predicted `uc-msg-01` `4b` and `uc-huddle-01` `3a`, which nothing predicts now, and would have reached `uc-connect-01` `3a` and `uc-app-01` `2b` directly instead of through a screen state I happened to have named.

### 1.9 Settings and permissions that change behaviour

Case: "the workspace allows edits for 30 minutes only" (`uc-msg-03` `1a`), "only admins may delete" (`1b.1a`), "only admins send external invites" (`uc-connect-01` `1a`), "huddles with external people are off" (`uc-huddle-01` `3b`), "accounts are managed by the identity provider" (`uc-admin-01` `1b`), "she has muted the channel" (`uc-notif-01` `1d`).

What I did: each is a `when` sentence. None is a condition, because a condition is a boolean with surfaces, and I would have needed about 15 of them, each then becoming a candidate in every use case (see 3). Role differences are in persona descriptions only ("Cannot approve apps or external invites"), which nothing reads.

Needs: settings as their own entity (name, who sets it, values), with use cases declaring which settings they depend on, so a setting is a candidate only where it is relevant. And permissions as data on a persona (a role with a list of what it may do), which is also what the spec's undefined "persona with more than one role" needs.

### 1.10 A condition as the premise of the use case

Case: `uc-offline-01` is offline from step 1; that is the point of it. `start` has `seed`, `params`, `storage`, no conditions.

What I did: `"start": {"seed": "airplane-mode"}` and a note. The derived data then treats `condition:offline` as a branch this use case may need, and the project rule `r-offline-queue` closes it, which is meaningless here.

Needs: `start.conditions: ["offline"]` (and `start.objects`: "the channel is shared", "Omar is not a member"), which removes those keys from that use case's candidates.

### 1.11 Use cases that hand over to each other

Case: `uc-msg-01` `1a.2a` ends in failure with "Maya has to share the channel first (uc-connect-01)". `uc-admin-01` `2b` (Dan's queued offline messages) only makes sense given `uc-offline-01`. Four extensions depend on "the channel was archived", which no use case does.

What I did: named the other use case in the end text.

Needs: `end: { "continues": "uc-connect-01" }` and preconditions that name another use case's outcome. Also a use case can serve two goals: in `uc-app-01` Maya wants the bot (no goal in my list fits; it is filed under Raj's `govern`), Raj wants control. `goal` is a single value.

### 1.12 Things that exist for one viewer only, and things that are absent

Case: ephemeral messages ("Only she sees: /deploy failed…", `uc-app-01` `4a`; the not-in-channel warning, `uc-msg-01` `1a`). Search results that silently leave out what the person may not see (`uc-search-01` `2c`: "The file is not in the results and nothing says why"; `uc-guest-01` `4b`).

What I did: notes and response text. The search case uses `Search/no-results`, the same state as "nothing matches", though the cause and the right design answer differ.

Needs: covered by 1.1 (viewer) and 1.2 (per-viewer state). The absence case is a branch that depends on data, not on a condition or a state; the model has no candidate kind for "depends on what the data is" (also `uc-msg-02` `4a`, 40 replies and already answered; `uc-connect-01` `4a`, zero or several workspaces).

### 1.13 One screen inside another, and the same screen on two surfaces

Case: the composer is part of Channel and Thread; an app's interactive message is a row in Channel. A screen has one `surface`.

What I did: made `Composer` and `App message` screens of their own so their states could be named, and duplicated `Channel`/`M Channel`, `Thread`/`M Thread`. `uc-notif-01` `2b` needs sign-in on the phone; `Sign in` is a desktop screen, so I pointed the step at `M Channel` and wrote a note. A step that shows Channel with the composer in `send-failed` can name only one of the two.

Needs: components (parts of screens with their own states), or `screenState` as a list; and a screen available on several surfaces with one set of states.

## 2. Where the spec is ambiguous (and what I guessed)

1. **"its steps touch": main steps only, or extension steps too?** Guess: both. It matters: 493 candidates with extension steps, 361 without. With my guess, writing an extension creates candidates: `uc-guest-01` has 36 candidates from its 5 main steps and 66 once its 7 extensions are counted (extension `4b`'s single Search step adds 3, `5b`'s Channel step adds 11).
2. **Are non-default screen states that the main scenario itself shows candidates?** The rule says every non-default state. Guess: yes. So `screen:Composer:mention-picker`, shown in main step 1 of `uc-msg-01`, is an open branch.
3. **Are object states the main scenario passes through candidates?** Rule says every state. Guess: yes (`object:message:sent`).
4. **Anchor of a candidate that only an extension step touches.** "The first main step that touches": there is none. Guess: the extension step (`1a.2`).
5. **"Every persona with more than one role."** Personas have no roles. Guess: ignored.
6. **A persona who is in the use case but not in its goal** (Maya in `uc-app-01`, goal `govern`): is `persona:maya` a candidate? By the rule, no. My extension `6a` ("Maya, who may not promote, clicks the button") carries `"candidate": "persona:maya"` and is a validation error. I left it in as evidence.
7. **Does an extension at step N replace N, or follow it?** The scenario rule ("main up to the step before `at`") says replace; the spec's own example `2a` ("Alex has no account", rejoin 3) reads as replace too. Guess: replace. Consequence: an extension for something that happens during or after step N must repeat step N's action (the spec's `1a` repeats "Tap Share").
8. **May `rejoin` point at the same step or an earlier one?** Guess: yes. 17 of my 86 extensions do.
9. **Nested extensions.** Does `"at": "1a.2"` replace step 2 of 1a? May a nested extension rejoin a main step? The spec says the rejoin target is "a step of its parent" for nested ones; guess: either is allowed.
10. **Is a step's `screen`/`screenState` where the step starts or what the response shows?** The README says a step starts on its screen. The spec's example puts the result (`Share sheet`/`offline`) on the failing step. Guess: the result. Under the "start" reading, a failure state shown at the end of a scenario is never any step's state and would always be unreached.
11. **Does a step with a `screen` and no `screenState` reach the default state?** Guess: yes.
12. **Condition scope.** "Use cases whose steps use one of those surfaces": extension steps too? Other people's devices? Guess: any step. `condition:dnd` (surface `push`) is in scope for `uc-msg-03` only because extension `2c` has one push step for someone else.
13. **One decision, several extensions.** `handled` names one `extension`. Offline matters twice in `uc-msg-01` (sending, and Omar's reply). Guess: name one; the other is invisible.
14. **One extension, several candidates.** `candidate` is singular; `uc-msg-01` `2a` answers `condition:offline`, `object:message:failed`, `screen:Composer:send-failed` and `screen:Channel:offline-banner`. Guess: one key in the extension, the others filled in `decisions` by hand.
15. **Rule against decision.** Clear (decision first). But can a use case say "this rule does not apply here"? Guess: only by writing its own decision.
16. **"Accepted scenario"** in unreached/uncaused: undefined. Guess: every scenario in the files.
17. **`system` step with a surface: whose device?** Guess: unstated; note.
18. **Must a step's `surface` equal its screen's `surface`?** Guess: yes, which forced the duplicated phone screens.
19. **The "Add a rule" action on an uncaused transition.** A rule decides a candidate key; a transition has no candidate key. Guess: not possible as written.
20. **Self transitions** (`edited>edited`) and several transitions of one object in one step (`draft>sending`, `sending>sent`): allowed? ordered? Guess: yes, in list order.

## 3. Scale

### Per use case (rule applied as guessed above)

| Use case | Main steps | Extensions | Extensions with no candidate key | Candidates | of which object / screen / condition / persona | Candidates if only main steps count |
|---|---|---|---|---|---|---|
| uc-msg-01 | 6 | 11 | 4 | 57 | 23 / 27 / 6 / 1 | 44 |
| uc-msg-02 | 6 | 8 | 3 | 49 | 23 / 22 / 4 / 0 | 31 |
| uc-msg-03 | 3 | 6 | 3 | 35 | 12 / 15 / 6 / 2 | 22 |
| uc-notif-01 | 5 | 9 | 2 | 45 | 16 / 21 / 6 / 2 | 38 |
| uc-huddle-01 | 6 | 10 | 7 | 34 | 14 / 14 / 6 / 0 | 24 |
| uc-connect-01 | 7 | 9 | 4 | 49 | 18 / 26 / 4 / 1 | 49 |
| uc-guest-01 | 5 | 7 | 3 | 66 | 23 / 37 / 4 / 2 | 36 |
| uc-admin-01 | 4 | 6 | 3 | 52 | 27 / 21 / 4 / 0 | 32 |
| uc-app-01 | 6 | 8 | 3 | 45 | 23 / 18 / 4 / 0 | 31 |
| uc-search-01 | 4 | 7 | 2 | 38 | 22 / 11 / 4 / 1 | 32 |
| uc-offline-01 | 4 | 5 | 1 | 23 | 12 / 4 / 5 / 2 | 22 |
| **Total** | **56** | **86** | **35** | **493** | | **361** |

After writing all 86 extensions and 4 rules, and before any hand triage: 50 handled, 17 closed by rule, **426 open**. That is 8.8 candidates per main step and 5.7 per extension written.

### Noise against real: two use cases classified by hand (106 candidates)

| | uc-msg-01 | uc-connect-01 | Both |
|---|---|---|---|
| Real, predicted, extension written (key on the extension) | 7 | 5 | 12 (11%) |
| Real, still open (needs an extension) | 5 | 3 | 8 (8%) |
| Real but generic: same answer everywhere, wants a rule | 1 | 1 | 2 (2%) |
| Closed by a project rule | 1 | 3 | 4 (4%) |
| Duplicate: a second, third or fourth key for an extension already written | 13 | 1 | 14 (13%) |
| Noise: the main scenario already passes through this state | 11 | 13 | 24 (23%) |
| Noise: sibling state that cannot arise here | 19 | 23 | 42 (40%) |

So about one candidate in five is a real question; three in four are noise or duplicates. To get `uc-msg-01` from 49 open to 6 open I made 43 decisions by hand, 30 of them "not applicable" with one of two stock reasons. In the other direction, the rule missed 8 of the 20 extensions in these two use cases (35 of 86 across the model, 41%): everything caused by another person, by time, by a setting, by a user's choice, or by data.

Of the 3 rule closures in `uc-connect-01`, 2 are wrong (section 4.4).

### The full lists

**uc-msg-01, Ask a channel a question and get the answer in a thread**

| # | Candidate key | Anchor | Status after my pass | What it really is |
|---|---|---|---|---|
| 1 | `object:message:draft` | 1 | not-applicable | noise: main scenario already passes through it |
| 2 | `object:message:scheduled` | 1 | not-applicable | noise: cannot arise here / other use case |
| 3 | `object:message:sending` | 1 | not-applicable | noise: main scenario already passes through it |
| 4 | `object:message:sent` | 1 | not-applicable | noise: main scenario already passes through it |
| 5 | `object:message:failed` | 1 | handled:2a | duplicate: second key for an extension already written |
| 6 | `object:message:edited` | 1 | handled:6a | real: predicted, extension written |
| 7 | `object:message:deleted` | 1 | rule:r-deleted-msg | closed by project rule |
| 8 | `object:channel:public` | 1 | not-applicable | noise: main scenario already passes through it |
| 9 | `object:channel:private` | 1 | not-applicable | noise: cannot arise here / other use case |
| 10 | `object:channel:shared` | 1 | not-applicable | noise: main scenario already passes through it |
| 11 | `object:channel:archived` | 1 | handled:2b | real: predicted, extension written |
| 12 | `object:channel:deleted` | 1 | not-applicable | noise: cannot arise here / other use case |
| 13 | `object:notification:queued` | 3 | not-applicable | noise: main scenario already passes through it |
| 14 | `object:notification:suppressed` | 3 | handled:3a | duplicate: second key for an extension already written |
| 15 | `object:notification:delivered` | 3 | not-applicable | noise: main scenario already passes through it |
| 16 | `object:notification:read` | 3 | not-applicable | noise: main scenario already passes through it |
| 17 | `object:notification:cleared` | 3 | handled:3b | duplicate: second key for an extension already written |
| 18 | `object:membership:none` | 1a.2 | handled:1a | duplicate: second key for an extension already written |
| 19 | `object:membership:invited` | 1a.2 | not-applicable | noise: cannot arise here / other use case |
| 20 | `object:membership:pending-approval` | 1a.2 | not-applicable | noise: cannot arise here / other use case |
| 21 | `object:membership:member` | 1a.2 | not-applicable | noise: main scenario already passes through it |
| 22 | `object:membership:left` | 1a.2 | handled:1a | duplicate: second key for an extension already written |
| 23 | `object:membership:removed` | 1a.2 | handled:1a | duplicate: second key for an extension already written |
| 24 | `screen:Composer:mention-picker` | 1 | not-applicable | noise: main scenario already passes through it |
| 25 | `screen:Composer:not-in-channel-warning` | 1 | handled:1a | real: predicted, extension written |
| 26 | `screen:Composer:everyone-warning` | 1 | handled:1b | real: predicted, extension written |
| 27 | `screen:Composer:send-failed` | 1 | handled:2a | duplicate: second key for an extension already written |
| 28 | `screen:Composer:uploading` | 1 | not-applicable | noise: cannot arise here / other use case |
| 29 | `screen:Composer:upload-failed` | 1 | not-applicable | noise: cannot arise here / other use case |
| 30 | `screen:Composer:external-warning` | 1 | **open** | REAL, undrafted |
| 31 | `screen:Channel:empty` | 2 | not-applicable | noise: cannot arise here / other use case |
| 32 | `screen:Channel:archived` | 2 | handled:2b | duplicate: second key for an extension already written |
| 33 | `screen:Channel:preview-not-member` | 2 | not-applicable | noise: cannot arise here / other use case |
| 34 | `screen:Channel:history-limited` | 2 | not-applicable | noise: cannot arise here / other use case |
| 35 | `screen:Channel:offline-banner` | 2 | handled:2a | duplicate: second key for an extension already written |
| 36 | `screen:Channel:new-messages-bar` | 2 | not-applicable | noise: main scenario already passes through it |
| 37 | `screen:Push:dm` | 3 | not-applicable | noise: cannot arise here / other use case |
| 38 | `screen:Push:huddle` | 3 | not-applicable | noise: cannot arise here / other use case |
| 39 | `screen:Push:thread-reply` | 3 | handled:5a | duplicate: second key for an extension already written |
| 40 | `screen:M Thread:send-failed` | 4 | **open** | REAL, undrafted |
| 41 | `screen:Thread:empty` | 6 | handled:4b | duplicate: second key for an extension already written |
| 42 | `screen:Thread:parent-deleted` | 6 | not-applicable | noise: cannot arise here / other use case |
| 43 | `screen:Thread:new-replies` | 6 | **open** | REAL, undrafted |
| 44 | `screen:Sidebar:unreads` | 3b.1 | not-applicable | noise: cannot arise here / other use case |
| 45 | `screen:Sidebar:mention-badge` | 3b.1 | handled:3b | duplicate: second key for an extension already written |
| 46 | `screen:Sidebar:drafts` | 3b.1 | handled:2b | duplicate: second key for an extension already written |
| 47 | `screen:Sidebar:guest-limited` | 3b.1 | not-applicable | noise: cannot arise here / other use case |
| 48 | `screen:M Channel:offline-banner` | 4a.1 | not-applicable | noise: cannot arise here / other use case |
| 49 | `screen:M Channel:queued-messages` | 4a.1 | not-applicable | noise: cannot arise here / other use case |
| 50 | `screen:M Channel:not-cached` | 4a.1 | not-applicable | noise: cannot arise here / other use case |
| 51 | `condition:offline` | uc | handled:2a | real: predicted, extension written |
| 52 | `condition:dnd` | uc | handled:3a | real: predicted, extension written |
| 53 | `condition:notifications-off` | uc | **open** | REAL, undrafted |
| 54 | `condition:multi-device` | uc | handled:3b | real: predicted, extension written |
| 55 | `condition:free-plan` | uc | not-applicable | noise: cannot arise here / other use case |
| 56 | `condition:session-expired` | uc | **open** | REAL but generic (same answer in every use case) |
| 57 | `persona:gwen` | uc | **open** | REAL, undrafted |

Lanes per anchor on the Map (candidates only): {'1': 19, '3': 8, '1a.2': 6, '2': 6, '4': 1, '6': 3, '3b.1': 4, '4a.1': 3, 'uc': 7}

Extensions the candidate rule did not predict: ['1a.2a', '4a', '4b', '5a']

Derived scenarios:

```
  main: 1 > 2 > 3 > 4 > 5 > 6  => main outcome
  1a: 1a.1 > 1a.2 > 3 > 4 > 5 > 6  => main outcome
  1a.2a: 1a.1 > 1a.2a.1  => FAILURE: Omar is not notified. Maya has to share the channel first (uc-connect-01).
  1b: 1b.1 > 1b.2 > 3 > 4 > 5 > 6  => main outcome
  2a: 1 > 2a.1 > 2a.2 > 3 > 4 > 5 > 6  => main outcome
  2b: 1 > 2b.1  => FAILURE: Not asked. The draft is in Drafts.
  3a: 1 > 2 > 3a.1 > 3a.2 > 4 > 5 > 6  => main outcome
  3b: 1 > 2 > 3b.1 > 4 > 5 > 6  => main outcome
  4a: 1 > 2 > 3 > 4a.1  => SUCCESS: Answered, but not attached to the question.
  4b: 1 > 2 > 3 > 4b.1 > 3 > 4 > 5 > 6  => main outcome
  5a: 1 > 2 > 3 > 4 > 5a.1 > 6  => main outcome
  6a: 1 > 2 > 3 > 4 > 5 > 6a.1 > 6  => main outcome
```


**uc-connect-01, Bring a partner company into a channel**

| # | Candidate key | Anchor | Status after my pass | What it really is |
|---|---|---|---|---|
| 1 | `object:channel:public` | 1 | not-applicable | noise: main scenario already passes through it |
| 2 | `object:channel:private` | 1 | handled:5b | real: predicted, extension written |
| 3 | `object:channel:shared` | 1 | not-applicable | noise: main scenario already passes through it |
| 4 | `object:channel:archived` | 1 | rule:r-archived | closed by project rule |
| 5 | `object:channel:deleted` | 1 | not-applicable | noise: cannot arise here / other use case |
| 6 | `object:membership:none` | 1 | not-applicable | noise: main scenario already passes through it |
| 7 | `object:membership:invited` | 1 | not-applicable | noise: main scenario already passes through it |
| 8 | `object:membership:pending-approval` | 1 | not-applicable | noise: main scenario already passes through it |
| 9 | `object:membership:member` | 1 | not-applicable | noise: main scenario already passes through it |
| 10 | `object:membership:left` | 1 | not-applicable | noise: cannot arise here / other use case |
| 11 | `object:membership:removed` | 1 | not-applicable | noise: cannot arise here / other use case |
| 12 | `object:message:draft` | 7 | not-applicable | noise: main scenario already passes through it |
| 13 | `object:message:scheduled` | 7 | not-applicable | noise: cannot arise here / other use case |
| 14 | `object:message:sending` | 7 | not-applicable | noise: main scenario already passes through it |
| 15 | `object:message:sent` | 7 | not-applicable | noise: main scenario already passes through it |
| 16 | `object:message:failed` | 7 | not-applicable | noise: cannot arise here / other use case |
| 17 | `object:message:edited` | 7 | not-applicable | noise: cannot arise here / other use case |
| 18 | `object:message:deleted` | 7 | rule:r-deleted-msg | closed by project rule |
| 19 | `screen:Invite people:external-email` | 1 | not-applicable | noise: main scenario already passes through it |
| 20 | `screen:Invite people:guest-options` | 1 | not-applicable | noise: cannot arise here / other use case |
| 21 | `screen:Invite people:needs-approval` | 1 | handled:1a | real: predicted, extension written |
| 22 | `screen:Invite people:sent` | 1 | not-applicable | noise: main scenario already passes through it |
| 23 | `screen:Invite people:plan-upsell` | 1 | **open** | REAL, undrafted |
| 24 | `screen:Email:guest-invite` | 3 | not-applicable | noise: cannot arise here / other use case |
| 25 | `screen:Email:expiry-warning` | 3 | not-applicable | noise: cannot arise here / other use case |
| 26 | `screen:Connect invite:choose-workspace` | 4 | handled:4a | real: predicted, extension written |
| 27 | `screen:Connect invite:awaiting-approval` | 4 | not-applicable | noise: main scenario already passes through it |
| 28 | `screen:Connect invite:expired` | 4 | handled:3a | real: predicted, extension written |
| 29 | `screen:Admin: Approvals:empty` | 5 | not-applicable | noise: cannot arise here / other use case |
| 30 | `screen:Admin: Approvals:approved` | 5 | handled:1a | duplicate: second key for an extension already written |
| 31 | `screen:Admin: Approvals:denied` | 5 | handled:5a | real: predicted, extension written |
| 32 | `screen:Composer:mention-picker` | 6 | not-applicable | noise: cannot arise here / other use case |
| 33 | `screen:Composer:not-in-channel-warning` | 6 | not-applicable | noise: cannot arise here / other use case |
| 34 | `screen:Composer:everyone-warning` | 6 | not-applicable | noise: cannot arise here / other use case |
| 35 | `screen:Composer:send-failed` | 6 | not-applicable | noise: cannot arise here / other use case |
| 36 | `screen:Composer:uploading` | 6 | not-applicable | noise: cannot arise here / other use case |
| 37 | `screen:Composer:upload-failed` | 6 | not-applicable | noise: cannot arise here / other use case |
| 38 | `screen:Composer:external-warning` | 6 | not-applicable | noise: main scenario already passes through it |
| 39 | `screen:Channel:empty` | 7 | not-applicable | noise: cannot arise here / other use case |
| 40 | `screen:Channel:archived` | 7 | not-applicable | noise: cannot arise here / other use case |
| 41 | `screen:Channel:preview-not-member` | 7 | not-applicable | noise: cannot arise here / other use case |
| 42 | `screen:Channel:history-limited` | 7 | not-applicable | noise: cannot arise here / other use case |
| 43 | `screen:Channel:offline-banner` | 7 | not-applicable | noise: cannot arise here / other use case |
| 44 | `screen:Channel:new-messages-bar` | 7 | not-applicable | noise: cannot arise here / other use case |
| 45 | `condition:offline` | uc | rule:r-offline-queue | closed by project rule |
| 46 | `condition:multi-device` | uc | not-applicable | noise: cannot arise here / other use case |
| 47 | `condition:free-plan` | uc | **open** | REAL, undrafted |
| 48 | `condition:session-expired` | uc | **open** | REAL but generic (same answer in every use case) |
| 49 | `persona:gwen` | uc | **open** | REAL, undrafted |

Lanes per anchor on the Map (candidates only): {'1': 16, '7': 13, '3': 2, '4': 3, '5': 3, '6': 7, 'uc': 5}

Extensions the candidate rule did not predict: ['1b', '4b', '4b.1a', '7a']

Derived scenarios:

```
  main: 1 > 2 > 3 > 4 > 5 > 6 > 7  => main outcome
  1a: 1a.1 > 1a.2 > 3 > 4 > 5 > 6 > 7  => main outcome
  1b: 1b.1  => FAILURE: She has to make a new channel.
  3a: 1 > 2 > 3a.1  => FAILURE: Not shared.
  4a: 1 > 2 > 3 > 4a.1 > 4 > 5 > 6 > 7  => main outcome
  4b: 1 > 2 > 3 > 4b.1 > 5 > 6 > 7  => main outcome
  4b.1a: 1 > 2 > 3 > 4b.1a.1  => FAILURE: Not shared.
  5a: 1 > 2 > 3 > 4 > 5a.1  => FAILURE: Not shared.
  5b: 1 > 2 > 3 > 4 > 5b.1 > 6 > 7  => main outcome
  7a: 1 > 2 > 3 > 4 > 5 > 6 > 7a.1  => SUCCESS: Partner side grows without Acme's admin.
```


### How the Inbox and the Map look at this size

- **Inbox: 470 rows** on first derivation (426 open branches, 13 unreached states, 20 uncaused transitions, 11 unconfirmed frequencies), for 11 use cases. After my triage of two use cases: 390. A real Slack model would have 60-100 use cases; at this rate the Inbox holds 3,000-4,000 open branches.
- Ordering is by use-case frequency, so the top of the Inbox is the 49 open branches of the daily `uc-msg-01` (`object:message:draft`, `object:message:scheduled`, `object:message:sending`…) followed by 38 of `uc-notif-01`. The 8 real questions are spread through them with nothing to tell them apart.
- The "one rule closes a candidate across use cases" route helps less than hoped: 4 rules closed 17 of 493. A rule needs one sentence that is true in every use case, and that is rare (4.4).
- **Map.** `uc-msg-01` step 1 gets 19 open-branch lanes (7 message states, 5 channel states, 7 composer states) beside its 2 real extensions; the lane above step 1 gets 7. `uc-guest-01` puts 66 lanes on 5 steps. Anchoring at "the first step that touches the object" stacks every state of `message` at step 1 even when the state only makes sense at step 4.
- **Coverage number.** "Branches decided" for `uc-msg-01` read 8 of 57 when I had written 11 extensions, and 51 of 57 after triage. Neither number says how well the use case is covered; the first punishes a well-covered use case, the second mostly counts noise dismissed.

**Does the candidate rule help or drown?** At this size it drowns. It did surface real things I had not thought of (the external-warning composer state on a shared channel; the recipient's notifications being off; the free plan having no Connect), so the idea is sound. But the owner pays about four dismissals per real hit, and the rule is blind to 41% of the branches that matter in a multi-user product.

## 4. Derived data that came out wrong or useless

### 4.1 Scenarios

- **Backward rejoins produce paths that revisit steps.** `uc-msg-01` `4b`: `1 > 2 > 3 > 4b.1 > 3 > 4 > 5 > 6`. Step 3 ("Omar's phone gets a push") plays twice, the second time for a different message. As a Walkthrough this is acceptable; as "a path" for duplicate detection or tests it is odd.
- **Self-rejoin for "during" events.** `uc-huddle-01` `5a` (network drops) derives `1 > 2 > 3 > 4 > 5a.1 > 5 > 6`: reconnecting comes before the step it interrupts.
- **Scenarios cross viewers without saying so.** `uc-msg-01` `3b` (Omar is on his desktop, so no push) rejoins step 4, where Omar "taps the push" on his phone. The derived path is `1 > 2 > 3b.1 > 4 > 5 > 6` and is nonsense at step 4, because the extension changed which device he is on and the rest of the main scenario assumed the phone. Any extension that changes surface or viewer breaks the tail it rejoins.
- **One extension at a time.** Real failures combine (offline and then DND). 97 scenarios is the count of single substitutions; the product's hard bugs live in pairs. I do not think the model should enumerate pairs, but the spec should say that scenarios are not the set of possible runs.
- **Nested paths are right** under my guess (9 in section 2): `1a.2a` gives `1a.1 > 1a.2a.1`.

### 4.2 Unreached states (13 of 88)

Useful: `Channel/history-limited`, `File viewer/no-access`, `App directory/restricted`, `Sign in/sso`, `Push/dm`, `Email/guest-invite` are real gaps in my use cases.

Wrong or useless:
- `Composer/empty`, `Connect invite/accept`, `Admin: Approvals/empty`: default or resting states that are passed through inside a step. Steps record one state each, so the state a step starts in is lost when I record the state it ends in (ambiguity 10).
- `Composer/uploading`: it happens, inside `uc-notif-01` step 5 ("The file uploads, then the message posts"). One step, one state.
- `Channel/offline-banner`: the offline case is handled by extension `2a` of `uc-msg-01`, which shows `Composer/send-failed`. So the decision says `condition:offline` is handled while the screen that exists for it is unreached. Decisions and reach are computed separately and can contradict each other.
- The suggested clearing action "Remove the state" would be wrong for every one of these.

### 4.3 Uncaused transitions (20 of 55)

- `channel:public>archived`, `private>archived`, `shared>archived`: uncaused, yet four extensions start from "the channel was archived" (`uc-msg-01` `2b`, `uc-msg-02` `3b`, `uc-guest-01` `5b`, `uc-offline-01` `3a`). The cause lives in `when` text. This is a true gap (no "archive a channel" use case) and the report is right, but it is one fact reported as three rows because of the flat state list (1.3).
- `account:active>away`, `away>active`, `active>dnd`, `dnd>active`: caused by timers and schedules; no step will ever list them. The clearing actions (propose a use case, add a rule, remove) do not fit. Needs "automatic" as a property of a transition.
- `membership:member>left`, `member>removed`, `file:shared>deleted`, `message:edited>deleted`: real, useful.
- Missing from the report: transitions that are caused but by the wrong instance (1.2), and creations (1.4). `app:requested` is entered by nothing and nothing says so.
- A transition counts as caused if any step anywhere lists it, whoever does it. `message:sent>edited` is "caused" by `uc-app-01` step 5, where a bot edits its own message. Had that been the only place, "a person edits their message" would read as covered.

### 4.4 Rules

A rule closes its key in every use case, with no scope.

- `r-offline-queue` ("anything the person sends is queued… and sent on reconnect") closed `condition:offline` in `uc-connect-01`, `uc-guest-01`, `uc-admin-01`, `uc-app-01`, `uc-search-01` (and `uc-offline-01`, where offline is the premise). None of the first five is about sending a message. Sending an invite offline, approving a request offline, deactivating a member offline: the rule answers none of them, and they now read as decided.
- `r-archived` ("read-only for everyone") closed `object:channel:archived` in `uc-connect-01`, where the real question is "can an archived channel be shared?", and in `uc-huddle-01`, where it is "what happens to a huddle when its channel is archived?".
- The rule stays out of the way only where an extension happens to claim the same key (`uc-huddle-01` `5a`, `uc-notif-01` `3a`). Where no extension exists, the only way to say "the rule does not answer this here" is to write some other decision, and there is no decision value that means "open on purpose".
- `r-deleted-msg` closed `object:message:deleted` in six use cases, among them `uc-connect-01`, `uc-guest-01` and `uc-admin-01`, where the key was pure noise. Right answer, useless question; so 6 of the 17 rule closures are noise removal, and 7 more are the wrong closures above.

### 4.5 Validation

`uc-app-01` `6a` declares `"candidate": "persona:maya"`; Maya is a persona of the use case, so no such candidate exists. The most common permission branch ("the other person in this use case is not allowed to do this step") cannot be a persona candidate at all.

## 5. Ranked spec changes

1. **Cut the candidate rule down before building the Inbox on it.** Evidence: 493 candidates for 11 use cases, 426 open after 86 extensions; in the hand-classified pair 62% are noise and 13% duplicates. Concretely: (a) a state the main scenario passes through is not a candidate; (b) only states marked as needing a decision generate candidates (for objects: states that another use case's transition can put the object into; for screens: states marked `kind: error | empty | blocked`); (c) only main steps generate candidates, so writing an extension never adds open rows (493 → 361 on its own); (d) candidates that one extension answers are grouped: an extension lists `candidates: []`, and a condition, the object state and the screen state it produces are one Inbox row.
2. **Add the viewer.** A step gets `viewer` (whose screen) apart from `actor`, and can carry several views. Evidence: the notes saying whose device a step is on; the huddle step with two states at once; `uc-admin-01` step 3; the derived scenario `3b` of `uc-msg-01` that rejoins onto the wrong device. Without this, multi-user products cannot be walked through.
3. **Event-triggered and ranged extensions.** `at` accepts a range or `*`; an extension can be triggered by another actor's transition or by a timeout, not only a `when` sentence. Then derive candidates from them: "for each object touched, each transition some other use case causes" and "for each hand-over to another actor, what if they never act". Evidence: 35 of 86 extensions (41%) had no candidate key; most are of these two kinds; three archive transitions are "uncaused" while four extensions depend on them.
4. **Scope rules, and let a rule decide a pattern.** A rule gets `appliesTo` (groups, use cases, or "use cases with a step that causes transition X") and can decide several keys. Evidence: `r-offline-queue` wrongly closed 5 use cases and `r-archived` 2; 6 more closures were of noise keys.
5. **Object model: dimensions, instances, creation.** Several state dimensions per object; `from: null`/`to: null`; a named instance on transitions; "automatic" transitions. Evidence: 1.2, 1.3, 1.4; `private>shared`; `object:membership:none` as a candidate everywhere; four presence transitions uncaused forever.
6. **Bring back actors beside personas, with roles.** Bots, outside parties and extras as actors without goals; a persona has a role with permissions; a use case can declare `requires: role`. Evidence: DeployBot and the partner admin written as `system`; the undefined "more than one role"; the `persona:maya` validation error; the extensions whose `when` is a permission (`uc-app-01` `6a`, `uc-guest-01` `1b` and `4a`, `uc-msg-03` `1b.1a`, `uc-connect-01` `1a`).
7. **Settings as an entity; preconditions in `start`.** `start.conditions` and `start.objects`; settings with values, declared per use case. Evidence: `uc-offline-01`; seven setting-dependent extensions expressed as prose; adding them as conditions would add about 15 × 11 candidates.
8. **Say what a step's `screenState` means (start or result), and let a step pass through states.** Evidence: 4 of 13 unreached states are artefacts of one-state-per-step; `Channel/offline-banner` unreached while offline is "handled".
9. **Repeat spans and use-case links.** `repeat` on steps; `end.continues` to another use case; more than one goal per use case. Evidence: `uc-msg-02` step 5; `uc-msg-01` `1a.2a`; `uc-app-01` filed under a goal its main actor does not have.
10. **Change the coverage number.** Report "real branches written" and "open questions" separately from "dismissed"; do not show decided/candidates as progress. Evidence: 8 of 57 with 11 extensions written, 51 of 57 after dismissing noise.
