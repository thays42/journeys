# Stress test, round 2: the RStudio model re-expressed in spec revision 2

Spec: `/home/user/journeys/docs/superpowers/specs/2026-12-09-product-model-design.md` (revision 2).
Round-1 model, untouched: `/tmp/claude-0/s/790147121819/scratchpad/stress/rstudio/.journeys`.
Upgraded model: `/tmp/claude-0/s/790147121819/scratchpad/stress/rstudio-v2/.journeys`.
The upgrade is a script, so every change can be read: `/tmp/claude-0/s/790147121819/scratchpad/stress/tools/upgrade_rstudio.py`.
Numbers come from `/tmp/claude-0/s/790147121819/scratchpad/stress/derive2.py` (not edited). Three things it does not report (stale decisions, a stricter uncaused count, one variant of the rule) come from `/tmp/claude-0/s/790147121819/scratchpad/stress/tools/check2.py`, which imports its functions.

What the upgrade did. Same 14 use cases, 65 main steps, 78 extensions. No step text changed. Changed: actors (`r`, `quarto` as external; `clock` as timer; a `student` persona with no goal), roles and three `requires`, `start.objects` on 13 use cases, `start.conditions` on one, 27 of 78 screen states bound with `when`, three external screens, `screen` moved to the pane where the action happens with the result in `ends` (101 uses), transitions with `from: null` (4), `"*"` (1), `cause` (10), two with `from` omitted, one `repeat`, one `include`, two `mode: after`, two `at` ranges, `candidates` lists, `appliesTo` on two rules, `concerns` on seven conditions, `elsewhere` on 8 decisions. Not used, because nothing honest called for them: `views`, `at: "*"`, `end.continues`, `agent` actors. Why is in section 3.

Short verdict. The revision removes most of the noise: 597 candidates become 241, open ones 360 become 97, and the Inbox would hold about 128 rows instead of 517. Commit-and-push (uc-git-01) goes from 52 candidates with 42 open to 8 candidates, all real, none open. But the revision did not make the rule see more of my extensions: 21 of 78 answered no candidate in round 1 and 21 of 78 answer none now. Eight that were invisible are now seen (by derived handling, not by the new candidate kinds, which rescued one extension); eight that were seen are now invisible. The eight it lost are the IDE's typical branches: the thing was in another state to begin with, or the user acts while R is busy.

---

## 1. Measures

### 1.1 The table

| | Round 1 (rev 1 rule, round-1 files) | Rev 2 rule, round-1 files | Rev 2 rule, upgraded files |
|---|---|---|---|
| Total candidates | 597 | 378 | **241** |
| Open before any not-applicable triage (open + dismissed by me) | 474 (360 + 114) | 268 (194 + 74) | **139** (97 + 34 not-applicable + 8 elsewhere) |
| Open after | 360 | 194 | **97** |
| Extensions answering no candidate (of 78) | 21 | 19 | **21** |
| Unreached screen states | 11 of 78 | 11 | **7** |
| Uncaused transitions | 21 of 85 | 21 | **10** by derive2; 11 counted strictly (see 3.6) |
| Validate warnings | 13 (steps on a screen of another surface; my own check) | 17 unknown object state, plus 58 stale decisions the script does not count | 0 unknown state, 0 stale (after I deleted 94 stale decisions); 14 keys in extension `candidates` lists that are not candidates |

Notes on the table.

- The same four use cases are triaged by hand as in round 1 (uc-run-01, uc-pkg-01, uc-session-01, uc-doc-01). The other ten have only what their extensions and the rules decide. So "open after" is comparable across columns.
- By kind, upgraded: object 96, condition 73, screen 62, external 7, silent 2, permission 1, agent 0. Round 1: object 222, screen 227, condition 120, persona 28.
- By status, upgraded: open 97, handled 65, rule 37, not-applicable 34, elsewhere 8.
- Per use case: 17 candidates on average (round 1: 43) against 5.6 extensions written. 57 distinct keys (round 1: 111).
- Inbox rows, upgraded: 97 open branches + 14 "unconfirmed" rows (one per use case now) + 7 unreached + 10 uncaused = about 128. Round 1: 517.
- In the four triaged use cases, 39 of 80 candidates are still dismissals (round 1: 114 of 183). Triage is still half clicking things away.
- The middle column shows how much of the gain is the rule alone (597 to 378) and how much needs the owner to re-express the model (378 to 241). The second part cost a few hundred edits to 15 files (101 `ends` alone).

### 1.2 Where the 241 still come from

| Source | Candidates | Open | Comment |
|---|---|---|---|
| `object:session:*` | 72 | 35 | Still the session cross product, cut from 9 states per use case to about 6. `suspended` and `disconnected` are offered to desktop use cases 23 times (16 open) because a transition has no surface scope. |
| `condition:low-memory`, `condition:workspace-restored` | 24 | 15 | Their honest scope is "anything that uses R", so `concerns: ["object:session"]` scopes nothing. |
| `condition:first-run`, `condition:same-project-twice` | 27 | 0 | Closed by two rules. `r-firstrun` is still a bulk not-applicable written as a rule. |
| `screen:Source:chunk-output / diagnostics / read-only-code` | 29 | 20 | The three Source states that mirror no object. They appear in 10 use cases, partly because of the new `screen` meaning (see 3.2). |
| `screen:Console:error` | 10 | 1 | A catch-all. Any extension that prints something red "handles" it (see 3.5). |
| Everything else | 79 | 26 | Mostly real. |

### 1.3 Hand classification, the same three use cases

Round 1: 136 candidates. Now: 62.

| Class | uc-run-01 | uc-pkg-01 | uc-session-01 | Sum | Share | Round 1 |
|---|---|---|---|---|---|---|
| Real | 10 | 9 | 8 | 27 | 44% | 48 of 136, 35% (handled 29, real and unwritten 12, rightly by rule 7) |
| Duplicate (second key for a branch already counted) | 1 | 2 | 4 | 7 | 11% | 3, 2% |
| Noise | 11 | 13 | 4 | 28 | 45% | 85, 63% (66 noise + 19 main-scenario states) |
| Total | 22 | 24 | 16 | 62 | | 136 |

Real share: 44%, up from 35%. Noise rows fell from 85 to 28. Real rows fell from 48 to 27; part of that fall is real loss, listed below.

Row by row:

- **uc-run-01, real (10):** `object:script:changed-on-disk`, `object:session:awaiting-input` (4a), `object:session:crashed` (rule), `screen:Console:error` (1a), `screen:Data viewer:object-gone`, `screen:Data viewer:truncated` (3a), `screen:Plots:error` (5a), `condition:low-memory`, `condition:same-project-twice` (rule), `condition:workspace-restored`. **Duplicate (1):** `object:session:ended` (same as crashed here). **Noise (11):** session `disconnected`, `suspended` (desktop), `starting`; Source `chunk-output`, `diagnostics`, `read-only-code`; `Environment:empty` and `Plots:empty` (what the pane showed before the main step, the last of the round-1 "main scenario's own state" kind); `Plots:history`; `object:script:recovered`; `condition:first-run`.
- **uc-pkg-01, real (9):** `object:session:awaiting-input` (3a), `object:session:crashed` (rule), `object:session:starting` (the only key through which 2b, the restart prompt, is now visible), `screen:Console:error`, `object:package:broken` (3c), `object:package:outdated`, `condition:library-not-writable` (3b), `condition:no-build-tools` (3a.2a), `condition:offline` (2a). **Duplicate (2):** `external:3` (its two extensions, 3a and 3c, each already have a key), `condition:r-version-mismatch` (it is 3a's "no binary for this R version"). **Noise (13):** script `changed-on-disk`, `unsaved`; the three Source states; session `disconnected`, `suspended`, `ended`, `debugging`; conditions `first-run`, `low-memory`, `same-project-twice` (the rule's text is about files, not installs), `workspace-restored`.
- **uc-session-01, real (8):** `condition:session-timeout` (3b), `object:session:awaiting-input`, `object:session:crashed`, `object:session:ended` (3c), `screen:Console:error` (4a), `Reconnect overlay:failed` (3d), `Reconnect overlay:opened-elsewhere` (3e), `condition:r-version-mismatch`. **Duplicate (4):** `object:session:suspended` (is `session-timeout`), `external:4` (is 4a), `condition:low-memory` (is 3c), `condition:same-project-twice` (is 3e). **Noise (4):** session `starting`, `debugging`; `first-run`; `workspace-restored`.

What the three use cases lost:

- Of the 12 real finds of round 1 (real, and I had not written an extension), 8 are still candidates and 4 are gone: "R is busy when Install is clicked" (`object:session:busy` is exempt because the main scenario enters busy), "the project uses renv" (two keys: the Packages states are now bound to `library`, which the use case does not touch), "account removed while away" (`screen:Sign in:refused`: Sign in is not on the main path).
- Of the 21 extensions in the three use cases, 19 had a key in round 1 and 18 have one now. Lost: uc-run-01 1b and 4b, uc-session-01 3a. Gained: uc-session-01 3b.2a and 3b.2b, by derivation (both weakly: see 3.5).
- No new real question appeared in these three use cases that round 1 did not already list. The new kinds added two keys here (`external:3`, `external:4`); both are duplicates.

### 1.4 The round-1 extensions that answered no candidate

Round 1 had 21. Eight now answer one:

| Extension | Now answered by | How good |
|---|---|---|
| uc-doc-01 3b (works by hand, fails in render) | `object:render:failed` by derivation; `external:3` by my declaration | Good. Derivation lumps it with 3a under one key; the `external:` key is the sharper question. |
| uc-doc-01 5a (no LaTeX), 5b (LaTeX fails) | `object:render:failed` by derivation; `external:5` by declaration | Good, same remark. |
| uc-pkg-02 4b (private GitHub package) | `object:library:restore-failed` by derivation; `external:4` by declaration | Good, same remark. |
| uc-build-01 5a (stops the check) | `screen:Build:running` | Fair: the step stands on the pane while it runs. |
| uc-pkg-01 2b.1a (clicks No) | `screen:Console:error` | Weak: it ends in an error message, so the catch-all matches. |
| uc-session-01 3b.2a (dead external pointer) | `screen:Console:error` | Weak, same reason. |
| uc-session-01 3b.2b (saved session cannot load) | `object:session:ended`, `starting`, `suspended` | Weak: it passes through those states. |

So four are found for the right reason. What found them is derived handling (the extension moves an object into a failure state), not the new candidate kinds: the rev 2 rule run on the round-1 files, which have no actors, already finds them. Take away every `external:`, `silent:` and `permission:` key from the upgraded model and 22 extensions answer nothing instead of 21. The new kinds rescued exactly one extension in this product (uc-session-03 2a, by `silent:3`). Every extension that an `external:` key answers is also answered by an object or screen key. The `external:` keys are better questions ("what if the PDF render fails" rather than "the render can be failed"), and each link had to be declared by hand in `candidates`; nothing derives it.

Thirteen still answer none:

| Extension | Why not |
|---|---|
| uc-build-01 5b (check NOTE) | The check runs inside Dev's step; no external actor step, so no `external:` key. |
| uc-debug-01 5b (Continue instead of step), uc-pkg-02 3a (answers n), uc-run-02 1a and uc-shiny-01 1b (run as background job) | A choice by the user. No candidate kind asks "what else could the user pick here". |
| uc-doc-01 3d (browser blocks the pop-up), uc-settings-01 3a (browser eats the keys) | A surface difference. Persona candidates were dropped; surface candidates were not added. |
| uc-run-02 5b (types while R is busy) | Mode × command. Deferred. |
| uc-run-02 3a.1a (interrupt lands while the dialog is open) | A race inside an extension. Candidates come from main steps only. |
| uc-doc-02 3b (exported text is tiny), uc-session-02 3a (edits after the last autosave), uc-settings-01 3b (binding missing on the other computer) | Product knowledge: no state, condition or actor carries it. |
| uc-session-02 5a (crashes again at the same line) | `crashed` is a state the main scenario enters, so it is exempt. |

And eight that had a key in round 1 have none now:

| Extension | Round-1 key | Why it is gone |
|---|---|---|
| uc-run-01 1b (package not installed) | `object:package:not-installed` | A different start state, not a state the package can move to from `loaded`. |
| uc-git-01 1a (not a git repository) | `object:repo:none` | Same: `none` is not one transition from `modified`. |
| uc-run-01 4b (previous line still running) | `object:session:busy` | The main scenario enters `busy`, so it is exempt everywhere in the use case. |
| uc-shiny-01 2b (runs a line while the app runs) | `object:session:busy` | Same. |
| uc-debug-01 5a (edits the file while paused) | `object:script:unsaved` | Exempt: the main scenario enters `unsaved` two steps later. |
| uc-pkg-02 5a (later installs another package) | `object:library:out-of-sync` | `out-of-sync` is the start state; derive2 counts a start state as entered. |
| uc-session-01 3a (sign-in expired) | `screen:Sign in:expired` | The screen appears only in the extension. Fair: main steps only. |
| uc-doc-01 5a.2a (offline while installing TinyTeX) | `condition:offline` | My own `concerns` scope (packages, library, repo) removed offline from this use case. Without the scope, offline is noise in eight others. |

Two more extensions kept an answer but lost their own key (uc-pkg-01 2b and uc-build-01 3a, both "an old copy is loaded": `object:package:loaded`); they are now matched only because they restart R.

---

## 2. Round-1 findings: fixed, partly fixed, not fixed

Numbers are the round-1 section numbers.

### Fixed

- **1.9 Preconditions and the main scenario's own states.** `start.objects` plus the exemption. The 19 "main scenario's own state" rows in three use cases are down to 2 (`Environment:empty`, `Plots:empty`). `start.conditions` replaced my invalid `"extension": "main"`. The fix overshoots: see 3.1.
- **1.10 One extension, several candidates, and the reverse.** Lists on both sides, and derived handling. I wrote no decision by hand for a second key. Derivation is too generous: see 3.5.
- **1.4 and 5.3 Loop.** `repeat` holds the edit-run loop; backward `rejoin` is now stated. Not fixed: a rate for the loop (uc-run-01's frequency still says "daily" for something done hundreds of times a day).
- **1.8 Transitions.** Creation (`from: null`: render, breakpoint, session, new file), any-source (`* > crashed` replaced four transitions and cleared two uncaused), outside cause (four uncaused cleared). Not fixed: self-transition (Load All, Reload App). New problems: 3.3 and 3.6.
- **4.5 Persona candidates.** Dropped. That also made it safe to add `student` as a persona.
- **4.4 Coverage as progress.** No ratio any more.
- **3.3 and ranked 10, Claude's triage becoming Inbox rows.** One "unconfirmed" row per use case.
- **Ambiguities 1, 2, 3, 4, 5, 14.** Main steps only; persona clause gone; `mode`; backward rejoin; a nested extension may rejoin any step; anchor is the step.
- **5.2 and ranked 2, screen states bound to object states.** Done as proposed. 27 of 78 states bound. `Source:debug-line` and `Environment:function-frame` are reached by the transition in uc-debug-01 step 3 without a step standing on them. `Source:changed-on-disk` and `Git:clean` are no longer falsely unreached. Screen candidates fell from 227 to 62.

### Partly fixed

- **1.1 Several panes change at once.** Fixed for panes that mirror an object state. A pane that changes without an object behind it (the Traceback panel, Environment listing a new data frame) still needs its own step; the invented system step in uc-run-01 is still there. `ends` gives a second slot, which I used 101 times, mostly for "pressed keys in Source, result in Console". `views` would hold more panes but is defined for other people's screens.
- **1.3 and 5.4 Failures at any step.** `at: "*"` and ranges exist, per use case. My finding was about failures that belong to the product: a crash in any step of any use case. That still needs a `*` extension copied into 13 use case files, or the rule `r-crash`, which is still text ending in "See uc-session-02". A rule cannot carry steps and cannot name a use case; a decision can (`elsewhere`). I was not allowed to add extensions, so `at: "*"` and `end.continues` are unused in the upgraded model. Ranges fitted twice (uc-run-01 4b at `4-5`, uc-shiny-01 2b at `2-4`). A range must be contiguous: "a chunk fails during the render" applies at steps 3 and 5 of uc-doc-01, not 4.
- **1.5 Include.** uc-run-01 1b is now one `include` step. Open: 3.4.
- **1.13 Actors.** `r` and `quarto` as external actors is the most useful single change for this product. A shell is now an external screen. Gaps: a human who is not a persona has no kind (I made the students a persona with no goal; the spec does not say that is allowed); the product's second back end (the Workbench server) is still `system`; `timer` actors produce no candidate.
- **3.4 Cross product.** See 1.2. Objects: 222 to 96. The session part is not fixed.
- **Rules (3.4, ranked 3).** `appliesTo` and "shown in each use case" are right. `r-busy`, which was wrong in two use cases, now closes nothing at all, because `object:session:busy` is never a candidate. A bulk not-applicable action now exists in Coverage, but `r-firstrun` still has to be a rule to cover future use cases.
- **4.2 Unreached.** 11 to 7. The two false ones are gone. Left: 2 real (`Data viewer:object-gone`, `Packages:updates-available`), 4 dialog default states (still noise), and `Git:no-repo` (1.16).
- **4.3 Uncaused.** 21 to 10. The 10 left are all real gaps in my model (quit, revert, update packages, clear a breakpoint, save an untitled file, and so on). The two false ones from rejoined steps are cleared by omitting `from`, at a cost (3.6). Transitions are still written twice, on the object and on the step.
- **Ambiguity 9.** A rule may decide a pattern. It still cannot decide two named keys; derive2 accepts a list, the spec does not.
- **Ambiguity 16, stale decisions.** 94 of my 187 round-1 decisions went stale in the upgrade (70 not-applicable, 24 handled). That is a one-off. The lasting problem is new: 3.1.

### Not fixed

- **1.2** A step passing through states (`Build: running` then `passed`). `screen` plus `ends` will be misused as "during" and "after".
- **1.6** Instances and roles (deferred). uc-doc-01 3b (two R processes) still cannot be stated. uc-pkg-01 2b lost its key because "the dependency" and "the target" are both `package`. uc-session-02 step 3 has two transitions of `script` that are two files.
- **1.7** State dimensions (deferred). `busy > disconnected` is still in uc-session-01.
- **1.11** A rejoin into a different world. No `outcome` on a rejoining extension. uc-run-02 3a and uc-pkg-02 4a still derive "success".
- **1.12** Branches by choice; settings with values (deferred).
- **1.14** One goal per use case.
- **1.15** The console as one screen. Worse in one way: `Console:error` is now the one unbound Console state and matches everything.
- **1.16** A state that is an absent pane. `Git:no-repo` is bound to `repo:none`, but a state that is only a start state or a `from` is never "entered", so it stays unreached.
- **1.17** One surface per screen. 16 steps stand on a screen declared for another surface. `validate` does not mention it.
- **4.1** Scenarios with two extensions; scenario counts for a loop.
- **5.1** Mode × command (deferred). How much it hurts: three extensions unanswered (uc-run-01 4b, uc-run-02 5b, uc-shiny-01 2b), one more by the same mechanism (uc-debug-01 5a), one real find lost (busy at Install), the rule that held the knowledge dead, and 72 session candidates (30% of all, 35 open) that are the rule's substitute for the table. For this product the deferral is the largest remaining cost.
- **Ambiguities 6, 7, 8, 10, 12, 13, 15, 17, 18.** "Accepted scenario" is still undefined; a step with a screen and no `screenState`; `"decision": "rule"` both stored and derived; screen surface against step surface; whether a use case's personas must belong to its goal; `objects` redundant beside `transitions`; a rule for an uncaused transition (a transition key is not a candidate key); whether condition scope reads extension steps; extension status and frequency.

---

## 3. New problems the revision introduced

### 3.1 The exemption for "states the main scenario enters" is use-case-wide

The rule drops `object:<o>:<s>` whenever the main scenario enters `s` at any step. That removed the 19 own-state rows. It also removed four of my extensions' keys:

- uc-debug-01 5a: the script is edited at step 5, while paused. The main scenario edits it at step 7. So "unsaved at step 5" is not asked.
- uc-run-01 4b and uc-shiny-01 2b: the user acts while R is busy. The main scenario makes R busy, so busy is never asked.
- uc-session-02 5a: R crashes a second time.

It also makes keys unstable in a new way. Add one transition to one main step and a key vanishes for the whole use case, leaving a stale decision; remove it and an old question comes back. In round 1 keys depended on which objects a use case touched. Now they depend on every transition in the main scenario.

Spec and script disagree here. The spec says "a state the main scenario itself enters". derive2 also counts `start.objects` states as entered. Read literally (start states not counted), the upgraded model gains three candidates, all real: `object:package:not-installed` in uc-pkg-01 (the install fails and you are back where you started: 3a.2a), the same in uc-pkg-02 (4a), and `object:library:out-of-sync` in uc-pkg-02 (5a). "Back to the start state" is the most common shape of failure; the script's reading hides it.

### 3.2 `screen` as "where the action happens" brings in candidates for the pane the keys were pressed in

Under the new meaning, "Run the ggplot code" happens in Source and ends in Plots. So uc-doc-02 (export a plot) now shows Source, and gets `screen:Source:chunk-output`, `diagnostics` and `read-only-code` as open candidates. Same in uc-settings-01 and seven others: 29 candidates, 20 open, none real outside their home use case. A step now shows two screens, so it draws candidates from two.

In an IDE the "screen where the action happens" is often arbitrary: a keyboard shortcut or a menu works from any pane (Load All, Test, Open Project, Render). I had to pick one. Two modellers will pick differently and get different candidate lists.

### 3.3 `from: null` and a missing `from` are different facts told apart by JSON null

`"from": null` means "created". No `from` means "whatever state it is in". derive2 already confuses them: in its uncaused check a step with explicit `null` counts as "takes any transition to its `to`". Evidence: after I wrote `breakpoint: null > deferred` in uc-debug-01 step 1, derive2 stopped reporting `breakpoint: armed > deferred` as uncaused. Nothing causes it. derive2 says 10 uncaused; told apart, 11. Many JSON tools drop null fields on rewrite, which turns a creation into "any state" silently. Use a word (`"from": "new"`).

### 3.4 `include` is underspecified

- Which fields does an include step have? I wrote `actor`, `action`, `surface`, `include`. The spec shows none.
- What state are objects in after it? The included main scenario moves `package` from `not-installed` to `loaded`; the spec does not say the walk continues from there. derive2 skips the step entirely.
- What if the included use case fails? uc-run-01 1b includes uc-pkg-01 and rejoins step 1. uc-pkg-01 has three failure ends. "Its candidates are not repeated here" means the including use case can neither see nor answer them.
- The included main scenario starts with the step I was already on (the banner). I deleted my own step 1b.1 to avoid showing it twice. There is no "include from step 2".

### 3.5 Derived "handled" credits an extension for passing through a state

"One of its steps enters that object state, or shows that screen state" counts every step of the extension, not the step where it leaves the main path. Ten candidates in the upgraded model are closed by derivation alone. At least five are coincidence:

- uc-run-02 `object:session:starting` "handled by 3a": 3a kills a stuck R and a new session starts. The candidate asks what happens if the session is restarting when Ana sources the script.
- uc-build-01 `object:session:starting` and `object:package:installed` "handled by 3a", for the same reason.
- uc-pkg-02 `screen:Console:error` "handled by 1a, 4a, 4a.1a, 4b"; uc-session-03 `screen:Console:error` "handled by 4b". Any red text closes it.

So "Open: 97" is flattered. The reverse also happens: a kept decision outranks derivation without notice. In uc-pkg-01 my round-1 decision says `object:session:starting` is not applicable, while extension 2b restarts R; the explorer would show "not applicable" and never mention 2b.

Related: an extension's `candidates` list can name a key that is not a candidate (14 in the upgraded model: 4 alternative start states, 4 exempt states, 3 screens seen only in extensions, 1 nested, 1 scoped out, 1 folded into its object). The spec lists "unknown candidate references" under errors. If that covers these, a one-line edit to a main step turns into errors in extensions; if it does not, the list silently means nothing. Say which.

### 3.6 Omitting `from` clears false uncaused transitions by over-crediting

"A step's transition with no `from` takes any transition to its `to`." I omitted `from` on "Click Render" (uc-doc-01 step 2) because extension 3a rejoins there with the render failed. That correctly clears `render: failed > running`. It also clears `render: stopped > running`, which no scenario takes (3c ends in failure). An honest modeller clears a true gap without knowing. The walk the spec already defines for candidates (state per step, per scenario) would give the exact answer.

A step with an explicit `from` that disagrees with the walked state (replayed after a backward rejoin, or simply wrong) is not mentioned under `validate`. In uc-session-03, round 1, step 4 said `session: idle > busy` when no earlier step had created a session; nothing would have flagged it.

### 3.7 `external:`, `silent:` and `permission:` depend on how steps were cut

A key appears only when the external system is the `actor` of a main step. I have seven such steps, all of the form "the render finishes". Most of the 54 persona-led main steps have R, CRAN or the git host answering inside the step ("Click Push. → git's output ends in main -> main"); they produce nothing. uc-git-01 step 4 is the most outside-dependent step in the model and has no `external:` key; its three extensions are found by other keys. A modeller who writes "Click Push" and "The host accepts" as two steps gets the key; one who writes one step does not. The same holds for `silent:`: the students act inside Tess's step in the round-1 text ("Ask the students to do the same"). I got `silent:3` only by making `student` the actor of a step whose action text is Tess's.

Of the ten new-kind candidates: `external` 7 (6 useful as prompts, though every extension they point to is also reached by an object or screen key; 1 noise: uc-session-02 `external:1`, where the step is itself the failure), `silent` 2 (`silent:2` is noise: Tess is the primary actor, and the real question at that hand-off is the reverse, "Omar has not done step 1", which no key asks), `permission` 1 (it fires because Tess lacks `admin` on a step Omar does; the question "what if Tess tries" is not one anybody would ask at a server shell). In this product the one real permission fact is still a condition (`library-not-writable`).

### 3.8 Step-number keys are unstable, and can rebind silently

uc-doc-01 has `external:3` (HTML render) and `external:5` (PDF render), each linked to its extensions by `candidates` lists. Insert two steps before step 3: the HTML render becomes step 5. The lists and any decision under `external:5` (5a "no LaTeX", 5b "LaTeX fails") now attach to the HTML render. No warning is possible, because `external:5` is still a valid key. With one inserted step both keys go stale instead, which at least warns. Extension ids, `at`, `rejoin`, `repeat` and comment anchors also carry step numbers, but those are references the tool can rewrite; a decision key is the identity of a question.

Related id questions the spec does not answer: an extension with `mode: after` at step 2 (my 3b in uc-session-01 kept its id; is it `2a` or `3b`?); the id of an extension at a range or at `*` (Cockburn writes `*a`).

### 3.9 `cause: external` and `timer` transitions have no scope

"It can happen during any use case that holds the object in its `from` state." `session: idle > suspended` (timer) and `idle > disconnected` (external) exist only on the server. They are candidates in every desktop use case that touches the session: 23 candidates, 16 open. Conditions have `surfaces`; transitions do not. `* > crashed` has the mirror problem: `*` includes `suspended` and `ended`, which cannot crash, and there is no "any except".

### 3.10 Anchors still pile on step 1, and a key has no step

88 of 241 candidates anchor at step 1 and 70 at "the use case". uc-run-01: 11 of 22 on step 1 (round 1: 24 of 53). The walk anchors a key at the first step where it is possible, not where it matters: uc-session-01 `object:session:suspended` anchors at step 1 (the session is idle there); the suspension happens after step 2. One key still covers every step: `object:session:ended` in uc-session-01 is "ended at step 1" and "ended at step 3", decided once.

### 3.11 `elsewhere` and `not-applicable` overlap

"Source shows read-only code while installing a package" is both not applicable here and at home in uc-debug-01. I converted seven such decisions to `elsewhere` and could have left them. Two owners will differ, and the Coverage counts (`dismissed`) hide the difference. `elsewhere` earns its place when the question is real here and answered there (my `permission:1`, pointing to uc-pkg-01 3b). Say that it means that.

### 3.12 Smaller points

- `viewer` "defaults to the actor, else the previous step's viewer". uc-session-02 starts with a step by `r`: there is no previous step. I set `viewer` by hand; `validate` should ask for it.
- The spec's example uses `start.conditions: ["signed-in"]`, a condition its `project.json` example does not declare.
- "Calls made in writing this" still says branches anchor to "the first step that touches their object or screen; conditions and personas to the whole use case". The Candidates table says otherwise.
- A step with two transitions of one object (`idle > busy`, `busy > idle`: "run a line") is common in my model. The spec does not say whether candidates are asked from the middle state. derive2 asks only from the state before the step.
- Nothing produces a candidate from `repeat`, a `timer` actor step, or a `requires` on an extension step.

### 3.13 Where derive2 and the spec disagree

1. Start states count as "entered" in the script (3.1). Costs three real candidates here.
2. Explicit `from: null` is treated as an omitted `from` in the uncaused check (3.3).
3. `appliesTo.notUseCases` and a list-valued `decides` work in the script and are not in the spec.
4. `permission:` uses the goal's personas plus the use case's personas; the spec says the goal's.
5. Stale decisions are a `validate` warning in the spec; the script does not count them (58 on the round-1 files).
6. Condition scope by `surfaces` reads main steps only; the spec says "steps".
7. The script reads `at`, `mode`, `repeat` and `include` nowhere and derives no scenarios. Unreached and uncaused use every step of every extension rather than "accepted scenarios". So the revision's scenario rules (ranges, `*`, `after`, backward rejoin, nested paths) are untested by these numbers.
8. `external` is tested on the screen state when making candidates and on the screen when computing unreached. Harmless here.

---

## 4. Top five remaining spec changes

**1. Ask "what if it did not start in that state", and make the exemption per step.**
Evidence: eight extensions that had a key in round 1 have none now (1.4); four of them are alternative start states (package not installed, no git repository, an old copy loaded twice) and four are states the main scenario enters at another step. Four of twelve real finds lost in the three classified use cases. Change: (a) let an object mark its first states (`"initial": true` on `not-installed`, `none`, `untitled`, `absent`, `stopped`); when `start.objects` puts an object in a later state, offer `object:<o>:<initial>` once, anchored at the first step that touches it. That finds uc-run-01 1b and uc-git-01 1a without a cross product. (b) Exempt a state at a step only if the object is in it or moves to it at that step. (c) Do not count start states as entered (three real candidates). (d) Say what an extension's `candidates` entry means when the key is not a candidate.

**2. Modes: a small table instead of 72 session candidates; and a scope on outside transitions.**
Evidence: `object:session:*` is 72 of 241 candidates and 35 of 97 open; `r-busy` closes nothing; three extensions and one real find about "acts while R is busy" are invisible (2, 5.1); 23 candidates are server-only states offered to desktop use cases (3.9). Change: an object may be marked `"mode": true`; its states are then not per-use-case candidates. Instead one project-level list, mode state × the first action of each use case, decided once per cell (a rule becomes a row). This is the deferred table at its smallest. Independently, give `timer` and `external` transitions `surfaces`, as conditions have.

**3. Make `external:`, `silent:` and `permission:` independent of step cutting, and give them stable keys.**
Evidence: 7 `external:` keys from the 7 steps I happened to write as "X finishes"; none for Push, Install or any step where the outside system answers inside a persona's step (3.7); `external:5` rebinding to the wrong render after an insertion (3.8); the new kinds made one extension visible that nothing else did, and every link was made by hand. Change: a step may name who answers it (`"responder": "r"`), which makes the same key as an actor step would. Key by a step id that survives insertion (an optional `"id"` on a step: `external:render-pdf`) or by actor plus occurrence. Suppress `external:` on the first step of a use case, and `silent:` when the persona taking over is the use case's first-listed persona.

**4. Tighten derived "handled", and deal with catch-all screen states.**
Evidence: 10 closures by derivation alone, at least 5 coincidental (3.5); `screen:Console:error` is a candidate in 10 use cases and matched by any extension that prints an error; a kept not-applicable decision hides an extension that plainly handles the key (uc-pkg-01). 29 Source candidates from three unbound states (3.2). Change: derive "handled" only from the extension's first step (where it leaves the main path) and from its `candidates` list; show later matches as "touches", to confirm. When a decision and a derivation disagree, show both. Let a screen state carry `"scope"` (groups or use cases) the way a rule does, so `Source:read-only-code` is asked only in debugging; or stop making candidates from the `screen` a step acts on and use only `ends` and system steps.

**5. Product-level interruptions and exact reach checks.**
Evidence: `r-crash` is still prose ending "See uc-session-02"; `at: "*"` and `end.continues` are unused because the crash is not an extension of any one use case (2, 1.3); `render: stopped > running` cleared falsely by an omitted `from`, `breakpoint: armed > deferred` cleared falsely by a null (3.3, 3.6); 4 of 7 unreached states are dialog defaults; `Git:no-repo` unreachable by definition. Change: allow an extension with `at: "*"` in `project.json` (or let a rule carry `continues: "<use case>"`), shown as one collapsed lane in every use case it applies to and overridable there. Compute uncaused and unreached by walking each scenario's object states, which the candidate rule already does for the main scenario; then `from` can always be omitted and never over-credits. Replace `null` with a word. Do not report a default state as unreached when another state of the same screen is reached; count a `start.objects` state as entered for bound screen states.

Below the line, still open from round 1 and cheap: `goals` as a list (1.14), screens on several surfaces (1.17), an `outcome` on a rejoining extension (1.11), `at` as a list of steps rather than a contiguous range, a kind for a human actor who is not a persona, the fields and failure behaviour of `include` (3.4).
