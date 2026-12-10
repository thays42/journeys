from up_lib import *
import collections
def tot(P, ucs):
    t = collections.Counter(); no = 0
    for uc in ucs:
        uc = copy.deepcopy(uc)
        c, w = D2["candidates"](P, uc); D2["status"](P, uc, c)
        for x in c.values(): t[x["status"]] += 1; t["k:" + x["kind"]] += 1
        t["all"] += len(c); t["warn"] += len(w)
        no += sum(1 for e in uc["extensions"] if not e.get("_answers"))
    return f'total {t["all"]:4} open {t["open"]:4} handled {t["handled"]:3} obj {t["k:object"]:3} scr {t["k:screen"]:3} cond {t["k:condition"]:3} no-cand-ext {no}'
for app in ("gap", "wanderlist"):
    P = json.load(open(f"{B}{app}-v2/.journeys/project.json")); P1 = json.load(open(f"{B}{app}/.journeys/project.json"))
    ucs = [json.load(open(f)) for f in sorted(glob.glob(f"{B}{app}-v2/.journeys/use-cases/*.json"))]
    print(app, "v2 as written        ", tot(P, ucs))
    Q = copy.deepcopy(P)
    for s in Q["screens"].values():
        for st in s["states"].values(): st.pop("when", None)
    print(app, "  without `when`     ", tot(Q, ucs))
    Q = copy.deepcopy(P); Q["conditions"] = P1["conditions"]
    print(app, "  round-1 conditions ", tot(Q, ucs))
    us = copy.deepcopy(ucs)
    for u in us: u.get("start", {}).pop("conditions", None)
    print(app, "  no start.conditions", tot(P, us))
    us = copy.deepcopy(ucs)
    for u in us: u.get("start", {}).pop("objects", None)
    print(app, "  no start.objects   ", tot(P, us))
    Q = copy.deepcopy(P)
    for r in Q["rules"].values(): r.pop("appliesTo", None)
    print(app, "  rules unscoped     ", tot(Q, ucs))
