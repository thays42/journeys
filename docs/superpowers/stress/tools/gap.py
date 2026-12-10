from lib import *
N = None
project = {
  "project": "Gap-like clothing store",
  "surfaces": {
    "desk": {"label": "Desktop web", "viewport": [1280, 800]},
    "mobile": {"label": "Mobile web", "viewport": [390, 844]},
    "email": {"label": "Email", "frame": "mobile"},
    "handheld": {"label": "Store associate handheld", "viewport": [414, 736]}
  },
  "personas": {
    "maya": {"label": "Maya", "description": "Occasional shopper. Buys as a guest on her phone, never made an account."},
    "jordan": {"label": "Jordan", "description": "Rewards member and store-card holder. Shops sales, stacks every discount.", "roles": ["member", "cardholder"]},
    "dee": {"label": "Dee", "description": "Store associate. Picks pick-up orders, hands them over, takes returns.", "roles": ["associate", "keyholder (can override policy)"]}
  },
  "goals": {
    "find-fit": {"title": "Find something that fits and is really in stock", "personas": ["maya", "jordan"]},
    "buy-quick": {"title": "Buy it without re-typing things or making an account", "personas": ["maya", "jordan"]},
    "pay-least": {"title": "Pay the least I legitimately can", "personas": ["jordan", "maya"]},
    "get-it": {"title": "Get my order when and where I need it", "personas": ["maya", "jordan"]},
    "send-back": {"title": "Send back what doesn't work, without a fight", "personas": ["maya", "jordan"]},
    "serve-store": {"title": "Hand over and take back online orders without holding up the queue", "personas": ["dee"]}
  },
  "groups": {"shop": "Browse and product", "bag": "Bag", "checkout": "Checkout", "pickup": "Pick-up in store", "orders": "Orders", "returns": "Returns"},
  "screens": screens({
    "Category page": ("mobile", ["results", "filtered", "no-results"]),
    "Product page": ("mobile", ["sizes", "size-unselected", "size-out-of-stock", "low-stock", "all-sold-out", "pickup-unavailable"]),
    "Size guide": ("mobile", ["chart", "fit-finder"]),
    "Back-in-stock sheet": ("mobile", ["form", "subscribed", "invalid-email"]),
    "Cart": ("mobile", ["filled", "empty", "has-unavailable", "has-price-change", "merged-notice", "promo-applied", "promo-rejected"]),
    "Sign in": ("mobile", ["prompt", "guest-option", "wrong-password", "locked"]),
    "Checkout shipping": ("mobile", ["address", "address-suggested", "address-invalid", "pickup-store-chooser", "pickup-unavailable"]),
    "Checkout payment": ("mobile", ["card-form", "processing", "card-declined", "3ds-challenge", "wallet-sheet", "bnpl-redirect", "bnpl-declined", "reward-applied", "timed-out"]),
    "Order confirmation": ("mobile", ["placed", "pending-review"]),
    "Order lookup": ("mobile", ["form", "not-found"]),
    "Order status": ("mobile", ["processing", "partially-shipped", "shipped", "delivered", "delayed", "ready-for-pickup", "cancelled", "returned"]),
    "Returns": ("mobile", ["choose-items", "not-eligible", "label-ready", "exchange-size-picker", "exchange-out-of-stock"]),
    "Email": ("email", ["order-confirmed", "shipped", "delivered", "ready-for-pickup", "pickup-reminder", "order-cancelled", "back-in-stock", "return-received", "refund-issued", "exchange-receipt"]),
    "Associate pickup queue": ("handheld", ["queue", "empty", "item-not-found"]),
    "Associate order lookup": ("handheld", ["found", "not-found", "not-ready", "already-picked-up", "id-mismatch"]),
    "Associate return": ("handheld", ["scan", "exchange", "ship-to-home", "pay-difference", "outside-window", "no-receipt"])
  }),
  "objects": {
    "variant": obj("Variant", "One style in one colour and one size (a SKU), with stock per warehouse and per store",
      ["in-stock", "low-stock", "out-of-stock", "discontinued"],
      [("in-stock", "low-stock"), ("low-stock", "out-of-stock"), ("out-of-stock", "in-stock"), ("in-stock", "discontinued"), ("out-of-stock", "discontinued")]),
    "cart": obj("Bag", "The shopper's bag; a guest's lives in a cookie, a member's on the account",
      ["empty", "active", "abandoned", "merged", "converted"],
      [("empty", "active"), ("active", "empty"), ("active", "abandoned"), ("abandoned", "active"), ("active", "merged"), ("active", "converted")]),
    "line": obj("Bag line", "One variant and a quantity in a bag",
      ["in-bag", "saved-for-later", "unavailable", "price-changed", "quantity-reduced", "removed"],
      [(N, "in-bag"), ("in-bag", "unavailable"), ("in-bag", "price-changed"), ("price-changed", "in-bag"), ("in-bag", "saved-for-later"), ("saved-for-later", "in-bag"), ("in-bag", "quantity-reduced"), ("unavailable", "removed"), ("in-bag", "removed")]),
    "order": obj("Order", "What was bought; lives for weeks, through shipping, pick-up and returns",
      ["placed", "in-review", "processing", "partially-shipped", "shipped", "delivered", "ready-for-pickup", "picked-up", "pickup-expired", "partially-cancelled", "cancelled"],
      [(N, "placed"), ("placed", "in-review"), ("in-review", "processing"), ("in-review", "cancelled"), ("placed", "processing"), ("placed", "cancelled"),
       ("processing", "partially-shipped"), ("processing", "shipped"), ("partially-shipped", "shipped"), ("shipped", "delivered"),
       ("processing", "ready-for-pickup"), ("ready-for-pickup", "picked-up"), ("ready-for-pickup", "pickup-expired"), ("pickup-expired", "cancelled"),
       ("processing", "partially-cancelled"), ("partially-shipped", "partially-cancelled"), ("processing", "cancelled")]),
    "shipment": obj("Parcel", "One box from the warehouse, tracked by the carrier",
      ["label-created", "in-transit", "out-for-delivery", "delivered", "exception", "lost", "returned-to-sender"],
      [(N, "label-created"), ("label-created", "in-transit"), ("in-transit", "out-for-delivery"), ("out-for-delivery", "delivered"), ("in-transit", "exception"), ("exception", "in-transit"), ("exception", "returned-to-sender"), ("in-transit", "lost")]),
    "payment": obj("Payment", "The charge at the processor, wallet or pay-later provider",
      ["pending", "challenge", "authorized", "declined", "captured", "partially-captured", "voided", "partially-refunded", "refunded"],
      [(N, "pending"), ("pending", "authorized"), ("pending", "declined"), ("pending", "challenge"), ("challenge", "authorized"), ("challenge", "declined"), ("declined", "pending"),
       ("authorized", "captured"), ("authorized", "partially-captured"), ("partially-captured", "captured"), ("authorized", "voided"), ("captured", "partially-refunded"), ("partially-refunded", "refunded"), ("captured", "refunded")]),
    "reward": obj("Reward", "A loyalty certificate worth dollars off, with an expiry date",
      ["pending", "available", "applied", "redeemed", "reinstated", "expired"],
      [(N, "pending"), ("pending", "available"), ("available", "applied"), ("applied", "available"), ("applied", "redeemed"), ("available", "expired"), ("redeemed", "reinstated"), ("reinstated", "expired")]),
    "return": obj("Return", "Items of an order being sent or brought back",
      ["started", "label-issued", "in-transit", "received", "refunded", "rejected", "exchanged", "expired"],
      [(N, "started"), ("started", "label-issued"), ("label-issued", "in-transit"), ("in-transit", "received"), ("received", "refunded"), ("received", "rejected"), ("started", "exchanged"), ("started", "refunded"), ("label-issued", "expired")])
  },
  "conditions": {
    "offline": {"label": "Offline", "surfaces": ["mobile", "handheld"]},
    "slow-network": {"label": "Slow connection", "surfaces": ["mobile"]},
    "signed-out": {"label": "Not signed in", "surfaces": ["desk", "mobile"]},
    "session-expired": {"label": "Session timed out", "surfaces": ["desk", "mobile", "handheld"]},
    "processor-down": {"label": "Payment processor slow or not answering"},
    "sale-boundary": {"label": "A sale starts or ends during the visit"},
    "store-closed": {"label": "The store is closed", "surfaces": ["handheld", "mobile", "desk"]},
    "carrier-silent": {"label": "Carrier has sent no scan for 48 hours"}
  },
  "rules": {
    "r-offline-web": {"text": "The website needs a connection. Offline, the browser's own error shows; nothing is queued.", "decides": "condition:offline"},
    "r-discontinued": {"text": "A discontinued variant disappears from category and product pages; in a bag it shows as unavailable.", "decides": "object:variant:discontinued"},
    "r-reward-back": {"text": "A reward returned by a cancellation or a return is good for at least 30 more days.", "decides": "object:reward:reinstated"},
    "r-voided": {"text": "A voided authorisation is never shown to the shopper as a refund; the order page says 'You were not charged'.", "decides": "object:payment:voided"}
  }
}

ucs = []
ucs.append({
  "id": "uc-shop-01", "title": "Find jeans in my size and put them in the bag", "goal": "find-fit", "personas": ["maya"], "group": "shop",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Maya's jeans have worn through.", "outcome": "One pair, in her size and colour, is in the bag.",
  "frequency": {"cadence": "monthly", "by": "claude", "confirmed": False},
  "steps": [
    S("maya", "Open Women › Jeans and filter to size 29 Short, dark wash.", "The grid narrows to 14 styles.", "mobile", "Category page", "filtered", ["variant"]),
    S("maya", "Tap a style.", "The product page shows colours and sizes; 29 Short is available.", "mobile", "Category page", "filtered", ["variant"]),
    S("maya", "Open the size guide and check the inseam.", "The chart opens over the page.", "mobile", "Product page", "sizes"),
    S("maya", "Close the guide, pick 29 Short, tap Add to bag.", "The bag count shows 1.", "mobile", "Size guide", "chart", ["variant", "cart", "line"], [("cart", "empty", "active"), ("line", N, "in-bag")])
  ],
  "extensions": [
    X("1a", 1, "No style matches all the filters.", [
      S("maya", "Apply the filters.", "\"0 results\", with a button to drop the colour filter.", "mobile", "Category page", "no-results"),
      S("maya", "Drop the colour filter.", "22 styles.", "mobile", "Category page", "filtered")], R(2), "screen:Category page:no-results"),
    X("1b", 2, "The size filter matched the style, but 29 Short is only left in another colour.", [
      S("maya", "Tap a style.", "The product page opens on dark wash with 29 Short struck through.", "mobile", "Product page", "size-out-of-stock", ["variant"]),
      S("maya", "Tap the black swatch.", "29 Short is available in black.", "mobile", "Product page", "sizes")], R(3),
      note="Filter and product page disagree: the filter works per style, stock is per variant."),
    X("2a", 2, "Only two are left in her size.", [
      S("maya", "Tap a style.", "\"Only 2 left\" under the size.", "mobile", "Product page", "low-stock", ["variant"])], R(3), "object:variant:low-stock"),
    X("4a", 4, "She taps Add to bag before picking a size.", [
      S("maya", "Tap Add to bag.", "The size row shakes: \"Pick a size\".", "mobile", "Product page", "size-unselected")], R(4), "screen:Product page:size-unselected"),
    X("4b", 4, "Her size is out of stock in this colour.", [
      S("maya", "Tap 29 Short (struck through).", "\"Out of stock. Tell me when it's back.\"", "mobile", "Product page", "size-out-of-stock", ["variant"]),
      S("maya", "Tap the link, type her email, tap Notify me.", "\"We'll email you.\"", "mobile", "Back-in-stock sheet", "form")],
      FAIL("Nothing in the bag; an alert is set. Continues in uc-shop-02."), "object:variant:out-of-stock"),
    X("4b.2a", "4b.2", "The email is mistyped.", [
      S("maya", "Tap Notify me.", "\"Check the email address.\"", "mobile", "Back-in-stock sheet", "invalid-email")], R("4b.2"), "screen:Back-in-stock sheet:invalid-email"),
    X("4c", 4, "The last pair sells between loading the page and tapping Add to bag.", [
      S("system", "Another shopper buys the last pair.", "", N, tr=[("variant", "low-stock", "out-of-stock")]),
      S("maya", "Tap Add to bag.", "\"Sorry, that size just sold out.\" The size is now struck through.", "mobile", "Product page", "size-out-of-stock", ["variant"])],
      FAIL("Nothing in the bag. She can set an alert (as 4b)."),
      note="Wanted to rejoin 4b.1; a rejoin can only name a main step or a parent's step.")
  ],
  "decisions": {"object:variant:out-of-stock": H("4b"), "screen:Product page:size-out-of-stock": H("4b"), "screen:Product page:low-stock": H("2a")}
})

ucs.append({
  "id": "uc-shop-02", "title": "Get told my size is back and buy it", "goal": "find-fit", "personas": ["maya"], "group": "shop",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "The size Maya asked about is restocked, days or weeks later.", "outcome": "The pair is in her bag before it sells out again.",
  "frequency": {"cadence": "rarely", "by": "claude", "confirmed": False},
  "start": {"seed": "alert-set", "note": "Needs a back-in-stock alert set by uc-shop-01 extension 4b. Nothing in the model links the two."},
  "steps": [
    S("system", "The warehouse receives stock of 29 Short dark wash.", "A \"Back in stock\" email goes to Maya.", "email", "Email", "back-in-stock", ["variant"], [("variant", "out-of-stock", "in-stock")]),
    S("maya", "Tap Shop now in the email.", "The product page opens with her colour and size already picked.", "email", "Email", "back-in-stock", ["variant"]),
    S("maya", "Tap Add to bag.", "The bag count shows 1.", "mobile", "Product page", "sizes", ["variant", "cart", "line"], [("cart", "empty", "active"), ("line", N, "in-bag")])
  ],
  "extensions": [
    X("1a", 1, "Three pairs came in and 400 people asked.", [
      S("system", "Send the email to the first 30 people who asked.", "Maya is not among them; her alert stays on.", N)],
      FAIL("Maya hears nothing this time."), note="A quantity threshold on a collection of alerts. No candidate asks for this."),
    X("2a", 2, "She opens the email six hours later and the size is gone again.", [
      S("maya", "Tap Shop now.", "The size is struck through: \"Sold out again. You're still on the list.\"", "mobile", "Product page", "size-out-of-stock", ["variant"], [("variant", "in-stock", "low-stock"), ("variant", "low-stock", "out-of-stock")])],
      FAIL("Not bought; the alert stays on."), "object:variant:out-of-stock"),
    X("2b", 2, "The sale ended since she set the alert.", [
      S("maya", "Tap Shop now.", "The page shows $69.95, not the $41 she saw. Nothing says the price changed.", "mobile", "Product page", "sizes")], R(3), "condition:sale-boundary"),
    X("2c", 2, "She no longer wants it.", [
      S("maya", "Tap Unsubscribe in the email.", "\"You won't hear about this item again.\"", "email", "Email", "back-in-stock")], OK("Alert removed."))
  ],
  "decisions": {"screen:Product page:size-out-of-stock": H("2a")}
})

ucs.append({
  "id": "uc-bag-01", "title": "Come back to a bag after a few days", "goal": "pay-least", "personas": ["jordan"], "group": "bag",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Jordan filled a bag on Sunday, waiting for the mid-week sale.", "outcome": "The bag holds only what can still be bought, at today's prices, and Jordan knows what changed.",
  "frequency": {"cadence": "weekly", "by": "claude", "confirmed": False},
  "start": {"seed": "bag-5-days-old", "note": "Guest bag of 4 lines in this browser; account bag of 2 lines from the phone."},
  "steps": [
    S("jordan", "Open the site on the laptop and sign in.", "Signed in. The 4 lines from this browser join the 2 on the account: the bag shows 6.", "desk", "Sign in", "prompt", ["cart"], [("cart", "active", "merged")]),
    S("jordan", "Open the bag.", "Six lines: one says Sold out, one \"Price dropped $10\", one \"Sale ended, now $59.95\", three unchanged.", "desk", "Cart", "merged-notice", ["cart", "line"], [("line", "in-bag", "unavailable"), ("line", "in-bag", "price-changed")],
      note="The bag is in three states at once (merged-notice, has-unavailable, has-price-change). A step takes one screenState. The transitions are on three different lines; the step cannot say which."),
    S("jordan", "Remove the sold-out line and save the dearer one for later.", "Four lines; the total updates.", "desk", "Cart", "has-unavailable", ["line"], [("line", "unavailable", "removed"), ("line", "price-changed", "in-bag"), ("line", "in-bag", "saved-for-later")]),
    S("jordan", "Tap Checkout.", "Checkout opens. Continues in uc-checkout-02.", "desk", "Cart", "filled", ["cart"])
  ],
  "extensions": [
    X("1a", 1, "Wrong password.", [
      S("jordan", "Sign in.", "\"That email and password don't match.\"", "desk", "Sign in", "wrong-password")], R(1), "screen:Sign in:wrong-password"),
    X("1a.1a", "1a.1", "It is the fifth wrong try.", [
      S("jordan", "Sign in.", "\"Too many tries. Reset your password or try in 30 minutes.\"", "desk", "Sign in", "locked")], FAIL("Locked out; the guest bag is still in the browser."), "screen:Sign in:locked",
      note="A loop with a count. The model has no way to say 'on the fifth pass'."),
    X("1b", 1, "The same variant is in both bags.", [
      S("jordan", "Sign in.", "The quantities add up: 2 of the same jeans.", "desk", "Cart", "merged-notice", ["cart", "line"], [("cart", "active", "merged")])], R(3)),
    X("2a", 2, "The guest bag is older than 30 days.", [
      S("jordan", "Open the bag.", "Only the 2 account lines; nothing says the others were dropped.", "desk", "Cart", "filled", ["cart"], [("cart", "active", "abandoned")])], R(4), "object:cart:abandoned"),
    X("2b", 2, "Every line is sold out.", [
      S("jordan", "Open the bag.", "Six greyed lines; Checkout is disabled.", "desk", "Cart", "has-unavailable", ["line"], [("line", "in-bag", "unavailable")])], FAIL("Nothing to buy.")),
    X("2c", 2, "Jordan had 3 of one tee; only 1 is left.", [
      S("jordan", "Open the bag.", "\"Only 1 left: we changed the quantity.\"", "desk", "Cart", "has-unavailable", ["line"], [("line", "in-bag", "quantity-reduced")])], R(3), "object:line:quantity-reduced"),
    X("3a", 3, "Jordan wants the sold-out item when it returns.", [
      S("jordan", "Tap Notify me on the sold-out line.", "The alert sheet, email filled in.", "desk", "Back-in-stock sheet", "subscribed")], R(4)),
    X("1c", 1, "Maya never signs in.", [
      S("maya", "Open the site on her laptop; the bag was filled on her phone.", "The bag is empty. Nothing says why.", "desk", "Cart", "empty", ["cart"])], FAIL("She starts again or gives up."), "persona:maya",
      note="A different persona and a different start, not a branch at step 1.")
  ],
  "decisions": {"screen:Cart:has-unavailable": H("2b"), "object:line:unavailable": H("2b"), "screen:Cart:empty": H("1c"), "condition:signed-out": H("1c")}
})

ucs.append({
  "id": "uc-checkout-01", "title": "Check out as a guest with a card, shipped home", "goal": "buy-quick", "personas": ["maya"], "group": "checkout",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Maya has what she wants in the bag.", "outcome": "The order is placed, the card is authorised once, and she has a confirmation email.",
  "frequency": {"cadence": "monthly", "by": "claude", "confirmed": False},
  "start": {"seed": "bag-2-lines"},
  "steps": [
    S("maya", "In the bag, tap Checkout, choose Continue as guest and type her email.", "The shipping form opens.", "mobile", "Sign in", "guest-option", ["cart", "line"]),
    S("maya", "Type her address.", "The address check accepts it; delivery options show dates and prices.", "mobile", "Checkout shipping", "address"),
    S("maya", "Pick Standard and continue.", "The payment form, with tax and the total.", "mobile", "Checkout shipping", "address"),
    S("maya", "Type her card and tap Place order.", "\"Placing your order…\"", "mobile", "Checkout payment", "card-form", ["payment"], [("payment", N, "pending")]),
    S("system", "The processor authorises the card; the order is created and stock is reserved.", "The confirmation page shows the order number.", "mobile", "Checkout payment", "processing", ["payment", "order", "cart"], [("payment", "pending", "authorized"), ("order", N, "placed"), ("cart", "active", "converted")]),
    S("system", "Send the confirmation email.", "The email has a tracking link that works without an account.", "email", "Email", "order-confirmed", ["order"])
  ],
  "extensions": [
    X("1a", 1, "The email already has an account.", [
      S("maya", "Type her email.", "\"Welcome back. Sign in for faster checkout, or carry on as a guest.\"", "mobile", "Sign in", "prompt")], R(2)),
    X("2a", 2, "The address check suggests a different form.", [
      S("maya", "Type her address.", "\"Did you mean…?\" with both versions.", "mobile", "Checkout shipping", "address-suggested"),
      S("maya", "Pick the suggested one.", "Delivery options show.", "mobile", "Checkout shipping", "address")], R(3), "screen:Checkout shipping:address-suggested"),
    X("2b", 2, "The address check cannot find the address.", [
      S("maya", "Type her address.", "\"We can't verify this address.\" Edit, or use it as typed.", "mobile", "Checkout shipping", "address-invalid")], R(3), "screen:Checkout shipping:address-invalid"),
    X("3a", 3, "She has been idle for 30 minutes.", [
      S("maya", "Tap continue.", "Back at the bag: \"Your session timed out.\" The address is gone.", "mobile", "Cart", "filled")], R(1), "condition:session-expired",
      note="Can happen at any step from 1 to 4. Anchored at 3 because `at` takes one step."),
    X("4a", 4, "The bank declines the card.", [
      S("maya", "Tap Place order.", "\"Your card was declined. Try another card.\" The form keeps everything but the card number.", "mobile", "Checkout payment", "card-declined", ["payment"], [("payment", N, "pending"), ("payment", "pending", "declined")]),
      S("maya", "Type a different card.", "The form is ready.", "mobile", "Checkout payment", "card-form", ["payment"], [("payment", "declined", "pending")])], R(4), "object:payment:declined"),
    X("4a.1a", "4a.1", "It is the third decline in a row.", [
      S("maya", "Tap Place order.", "\"We can't take this card right now. Try PayPal or call your bank.\" Card entry is off for 30 minutes.", "mobile", "Checkout payment", "card-declined", ["payment"], [("payment", "pending", "declined")])], FAIL("No order. The bag is kept.")),
    X("4b", 4, "The bank asks for a 3-D Secure check.", [
      S("maya", "Tap Place order.", "The bank's sheet opens over checkout.", "mobile", "Checkout payment", "3ds-challenge", ["payment"], [("payment", N, "pending"), ("payment", "pending", "challenge")]),
      S("maya", "Approve in her banking app and come back.", "\"Placing your order…\"", "mobile", "Checkout payment", "processing", ["payment"], [("payment", "challenge", "authorized")])], R(5), "object:payment:challenge"),
    X("4b.2a", "4b.2", "She does not approve within 5 minutes.", [
      S("system", "The challenge times out.", "\"We couldn't confirm it was you.\" Back on the card form.", "mobile", "Checkout payment", "card-declined", ["payment"], [("payment", "challenge", "declined")])], R(4),
      note="A nested extension rejoining a main step. The spec only says a nested one rejoins a step of its parent."),
    X("4c", 4, "The processor does not answer within 30 seconds.", [
      S("maya", "Tap Place order.", "After 30 s: \"We couldn't confirm your payment. Don't try again yet: check your email in a few minutes.\"", "mobile", "Checkout payment", "timed-out", ["payment"], [("payment", N, "pending")])],
      FAIL("Unknown. The order may or may not exist; the bag is kept."), "condition:processor-down",
      note="The real end is neither success nor failure: it is not known yet."),
    X("4c.1a", "4c.1", "The authorisation did go through.", [
      S("system", "The processor's late answer arrives; the order is created.", "The confirmation email arrives; the bag empties on her next page load.", "email", "Email", "order-confirmed", ["payment", "order", "cart"], [("payment", "pending", "authorized"), ("order", N, "placed"), ("cart", "active", "converted")])], OK("Order placed, 4 minutes late.")),
    X("4d", 4, "One item sold out since she opened the bag.", [
      S("maya", "Tap Place order.", "Back at the bag: \"1 item is no longer available.\" The card was not charged.", "mobile", "Cart", "has-unavailable", ["line"], [("line", "in-bag", "unavailable")]),
      S("maya", "Remove it.", "The bag has one line.", "mobile", "Cart", "filled", ["line"], [("line", "unavailable", "removed")])], R(1), "object:line:unavailable"),
    X("5a", 5, "The order is held for a fraud check.", [
      S("system", "The processor authorises; the risk check holds the order.", "\"Thanks. We're reviewing your order and will email you within a day.\"", "mobile", "Order confirmation", "pending-review", ["order", "payment"], [("payment", "pending", "authorized"), ("order", N, "placed"), ("order", "placed", "in-review"), ("cart", "active", "converted")]),
      S("system", "The review passes, hours later.", "The usual confirmation email.", "email", "Email", "order-confirmed", ["order"], [("order", "in-review", "processing")])], OK("Order placed after review."), "object:order:in-review"),
    X("5a.2a", "5a.2", "The review fails.", [
      S("system", "The review rejects the order.", "\"We couldn't process your order. You have not been charged.\"", "email", "Email", "order-cancelled", ["order", "payment"], [("order", "in-review", "cancelled"), ("payment", "authorized", "voided")])], FAIL("Order cancelled; the hold on the card drops in a few days."), "object:order:cancelled")
  ],
  "decisions": {}
})

ucs.append({
  "id": "uc-checkout-02", "title": "Pay with a promo code, a reward and pay-in-4", "goal": "pay-least", "personas": ["jordan"], "group": "checkout",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "A 20%-off code arrives by email the week Jordan's $15 reward is about to expire.", "outcome": "The order is placed with both discounts and four instalments.",
  "frequency": {"cadence": "monthly", "by": "claude", "confirmed": False},
  "start": {"seed": "member-bag-4-lines"},
  "steps": [
    S("jordan", "In the bag, type SAVE20 and tap Apply.", "20% comes off two lines; two sale lines say \"Not eligible\".", "mobile", "Cart", "filled", ["cart", "line"]),
    S("jordan", "Tap Checkout.", "Saved address and Standard shipping are filled in. \"You have a $15 reward.\"", "mobile", "Cart", "promo-applied", ["cart"]),
    S("jordan", "Continue to payment and apply the reward.", "The total drops by $15.", "mobile", "Checkout shipping", "address", ["reward"], [("reward", "available", "applied")]),
    S("jordan", "Choose Afterpay and tap Place order.", "The browser goes to Afterpay.", "mobile", "Checkout payment", "reward-applied", ["payment"], [("payment", N, "pending")]),
    S("jordan", "Approve four payments of $21.40 at Afterpay.", "Back at the store: the order is confirmed.", "mobile", "Checkout payment", "bnpl-redirect", ["payment", "order", "reward", "cart"], [("payment", "pending", "authorized"), ("order", N, "placed"), ("reward", "applied", "redeemed"), ("cart", "active", "converted")],
      note="The action happens on Afterpay's pages, which are not our screens. The screen named here is our holding page."),
    S("system", "Send the confirmation email.", "It shows the code, the reward, and points earned (pending).", "email", "Email", "order-confirmed", ["order", "reward"], [("reward", N, "pending")],
      note="Two rewards: the one just spent and a new one being earned. The transition cannot say which.")
  ],
  "extensions": [
    X("1a", 1, "The code has expired.", [
      S("jordan", "Tap Apply.", "\"SAVE20 ended on 6 December.\"", "mobile", "Cart", "promo-rejected")], R(2), "screen:Cart:promo-rejected"),
    X("1b", 1, "The code is good, but every line is a sale item.", [
      S("jordan", "Tap Apply.", "\"SAVE20 doesn't apply to anything in your bag.\"", "mobile", "Cart", "promo-rejected")], R(2)),
    X("1c", 1, "A code is already on the bag.", [
      S("jordan", "Tap Apply.", "\"One code per order. We kept the better one: SAVE20.\"", "mobile", "Cart", "promo-applied")], R(2)),
    X("1d", 1, "The code is one per customer and Jordan used it last week.", [
      S("jordan", "Tap Apply.", "\"You've already used SAVE20.\"", "mobile", "Cart", "promo-rejected")], R(2)),
    X("2a", 2, "The session timed out since Jordan filled the bag.", [
      S("jordan", "Tap Checkout.", "Sign in again; the bag and the code are kept.", "mobile", "Sign in", "prompt")], R(2), "condition:session-expired"),
    X("3a", 3, "The reward expired yesterday.", [
      S("jordan", "Continue to payment.", "The reward is greyed: \"Expired 9 December\".", "mobile", "Checkout payment", "card-form", ["reward"], [("reward", "available", "expired")])], R(4), "object:reward:expired"),
    X("3b", 3, "The reward is worth more than what is left to pay.", [
      S("jordan", "Apply the reward.", "\"$15 reward applied to a $9.60 total. The rest is not kept.\"", "mobile", "Checkout payment", "reward-applied", ["reward"], [("reward", "available", "applied")])], OK("Order placed with nothing to pay; no payment step.")),
    X("4a", 4, "The total is under Afterpay's $35 minimum.", [
      S("jordan", "Look for Afterpay.", "The option is greyed: \"Available on orders over $35\".", "mobile", "Checkout payment", "reward-applied")],
      FAIL("Not placed this way. Jordan pays by card: uc-checkout-01 from step 4."), note="Wanted: rejoin a step of another use case."),
    X("4b", 4, "Jordan pays with Apple Pay instead.", [
      S("jordan", "Tap the Apple Pay button and confirm with Face ID.", "The wallet sheet shows the total; the wallet's address replaces the saved one and tax is worked out again.", "mobile", "Checkout payment", "wallet-sheet", ["payment"], [("payment", N, "pending"), ("payment", "pending", "authorized")])], R(6),
      note="An alternative way to do step 4 and 5, not something going wrong. It skips step 5's transitions (order placed, reward redeemed, cart converted), so they had to be left out or repeated here."),
    X("4b.1a", "4b.1", "The wallet's address is in a state the store cannot ship to.", [
      S("jordan", "Confirm with Face ID.", "The sheet says \"Shipping address not supported\".", "mobile", "Checkout payment", "wallet-sheet")], R(4)),
    X("4c", 4, "The sale ended at midnight while Jordan was in checkout.", [
      S("jordan", "Tap Place order.", "\"Prices in your bag have changed.\" Back at the bag with the new total.", "mobile", "Cart", "has-price-change", ["line"], [("line", "in-bag", "price-changed")])], R(2), "condition:sale-boundary"),
    X("5a", 5, "Afterpay declines.", [
      S("jordan", "Try to approve at Afterpay.", "Back at the store: \"Afterpay couldn't approve this order. Choose another way to pay.\" The reward is still applied.", "mobile", "Checkout payment", "bnpl-declined", ["payment"], [("payment", "pending", "declined")])], R(4), "screen:Checkout payment:bnpl-declined"),
    X("5b", 5, "Jordan closes the Afterpay tab.", [
      S("system", "Ten minutes pass with no answer from Afterpay.", "The stock hold and the reward are released.", N, objs=["reward", "payment"], tr=[("reward", "applied", "available")])], FAIL("No order. The payment stays pending at our end until Afterpay's session expires."),
      note="A transition caused by a timer. Written as a system step with no surface so it is not 'uncaused'."),
    X("5c", 5, "Afterpay approves, but the redirect back never loads.", [
      S("system", "Afterpay's server-to-server notice arrives; the order is created.", "Jordan's tab still shows Afterpay's spinner; the bag in another tab is empty; the email arrives.", "email", "Email", "order-confirmed", ["payment", "order", "reward", "cart"], [("payment", "pending", "authorized"), ("order", N, "placed"), ("reward", "applied", "redeemed"), ("cart", "active", "converted")])], OK("Order placed, but Jordan may not know."), "condition:slow-network"),
    X("5c.1a", "5c.1", "Jordan thinks it failed and pays again by card.", [
      S("jordan", "Fill the bag again and check out by card.", "A second order is placed.", "mobile", "Order confirmation", "placed", ["order"], [("order", N, "placed")])], FAIL("Two orders. Jordan cancels one: uc-orders-02."))
  ],
  "decisions": {"object:payment:declined": H("5a")}
})

ucs.append({
  "id": "uc-pickup-01", "title": "Buy online and pick up in store today", "goal": "get-it", "personas": ["jordan", "dee"], "group": "pickup",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Jordan needs a white shirt for tonight.", "outcome": "Jordan leaves the store with the shirt; the card is charged once the order is handed over.",
  "frequency": {"cadence": "monthly", "by": "claude", "confirmed": False},
  "start": {"seed": "member-empty-bag"},
  "steps": [
    S("jordan", "On the product page, tap Pick up in store and choose Bay Street.", "\"In stock at Bay Street. Ready in 2 hours.\"", "mobile", "Product page", "sizes", ["variant"]),
    S("jordan", "Add to bag and check out with the saved card.", "\"Order placed. We'll email you when it's ready.\"", "mobile", "Checkout shipping", "pickup-store-chooser", ["cart", "line", "payment", "order"], [("line", N, "in-bag"), ("cart", "empty", "active"), ("payment", N, "pending"), ("payment", "pending", "authorized"), ("order", N, "placed"), ("cart", "active", "converted")],
      note="This one step is all of uc-checkout-01. There is no way to include a use case."),
    S("dee", "Open the pick queue, take the order, find the shirt on the floor and scan it.", "\"All items found.\" The order moves to Ready; a shelf label prints.", "handheld", "Associate pickup queue", "queue", ["order", "payment", "variant"], [("order", "placed", "processing"), ("order", "processing", "ready-for-pickup"), ("payment", "authorized", "captured")]),
    S("system", "Send the Ready for pick-up email.", "It has a QR code and the last day to collect.", "email", "Email", "ready-for-pickup", ["order"]),
    S("jordan", "At the store, show the QR code.", "", "email", "Email", "ready-for-pickup"),
    S("dee", "Scan the code, check ID, hand over the bag.", "\"Picked up.\" A receipt email goes to Jordan.", "handheld", "Associate order lookup", "found", ["order"], [("order", "ready-for-pickup", "picked-up")])
  ],
  "extensions": [
    X("1a", 1, "Bay Street does not have the size.", [
      S("jordan", "Tap Pick up in store.", "\"Not available at Bay Street.\" Two other stores have it, 5 and 9 miles away.", "mobile", "Product page", "pickup-unavailable", ["variant"]),
      S("jordan", "Choose the store 5 miles away.", "\"Ready in 2 hours.\"", "mobile", "Product page", "sizes")], R(2), "screen:Product page:pickup-unavailable"),
    X("1b", 1, "It is 8:40 pm and the store closes at 9.", [
      S("jordan", "Tap Pick up in store.", "\"Ready tomorrow by 11 am.\"", "mobile", "Product page", "sizes")], R(2), "condition:store-closed"),
    X("2a", 2, "The bag also holds an item that cannot be picked up.", [
      S("jordan", "Check out.", "\"1 item will be shipped, 1 picked up.\" Two delivery sections, one payment.", "mobile", "Checkout shipping", "pickup-store-chooser", ["order"], [("order", N, "placed")])], R(3),
      note="One order now has a pick-up part and a shipped part, each with its own state. The order object has one state."),
    X("3a", 3, "The shirt is not on the shelf.", [
      S("dee", "Search, then tap Can't find on the item.", "The order has no items left: it is cancelled and Jordan is emailed.", "handheld", "Associate pickup queue", "item-not-found", ["order", "payment", "reward"], [("order", "placed", "processing"), ("order", "processing", "cancelled"), ("payment", "authorized", "voided")]),
      S("system", "Send the cancellation email.", "\"We couldn't find your item. You have not been charged.\"", "email", "Email", "order-cancelled", ["order"])], FAIL("No shirt for tonight."), "screen:Associate pickup queue:item-not-found"),
    X("3a.1a", "3a.1", "The order has two items and only one is missing.", [
      S("dee", "Tap Can't find on one item, scan the other.", "The order is ready with one item; the card is charged for one.", "handheld", "Associate pickup queue", "item-not-found", ["order", "payment"], [("order", "placed", "processing"), ("order", "processing", "partially-cancelled"), ("payment", "authorized", "partially-captured")])], R(4),
      note="After this the order is both partially-cancelled and ready-for-pickup. Step 6's transition from ready-for-pickup no longer matches."),
    X("3b", 3, "Nobody picks the order within 2 hours.", [
      S("system", "The 2-hour promise passes.", "The order turns red in the queue; Jordan gets nothing.", "handheld", "Associate pickup queue", "queue")], R(3), note="A deadline. No candidate asks for it."),
    X("5a", 5, "Jordan arrives before the Ready email.", [
      S("jordan", "At the store, give a name.", "", N),
      S("dee", "Look the order up by name.", "\"Not ready yet: being picked.\"", "handheld", "Associate order lookup", "not-ready", ["order"])], R(3), "screen:Associate order lookup:not-ready"),
    X("5b", 5, "Jordan never comes.", [
      S("system", "Day 5: send a reminder.", "\"Collect by Friday or we'll cancel and refund.\"", "email", "Email", "pickup-reminder", ["order"]),
      S("system", "Day 7: the order expires.", "It leaves the shelf list; a refund is sent; the reward comes back.", N, objs=["order", "payment", "reward"], tr=[("order", "ready-for-pickup", "pickup-expired"), ("order", "pickup-expired", "cancelled"), ("payment", "captured", "refunded"), ("reward", "redeemed", "reinstated")])], FAIL("Refunded after 7 days."), "object:order:pickup-expired"),
    X("6a", 6, "Jordan's partner comes instead.", [
      S("dee", "Scan the code and ask for ID.", "The name does not match and no other person was named on the order.", "handheld", "Associate order lookup", "id-mismatch", ["order"])], FAIL("Not handed over. Jordan can add a pick-up person from the email."), "screen:Associate order lookup:id-mismatch"),
    X("6b", 6, "The code was already used.", [
      S("dee", "Scan the code.", "\"Picked up today at 14:02 by J. Rivera.\"", "handheld", "Associate order lookup", "already-picked-up", ["order"])], FAIL("Nothing to hand over."), "object:order:picked-up"),
    X("6c", 6, "The handheld has no connection.", [
      S("dee", "Scan the code.", "\"Can't reach the server.\" Dee checks the shelf label against Jordan's email and hands over; the scan is done later.", "handheld", "Associate order lookup", "not-found")], OK("Handed over; recorded late."), "condition:offline"),
    X("6d", 6, "Jordan tries the shirt on and it is too small.", [
      S("dee", "Hand over the bag.", "Picked up. Jordan asks to swap it.", "handheld", "Associate order lookup", "found", ["order"], [("order", "ready-for-pickup", "picked-up")])], OK("Continues in uc-returns-02."))
  ],
  "decisions": {"screen:Associate order lookup:already-picked-up": H("6b"), "object:order:cancelled": H("3a"), "object:order:partially-cancelled": H("3a.1a")}
})

ucs.append({
  "id": "uc-orders-01", "title": "Track an order that ships in two parcels", "goal": "get-it", "personas": ["maya"], "group": "orders",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Maya ordered three things; they come from two warehouses.", "outcome": "Both parcels arrive and Maya always knows where each one is.",
  "frequency": {"cadence": "monthly", "by": "claude", "confirmed": False},
  "start": {"seed": "order-3-lines-processing", "note": "Needs an order in state processing, placed by uc-checkout-01."},
  "steps": [
    S("system", "The first warehouse ships two items.", "\"Part of your order is on its way\" email.", "email", "Email", "shipped", ["order", "shipment", "payment"], [("order", "processing", "partially-shipped"), ("shipment", N, "label-created"), ("payment", "authorized", "partially-captured")]),
    S("system", "The carrier scans the parcel.", "", N, objs=["shipment"], tr=[("shipment", "label-created", "in-transit")]),
    S("maya", "Tap Track in the email.", "Order status: parcel 1 in transit with a date; 1 item \"getting ready\".", "email", "Email", "shipped", ["order", "shipment"]),
    S("system", "The second warehouse ships the last item.", "A second \"on its way\" email.", "email", "Email", "shipped", ["order", "shipment", "payment"], [("order", "partially-shipped", "shipped"), ("shipment", N, "label-created"), ("payment", "partially-captured", "captured")]),
    S("system", "Parcel 1 is delivered.", "\"Delivered\" email with a photo.", "email", "Email", "delivered", ["shipment"], [("shipment", "in-transit", "out-for-delivery"), ("shipment", "out-for-delivery", "delivered")]),
    S("system", "Parcel 2 is delivered two days later.", "A second \"Delivered\" email.", "email", "Email", "delivered", ["order", "shipment"], [("shipment", "label-created", "in-transit"), ("shipment", "in-transit", "out-for-delivery"), ("shipment", "out-for-delivery", "delivered"), ("order", "shipped", "delivered")]),
    S("maya", "Open the order page.", "Both parcels Delivered; Start a return is offered.", "mobile", "Order status", "delivered", ["order"])
  ],
  "extensions": [
    X("2a", 2, "The carrier has not scanned the parcel after 48 hours.", [
      S("maya", "Tap Track in the email.", "\"Label created. Waiting for the carrier.\" The promised date has passed.", "mobile", "Order status", "delayed", ["shipment"])], R(4), "condition:carrier-silent"),
    X("3a", 3, "Maya lost the email and looks the order up.", [
      S("maya", "Open Track order, type the order number and email.", "The order page.", "mobile", "Order lookup", "form", ["order"])], R(4)),
    X("3a.1a", "3a.1", "The number or the email does not match.", [
      S("maya", "Tap Find.", "\"We can't find that order.\"", "mobile", "Order lookup", "not-found")], R("3a.1"), "screen:Order lookup:not-found"),
    X("3b", 3, "Jordan is signed in.", [
      S("jordan", "Open Orders in the account.", "The order is at the top of the list.", "mobile", "Order status", "partially-shipped", ["order"])], R(4), "persona:jordan"),
    X("4a", 4, "The last item ran out at the second warehouse.", [
      S("system", "The warehouse cancels the line.", "\"We couldn't send 1 item. You were not charged for it.\"", "email", "Email", "order-cancelled", ["order", "payment"], [("order", "partially-shipped", "partially-cancelled"), ("payment", "partially-captured", "captured")])], R(5),
      note="The order is now partly shipped and partly cancelled. One state field cannot hold both, and step 6's shipped → delivered no longer applies. The email state 'order-cancelled' is wrong for one line."),
    X("5a", 5, "The carrier reports a problem with the address.", [
      S("system", "The carrier flags an exception.", "Order status: \"Delivery problem. Contact the carrier.\"", "mobile", "Order status", "delayed", ["shipment"], [("shipment", "in-transit", "exception")]),
      S("maya", "Call the carrier and correct the address.", "The parcel is moving again.", "mobile", "Order status", "partially-shipped", ["shipment"], [("shipment", "exception", "in-transit")])], R(5), "object:shipment:exception"),
    X("5a.2a", "5a.2", "She does not call within 5 days.", [
      S("system", "The carrier sends the parcel back.", "A refund for those items.", "email", "Email", "refund-issued", ["shipment", "payment"], [("shipment", "exception", "returned-to-sender"), ("payment", "captured", "partially-refunded")])], FAIL("Two items refunded."), "object:shipment:returned-to-sender"),
    X("5b", 5, "The carrier says Delivered, but nothing is there.", [
      S("maya", "Open the order page and tap I didn't get it.", "\"Parcels sometimes show delivered a day early. If it's not there by Thursday, we'll replace or refund.\"", "mobile", "Order status", "delivered", ["shipment"])], FAIL("Waiting; ends in customer service, outside the site."),
      note="The carrier's record and the truth disagree. The object has one state: the carrier's."),
    X("5c", 5, "No scan for 7 days.", [
      S("system", "The parcel is marked lost.", "\"We're sorry. We've sent the items again.\" A new parcel.", "email", "Email", "shipped", ["shipment"], [("shipment", "in-transit", "lost"), ("shipment", N, "label-created")])], R(5), "object:shipment:lost"),
    X("7a", 7, "Something does not fit.", [
      S("maya", "Tap Start a return.", "The returns page.", "mobile", "Order status", "delivered")], OK("Continues in uc-returns-01."))
  ],
  "decisions": {"screen:Order status:delayed": H("2a"), "screen:Order status:partially-shipped": H("3b")}
})

ucs.append({
  "id": "uc-orders-02", "title": "Cancel an order just after placing it", "goal": "get-it", "personas": ["jordan"], "group": "orders",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Jordan sees the wrong size on the confirmation page.", "outcome": "The order is cancelled, the card is not charged, the reward is back.",
  "frequency": {"cadence": "rarely", "by": "claude", "confirmed": False},
  "start": {"seed": "order-placed-2-min-ago"},
  "steps": [
    S("jordan", "Open the order and tap Cancel order.", "\"Cancel this order? Your reward will be returned.\"", "mobile", "Order status", "processing", ["order"]),
    S("jordan", "Confirm.", "\"Order cancelled. You have not been charged.\"", "mobile", "Order status", "processing", ["order", "payment", "reward"], [("order", "placed", "cancelled"), ("payment", "authorized", "voided"), ("reward", "redeemed", "reinstated")]),
    S("system", "Send the cancellation email.", "", "email", "Email", "order-cancelled", ["order"])
  ],
  "extensions": [
    X("1a", 1, "The order went to the warehouse 30 minutes after it was placed.", [
      S("jordan", "Open the order.", "No Cancel button: \"It's too late to cancel. You can return it when it arrives.\"", "mobile", "Order status", "processing", ["order"], [("order", "placed", "processing")])], FAIL("Not cancelled. Continues, days later, in uc-returns-01."), "object:order:processing",
      note="Screen state 'processing' is shown for both order states placed and processing; the difference is one button."),
    X("1b", 1, "Jordan wants a different size, not a cancellation.", [
      S("jordan", "Look for Edit.", "There is none. Help says: cancel and order again.", "mobile", "Order status", "processing")], FAIL("Jordan cancels and re-orders; the promo may no longer apply.")),
    X("2a", 2, "The warehouse had already started.", [
      S("jordan", "Confirm.", "\"We've asked the warehouse to stop it. We'll email you.\"", "mobile", "Order status", "processing", ["order"]),
      S("system", "The warehouse answers: too late.", "\"We couldn't cancel your order. It's on its way.\"", "email", "Email", "shipped", ["order"], [("order", "placed", "processing"), ("order", "processing", "shipped")])], FAIL("Not cancelled, and told so an hour later.")),
    X("2b", 2, "The order was paid with Afterpay.", [
      S("jordan", "Confirm.", "\"Cancelled. Afterpay will update your plan within a day.\" Afterpay's app still shows a payment due.", "mobile", "Order status", "cancelled", ["order", "payment"], [("order", "placed", "cancelled"), ("payment", "authorized", "voided")])], OK("Cancelled; the two systems disagree for a day.")),
    X("2c", 2, "One parcel has already shipped.", [
      S("jordan", "Confirm.", "\"We cancelled 1 item. 2 items are already on their way.\"", "mobile", "Order status", "partially-shipped", ["order", "payment"], [("order", "partially-shipped", "partially-cancelled")])], OK("Partly cancelled."), "object:order:partially-shipped"),
    X("1c", 1, "Maya has no account.", [
      S("maya", "Open the tracking link in her email.", "The order page, with the same Cancel button.", "email", "Email", "order-confirmed", ["order"])], R(2), "persona:maya")
  ],
  "decisions": {"object:order:partially-cancelled": H("2c"), "object:order:cancelled": NA("It is the main scenario's result.", "claude"), "object:reward:reinstated": RULE("r-reward-back")}
})

ucs.append({
  "id": "uc-returns-01", "title": "Return part of an order by mail", "goal": "send-back", "personas": ["maya"], "group": "returns",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Two of the three things Maya ordered don't fit.", "outcome": "The two items are back and the money is back on her card, less nothing.",
  "frequency": {"cadence": "rarely", "by": "claude", "confirmed": False},
  "start": {"seed": "order-delivered-5-days-ago", "note": "Needs an order in state delivered (uc-orders-01)."},
  "steps": [
    S("maya", "Open the order from the email and tap Start a return.", "The three items, each with a tick box.", "mobile", "Order status", "delivered", ["order"]),
    S("maya", "Tick two items, give a reason for each, choose Mail it back.", "A prepaid label and a QR code for the drop-off point. \"Estimated refund $61.20.\"", "mobile", "Returns", "choose-items", ["return"], [("return", N, "started"), ("return", "started", "label-issued")]),
    S("system", "The carrier scans the parcel at the drop-off point.", "\"Your return is on its way to us.\"", "email", "Email", "return-received", ["return"], [("return", "label-issued", "in-transit")]),
    S("system", "The warehouse receives and checks the items.", "\"We've refunded $61.20 to your Visa ending 4421.\"", "email", "Email", "refund-issued", ["return", "payment"], [("return", "in-transit", "received"), ("return", "received", "refunded"), ("payment", "captured", "partially-refunded")]),
    S("maya", "Open the order page.", "Two items marked Returned, with the refund amount.", "mobile", "Order status", "returned", ["order"])
  ],
  "extensions": [
    X("1a", 1, "One of the items is final sale.", [
      S("maya", "Tap Start a return.", "That item has no tick box: \"Final sale: can't be returned.\"", "mobile", "Returns", "not-eligible")], R(2), "screen:Returns:not-eligible"),
    X("1b", 1, "The order was delivered more than 30 days ago.", [
      S("maya", "Open the order.", "No Start a return button: \"The return window closed on 2 December.\"", "mobile", "Order status", "delivered")], FAIL("Nothing returned."), note="A deadline measured from a transition (delivered). No candidate asks for it."),
    X("2a", 2, "She wants one item in another size instead.", [
      S("maya", "Choose Exchange and pick a size.", "\"We'll send the new size when your return is scanned. Nothing to pay.\"", "mobile", "Returns", "exchange-size-picker", ["return", "order"], [("return", N, "started"), ("return", "started", "label-issued")])], R(3), "screen:Returns:exchange-size-picker"),
    X("2a.1a", "2a.1", "The size she wants is out of stock.", [
      S("maya", "Pick a size.", "Every other size is struck through: \"Return for a refund instead.\"", "mobile", "Returns", "exchange-out-of-stock", ["variant"])], R(2), "screen:Returns:exchange-out-of-stock"),
    X("2b", 2, "The order had \"20% off when you buy 3\" and she returns one.", [
      S("maya", "Tick one item.", "\"Estimated refund $31.96\": the price paid, with a line saying the discount was shared across items.", "mobile", "Returns", "choose-items", ["return"], [("return", N, "started"), ("return", "started", "label-issued")])], R(3)),
    X("3a", 3, "She never posts the parcel.", [
      S("system", "The label expires after 30 days.", "\"Your return label has expired.\"", "email", "Email", "return-received", ["return"], [("return", "label-issued", "expired")])], FAIL("Nothing returned."), "object:return:expired"),
    X("4a", 4, "The warehouse finds an item worn.", [
      S("system", "The check fails for one item.", "\"We can't accept 1 item and are sending it back to you. Refund for the other: $29.24.\"", "email", "Email", "refund-issued", ["return", "payment"], [("return", "in-transit", "received"), ("return", "received", "rejected"), ("payment", "captured", "partially-refunded")])], FAIL("One item refunded, one sent back."), "object:return:rejected",
      note="The return is rejected for one item and refunded for the other. One state."),
    X("4b", 4, "The order was paid with a reward and Afterpay.", [
      S("system", "The warehouse accepts the items.", "\"Your $15 reward is back in your account. Afterpay has reduced your remaining payments.\"", "email", "Email", "refund-issued", ["return", "payment", "reward"], [("return", "in-transit", "received"), ("return", "received", "refunded"), ("payment", "captured", "partially-refunded"), ("reward", "redeemed", "reinstated")])], R(5)),
    X("4c", 4, "The card the refund goes to has been closed.", [
      S("system", "The processor rejects the refund.", "\"We couldn't refund your card. We've sent a gift card for $61.20.\"", "email", "Email", "refund-issued", ["return", "payment"], [("return", "in-transit", "received"), ("return", "received", "refunded")])], OK("Refunded as a gift card."), "condition:processor-down")
  ],
  "decisions": {}
})

ucs.append({
  "id": "uc-returns-02", "title": "Swap a size in store for an online order", "goal": "serve-store", "personas": ["dee", "jordan"], "group": "returns",
  "status": "wanted", "origin": "public knowledge",
  "trigger": "Jordan walks up to the till with a shirt bought online and a queue behind.", "outcome": "Jordan leaves with the right size in under two minutes; stock and the order are right.",
  "frequency": {"cadence": "daily", "by": "claude", "confirmed": False},
  "start": {"seed": "order-picked-up", "note": "Needs an order in state picked-up or delivered."},
  "steps": [
    S("jordan", "Show the order email at the till.", "", "email", "Email", "order-confirmed"),
    S("dee", "Scan the barcode in the email.", "The order's items, each marked returnable or not.", "handheld", "Associate return", "scan", ["order"]),
    S("dee", "Scan the shirt's tag, choose Exchange, scan the new size from the floor.", "\"Even exchange. Nothing to pay.\"", "handheld", "Associate return", "scan", ["return", "variant"], [("return", N, "started")]),
    S("dee", "Confirm.", "Done; the old shirt goes back into store stock and a receipt is emailed.", "handheld", "Associate return", "exchange", ["return", "variant"], [("return", "started", "exchanged")]),
    S("system", "Send the exchange receipt.", "", "email", "Email", "exchange-receipt", ["order"])
  ],
  "extensions": [
    X("2a", 2, "Jordan has no email to show (it was a gift).", [
      S("dee", "Search by phone number, then by the card used.", "No order found: \"Return without receipt: store credit at the lowest recent price.\"", "handheld", "Associate return", "no-receipt")], R(3), "screen:Associate return:no-receipt"),
    X("3a", 3, "The store does not have the new size.", [
      S("dee", "Choose Exchange, then Ship to customer.", "A new online order at no charge, sent to Jordan's saved address.", "handheld", "Associate return", "ship-to-home", ["return", "order", "variant"], [("return", N, "started"), ("order", N, "placed")])], R(4), "screen:Associate return:ship-to-home"),
    X("3b", 3, "Jordan picks a different, dearer shirt.", [
      S("dee", "Scan the other shirt.", "\"$12.40 to pay.\" The card reader lights up.", "handheld", "Associate return", "pay-difference", ["return", "payment"], [("return", N, "started")]),
      S("jordan", "Tap a card on the reader.", "Approved.", "handheld", "Associate return", "pay-difference", ["payment"], [("payment", N, "pending"), ("payment", "pending", "authorized"), ("payment", "authorized", "captured")])], R(4), "screen:Associate return:pay-difference"),
    X("3b.2a", "3b.2", "The card is declined.", [
      S("jordan", "Tap a card.", "Declined.", "handheld", "Associate return", "pay-difference", ["payment"], [("payment", N, "pending"), ("payment", "pending", "declined")])], R("3b.2"), "object:payment:declined"),
    X("3c", 3, "The order is past the 30-day window.", [
      S("dee", "Scan the tag.", "\"Outside the return window. Keyholder override needed.\"", "handheld", "Associate return", "outside-window"),
      S("dee", "Enter the keyholder PIN.", "The exchange carries on.", "handheld", "Associate return", "scan")], R(3), "screen:Associate return:outside-window",
      note="Dee acts in a second role here. Nothing on the step says which role."),
    X("3d", 3, "Jordan wants the money back, not another size.", [
      S("dee", "Choose Refund.", "\"$34.95 back to Visa 4421.\"", "handheld", "Associate return", "scan", ["return", "payment"], [("return", N, "started"), ("return", "started", "refunded"), ("payment", "captured", "partially-refunded")])], OK("Refunded at the till.")),
    X("3d.1a", "3d.1", "The order was paid with Afterpay.", [
      S("dee", "Choose Refund.", "\"Refund goes to Afterpay. It can take up to 10 days to show.\"", "handheld", "Associate return", "scan", ["return", "payment"], [("return", N, "started"), ("return", "started", "refunded"), ("payment", "captured", "partially-refunded")])], OK("Refunded through Afterpay.")),
    X("4a", 4, "The handheld loses its connection at Confirm.", [
      S("dee", "Confirm.", "A spinner, then \"Couldn't save. Try again.\" Dee cannot tell whether the exchange was recorded.", "handheld", "Associate return", "exchange")], FAIL("Unknown. Dee re-scans, and may create a second exchange."), "condition:offline")
  ],
  "decisions": {"object:order:placed": H("3a")}
})

write("gap", project, ucs)
