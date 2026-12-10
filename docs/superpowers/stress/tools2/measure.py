from up_lib import *
import sys, collections
def run(d, show=None):
    proj = json.load(open(f"{B}{d}/.journeys/project.json"))
    ucs = [json.load(open(f)) for f in sorted(glob.glob(f"{B}{d}/.journeys/use-cases/*.json"))]
    tot = collections.Counter(); kinds = collections.Counter(); okinds = collections.Counter()
    nocand = []; warns = []; stale = []; derived = []; dropped = []; rows = {}
    for uc in ucs:
        cands, w = D2["candidates"](proj, uc); warns += w
        D2["status"](proj, uc, cands)
        for k, c in cands.items():
            tot[c["status"]] += 1; kinds[c["kind"]] += 1
            if c["status"] in ("open", "not-applicable", "elsewhere"): okinds[c["kind"]] += 1
            if c["status"] == "handled" and k not in uc.get("decisions", {}):
                decl = [e["id"] for e in uc["extensions"] if k in (e.get("candidates") or [e.get("candidate")])]
                if not decl: derived.append(f'{uc["id"]} {k} <- {c.get("ext")}')
        for e in uc.get("extensions", []):
            if not e.get("_answers"): nocand.append(f'{uc["id"]} {e["id"]}')
        stale += [f'{uc["id"]} {k}' for k in uc.get("decisions", {}) if k not in cands]
        # bound states of screens the main scenario shows whose bound key is not a candidate here
        main_entered = set()
        for st in uc["steps"]:
            for t in st.get("transitions", []) or []: main_entered.add(f'object:{t["object"]}:{t["to"]}')
        for o, s in (uc.get("start", {}).get("objects") or {}).items(): main_entered.add(f"object:{o}:{s}")
        assumed = {"condition:" + c for c in uc.get("start", {}).get("conditions", [])}
        seen = set()
        for st in uc["steps"]:
            if st.get("include"): continue
            for sc, ss in D2["step_screens"](st):
                for k, v in (proj["screens"].get(sc, {}).get("states") or {}).items():
                    w_ = v.get("when")
                    if w_ and w_ not in cands and w_ not in main_entered and w_ not in assumed and (sc, k) not in seen:
                        seen.add((sc, k)); dropped.append(f'{uc["id"]} {sc}:{k} ({w_})')
        rows[uc["id"]] = cands
    unreached, uncaused = D2["reach"](proj, ucs)
    n = sum(tot.values())
    r = dict(total=n, open_before=tot["open"] + tot["not-applicable"] + tot["elsewhere"], open_after=tot["open"], handled=tot["handled"], rule=tot["rule"],
             na=tot["not-applicable"], elsewhere=tot["elsewhere"], no_cand=len(nocand), ext=sum(len(u["extensions"]) for u in ucs),
             unreached=len(unreached), uncaused=len(uncaused), warnings=len(warns), stale_decisions=len(stale), kinds=dict(kinds), undecided_by_kind=dict(okinds),
             derived_handled=len(derived), bound_dropped=len(dropped))
    return r, dict(nocand=nocand, derived=derived, dropped=dropped, unreached=unreached, uncaused=uncaused, stale=stale, rows=rows)
if __name__ == "__main__":
    for d in sys.argv[1:]:
        r, x = run(d); print(d, json.dumps(r))
        if "-v" in sys.argv: 
            for k in ("derived", "dropped"): print(k, *x[k], sep="\n  ")
