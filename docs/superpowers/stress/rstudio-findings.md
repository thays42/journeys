# Stress test: the product model against an RStudio-like IDE

Spec tested: `docs/superpowers/specs/2026-12-09-product-model-design.md`.
Model: `/tmp/claude-0/s/790147121819/scratchpad/stress/rstudio/.journeys/` (`project.json` and 14 files in `use-cases/`).

How the numbers were made. Nothing in the spec is built, so I wrote the spec's derivation rules as a short script (`/tmp/claude-0/s/790147121819/scratchpad/stress/tools/derive.py`) and ran it over the model. Where the spec was unclear, the script uses the guesses listed in section 2. I checked the candidate lists and scenarios of uc-run-01, uc-pkg-01 and uc-session-01 against the files by reading them; the anchor counts in section 3 are counted by hand. The model itself is from public knowledge of RStudio; I did not run RStudio, so details of its behaviour may be slightly off. That does not affect the findings, which are about what the model could hold.

Size of the model: 4 personas, 6 goals, 3 surfaces, 23 screens with 78 states, 8 objects with 44 states and 85 transitions, 10 conditions, 5 rules, 14 use cases with 65 main steps and 78 extensions (8 nested), 92 derived scenarios.

Short verdict. Use cases with extensions hold the transaction-shaped parts well (install a package, restore with renv, commit and push, render, resume a server session). They hold the IDE's core badly: the edit-run loop, modes, panes that react together, and failures that can happen at any step. The candidate rule, as written, produces 597 candidates for 14 use cases, of which roughly 30% point at something real and 21 of my 78 real extensions are invisible to it.

---

## 1. Where the model could not express something

### 1.1 A step has one screen; an IDE changes four panes at once

uc-debug-01 step 3:

```json
{ "actor": "ana", "action": "Call the function from the console.",
  "response": "Execution pauses at the line. At once: Source shows a green arrow on the line, the console prompt becomes Browse[1]> with a debug toolbar, Environment switches to the function's frame, and a Traceback panel opens.",
  "screen": "Console", "screenState": "browse", ... }
```

One `screen`, one `screenState`. `Source:debug-line` and `Environment:function-frame` are "reached" only because I pointed steps 4 and 5 at those panes on purpose. In uc-run-01 I had to invent a step nobody takes, to give the Environment pane a turn:

```json
{ "actor": "system", "action": "The Environment pane lists the new data frame with its size.",
  "screen": "Environment", "screenState": "global",
  "note": "Not a step anyone takes: a pane reacting to step 1. Written as a system step because a step has one screen." }
```

What the model needs: a step that lists several `(screen, state)` pairs (`"shows": [{screen, state}, ...]`), or, better, a binding in `project.json` saying a screen state follows an object state (see 5.2).

### 1.2 One screen state per step, but a step passes through states

uc-build-01 step 4: the Build pane is `running` for a minute and then `passed`. I could record one. Result: `Build:running` is reported unreached, which is false. Same for `Render:running → done` inside one system step. With beats skipped there is no second place to put it; with beats, a `screen` beat can change screen but the spec gives beats no `screenState`.

Needs: `screenState` as a list in order, or `screenState` on a beat, counted by "unreached".

### 1.3 Failures that can happen at any step (Cockburn's `*a`)

A crash, a dropped connection, a busy session, memory running out: none belongs to a step. `at` takes one step. I used three workarounds, all poor:

- A project rule (`r-crash`, `r-conn`), which is text only: no steps, no screen state, so the Session aborted dialog is reached by no scenario in the use cases the rule "covers".
- A separate use case whose main scenario starts with the failure. uc-session-02 step 1: `"actor": "system", "action": "R hits a fatal error. ..."`, with the note "The main scenario starts with a failure that can happen in any step of any other use case." Nothing links the two.
- Attaching to an arbitrary step. uc-session-01 extension 3b happens between steps 2 and 3 with nobody present: `"note": "Happens between steps 2 and 3, with nobody there. Attached 'at 3' because an extension must attach to a step."`

Needs: `"at": "*"` and `"at": "2-4"` (a range), and a rule that can carry steps or point to a use case ("see uc-session-02" as a link, not prose).

### 1.4 No loop

The centre of the product is edit, run, look, edit. uc-run-01 step 6: `"note": "Steps 4-5 repeat an unknown number of times. No loop in the model, so the repeat is prose here."` Its frequency says `"cadence": "daily"` with the note that the inner loop runs hundreds of times a day. The ranking of screens by frequency will put the Console and Source below a monthly dialog if the monthly use case has more steps on it.

Backward rejoin is the only loop there is. 25 of my 78 extensions rejoin at or before their own `at` step ("fix it and try again"). The spec does not say this is allowed, and the derived scenario then repeats main steps (uc-doc-01 `3a: 1 2 3a.1 3a.2 2 3 4 5`).

Needs: `"repeat": {"from": 4, "to": 5}` on the use case (or on a step), and a per-step or per-loop rate. State plainly that `rejoin` may point backward.

### 1.5 No way to include another use case

"The package is missing" appears in uc-run-01, uc-doc-01, uc-build-01, uc-shiny-01. Its handling is the whole of uc-pkg-01, with seven extensions. I squashed it into one step:

```json
{ "actor": "ana", "action": "Click Install.", "response": "The package installs (uc-pkg-01).",
  "note": "This is uc-pkg-01 in full. There is no way to include a use case, so its main scenario is squashed into one step." }
```

So the seven failure branches of installing are not in uc-run-01's scenarios, and uc-pkg-01's candidates are not inherited. The same holds for "session crashed → uc-session-02" and "commit → uc-git-01".

Needs: a step or an extension `end` that names a use case: `{"include": "uc-pkg-01"}` and `{"end": {"continue": "uc-session-02"}}`.

### 1.6 Objects have instances and roles; `objects: ["session"]` cannot say which

- Two R processes. Render and background jobs run in a second R process. uc-doc-01 extension 3b is exactly the bug that this causes, and the model cannot state it: `"note": "Two sessions: the interactive one that has 'clean', and the render's, which does not. The model has one 'session' and no way to say which a step means."`
- Seven packages in one step. uc-pkg-01 step 3: `"note": "Seven package objects make this transition; the step can say 'package' once."` Extension 2b is about *one dependency* being `loaded` while *the target* is `not-installed`; both are "package".
- Thirty sessions. uc-session-03 step 4.

Needs: roles on a step's objects (`"objects": {"target": "package", "dep": "package"}` or `"session#render"`), and transitions that name the role.

### 1.7 One state per object; real objects have independent dimensions

uc-session-01 step 2:

```json
{ "actor": "system", "action": "The browser loses the server. R keeps running there.",
  "transitions": [{ "object": "session", "from": "busy", "to": "disconnected" }],
  "note": "The session is busy AND the client is disconnected. One state per object: I had to pick, and 'busy > disconnected' is a lie." }
```

The same problem with `repo` (working tree × index × relation to remote: I flattened to none/clean/modified/staged/ahead/diverged/conflicted, which cannot say "modified and ahead") and with `project` (open/closed × git × renv), which I gave up on and split into `library` and `repo`.

Needs: either several named state sets per object (`"states": {"run": [...], "link": [...]}`) or explicit advice to split into objects, plus a way to relate them.

### 1.8 Transitions: no creation, no "from any", no self-transition, no outside cause

- Creation. A render, a breakpoint and a plot come into being in a step. `{from, to}` needs a `from`. uc-doc-01 step 2: `"note": "The render object comes into being here. No transition can say so."` The derived data shows it: `script:untitled`, `library:absent` and `repo:none` are entered by no transition.
- From any state. Crash is possible from starting, idle, busy, debugging. I wrote four transitions; two are "uncaused" (`idle>crashed`, `debugging>crashed`) and always will be unless I write a use case per source state.
- Self-transition. Load All takes a package `loaded > loaded` with new code (uc-build-01 step 2). Reload App is `running > running`; I wrote it as two transitions.
- Outside causes. `package: installed > outdated` (CRAN publishes), `repo: clean > diverged` (a colleague pushes), `session: idle > disconnected` (network). No step causes them, by nature. The Inbox will ask me to "Propose use case, Add a rule, Remove the transition" for each, forever.

Needs: `from: null` (created) and `to: null`; `from: "*"`; a `cause: "external" | "time"` flag on a transition that takes it out of "uncaused".

### 1.9 Preconditions and the main scenario's own states

A use case cannot say "starts with the session idle and the package not installed". So every state the main scenario simply *is in* becomes a candidate needing a decision, and "handled" must name an extension. I had to write, in uc-run-01:

```json
"object:session:idle": { "decision": "not-applicable",
  "reason": "This is the main scenario's own state, not a branch. 'handled' needs an extension id and there is none.", "by": "claude", "confirmed": false }
```

and in uc-session-01, an invalid value because nothing valid fits:

```json
"condition:connection-drop": { "decision": "handled", "extension": "main", "by": "owner" }
```

Screens exempt the default state; objects have no default; and a screen's non-default state that the main scenario shows (uc-pkg-01 step 1 is on `Source:missing-package-banner`) is still a candidate. 19 of 136 candidates in the three use cases I triaged are of this kind.

Needs: `start.objects: {"session": "idle", "package": "not-installed"}`; candidates the main scenario itself visits (by `screenState`, by `start`, by the `from`/`to` of its transitions) are decided automatically as "main".

### 1.10 An extension handles several candidates; a candidate needs several extensions

`candidate` on an extension is one string; `handled` names one extension. In uc-pkg-01, extension 2b answers three keys (`object:package:loaded`, `screen:Console:restarted`, `screen:Install packages dialog:restart-prompt`); I wrote two of the decisions by hand. In the other direction, "session busy" in uc-run-02 matters at step 2 and at step 5 in different ways, and one decision covers both.

Needs: `candidate` as a list; `handled` with a list of extensions; or (better) derive "handled" from the extension's own steps: an extension whose steps show `Console:error` handles `screen:Console:error` without anyone saying so.

### 1.11 Rejoining in a different world

uc-run-02 extension 3a (R is killed) rejoins step 4, but the environment is empty, so step 4 as written will not work. uc-pkg-02 extension 4a rejoins step 5 but the outcome "same numbers" is no longer true: `"note": "Rejoins 5, but the outcome 'same numbers' is no longer promised. An extension that rejoins cannot change the outcome."`

Needs: an optional `outcome` text on a rejoining extension (a "degraded success"), or a third `end.outcome` value such as `"partial"`.

### 1.12 Branches by choice or by setting

"Run as a background job instead" (uc-run-02 1a, uc-shiny-01 1b), "answers n" (uc-pkg-02 3a), "clicks No" (uc-pkg-01 2b.1a), "presses Continue instead of stepping" (uc-debug-01 5b). They fit as extensions, but `when` reads oddly, and no candidate rule finds them. Settings are worse: "chunk output inline or in console", "save workspace on exit: always/never/ask", "Shiny in Viewer pane / window / external browser" each change steps in several use cases. A condition is a boolean label, so a three-valued setting becomes two or three conditions that exclude each other, and the model does not know that. I left settings out of conditions; they are in prose only.

Needs: conditions with values (`"shiny-viewer": {"values": ["pane", "window", "external"]}`), giving candidate keys `condition:shiny-viewer:window`.

### 1.13 Actors that are not personas, and work off every surface

- The thirty students in uc-session-03 act but are not a persona. `"note": "The actors are thirty students. They are not a persona ... Written as Tess."` Adding a persona `student` would add `persona:student` candidates to every use case under its goals.
- R itself, the server, CRAN and git are all "system". "System" in an IDE is at least two things with different failure modes: the IDE and the R process.
- Omar the admin works in a shell. I added a surface `shell` with no screens; his steps have `"surface": "shell"` and no `screen`. The README says only `"surface": null` means no screen. In uc-session-02 extension 2a the fix is in the OS file manager; README says that goes in a note.

Needs: actors separate from personas (`actors: {r: ..., server: ..., students: ...}`), with personas as the subset that own goals.

### 1.14 A use case with no goal, or several

Settings serve every goal: uc-settings-01 `"statusNote": "No goal fits: settings serve every goal. Filed under 'answer' because 'goal' takes one id."` Committing serves `repro` and `keep-work`. Debugging is done by Ana and Dev, but Dev is not a persona of `answer`.

Needs: `goals` as a list, and a decision on whether a use-case persona must belong to its goal.

### 1.15 The console is one screen with unbounded states

Much of the product's "UI" is text R prints: the renv prompt, compile prompts, tracebacks, git output. uc-pkg-02 step 2: `"screenState": "continuation", "note": "The prompt is console text. The IDE has no state for it; 'continuation' is the nearest screen state and it is wrong."` Either the Console gets a state per message (dozens) or important states are not states.

### 1.16 A state that is the absence of a screen

`Git:no-repo` is "the Git pane is not there". uc-git-01 1a: `"note": "The state is a pane that is absent. Recorded as Git:no-repo in the screen's states, but no step can stand on a screen that is not there."` It is permanently unreached.

### 1.17 One surface per screen

Every pane exists on desktop and in the browser. A screen has one `surface`. I declared panes as `desktop` and used them in browser steps; my validator pass flags 13 such steps. Declaring every pane twice would double the 78 screen states and their candidates.

---

## 2. Where the spec is ambiguous (and what I guessed)

| # | Question | My guess |
|---|---|---|
| 1 | Do candidates come from main steps only, or also from extension steps? ("its steps touch") | All steps. Otherwise `condition:offline` handled by an extension whose object is touched only there would not be a candidate. Main only gives 539 instead of 597. |
| 2 | "every persona with more than one role" | A persona of the use case that belongs to more than one goal. This makes `persona:ana` a candidate in Ana's own use cases (12 of 14), which is plainly useless; the other readings I could think of (several actors in one use case; a persona in several use cases) are no better. I could not find a reading that yields a useful candidate. |
| 3 | Does `at: 3` mean "instead of step 3" or "after step 3's action, before its response"? | Instead of. The scenario rule ("main up to the step before `at`") says so. Consequence: most extension first steps repeat the main step's action with a different response (uc-run-01 1a.1 repeats "Press Ctrl+Enter"). |
| 4 | May `rejoin` equal `at`, or point backward? | Yes. 25 extensions need it. |
| 5 | Nested ids. An extension of step `2b.1` | id `2b.1a`, `at: "2b.1"`, as the spec's one example. A nested extension that rejoins a *main* step (uc-git-01 `4b.2a` → 3) I assumed is allowed; the spec says "a step of its parent extension" for nested, which may be meant as the only option. |
| 6 | "accepted scenario" (in unreached/uncaused) | Any scenario in the spec files, as opposed to a draft. `status: wanted` vs `exists` is not considered. |
| 7 | A step with a `screen` and no `screenState` | Reaches the default state. |
| 8 | Is a use-case decision allowed to override a rule? | Yes ("its entry in `decisions`, else a matching project rule"). I rely on it three times. But the spec's example also stores `"decision": "rule", "rule": "r-deleted-shared"` in the use case, so a rule decision can be both stored and derived; which wins if the rule is deleted is not said. |
| 9 | Can a rule decide a `screen:` or `persona:` key, or several keys? | One key of any kind. `r-crash` should decide `object:session:crashed` and say something about `screen:Environment:empty`; it cannot. |
| 10 | Screen's `surface` vs a step's `surface` | Not enforced. |
| 11 | Is a `surface` with no screens, and a persona step with no `screen`, valid? | Yes (Omar's shell). |
| 12 | Must a use case's personas be among its goal's personas? | No. |
| 13 | Does an object count as "touched" if it appears only in `transitions`? | Yes (the spec says "`objects` or `transitions`"); but then `objects` is redundant on any step with a transition. I wrote both. |
| 14 | Where does a candidate anchor if only extension steps touch its object or screen? | No anchor. The spec says "the first main step that touches". In uc-run-01, 11 candidates (Console ×5, package ×6) have none. |
| 15 | Inbox: an uncaused transition is cleared by "Add a rule" | A rule `decides` a candidate key, and a transition is not a candidate key. I assumed a rule could name `transition:<object>:<from>:<to>`; the spec does not say so. |
| 16 | A stale-decision warning for a key that stops being a candidate when an unrelated step is edited | Assumed the decision is kept and warned about. With 114 not-applicable decisions written, removing one `objects` entry from one step would raise up to nine warnings. |
| 17 | Does a condition's scope use extension steps' surfaces? | Yes. One browser step in uc-doc-01 extension 3d brought both browser-only conditions into the whole use case. |
| 18 | Does an extension have its own `status` (main exists, extension wanted)? Its own frequency? | No; neither exists. Inbox ordering uses the use case's frequency, so a daily use case's absurd candidates outrank a monthly use case's serious ones. |

---

## 3. Scale

### 3.1 Counts

| Use case | Main steps | Extensions | Candidates | object / screen / condition / persona | Handled | By rule | Not applicable | Open |
|---|---|---|---|---|---|---|---|---|
| uc-run-01 * | 6 | 6 | 53 | 20 / 23 / 8 / 2 | 8 | 3 | 30 | 12 |
| uc-pkg-01 * | 4 | 7 | 51 | 20 / 21 / 8 / 2 | 11 | 3 | 32 | 5 |
| uc-session-01 * | 4 | 8 | 32 | 9 / 10 / 10 / 3 | 11 | 1 | 19 | 1 |
| uc-doc-01 * | 5 | 7 | 47 | 18 / 17 / 10 / 2 | 6 | 5 | 33 | 3 |
| uc-git-01 | 4 | 6 | 52 | 21 / 21 / 8 / 2 | 6 | 4 | 0 | 42 |
| uc-build-01 | 5 | 6 | 47 | 20 / 18 / 8 / 1 | 4 | 4 | 0 | 39 |
| uc-debug-01 | 7 | 4 | 46 | 18 / 18 / 8 / 2 | 3 | 4 | 0 | 39 |
| uc-shiny-01 | 5 | 5 | 46 | 17 / 19 / 8 / 2 | 4 | 3 | 0 | 39 |
| uc-run-02 | 5 | 5 | 45 | 14 / 21 / 8 / 2 | 2 | 4 | 0 | 39 |
| uc-session-03 | 4 | 5 | 45 | 22 / 12 / 10 / 1 | 5 | 5 | 0 | 35 |
| uc-session-02 | 5 | 4 | 43 | 14 / 18 / 8 / 3 | 2 | 4 | 0 | 37 |
| uc-pkg-02 | 5 | 7 | 38 | 20 / 8 / 8 / 2 | 5 | 4 | 0 | 29 |
| uc-doc-02 | 3 | 5 | 28 | 9 / 9 / 8 / 2 | 4 | 4 | 0 | 20 |
| uc-settings-01 | 3 | 3 | 24 | 0 / 12 / 10 / 2 | 1 | 3 | 0 | 20 |
| **Total** | 65 | 78 | **597** | 222 / 227 / 120 / 28 | 72 | 51 | 114 | **360** |

\* I triaged these four by hand (a decision and a reason for every candidate I had a view on). The other ten have only the decisions their extensions fill in automatically, plus the five rules. That is why their open counts are high: it is what the owner would see after writing good extensions and before doing any triage.

Averages: 43 candidates per use case, against 5.6 extensions I actually wrote. 111 distinct keys make the 597. Eight of the ten conditions are candidates in all 14 use cases; all nine session states are candidates in 13; all five non-default Console states in 12; all ten non-default Source states in 10.

### 3.2 Real vs noise, for the three use cases I classified key by key (136 candidates)

| Class | uc-run-01 | uc-pkg-01 | uc-session-01 | Sum | Share |
|---|---|---|---|---|---|
| Handled by an extension I had written | 8 keys (6 extensions) | 11 keys (6 extensions) | 10 keys (7 extensions) | 29 keys, 19 extensions | 21% |
| Real, and I had not written it | 4 | 4 | 4 | 12 | 9% |
| A second key for a real branch already counted | 3 | 0 | 0 | 3 | 2% |
| Decided by a rule (rightly) | 3 | 3 | 1 | 7 | 5% |
| The main scenario's own state | 8 | 6 | 5 | 19 | 14% |
| Noise: other use case, other surface, no effect | 27 | 27 | 12 | 66 | 49% |

The twelve real finds, to be fair to the rule:

- uc-run-01: the file changed on disk under her; the data frame is removed while its viewer tab is open (`screen:Data viewer:object-gone`); the file is larger than memory; old objects restored from `.RData` make the script seem to work.
- uc-pkg-01: R is busy when Install is clicked (the rule `r-busy` would have closed this wrongly); the project uses renv (two keys); an old version is installed, so no banner shows.
- uc-session-01: R is waiting at a prompt when the timeout comes; R was upgraded while the session was suspended; a crash with nobody connected (the rule `r-crash` would have closed this wrongly); account removed while away.

About five of the twelve deserve an extension. So: 136 rows read, to find about five extensions and to confirm 19 I already had. Each of the 66 noise rows costs a click and a reason; most of my reasons read "Other use case." or "Not here.", which is the owner telling the tool what the tool should have known.

In the other direction: **21 of my 78 extensions (27%) have no candidate key at all.** The rule cannot see them. They are among the most valuable in the model: "worked by hand but fails in render because the object lives only in her session" (uc-doc-01 3b), "clicks No to the restart prompt and gets a broken install" (uc-pkg-01 2b.1a), "the exported text is tiny" (uc-doc-02 3b), "the browser eats the shortcut" (uc-settings-01 3a), "an external pointer is dead after resume" (uc-session-01 3b.2a). They come from knowing the product, not from crossing states.

### 3.3 What the Inbox and the Map look like

Inbox with this model as it stands: 360 open branches + 125 unconfirmed values (111 not-applicable decisions by Claude, 14 frequencies) + 11 unreached states + 21 uncaused transitions = **517 rows**. With no triage and no rules it is 597 open branches. A real IDE model would have perhaps 60 use cases, not 14: about 2,500 candidates.

Note the trap in "Accept confirms; decisions by Claude are unconfirmed": if Claude does the triage outside a draft, each not-applicable becomes an "Unconfirmed Claude value" row. Triage by Claude moves 111 rows from one Inbox kind to another; the count does not fall.

Ordering by use-case frequency puts all 53 of uc-run-01's candidates (daily) above uc-session-02's (monthly), including `condition:no-build-tools` for running a line, above "the new session crashes again on startup".

Map for uc-run-01, by the anchor rule: step 1 gets 24 open-or-decided lanes (script 5, session 9, Source 10), because the first step touches the session, the script and the Source pane. The lane above step 1 gets 10 (8 conditions, 2 personas). Steps 2, 3 and 5 get 3, 2 and 3. Steps 4 and 6 get none, though step 4 is where two of the six extensions attach. Eleven candidates have no anchor (ambiguity 14). The Map of every IDE use case will look the same: everything piled on step 1, because step 1 always touches the session.

### 3.4 Does the candidate rule help or drown?

As written it drowns. The cause is that the rule is a cross product at the wrong grain:

- **Use case × all states of a touched object.** Touching `session` in any step brings nine candidates. An IDE use case always touches the session. Reachability is ignored: `session:suspended` is offered to desktop-only use cases; `package:installed` is offered to "install a package".
- **Use case × all non-default states of a shown screen.** Showing the Source pane brings ten, eight of which belong to debugging, git, recovery and Quarto.
- **Use case × every condition on its surfaces.** Surfaces are the only scope, so `no-build-tools` is asked of "export a plot" and "rebind a key".
- **Duplicates by construction.** `object:session:busy` and `screen:Console:busy`; `object:script:changed-on-disk` and `screen:Source:changed-on-disk`; `object:package:not-installed` and `screen:Source:missing-package-banner`. Screen states are mostly views of object states, and the model does not know it.

Rules help less than hoped. Five rules closed 51 keys, but two of the five were wrong in at least one use case: `r-busy` in uc-pkg-01 and uc-session-01, `r-crash` in uc-session-01. A rule closes a key silently in every use case where it appears, including ones written later; the owner never sees the question there. And I used one rule, `r-firstrun`, purely as a bulk not-applicable, which is a sign that the missing tool is a bulk not-applicable.

---

## 4. Derived data that came out wrong or useless

### 4.1 Scenarios

"The main scenario with one extension substituted" is right for nine in ten of mine. Where it goes wrong:

- **Scenarios that the model says succeed and do not.** uc-run-02 `3a: 1 2 3a.1 3a.2 4 5 END success`: step 4 re-sources a script in an empty session; uc-pkg-02 `4a: … 5 END success` with different package versions (see 1.11).
- **Repeats presented as a path.** uc-doc-01 `3a: 1 2 3a.1 3a.2 2 3 4 5` and `5a: 1 2 3 4 5a.1 5a.2 4 5`. As a walkthrough this is fine. As a test (later rounds) step 2 the second time starts from a failed render, not from none.
- **Only single substitutions.** The realistic bad day is two extensions together: no binary (3a) and no compiler (nested, fine), but also offline during a restart (2a with 2b), or push rejected (4b) then auth fails on the retry (4a). Nothing derives or even counts pairs. I do not want all pairs; I want to be able to name one.
- **Scenario counts mislead.** uc-run-01 has 7 scenarios; the actual behaviour is a loop with six exits. "Scenarios: 7" on the Use cases list says little.

### 4.2 Unreached screen states: 11 of 78, of which 2 are real

| State | Verdict |
|---|---|
| `Data viewer:object-gone`, `Packages:updates-available` | Real: nothing I modelled gets there. Useful. |
| `Install packages dialog:form`, `New project wizard:type`, `Sign in:form`, `Server home:sessions`, `Viewer:empty`, `Git:clean` | Default states. Every dialog must have one, and my steps stand on the interesting state. Noise. |
| `Build:running` | False: reached inside a step (1.2). |
| `Source:changed-on-disk` | False: uc-git-01 4b lists `script: saved > changed-on-disk`, but the step's screen is Review changes (1.1). |
| `Git:no-repo` | Cannot be reached: it is an absent pane (1.16). |

### 4.3 Uncaused transitions: 21 of 85

This is the best of the derived signals. Thirteen point at things I did not model and a full model should: update packages (`outdated > installing`), `renv::init` (`absent > synced`), quit (`idle > ended`), revert in git (`modified > clean`), save an untitled file, retry after a lock (`broken > installing`), clearing breakpoints. Keep it.

The eight that are wrong or unanswerable:

- Four have outside causes and never will have a step: `package: installed > outdated`, `repo: clean > diverged`, `session: idle > disconnected`, `session: disconnected > idle` (1.8).
- Two are the "from any" family: `session: idle > crashed`, `debugging > crashed`.
- Two are **false, because a rejoined step runs from a different state than the one it was written for.** uc-doc-01 3a rejoins step 2 ("Click Render") after a failure. In that scenario the render goes `failed > running`. Step 2 lists no such transition, because in the main scenario there is no render yet. So `render: failed > running` is "uncaused" although a scenario plainly does it. Same for `app: greyed > running` (uc-shiny-01 2a rejoins step 3, then step 4 reloads: step 4 says `running > stopped > running`). Transitions written on steps are only true on the path they were written for.

Also: `transitions` on steps and `transitions` on objects are the same facts written twice. Every one of my step transitions had to exist in `project.json` first or validation fails. For 85 transitions that is a lot of double entry.

### 4.4 Coverage numbers

"Branches decided: 41 of 53" for uc-run-01 says the use case is mostly covered. Thirty of the forty-one are not-applicable (seven of those are the main scenario's own states), and the loop and the include are missing. "Decided of candidates" measures clicks. A count of extensions, and of real open questions, would say more.

### 4.5 Persona candidates

28 candidates, none useful under my reading (ambiguity 2). The one real persona difference in the model, "Tess cannot write the site library", is `condition:library-not-writable`, not a persona fact. "Tess does this in a browser" is a surface fact. For this product, persona candidates should be dropped; a surface candidate (`surface:browser` for a use case written on desktop) would have found real differences: pop-up blocking, the browser eating shortcuts, file upload and download instead of the OS file dialog.

---

## 5. Is "use case with steps" the right unit for an IDE?

For part of it, yes. For the centre of it, no.

**Where it fits.** A goal, a start, a finish, and a known set of ways to go wrong: uc-pkg-01, uc-pkg-02, uc-git-01, uc-doc-01, uc-session-01, uc-session-03. These were easy to write, nested extensions worked as designed (`2b.1a`, `3a.2a`, `4b.2a`), and the files read well. uc-pkg-01 with its seven extensions is a better description of package installation than most documentation.

**Where it does not.** Four things, each of which the model could hold with a modest addition.

### 5.1 Modes: object state × command

The honest description of "R is busy" is not an extension in 13 use cases. It is a table:

| Command | idle | busy | awaiting-input | debugging | suspended / disconnected |
|---|---|---|---|---|---|
| Run line | runs | queued | appended to the expression | runs in the frame | n/a |
| Install package | runs | queued; restart prompt cannot restart | typed into the prompt (bad) | runs in frame | n/a |
| Render | separate process, unaffected | unaffected | unaffected | unaffected | ? |
| Restart R | restarts | asks to terminate | restarts | restarts | n/a |
| Quit | asks about workspace | asks to terminate | … | … | … |
| Stop | disabled | interrupts | cancels the prompt | exits the debugger | n/a |

This is what the candidate rule is groping for with `object:session:busy` in every use case. Holding it directly would replace about 120 session candidates with one table of some 30 cells, each decided once. How the model could hold it: an object state may carry `"mode": true`; a project-level `commands` list (or simply: the distinct first actions of use cases); and a decision per `(mode state, command)` instead of per `(use case, state)`. A rule is then a row or a cell of this table, with a scope.

### 5.2 Panes react to shared state

Console `busy`, Environment `stale`, the Stop button, and Packages being unresponsive are one fact seen four ways. Declare it once:

```json
"screens": { "Console": { "states": { "busy": { "when": "session:busy" }, "browse": { "when": "session:debugging" } } },
             "Environment": { "states": { "function-frame": { "when": "session:debugging" }, "stale": { "when": "session:busy" } } },
             "Source": { "states": { "debug-line": { "when": "session:debugging" }, "changed-on-disk": { "when": "script:changed-on-disk" } } } }
```

Then: a step that causes `session: busy > debugging` reaches all three screen states without naming them (fixes 1.1 and the false unreached in 4.2); the duplicate candidate pairs collapse to the object key (3.4); and the preview for each pane can be driven from object state. About 20 of my 55 non-default screen states are bound to an object state in this way.

### 5.3 The loop

Edit, run, look is one use case whose main scenario is a cycle. Give a use case `"repeat": {"from": 4, "to": 5, "until": "the picture answers the question"}`; draw it on the Map as a back arrow; let frequency sit on the loop. Backward rejoins are already drawn the same way.

### 5.4 Global interruptions

Crash, disconnect, suspend, out of memory. These are extensions of the product, not of a use case. Hold them as extensions with `"at": "*"` in `project.json` (or in a use case flagged `"interrupts": true`, which uc-session-01 and uc-session-02 really are), each with steps, a `candidate`, and an `end` that continues in a named use case. Every use case then shows the lane, collapsed, without a decision per use case; a use case can still override it (as uc-session-01 must for crash).

### 5.5 What should not be forced into use cases

Settings and shortcuts (uc-settings-01 has no objects, no goal, and three extensions the rule cannot see) are better as a list of options with the use cases each one changes (see 1.12). The spec's non-goals say features and capabilities are for later rounds; an IDE is largely a set of capabilities, so for this kind of product "later" will arrive early.

---

## 6. Ranked spec changes

1. **Make candidates reachable and scoped, not a cross product.** Evidence: 597 candidates for 78 extensions; 49% noise and 14% main-scenario states in the three use cases classified (3.2); Map piles 24 lanes on step 1 (3.3). Concretely: (a) exempt states the main scenario itself visits, using `start.objects` and the steps' own `screenState` and transitions (1.9); (b) offer an object state only if it is reachable from the state the use case is in at that step, by the object's transitions, and anchor it to that step; (c) give conditions a scope beyond surfaces (objects or groups they concern: `no-build-tools` concerns `package`); (d) add a bulk "not applicable to these use cases / this group" action, so rules stop being used for it.

2. **Bind screen states to object states (`when`).** Evidence: 1.1, three duplicate key families in 3.4, two false unreached states in 4.2, the invented system step in uc-run-01. This removes roughly a third of screen candidates and makes multi-pane steps expressible without changing the step shape.

3. **Extensions at any step, over a range, and project-level; rules that can carry steps and be scoped.** Evidence: 1.3; `r-busy` and `r-crash` each wrong in at least one use case; the Session aborted dialog is reached only in the use case built around it. Add `"at": "*"` and `"at": "2-4"`. Show a rule-decided candidate as decided-by-rule in each use case with a one-click "not here", rather than silently.

4. **Include and continue.** Evidence: 1.5; package-missing in four use cases; crash and commit handed off in prose. `{"include": "uc-pkg-01"}` as a step and `{"continue": "uc-session-02"}` as an end. Scenarios show the include as one collapsed step.

5. **Say what `rejoin` may do, and add loops.** Evidence: 25 backward rejoins of 78 extensions; the edit-run loop in prose (1.4); two false uncaused transitions from rejoined steps (4.3). Allow backward rejoin explicitly; add `repeat`; let a rejoining extension carry an `outcome`; and compute "uncaused" by walking each scenario's object state rather than reading the literal `from` on a step (or let a step's transition omit `from`).

6. **Transitions: creation, any-source, external cause.** Evidence: 1.8; 6 of the 21 uncaused are of these kinds and can never be cleared except by deleting true facts. `from: null`, `from: "*"`, `"cause": "external"`.

7. **Derive `handled` from the extension's steps; allow several keys and several extensions.** Evidence: 1.10; uc-pkg-01 2b answers three keys; I wrote "extension": "main" in uc-session-01 because nothing valid fits. An extension that shows a screen state or causes a transition into an object state handles that key. `candidate` stays as an override for conditions.

8. **Object roles on steps; several state sets per object.** Evidence: 1.6 (two R processes, seven packages, thirty sessions; uc-doc-01 3b cannot be stated), 1.7 (`busy > disconnected`). At minimum, let `objects` name a role (`"session": "render"`), and let an object declare independent state sets.

9. **Drop or redefine persona candidates; add surface candidates.** Evidence: 4.5; 28 persona candidates, none useful; the real differences were by surface. Define "role" or remove the clause.

10. **Stop counting triage by Claude as new Inbox rows; change what "coverage" counts.** Evidence: 111 not-applicable decisions by Claude become 111 "unconfirmed" rows (3.3); "41 of 53 decided" for a use case whose loop is unmodelled (4.4). Batch-confirm per use case; report extensions written and real open questions, not decided-of-candidates.

11. **Smaller fixes.** Actors separate from personas (1.13). `goals` as a list (1.14). A screen on several surfaces (1.17). `screenState` as a sequence within a step (1.2). Conditions with values, for settings (1.12). Frequency and status on an extension (ambiguity 18). Define `at` as "instead of" or "after" (ambiguity 3), and define the anchor of a candidate touched only in extensions (ambiguity 14).

What I would keep as it is: one file per use case; Cockburn ids and nested extensions (they worked every time); `end` as rejoin or outcome; uncaused transitions as an Inbox kind; the override order "decision, else rule, else open"; conditions scoped by surface (right idea, needs a second axis).
