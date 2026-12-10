"""Hand-application of the spec's derived-data rules, scripted so the counts are exact.
Guesses made where the spec is silent are marked GUESS."""
import json, glob, sys, collections
root = sys.argv[1]; detail = sys.argv[2:]  # use case ids to print in full
P = json.load(open(root + "/project.json"))
U = [json.load(open(f)) for f in sorted(glob.glob(root + "/use-cases/*.json"))]
errs = []
def allsteps(u, main_only=False):
    for i, st in enumerate(u["steps"]): yield str(i + 1), st
    if not main_only:
        for e in u.get("extensions", []):
            for i, st in enumerate(e["steps"]): yield f"{e['id']}.{i+1}", st
def validate(u):
    for sid, st in allsteps(u):
        a = st["actor"]
        if a != "system" and a not in P["personas"]: errs.append(f"{u['id']} {sid}: unknown actor {a}")
        if st.get("surface") and st["surface"] not in P["surfaces"]: errs.append(f"{u['id']} {sid}: unknown surface")
        sc = st.get("screen")
        if sc and sc not in P["screens"]: errs.append(f"{u['id']} {sid}: unknown screen {sc}")
        elif sc and st.get("screenState") and st["screenState"] not in P["screens"][sc]["states"]: errs.append(f"{u['id']} {sid}: unknown state {sc}/{st['screenState']}")
        if sc and st.get("surface") and P["screens"][sc]["surface"] != st["surface"]: errs.append(f"{u['id']} {sid}: screen {sc} is on {P['screens'][sc]['surface']}, step on {st['surface']}")
        for o in st.get("objects", []):
            if o not in P["objects"]: errs.append(f"{u['id']} {sid}: unknown object {o}")
        for t in st.get("transitions", []):
            ob = P["objects"].get(t["object"])
            if not ob or not any(x["from"] == t["from"] and x["to"] == t["to"] for x in ob["transitions"]): errs.append(f"{u['id']} {sid}: unknown transition {t}")
    if u["goal"] not in P["goals"]: errs.append(f"{u['id']}: unknown goal")
    ids = {e["id"] for e in u.get("extensions", [])}
    for e in u.get("extensions", []):
        at = str(e["at"])
        if "." in at:
            par = at.rsplit(".", 1)[0]
            if par not in ids: errs.append(f"{u['id']} {e['id']}: bad at {at}")
        elif not 1 <= int(at) <= len(u["steps"]): errs.append(f"{u['id']} {e['id']}: bad at")
def candidates(u, main_only=False):
    objs, screens, surfaces = [], [], set()
    anchor = {}
    for sid, st in allsteps(u, main_only):
        if st.get("surface"): surfaces.add(st["surface"])
        for o in st.get("objects", []) + [t["object"] for t in st.get("transitions", [])]:
            if o not in objs: objs.append(o); anchor["o:" + o] = sid
        if st.get("screen") and st["screen"] not in screens: screens.append(st["screen"]); anchor["s:" + st["screen"]] = sid
    c = collections.OrderedDict()
    for o in objs:
        for stt in P["objects"][o]["states"]: c[f"object:{o}:{stt}"] = anchor["o:" + o]
    for sc in screens:
        for stt, v in P["screens"][sc]["states"].items():
            if not v.get("default"): c[f"screen:{sc}:{stt}"] = anchor["s:" + sc]
    for k, v in P["conditions"].items():
        if "surfaces" not in v or surfaces & set(v["surfaces"]): c[f"condition:{k}"] = "uc"
    for p in P["goals"][u["goal"]]["personas"]:
        if p not in u["personas"]: c[f"persona:{p}"] = "uc"   # GUESS: 'more than one role' ignored, personas have no roles
    return c
rulekeys = {r["decides"]: k for k, r in P["rules"].items()}
def status(u, key):
    d = u.get("decisions", {}).get(key)
    if d: return d["decision"] + (":" + d.get("extension", d.get("rule", "")) if d["decision"] != "not-applicable" else "") + ("?" if d.get("confirmed") is False else "")
    if key in rulekeys: return "rule:" + rulekeys[key]
    return "OPEN"
def scenarios(u):
    ex = {e["id"]: e for e in u.get("extensions", [])}
    def path(e):
        at = str(e["at"])
        if "." in at:
            par, n = at.rsplit(".", 1); pre = path_prefix(ex[par], int(n))
        else: pre = [str(i) for i in range(1, int(at))]
        return pre + [f"{e['id']}.{i+1}" for i in range(len(e["steps"]))]
    def path_prefix(e, n):  # parent's path up to but not including its step n   GUESS: nested ext replaces parent step n
        p = path(e); cut = p.index(f"{e['id']}.{n}"); return p[:cut]
    def tail(e):
        end = e["end"]
        if "rejoin" not in end: return [], end["outcome"].upper() + ": " + end["text"]
        r = str(end["rejoin"])
        if "." in r:
            par, n = r.rsplit(".", 1); pe = ex[par]
            rest = [f"{par}.{i}" for i in range(int(n), len(pe["steps"]) + 1)]
            t2, e2 = tail(pe); return rest + t2, e2
        return [str(i) for i in range(int(r), len(u["steps"]) + 1)], "main outcome"
    out = [("main", [str(i + 1) for i in range(len(u["steps"]))], "main outcome")]
    for e in u.get("extensions", []):
        t, en = tail(e); out.append((e["id"], path(e) + t, en))
    return out
tot = collections.Counter(); reached = set(); caused = set(); rows = []
for u in U:
    validate(u)
    c = candidates(u); cm = candidates(u, True)
    st = {k: status(u, k) for k in c}
    n = collections.Counter(v.split(":")[0].rstrip("?") for v in st.values())
    unconf = sum(1 for v in st.values() if v.endswith("?"))
    exts = u.get("extensions", [])
    nocand = [e["id"] for e in exts if not e.get("candidate")]
    stale = [k for k in u.get("decisions", {}) if k not in c]
    for k in stale: errs.append(f"{u['id']}: WARNING stale decision {k}")
    for e in exts:
        if e.get("candidate") and e["candidate"] not in c: errs.append(f"{u['id']} {e['id']}: candidate {e['candidate']} is not a candidate")
    kinds = collections.Counter(k.split(":")[0] for k in c)
    rows.append((u["id"], len(u["steps"]), len(exts), len(nocand), len(c), len(cm), dict(kinds), n["handled"], n["rule"], n["not-applicable"], n["OPEN"], unconf))
    tot.update({"steps": len(u["steps"]), "exts": len(exts), "nocand": len(nocand), "cands": len(c), "cands_main": len(cm), "handled": n["handled"], "rule": n["rule"], "na": n["not-applicable"], "open": n["OPEN"]})
    for sid, s_ in allsteps(u):
        if s_.get("screen"):
            ss = s_.get("screenState") or next(k for k, v in P["screens"][s_["screen"]]["states"].items() if v.get("default"))  # GUESS: no screenState = default
            reached.add((s_["screen"], ss))
        for t in s_.get("transitions", []): caused.add((t["object"], t["from"], t["to"]))
    if u["id"] in detail:
        print(f"\n===== {u['id']} {u['title']}")
        print("candidates (key | anchor | status):")
        for k, a in c.items(): print(f"  {k} | {a} | {st[k]}" + ("" if k in cm else "   [only via extension steps]"))
        print("extensions with no candidate key:", nocand)
        print("scenarios:")
        for sid, p, en in scenarios(u): print(f"  {sid}: {' > '.join(p)}  => {en}")
print("\nuse case | steps | exts | exts w/o candidate | candidates | (main-steps-only) | kinds | handled | rule | n/a | open | unconfirmed")
for r in rows: print(" | ".join(str(x) for x in r))
print("TOTAL", dict(tot))
unre = [(s_, k) for s_, v in P["screens"].items() for k in v["states"] if (s_, k) not in reached]
unc = [(o, t["from"], t["to"]) for o, v in P["objects"].items() for t in v["transitions"] if (o, t["from"], t["to"]) not in caused]
nstates = sum(len(v["states"]) for v in P["screens"].values()); ntr = sum(len(v["transitions"]) for v in P["objects"].values())
print(f"\nunreached screen states {len(unre)}/{nstates}:", ", ".join(f"{a}/{b}" for a, b in unre))
print(f"uncaused transitions {len(unc)}/{ntr}:", ", ".join(f"{a}:{b}>{c}" for a, b, c in unc))
unused_states = [(o, s_) for o, v in P["objects"].items() for s_ in v["states"] if not any(s_ in (t[1], t[2]) and t[0] == o for t in caused)]
print("object states no caused transition enters or leaves:", unused_states)
gl = [g for g in P["goals"] if not any(u["goal"] == g for u in U)]
print("goals with no use case:", gl)
unconf_f = sum(1 for u in U if u.get("frequency", {}).get("unconfirmed"))
print("inbox rows: open branches", tot["open"], "+ unreached", len(unre), "+ uncaused", len(unc), "+ unconfirmed freq", unconf_f, "+ goals", len(gl), "=", tot["open"] + len(unre) + len(unc) + unconf_f + len(gl))
print("\nvalidation:"); [print("  " + e) for e in errs]
