# Parking holdout: notes

Model: 2 personas (driver, officer), 2 goals, 6 use cases: uc-park-01 start, uc-park-02 extend, uc-park-03 end early,
uc-park-04 start by SMS, uc-enforce-01 check a plate, uc-pay-01 pay (sub-function, included by 01 and 02).
Source: `content.py` + `build.py N <dir> [--triage]`. Snapshots: `L0..L4/.journeys`, `final/.journeys`; generator output beside each
(`derive-raw.txt`, `keys-raw.txt`, `final/derive.txt`, `final/keys.txt`). `pre/raw-initial.txt` is the per-key output of all layers
before I wrote any extension in answer to the generator (48 extensions only).

## Numbers per pass (frozen snapshots, `--raw` for L0–L4)

| Pass | Words | Ext. | Cand. | Open | Handled | Screen q. | Cond. q. (product) | Unpredicted | Linked by position | Screen-only | Ref. errors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| L0 | 2,435 | 48 | 0 | 0 | 0 | 0 | 0 | 48 | 0 | 0 | 0 |
| L1 | 3,019 | 48 | 7 | 1 | 6 | 18 (18 handled) | 0 | 34 | 14 | 16 | 0 |
| L2 | 3,268 | 49 | 26 | 2 | 24 | 18 (18 handled) | 0 | 14 | 35 | 10 | 0 |
| L3 | 3,760 | 52 | 60 | 22 | 38 | 14 (14 handled) | 0 | 12 | 22 | 8 | 0 |
| L4 | 3,948 | 53 (+1 product-wide) | 69 | 25 | 44 | 11 (11 handled) | 2 (2 handled) | 9 | 20 | 5 | 0 |
| Final | 4,310 | 53 (+1) | 69 | 1 (kept open) | 44; n/a 12, elsewhere 4, rule 8 | 11 handled | 2 (1 rule, 1 handled) | 9 | 20 | 5 | 0 |

Open as first raised, before I answered anything at that layer: L1 1, L2 3, L3 29, L4 34 + 1 product condition.
Extensions by layer written: L0 48, L2 1, L3 3, L4 1 + 1 product-wide. 54 in all; 48 (89%) came from my own judgement at L0.
One validate warning from L3 on: `uc-pay-01 charge: payment is declined, step says from none` (a generator bug, below).

## What each layer raised

**L1 (screens).** Nothing real. 1 open: `backout@next` (uc-enforce-01), noise. All 18 screen questions were "handled" the moment they existed,
because every state was one I declared for an extension I had already written (16 "screen only"). 7 `backout` keys; 5 are noise
(4 on the external Handheld, `backout@charge` on a system step).

**L2 (people and systems).** 3 open.
- Real, not thought of: `external:city@extended` (uc-park-02). I had written "city does not confirm" for start but not for extend. Wrote `city-down` (L2).
- Noise: `backout@next`, `silent:officer@next` (uc-enforce-01: "the officer never moves on to the next car").
- Real but hidden by false position links: `external:city@confirm` (uc-park-03; shown handled by `keep`, which is the driver cancelling),
  `external:push@warn` (uc-park-02; handled by `early`), `input:plate@scan` (uc-enforce-01; handled by `free`), `external:carrier@send`
  and three `input:*@send` (uc-park-04; each "handled" by six extensions, of which one or two fit). I saw these only by reading every row.
- 35 of 49 extensions were linked by position; by my reading about half the links are wrong.

**L3 (objects: session, payment, zone as a mode object).** 22 new object/after keys open, plus 4 that reopened because their extension now matched an object key and lost its position link.
- Real, not thought of (5 questions, 9 keys):
  - `object:zone:free` (uc-park-02): the session ends at the moment parking turns free, so the 10-minute warning is wrong. Wrote `no-warn`.
  - `object:zone:no-parking` (uc-park-02, uc-park-04, uc-enforce-01): time sold into a no-parking period. Wrote `into-no-parking` (uc-park-01), `no-parking` (uc-park-04), rule `r-closed` for the other two.
  - `object:payment:disputed` (uc-pay-01, uc-park-03, uc-park-04): a chargeback. Rule `r-dispute`.
  - `object:payment:none` (uc-park-03): a session paid on the phone bill has no card payment to refund. Left as a decision `open`; this is the best find of the test.
  - `object:session:ended` (uc-enforce-01): ended early but the car is still there. I had it in the text of `unpaid`; needed `answers`.
- Noise or pointers (13 keys): `object:session:running` ×3 (uc-enforce-01, uc-park-02, uc-park-03; a self-transition, generator bug), `object:session:none` ×2 (uc-park-02, uc-park-03),
  `object:payment:refunded` (uc-park-03), `after:payment:refunded` ×2 (uc-pay-01, uc-park-04), `object:session:expired` (uc-park-04: the normal end),
  `object:session:ended` (uc-park-02), and in uc-park-01 `after:session:ended`, `object:session:ended` (the same question twice, once from the bound screen state) and `object:session:expired`: three "elsewhere" decisions that taught nothing.
- Reopened by losing a link, though an extension answers them exactly: `silent:driver@open` (`ignored`), `external:carrier@charge` (`no-billing`), `external:city@extended` (`city-down`). Each needed `answers`.

**L4 (conditions).** 9 condition keys, 2 product questions.
- Real, not thought of: `condition:signed-out` (product): wrote the product-wide extension `signed-out`. `condition:other-device` in uc-park-02 (two people on one account both extend): wrote `elsewhere`.
- Real, already written, needed `on`: `condition:first-run` (uc-pay-01, `no-method`).
- Noise: `condition:other-device` in uc-park-01, uc-park-03, uc-park-04.
- False closure: `condition:offline` was "handled" for the whole product by one extension in uc-park-01 (`no-signal`). Offline while extending or ending is a different, real question; I answered it with rule `r-offline` only because I went looking.

## Still unpredicted at the end (9)

uc-park-01 `over-max`, `into-free`, `into-no-parking`, `already`, `other-car`; uc-park-02 `at-max`, `capped`, `into-free`, `pay-fails`.
Six of the nine are the product's core domain rule (maximum stay, free after 8pm). The model has no place for a limit or a time window on an object, so nothing asks "more than the limit" or "crosses the boundary".

## Where I would stop

Layer 2, plus the session and zone objects (not payment as a full object, though its two finds were good). L1 cost 580 words and found nothing. L2 cost 250 words and found one real branch, with 3 noise keys.
L3 cost 490 words and found 5 real questions for 13 noise keys: worth it. L4 cost 190 words; `signed-out` was real, but that comes from the guide's checklist, not from the generator. The spec's own advice ("layer 2 plus the one or two objects that matter") is right for this product.

## Spec: unclear, contradictory or unnatural

1. **Linked by position cannot be confirmed or unlinked in the files.** The spec gives Confirm and Unlink but no stored field. The only way to break a false link is to give the extension some other key, and the only way to keep a true one once the extension matches any other key is `answers`.
2. **Position links are unstable across layers.** An extension linked at L2 drops the link at L3 as soon as its first step touches any candidate key (uc-park-02 `ignored`, uc-park-04 `no-billing`, uc-enforce-01 `free`). Open counts rise for questions that were answered.
3. **"Second step is read when the first ends on a confirm screen" closes the wrong key.** uc-park-03 `no-refund` and `too-small` (tap End, confirm, session ended) are counted as answering `object:session:ended` = "already ended at the start".
4. **Broad condition answered by any one extension `on` it.** One use case's offline branch closes the product question (above). It should need a rule, a product-wide extension, or a decision.
5. **"Already exists" is asked only when the path does not create the object.** The commonest duplicate, "that plate already has a running session" when starting one (uc-park-01 `already`, uc-park-04 `already`), is unpredicted.
6. **Nothing is asked at an `include` step.** The sub-function can end in failure (uc-pay-01 `cancel`, `slow`); what the including use case does then (uc-park-02 `pay-fails`) has no key.
7. **`backout` on every step on an external screen or confirm screen, whoever acts.** System, timer and external-actor steps get it (uc-pay-01 `backout@charge`, uc-enforce-01 `backout@lookup`, `backout@result`). It should be persona steps only. A use case played wholly on a device the product does not own (the officer's handheld) gets one per step.
8. **`silent:` after an external system answers within seconds** (uc-enforce-01 `silent:officer@next`). No way to say "this is not a wait".
9. **An extension has one `start`.** `unpaid` covers "never paid" and "ended early"; the second needs `answers` with an `object:` key, which the spec says `answers` is not for.
10. **`on` takes one condition key.** `no-method` is first run or an expired card; I had to pick.
11. **Layer 4 of a use case.** "A use case's layers are read from what it contains", but conditions live in `project.json`; a use case contains nothing of layer 4 unless it has `start.conditions` or `on`. The generator marks every use case as having conditions as soon as the project has one.
12. **Screen states vs layers.** Screen `when` bindings need objects (L3) and conditions (L4), so the screen layer is rewritten twice later, and screen questions fall 18 → 14 → 11 with no question answered.
13. **Screen questions are trivially handled** when states are declared for extensions that already exist. In this test they never asked anything. The count "18 handled" reads as coverage and is not.
14. **Follow-on commands after the main scenario ends** (text MORE 30, STOP) are neither extensions of "start by SMS" (other goal moment) nor worth a use case each. I wrote them as `mode: after` extensions at the last step; unnatural.
15. **A use case that begins with a timer step** (uc-park-02 `warn`) works with `viewer`, but the alternative trigger "extends before any warning" has to be an extension at that step (`early`) that rejoins later; multiple triggers do not change the path.
16. **Decision `open` on a candidate that is open anyway** is the only way to record why it stays open (uc-park-03 `object:payment:none`). Fine, but the Terms table defines it only as overriding a rule.

## Could not express

- Limits and time windows on an object (max stay 2h, free after 8pm, rate): attributes that make branches. I used a mode object for time of day; it predicted "free now" and "no parking now" but not "exceeds the maximum" or "crosses into free time".
- Two kinds of payment behind one session (card or phone bill) and what that does to the refund.
- The city's rules as data the city owns and changes (a zone's hours change tomorrow while sessions run).
- A grace period after expiry (uc-enforce-01 `grace`): time since a final state.
- Unlink or confirm of a position link (item 1).

## derive6.py against the spec

1. Self-transitions ask questions and answer keys. `session running → running` gives `object:session:running` as "other way out" (uc-park-03) and "already moved: may be running, not running" (uc-park-02, uc-enforce-01). The spec says such a transition asks nothing. `ext_answers` also emits keys for a self-transition, so `city-down` (uc-park-02) "handled" the bogus key and lost its true position link.
2. Replay after a backward rejoin does not start instances fresh: `uc-pay-01 charge: payment is declined, step says from none` (extension `declined` rejoins `review`). The spec says instances created again on the replay are fresh.
3. Product condition questions: a rule beats an extension (`condition:offline` shows `rule` in final though `no-signal` is `on` it). The spec says a written extension beats a rule.
4. Position links attach to every step key at the anchor, including keys another extension already answers (`external:city@started`: `city-down` and `wrong`). The spec says "open step keys".
5. An extension whose `answers` key is not derived still gets position links; the spec says it counts as unpredicted with that key as label.
6. "Screen only" extensions are inside the unpredicted total (L1: 34 unpredicted, 16 of them screen-only); the spec says they are counted apart.
7. `--uc` output prints `None` for the synthetic start step in scenarios (cosmetic).
8. No list of open keys in `--verbose`; I had to run `--uc` per use case.
