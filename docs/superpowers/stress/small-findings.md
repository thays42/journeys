# Small-product stress test: tip calculator and reading log

Spec: revision 2. Derived data from `derive2.py`, unedited.
Models: `small-tip/.journeys`, `small-reading/.journeys` (first honest pass, no triage).
Variants used for the experiments below: `small-variants/r/.journeys` (reading log, tuned), `small-variants/measure.py` (field counts).

## Verdict

The model does not break on small products, but it charges a fixed tax and gives little back.

- About 60% of the values I wrote were structure, not content.
- The candidate rule found almost nothing I had not already put into the model myself. It missed the two branches named in the brief (0-person split; catalogue search fails) in the natural way of writing the steps.
- The useful output at this size came from the cheap checks (unreached state, uncaused transition), not from candidates.
- For the tip calculator the model is not worth its cost. For the reading log it is borderline, and becomes worthwhile only after tuning that a first-time user would not know to do.

## Cost of modelling

| | Tip calculator | Reading log |
|---|---|---|
| Product brief | 20 words | 35 words |
| Use cases | 2 | 5 |
| Extensions written | 1 | 2 |
| Words written | 465 | 1,192 |
| Lines as written (compact, like the spec example) | 79 | 205 |
| Lines pretty-printed (what a tool will write) | 178 | 522 |
| Tool calls to write | 1 | 1 |
| Tool calls to derive, measure and vary | 1 | 2 |

Reading the spec first cost 6,400 words; that is the real entry price for a solo developer.

## 1. Overhead

### Values written vs. values with content

"Content" counts generously: titles, triggers, outcomes, actions, responses, extension `when`, end text, labels, descriptions and every screen name.

| File set | Leaf values | Content | Structure |
|---|---|---|---|
| Tip calculator | 96 | 38 (40%) | 58 (60%) |
| Reading log | 268 | 101 (38%) | 167 (62%) |

Per use case, pretty-printed: 41 to 112 lines (mean 68). The sentences a developer would have written anyway (title, trigger, outcome, one action and one response per step) are 5 to 13 lines of that. The smallest use case, "See how many books I read this year", is one step: 41 lines for 5 sentences.

### Constants repeated on every row

With one persona and one surface, these carry no information and I typed them each time:

- `actor` and `surface` on every step: 14 values in the tip calculator, 28 in the reading log.
- `screen` on every step of a one-screen product: 9 values in the tip calculator, all "Calculator".
- `goal`, `personas`, `group`, `status`, `origin`, `start.conditions: []`, `decisions: {}`, `extensions: []` on every use case.

About half of the tip calculator's use-case values (38 of 77) are such constants; about 30% in the reading log (61 of 200).

### Entities that were empty or forced

| Entity | Tip calculator | Reading log |
|---|---|---|
| Persona | Forced. One persona, invented name, `roles: []`. | Same. |
| Goal | Forced. "Know what each of us pays" restates the product. One goal over two use cases. | Two goals; the second ("See how much I read") has one use case. Weakly useful. |
| Groups | Forced. One group. | Three groups over five use cases: nearly one each. |
| Objects | Empty. Nothing has a lifecycle. | One real object (book). The model earns its keep here. |
| Actors | None. | One (catalogue), but it produced nothing as first written (see 2). |
| Conditions | One, written by me. | Two. |
| Rules | Empty. | Empty until triage. |
| Roles, `requires`, `views`, `viewer`, `include`, `repeat`, `continues` | Unused. | Unused. |
| `frequency`, `origin`, `status` | Guesses about my own side project. `origin` is "own need" seven times. | Same. |
| `start.seed` | A string that is the only home for "remembers last tip %". | Fine. |

Two candidate kinds can never fire with one persona: `silent` and `permission`. Two of the explorer's five Model lenses are empty or trivial for the tip calculator (Objects: 0; Conditions: 1), and the default "Persona › Goal" grouping puts two heading levels over two rows.

### A use case that exists only to feed the model

"Remembers last tip %" is a setting. Settings are deferred in the spec, and there is no object worth declaring, so the feature has nowhere to live. I wrote a second use case ("Come back and find my usual tip %") only to carry it. A solo developer would have put it in one sentence of the first use case's outcome.

## 2. Derived data

### Counts (first pass, no triage)

| | Use cases | Candidates | Per use case | Open | Handled by an extension |
|---|---|---|---|---|---|
| Tip calculator | 2 | 4 | 2.0 | 3 | 1 |
| Reading log | 5 | 18 | 3.6 | 16 | 2 |

Inbox rows: tip calculator 3; reading log 19 (16 open branches, 2 unreached states, 1 uncaused transition).

### Real vs. noise

Tip calculator, 3 open:

- `condition:first-run` in uc-calc-01: real, once ("what tip % on the first visit?").
- `condition:first-run` in uc-calc-02: the same question again.
- `screen:Calculator:invalid` in uc-calc-02: already answered by extension 1a in uc-calc-01; re-asked because a decision is per use case.

Real share: 1 of 3.

Reading log, 16 open:

| Candidate | Where | Verdict |
|---|---|---|
| `condition:offline` | Add a book | Real: search needs the network |
| `condition:offline` | the other 4 use cases | Noise: the app is local |
| `condition:first-run` | Finish; Give up | Impossible: `start.objects` says a book exists |
| `condition:first-run` | Add a book; Year | Duplicates of the two unreached-state rows |
| `condition:first-run` | Export | Real, small: export an empty log |
| `object:book:abandoned` | Finish | Noise: it is the main scenario of "Give up" |
| `object:book:finished` | Give up | Noise: it is the main scenario of "Finish" |
| `object:book:deleted` | Finish; Give up; Year | Noise three times; one real question exists, and the uncaused transition already asks it |
| `screen:Year:none` | Year | Real; also listed again as an unreached state |

Real share: 3 of 16 (19%). That is inside the 11–30% range that revision 2 was written to fix. The cause is different at this size: with few use cases, any project-wide condition and any `*` transition fan out to every use case, and sibling use cases show up as each other's candidates.

Counting distinct real questions across the whole Inbox: 5 in 19 rows (search offline, empty year, empty library, export of an empty log, delete a book).

### Is the Inbox useful or noisy?

- Tip calculator: neither. Three rows, one real, and that one exists only because I wrote the condition. The Inbox adds nothing a developer with a calculator in front of them does not see.
- Reading log: noisy on first open (19 rows against 5 use cases and 2 extensions). The three best rows are not candidates: `Library:empty` unreached, `Year:none` unreached, `book:* > deleted` uncaused. Those are cheap, exact and correct.

Clearing the reading log's 13 noise rows by hand means 13 decisions, each with a reason. Clearing them properly needs two `concerns` lists and one rule (variant B below), which a new user would not know about.

### Did the rule find branches a solo developer would miss?

No. Every candidate traces back to a state or condition I had already declared. Declaring `invalid` or `no-results` is the insight; the candidate only echoes it.

What it missed:

| Branch | Why the rule missed it |
|---|---|
| Split between 0 people | No candidate kind for input. One `invalid` state covers the whole screen, and extension 1a (bad bill) marks it handled, so the people field is never asked about. |
| Round up when the amount is already whole; rounding that turns 20% into 20.4% | Calculation edge cases are not states. |
| Negative or huge bill, decimal comma | Same. I wrote the comma case in 1a unprompted. |
| Remembered tip % cannot be saved (private browsing) | No condition unless I think of it first. |
| **Catalogue search fails or is slow** | I wrote the step the way the spec's own example does: the person acts, the response mentions the system ("Matches from the catalogue appear"). `external:<n>` fires only when the external system is the step's `actor`. The declared `catalogue` actor produced nothing. |
| Adding a book twice | No collection-level candidates (deferred in the spec). |
| Logging a book already finished (`null → finished`) | Not in my transitions, and nothing asks for it. |
| Picking an abandoned book up again | Declared as a transition, caused by no step, yet not reported: see ambiguity 6. |
| Which year a book counts in (finished 1 January) | Not a state. |
| Titles with commas or quotes in the CSV; cancelling the share sheet | Not states; external screens produce nothing. |
| Skipping the rating | I wrote it (extension 3a); it answers no candidate. |

### Variants (reading log)

| Variant | Candidates | Open | Real among open |
|---|---|---|---|
| First pass | 18 | 16 | 3 |
| A: catalogue reply split into its own step with `actor: catalogue` | 19 | 17 | 4 (`external:3` appears) |
| B: A + `concerns` on both conditions + a rule for `object:book:deleted` | 12 | 7 | 4 |

So the rule can find the catalogue failure, but only if the author already knows to write a system's reply as a separate step. In B, `condition:offline` and `external:3` in "Add a book" are one question in two rows. The two sibling-state candidates survive every variant.

## 3. Proposals: optional, defaulted or inferred

The smallest valid use case should be a title and steps with an action, a response and a screen.

**Default from the project**

1. `actor`: the only persona, when there is one. Otherwise the previous step's actor.
2. `surface`: the only surface, when there is one. Otherwise the screen's own `surface`.
3. `screen`: the previous step's `ends.screen`, else its `screen`.
4. `personas` on a use case: the goal's personas, else the only persona.
5. `group`: read from the id (`uc-<group>-<nn>`), which already holds it.
6. `status`: one default value. `origin`, `frequency`, `trigger`: optional; no "unconfirmed frequency" warning when absent.

**Make optional**

7. `goal` and the `goals` map. Raise "Goal with no use case" only for goals that exist; do not require every use case to have one. With no goals, group the list by product area.
8. `objects`, `actors`, `conditions`, `rules`, `groups`, `roles`, `extensions`, `decisions`, `start.conditions`: absent means empty. `init` should not write empty maps.
9. Screen `states`: absent means one implicit default state.
10. Screen entries: create one from the first step that names a new screen. `status: "missing"` is already defined as "no preview", so derive it and drop the field.

**Infer, to cut noise**

11. Sibling main scenarios: if candidate `object:o:s` at state `c` is a transition that another use case's main scenario takes from the same state, mark it `elsewhere` to that use case automatically, shown as derived (as derived `handled` is). Removes 2 of 16 here.
12. Conditions that contradict `start`: let a condition declare `"excludes": "object:book"` or let `start.objects` with a non-null state rule out a condition bound to "nothing exists". Simpler: a condition with neither `surfaces` nor `concerns` is asked once per project, not once per use case.
13. `surfaces` scoping does nothing in a one-surface product. When a condition is open in every use case, `validate` should say so and suggest `concerns`.
14. `* → state` transitions: ask once per object (as the uncaused transition does), not once per use case that touches the object. Removes 3 of 16.
15. A screen-state candidate handled in one use case should show as answered ("handled in uc-calc-01") in others that show the same screen, not as open.
16. One row per fact: an unbound state that is both an open branch and unreached (`Year:none`) is one Inbox row; so is a bound state and its condition (`Library:empty`, `first-run`).

**Add, so small products get something back**

17. An `input:<n>` candidate: "what if what they enter is empty, out of range or malformed?", on steps marked `"input": true` (or with an `inputs` list naming the fields). For a calculator this is the entire branch space, and the rule has no way to ask it today. It must be per field, so one extension does not close the screen.
18. External systems without a separate step: let a step say `"uses": ["catalogue"]`, or bind a screen state to an actor (`"when": "actor:catalogue"`), and generate `external:` from that. Otherwise say plainly in the spec that a system's reply must be its own step, and change the spec's example, which does not do this (the push service delivers Alex's invite inside a response).
19. A small-project view: hide lenses with nothing in them; skip grouping levels with one member.

Items 1–10 would cut the tip calculator from 96 values to about 45 and the reading log from 268 to about 150, with no loss of derived data.

## 4. Ambiguities at this scale

1. **Required fields.** The spec never says which fields are required. The example fills everything; `validate` lists errors for unknown references only. I could not tell whether `goal`, `personas`, `group`, `frequency`, `origin` or `start` may be left out.
2. **Use-case `status` values.** "wanted" appears in the example; the set is not listed.
3. **External system in a response vs. as an actor.** Covered above. The spec's example and its candidate rule disagree on how such a step is written.
4. **Is bad input a screen state?** "Invalid" is a property of one field. The spec gives no guidance, and a single `invalid` state is closed by the first extension that shows it.
5. **"No items" is a collection fact.** "No books yet" and "nothing finished this year" are not states of a book. I used a condition for one and an unbound screen state for the other; both are workarounds, and they produce different Inbox behaviour. `start.objects: { "book": "finished" }` for the yearly count describes one instance where the use case is about fourteen.
6. **`"from": null` vs. `from` omitted.** In a step transition, `null` means "created" and omitted means "current state", and an omitted `from` "takes any transition to its `to`". JSON writers and readers blur the two. The reference script treats my explicit `null → reading` as causing `abandoned → reading`, so that missing use case is not reported. Use a distinct word for creation (`"from": "none"` or `"creates": true`).
7. **Double listing.** Whether an open branch and an unreached state for the same screen state are one Inbox row is not stated (de-duplication is defined only for drafts).
8. **Settings.** Deferred, but a remembered value is the tip calculator's only stored thing. The spec should say where it goes meanwhile (an object with two states? `start.seed`?).
9. **Condition anchors.** `offline` anchors to the first step on a matching surface (step 1, "Tap +"), though only step 2 needs the network. `first-run` anchors to the whole use case. On a three-step use case the anchor is no help.
10. **External screens.** The share sheet is `external`, so it is never missing or unreached, and it also yields no candidate for "the user cancels". Whether an external screen should raise an `external:`-style question is not said.
11. **Extensions that answer no candidate** (skip the rating). Allowed, but nothing says whether that is normal or a smell. At this size it was one of three extensions.
12. **Ordering by frequency.** In a side project every frequency is the owner's guess, yet only Claude's values can be "unconfirmed". The Inbox order then rests on numbers nobody believes.
