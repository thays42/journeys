# Holdout 3: public library app, blind model against spec rev 6

Files: `content0.py` (layer 0, frozen before any generator run), `ann1.py`..`ann4.py` (one per layer: fields, then the extensions written at that layer), `triage.py` (rules, decisions), `build.py N <out> [--triage]`, `cands.sh <dir> [--raw]` (all candidates). Snapshots: `L0`..`L4`, `final` (each holds `.journeys/`). Every extension carries `writtenAt` (the layer it was written at; not a spec field).

12 use cases: uc-find-01, uc-holds-01/02/03, uc-ebook-01/02, uc-loans-01, uc-fines-01, uc-family-01, uc-desk-01/02/03. 3 personas, 6 actors, 32 screens, 6 objects (hold, loan, eloan, licence, fine, link), 6 conditions.

## Numbers per pass

"Before" is the first generator run after adding the layer's fields. "Frozen" is the snapshot, which also holds the extensions and fixes I wrote at that layer in reply to that run. All runs `--raw` except final.

| Pass | Words | Extensions | Candidates | Open | Handled | Screen questions | Condition questions | Unpredicted | Linked by position | Screen-only | Reference errors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| L0 | 5,996 | 124 | 0 | 0 | 0 | 0 | 0 | 124 | 0 | 0 | 0 |
| L1 before | 7,482 | 124 | 7 | 1 | 6 | 71 (3 open) | 0 | 107 | 17 | 70 | 0 |
| L1 frozen | 7,749 | 130 | 7 | 0 | 7 | 71 (0 open) | 0 | 112 | 18 | 73 | 0 |
| L2 before | 8,044 | 130 | 34 | 3 | 31 | 71 (0 open) | 0 | 54 | 53 | 34 | 0 |
| L2 frozen | 8,106 | 131 | 34 | 3 | 31 | 71 | 0 | 54 | 53 | 34 | 0 |
| L3 before | 8,866 | 131 | 88 | 27 | 61 | 71 | 0 | 41 | 38 | 26 | 0 |
| L3 frozen | 9,087 | 134 | 88 | 19 | 69 | 71 | 0 | 41 | 36 | 26 | 0 |
| L4 before | 9,178 | 134 | 119 | 36 | 83 | 71 | 2 (handled) | 33 | 30 | 18 | 0 |
| L4 frozen | 9,226 | 135 | 119 | 35 | 84 | 71 | 2 (handled) | 33 | 30 | 18 | 0 |
| Final (triaged) | 9,691 | 135 | 119 | 0 | 84 (+10 elsewhere, 9 n/a, 16 rule) | 71 handled | 2 (rule) | 33 | 30 | 18 | 0 |

Other signals: L1 before, 5 unreached states; L3 before, 4 uncaused transitions and 1 walk warning; final, 3 uncaused (kept, see below).

Extensions by layer written: L0 124, L1 6, L2 1, L3 3, L4 1. So 92% were written unaided at layer 0.

Final prediction as the tool counts it: 102 of 135 extensions answer a key. Of those, 30 only by position. Of the 33 unpredicted, 18 are "screen only" (the generator's 33 includes them; see bug 8). By my own judgement about 20 of the 30 position links are coincidence (below), so the honest figure is about 80 of 135 (59%).

## What each layer raised

### Layer 1 (screens)

Real, not thought of at L0:
- `backout@open` in uc-loans-01: she ignores the reminder and the loan goes overdue. Wrote `ignored`. This is the one substantive find, and it came from declaring the notification as an external screen, which is an accident of modelling.
- `screen:My loans:empty`, `screen:Child loans:empty`, `screen:Add child:locked`: real but trivial; states I had declared and not shown. Wrote `no-loans` (uc-ebook-02), `child-no-loans` and `locked` (uc-family-01).
- Unreached `Sign in:wrong` and `Member search:no-match` (not screen questions, because no main step shows those screens). Wrote `wrong-sign-in` (uc-find-01), `not-found` (uc-desk-01).

Noise:
- 68 of 71 screen questions were states I had declared for the extension that shows them; 70 of 124 extensions became "screen only".
- `backout@notify` (uc-holds-02), `backout@thaw` (uc-holds-03), `backout@remind` (uc-loans-01): the step's actor is the notifier or the clock; nobody can back out.
- 17 position links to `backout@…`. Only `cancel` (uc-ebook-02) and `abandon` (uc-fines-01) are real backing out. `declined`, `no-answer`, `service-fails`, `last-loan`, `on-other-device`, `by-mistake`, `longer-trip`, `turn-comes`, `auto-renew`, `no-notification`, `more-time`, `no-longer` are not.

### Layer 2 (people and systems)

Real, not thought of:
- `permission:guardian@add` (uc-family-01): what Family looks like on a child's card. Wrote `child-tries`. Before I wrote it the key showed handled by position (`no-card`, `teen`, `adult-card`, `second-parent`), all coincidence.
- `external:catalogue` in uc-holds-03 (the freeze itself fails). Real but generic. It showed handled by position through `ebook-holds`, which is about the lending service. Closed at triage by rule `r-catalogue-fails`.

Real and already written (the layer confirmed them): `external:lender@borrow`, `@read`, `@confirm`; `external:payments@enter`; `silent:maya@see` (uc-holds-02 `expires`); `silent:maya@open` (uc-loans-01 `ignored`); `input:pin@pin`; `input:query@query`; `input:until@freeze`; `external:notifier@notify`.

Noise:
- `backout@filter` (uc-find-01), `backout@renew` (uc-family-01): skipping an optional step is what `optional` already says.
- `external:notifier@thaw` (uc-holds-03), `external:notifier@shelve` (uc-desk-03): undelivered notifications are one product rule; both showed handled by coincidental links (`turn-comes`, `other-branch`).
- `input:card-number@add` and `input:pin@add`: two keys, one answer.
- 53 extensions linked by position at this layer. Defensible under a loose reading of "disagrees": `has-hold`, `max-renewals`, `dvd`, `limit`, `loan-limit`, `adult-card`, `lost-card`, `reminder`, about 10. Not: `scan`, `child-card`, `audiobook`, `one-only`, `no-card`, `proxy`, `damaged`, `not-ours`, `parts-missing`, `renew-all`, `card-expiring`, `change-branch`, and others.

### Layer 3 (objects)

Real, not thought of:
- `object:hold:lapsed` at `shelve` in uc-desk-03: a lapsed hold leaves an item on the hold shelf and staff need a list to clear it. Wrote `never-collected`. Best find of the test.
- Uncaused `fine:owed>waived`, `fine:disputed>waived`, `fine:disputed>owed`, and `object:fine:waived` in uc-fines-01: no use case where staff review a fine query or waive a fine. My L0 `dispute` ended at "sent to staff". A missing use case; I wrote only the member's view (`waived`) and left the three transitions uncaused.
- `object:loan:returned` in uc-loans-01: the reminder is opened after the book went back. Wrote `already-returned`. Small.
- Uncaused `eloan:active>active`: my L0 `ebook` renewal extension did nothing to the model. Fixed.
- Walk warning in uc-holds-03 (`already-ready` then rejoin): several holds in different states; needed an instance (`hold#second`).

Real and already written: `object:hold:lapsed`, `cancelled`, `waiting` (uc-holds-02); `object:hold:ready`, `none`, `frozen` (uc-holds-03); `object:licence:lent`, `used-up`, `object:eloan:ended` (uc-ebook-01/02); `object:fine:pending`, `disputed`, `paid`, `none`; `object:link:pending`; `object:loan:overdue`, `none` (uc-desk-03); `after:hold:cancelled` (uc-holds-01); `race:eloan:ended` and `race:hold:waiting` (written at L0 as `already-ended`, `back-early`, but matchable only through `answers`).

Noise (19 of the 27 open):
- Self-transitions asked as questions: `object:loan:active` (uc-desk-01, uc-desk-02, uc-desk-03, uc-loans-01), `object:eloan:active` (uc-ebook-02). Bug 1.
- Lifecycle that belongs to another use case: `after:loan:returned`, `object:loan:overdue` (uc-desk-01); `object:loan:overdue`, `object:loan:returned` (uc-desk-02); `after:hold:collected`, `object:hold:waiting` (uc-desk-03); `after:hold:frozen`, `object:hold:ready` (uc-holds-01). Eight `elsewhere` decisions.
- `object:hold:cancelled` (uc-desk-03, uc-holds-03), `object:hold:ready` "already ready" (uc-desk-03), `object:hold:collected` (uc-holds-02), `object:loan:none` (uc-loans-01).
- `object:loan:active` "already exists" in uc-holds-02: artefact of the include (bug 5).
- `race:licence:free`, `after:licence:lent`, `reverse:licence:free>lent` (uc-ebook-02): the licence moves with the e-loan, so each question is asked twice.

### Layer 4 (conditions)

31 condition candidates, 17 open before triage.

Real, not thought of:
- `condition:card-type=child` in uc-desk-02: an adult-rated DVD at the kiosk on a child's card. I had it at the desk only. Wrote `age-rated`.
- `condition:card-expired` in uc-ebook-01 and uc-loans-01: I had it for holds only. Closed by rule `r-expired`.
- `condition:blocked` in uc-holds-03: may a blocked member freeze? Settled by `r-blocked` (yes).

Noise (13): `condition:blocked`, `card-expired`, `card-type=child`, `notifications-off` in uc-desk-03; `blocked`, `card-expired`, `card-type=child` in uc-ebook-02; `card-type=child` in uc-holds-02, uc-holds-03, uc-loans-01; `card-expired` in uc-holds-02 and uc-holds-03; `notifications-off` in uc-holds-03. Cause: `concerns: object:loan` means "changes the loan", and returning, checking in and freezing change it too.

Product-level `condition:offline` and `condition:signed-out` showed handled from the first run, each by a single extension in uc-find-01 (`offline`, `signed-out`). That hides the real question (what do My loans and the reader do offline?). I wrote rules `r-offline` and `r-signed-out` anyway.

## Where I would stop

Layer 2, plus the objects hold, loan and fine from layer 3, plus three or four rules from layer 4 written by hand.

- L0 carried the product: 124 of 135 extensions.
- L1 cost 1,490 words and gave one substantive question. Screens are worth declaring for previews, not for questions.
- L2 cost 560 words. Its questions are precise, but in this model nearly all were already answered, and the two new ones were hidden behind position links.
- L3 cost 760 words and gave the two best finds (shelf clearing, the missing fines-review use case), both through hold and fine. eloan and licence gave only duplicates. Link gave nothing new.
- L4 cost 90 words and gave 3 real of 17. The rules I wrote (`r-blocked`, `r-expired`, `r-age`, `r-notify`, `r-offline`) are worth having as product statements; the per-use-case questions were not the way to reach them.

## Spec: unclear, contradictory, or unnatural

1. **Who acts at layers 0 and 1.** `actor` is a layer-2 field, and the default actor is the first persona. So until layer 2 the notifier's, clock's and Dana's steps belong to Maya. `include`, `mode` and `viewer` have no layer in the table.
2. **Personas at layer 0.** A goal with two personas (family) turns on the "people" layer for uc-family-01 at layer 0.
3. **A screen on two surfaces.** Phone and web show the same screens; a screen has one `surface`. I put everything on phone and left web unused, which makes `surfaces: [phone, web]` on a condition meaningless.
4. **No "no screen".** Physical steps (take the book from the hold shelf, walk through the gate) inherit the previous screen: `not-on-shelf-1` (uc-holds-02), `gate-alarm-1` (uc-desk-02).
5. **Notifications.** The guide says make the timer the actor with the persona as viewer, which needs a screen. An external "Notification" screen then raises `backout@` on steps nobody performs.
6. **Account facts with a cause.** "Blocked" (fines over the limit) and "card expired" are account facts, so the guide says condition. But both have causes (a fine, a date) like object states, and `concerns: object:x` cannot say "use cases that create a loan"; it fires on every use case that touches one.
7. **Format (book, DVD, e-book, audiobook).** `variants` is "data the user picks". Format is a property of the item, and it changes the path in five use cases. No home; `dvd`, `audiobook`, `ebook`, `reference` stay unpredicted or position-linked.
8. **Limits and counters.** 15 holds, 10 e-books, 20 loans, 2 renewals, N loans per licence. All five limit extensions are unpredicted or position-linked. The licence's `lent → used-up` is `derived` on `eloan:ended`, but only on the Nth loan; that cannot be said.
9. **Another member's object.** "Someone has a hold on this book" (`has-hold`), "on hold for someone else" (`held-for-other`), "the next person is frozen" (`next-frozen`): a relation between one member's loan and another's hold. I used `start: { "hold#other": "ready" }`, which answers `object:hold:ready` by type, a coincidence.
10. **Collections** (deferred in the spec, and the largest misfit here): all my holds with one already ready (uc-holds-03), several fines (`pay-one`, `childs-fines`), a pile of items at the desk or kiosk with one refused, `renew-all`.
11. **Two lifecycles for one idea.** A print loan and an e-loan are both "a loan" on My loans, with different states. I split them into two objects, so uc-loans-01 needs both.
12. **Objects that move together** (eloan and licence) ask everything twice.
13. **`race:` cannot be answered by a step.** The status text lists `after:` and `reverse:` as answered by the first step's end state, not `race:`; and the `answers` list (variant, input, external, silent, agent, permission) leaves `race:`, `reverse:`, `after:` and `backout` out. `back-early` (uc-holds-03) takes exactly `frozen → waiting` and still needed `answers`.
14. **Linked by position has no stored form.** The spec has Confirm and Unlink but no field for either. I could not unlink a coincidence; a decision is the only override, and it replaces the status.
15. **"Open step keys".** The text says a position link attaches to open step keys. If a key already has a real answer, should a second extension at that step be unpredicted? The text implies yes.
16. **`elsewhere` needs an existing use case.** The fines-review question is real and belongs to a use case that does not exist. No way to record "elsewhere, not yet written".
17. **Broad condition closed by one extension.** "Any extension `on` it" lets one use case's branch answer for the product.
18. **`optional` and `backout`.** An optional step always raises `backout@`, and the answer is always "nothing happens".
19. **Including a goal-level use case.** uc-holds-02 includes uc-desk-02. The includer has to declare `start.objects.loan: none` for the walk, which raises a false "already exists".
20. **Screen states on screens only extensions show** are never screen questions; they surface only as unreached. Two lists for one idea.

## Not expressible

- A member's several holds, loans or fines each in its own state (collections).
- Counters and limits; a derived transition that fires only on the Nth event.
- Item format as something that changes the path.
- One object's state blocking another member's action (hold blocks renewal).
- A screen shared by two surfaces; a step with no screen.
- A use case that is needed but not written, as a target of `elsewhere`.
- Confirming or unlinking a position link.
- Subtypes of an object with different lifecycles.

## derive6.py against the spec

1. **Self-transitions are asked.** Spec: "A transition whose `from` equals its `to` asks nothing." The script asks them in "while held" (`object:loan:active` in uc-desk-01 and uc-desk-02), "other ways out" (`object:loan:active` in uc-desk-03, `object:eloan:active` in uc-ebook-02) and "already moved" (uc-loans-01: "loan may be active, not active"). Only the path's own self-transition is skipped.
2. **Position links attach to keys that are not open.** uc-holds-01 `external:catalogue` is answered by `place-fails` through `answers`, and `limit` and `change-branch` are linked to it as well.
3. **Condition questions: rule beats extension.** `cond_questions` checks decision, then rule, then handled. The spec's order is decision, handled, rule. Final shows `{'rule': 2}` though uc-find-01 has extensions `on` both.
4. **`race:` is answered only through `answers`** (see spec item 13).
5. **Include and "already exists".** A creation inside an included path is not counted as the path creating the object, so uc-holds-02 gets `object:loan:active` "there may already be a loan".
6. **Layers.** "conditions" is on for every use case as soon as the project has any condition (uc-family-01 and uc-fines-01 have none in scope); "people" is on at layer 0 through the goal's personas.
7. **No report of `answers` or `on` keys that are not candidates.** `ebook-holds` (uc-holds-03) lists `external:lender@confirm`, which the main path does not raise; the script drops it silently and links the extension by position to `external:catalogue`.
8. **"Unpredicted" includes screen-only** (33 includes the 18). The spec says they are counted apart.
9. **`backout@` on steps by a timer or external actor** (`backout@notify`, `@thaw`, `@remind`). The spec text does not exclude them either; one of the two should.
10. The docstring and usage line still say revision 3 and `derive3.py`.
