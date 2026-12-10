# Independent judgement of the rev-4 question generator (derive4.py, `--raw`)

Method: generator run on each `before` copy. I classified from the model files and the generator output first, and only then read the modellers' `notes.md` (comparison at the end).
Definitions used. Open: **real** = a product question the team must answer and no extension answers; **duplicate** = real, but the same question as another candidate in the use case, a sub-function, a product-wide extension, or an extension that already answers it but was not matched; **noise** = not a question here. Handled: **genuine** / **coincidence**. Unpredicted: **(a)** a simple rule over the model (or a matcher fix) would have predicted it; **(b)** interview or domain knowledge only.
"Predicted" below is counted per extension: extensions with at least one genuine handled candidate ÷ extensions written.

Generator faults that change the numbers (found while judging, all confirmed in code):
- `everywhere: true` conditions are never asked (`if not sf and not conc: continue`).
- An extension's `start` is not used for matching, though the spec's status rule says it is.
- Product-wide extensions are counted as candidates and as handled (spec: not candidates).
- Self-transitions produce questions such as "activity may be ready, not ready".
- A first step with no `ends` answers the bound object key of the screen it stands on: main source of coincidental "handled".
- A `reverse:` key can never be matched by a step (only by `answers`), and always duplicates an "other way out"/"while held" key.

---

## 1. Calculator (all 6 use cases)

| | real | duplicate | noise | total |
|---|---|---|---|---|
| Open | 7 | 2 | 16 | 25 |

| | genuine | coincidence | total |
|---|---|---|---|
| Handled | 27 | 1 | 28 |

| | (a) | (b) | total |
|---|---|---|---|
| Unpredicted | 5 | 8 | 13 |

Real share of open: 7/25 = 28%. Extensions predicted: 16/29 matched, 15/29 genuine (52%). 4 of the 28 handled are the product-wide `reload` counted as a candidate; 11 input keys stand for 4 questions.

### Open candidates
uc-graph-01
- `object:plot:drawing` (already there) — noise. Typing while a draw is in progress is the normal case for a mode object; the row should not apply to modes.
- `screen:Calculator:point-shown` — noise. Belongs to uc-graph-02, whose `pin` step already says labels survive pan and zoom.

uc-graph-02
- `screen:Calculator:blank` — noise. Nothing to trace; precondition, not a branch.
- `screen:Calculator:expression-error` — noise. Other curves stay (said in graph-01).
- `screen:Calculator:no-curve-in-view` — noise. Same precondition.

uc-graph-03
- `screen:Calculator:blank` — noise. The table button sits on a line.
- `screen:Calculator:expression-error` — real (weak). Is a table offered for a line that cannot be read, or is not y = f(x)?
- `screen:Calculator:no-curve-in-view` — noise. The table does not depend on the window.
- `screen:Calculator:point-shown` — noise.

uc-graph-04
- `object:plot:drawing` — noise (as graph-01).
- `input:expression@type` — duplicate of graph-01 `bad-expression`.
- `screen:Calculator:no-curve-in-view` — real. The slider pushes the curve out of the window.
- `screen:Calculator:point-shown` — real. Does a pinned label follow the curve when the parameter moves?

uc-keep-01
- `screen:My graphs:empty` — noise here (she has just saved); it is correctly reported once as unreached.
- `screen:Calculator:blank` — real. Save an empty graph?
- `screen:Calculator:expression-error` — noise. Saved as is.
- `screen:Calculator:no-curve-in-view` — noise. The window is saved as is.
- `screen:Calculator:point-shown` — noise.
- `condition:other-tab` — real. Same graph saved from two tabs.

uc-keep-02
- `external:device-share@copy` — real. Clipboard refused by the browser.
- `silent:student#friend@open` — real only in its "late" half: does a link expire? "Never opens" is not the product's business.
- `screen:Calculator:blank` — duplicate of the keep-01 question (keep/share nothing).
- `screen:Calculator:expression-error`, `no-curve-in-view`, `point-shown` — noise ×3.

### Handled candidates
- graph-01: `input:expression@type`, `@add`, `screen:…:expression-error` → `bad-expression` genuine (three keys, one question); `object:plot:stalled` → `slow-plot` genuine; `no-curve-in-view` → `lost` genuine; `extension:reload` genuine by declaration only.
- graph-02: `variant:point:extremum`, `:intersection` genuine (declared); `reload` genuine by declaration.
- graph-03: `Table:has-undefined` → `undefined-cell` genuine; `input:start/end/step@range` → `bad-range` genuine; `input:x@own` → `huge-cell` **coincidence**: the extension is about a huge result, it does not answer an empty or malformed x; it is linked only because the modeller listed the key; `reload` genuine by declaration.
- graph-04: `plot:stalled` → `slow-drag` genuine; `input:min/max/step@limits` → `bad-limits` genuine; `expression-error` → `undefined-value` genuine; `reload` by declaration.
- keep-01: `input:name` → `no-name` genuine; `Save dialog:failed` and `condition:offline` → `offline` genuine (two keys, one question); `condition:signed-out` genuine.
- keep-02: `Shared graph:not-found` → `bad-link` genuine; `Share panel:failed` and `condition:offline` → `offline` genuine.

### Unpredicted extensions (13)
- graph-01 `undefined-points` — b. Domain (poles). "Out of range" on the input does not mean this.
- graph-01 `huge-values` — b. Domain.
- graph-01 `phone` — a. `condition:device` is `everywhere: true`; the generator drops it. Fix: implement `everywhere`.
- graph-02 `none-there` — b (a "find step finds nothing" rule is possible but has no model hook today).
- graph-02 `not-round` — b.
- graph-02 `trace-undefined` — b.
- graph-04 `play` — b. Alternative way to do a step.
- graph-04 `taken-letter` — b.
- keep-01 `wrong-password` — a. Raise input and screen candidates from accepted extension scenarios (`inputs` on `so2`, `Sign in:wrong`).
- keep-01 `walks-away` — a. "Backs out at a gate": a step that lands on a dialog or sign-in screen asks "closes it".
- keep-01 `edit-after` — a. Ask the actor's own transitions out of the state the object is held or left in (`saved → changed`).
- keep-02 `phone-share` — a. `everywhere` again.
- keep-02 `edited-since` — b. The link was not modelled as an object.

### Real branches nobody wrote and the generator did not ask
1. Degrees or radians for trig functions.
2. Lines that are not y = f(x): x = 3, inequalities, x² + y² = 4.
3. Browser storage cleared or private window: the "restored your last graph" promise and the no-account path lose the work.
4. Maya wants a shared link withdrawn, or deletes the graph it came from.
5. A second graph saved under a name that already exists (only "Untitled" is covered).

### Noise by candidate-table row (16 noise)
| Row | Noise | Notes |
|---|---|---|
| screen | 14 | Calculator is the hub; its 4 states are re-asked in 5 use cases |
| Not yet ("already there") | 2 | on a `mode` object |
| all other rows | 0 | |
Duplicates: input 1, screen 1.

---

## 2. Strava-like ("Stride") — 4 use cases

Chosen: **uc-record-02** (most open, 15), **uc-devices-01** (fewest, 2), in between **uc-privacy-01** (8) and **uc-safety-01** (12).

| | real | duplicate | noise | total |
|---|---|---|---|---|
| Open | 11 | 8 | 18 | 37 |

| | genuine | coincidence | total |
|---|---|---|---|
| Handled | 26 | 3 | 29 |

| (whole product) | (a) | (b) | total |
|---|---|---|---|
| Unpredicted | 18 | 17 | 35 |

Real share of open: 11/37 = 30%. Extensions predicted in the judged four: 25/36 genuine (69%; 26 matched). Whole product matched: 84/119.

### Open candidates
uc-record-02 (5 real, 5 duplicate, 5 noise)
- `object:activity:failed` (Activity shows failed) — duplicate: asked and answered in the included sub-function uc-upload-01.
- `object:activity:processing` — duplicate, same.
- `screen:Activity:no-map` — real. A watch ride that never got a fix.
- `screen:Activity:unavailable` — noise.
- `condition:bluetooth-denied` — duplicate of `object:link:dropped` / `external:strap@wstart` (no strap at the start).
- `condition:location-denied` — real. Watch app denied location (different from a slow fix).
- `condition:offline` — noise. The premise of the use case is that the watch is alone.
- `external:strap@wstart` — duplicate of `object:link:dropped`, which `strap-drop` handles.
- `object:sensor:none` (already moved) — noise. Then it is a different ride, not a branch.
- `object:activity:deleted` (while held, queued → deleted) — real. Delete on the watch before it syncs.
- `object:activity:uploading` (other way out, none → uploading) — real. Watch uploads by itself; `phone-away` half-answers it but is not linked.
- `object:recording:discarded` — real. Discard on the watch.
- `object:visibility:private`, `:public` — noise ×2. No audience choice exists on the watch; alternative creations asked at every creation.
- `reverse:recording:paused>recording@wstop` — duplicate of `object:recording:recording`.

uc-devices-01 (0/0/2)
- `screen:Record:no-signal` — noise. GPS has nothing to do with pairing.
- `condition:offline` — noise. Bluetooth pairing needs no data.

uc-privacy-01 (1/1/6)
- `object:activity:deleted` (already moved) — noise.
- `object:activity:ready` ("may be ready, not ready") — noise, self-transition bug.
- `object:activity:failed`, `:processing`, `:queued` (Activity shows …) — noise ×3. Bound states of a shared screen.
- `screen:Activity:unavailable` — noise.
- `screen:Privacy zone:address-not-found` — duplicate. `address` shows exactly this state on `screen`, but its first step has `ends`, so only `ends` is matched.
- `reverse:visibility:followers>public@who` — real. She goes back to public: do past activities follow?

uc-safety-01 (5/2/5)
- `object:subscription:cancelling` — noise. Still entitled.
- `object:subscription:grace` — real. Does the beacon work during a payment problem?
- `object:subscription:trial` (not yet) — noise.
- `silent:maya@run` — noise. She is the one running.
- `condition:offline` — duplicate. `no-data` answers it but has no `on`.
- `external:gps` — real. Beacon started with no fix: what does Jo see?
- `object:recording:interrupted` — real. App killed mid-run: beacon?
- `object:recording:paused` — real. She pauses: does the beacon keep sending?
- `screen:Record:no-signal` — duplicate of `external:gps`.
- `condition:location-denied` — real. "While using" permission only: no background positions.
- `condition:other-device`, `condition:storage-full` — noise ×2. Pulled in by `concerns: object:recording`.

### Handled candidates
- record-02: `low-battery` → `battery`, `other-device` → `phone-too`, `storage-full` → `full`, `external:gps` → `gps-slow`, `link:dropped` → `strap-drop`, `recording:paused` → `sleeve`, `recording:interrupted` → `restart`: genuine ×7. `object:recording:recording` (paused → recording, "resume after Stop") → `gps-slow`, `strap-drop`: **coincidence**; both merely stand on the Recording screen.
- devices-01: `external:strap@pick` → `pair-fails`, `link:dropped` → `drops`, `Sensors:none-found`, `bluetooth-denied` → `bt-off`: genuine ×4.
- privacy-01: `Activity:no-map` → `all-inside`, `offline`, `external:maps` → `maps-down`, `input:address` → `address`, `visibility:private` → `one-only`: genuine ×5. `object:visibility:followers` ("already followers") → `already-seen`: **coincidence**; the extension is about copies already out in the world and matches only because it ends in the main path's own state.
- safety-01: `beacon:expired` → `never-ends`, `beacon:lost` → `no-data`/`phone-dies`, `subscription:lapsed` → `lapses-mid-run`, `input:contact-phone` → `bad-number`, `Beacon:not-sent` and `external:sms` → `text-fails`, `low-battery` → `phone-dies`, `plan=free` → `lapsed`, `Beacon link:stopped` → `stops-moving`, `silent:jo@watch` → `never-opens`: genuine ×10. `extension:signed-out`: **coincidence**; applied by surface `web`, but Jo has no account and the beacon page has no session.

### Unpredicted extensions (35, whole product)
(a) 18
- clubs-01 `private-rides`, record-01 `no-zone`, segments-01 `not-public` — the spec already predicts these: the extension's `start` puts the object in the state of an open candidate. The generator ignores `start`.
- devices-01 `forget`, privacy-01 `remove-zone`, record-03 `disconnect`, social-02 `undo-kudos` — "Takes it back" for a creation (`none → x` and an actor `x → none` exists); the code skips `from: none`.
- social-02 `delete-comment` — "While held" for another persona of the same use case (the code subtracts all of the use case's personas).
- sub-01 `cancel-trial` — the actor's own transition out of the state the main path ends in.
- clubs-01 `late-join` — a timer transition the main path takes later may fire before an earlier person's step.
- safety-01 `opens-late` — split `silent:` into "never" and "late"; `never-opens` used up the key.
- sub-01 `not-unlocked` — split `external:` into "fails" and "disagrees"; `declined` used up the key.
- sub-01 `no-trial` — same family: it is the open-then-handled question "none → active, not trial", but only `answers` could link it (weak a).
- record-03 `deny`, sub-01 `back-out` — a step on an `external` screen: the person cancels there.
- upload-01 `slow`, record-02 `phone-away` — a system step the person waits on: "it takes long / the other device is not there". No `silent:` for system steps.
- privacy-01 `work-too` — "a second one" after a creation (weak; would be noisy as a general rule).

(b) 17
- clubs-01 `wrong-sport`, `manual`, `late-upload`; devices-01 `many`; privacy-01 `segment-inside`, `many-activities`; record-03 `backfill`, `also-recorded`; safety-01 `watch-only`, `forwarded`; segments-01 `paid-filter`, `leader-hidden`; segments-02 `own`, `too-many`; social-02 `batch`; upload-01 `duplicate`, `impossible`.

### Real branches nobody wrote and the generator did not ask
1. Jo never agreed to get texts, or replies STOP; more than one safety contact.
2. After switching to Followers, followers she does not know stay: remove a follower.
3. Someone else's public activity (a run together) starts at her door and gives the address away despite her zone.
4. Tom records under the wrong sport on the watch and corrects it after sync: segments and challenge totals must be redone.
5. The strap is paired to both the phone and the watch, or shared by two athletes: which device gets it.

### Noise by candidate-table row (18 noise in the judged four)
| Row | Noise | Duplicate |
|---|---|---|
| screen (incl. states bound to an object key) | 6 | 4 |
| condition | 4 | 2 |
| Already moved | 4 | 0 |
| Other ways out | 2 | 0 |
| Not yet | 1 | 0 |
| silent | 1 | 0 |
| external | 0 | 1 |
| Takes it back | 0 | 1 |
| While held, agent, permission, input | 0 | 0 |

---

## 3. Delivery ("Dishdrop") — 4 use cases

Chosen: **uc-track-01** (most open, 30), **uc-rest-03** (fewest, 4), in between **uc-courier-01** (11) and **uc-refund-01** (19).

| | real | duplicate | noise | total |
|---|---|---|---|---|
| Open | 13 | 16 | 35 | 64 |

| | genuine | coincidence | total |
|---|---|---|---|
| Handled | 30 | 1 | 31 |

| (whole product) | (a) | (b) | total |
|---|---|---|---|
| Unpredicted | 14 | 20 | 34 |

Real share of open: 13/64 = 20%. Extensions predicted in the judged four: 20/29 genuine (69%). Whole product matched: 81/115.

### Open candidates
uc-track-01 (6 real, 12 duplicate, 12 noise)
- `condition:tablet-offline` — duplicate of `silent:restaurant@accepted` (handled by `no-answer`).
- `screen:Order ticket:courier-arrived` — noise. A stage of another use case.
- `external:maps` — real. No ETA or map: what does Maya see?
- `object:delivery:cancelled` — duplicate of the product-wide `order-cancelled`.
- `reverse:delivery:offered>searching@dispatch` — duplicate of `object:delivery:searching`.
- `silent:customer@done` — noise. Not opening the receipt.
- `external:payments@handed` — real. Capture fails after the food is handed over.
- `object:delivery:undeliverable`, `object:order:undelivered` — duplicate ×2. `not-there` continues into courier-02, which owns this.
- `object:payment:captured` (already there) — noise.
- `object:payment:disputed`, `:partially-refunded`, `:refunded` (while held) — noise ×3. After the goal is reached; other use cases own them.
- `silent:courier@handed` — duplicate of `object:delivery:lost` (handled by `courier-lost`).
- `external:sms` — noise. A courtesy text beside a push.
- `screen:Drop-off:id-check`, `:id-failed` — duplicate ×2. Owned by courier-02.
- `silent:courier@pickup` — real. The assigned courier never turns up at the restaurant.
- `object:order:accepted` (accepted → accepted) — duplicate of `Order status:late` (kitchen needs more time); unreadable as worded.
- `silent:restaurant@ready` — real. The kitchen never marks it ready.
- `object:delivery:searching` (offered → searching) — duplicate of `silent:courier@taken` (handled by `no-courier`).
- `screen:Offer:expired` — duplicate, same.
- `screen:Offer:taken` — noise.
- `screen:Pickup:not-ready` — duplicate of `silent:restaurant@ready`.
- `condition:location-denied` — noise here. It is the courier's condition, dragged in by a courier screen.
- `condition:notifications-denied` — real. How does she learn "almost there" and substitutions?
- `condition:offline` — real. Her phone loses the connection: stale status.
- `condition:signed-out` — noise.
- `object:order:scheduled` (not yet) — noise.
- `silent:customer@watch` — noise. Watching is optional.

uc-rest-03 (1/1/2)
- `reverse:restaurant:closed>open@close` — duplicate of `object:restaurant:open` (handled by `reopen`).
- `condition:signed-out` — noise. One product-wide answer.
- `condition:tablet-offline` — real. Closing while the tablet is offline: customers still see "open".
- `screen:Orders:empty` — noise.

uc-courier-01 (3/1/7)
- `screen:Pickup:at-restaurant`, `:not-ready` — noise ×2. The next use case.
- `external:maps` — real (weak). Offer without distance or with a wrong one.
- `object:delivery:assigned`, `:offered` (not yet) — noise ×2. Nonsense for two-cause transitions.
- `object:delivery:unfilled` — noise for the courier.
- `reverse:delivery:offered>searching@offer` — duplicate of `decline`.
- `condition:offline` — real. The connection drops while an offer counts down.
- `condition:signed-out` — noise.
- `object:shift:online` (not yet) — noise.
- `condition:notifications-denied` — real. Offers arrive by push.

uc-refund-01 (3/2/14)
- `external:payments@auto` — real. The refund to the card fails.
- `object:payment:disputed` — noise here (support-02 owns it).
- `object:payment:partially-refunded` (already there) — duplicate: `claimed-twice` answers it, unlinked.
- `object:payment:refunded` — duplicate of `variant:problem:never-arrived` (whole order back).
- `condition:offline`, `condition:signed-out`, `condition:notifications-denied` — noise ×3.
- `object:order:cancelled`, `:rejected`, `:scheduled`, `:undelivered` (Order status shows …) — noise ×4. The use case starts from a delivered order.
- `object:refund:denied` — real. The automatic check says no; the outcome promises "or she knows why not" and nothing shows it.
- `screen:Order status:arriving`, `:finding-courier`, `:late`, `:on-the-way`, `:preparing` — noise ×5. Stages of a progress screen.
- `input:note@pick` — noise. Optional note.
- `condition:camera-denied` — real. The `photo` path needs the camera.

### Handled candidates
- track-01: `order:cancelled` and `silent:restaurant@accepted` → `no-answer`; `order:rejected` → `rejected`; `agent:dispatch`, `delivery:unfilled`, `silent:courier@taken`, `Order status:finding-courier` → `no-courier`; `delivery:lost` → `courier-lost`; `payment:voided` → `rejected`/`no-answer`; `Drop-off:unreachable` → `not-there`; `Order status:late` → `late`; `extension:order-cancelled`: genuine ×12 (12 keys, 6 extensions plus the product-wide one).
- rest-03: `restaurant:open` → `reopen`, `restaurant:paused` and `variant:how:pause` → `pause`, `Orders:new-order` → `unaccepted`: genuine ×4. `object:restaurant:closed` ("not yet: may still be closed") → `scheduled`, `carts`: **coincidence**; both extensions simply end where the main path ends.
- courier-01: `delivery:searching` → `decline`/`expired`, `silent:courier@accept` and `Offer:expired` → `expired`, `agent:dispatch@offer` → `no-offers`, `delivery:cancelled` and `Offer:taken` → `gone`, `shift:offline` → `go-offline`, `Courier home:blocked`, `location-denied`: genuine ×9.
- refund-01: `refund:escalated` → `needs-agent`, `Refund request:too-late`, three `variant:problem:*` (declared): genuine ×5.

### Unpredicted extensions (34, whole product)
(a) 14
- track-01 `wants-cancel`, `substitute`; rest-01 `item-out`, `swamped` — another use case starts from a state this one holds (order-01 from `order: placed`, rest-02 from `order: accepted`, rest-03 from `restaurant: open`): "they start that one from here".
- support-03 `unfilled` — the mirror: an extension elsewhere `continues` into this use case from a state other than its `start` (track-01 `no-courier` arrives with `delivery: unfilled`).
- group-01 `reopen` — the open `reverse:group:locked>open@lock` is exactly this; the matcher cannot link a `reverse:` key from steps.
- refund-01 `claimed-twice`, support-02 `double` — both are the open "payment already partially-refunded at the start"; linked as soon as `start` is honoured (and written).
- courier-02 `no-camera`, support-01 `appeal` — candidates from accepted extension scenarios (a condition scoped by a screen only an extension shows; a transition out of an extension's end state).
- order-01 `keep`, rate-01 `skip`, checkout-01 `no-promo` — "backs out at a confirm", "ignores an optional prompt", "leaves an optional input empty" (the last is the open `input:promo-code@promo`, unlinked).
- checkout-01 `not-sent` — a system step that creates an object after an included payment: "the create fails after the previous step succeeded". Objects moved inside an `include` are not held afterwards.

(b) 20
- checkout-01 `address-detail`, `alcohol`, `double-tap`; checkout-02 `change`; courier-01 `stacked`; courier-02 `cant-find`, `bag-wrong`; group-01 `friend-no-account`, `friend-item-gone`; pay-01 `bank-check`; rate-01 `low`; refund-01 `credit`; rest-01 `wrong-courier`; support-01 `ask-more`, `fraud`; support-02 `fraud-account`; support-03 `before-pickup`, `customer-asks`; track-01 `change-address`, `contact-courier`.

### Real branches nobody wrote and the generator did not ask
1. A substitute costs more than the amount held: a new authorization, or a cap.
2. The restaurant contests being blamed and charged for a refund.
3. The courier has an accident or breakdown with the food on board: hand over to another courier, or remake.
4. What a refund is made of when a promo, credit, delivery fee or tip paid part of the order.
5. An allergy or food-safety report: a health incident, not a 3.50 refund.

### Noise by candidate-table row (35 noise in the judged four)
| Row | Noise | Duplicate |
|---|---|---|
| screen (incl. states bound to an object key) | 14 | 4 |
| condition | 7 | 1 |
| Not yet (incl. "already there") | 5 | 1 |
| While held | 3 | 0 |
| silent | 2 | 1 |
| Other ways out | 2 | 6 |
| external | 1 | 0 |
| input | 1 | 0 |
| Takes it back | 0 | 3 |
| Already moved, agent, permission | 0 | 0 |

---

## 4. Across the three products

### Real share of open candidates
| Product | Judged open | Real | Duplicate | Noise | Real share |
|---|---|---|---|---|---|
| Calculator (all) | 25 | 7 | 2 | 16 | 28% |
| Strava-like (4 use cases) | 37 | 11 | 8 | 18 | 30% |
| Delivery (4 use cases) | 64 | 13 | 16 | 35 | 20% |
| Together | 126 | 31 | 26 | 69 | 25% |

The share falls as the product grows: more shared screens, more parties, more use cases holding the same object.

### Prediction
| Product | Extensions | Matched by generator | Genuine | Unpredicted (a) | (b) |
|---|---|---|---|---|---|
| Calculator | 29 | 16 | 15 (52%) | 5 | 8 |
| Strava-like, judged four | 36 | 26 | 25 (69%) | whole product: 18 | 17 |
| Delivery, judged four | 29 | 20 | 20 (69%) | whole product: 14 | 20 |

Handled keys: 83 of 88 genuine, 5 coincidence; but handled keys overstate reach, since one extension often holds 2 to 4 keys (88 keys for 62 extensions).
Unpredicted over all three: 82, of which 37 (a) and 45 (b). The (b) list is where the product's substance sits (poles and huge values; beacon forwarding and cheating in a challenge; alcohol, fraud, stacked offers).

### The three noise sources that cost most (69 noise)
1. **screen row: 34** (49%), plus 9 duplicates. A screen shared by many use cases (Calculator, Activity, Order status) has its states asked in every one. States bound with `when` turn into `object:` keys and so escape any `screen:*` rule.
2. **condition row: 11**, plus 3 duplicates. Scope by `concerns: object:x` or by surface pulls a condition into every use case touching the object or surface (storage-full in the beacon, signed-out everywhere, the courier's location in the customer's tracking).
3. **Not yet / "already there": 8**, plus 1 duplicate. Nonsense on mode objects, on two-cause transitions and after terminal steps. "Already moved" adds 4 more and "While held" 3, all of the same kind: questions owned by another use case.

Not noise but waste: **Takes it back** was a duplicate in 4 of the 5 judged, and **Other ways out** in 6 more: one transition, two keys.

### The three rule changes that would predict most (a) extensions (37)
1. **Ask how the actor leaves what the path made or ended in** (8): "Takes it back" also for creations (`none → x` with an actor `x → none`), "While held" also for the acting persona and other personas of the same use case, and actor exits from the end state. Predicts `forget`, `remove-zone`, `disconnect`, `undo-kudos`, `delete-comment`, `cancel-trial`, `edit-after`, and makes `reopen` linkable.
2. **Make the matcher do what the spec says, and a little more** (8): honour `everywhere` (2), honour an extension's `start` (3 now, 2 more once written), link `reverse:` keys from steps (1). No new candidates, only credit where the question was already asked or scoped.
3. **Ask "backs out / skips" at gates** (6): a step on an `external` screen, a confirm or warning screen, a sign-in dialog, an optional prompt or input. Predicts `walks-away`, `deny`, `back-out`, `keep`, `skip`, `no-promo`.

Next: "another use case starts from a state held here", with its mirror through `continues` (5); candidates from accepted extension scenarios (3, and it is the only way to reach nested sign-in, appeal, camera); splitting `silent:` and `external:` into their halves and adding "slow" for system steps (5).

### Agreement with the modellers' notes
Read after classifying. Broad agreement on the shape, some disagreement on single items.

- **Noise ranking**: all three modellers put the screen row first (calculator 17 of 25 open; strava 32 of 114; delivery 71 of about 100 noise). Same as mine. Strava and delivery also name conditions and "not yet"/"already moved". Agreed.
- **Coincidence**: strava lists `object:recording:recording` and the "one key, two questions" cases (`silent:jo@watch`, `external:store@pay`); I found the same independently. The calculator modeller did not flag `input:x@own` → `huge-cell`; I do.
- **Generator against spec**: `everywhere`, `start`, product-wide extensions as candidates, self-transitions: found by them and by me.
- **Calculator opens**: the modeller counts about 10 real of 29, I count 7 of 25. We agree on blank at Save, no-curve-in-view in the slider, clipboard refused, other-tab. We differ on `object:plot:drawing` (they: real, I: noise), `point-shown` at Save and Share (they: real, I: noise; I count it real only in the slider), and `silent:student#friend@open` (they: not applicable, I: real as "does a link expire").
- **Calculator unpredicted**: agree on `wrong-password`, `edit-after` (a) and `not-round`, `trace-undefined`, `play`, `taken-letter`, `edited-since` (b). They class `undefined-points`, `huge-values`, `none-there` as (a) on the grounds that the input row could ask "valid but awkward"; I hold them at (b): no rule over this model names a pole. They lean (b) on `walks-away`; I say (a).
- **Strava opens**: agree on `reverse:visibility`, `recording:discarded`, `external:gps` in the beacon. They count `condition:offline` in the beacon as real and new; I count it as a duplicate of their own `no-data`. They count strap / bluetooth / no-sensor on the watch as one real question; I count it as already answered by `strap-drop`.
- **Strava unpredicted**: 32 of 35 the same class (they: 3 script + 14 a + 18 b; I: 18 a + 17 b). Differences: `paid-filter` (they a, I b), `work-too` and `no-trial` (I weak a, they b).
- **Delivery opens**: agree on `external:payments@handed`, `condition:camera-denied`, `notifications-denied`, `tablet-offline`. They hold `object:order:cancelled` / `:undelivered` and `payment:disputed` in the refund claim to be real (contesting a late-cancel fee; refund plus chargeback); I called all three noise. On reading their reasons the first two are probably real, which would move delivery to 15/64 (23%).
- **Delivery unpredicted**: same rules named (other use case starts here, backs out, extension-scenario candidates, `start`). They class `bank-check`, `double-tap`, `before-pickup`, `friend-item-gone` as (a); I class them (b). I class `reopen`, `claimed-twice`, `double` as (a) matcher misses; they do not list them. About 27 of 34 the same.

Net: the modellers and I agree that roughly a quarter of open candidates are real, that the screen row is half the noise, and that 40 to 50% of unpredicted extensions were within reach of a simple rule.
