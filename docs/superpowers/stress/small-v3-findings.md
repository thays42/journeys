# Small products in revision 3: tip calculator and reading log

Spec: revision 3. Derived data from `derive3.py`, unedited.
Models: `small-tip-v3/.journeys`, `small-reading-v3/.journeys`, written with every default: no personas, goals, groups, conditions, rules, step ids, actors on steps, surfaces on steps, status, origin, frequency or trigger.
Last round's numbers are from `small-findings.md`.

## Verdict

The ceremony problem is fixed. The noise problem is not.

- Writing cost fell by 60–70% and more than half of what remains is content.
- `inputs` found the zero-person split. `uses` found the failing catalogue. Both were missed last round.
- The reading log's real share of open candidates did not move: 3 of 15 (20%), against 3 of 16 (19%). The condition noise is gone, but "Already there" and repeated screen states replaced it one for one.
- Half the extensions I wrote are unpredicted (2 of 4).

## Cost

| | Tip v2 | Tip v3 | Reading v2 | Reading v3 |
|---|---|---|---|---|
| Use cases | 2 | 1 | 5 | 5 |
| Extensions | 1 | 2 | 2 | 2 |
| Words written | 465 | 186 | 1,192 | 681 |
| Values written | 96 | 30 | 268 | 117 |
| Of which content | 38 (40%) | 17 (57%) | 101 (38%) | 64 (55%) |
| Lines as written | 79 | 24 | 205 | 96 |
| Lines pretty-printed | 178 | 74 | 522 | 299 |

"Content" is counted as last round (sentences, labels, screen names). Input field names and candidate keys count as structure.

The tip calculator has one use case now. Last round's second one ("Come back and find my usual tip %") existed only to carry the remembered value; it is an extension here.

Per use case, as written: 8, 9, 12, 19, 25 lines (reading log) and 20 (tip calculator, with two extensions). The two one-screen use cases are 5 and 8 values. The "few lines per use case" anti-goal is met when the file is written compactly; a tool that pretty-prints gives 14 to 89 lines.

Both products took one tool call to write and derive.

## Candidates

| | Tip v2 | Tip v3 | Reading v2 | Reading v3 |
|---|---|---|---|---|
| Candidates | 4 | 2 | 18 | 17 |
| Open | 3 | 1 | 16 | 15 |
| Real among open | 1 | 1 | 3 | 3 |
| Unreached states | 0 | 0 | 2 | 2 |
| Uncaused transitions | 0 | 0 | 1 | 2 |
| Extensions answering no candidate | 0 of 1 | 1 of 2 | 1 of 2 | 1 of 2 |

### Tip calculator

Two candidates, both `input:`. `input:bill@s1` is handled by the bad-bill extension. `input:people@s3` is open: **the zero-person split, found**. Real share 1 of 1. The Inbox is one row, and it is the right one.

Still unasked: rounding when the amount is already whole, rounding that changes the tip %, the remembered value failing to save.

### Reading log, 15 open

| Candidate | Where | Verdict |
|---|---|---|
| `external:catalogue@s2` | Add a book | Real: **the failing catalogue, found** |
| `screen:Year:none` | Year | Real |
| `screen:Library:empty` | Add a book | Real, once |
| `screen:Library:empty` | Finish; Give up; Year | Noise: asked again in every use case that passes the library; impossible in two (a book exists) |
| `input:query@s2` | Add a book | Noise: an empty search box does nothing |
| `object:book:abandoned`, `object:book:finished` | Finish; Give up | Noise: each is the other use case's main scenario ("other ways out") |
| `object:book:deleted` | Finish; Give up | Noise twice; the uncaused transition already asks it |
| `object:book:finished` | Finish ("already finished") | Noise: the user picked a book that is being read |
| `object:book:abandoned` | Give up ("already there") | Noise, same reason |
| `object:book:none` | Finish; Give up ("not yet reading") | Absurd: the book that was tapped does not exist |

By kind, v2 → v3: conditions 10 → 0, objects 5 → 8, screens 3 → 7, external 0 → 1, input 0 → 1.

The Inbox is shorter because rows group per use case: 4 branch rows, 2 unreached, 2 uncaused, against 19 rows last round. `book: abandoned → reading` is now correctly reported as uncaused (last round's `null` confusion hid it). The unreached and uncaused rows are still the most reliable output.

### Unpredicted extensions

- Tip calculator: "First visit: no tip % is remembered." A setting; nothing in the model can ask about it without declaring and scoping a condition.
- Reading log: "Rae doesn't want to rate it yet." An optional step.

Both are the "what else might this person do here?" kind the spec expects the interview to find.

## Ceremony that remains

1. **`answers` on an extension at the input's own step.** `bad-bill` sits at step 1, whose only input is `bill`, and still has to say `"answers": ["input:bill@s1"]`. Without it the candidate stays open and the extension counts as unpredicted. An extension at a step with one `input:`, `external:` or `agent:` candidate should answer it by default, or accept the short form `"on": "input:bill"`.
2. **Tool-written step ids in hand-written keys.** With ids defaulted, `at`, `rejoin` and `answers` refer to `s1`, `s2`, which appear nowhere in the file until the tool saves it. `input:people@s3` says less than `input:people`.
3. **`screenState` does not carry.** `screen` defaults from the previous step's `ends.screen`, but its `screenState` does not, so "results" and "manual" are written twice each. Without the repeat, the step shows the default state.
4. **`start.objects` for every use case that transitions an object**, including `"book": "none"` for a use case whose only transition creates it.
5. **An external screen must be declared** (`"Share sheet": { "external": true }`), or it is created as a missing screen.
6. **The remembered tip %** still has no home (settings are deferred). The route the spec offers, a condition, lands in the Inbox as "Where does this apply?" for a one-use-case product.

## Noise that remains (proposals)

1. A screen-state candidate should be asked once per screen, not once per use case that passes through it (4 rows for `Library:empty`). Repeated from last round.
2. "Other ways out" that are another use case's main transition from the same state should be derived `elsewhere`. Repeated from last round.
3. "Already there" should not treat `none` as a state, and should not ask "already done" when the use case starts from the state it needs. Four of 15 open candidates here.
4. `* → deleted` should be asked once per object.

With these four, the reading log would have 5 open candidates, 3 real.

## Ambiguities

1. **No personas at all.** The default for `actor` is "the only persona, else the use case's first persona". With none declared, the script treats every step as `system`. The spec should say whether zero personas is valid, and what the default "Persona › Goal" grouping shows then.
2. **Is `surfaces` required?** The defaults table lists the surface of a step but not whether a project needs one. I kept one for the preview viewport.
3. **What counts as an input.** A search box, a star rating, a toggle, a preset picker? I listed the bill, the people count and the search query; the query produced noise.
4. **`inputs` inside an extension ask nothing.** The type-it-in form (title, author) is where an empty title matters, and it is in an extension, so no candidate is made.
5. **`external:` vs. a "nothing found" state.** Is an empty catalogue result an answer to "the catalogue disagrees"? I left the `external:` candidate open after writing the not-found extension.
6. **Is `none` a state** for the "Already there" rule ("each state `s` with a transition `s → c`")? The script says yes.
7. **Inbox merging.** "An unreached state that is also an open branch is one item", but open branches are grouped into one row per use case. `Library:empty` is unreached and open in four use cases; which row holds it is not said.
8. **Are step ids required on disk?** "Written by the tool on first save" leaves a hand-written or Claude-drafted file with none.
9. **No `trigger` or `outcome`.** Both are optional now; the Walkthrough's "Why this use case" panel then has nothing to show.
