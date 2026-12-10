# Journeys modelled in Journeys, round 7 (spec revision 7, plans 1–3 as built)

Spec: `docs/superpowers/specs/2026-12-09-product-model-design.md`, revision 7.
Model: `.journeys/` at the repo root. Starting point: `docs/superpowers/stress/journeys-self-v3/.journeys/`.
Pinned by `test/self-model.test.js`: `journeys validate .` has 0 errors, every screen with a `route` names a hash route `parseRoute` accepts, and every lens in `LENSES` has a screen.
Since the gap fixes it is also example 3 (`examples/journeys/README.md`): every explorer screen has a preview that draws the real explorer on a frozen sample, the main use cases have beats, and `test/example-journeys.test.js` pins the counts in the last column below.

How it was written: `journeys init`, then everything else through drafts accepted with `POST /__draft__` on `journeys serve`, as the explorer sends it:

1. `drafts/setup`: project.json in five groups (description; surfaces, personas, actors, goals, areas; screens; objects; conditions, rules and the product-wide `disconnected` extension). `draft check` passed; accepted whole.
2. `drafts/interview`: one `create-file` group per use case (15). Accepted per use case where the server allowed it (uc-walk-01, uc-edit-03, uc-queue-02, uc-share-01), then the other 11 together (see A1).
3. `drafts/walk-fixes`: 7 groups for what `validate` warned about after step 2 (worker state after a question or a failure, the disconnect rejoin, three unreached screen states).
4. Owner decisions as direct edits (`POST /__edit__` with `decideMany`, `by: owner`): 45. Two conditions set to `"ask": "per-use-case"` with a direct edit.

## Counts

| | v3 (derive3, 12 decisions) | v7 before decisions | v7 after decisions | v7 after the gap fixes (now) |
|---|---|---|---|---|
| Personas / actors / goals | 2 / 4 / 6 | 2 / 3 / 4 | same | same |
| Screens / objects / conditions / rules | 15 / 10 / 3 / 4 | 17 / 7 / 4 / 3 | same | same; 15 screens with a preview, 0 missing (2 external) |
| Use cases (sub-functions) | 13 (1) | 15 (1) | 15 (1) | 15 (1) |
| Extensions in use cases | 72 | 46 | 46 | 48 (+`no-reason`, +`one-group`; `some-only` no longer wanted) |
| Product-wide extensions | 2 | 1 | 1 | 1 |
| Candidates (per use case) | 249 | 68 (+3 per-use-case condition keys later) | 68 | 68 |
| Open | 181 (191 before decisions) | 48, plus 2 product condition questions | 6 | 5 |
| Handled / rule / not applicable / elsewhere | 50 / 7 / 7 / 4 | 17 / 0 / 0 / 0 | 17 / 0 / 29 / 16 | 17 / 0 / 30 / 16 |
| Unpredicted | 21 (29%) | 29 (63%) | 29 (63%) | 30 (63%) |
| Unreached states / uncaused transitions | 13 / 6 | 4 / 6 (after step 2) | 0 / 6 | 0 / 6 |
| Screen questions / condition questions | – | 10 (all handled) / 2 open | 10 handled / 0 open (`condition:read-only` closed by a rule) | same |

By kind (now): object 32, after 8, backout 6, condition 6, input 4, silent 4, agent 3, reverse 2, edit 2, external 1.

Candidates fell from 249 to 68 mostly from revision 7's rule, not from a smaller model: screen questions are asked once per screen (10, not per step), conditions once per product, and `"mode": true` on the worker. The 6 left open are real questions I could not answer from the code: an empty reason on Not applicable (B1), clearing a field in place, a model file that no longer parses while serve runs, whether a done request that carried a draft is ever "read", a reader who never comments, and resolving a comment nobody addressed.

After the gap fixes, 5 are open. `input:reason@pick` is handled by the new extension `no-reason` (Save decision stays off until there is a reason, and serve refuses one without). `some-only` in uc-model-01 now plays the per-group Accept in the Inbox, so it no longer answers `object:draft:ready` at the review step; that key moved to `look`, where the stale warning cannot show (A7), and is decided Not applicable with that reason. Unpredicted is 30 (one more): `some-only` now answers no question, so it counts as unpredicted; `no-reason` answers `input:reason@pick`, and the new `one-group` (uc-review-01) is not counted as unpredicted.

Unpredicted rose to 63%. Almost all are alternative actions on the same screen at the same step: Elsewhere…, Keep open here, Make a rule…, the bulk bar, Draft an extension (uc-decide-01, 7 of 9); Press 3 instead of 2, no screens, nothing matches (uc-walk-01). The rule asks about objects, inputs and people, never "another button here". The spec expects these from the interview's "what else might this person want to do here?" (spec, "CLI and skills"), so this is the question working, but the Unpredicted tab of a UI-heavy product is mostly noise.

## A. Awkward to express (defects in the design)

A1. **Use cases that refer to each other cannot be accepted one at a time.** uc-review-01 (sub-function) has `revise` → `continues: uc-queue-01`; uc-queue-01 includes uc-review-01. Accepting either group alone is refused ("uc-review-01 revise: continues uc-queue-01 unknown"); 11 of 15 use cases form one cycle through the queue and review. Spec, "Drafts": "A draft that creates several use cases (the first model after an interview) is accepted per use case." Accepting per use case needs either a refusal that names the groups to take together, or validation that ignores references into groups of the same draft. Fixed in the skills (interview, author, work now say mutually referring use cases are accepted together).

A2. **Derived transitions are still not walked.** `use-case: none → new` is `cause: derived, on: object:draft:accepted`. After the included accept, the walk still has no use case, so uc-model-01 `look` writes `none → new → new → seen` by hand. Same as v3 (spec, "project.json", objects). 

A3. **Persistent chrome.** The worker status sits in the header on every page. A step is on one screen, so Header states are reached only through `views` (uc-queue-01 `claim`) or by making the Header the step's screen (uc-queue-02, the `disconnected` extension). The Header, Go to anything and the toast have no route and no lens; the router has no idea of them. Spec, "Use case file" (`views`) and "Navigation".

A4. **A built screen with no preview is "missing".** All 15 explorer screens exist, but none has a preview page, so the Screens lens says "15 to build" and the rail "15 missing". Spec, "Defaults" (screen status derived: missing when it has no preview) and "Terms" (Missing). A model written after the product is built has no way to say "built, no mock" except the legacy `status: built`, which the explorer ignores. Resolved for this model by previews: `examples/journeys/screens/explorer.html` mounts the real explorer on a frozen sample for every browser screen, so Screens says 0 missing.

A5. **A product-wide extension that interrupts a step should retry it.** The spec's example ends `crash` with `rejoin: "resume"` (= next). With `mode: instead`, the interrupted step is skipped: the walk then warned "uc-queue-01 claim: request is none, step says from queued", because the disconnect replaced `ask`. Changed `disconnected` to `rejoin: "retry"`. Spec, "project.json", product-wide extensions. Fixed in the author skill.

A6. **`on: condition:x` in a use case does not answer the product's question.** `file-changed` and `first-run` had extensions with `on` in uc-edit-01, uc-decide-01 and uc-model-01, yet both stayed open as product questions until set to `"ask": "per-use-case"`. That then asked `file-changed` in three more use cases where it means nothing (uc-decide-02, uc-edit-02, uc-edit-03: the group `concerns` is too wide). The spec says this ("Candidates": an extension `on` it is an exception there), but no skill did. Fixed in the setup and author skills.

A7. **A screen state bound to an object state is asked at any step on that screen.** `Definition: stale-warning` is `when: object:draft:ready`; uc-share-02 `read` (the owner reads comment replies on the Definition) got `object:draft:ready: Definition shows stale-warning`, although the warning only shows while editing a field the draft changes. Spec, "project.json", screen states with `when`.

A8. **Loops warn forever.** A question or a failure goes back to `claim` (uc-queue-01) and an unsettled comment back to `draft` (uc-share-02). These are the real behaviour, but each is a permanent "rejoin goes back" warning. `repeat` covers loops in the main scenario only. Spec, "CLI and skills" (warnings).

A9. **"No Claude listening" is not a condition.** The plan lists it with the conditions; the modelling guide says a fact about one object is an object state, so it is `worker: absent` (a mode object, timer transitions) and rule `r-no-session` decides it. Spec, "Modelling guide".

A10. **The built file.** It is the same explorer, read-only, with comments kept in the browser. One screen ("Built file", route `journeys.html#/uc/:id/walkthrough`) plus condition `read-only` closed by one rule (`r-read-only`) expressed it well. No change needed.

## B. Product bugs found while using the explorer on its own model

A Playwright pass over 17 routes of this model (every lens, three use cases on all tabs, two objects, two screens) had no page errors and no console errors.

B1. **Not applicable saves with no reason** (fixed since). The spec's Decisions say `not-applicable` has a reason. coverage.js (row and bulk), map.js (open branch and "Not here…"), conditions.js, screens.js and inbox.js send the reason only when typed, and `decisionEdit` in src/product/edits.js accepts none. Fixing it means a server refusal plus a disabled Save in six places. Was left open in the model as `input:reason@pick` in uc-decide-01. Fixed: every Not applicable form has a required reason and serve refuses an empty one; the model answers the key with the extension `no-reason`.

B2. **No per-group Accept in the explorer** (fixed since). The Walkthrough's Accept… takes the whole draft, or "the rest" when stale. Groups can be accepted one by one only through `POST /__draft__` with `groups`. Spec, "Drafts": "Groups can be accepted one by one at any time." Was modelled as the wanted extension `some-only` in uc-model-01. Fixed: each group of a draft has its own Accept ("Accept these together" when it needs another group), in the Walkthrough and the Inbox. `some-only` now exists and plays it; uc-review-01 has the new extension `one-group`.

## C. Skills

| Skill | What was wrong or missing | Fixed here |
|---|---|---|
| interview | "the owner accepts the draft per use case in the explorer": the explorer has no per-group accept, and mutually referring use cases cannot be split (A1, B2). | Yes |
| author | "the owner can accept groups one by one" (same). `on` did not say it answers only per-use-case conditions (A6). No word on how a product-wide extension that interrupts a step should end (A5). | Yes |
| work | "the owner can accept groups one by one" (same). | Yes |
| setup | No mention of `"ask": "per-use-case"` (A6). It lets Claude edit project.json directly before the first serve; the plan asked for drafts, and a draft of whole top-level keys (`add /screens`, …) worked fine, so both are possible. | Yes (per-use-case only) |
| interview | Notes and `notes/questions.md`: skipped, since the subject was the code itself; the use cases cite what the explorer shows. | No change |
