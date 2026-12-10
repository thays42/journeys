# Hand triage of every candidate of four use cases. Categories:
#  main  = the state is what the main scenario itself reaches (no decision type fits; written as not-applicable)
#  dup   = same branch as another candidate already handled (written as handled, same extension)
#  else  = real, but belongs to another use case (written as not-applicable)
#  noise = cannot matter here (not-applicable)
#  real  = a real branch nobody had written: left OPEN
import json, collections, sys
B = "/tmp/claude-0/s/790147121819/scratchpad/stress/"
V = {
 ("gap", "uc-checkout-01"): {
  "main": "object:cart:active object:cart:converted object:line:in-bag object:payment:pending object:payment:authorized object:order:placed|screen:Sign in:guest-option|screen:Checkout payment:processing|condition:signed-out",
  "dup": {"screen:Checkout payment:card-declined": "4a", "screen:Checkout payment:3ds-challenge": "4b", "screen:Checkout payment:timed-out": "4c", "screen:Email:order-cancelled": "5a.2a", "screen:Cart:has-unavailable": "4d", "screen:Order confirmation:pending-review": "5a"},
  "dupopen": "screen:Cart:empty|screen:Cart:has-price-change|screen:Cart:merged-notice|condition:sale-boundary",
  "else": {},
  "noise": {"Later in the order's life; not during checkout.": "object:payment:captured object:payment:partially-captured object:payment:partially-refunded object:payment:refunded object:order:processing object:order:partially-shipped object:order:shipped object:order:delivered object:order:ready-for-pickup object:order:picked-up object:order:pickup-expired object:order:partially-cancelled|screen:Email:shipped|screen:Email:delivered|screen:Email:ready-for-pickup|screen:Email:pickup-reminder|screen:Email:back-in-stock|screen:Email:return-received|screen:Email:refund-issued|screen:Email:exchange-receipt",
            "Bag housekeeping; cannot arise between Checkout and Place order.": "object:cart:abandoned object:line:saved-for-later object:line:removed",
            "Another way to pay or receive; a different use case.": "screen:Checkout shipping:pickup-store-chooser|screen:Checkout shipping:pickup-unavailable|screen:Checkout payment:wallet-sheet|screen:Checkout payment:bnpl-redirect|screen:Checkout payment:bnpl-declined|screen:Checkout payment:reward-applied|screen:Cart:promo-applied|screen:Cart:promo-rejected|persona:jordan",
            "A guest never reaches the password lock.": "screen:Sign in:locked",
            "No store and no carrier are involved yet.": "condition:store-closed condition:carrier-silent"},
  "real": "object:cart:empty object:cart:merged object:line:price-changed object:line:quantity-reduced|screen:Sign in:wrong-password|condition:slow-network"},
 ("gap", "uc-pickup-01"): {
  "main": "object:variant:in-stock object:cart:empty object:cart:active object:cart:converted object:line:in-bag object:payment:pending object:payment:authorized object:payment:captured object:order:placed object:order:processing object:order:ready-for-pickup|screen:Checkout shipping:pickup-store-chooser|screen:Email:ready-for-pickup",
  "dup": {"object:variant:out-of-stock": "1a", "object:payment:partially-captured": "3a.1a", "object:payment:refunded": "5b", "object:order:partially-shipped": "2a", "screen:Email:pickup-reminder": "5b", "screen:Email:order-cancelled": "3a"},
  "dupopen": "condition:signed-out",
  "else": {"Handled in uc-checkout-01.": "object:payment:declined object:payment:challenge", "Handled in uc-shop-01.": "screen:Product page:size-unselected|screen:Product page:size-out-of-stock|screen:Product page:low-stock|screen:Product page:all-sold-out"},
  "noise": {"Bag housekeeping; not part of pick-up.": "object:cart:abandoned object:cart:merged object:line:saved-for-later object:line:unavailable object:line:price-changed object:line:quantity-reduced object:line:removed",
            "Shipping and returns; a pick-up order has neither.": "object:payment:partially-refunded object:order:shipped object:order:delivered|screen:Checkout shipping:address-suggested|screen:Checkout shipping:address-invalid|screen:Email:shipped|screen:Email:delivered|screen:Email:back-in-stock|screen:Email:return-received|screen:Email:refund-issued|screen:Email:exchange-receipt|condition:carrier-silent",
            "The reward is only touched when an expired order gives it back.": "object:reward:pending object:reward:available object:reward:applied object:reward:redeemed object:reward:expired",
            "Nothing to branch on.": "screen:Associate pickup queue:empty|condition:slow-network|condition:sale-boundary|persona:jordan|persona:dee"},
  "real": "object:variant:low-stock object:order:in-review|screen:Checkout shipping:pickup-unavailable|screen:Associate order lookup:not-found|condition:session-expired|condition:processor-down|persona:maya"},
 ("wanderlist", "uc-road-01"): {
  "main": "object:offline-copy:downloading object:offline-copy:fresh object:offline-copy:pending-changes object:trip:in-progress object:item:scheduled object:item:visited object:route:computed object:membership:editor|screen:Offline download:done|screen:Trips:offline|screen:Itinerary:offline|screen:Map:route|condition:offline",
  "dup": {"screen:Offline download:downloading": "1c", "screen:Itinerary:conflict-banner": "5a"},
  "dupopen": "screen:Itinerary:read-only|screen:Map:no-route",
  "else": {"Handled in uc-res-02 (2b).": "screen:Itinerary:reservation-changed"},
  "noise": {"Does not change how the trip behaves offline.": "object:trip:planning object:trip:past object:trip:archived object:item:unscheduled object:item:skipped object:route:optimized object:membership:invited object:membership:left object:membership:expired|screen:Trips:empty|screen:Itinerary:empty-day|screen:Itinerary:time-clash|screen:Place sheet:closed-that-day|screen:Place sheet:already-on-trip",
            "Offline already covers it.": "condition:maps-down condition:notifications-off",
            "Same flow for either traveller.": "persona:ben persona:ana"},
  "real": "object:route:stale object:route:unavailable object:membership:viewer|screen:Itinerary:changed-by-other|screen:Map:search-failed|condition:signed-out"},
 ("wanderlist", "uc-plan-02"): {
  "main": "object:trip:planning object:item:scheduled object:route:computed object:route:stale object:membership:editor",
  "dup": {"object:reservation:confirmed": "4b", "screen:Itinerary:offline": "3a", "condition:weak-signal": "3a"},
  "dupopen": "",
  "else": {},
  "noise": {"Editing at once works the same in these states.": "object:trip:in-progress object:trip:past object:trip:archived object:item:unscheduled object:item:visited object:item:skipped object:route:unavailable object:membership:invited object:membership:left object:membership:expired",
            "A reservation is only on screen here as something to clash with.": "object:reservation:received object:reservation:parsed object:reservation:needs-review object:reservation:failed object:reservation:changed object:reservation:cancelled",
            "Nothing to branch on.": "screen:Itinerary:empty-day|screen:Itinerary:reservation-changed|screen:Trips:empty|screen:Trips:offline|condition:free-plan|condition:signed-out|condition:notifications-off|persona:ana"},
  "real": "object:route:optimized|condition:maps-down"}}
def keys(s):
    out = []
    for part in s.split("|"):
        part = part.strip()
        if not part: continue
        if part.startswith("screen:") or part.startswith("persona:") and " " not in part: out.append(part) if part.startswith("screen:") else out.extend(part.split())
        else: out.extend(part.split())
    return out
summary = {}; catmap = {}
for (app, ucid), v in V.items():
    p = f"{B}{app}/.journeys/use-cases/{ucid}.json"; u = json.load(open(p)); d = u["decisions"]
    cat = collections.Counter(); cat["decided when authored"] = len(d)
    seen = set(d)
    def put(k, val, c):
        assert k not in seen, (ucid, k); seen.add(k); cat[c] += 1; catmap[ucid + '|' + k] = c
        if val: d[k] = val
    for k in keys(v["main"]): put(k, {"decision": "not-applicable", "reason": "Reached by the main scenario.", "by": "owner"}, "main scenario")
    for k, e in v["dup"].items(): put(k, {"decision": "handled", "extension": e, "by": "owner"}, "duplicate of a handled candidate")
    for k in keys(v["dupopen"]): put(k, None, "duplicate of another open candidate")
    for r, ks in v["else"].items():
        for k in keys(ks): put(k, {"decision": "not-applicable", "reason": r, "by": "owner"}, "real but another use case's")
    for r, ks in v["noise"].items():
        for k in keys(ks): put(k, {"decision": "not-applicable", "reason": r, "by": "owner"}, "noise")
    for k in keys(v["real"]): put(k, None, "real and unwritten (left open)")
    u["decisions"] = d; json.dump(u, open(p, "w"), indent=2, ensure_ascii=False)
    summary[ucid] = (cat, seen)
json.dump(catmap, open(B + "tools/verdicts.json", "w"), indent=1)
for k, (c, s) in summary.items(): print(k, sum(c.values()), dict(c))
