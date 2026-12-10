# Holdout: graphing calculator against spec rev 4

Files: `.journeys/` is the triaged model. `before/.journeys/` is the untouched first model.
I read derive4.py before modelling (the brief told me to). So "before" is not fully blind to the script. I say where that mattered.

## Numbers

| | Before (--raw) | After |
|---|---|---|
| Use cases | 6 | 6 |
| Candidates | 53 | 59 |
| Open | 25 | 0 |
| Handled | 28 | 34 |
| Closed by rule | – | 23 (6 rules) |
| Decisions | – | 2 (1 elsewhere, 1 not-applicable) |
| Extensions | 29 | 34 |
| Unpredicted | 13 | 12 |
| Unreached | 1 | 0 |
| Uncaused | 2 | 2 |
| Warnings | 0 | 0 |

Candidates by kind, after: screen 26, input 11, condition 10, object 4, extension 4, variant 2, external 1, silent 1.
The 4 "extension" candidates are the product-wide `reload` extension counted in four use cases. The spec says these are not candidates. Without them: 49 before, 55 after; handled 24 and 30.
The 6 extra candidates after are `condition:device=phone`, which only appeared once I worked around a script gap (below).

## Step 2: errors the script reported

None. No warnings, no unknown references. But the script checks no references at all, so this proves little. A typo in `at`, `rejoin`, `answers`, `decides` or a screen state would pass silently (a bad `at` gives an empty prefix, a bad `answers` key just makes the extension unpredicted).

One fix made anyway, in the working copy only:
- `conditions.device` had `"everywhere": true` and no scope. The spec says such a condition is asked in every use case. The script skips it (asks nothing, and does not list it as unscoped either). I added `"surfaces": ["web"]`. This turned the `phone` and `phone-share` extensions from unpredicted to handled, and added 4 open candidates.

## Step 3: what I did with the 25 (+4) open candidates

- 5 new extensions: `finger` (uc-graph-02), `expired`, `wrong-account`, `other-tab` (uc-keep-01), `copy-blocked` (uc-keep-02).
- 6 rules: `r-error-line`, `r-blank`, `r-labels`, `r-home`, `r-redraw`, `r-phone`. They close 23.
- 2 decisions: `input:expression@type` in uc-graph-04 is `elsewhere` (uc-graph-01); `silent:student#friend@open` is not applicable.
- Uncaused `graph:* > deleted` and `graph:saved > saved` (rename) left as they are. They are true: no use case deletes or renames a saved graph. The honest fix is a seventh use case ("Tidy my graphs"), outside the 4–6 budget. This is the model doing its job.

## Forks: where the spec let me go more than one way

| Fork | What I chose | Did the guide decide it? |
|---|---|---|
| Desktop and phone: two surfaces, or one surface plus a condition | One surface `web`, condition `device` with values desktop/phone | No. A screen has one `surface`, so a responsive app with two surfaces must declare every screen twice or leave surface off. Nothing asks "and on the other surface?". The condition was the only way to get the question asked. |
| Scope of `device` | `everywhere: true` | Yes (spec text), but the script ignores it. |
| Bad expression: `inputs`, an object state (`expression: invalid`), or only a screen state | `inputs` plus screen state `expression-error` | Partly. "A value the user enters → inputs" points to inputs. It does not say whether to also declare the screen state. I did both, and got two keys for one branch (`input:expression@type` and `screen:Calculator:expression-error`). |
| Undefined points, huge values: variant, input, object state, or plain extension | Plain extensions | No. "Variant: data the user picks that changes the path" fits a function with a pole just as well as a visit reason. A variant would make them "declared", not unpredicted. Two modellers will split here. |
| Root / extremum / intersection | `variants.point` | Yes. |
| Slow plot: an object with a timer transition, a mode object, a condition, or an external engine with `askOnce` | `plot` as a `mode` object with `drawing → stalled` (timer) | Half. The guide has both "an object that is a mode" and "an engine called at many steps → askOnce". The math engine is the product's own code, so not external. But a modeller who calls it an engine gets `external:engine` once per use case; I get `object:plot:stalled` only in use cases where I wrote plot transitions. Different candidate sets from the same product. |
| Which steps carry `plot` transitions | Typing, pan, zoom, slider drag. Not trace, not table | No. Every redraw is a transition. I stopped when it felt like noise. So "slow" is asked in 2 of 6 use cases, by my arbitrary cut. |
| Trace / table / tracing dot: screen or screen state | Table is a screen; tracing and point-shown are states of Calculator | No. On desktop the table is a panel of the same screen; on a phone it is its own view. |
| Is `point-shown` a mode (`ask: false`) | No, a real state | The guide says modes are "searching, selecting". A labelled point is a result. It cost 5 candidates. |
| Save and reopen: one use case or two | One ("Save a graph and come back to it") | No. The reopen step is a day later. Nothing in the guide speaks to time gaps by the same persona. |
| Signing in: sub-function, extension, or its own use case | An extension of Save, with nested extensions | Guide says shared moment → sub-function. It is used once here, so extension. If Share later needs it, it must be moved. |
| Signed in or signed out as the main path of Save | Main assumes signed in; condition is named `signed-out` | No. Conditions are always "the bad fact is true". Most students here have no account, so the common path is the extension. The model has no way to say the extension is the usual case except `frequency` on it. |
| The classmate who opens the link: second persona, `student#friend`, or a `person` actor | `student#friend` | Mostly. The guide's instance example fits. But the friend has their own goal, which by "use case or extension" would make it a separate use case. I kept it in one. |
| Clipboard / share sheet: external actor in `uses`, or a condition "OS denies a permission" | External actor `device-share` in `uses` | No. The checklist lists permission denial as a condition; the guide also says outside system → `uses`. Both fit. |
| Shared link: an object (`link: live`) or nothing | Nothing | No. An object with one state felt like ceremony. The price: "graph edited after sharing" could not be predicted. |
| Saved graph "unsaved changes": object state or screen state | Object state `changed` | Yes (behaves differently, something causes it). |
| Reload / closed tab: rule or product-wide extension | Product-wide extension (there is a step to show) | Yes. |
| Phone behaviour in each use case: extension or rule | Extension where it changes steps (keyboard, finger trace, share sheet); rule for the rest | Yes, the last guide row. |
| Checklist conditions | offline (scoped to saving/sharing), signed-out, other-tab: added. First run, quota, OS permission: not added | The guide says "decide each", and gives nowhere to record a "no". My three refusals live only in this file. |

## Real candidates I had not thought of

- `screen:Calculator:blank` at Save and at Share: saving or sharing an empty graph. I had no answer. (Screen row.)
- `screen:Calculator:no-curve-in-view` in the slider use case: the slider can push the curve out of the window. Good catch. (Screen row.)
- `screen:Calculator:point-shown` at Save and Share: are pinned labels saved and shared? A design question I had skipped. (Screen row.)
- `external:device-share@copy`: clipboard refused. (External row.)
- `condition:other-tab` in Save: I had put it in the checklist but written nothing. (Condition row.)
- `condition:device=phone` in Read points: a finger covers the trace dot. (Condition row, once the script gap was worked around.)
- `object:plot:drawing` "already drawing": typed again while still drawing. Worded oddly, but a real question. (Not-yet row.)
- Unreached `My graphs:empty` and the two uncaused transitions.

So about 10 of the 29 opens led to something I wanted. All closed with one sentence or one short extension.

## Noise candidates and where they came from

- **Screen row, hub screen: 17 of 25 opens before.** Calculator has four askable non-default states and five use cases start on it. Each state is asked in every use case that does not show it. 3 of the 17 were real (above); the other 14 are the same four questions asked again. Four rules closed them. For a one-screen product this row is most of the noise. "Asked once per screen, not once per use case" would have given 4 questions, not 17.
- **Input row: 11 keys for 4 real questions.** `start`, `end`, `step` on one step are three keys answered by one extension; `min`, `max`, `step` again. `input:expression` is asked at `type` and `add` in uc-graph-01 and again in uc-graph-04. The "empty, out of range or malformed" wording made me list all three in `answers` by hand.
- **Not-yet row on a mode object: `object:plot:drawing`, twice.** "The `to` of the main path's first transition (it is already done)" makes little sense for a mode. The already-moved row exempts mode objects; this row does not.
- **Silent row: `silent:student#friend@open`.** The friend not opening a link is not the product's business. The guide told me to model the wait this way; the candidate is then automatic.
- **Extension "candidates": 4.** Counted, though the spec says they are not candidates.

## Unpredicted extensions (12 after), classed

(a) a rule could predict it; (b) only an interview finds it.

| Extension | Class | Why |
|---|---|---|
| uc-graph-01 `undefined-points` | a | The input row asks "empty, out of range, malformed". It does not ask "valid but awkward". And the one key `input:expression@type` was already used up by `bad-expression`, so even a wider wording would show as handled. One key per field is too coarse for a product whose whole job is one field. |
| uc-graph-01 `huge-values` | a | Same. |
| uc-graph-02 `none-there` | a (weak) | "A step that finds something may find nothing." No row for it. A declared variant value `none` would have done it, but that is the modeller predicting, not the rule. |
| uc-graph-02 `not-round` | b | Domain knowledge. |
| uc-graph-02 `trace-undefined` | b | Domain knowledge. It is the same fact as `undefined-points` seen in another use case; the model has no place to state "functions can be undefined" once and have it asked wherever a curve is used. A condition is "not about one object", an object state needs a cause. |
| uc-graph-04 `play` | b | An alternative way to do the step. |
| uc-graph-04 `taken-letter` | b | Domain knowledge. |
| uc-keep-01 `wrong-password` | a | `inputs` on a step inside an extension raise nothing, because candidates come from the main scenario only. Sign-in lives in an extension here, so its two inputs are never asked. |
| uc-keep-01 `walks-away` | b (or a: "the actor abandons at a gate") | |
| uc-keep-01 `edit-after` | a | The object sits in `saved` between steps. "While held" asks only timer/external/derived transitions and other parties' actions. The user's own next move (`saved → changed`) is never asked. `* → deleted` is not asked either, for the same reason. |
| uc-keep-01 `expired` | a | `condition:signed-out` is one key per use case. My extension at `save` handled it. The same condition at `reopen`, a day later, is a different branch and is hidden behind "handled". |
| uc-keep-02 `edited-since` | b | Would be (a) only if I had modelled the link as an object. |

So 6 of 12 are (a). Three of the six come from one design rule: one key per use case, first anchor wins (`expired`, and both input cases). 

## What the model could not express

- **A responsive app.** See the first fork. Surfaces are for different apps, not for one app at two sizes.
- **A domain fact that cuts across use cases** ("the function may be undefined at a point", "the number may be too large"). It showed up as five separate hand-written extensions in three use cases. It is the brief's own list of troubles, and none of it was derived.
- **The same condition at two steps of one use case** (signed out at save, signed out again at reopen).
- **A list `at`** gets one scenario in the script; fine here, but `bad-expression` at `["type","add"]` needed both input keys listed by hand.
- **"No" answers to the condition checklist.** There is nowhere to write "quota: decided not to have one".
- **The common case being the extension** (no account when saving).
- **A continuous action.** Pan, zoom and drag are loops with feedback on every frame. `repeat` marks the loop; the step still reads as one click. "Plot is slow" during a drag (slider lags) and after typing (wait) are different designs; both are `object:plot:stalled`.
- **A step whose screen is the same screen in a different state** needs `"ends": {"screen": "Calculator", "screenState": …}` every time. On a one-screen product this is most steps.

## Ceremony

Roughly 4,800 word-like tokens across the seven files; about 2,300 of them are prose (actions, responses, whens, rule text, labels). So about half of what I wrote is structure: keys, ids, screen and state names, transitions.

What felt pointless at this size:
- The `plot` transition pair (`ready → drawing`, `drawing → ready`) written 14 times, to earn one useful candidate (`object:plot:stalled`) in two use cases.
- `goals`: two goals, one persona. They changed nothing in the numbers.
- `answers` lists of three input keys for one extension, three times.
- `frequency`, `trigger`, `outcome` on every use case: fine to write, read by nothing in the derivation.
- Ids on every extension step (`be1`, `sp2`): 41 ids, of which two are ever referred to (`so2` and `ea2`, as nested `at`).
- Screen `states` blocks for dialogs with one extra state.

What paid for itself: `variants`, `on`, `rejoin: next/retry`, `mode: after`, `ask: false`, the product-wide extension, rules with one key (4 rules closed 17 screen candidates), unreached and uncaused.
`askOnce` and `include` and `start` on an extension did not fit anywhere; `start.conditions` neither.

## Where derive4.py and the spec disagree

1. `everywhere: true` conditions. Spec: asked in every use case. Script: never asked, and not counted as unscoped. (`candidates()`, the `if not sf and not conc: continue` line.)
2. Product-wide extensions. Spec: "not candidates; handled where they apply". Script: counts each as a candidate of kind `extension` and as handled. Inflates both numbers (4 here).
3. List `at`. Spec: one scenario per member. Script: one scenario, at the first member.
4. Handled via an extension's `start`. Spec status rule 2 says "or its `start` puts the object in that state". `ext_answers()` does not look at `start`. (Not hit here.)
5. "Declared" unpredicted (predicted only by a variant or condition value declared for them) counted apart. Script has no such count. `extremum`, `intersection`, `phone`, `finger`, `phone-share` would be in it.
6. Coincidental answers. `other-tab` ends on `Save dialog: failed`, so the script lists it as also answering `screen:Save dialog:failed`. The spec allows this (first step ends on that state), but it is wrong here: a conflict is not a failed save. With two extensions per key the model cannot say which one is the answer.
7. No reference checks at all (unknown `at`, `rejoin`, `answers` key, `decides` pattern, screen state, `useCase` in an `elsewhere` decision). The spec gives these to `validate`; the brief for this test expected the script to report them.
8. "Never asked" timer transitions: not implemented.
9. The header and usage string still say revision 3 and `derive3.py`.
10. `--raw` still reads `answers` and `on` (extension-side), only decisions and rules are ignored. Fine, but then "raw" unpredicted depends on how diligently the modeller wrote `answers`.
