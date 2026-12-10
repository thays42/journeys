def H2(*x): return {"decision": "handled", "extensions": list(x), "by": "owner"}
def NA2(r): return {"decision": "not-applicable", "reason": r, "by": "owner"}
def EL(uc): return {"decision": "elsewhere", "useCase": uc, "by": "owner"}
U["uc-plan-01"]["decisions"]["silent:3"] = H2("3b")
U["uc-plan-02"]["decisions"]["silent:2"] = NA2("Both are editing at once; neither waits for the other.")
U["uc-plan-02"]["decisions"]["silent:4"] = NA2("Both are editing at once; neither waits for the other.")
U["uc-res-01"]["decisions"]["agent:2"] = H2("2a", "2b", "2c", "2e", "2f")
U["uc-res-01"]["decisions"]["object:reservation:changed"] = EL("uc-res-02")
U["uc-res-01"]["decisions"]["object:reservation:cancelled"] = EL("uc-res-02")
U["uc-res-02"]["decisions"]["external:1"] = H2("1a", "1b", "1c")
U["uc-res-02"]["decisions"]["external:2"] = H2("2b")
U["uc-road-01"]["decisions"]["condition:other-editor"] = H2("5a")
U["uc-guide-01"]["decisions"]["permission:1"] = H2("1a")
U["uc-guide-01"]["decisions"]["permission:2"] = H2("1a")
U["uc-guide-01"]["decisions"]["silent:3"] = H2("3a")
