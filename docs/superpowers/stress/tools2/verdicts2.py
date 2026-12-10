from up_lib import *
import collections
R, N_, D, EL = "real", "noise", "duplicate", "real, another use case's"
V = {
("gap", "uc-checkout-01"): {
 "condition:offline": (R, "answered by the scoped rule"), "condition:session-expired": (R, ""), "condition:slow-network": (R, "unwritten"),
 "object:cart:abandoned": (N_, "30-day timer"), "object:cart:empty": (R, "unwritten: emptied in another tab"), "object:cart:merged": (R, "unwritten: signs in mid-checkout"),
 "object:line:price-changed": (R, "unwritten"), "object:line:quantity-reduced": (R, "unwritten"), "object:line:removed": (N_, "bag housekeeping"),
 "object:line:saved-for-later": (N_, "bag housekeeping"), "object:line:unavailable": (R, ""),
 "screen:Checkout shipping:address-invalid": (R, ""), "screen:Checkout shipping:address-suggested": (R, ""),
 "screen:Checkout shipping:pickup-store-chooser": (N_, "another way to receive"), "screen:Checkout shipping:pickup-unavailable": (N_, "another way to receive"),
 "screen:Sign in:locked": (N_, "a guest never reaches it"), "screen:Sign in:wrong-password": (R, "unwritten"),
 "screen:Checkout payment:bnpl-redirect": (N_, "another way to pay"), "screen:Checkout payment:wallet-sheet": (N_, "another way to pay"),
 "external:5": (D, "of payment:declined, payment:challenge and condition:processor-down"), "object:payment:challenge": (R, ""), "object:payment:declined": (R, ""),
 "object:order:cancelled": (R, ""), "object:order:in-review": (R, ""), "object:order:processing": (N_, "30 minutes later"),
 "screen:Email:pickup-reminder": (N_, "another email"), "condition:processor-down": (R, ""), "condition:sale-boundary": (D, "of line:price-changed")},
("gap", "uc-pickup-01"): {
 "condition:offline": (R, ""), "condition:session-expired": (R, "unwritten"), "condition:slow-network": (N_, ""),
 "object:variant:discontinued": (R, "answered by rule"), "object:variant:low-stock": (R, "unwritten: store loses stock before checkout"),
 "screen:Product page:all-sold-out": (EL, ""), "screen:Product page:pickup-unavailable": (R, ""), "screen:Product page:size-unselected": (EL, ""),
 "permission:3": (N_, "a shopper is never at the handheld"), "screen:Associate pickup queue:empty": (N_, ""), "screen:Associate pickup queue:item-not-found": (R, ""),
 "silent:3": (R, "new kind; found 3b, which no round-1 candidate asked for"), "object:order:pickup-expired": (R, ""),
 "screen:Email:pickup-reminder": (D, "of order:pickup-expired"), "silent:5": (D, "of order:pickup-expired (Jordan never comes)"),
 "permission:6": (N_, "a shopper is never at the handheld"), "screen:Associate order lookup:id-mismatch": (R, ""),
 "screen:Associate order lookup:not-found": (R, "unwritten (a code for another store), but shown as handled: 6c happens to show this state"),
 "silent:6": (N_, "same counter, no wait"), "condition:processor-down": (R, "unwritten: capture fails at Ready"),
 "condition:sale-boundary": (N_, ""), "condition:store-closed": (R, "")},
("wanderlist", "uc-plan-02"): {
 "condition:offline": (R, ""), "object:item:removed": (R, ""), "object:item:skipped": (N_, ""), "object:item:unscheduled": (N_, ""), "object:item:visited": (N_, ""),
 "object:trip:deleted": (R, "answered by rule"), "object:trip:in-progress": (N_, ""), "screen:Itinerary:conflict-banner": (R, ""), "screen:Itinerary:empty-day": (N_, ""),
 "screen:Itinerary:time-clash": (R, ""), "silent:2": (N_, "two people editing at once is not a hand-off"), "object:route:optimized": (R, "unwritten: Ben's move undoes Ana's optimised order"),
 "silent:4": (N_, "two people editing at once is not a hand-off"), "condition:device-tz-differs": (R, "answered by rule"), "condition:maps-down": (R, "unwritten")},
("wanderlist", "uc-road-01"): {
 "condition:other-editor": (D, "of offline-copy:conflicted"), "condition:weak-signal": (R, ""), "object:trip:past": (N_, ""), "object:trip:planning": (N_, ""),
 "screen:Offline download:no-space": (R, ""), "screen:Itinerary:changed-by-other": (R, "unwritten (others' changes arriving at sync), but shown as handled: 5a.2 shows this state on Ben's phone"),
 "screen:Itinerary:conflict-banner": (D, "of offline-copy:conflicted"), "screen:Itinerary:empty-day": (N_, ""), "screen:Itinerary:time-clash": (N_, ""), "screen:Trips:empty": (N_, ""),
 "object:item:removed": (R, ""), "object:item:skipped": (N_, ""), "object:item:unscheduled": (N_, ""), "object:route:optimized": (N_, ""), "object:route:stale": (R, "unwritten"),
 "object:offline-copy:stale": (R, ""), "object:offline-copy:conflicted": (R, ""), "condition:device-tz-differs": (R, ""), "condition:free-plan": (R, ""),
 "condition:maps-down": (N_, "offline covers it; it also swallowed Map:search-failed, which was real")},
}
def tables():
    out = {}
    for (app, ucid), v in V.items():
        P = json.load(open(f"{B}{app}-v2/.journeys/project.json")); uc = json.load(open(f"{B}{app}-v2/.journeys/use-cases/{ucid}.json"))
        c, _ = D2["candidates"](P, uc); D2["status"](P, uc, c)
        assert set(c) == set(v), (ucid, set(c) ^ set(v))
        rows = []; tally = collections.Counter(); undec = collections.Counter()
        for i, (k, x) in enumerate(sorted(c.items(), key=lambda kv: (str(kv[1]["anchor"]).zfill(3), kv[0])), 1):
            d = uc["decisions"].get(k); s = x["status"]
            if s == "handled": s += "(" + ",".join((d or {}).get("extensions") or x.get("ext") or []) + ")" + ("" if d else " derived")
            if s == "rule": s += f'({x.get("rule") or d.get("rule")})'
            if s == "elsewhere": s += f'({d["useCase"]})'
            rows.append(f'| {i} | {x["anchor"]} | `{k}` | {s} | {v[k][0]}{": " + v[k][1] if v[k][1] else ""} |')
            tally[v[k][0]] += 1
            if x["status"] in ("open", "not-applicable", "elsewhere"): undec[v[k][0]] += 1; undec["_n"] += 1
        out[(app, ucid)] = (uc["title"], rows, tally, undec, len(c))
    return out
if __name__ == "__main__":
    for k, (t, rows, tally, undec, n) in tables().items(): print(k, n, dict(tally), "| open+n/a+elsewhere:", dict(undec))
