
### uc-checkout-01: Check out as a guest with a card, shipped home

Candidates: 71. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.

| # | Candidate | Status per spec | Verdict |
|---|---|---|---|
| 1 | `object:cart:empty` | open | real and unwritten (left open) |
| 2 | `object:cart:active` | not-applicable | main scenario |
| 3 | `object:cart:abandoned` | not-applicable | noise |
| 4 | `object:cart:merged` | open | real and unwritten (left open) |
| 5 | `object:cart:converted` | not-applicable | main scenario |
| 6 | `object:line:in-bag` | not-applicable | main scenario |
| 7 | `object:line:saved-for-later` | not-applicable | noise |
| 8 | `object:line:unavailable` | handled(4d) | handled when the extensions were written |
| 9 | `object:line:price-changed` | open | real and unwritten (left open) |
| 10 | `object:line:quantity-reduced` | open | real and unwritten (left open) |
| 11 | `object:line:removed` | not-applicable | noise |
| 12 | `object:payment:pending` | not-applicable | main scenario |
| 13 | `object:payment:challenge` | handled(4b) | handled when the extensions were written |
| 14 | `object:payment:authorized` | not-applicable | main scenario |
| 15 | `object:payment:declined` | handled(4a) | handled when the extensions were written |
| 16 | `object:payment:captured` | not-applicable | noise |
| 17 | `object:payment:partially-captured` | not-applicable | noise |
| 18 | `object:payment:voided` | rule(r-voided) | decided by a project rule |
| 19 | `object:payment:partially-refunded` | not-applicable | noise |
| 20 | `object:payment:refunded` | not-applicable | noise |
| 21 | `object:order:placed` | not-applicable | main scenario |
| 22 | `object:order:in-review` | handled(5a) | handled when the extensions were written |
| 23 | `object:order:processing` | not-applicable | noise |
| 24 | `object:order:partially-shipped` | not-applicable | noise |
| 25 | `object:order:shipped` | not-applicable | noise |
| 26 | `object:order:delivered` | not-applicable | noise |
| 27 | `object:order:ready-for-pickup` | not-applicable | noise |
| 28 | `object:order:picked-up` | not-applicable | noise |
| 29 | `object:order:pickup-expired` | not-applicable | noise |
| 30 | `object:order:partially-cancelled` | not-applicable | noise |
| 31 | `object:order:cancelled` | handled(5a.2a) | handled when the extensions were written |
| 32 | `screen:Sign in:guest-option` | not-applicable | main scenario |
| 33 | `screen:Sign in:wrong-password` | open | real and unwritten (left open) |
| 34 | `screen:Sign in:locked` | not-applicable | noise |
| 35 | `screen:Checkout shipping:address-suggested` | handled(2a) | handled when the extensions were written |
| 36 | `screen:Checkout shipping:address-invalid` | handled(2b) | handled when the extensions were written |
| 37 | `screen:Checkout shipping:pickup-store-chooser` | not-applicable | noise |
| 38 | `screen:Checkout shipping:pickup-unavailable` | not-applicable | noise |
| 39 | `screen:Checkout payment:processing` | not-applicable | main scenario |
| 40 | `screen:Checkout payment:card-declined` | handled(4a) | duplicate of a handled candidate |
| 41 | `screen:Checkout payment:3ds-challenge` | handled(4b) | duplicate of a handled candidate |
| 42 | `screen:Checkout payment:wallet-sheet` | not-applicable | noise |
| 43 | `screen:Checkout payment:bnpl-redirect` | not-applicable | noise |
| 44 | `screen:Checkout payment:bnpl-declined` | not-applicable | noise |
| 45 | `screen:Checkout payment:reward-applied` | not-applicable | noise |
| 46 | `screen:Checkout payment:timed-out` | handled(4c) | duplicate of a handled candidate |
| 47 | `screen:Email:shipped` | not-applicable | noise |
| 48 | `screen:Email:delivered` | not-applicable | noise |
| 49 | `screen:Email:ready-for-pickup` | not-applicable | noise |
| 50 | `screen:Email:pickup-reminder` | not-applicable | noise |
| 51 | `screen:Email:order-cancelled` | handled(5a.2a) | duplicate of a handled candidate |
| 52 | `screen:Email:back-in-stock` | not-applicable | noise |
| 53 | `screen:Email:return-received` | not-applicable | noise |
| 54 | `screen:Email:refund-issued` | not-applicable | noise |
| 55 | `screen:Email:exchange-receipt` | not-applicable | noise |
| 56 | `screen:Cart:empty` | open | duplicate of another open candidate |
| 57 | `screen:Cart:has-unavailable` | handled(4d) | duplicate of a handled candidate |
| 58 | `screen:Cart:has-price-change` | open | duplicate of another open candidate |
| 59 | `screen:Cart:merged-notice` | open | duplicate of another open candidate |
| 60 | `screen:Cart:promo-applied` | not-applicable | noise |
| 61 | `screen:Cart:promo-rejected` | not-applicable | noise |
| 62 | `screen:Order confirmation:pending-review` | handled(5a) | duplicate of a handled candidate |
| 63 | `condition:offline` | rule(r-offline-web) | decided by a project rule |
| 64 | `condition:slow-network` | open | real and unwritten (left open) |
| 65 | `condition:signed-out` | not-applicable | main scenario |
| 66 | `condition:session-expired` | handled(3a) | handled when the extensions were written |
| 67 | `condition:processor-down` | handled(4c) | handled when the extensions were written |
| 68 | `condition:sale-boundary` | open | duplicate of another open candidate |
| 69 | `condition:store-closed` | not-applicable | noise |
| 70 | `condition:carrier-silent` | not-applicable | noise |
| 71 | `persona:jordan` | not-applicable | noise |

Tally: noise: 35; main scenario: 9; handled when the extensions were written: 9; real and unwritten (left open): 6; duplicate of a handled candidate: 6; duplicate of another open candidate: 4; decided by a project rule: 2.

Derived scenarios (14):

```
main    1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
1a      1a.1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
2a      1 → 2a.1 → 2a.2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
2b      1 → 2b.1 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
3a      1 → 2 → 3a.1 → 1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4a      1 → 2 → 3 → 4a.1 → 4a.2 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4a.1a   1 → 2 → 3 → 4a.1a.1   ⇒ failure: No order. The bag is kept.
4b      1 → 2 → 3 → 4b.1 → 4b.2 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4b.2a   1 → 2 → 3 → 4b.1 → 4b.2a.1 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
4c      1 → 2 → 3 → 4c.1   ⇒ failure: Unknown. The order may or may not exist; the bag is kept.
4c.1a   1 → 2 → 3 → 4c.1a.1   ⇒ success: Order placed, 4 minutes late.
4d      1 → 2 → 3 → 4d.1 → 4d.2 → 1 → 2 → 3 → 4 → 5 → 6   ⇒ success: The order is placed, the card is authorised once, and she has a confirmation email.
5a      1 → 2 → 3 → 4 → 5a.1 → 5a.2   ⇒ success: Order placed after review.
5a.2a   1 → 2 → 3 → 4 → 5a.1 → 5a.2a.1   ⇒ failure: Order cancelled; the hold on the card drops in a few days.
```

### uc-pickup-01: Buy online and pick up in store today

Candidates: 76. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.

| # | Candidate | Status per spec | Verdict |
|---|---|---|---|
| 1 | `object:variant:in-stock` | not-applicable | main scenario |
| 2 | `object:variant:low-stock` | open | real and unwritten (left open) |
| 3 | `object:variant:out-of-stock` | handled(1a) | duplicate of a handled candidate |
| 4 | `object:variant:discontinued` | rule(r-discontinued) | decided by a project rule |
| 5 | `object:cart:empty` | not-applicable | main scenario |
| 6 | `object:cart:active` | not-applicable | main scenario |
| 7 | `object:cart:abandoned` | not-applicable | noise |
| 8 | `object:cart:merged` | not-applicable | noise |
| 9 | `object:cart:converted` | not-applicable | main scenario |
| 10 | `object:line:in-bag` | not-applicable | main scenario |
| 11 | `object:line:saved-for-later` | not-applicable | noise |
| 12 | `object:line:unavailable` | not-applicable | noise |
| 13 | `object:line:price-changed` | not-applicable | noise |
| 14 | `object:line:quantity-reduced` | not-applicable | noise |
| 15 | `object:line:removed` | not-applicable | noise |
| 16 | `object:payment:pending` | not-applicable | main scenario |
| 17 | `object:payment:challenge` | not-applicable | real but another use case's |
| 18 | `object:payment:authorized` | not-applicable | main scenario |
| 19 | `object:payment:declined` | not-applicable | real but another use case's |
| 20 | `object:payment:captured` | not-applicable | main scenario |
| 21 | `object:payment:partially-captured` | handled(3a.1a) | duplicate of a handled candidate |
| 22 | `object:payment:voided` | rule(r-voided) | decided by a project rule |
| 23 | `object:payment:partially-refunded` | not-applicable | noise |
| 24 | `object:payment:refunded` | handled(5b) | duplicate of a handled candidate |
| 25 | `object:order:placed` | not-applicable | main scenario |
| 26 | `object:order:in-review` | open | real and unwritten (left open) |
| 27 | `object:order:processing` | not-applicable | main scenario |
| 28 | `object:order:partially-shipped` | handled(2a) | duplicate of a handled candidate |
| 29 | `object:order:shipped` | not-applicable | noise |
| 30 | `object:order:delivered` | not-applicable | noise |
| 31 | `object:order:ready-for-pickup` | not-applicable | main scenario |
| 32 | `object:order:picked-up` | handled(6b) | handled when the extensions were written |
| 33 | `object:order:pickup-expired` | handled(5b) | handled when the extensions were written |
| 34 | `object:order:partially-cancelled` | handled(3a.1a) | handled when the extensions were written |
| 35 | `object:order:cancelled` | handled(3a) | handled when the extensions were written |
| 36 | `object:reward:pending` | not-applicable | noise |
| 37 | `object:reward:available` | not-applicable | noise |
| 38 | `object:reward:applied` | not-applicable | noise |
| 39 | `object:reward:redeemed` | not-applicable | noise |
| 40 | `object:reward:reinstated` | rule(r-reward-back) | decided by a project rule |
| 41 | `object:reward:expired` | not-applicable | noise |
| 42 | `screen:Product page:size-unselected` | not-applicable | real but another use case's |
| 43 | `screen:Product page:size-out-of-stock` | not-applicable | real but another use case's |
| 44 | `screen:Product page:low-stock` | not-applicable | real but another use case's |
| 45 | `screen:Product page:all-sold-out` | not-applicable | real but another use case's |
| 46 | `screen:Product page:pickup-unavailable` | handled(1a) | handled when the extensions were written |
| 47 | `screen:Checkout shipping:address-suggested` | not-applicable | noise |
| 48 | `screen:Checkout shipping:address-invalid` | not-applicable | noise |
| 49 | `screen:Checkout shipping:pickup-store-chooser` | not-applicable | main scenario |
| 50 | `screen:Checkout shipping:pickup-unavailable` | open | real and unwritten (left open) |
| 51 | `screen:Associate pickup queue:empty` | not-applicable | noise |
| 52 | `screen:Associate pickup queue:item-not-found` | handled(3a) | handled when the extensions were written |
| 53 | `screen:Email:shipped` | not-applicable | noise |
| 54 | `screen:Email:delivered` | not-applicable | noise |
| 55 | `screen:Email:ready-for-pickup` | not-applicable | main scenario |
| 56 | `screen:Email:pickup-reminder` | handled(5b) | duplicate of a handled candidate |
| 57 | `screen:Email:order-cancelled` | handled(3a) | duplicate of a handled candidate |
| 58 | `screen:Email:back-in-stock` | not-applicable | noise |
| 59 | `screen:Email:return-received` | not-applicable | noise |
| 60 | `screen:Email:refund-issued` | not-applicable | noise |
| 61 | `screen:Email:exchange-receipt` | not-applicable | noise |
| 62 | `screen:Associate order lookup:not-found` | open | real and unwritten (left open) |
| 63 | `screen:Associate order lookup:not-ready` | handled(5a) | handled when the extensions were written |
| 64 | `screen:Associate order lookup:already-picked-up` | handled(6b) | handled when the extensions were written |
| 65 | `screen:Associate order lookup:id-mismatch` | handled(6a) | handled when the extensions were written |
| 66 | `condition:offline` | handled(6c) | handled when the extensions were written |
| 67 | `condition:slow-network` | not-applicable | noise |
| 68 | `condition:signed-out` | open | duplicate of another open candidate |
| 69 | `condition:session-expired` | open | real and unwritten (left open) |
| 70 | `condition:processor-down` | open | real and unwritten (left open) |
| 71 | `condition:sale-boundary` | not-applicable | noise |
| 72 | `condition:store-closed` | handled(1b) | handled when the extensions were written |
| 73 | `condition:carrier-silent` | not-applicable | noise |
| 74 | `persona:maya` | open | real and unwritten (left open) |
| 75 | `persona:jordan` | not-applicable | noise |
| 76 | `persona:dee` | not-applicable | noise |

Tally: noise: 29; main scenario: 13; handled when the extensions were written: 11; real and unwritten (left open): 7; duplicate of a handled candidate: 6; real but another use case's: 6; decided by a project rule: 3; duplicate of another open candidate: 1.

Derived scenarios (13):

```
main    1 → 2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
1a      1a.1 → 1a.2 → 2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
1b      1b.1 → 2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
2a      1 → 2a.1 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
3a      1 → 2 → 3a.1 → 3a.2   ⇒ failure: No shirt for tonight.
3a.1a   1 → 2 → 3a.1a.1 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
3b      1 → 2 → 3b.1 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
5a      1 → 2 → 3 → 4 → 5a.1 → 5a.2 → 3 → 4 → 5 → 6   ⇒ success: Jordan leaves the store with the shirt; the card is charged once the order is handed over.
5b      1 → 2 → 3 → 4 → 5b.1 → 5b.2   ⇒ failure: Refunded after 7 days.
6a      1 → 2 → 3 → 4 → 5 → 6a.1   ⇒ failure: Not handed over. Jordan can add a pick-up person from the email.
6b      1 → 2 → 3 → 4 → 5 → 6b.1   ⇒ failure: Nothing to hand over.
6c      1 → 2 → 3 → 4 → 5 → 6c.1   ⇒ success: Handed over; recorded late.
6d      1 → 2 → 3 → 4 → 5 → 6d.1   ⇒ success: Continues in uc-returns-02.
```
