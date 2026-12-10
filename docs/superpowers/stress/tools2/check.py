from up_lib import *
import re
for app in ("gap-v2","wanderlist-v2"):
    P = json.load(open(f"{B}{app}/.journeys/project.json"))
    ucs = {u["id"]:u for u in [json.load(open(f)) for f in sorted(glob.glob(f"{B}{app}/.journeys/use-cases/*.json"))]}
    err=[]
    roles={r for p in P["personas"].values() for r in p.get("roles",[])}
    def chk_scr(w,sc,ss):
        if sc not in P["screens"]: err.append(f"{w}: screen {sc}")
        elif ss and ss not in P["screens"][sc]["states"]: err.append(f"{w}: state {sc}:{ss}")
    for sc,s in P["screens"].items():
        for k,v in s["states"].items():
            w=v.get("when")
            if w:
                kind,a,b=(w.split(":")+[None])[:3]
                if kind=="object" and b not in P["objects"][a]["states"]: err.append(f"when {w}")
                if kind=="condition" and a not in P["conditions"]: err.append(f"when {w}")
    for c,cd in P["conditions"].items():
        for x in cd.get("concerns",[]):
            k,n=x.split(":",1)
            if not ((k=="object" and n in P["objects"]) or (k=="screen" and n in P["screens"]) or (k=="actor" and n in P["actors"]) or (k=="group" and n in P["groups"])): err.append(f"concern {x}")
    for u in ucs.values():
        ids={e["id"] for e in u["extensions"]}
        def stepids():
            out={str(i+1) for i in range(len(u["steps"]))}
            for e in u["extensions"]: out|={f'{e["id"]}.{i+1}' for i in range(len(e["steps"]))}
            return out
        sid=stepids()
        allst=[(str(i+1),s) for i,s in enumerate(u["steps"])]+[(f'{e["id"]}.{i+1}',s) for e in u["extensions"] for i,s in enumerate(e["steps"])]
        for o in (u.get("start",{}).get("objects") or {}):
            if o not in P["objects"] or (u["start"]["objects"][o] and u["start"]["objects"][o] not in P["objects"][o]["states"]): err.append(f"{u['id']} start {o}")
        for c in u.get("start",{}).get("conditions",[]):
            if c not in P["conditions"]: err.append(f"{u['id']} start cond {c}")
        for w,s in allst:
            w=f"{u['id']} {w}"
            if s["actor"]!="system" and s["actor"] not in P["personas"] and s["actor"] not in P["actors"]: err.append(f"{w}: actor {s['actor']}")
            if s.get("screen"): chk_scr(w,s["screen"],s.get("screenState"))
            if s.get("ends"): chk_scr(w+" ends",s["ends"]["screen"],s["ends"].get("screenState"))
            for v in s.get("views",[]): chk_scr(w+" view",v["screen"],v.get("screenState")); 
            if s.get("viewer") and s["viewer"] not in P["personas"]: err.append(f"{w}: viewer")
            if s.get("requires") and s["requires"] not in roles: err.append(f"{w}: role {s['requires']}")
            if s.get("include") and s["include"] not in ucs: err.append(f"{w}: include")
            for t in s.get("transitions",[]):
                dec=P["objects"][t["object"]]["transitions"]
                if not any((d["from"]==t.get("from") or d["from"]=="*") and d["to"]==t["to"] for d in dec): err.append(f"{w}: transition {t}")
            if s.get("screen") and s.get("surface") and P["screens"][s["screen"]]["surface"]!=s["surface"]: pass
        for e in u["extensions"]:
            at=str(e["at"])
            if not (at=="*" or at in sid or re.fullmatch(r"\d+-\d+",at)): err.append(f"{u['id']} {e['id']}: at {at}")
            if "rejoin" in e["end"] and str(e["end"]["rejoin"]) not in sid: err.append(f"{u['id']} {e['id']}: rejoin")
            if "continues" in e["end"] and e["end"]["continues"] not in ucs: err.append(f"{u['id']} {e['id']}: continues")
            if not e["id"].startswith(at.split("-")[0]) : err.append(f"(id/at mismatch) {u['id']} {e['id']} at {at}")
        for k,d in u["decisions"].items():
            for x in d.get("extensions",[]):
                if x not in ids: err.append(f"{u['id']} decision {k}: ext {x}")
            if d["decision"]=="elsewhere" and d["useCase"] not in ucs: err.append(f"{u['id']} {k} elsewhere")
            if d["decision"]=="rule" and d["rule"] not in P["rules"]: err.append(f"{u['id']} {k} rule")
        for r in u.get("repeat",[]):
            if not (1<=r["from"]<=r["to"]<=len(u["steps"])): err.append("repeat")
    print(app,len(err)); print("\n".join("  "+e for e in err))
