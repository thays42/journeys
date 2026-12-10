from up_lib import *
import sys
P, U = load("gap")
N = None
stats = basic(P, U)

# ---------- project ----------
P["personas"]["maya"]["roles"] = []
P["personas"]["jordan"]["roles"] = ["member", "cardholder"]
P["personas"]["dee"]["roles"] = ["associate", "keyholder"]
P["actors"] = {
  "processor": {"label": "Card processor and the shopper's bank", "kind": "external"},
  "afterpay": {"label": "Afterpay (pay in 4)", "kind": "external"},
  "carrier": {"label": "Parcel carrier", "kind": "external"},
  "warehouse": {"label": "Warehouse system", "kind": "external"},
  "clock": {"label": "Clock (deadlines and holds)", "kind": "timer"}
}
P["screens"]["Afterpay"] = {"surface": "mobile", "external": True, "states": {"approve": {"label": "Approve the plan", "default": True}}}
P["screens"]["Bank app"] = {"surface": "mobile", "external": True, "states": {"approve": {"label": "Approve the payment", "default": True}}}
bind(P, "Product page", size_out_of_stock="object:variant:out-of-stock", low_stock="object:variant:low-stock")
bind(P, "Cart", empty="object:cart:empty", has_unavailable="object:line:unavailable", has_price_change="object:line:price-changed", merged_notice="object:cart:merged")
bind(P, "Checkout payment", card_declined="object:payment:declined", bnpl_declined="object:payment:declined", timed_out="condition:processor-down", reward_applied="object:reward:applied")
P["screens"]["Checkout payment"]["states"]["3ds-challenge"]["when"] = "object:payment:challenge"
P["screens"]["Checkout payment"]["states"]["processing"]["when"] = "object:payment:pending"
bind(P, "Order confirmation", pending_review="object:order:in-review")
bind(P, "Order status", partially_shipped="object:order:partially-shipped", shipped="object:order:shipped", delivered="object:order:delivered",
     ready_for_pickup="object:order:ready-for-pickup", cancelled="object:order:cancelled", returned="object:return:refunded")
bind(P, "Returns", label_ready="object:return:label-issued")
bind(P, "Email", shipped="object:order:shipped", delivered="object:shipment:delivered", ready_for_pickup="object:order:ready-for-pickup",
     order_cancelled="object:order:cancelled", back_in_stock="object:variant:in-stock", return_received="object:return:in-transit",
     refund_issued="object:return:refunded", exchange_receipt="object:return:exchanged")
bind(P, "Associate order lookup", not_ready="object:order:processing", already_picked_up="object:order:picked-up")

cause(P, "variant", "external", ("in-stock", "low-stock"), ("low-stock", "out-of-stock"), ("out-of-stock", "in-stock"), ("in-stock", "discontinued"), ("out-of-stock", "discontinued"))
cause(P, "cart", "timer", ("active", "abandoned"))
cause(P, "line", "external", ("in-bag", "unavailable"), ("in-bag", "price-changed"), ("in-bag", "quantity-reduced"))
cause(P, "order", "timer", ("placed", "processing"), ("ready-for-pickup", "pickup-expired"))
cause(P, "order", "external", ("processing", "partially-shipped"), ("processing", "shipped"), ("partially-shipped", "shipped"), ("shipped", "delivered"), ("partially-shipped", "partially-cancelled"))
cause(P, "shipment", "external", (N, "label-created"), ("label-created", "in-transit"), ("in-transit", "out-for-delivery"), ("out-for-delivery", "delivered"), ("in-transit", "exception"), ("exception", "in-transit"), ("exception", "returned-to-sender"))
cause(P, "shipment", "timer", ("in-transit", "lost"))
cause(P, "payment", "external", ("pending", "authorized"), ("pending", "declined"), ("pending", "challenge"), ("challenge", "authorized"))
cause(P, "payment", "timer", ("challenge", "declined"))
cause(P, "reward", "timer", ("pending", "available"), ("available", "expired"), ("reinstated", "expired"))
cause(P, "return", "external", ("label-issued", "in-transit"), ("in-transit", "received"))
cause(P, "return", "timer", ("label-issued", "expired"))

C = P["conditions"]
C["signed-out"] = {"label": "Not signed in", "concerns": ["screen:Sign in", "object:cart", "object:reward", "screen:Order status"]}
C["processor-down"]["concerns"] = ["actor:processor", "object:payment"]
C["sale-boundary"]["concerns"] = ["object:line", "object:cart", "screen:Product page"]
C["store-closed"] = {"label": "The store is closed", "concerns": ["group:pickup", "screen:Associate pickup queue", "screen:Associate order lookup", "screen:Associate return"]}
C["carrier-silent"]["concerns"] = ["actor:carrier", "object:shipment"]
P["rules"]["r-offline-web"]["appliesTo"] = {"surfaces": ["mobile", "desk"]}
P["rules"]["r-staff-only"] = {"text": "The handheld signs in associates only. A shopper never reaches a handheld step.", "decides": "permission:*", "appliesTo": {"surfaces": ["handheld"]}}

# ---------- use cases ----------
u = U["uc-shop-01"]
start(u, {"variant": "in-stock", "cart": "empty", "line": N}, ["signed-out"])
P_(u, 4, ends=E("Product page", "sizes"))
cont(u, "4b", "uc-shop-02")
ext(u, "4c")["end"] = {"rejoin": "4b.2"}
ext(u, "4c")["note"] = "Rejoins a step of another extension, which revision 2 allows ('any step id')."

u = U["uc-shop-02"]
start(u, {"variant": "out-of-stock", "cart": "empty", "line": N}, ["signed-out"])
u["start"]["note"] = "Needs a back-in-stock alert set by uc-shop-01 extension 4b. The alert is not an object, so start.objects cannot name it."
P_(u, 1, actor="warehouse", viewer="maya")
P_(u, 2, ends=E("Product page", "sizes"))

u = U["uc-bag-01"]
start(u, {"cart": "active", "line": "in-bag"})
P_(u, 1, ends=E("Cart", "merged-notice"))
P_(u, 3, ends=E("Cart", "filled"))

u = U["uc-checkout-01"]
start(u, {"cart": "active", "line": "in-bag", "payment": N, "order": N}, ["signed-out"])
P_(u, 5, actor="processor", viewer="maya", ends=E("Order confirmation", "placed"))
P_(u, 6, viewer="maya")
ext(u, "3a")["at"] = "1-4"
ext(u, "3a")["note"] = "Can happen at any step from 1 to 4."
addc(u, "4a", "external:5"); addc(u, "4b", "external:5"); addc(u, "4c", "external:5")
P_(u, "4b.2", screen="Bank app", state=DEL, ends=E("Checkout payment", "processing"))
P_(u, "4b.2a.1", actor="clock", viewer="maya")
ext(u, "4c.1a")["mode"] = "after"
P_(u, "4c.1a.1", actor="processor", viewer="maya")
P_(u, "5a.1", viewer="maya"); P_(u, "5a.2", viewer="maya"); P_(u, "5a.2a.1", viewer="maya")
ext(u, "4b.2a").pop("note", None)

u = U["uc-checkout-02"]
start(u, {"cart": "active", "line": "in-bag", "reward": "available", "payment": N, "order": N})
P_(u, 3, requires="member")
P_(u, 4, ends=E("Checkout payment", "bnpl-redirect"))
P_(u, 5, screen="Afterpay", state=DEL, ends=E("Order confirmation", "placed"), note="The action happens on Afterpay's page, an external screen.")
P_(u, 6, viewer="jordan")
cont(u, "4a", "uc-checkout-01")
ext(u, "4a")["note"] += " Wanted: continue at step 4 of that use case; `continues` names a use case only."
ext(u, "4c")["at"] = "2-4"
P_(u, "5b.1", actor="clock")
P_(u, "5c.1", actor="afterpay", viewer="jordan")
ext(u, "5c.1a")["mode"] = "after"
cont(u, "5c.1a", "uc-orders-02")

u = U["uc-pickup-01"]
start(u, {"variant": "in-stock", "cart": "empty", "line": N, "payment": N, "order": N})
s = P_(u, 2, include="uc-checkout-01", objects=DEL, transitions=DEL,
       note="Stands for uc-checkout-01. That use case's main scenario is a guest paying by card and shipping home; this is a member with a saved card choosing a store. `include` cannot say so.")
P_(u, 3, requires="associate")
P_(u, 4, viewer="jordan")
P_(u, 6, requires="associate", views=[V("jordan", "email", "Email", "ready-for-pickup")])
addc(u, "3b", "silent:3"); P_(u, "3b.1", actor="clock", viewer="dee")
addc(u, "5b", "silent:5"); P_(u, "5b.1", viewer="jordan"); P_(u, "5b.2", actor="clock")
P_(u, "3a.2", viewer="jordan")
cont(u, "6d", "uc-returns-02")

u = U["uc-orders-01"]
start(u, {"order": "processing", "payment": "authorized", "shipment": N}, ["signed-out"])
u["start"].pop("note", None)
P_(u, 1, actor="warehouse", viewer="maya")
P_(u, 2, actor="carrier")
P_(u, 3, ends=E("Order status", "partially-shipped"))
P_(u, 4, actor="warehouse", viewer="maya")
P_(u, 5, actor="carrier", viewer="maya")
P_(u, 6, actor="carrier", viewer="maya")
addc(u, "2a", "external:2")
P_(u, "4a.1", actor="warehouse", viewer="maya"); addc(u, "4a", "external:4")
P_(u, "5a.1", actor="carrier", viewer="maya"); addc(u, "5a", "external:5")
P_(u, "5a.2a.1", actor="carrier", viewer="maya")
addc(u, "5b", "external:5")
P_(u, "5c.1", actor="clock", viewer="maya"); addc(u, "5c", "external:5")
cont(u, "7a", "uc-returns-01")

u = U["uc-orders-02"]
start(u, {"order": "placed", "payment": "authorized", "reward": "redeemed"})
P_(u, 2, ends=E("Order status", "cancelled"))
P_(u, 3, viewer="jordan")
cont(u, "1a", "uc-returns-01")
P_(u, "2a.2", actor="warehouse", viewer="jordan")

u = U["uc-returns-01"]
start(u, {"order": "delivered", "payment": "captured", "return": N}, ["signed-out"])
u["start"].pop("note", None)
P_(u, 2, ends=E("Returns", "label-ready"))
P_(u, 3, actor="carrier", viewer="maya")
P_(u, 4, actor="warehouse", viewer="maya")
P_(u, "3a.1", actor="clock", viewer="maya")
P_(u, "4a.1", actor="warehouse", viewer="maya"); addc(u, "4a", "external:4")
P_(u, "4b.1", actor="warehouse", viewer="maya")
P_(u, "4c.1", actor="processor", viewer="maya")

u = U["uc-returns-02"]
start(u, {"order": "picked-up", "payment": "captured", "return": N, "variant": "in-stock"})
u["start"].pop("note", None)
P_(u, 2, requires="associate", views=[V("jordan", "email", "Email", "order-confirmed")])
P_(u, 3, requires="associate")
P_(u, 4, requires="associate")
P_(u, 5, viewer="jordan")
P_(u, "3c.2", requires="keyholder")
ext(u, "3c")["note"] = "The PIN step requires the keyholder role. `requires` on an extension step makes no candidate."

P_(U["uc-checkout-01"], "3a.1", screen="Checkout shipping", state="address", ends=E("Cart", "filled"))
P_(U["uc-checkout-02"], "4c.1", screen="Checkout payment", state="reward-applied", ends=E("Cart", "has-price-change"))
P_(U["uc-shop-01"], "4a.1", screen="Product page", state="sizes", ends=E("Product page", "size-unselected"))
P_(U["uc-shop-01"], "4b.1", screen="Product page", state="sizes", ends=E("Product page", "size-out-of-stock"))
a1 = auto_ends(P, U)
a2 = auto_ext_first(P, U, skip={("uc-bag-01", "2a"), ("uc-bag-01", "2b"), ("uc-bag-01", "2c"), ("uc-checkout-01", "3a"), ("uc-checkout-02", "4c"), ("uc-shop-01", "4a"), ("uc-shop-01", "4b"), ("uc-bag-01", "1c"), ("uc-orders-02", "1c"), ("uc-orders-01", "3b"), ("uc-shop-02", "2c"), ("uc-bag-01", "3a")})

# ---------- decisions for keys that are new in revision 2 ----------
exec(open("dec_gap.py").read())

rep = finish("gap", P, U)
if "-v" in sys.argv:
    print("\n".join(a1)); print("--"); print("\n".join(a2))
print(stats, {k: len(v) for k, v in rep.items()})
json.dump({"basic": stats, **rep, "auto_ends": a1, "auto_ext": a2}, open("gap-upgrade-report.json", "w"), indent=1)
