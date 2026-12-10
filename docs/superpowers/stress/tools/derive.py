import json, glob, os, sys, collections
R = sys.argv[1]
P = json.load(open(R + "/project.json"))
UCS = [json.load(open(f)) for f in sorted(glob.glob(R + "/use-cases/*.json"))]
errs = []
def allsteps(uc, main_only=False):
    for i, s in enumerate(uc["steps"]): yield (str(i+1), s)
    if not main_only:
        for e in uc["extensions"]:
            for i, s in enumerate(e["steps"]): yield (f'{e["id"]}.{i+1}', s)
# validation
for uc in UCS:
    if uc["goal"] not in P["goals"]: errs.append((uc["id"], "goal"))
    ids = {sid for sid, _ in allsteps(uc)}
    for sid, s in allsteps(uc):
        if s["actor"] != "system" and s["actor"] not in P["personas"]: errs.append((uc["id"], sid, "actor"))
        if s.get("surface") and s["surface"] not in P["surfaces"]: errs.append((uc["id"], sid, "surface"))
        sc = s.get("screen")
        if sc:
            if sc not in P["screens"]: errs.append((uc["id"], sid, "screen", sc))
            elif s.get("screenState") and s["screenState"] not in P["screens"][sc]["states"]: errs.append((uc["id"], sid, "state", sc, s["screenState"]))
            elif P["screens"][sc]["surface"] != s.get("surface"): errs.append((uc["id"], sid, "WARN screen surface != step surface", sc, s.get("surface")))
        for o in s.get("objects", []):
            if o not in P["objects"]: errs.append((uc["id"], sid, "object", o))
        for t in s.get("transitions", []):
            if not any(x["from"] == t["from"] and x["to"] == t["to"] for x in P["objects"][t["object"]]["transitions"]): errs.append((uc["id"], sid, "transition", t))
    for e in uc["extensions"]:
        if str(e["at"]) not in ids: errs.append((uc["id"], e["id"], "at"))
        if "rejoin" in e["end"] and str(e["end"]["rejoin"]) not in ids: errs.append((uc["id"], e["id"], "rejoin"))
print("VALIDATION:", len(errs)); 
cnt = collections.Counter(e[2] if len(e)>2 else e[1] for e in errs)
print(cnt)
for e in errs:
    if not str(e[2]).startswith("WARN"): print("  ", e)

goalcount = collections.Counter(g for g in P["goals"] for p in P["goals"][g]["personas"])
persona_goals = collections.Counter(p for g in P["goals"].values() for p in g["personas"])

def candidates(uc, main_only=False):
    c = []
    objs, scr, surf = [], [], set()
    for sid, s in allsteps(uc, main_only):
        for o in s.get("objects", []) + [t["object"] for t in s.get("transitions", [])]:
            if o not in objs: objs.append(o)
        if s.get("screen") and s["screen"] not in scr: scr.append(s["screen"])
        if s.get("surface"): surf.add(s["surface"])
    for o in objs:
        for st in P["objects"][o]["states"]: c.append(f"object:{o}:{st}")
    for sc in scr:
        for st, v in P["screens"][sc]["states"].items():
            if not v.get("default"): c.append(f"screen:{sc}:{st}")
    for k, v in P["conditions"].items():
        if "surfaces" not in v or surf & set(v["surfaces"]): c.append(f"condition:{k}")
    for p in P["goals"][uc["goal"]]["personas"]:
        if p not in uc["personas"]: c.append(f"persona:{p}")
    for p in uc["personas"]:
        if persona_goals[p] > 1: c.append(f"persona:{p}")   # guess at "more than one role"
    return c

rules = {r["decides"]: k for k, r in P["rules"].items()}
tot = collections.Counter(); kinds = collections.Counter(); openk = collections.Counter()
rows = []
detail = {}
for uc in UCS:
    c = candidates(uc); cm = candidates(uc, True)
    st = {}
    for k in c:
        d = uc["decisions"].get(k)
        if d: st[k] = d["decision"] + ("" if d.get("confirmed", True) else "?")
        elif k in rules: st[k] = "rule"
        else: st[k] = "open"
    stale = [k for k in uc["decisions"] if k not in c]
    n = collections.Counter(v for v in st.values())
    bykind = collections.Counter(k.split(":")[0] for k in c)
    for k in c:
        kinds[k.split(":")[0]] += 1
        if st[k] == "open": openk[k.split(":")[0]] += 1
    rows.append((uc["id"], len(uc["steps"]), len(uc["extensions"]), len(c), len(cm), dict(bykind), n["handled"], n["rule"], n["not-applicable"]+n["not-applicable?"], n["open"], n["not-applicable?"], stale))
    detail[uc["id"]] = (c, st)
    tot.update(n); tot["cand"] += len(c); tot["cand_main"] += len(cm)
print("\nuc | main steps | ext | candidates (all steps) | candidates (main steps only) | by kind | handled | rule | n/a | open | unconfirmed | stale decisions")
for r in rows: print(" | ".join(str(x) for x in r))
print("TOTAL", dict(tot)); print("by kind", dict(kinds)); print("open by kind", dict(openk))
print("extensions total", sum(len(u["extensions"]) for u in UCS), "with candidate", sum(1 for u in UCS for e in u["extensions"] if "candidate" in e))

# cross-use-case key frequency
kf = collections.Counter(k for uc in UCS for k in detail[uc["id"]][0])
print("\nkeys appearing in >=8 use cases:"); 
for k, v in kf.most_common():
    if v >= 8: print("  ", v, k)
print("distinct keys", len(kf))

# unreached / uncaused
reached = set(); caused = set()
for uc in UCS:
    for sid, s in allsteps(uc):
        if s.get("screen"):
            sc = s["screen"]; d = [k for k, v in P["screens"][sc]["states"].items() if v.get("default")][0]
            reached.add((sc, s.get("screenState", d)))
        for t in s.get("transitions", []): caused.add((t["object"], t["from"], t["to"]))
unre = [(sc, st) for sc, v in P["screens"].items() for st in v["states"] if (sc, st) not in reached]
unca = [(o, t["from"], t["to"]) for o, v in P["objects"].items() for t in v["transitions"] if (o, t["from"], t["to"]) not in caused]
nstates = sum(len(v["states"]) for v in P["screens"].values()); ntr = sum(len(v["transitions"]) for v in P["objects"].values())
print(f"\nUNREACHED {len(unre)}/{nstates}:", unre)
print(f"UNCAUSED {len(unca)}/{ntr}:", unca)
# object states never entered by any transition and never 'from'
for o, v in P["objects"].items():
    ent = {t["to"] for t in v["transitions"]}
    print("  never entered:", o, [s for s in v["states"] if s not in ent])

# scenarios
def scen(uc, e):
    ext = {x["id"]: x for x in uc["extensions"]}
    def path_to(e):
        at = str(e["at"])
        if "." in at:   # nested: parent path up to the step before at
            pid, n = at.rsplit(".", 1); pre = path_to(ext[pid]); 
            pre = pre + [f"{pid}.{i}" for i in range(1, int(n))]
        else: pre = [str(i) for i in range(1, int(at))]
        return pre
    p = path_to(e) + [f'{e["id"]}.{i+1}' for i in range(len(e["steps"]))]
    end = e["end"]
    def tail(r):
        r = str(r)
        if "." in r:
            pid, n = r.rsplit(".", 1); pe = ext[pid]
            t = [f"{pid}.{i}" for i in range(int(n), len(pe["steps"])+1)]
            return t + (tail(pe["end"]["rejoin"]) if "rejoin" in pe["end"] else ["END " + pe["end"]["outcome"]])
        return [str(i) for i in range(int(r), len(uc["steps"])+1)] + ["END success"]
    return p + (tail(end["rejoin"]) if "rejoin" in end else ["END " + end["outcome"]])
show = sys.argv[2:] 
nsc = 0
for uc in UCS:
    nsc += 1 + len(uc["extensions"])
    if uc["id"] in show:
        print("\nSCENARIOS", uc["id"]); print("  main:", " ".join(str(i+1) for i in range(len(uc["steps"]))), "END success")
        for e in uc["extensions"]: print(f'  {e["id"]}:', " ".join(scen(uc, e)))
        c, st = detail[uc["id"]]
        print("CANDIDATES", uc["id"], len(c))
        for k in c:
            d = uc["decisions"].get(k, {})
            print(f"  {k} | {st[k]} | {d.get('extension') or d.get('rule') or rules.get(k,'') if st[k]!='open' else ''} | {d.get('reason','')}")
print("\nscenarios total", nsc)
# inbox
openb = tot["open"]; unconf = tot["not-applicable?"] + sum(1 for u in UCS if u["frequency"].get("confirmed") is False)
print("INBOX: open branches", openb, "unconfirmed", unconf, "unreached", len(unre), "uncaused", len(unca), "=", openb+unconf+len(unre)+len(unca))
