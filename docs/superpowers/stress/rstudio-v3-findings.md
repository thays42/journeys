# Stress test, round 3: the RStudio model re-expressed in spec revision 3

Spec: `/home/user/journeys/docs/superpowers/specs/2026-12-09-product-model-design.md` (revision 3).
Upgraded model: `/tmp/claude-0/s/790147121819/scratchpad/stress/rstudio-v3/.journeys`.
The upgrade is a script, so every change can be read: `/tmp/claude-0/s/790147121819/scratchpad/stress/tools/upgrade3_rstudio.py` and `/tmp/claude-0/s/790147121819/scratchpad/stress/tools/upgrade3_decisions.py`.
Numbers come from `/tmp/claude-0/s/790147121819/scratchpad/stress/derive3.py`, not edited. The split of "predicted" into derived and declared comes from `/tmp/claude-0/s/790147121819/scratchpad/stress/tools/stats3.py`, which imports it.
The edit test is in `/tmp/claude-0/s/790147121819/scratchpad/stress/tools2/rs-edit/.journeys`.

What the upgrade did. Same 14 use cases and 78 extensions. Main steps are 64, not 65: the invented system step in uc-run-01 ("the Environment pane lists the new data frame") is now a `views` entry on the step that causes it, which is what its round-1 note asked for. No step text changed. One extension moved: uc-session-03 `not-in-group` was attached to Tess's step and is now at the students' step, where it belongs.

Constructs used: stable ids for all steps and extensions; `uses` on 31 steps; `inputs` on 6 steps; `variants` on 3 use cases; instances (`session#job`, `session#render`, `session#student`, `session#tess`, `package#dep`, `script#edited`, `script#new`); `from: "none"`; `except` on the crash transition; one `final` state; `surfaces` on the four server-only session transitions; screen `requires` on two screens; `ask: false` on 7 screen states; one condition with `values` (`client`: desktop, browser); `include` with `from`/`to`; one product-wide extension (the crash, replacing rule `r-crash`) ending in `continues` with an outcome; `rejoin: "resume"`; `at` as a list (2); `on` (11) and `answers`; decisions `open` (1), `elsewhere` (7), `not-applicable` (54). One new rule, `r-error`, deciding `external:r@*`. Not used: `agent` and `person` actors, `derived` causes, a sub-function (uc-pkg-01 is included but has its own goal).

Short verdict. Revision 3 does what round 2 asked for: unpredicted extensions fall from 21 to 7, keys survive an insert and a reorder, and the walk found real errors in my model. The price is that candidates went back up by 61% (241 to 388) and open ones by 81% (97 to 176). Part of the fall in "unpredicted" is density, not foresight: with 28 questions per use case, most branches touch one. By my count the rule really foresees 59 of 78 extensions.

---

## 1. Measures

### 1.1 The table

| | Round 1 (rev 1) | Round 2 (rev 2) | Rev 3 rule on the round-2 files | Round 3 (rev 3, upgraded) |
|---|---|---|---|---|
| Candidates | 597 | 241 | 343 | **388** |
| Open before triage (open + dismissed by me) | 474 | 139 | 233 | **237** (176 + 54 not-applicable + 7 elsewhere) |
| Open after | 360 | 97 | 194 | **176** |
| Unpredicted extensions (of 78) | 21 | 21 | 10 | **7** |
| Unreached screen states | 11 | 7 | 9 | **6** |
| Uncaused transitions | 21 | 10 (11 strictly) | 13 | **13** |
| Stale decisions | 0 | 0 | 4 | **0** |
| Warnings | 13 | 0 | 28 (17 distinct) | **3** |

Notes.

- Same triage as before: four use cases decided by hand (uc-run-01, uc-pkg-01, uc-session-01, uc-doc-01), ten left as the tool leaves them. In the four, I had to write 25 new decisions for keys that revision 2 had removed and revision 3 brought back; for 9 of them I reused my round-1 reason word for word.
- By kind: object 162, screen 94, condition 64, external 43, extension 12, input 8, variant 3, silent 2.
- By status: open 176, handled 115, not-applicable 54, rule 36, elsewhere 7.
- Per use case: 28 candidates against 5.6 extensions (round 2: 17; round 1: 43).
- Two adjustments that are defects in the script or the spec, not in the model (section 3): if a product-wide extension answered its own key and the object key its first step enters, open would be 159; if `surfaces` on a timer or external transition also applied to "other ways out", open would be 145 and candidates 368.
- Without the new rule `r-error` open would be 195. The rule closes 19 `external:r@…` keys.
- Uncaused is 13 because the walk is exact now. Round 2's 10 included two I had cleared falsely by omitting `from` (`render: stopped > running`, `app: greyed > running`). All 13 are real gaps.
- Unreached 6: two real (`Data viewer:object-gone`, `Packages:updates-available`) and four dialog defaults that no step shows in their default state.
- The 3 warnings left are true. Two say that uc-session-03's extensions `over-memory` and `stuck` rejoin the main path with the student's session dead and nobody starting a new one: a missing step I had not seen in two rounds. One is structural (3.6).
- Inbox rows are now grouped (one row per use case for all its open branches), so the Inbox would show about 47 rows: 14 + 14 unreviewed + 6 + 13. The 176 are behind the 14.

### 1.2 Where the 388 come from

| Family | Candidates | Open | Comment |
|---|---|---|---|
| `object:session:*` | 98 | 49 | Round 2: 72. Every use case that runs code takes `idle → busy → idle`, and "other ways out" then asks every other exit from idle and from busy. Seven states, twelve use cases. |
| `screen:Source:*` | 56 | 41 | Round 2: 29. Bound states now come back as screen candidates when their object key is not a candidate here (3.3). |
| `external:*` | 43 | 2 | 35 are `external:r@<step>`. 16 are answered by an extension; 19 are closed only by the blanket rule (3.4). |
| `object:script:*` | 36 | 20 | 16 are "already there: untitled / unsaved", none real. |
| conditions | 64 | 28 | `low-memory` and `workspace-restored` are still asked of everything that uses R (24). |
| `extension:crash` | 12 | 10 | Open because nothing gives the key a status (3.2). |
| other object, other screen, input, variant, silent | 79 | 26 | Mostly real. |

### 1.3 Hand classification, the same three use cases

All candidates (comparable with rounds 1 and 2):

| | uc-run-01 | uc-pkg-01 | uc-session-01 | Sum | Share | Round 2 | Round 1 |
|---|---|---|---|---|---|---|---|
| Real | 13 | 11 | 8 | 32 | 37% | 27 of 62, 44% | 48 of 136, 35% |
| Duplicate | 6 | 8 | 5 | 19 | 22% | 7, 11% | 3, 2% |
| Noise | 12 | 17 | 7 | 36 | 41% | 28, 45% | 85, 63% |
| Total | 31 | 36 | 20 | 87 | | 62 | 136 |

The candidates the owner has to look at (open, or dismissed by me), which is what "open candidates" means before triage:

| | Real | Duplicate | Noise | Total |
|---|---|---|---|---|
| Round 3 | 12 (24%) | 7 (14%) | 31 (62%) | 50 |
| Round 2 | 8 (22%) | 3 (8%) | 25 (69%) | 36 |

So five more real rows in total, four more among those needing a decision, for 25 more rows read. The real ones that came back: "R is busy" in uc-run-01 and uc-pkg-01, "the banner: package not installed" in uc-run-01, "the install fails and the package is still not installed" and "the project uses renv" in uc-pkg-01, "run a line while paused in the debugger" in uc-run-01. Three of the four real finds round 2 lost are candidates again; the fourth (`Sign in:refused`, account removed while away) is not.

Duplicates tripled. Their sources: `external:r@step` beside the screen or object key the same extension already answers (7), `extension:crash` beside `object:session:crashed` (3), a condition beside the state it causes (5), `input:` beside the state it causes (1), others (3).

One real question is asked and at once hidden. uc-pkg-01 `object:session:busy` ("R is busy when Install is clicked", a round-1 find) is a candidate again, and is shown as handled by extension `no-restart`, whose first step happens to end on a busy console.

### 1.4 Predicted: how

| | Extensions |
|---|---|
| Predicted by something derived from their first step or `on`, and the key asks what the extension is about | 59 |
| Predicted only because I declared a variant or a condition value that restates the branch | 5 |
| "Predicted" by coincidence | 7 |
| Unpredicted | 7 |

Declared restatements: `variant:run-in:background-job` (uc-run-02 `bg-job`, uc-shiny-01 `bg-job`), `variant:proceed:n` (uc-pkg-02 `declines`), `condition:client=browser` (uc-doc-01 `popup-blocked`, uc-settings-01 `browser-keys`). I wrote each variant because I already knew the branch. That is a fair way to record a choice, but it is the modeller predicting, not the rule.

Coincidences: the extension's first step passes through a session state, or shows the catch-all `Console:error`, and that key happens to be a candidate. uc-build-01 `old-copy` (matches "package not yet loaded" and "session restarting"), uc-debug-01 `continue` (matches busy, idle, debugging), uc-pkg-01 `dep-loaded` (its step stands on the banner, bound to `package:not-installed`), uc-pkg-01 `no-restart`, uc-session-01 `dead-pointer` and `cannot-load`, uc-session-02 `lost-seconds`.

### 1.5 Every still-unpredicted extension, classified

(a) a candidate kind could reasonably predict it; (b) a choice or an idea no rule should derive.

| Extension | Class | What would predict it |
|---|---|---|
| uc-git-01 `no-repo` (not a git repository) | a | "Already there" looks one transition back from the start state (`clean → modified`). The repository not existing is two back (`none → clean`). Ask "does not exist yet" for any start object that has a `none →` transition. |
| uc-session-01 `signin-expired` | a | A "while held" timer candidate, as in the spec's own "the token expired". My model has no sign-in object; with one (`login: valid → expired`, timer) the rule finds it. A modelling gap the rule cannot point at. |
| uc-doc-01 `offline` (no internet while installing TinyTeX, nested) | a | `external:` or `condition:` asked on an extension's steps. Candidates come from main steps only, so a nested branch is never foreseen. |
| uc-run-02 `late-interrupt` (the interrupt lands while the dialog is open, nested) | a, weakly | Same: `external:r@` on the extension step that waits for R. |
| uc-doc-02 `earlier-plot` (wants the plot before this one) | b | A choice. It was predicted in round 2 by `Plots:history`; I marked that state `ask: false` because it is a mode, and the extension went with it. |
| uc-doc-02 `tiny-text` (exported text is tiny) | b | Product knowledge. `input:width@save` asks "empty, out of range, malformed"; the size is valid and the result surprises. |
| uc-settings-01 `other-computer` (binding missing on the other machine) | b | Product knowledge; would need settings as an entity (deferred). |

And the seven coincidental ones: `old-copy` and `dep-loaded` are (a) (a second instance of an object in a state of its own: instances make no candidates); `cannot-load` is (a) (a failure at an extension step); `lost-seconds` is (a), weakly (an autosave timer); `continue`, `no-restart` and `dead-pointer` are (b).

So of the 14 the rule does not really foresee: 8 (a), 6 (b).

---

## 2. Edit test

Use case: uc-run-01 (5 main steps, 6 extensions, 13 decisions, 3 `answers` keys with step ids, one range, one `repeat`). Edit: inserted a step `glimpse` after `view`; swapped `summarise` and `plot`. New order: read, view, glimpse, plot, summarise, save.

What held:

- Decisions: 13 of 13 still valid. None stale, none re-pointed.
- `answers`: `external:r@read`, `external:r@plot`, `input:expression@summarise` all still attach to the same steps.
- No stale decision, no warning. The new step made one new candidate (`external:r@glimpse`), closed by the rule.

In round 2 the same kind of edit would have re-attached step-number keys. That is fixed.

What changed silently (derive3 reports nothing; the spec's `validate` list has no check for any of it):

| Reference | Before | After | Problem |
|---|---|---|---|
| `wide-data`: at `view`, rejoin `summarise` | read, wide-data-1, summarise, plot, save | read, wide-data-1, summarise, save | Meant "carry on with the next step". Now skips the new step and `plot`. |
| `pane-small`: at `plot`, rejoin `save` | …summarise, pane-small, save | …glimpse, pane-small, save | Same: now skips `summarise`. |
| `still-running`: at `summarise..plot`, rejoin `resume` | leaves at summarise, resumes at plot | leaves at summarise (now the last step of the pair), resumes at save | The range is inverted. Nothing says so. |
| `repeat` from `summarise` to `plot` | a loop over two steps | from a later step to an earlier one | Inverted. Nothing says so. |

Three of six extension scenarios changed meaning with no signal. The cause is that "rejoin the next step" must be written as that step's id. In the whole model 18 of 78 extensions rejoin the step right after their `at`; each one silently skips any step inserted there. `rejoin: "resume"` says the right thing but is defined only for ranges, lists and `*`.

---

## 3. New problems in revision 3

### 3.1 "Other ways out" brought the session cross product back

At every transition the path takes out of a state, the rule asks every other transition out of that state. An IDE step that runs code takes `idle → busy → idle`, so it asks every exit from idle and every exit from busy: `awaiting-input`, `starting`, `ended`, `crashed`, `suspended`, `disconnected`, `debugging`, in each of twelve use cases. 125 object candidates are "other way out"; 68 are open. `object:session:*` is 98 candidates (round 2: 72), 49 open.

Most of these are not alternatives to the step. "Other ways out of idle" when Ana presses Ctrl+Enter asks what else could have happened to an idle session before she acted. The useful half is the middle state: what else can happen once R is busy (`debugging`, `awaiting-input`, `crashed`).

The states the main scenario itself moves through are back too, by another door: uc-session-01 asks `object:session:disconnected` at step `start` (other way out of idle), and the use case is about a disconnection one step later.

How much the deferred mode table hurts now: the question it would hold is finally asked. `object:session:busy` ("already there") is a candidate in 10 use cases and predicts three extensions that round 2 could not see (uc-run-01 `still-running`, uc-run-02 `types-ahead`, uc-shiny-01 `line-while-running`). But it is one key per use case, so "busy at Install" in uc-pkg-01 is closed by an unrelated extension (1.3), and the other 88 session candidates are the cost of not having the table. A quarter of all candidates and 28% of open ones are session states.

### 3.2 A product-wide extension has no status and answers nothing

I followed the guide ("something that can happen at any step: a product-wide extension, not a rule") and turned rule `r-crash` into extension `crash`, ending in `continues: uc-session-02`. Result:

- `extension:crash` is a candidate in 12 use cases and open in 10. The status order (decision, handled, rule, open) has no line for it. The only decision available turns the extension off.
- `object:session:crashed` is still a separate candidate in those 12, and the product-wide extension, whose first step enters that state, does not answer it. Open in 7; I closed 3 more by hand with `elsewhere`.
- derive3 makes no scenario for it and does not walk its steps.

So following the guide left 17 more open rows than keeping the rule. The construct is right; it needs: handled by itself; its first step answers object and screen keys in each use case it applies to; `appliesTo` able to say "use cases that touch object X" (I listed seven groups by hand).

The same shape is waiting for conditions: `r-conn` (connection drop, "See uc-session-01") should be a product-wide extension too, but `condition:connection-drop` would then stay open beside it. I left it a rule.

### 3.3 Bound screen states that fold nowhere come back as candidates

"A bound state folds only into a key that is a candidate here." So `Source:conflict-markers` (bound to `repo:conflicted`) is a screen candidate in every use case that shows Source and does not touch the repository: 10 use cases, all open. Same for `breakpoint-deferred` (9), `missing-package-banner` (9, 8 open), `unsaved`, `recovered`, `changed-on-disk`. Source candidates went from 29 to 56, 41 open.

The change did rescue one extension: `missing-package-banner` is what predicts uc-run-01 `pkg-missing`, because `package:not-installed` is two transitions from the start state and "already there" does not reach it. One prediction, 55 rows.

A bound state whose object the use case neither touches nor starts with is not in play; asking it is the round-1 cross product. `ask: false` does not fit these (they are facts, not modes), and a screen state still has no scope.

### 3.4 `uses` with an engine makes one key per step

The guide says to name an outside system that answers inside a step. In an IDE, R answers inside almost every step. Applied honestly, `uses: ["r"]` is on 28 steps and R is the actor of 7 more: 35 `external:r@<step>` keys. 16 are answered by extensions (`wont-stop`, `crash-again`, `line-errors`, `stuck` and others: good, sharper than the screen keys). The other 19 ask the same thing again at the next step ("what if this line errors") and I closed them with one rule, `r-error`, whose text is true and says nothing.

Every extension an `external:r@` key answers is also answered by an object or screen key, except `stop-check`. As in round 2, the kind sharpens questions more than it finds branches; now it also costs a blanket rule. There is no way to say "ask this once per use case" for an actor.

### 3.5 "Already there" looks one transition back, and `start.objects` now makes candidates

- One back only: `repo` starts `modified`; the rule asks `clean` ("nothing to commit": real, and I had not written it), not `none` (uc-git-01 `no-repo` stays unpredicted). `package` starts `loaded` in uc-build-01; the rule asks `installed`, not the extension's "an old copy is attached".
- For `script` it is noise: 16 candidates "not yet saved: untitled / unsaved", none real.
- Declaring a precondition costs rows. In round 2 uc-run-01 said `start.objects: {package: loaded}` because the main path assumes it. In revision 3 that line produced `object:package:installed` and put four package conditions in scope (offline, no compiler, library not writable, R version): five noise rows from an object no main step touches. I removed the line. A modeller will learn to under-declare.

### 3.6 An extension that starts from another state always fails the walk

uc-git-01 `no-repo` begins with no repository. Its step says `repo: none → clean`. The walk starts every scenario from `start.objects` (`modified`), so `validate` warns "repo is modified, step says from none", for ever. Omitting `from` is worse: the walk then records `modified → clean`, which wrongly marked a real uncaused transition as taken until I put the `from` back. An extension needs a way to say "here the object starts as …". The same holds for any "already there" branch that is written out, which is exactly what the new candidates ask the owner to write.

### 3.7 Rejoin and ranges are brittle under edits (see section 2)

- No way to say "carry on with the next step" for a single-step `at`. 18 of 78 extensions mean that.
- No way to say "retry the step I left". uc-doc-01 `chunk-error` is at `["html", "pdf"]` and rejoins `render`; from `pdf` it should rejoin `render-pdf`. With a list, a fixed rejoin is right for one member only. The scenario is derived from the first member alone, so the wrong one is never walked.
- An inverted range or `repeat` after a reorder is not reported.
- "For `external:` … it is at that step and lists the key": an extension at a list answers one key per member; mine lists both.

### 3.8 Instances are tracked but not asked about

Instances fixed three walk problems (two files in uc-session-02, the students' sessions, the dependency in uc-pkg-01) and let me state uc-doc-01 `session-only` at last (`session#render`). But:

- Candidates are per type, so `package#dep` being already loaded (uc-pkg-01 `dep-loaded`) cannot be a candidate; it is predicted only by coincidence.
- The spec does not say whether `start.objects` may name an instance. derive3 accepts it. An instance that is not in `start.objects` has an unknown state, and its first transition is taken on trust.
- Two instances share keys: `script#edited` and `script#new` both make `object:script:recovered`.

### 3.9 Defaults that are wrong for this product

"Step `surface`: the screen's surface." Every pane exists on desktop and in the browser, and a screen still has one surface. 16 steps stand on a screen declared for another surface; if I dropped their `surface`, the default would put Tess's browser steps on the desktop. `ends.surface` exists now; a screen on several surfaces does not.

### 3.10 `ask: false` removes the hook as well as the noise

I marked `Plots:history`, `Build:running`, `Viewer:html`, `Viewer:pdf`, `Source:chunk-output`, `Review changes:pushing`, `New project wizard:clone`. That removed about 12 noise rows. It also unhooked two extensions that acted on those states (`earlier-plot`, now unpredicted; `stop-check`, now held only by an `external:` key). That is the right outcome (they are choices), but the modeller should be told: "marking this state as a mode makes extension X unpredicted".

### 3.11 Smaller points

- "Handled: its first step enters that object state." A first step with chained transitions (`idle → busy → idle`) enters two states, one of them the state it started in. derive3 counts all of them. Most of the seven coincidences in 1.4 come from this.
- A decision still beats a derived answer without notice; `open` is the documented way out and I used it once (uc-session-01 `object:session:crashed`).
- `elsewhere` is now defined ("real here, answered there"). I moved five round-2 `elsewhere` decisions back to `not-applicable` under that definition. Good change.
- Grouping the Inbox to one row per use case is right, but the rail count "open branches" will read 176 for a model whose owner has 14 things to open.
- Still open from earlier rounds: one goal per use case; no outcome on a rejoining extension (uc-run-02 `wont-stop` still derives success with an empty environment); two state sets on one object (`busy > disconnected` is still in uc-session-01); settings.

### 3.12 Where derive3 and the spec disagree

1. `extension:<id>` gets no status and product-wide extensions get no scenario; the spec says they make one scenario per use case (3.2).
2. `surfaces` on timer and external transitions is applied to "while held" only. The spec mentions it only there too; 20 `suspended` and `disconnected` candidates on desktop use cases (14 open) come through "other ways out".
3. Handled by first step: every transition of a chained first step counts, and the step's `screen` (where the action happens) counts as "shows" (3.11).
4. `answers` for `external:`, `silent:`, `input:` and `permission:` is accepted from an extension at any step; the spec requires it to be at that step.
5. Condition `concerns: object:x` is met by an object that is only in `start.objects`; the spec says "touch".
6. Walk warnings are appended on every walk, so each appears once per scenario that replays the step (28 lines for 17 distinct problems on the round-2 files).
7. An `include` in a main step would make object candidates here from the included transitions; the spec says they are asked there.
8. Not implemented: the "rejoin lands on another screen" warning, "never asked" transitions, the scope item for unscoped conditions. `appliesTo.notUseCases` and a list in `decides` are accepted and not in the spec.

---

## 4. Round-2 findings: fixed, partly fixed, not fixed

Numbers are round-2 section numbers.

**Fixed**

- 3.3 `null` meaning two things: `"none"`.
- 3.6 Omitted `from` over-crediting, and explicit `from` never checked: the walk. It also found 17 inconsistencies in my round-2 model, 14 of them my errors (steps replayed after a rejoin with the wrong `from`, a missing transition for the install target, a start state contradicting step 2).
- 3.8 Step-number keys: stable ids; edit test passed for every decision and `answers` key.
- 3.7 `external:` and `silent:` depending on how steps were cut: `uses`; `silent:` rule. Cost in 3.4.
- 3.11 `elsewhere` against `not-applicable`.
- 3.1 The use-case-wide exemption and lost start states (top change 1): "other ways out", "already there", middle states. All four extensions lost to the exemption are predicted again. Cost in 3.1 and 3.5.
- 3.12: `viewer` on step 1, chained transitions, `views` for a second pane (used in uc-debug-01, uc-git-01, uc-run-01).
- 3.13: seven of the eight script disagreements.

**Partly fixed**

- 3.4 `include`: `from`/`to`, states continue, candidates asked there. Still nothing for "the included use case failed".
- 3.5 Derived handled too generous: first step only. Seven coincidences remain (1.4), one of them hiding a real question.
- 3.9 Scope on outside transitions: `surfaces` and `except` exist; not applied where most of the noise comes from (3.12, 2).
- Top change 5, product-level interruptions and exact reach: the walk is exact; the product-wide extension exists without a status (3.2); dialog default states still count as unreached (4 of 6).
- 3.10 Anchors: object keys now anchor at the step that takes the transition. Still one key per use case at its first anchor.

**Not fixed**

- 3.2 The screen the action happens on brings in that pane's states: worse (3.3).
- Top change 2, the mode table: deferred (3.1).
- Top change 4, catch-all screen states: `Console:error` is still a candidate in 10 use cases and answered by anything red; screen states have no scope.

---

## 5. Top five remaining spec changes

**1. Narrow "other ways out" to the states a step moves through, and apply `surfaces` to it.**
Evidence: 125 "other way out" candidates, 68 open; 98 session candidates; 20 server-only states asked of desktop use cases; the main path's own disconnection asked in uc-session-01. Change: ask other exits only from a state the path enters and leaves (a middle state, or one held between steps), not from the state an actor deliberately leaves; apply `surfaces` everywhere. On this model that removes about 70 candidates and keeps every "other way out" that an extension answers. Then, for objects that are modes, hold "already in state X when the command is given" once per command rather than once per use case (the deferred table at its smallest), so that uc-pkg-01's "busy at Install" is not closed by an unrelated branch.

**2. Give a product-wide extension a status and let it answer.**
Evidence: 10 open `extension:crash` rows that no decision can close without switching the extension off; 7 open `object:session:crashed` beside them; no scenario derived (3.2). Change: `extension:<id>` is handled by the extension itself; its first step answers object, screen and condition keys in every use case it applies to; `appliesTo` may name objects; one scenario per use case, as the spec already says.

**3. Do not ask a bound screen state whose object is not in play.**
Evidence: Source candidates 29 to 56, 41 open, to rescue one extension (3.3). Change: a state bound to `object:o:s` is a candidate only in use cases that touch `o` or name it in `start.objects`; otherwise it is neither folded nor asked. Extend "already there" back to `none` (the object does not exist yet), which predicts uc-git-01 `no-repo` and uc-run-01 `pkg-missing` directly.

**4. Make rejoin and ranges survive edits, and let an extension state its own start.**
Evidence: edit test, 3 of 6 scenarios changed silently; 18 of 78 extensions mean "the next step"; `chunk-error` at a list rejoins the wrong step for its second member; `no-repo` warns for ever (3.6, 3.7). Change: `rejoin: "next"` and `rejoin: "retry"` for any `at`; derive a scenario per member of a list; warn on an inverted range or `repeat`; an optional `start` on an extension (`{"objects": {"repo": "none"}}`) that the walk uses.

**5. Report prediction honestly, and ask an engine once.**
Evidence: of 71 "predicted" extensions, 7 are coincidences and 5 restate a variant or condition value I declared for them (1.4); a real question hidden by a coincidence (1.3); 35 `external:r@` keys, 19 closed by a rule that says nothing (3.4). Change: count a first-step match only on the state the step ends in or the screen it ends on, not states passed through or the screen acted on; show "predicted by a declared variant or value" as its own number beside Unpredicted; let an actor be marked so that it is asked once per use case (at its first use) and again only where an extension is attached.

Below the line: screens on several surfaces (3.9); instances in candidates and in `start.objects` (3.8); telling the modeller what `ask: false` unhooks (3.10); an outcome on a rejoining extension; several goals per use case.
