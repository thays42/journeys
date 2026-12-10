def H2(*x): return {"decision": "handled", "extensions": list(x), "by": "owner"}
def NA2(r): return {"decision": "not-applicable", "reason": r, "by": "owner"}
U["uc-shop-02"]["decisions"]["external:1"] = NA2("A late or wrong stock feed only moves when the email goes out; what Maya then sees is 2a.")
U["uc-checkout-01"]["decisions"]["external:5"] = H2("4a", "4b", "4c")
U["uc-checkout-02"]["decisions"]["permission:3"] = NA2("A guest has no reward; the reward row is not shown.")
U["uc-pickup-01"]["decisions"]["silent:3"] = H2("3b")
U["uc-pickup-01"]["decisions"]["silent:5"] = H2("5b")
U["uc-pickup-01"]["decisions"]["silent:6"] = NA2("Dee and Jordan are at the same counter; there is no wait.")
U["uc-orders-01"]["decisions"]["external:2"] = H2("2a")
U["uc-orders-01"]["decisions"]["external:4"] = H2("4a")
U["uc-orders-01"]["decisions"]["external:5"] = H2("5a", "5b", "5c")
U["uc-orders-01"]["decisions"]["external:6"] = H2("5a", "5b", "5c")
U["uc-returns-01"]["decisions"]["external:4"] = H2("4a")
U["uc-returns-02"]["decisions"]["silent:2"] = NA2("Dee and Jordan are at the same till; there is no wait.")
# left open on purpose: uc-orders-01 external:1 (nothing ships for days), uc-returns-01 external:3 (posted, never scanned)
def EL(uc): return {"decision": "elsewhere", "useCase": uc, "by": "owner"}
for k, d in U["uc-pickup-01"]["decisions"].items():
    if d.get("reason", "").startswith("Handled in uc-"):
        U["uc-pickup-01"]["decisions"][k] = EL(d["reason"].split()[2].rstrip("."))
