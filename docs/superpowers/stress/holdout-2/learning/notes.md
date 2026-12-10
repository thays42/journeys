# Learning platform: layered build against spec-rev5

Model: `learning/.journeys` (final, same as `learning/final/.journeys`). Frozen passes: `learning/L0` … `learning/L4`.
Generator: `learning/gen/lib.py` and `layer0.py` … `layer5.py` (one file per pass; `layer5.py` is the triage).
19 use cases and 2 sub-functions. That is one over the brief's 18; I did not cut it.

## Numbers per pass

All runs with `--raw --verbose`. "Screen q" is the once-per-screen list, which the script counts apart from candidates.

| Pass | Words added | Candidates | Open | Handled | Screen q (handled / open) | Extensions | Unpredicted | Unreached | Uncaused | Ref errors | Warnings |
|---|---|---|---|---|---|---|---|---|---|---|---|
| L0 sketch | 5,970 | 0 | 0 | 0 | 0 | 104 | 104 | 0 | 0 | 0 | 0 |
| L1 screens | 2,030 | 7 | 7 | 0 | 71 (65 / 6) | 113 | 61 | 8 | 0 | 0 | 0 |
| L2 people | 1,660 | 69 | 41 | 28 | 74 (69 / 5) | 132 | 55 | 6 | 0 | 0 | 0 |
| L3 objects | 2,210 | 170 | 94 | 76 | 73 (68 / 5) | 137 | 32 | 6 | 12 | 0 | 17 |
| L4 conditions | 1,010 | 258 | 124 | 134 | 73 (68 / 5) | 144 | 27 | 6 | 10 | 0 | 0 |
| Final, raw | 1,100 | 256 | 105 | 151 | 70 (70 / 0) | 154 | 25 | 0 | 3 | 0 | 0 |
| Final, with decisions and rules | | 256 | 7 | 150 | 70 (70 / 0) | 154 | 25 | 0 | 3 | 0 | 0 |

Final status: 150 handled, 78 by rule, 15 not applicable, 6 elsewhere, 7 open. All 7 open are kept open on purpose with a decision `open`.
Words are counted over every key and string value in the JSON. Total 13,980.
Each pass also carries extensions I wrote from my own judgement before running it: 9 at L1, 21 at L2 (7 of them in the two new sub-functions, 3 prompted by L1 output; 2 old ones moved into a sub-function), 5 at L3, 7 at L4, 10 in triage.

### Real questions each pass's output found that I had not thought of

- **L0**: none. The script asks nothing at this layer. All 104 extensions are "unpredicted", so that number says nothing yet.
- **L1**: three small ones. A dropped student opens an old link (I had declared the state but written no branch). A student leaves a live session early (`backout@attend`). "Not open yet" and "closed" are two pages, not one. The rest of the 71 screen questions answered themselves, because I declared states from extensions I had already written.
- **L2**: six. The registration system never reports a drop (`external:registration@drop`). The instructor never decides an integrity case, so the grade stays withheld (`silent:ines@decide`). Three policy questions from `input:`: is a reason required for an extension, may a grade go out with no feedback, may an invite code never expire. Captions fail on a session recording.
- **L3**: about eleven, and the biggest one. What can a student do after the term ends (`course:ended`, `enrolment:completed`; 12 keys, one question; nothing in my L0 text covered it). A module's date passes while the course is a draft. Copying a course that is still running. Editing a quiz whose window is open. Grading before the deadline. Final grades before the term ends. A case with no similarity report. The author deletes a flagged post. The provider is down when the instructor starts. Three uncaused transitions were real gaps: nothing activates a pending enrolment, nothing revokes a code, nothing uploads a caption file. Writing the session object also showed the main scenario had no step where the instructor starts the session.
- **L4**: three. The connection fails as a student submits at the deadline. Two staff edit the same course content. A by-code student in the final grade sync (half mine). The other conditions I brought myself from the checklist; the script only spread them.

## Which layer paid off

- **Most: L3 (objects).** About eleven real questions, three real missing steps, one missing main step. It is also the dearest: 2,210 words, 17 walk warnings, and the most noise.
- **Least for finding things: L4 (conditions).** 88 new candidates for three new questions. But L4 is what made triage cheap: 11 rules closed 78 candidates.
- **L1 is cheap and nearly silent.** Its value came from having to name screen states, not from the script.
- **L2** was the best value per word: 1,660 words, six real questions, little noise.

## Flooding, and "new questions arrive together"

- L2 added 62 candidates (41 open). L3 added 101 (53 more open). L4 added 88 (30 more open).
- L4 was a flood of repeats. 80 of its 88 were four keys repeated: `condition:session-expired` ×21, `extension:session-expired` ×21, `condition:screen-reader` ×21, and the rest.
- L3 had the same shape in part. Putting `enrolment: active` in `start.objects` to state a precondition gave `enrolment:dropped` and `enrolment:completed` in seven use cases: 14 rows, two questions.
- "New questions arrive together" would not have fired as written. It covers "use cases the owner has not touched". Building a layer touches every use case, so nothing is untouched.
- Grouping by key would help more than grouping by change. "screen-reader: asked in 21 use cases" is one row and one rule. The spec groups by use case or by change, never by key.

## Forks the spec left open

| Fork | What I chose | Did the guide decide it? |
|---|---|---|
| Connection: `mode` object or `offline` condition | Both. Object at L3, condition at L4. They then ask twice in quiz and download. | No. The guide names both: "An object that is a mode (session, connection)" and the checklist's "offline per surface". |
| The step happens, but differently (extra time, has an extension, anonymous post) | `instead`, and repeat the replaced step's transitions by hand | No. Only `instead` and `after` exist. This caused 12 of the 17 L3 warnings. |
| A setting of an object chosen in another use case (late policy, results shown later, approval for code joins) | Condition with `values`, `concerns` the submission | No. It is not an object state (nothing causes a change), not a variant (this actor does not pick it), and the guide says a condition is "not about one object". |
| Empty states: screen state or `first-run` condition | Screen states | Partly. The checklist says "decide each"; it does not say which form. |
| Where to put `requires` | On screens, and on three steps where another staff persona might try | No. On every restricted step it asks `permission:` for the student in each mixed use case. |
| Plagiarism check: actor of its own step or `uses` | `system` step with `uses` | Yes ("a separate moment the person sees"), but the instructor sees it, the student does not. The rule does not say whose eyes count. |
| A system email step | `uses: ["mail"]` with `askOnce` and an external Email screen | Partly. `askOnce` is per use case, so the one product question came 5 times. The external screen also asked `backout` on a system step. |
| A precondition object (`enrolment: active`) in `start.objects` | Listed it | No. Listing it buys "already moved" questions in every use case. Leaving it out loses "dropped meanwhile". |
| Confirm dialog: own step or `ends` of the submit step | `ends` | No. With `ends`, `backout` is never asked (see below). |
| Access ended by drop, term end: object state or rule | Object states plus two rules | Yes for the state. The guide does not say when one rule should replace a state. |
| Accessibility needs (screen reader, captions) | `screen-reader` condition, `everywhere`; captions as plain extensions | No. A persona's need is not "the world, the device or the account". |
| A checklist item considered and not added (notifications, first run) | A comment in the generator | No. The model has no place to record "considered, no". |
| A second scheduled thing in the main path (phone goes offline, then online) | Put the `external` connection transitions on main steps | No. `start` exists for extensions only. |
| Time-up: timer takes the same transition as the actor | Transition with two causes | No. Nothing asks about the cause not taken. |

## Noise candidates and their source row

- **Already moved, self-transition**: "assignment may be open, not open", "submission may be submitted, not submitted". 4 rows. Source: Already moved, when a `from = to` transition exists.
- **Already moved, on precondition objects**: `enrolment:completed` and `enrolment:dropped` in 7 use cases, `captions:corrected`, `assignment:closed`. Source: Already moved. One rule each closed them.
- **Other ways out, across entry paths**: `enrolment:requested` asked of the roster path, `enrolment:pending` asked of the code path. Source: Other ways out, from `none`.
- **Reverse and After ask the same thing**: `reverse:course:draft>none` with `after:course:none`; the same for thread, quiz, assignment. Source: Takes it back plus Afterwards.
- **Silent and backout ask the same thing**: `silent:sam@resolve` and `backout@resolve`, an optional step after someone else acted.
- **Silent on "sees it" steps**: `silent:sam@told`, `@see`, `@notice`, `silent:ines@roster`. The last step of a use case only shows a result. Source: `silent:`.
- **Backout on external screens**: `backout@tell` and `backout@remind` (a system or timer step that sends email), `backout@end` (the instructor ends a session in the provider's room). Source: `backout`, external screen.
- **Backout three times for one dialog**: `backout@choose`, `@shift`, `@confirm` on Copy course. Source: `backout`, per step not per screen.
- **`external:mail`** five times: one product question. Source: `external:`, `askOnce` scoped to the use case.
- **`condition:offline` in the offline use case**: the main path of "watch offline" is the condition. Source: `condition:`.
- **Product-wide extension where it cannot happen**: session expired during sign-in, and on a step where the registration system acts.
- **`extension:session-expired`** counted as a candidate in all 21 use cases, beside `condition:session-expired`. Source: the script, not the spec.

## The 25 unpredicted extensions

(a) a rule could predict it:
- `quiz-01 time-up`: the timer takes `running → submitted`, the same transition as the actor. Ask each cause the main path did not use.
- `quiz-01 extra-time`, `assign-01 has-extension`, `assign-02 after-submitting`: the object is `none` in `start.objects` and a transition out of `none` exists. The spec's Already moved row covers this; the script skips `none`.
- `quiz-02 mid-attempt`, `enrol-03 mid-quiz`, `enrol-03 forum-posts`, `integrity-01 grade-already-sent`, `course-03 wrong-question`: the extension's `start` names an object the use case does not list. A rule could ask about objects that depend on this one (attempts of a quiz, posts of an enrolment). The model has no such link.
- `course-01 change-after-publish`, `grade-01 regrade`: a `from = to` edit afterwards. Self-transitions ask nothing by rule.
- `enrol-01 never-opens`: a wait hidden by an `include` step by the same persona.
- `enrol-02 no-codes-yet`, `grade-02 missing-grades`: the first step starts on the state and ends on the default. Only the end state counts.
- `forum-01 similar-exists`: the state is on a screen no main step shows.
- `quiz-01 closes-browser`: "the app or browser closes" is not in the guide's condition checklist.
- `sub-02 cancel`: a long system step can be cancelled; `backout` is asked only of persona gates.
- `live-01 live-captions`: predictable if "needs captions" were a condition.

(b) interview only:
- `course-04 not-their-course`, `forum-02 escalate`, `forum-02 ta-post`, `grade-01 waive-penalty`, `quiz-02 past-window`, `quiz-02 ta-view`, `live-01 recording-ready`.

Of the 129 predicted extensions, 65 were predicted by an object state or `start`, 27 only by a screen state I declared for them, 27 only by `answers` I wrote by hand, 10 only by a condition I declared for them. The spec says the last group should be counted apart as "declared". The script does not, so 25 is flattering. An honest figure is 25 plus 10 declared plus most of the 27 hand-wired.

## What the model could not express

- A use case that runs on both web and phone. A screen has one surface, so `surfaces` scoping sees only "watch offline" as a phone use case. Every student use case is one.
- A step that happens with a difference. See the fork above.
- A setting on an object, made elsewhere, that changes this path.
- A time rule between two moments: "counts as on time if it arrives within ten minutes", "window ends later by the extra time". Timers only cause transitions.
- Permission on one instance: "only courses they taught", "a registered student cannot be removed this way".
- Two extensions at once. A scenario substitutes one extension. `case: no-response → dismissed` is therefore uncaused for ever, though both halves are written.
- An external or timer change inside the main path.
- Many of a thing: "does the same for the others", three flags on one post, two students in one case. `repeat` marks a loop but nothing counts.
- Dependent objects: an attempt belongs to a quiz, a grade to a submission, a post to an enrolment.
- A condition that is the main path of one use case and a hazard in the others.
- Why a checklist item was left out.
- A rule that also clears an uncaused transition. `r-unpublish` closes the candidates, yet `quiz: published → draft` stays uncaused.

## Where derive5.py and the spec disagree

- **Product-wide extensions.** Spec: "not candidates". Script: adds `extension:<id>` as a candidate in every use case and counts it handled. 21 of my 256.
- **Already moved from `none`.** Spec: every object in `start.objects`. Script: skips state `none`, in both the held list and the start loop. This is why extra time and "has an extension" are unpredicted.
- **Self-transitions.** Spec: "a transition whose from equals its to asks nothing". Script: skips them only on the path it walks. It still asks them as While held (useful: resubmit, edit a post) and as Already moved (nonsense: "open, not open").
- **`start` answers.** Spec lists `start` as answering "that state". Script: makes only the `object:` key, never `after:` or `reverse:`. My `code-revoked` extension did not answer `after:code:revoked`.
- **Declared.** Spec: extensions predicted only by a declared condition value or variant are counted apart. Script: no such count.
- **Layers.** Spec: read from what the use case contains. Script: every use case has "conditions" once the project has any; a one-persona use case with no outside system shows as "people not modelled" (4 of mine), though the spec says missing means unknown.
- **`include` and waits.** Spec: steps inside an include raise nothing here. Script: also treats the include step as the persona having acted, which removes the `silent:` at the next step.
- **Extension `start.conditions` with values.** Script reads only the names; a value is lost.
- **"Never asked".** Spec lists timer and external transitions whose `from` nobody holds. Script does not.
- **`notUseCases`** in `appliesTo` exists in the script, not in the spec.
- **Backout on a confirm screen reached through `ends`.** Both agree it is not asked. That is the gap: Quiz submit, Submit confirm and Flag post are `kind: confirm/prompt` and got no backout question.
- **`concerns: object:`** Both agree it means "changes that object". So `time-zone` was not asked where it matters most: the student submitting or starting a quiz, who holds the assignment or quiz but does not change it.
- The script's header still says revision 3 and `derive3.py`.
