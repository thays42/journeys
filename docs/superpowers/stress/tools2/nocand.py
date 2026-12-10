from up_lib import *
from measure import run
REN = {"uc-plan-03": {"4a": "3a", "5a": "4a", "5b": "4b", "5c": "4c", "5d": "4d"}}
for app in ("gap", "wanderlist"):
    P1, U1 = load(app)
    r, x = run(app + "-v2")
    v2 = {u["id"]: u for u in [json.load(open(f)) for f in sorted(glob.glob(f"{B}{app}-v2/.journeys/use-cases/*.json"))]}
    now_no = set(x["nocand"])
    old_no = []; old_yes = []
    for u in U1.values():
        for e in u["extensions"]:
            nid = REN.get(u["id"], {}).get(e["id"], e["id"])
            (old_no if not e.get("candidate") else old_yes).append((u["id"], e["id"], nid, e["when"], e.get("candidate")))
    print(f"== {app}: r1 no-candidate {len(old_no)}; with candidate {len(old_yes)}")
    fixed = [o for o in old_no if f"{o[0]} {o[2]}" not in now_no]
    still = [o for o in old_no if f"{o[0]} {o[2]}" in now_no]
    lost = [o for o in old_yes if f"{o[0]} {o[2]}" in now_no]
    print(f"now answer: {len(fixed)}")
    for o in fixed:
        e = ext(v2[o[0]], o[2]); cands, _ = D2["candidates"](json.load(open(f"{B}{app}-v2/.journeys/project.json")), v2[o[0]])
        D2["status"](json.load(open(f"{B}{app}-v2/.journeys/project.json")), v2[o[0]], cands)
        ans = [k for k, c in cands.items() if o[2] in (c.get("ext") or []) or o[2] in (v2[o[0]]["decisions"].get(k, {}).get("extensions") or [])]
        print("  +", o[0], o[1], "|", o[3][:60], "|", ans or e.get("candidates"))
    print(f"still none: {len(still)}")
    for o in still: print("  -", o[0], o[1], "|", o[3][:70])
    print(f"had a candidate in r1, none now: {len(lost)}")
    for o in lost: print("  !", o[0], o[1], "|", o[3][:50], "|", o[4])
