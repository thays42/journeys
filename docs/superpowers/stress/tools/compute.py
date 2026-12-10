import json, os, sys, re, collections
app = sys.argv[1]; detail = sys.argv[2:]  # use case ids to print in full
base = f"/tmp/claude-0/s/790147121819/scratchpad/stress/{app}/.journeys"
P = json.load(open(base + "/project.json"))
UCS = [json.load(open(f"{base}/use-cases/{f}")) for f in sorted(os.listdir(base + "/use-cases"))]
errs = []
def tkey(t): return (t["object"], t.get("from"), t["to"])
alltrans = {(o, t["from"], t["to"]) for o, d in P["objects"].items() for t in d["transitions"]}
def default_state(screen): return next(s for s, d in P["screens"][screen]["states"].items() if d.get("default"))
def allsteps(u):
    for i, s in enumerate(u["steps"]): yield str(i + 1), s, "main"
    for e in u.get("extensions", []):
        for i, s in enumerate(e["steps"]): yield f"{e['id']}.{i+1}", s, e["id"]
def validate(u):
    for sid, s, _ in allsteps(u):
        if s["actor"] != "system" and s["actor"] not in P["personas"]: errs.append(f"{u['id']} {sid}: actor {s['actor']}")
        if s["surface"] is not None and s["surface"] not in P["surfaces"]: errs.append(f"{u['id']} {sid}: surface")
        sc = s.get("screen")
        if sc and sc not in P["screens"]: errs.append(f"{u['id']} {sid}: screen {sc}")
        elif sc and s.get("screenState") and s["screenState"] not in P["screens"][sc]["states"]: errs.append(f"{u['id']} {sid}: state {sc}:{s['screenState']}")
        for o in s.get("objects", []):
            if o not in P["objects"]: errs.append(f"{u['id']} {sid}: object {o}")
        for t in s.get("transitions", []):
            if tkey(t) not in alltrans: errs.append(f"{u['id']} {sid}: transition {tkey(t)}")
    if u["goal"] not in P["goals"]: errs.append(f"{u['id']}: goal")
    ids = {e["id"] for e in u.get("extensions", [])}
    for k, d in u["decisions"].items():
        if d["decision"] == "handled" and d["extension"] not in ids: errs.append(f"{u['id']}: decision {k} names {d['extension']}")
        if d["decision"] == "rule" and d["rule"] not in P["rules"]: errs.append(f"{u['id']}: rule")
def candidates(u, main_only=False):
    steps = [(sid, s) for sid, s, w in allsteps(u) if not main_only or w == "main"]
    c = collections.OrderedDict()
    objs = []
    for sid, s in steps:
        for o in s.get("objects", []) + [t["object"] for t in s.get("transitions", [])]:
            if o not in objs: objs.append(o)
    for o in objs:
        for st in P["objects"][o]["states"]: c[f"object:{o}:{st}"] = 1
    scr = []
    for sid, s in steps:
        if s.get("screen") and s["screen"] not in scr: scr.append(s["screen"])
    for sc in scr:
        for st, d in P["screens"][sc]["states"].items():
            if not d.get("default"): c[f"screen:{sc}:{st}"] = 1
    surfaces = {s["surface"] for sid, s in steps if s["surface"]}
    for k, d in P["conditions"].items():
        if "surfaces" not in d or surfaces & set(d["surfaces"]): c[f"condition:{k}"] = 1
    for p in P["goals"][u["goal"]]["personas"]:
        if p not in u["personas"]: c[f"persona:{p}"] = 1
    for p in u["personas"]:
        if len(P["personas"][p].get("roles", [])) > 1: c[f"persona:{p}"] = 1
    return list(c)
rules = {r["decides"]: k for k, r in P["rules"].items()}
def status(u, key):
    d = u["decisions"].get(key)
    if d:
        s = d["decision"] + (f"({d.get('extension') or d.get('rule') or ''})" if d["decision"] != "not-applicable" else "")
        if d.get("confirmed") is False: s += " UNCONFIRMED"
        return s
    if key in rules: return f"rule({rules[key]})"
    return "open"
def scenarios(u):
    main = [str(i + 1) for i in range(len(u["steps"]))]
    exts = {e["id"]: e for e in u.get("extensions", [])}
    out = collections.OrderedDict(); out["main"] = (main, "success: " + u["outcome"])
    def parent_of(at):
        m = re.match(r"^(.*)\.(\d+)$", str(at)); return (m.group(1), int(m.group(2))) if m else (None, int(at))
    def path_until(at):  # steps before `at`
        par, n = parent_of(at)
        if par is None: return main[:n - 1]
        pe = exts[par]; return path_until(pe["at"]) + [f"{par}.{i+1}" for i in range(n - 1)]
    def tail_from(target):  # steps from rejoin target on, and end
        par, n = parent_of(target)
        if par is None: return main[n - 1:], "success: " + u["outcome"]
        pe = exts[par]; rest = [f"{par}.{i+1}" for i in range(n - 1, len(pe["steps"]))]
        t, end = ending(pe); return rest + t, end
    def ending(e):
        if "rejoin" in e["end"]: return tail_from(e["end"]["rejoin"])
        return [], e["end"]["outcome"] + ": " + e["end"]["text"]
    for e in u.get("extensions", []):
        own = [f"{e['id']}.{i+1}" for i in range(len(e["steps"]))]
        t, end = ending(e)
        out[e["id"]] = (path_until(e["at"]) + own + t, end)
    return out
for u in UCS: validate(u)
print("VALIDATION ERRORS:", len(errs)); [print("  ", e) for e in errs]
tot = collections.Counter(); bytype = collections.Counter(); openbytype = collections.Counter()
print(f"\n{'use case':16} steps ext scen | cand (obj scr cond pers) | decided open unconf | main-only cand")
allrows = []
for u in UCS:
    c = candidates(u); st = {k: status(u, k) for k in c}
    n = collections.Counter(k.split(":")[0] for k in c)
    op = [k for k in c if st[k] == "open"]; unc = [k for k in c if "UNCONFIRMED" in st[k]]
    stale = [k for k in u["decisions"] if k not in c]
    for k in c: bytype[k.split(":")[0]] += 1
    for k in op: openbytype[k.split(":")[0]] += 1
    tot["cand"] += len(c); tot["open"] += len(op); tot["unc"] += len(unc); tot["ext"] += len(u["extensions"]); tot["steps"] += len(u["steps"]); tot["stale"] += len(stale)
    tot["extnocand"] += sum(1 for e in u["extensions"] if not e.get("candidate"))
    tot["extsteps"] += sum(len(e["steps"]) for e in u["extensions"])
    tot["mainonly"] += len(candidates(u, True))
    print(f"{u['id']:16} {len(u['steps']):5} {len(u['extensions']):3} {len(u['extensions'])+1:4} | {len(c):4} ({n['object']:3} {n['screen']:3} {n['condition']:3} {n['persona']:3}) | {len(c)-len(op):7} {len(op):4} {len(unc):6} | {len(candidates(u, True)):4}" + (f"  STALE {stale}" if stale else ""))
    if u["id"] in detail:
        allrows.append((u, c, st))
print("TOTAL", dict(tot)); print("by type", dict(bytype), "open by type", dict(openbytype))
# unreached / uncaused
reached = set(); caused = set(); freq_unc = 0
for u in UCS:
    for sid, s, _ in allsteps(u):
        if s.get("screen"): reached.add((s["screen"], s.get("screenState") or default_state(s["screen"])))
        for t in s.get("transitions", []): caused.add(tkey(t))
    if u.get("frequency", {}).get("confirmed") is False: freq_unc += 1
unreached = [(sc, st) for sc, d in P["screens"].items() for st in d["states"] if (sc, st) not in reached]
uncaused = sorted(alltrans - caused, key=str)
nstates = sum(len(d["states"]) for d in P["screens"].values())
print(f"\nUNREACHED {len(unreached)} of {nstates} screen states:", unreached)
print(f"UNCAUSED {len(uncaused)} of {len(alltrans)} transitions:", uncaused)
usedgoals = {u["goal"] for u in UCS}
nog = [g for g in P["goals"] if g not in usedgoals]
print("goals with no use case:", nog)
print(f"INBOX rows: open branches {tot['open']} + unconfirmed decisions {tot['unc']} + unconfirmed frequencies {freq_unc} + unreached {len(unreached)} + uncaused {len(uncaused)} + goals {len(nog)} = {tot['open']+tot['unc']+freq_unc+len(unreached)+len(uncaused)+len(nog)}")
# object states never entered by any transition
for u, c, st in allrows:
    print(f"\n===== {u['id']} candidates ({len(c)}) =====")
    for k in c: print(f"  {k:55} {st[k]}")
    print(f"----- {u['id']} scenarios -----")
    for sid, (path, end) in scenarios(u).items(): print(f"  {sid:8} {' → '.join(path)}  ⇒ {end}")
    exts = [e for e in u["extensions"]]
    print("  extensions with no candidate:", [e["id"] for e in exts if not e.get("candidate")])
# --- extra checks (not in the spec) ---
cause_actors = collections.defaultdict(set)
for u in UCS:
    for sid, s, w in allsteps(u):
        for t in s.get("transitions", []): cause_actors[tkey(t)].add((s["actor"], s["surface"] is None, w == "main"))
only_system = [k for k, v in cause_actors.items() if all(a == "system" for a, _, _ in v)]
only_ext = [k for k, v in cause_actors.items() if all(not m for _, _, m in v)]
print(f"\ntransitions caused only by `system` steps: {len(only_system)} of {len(caused)} caused; caused only inside extensions: {len(only_ext)}")
entered = {(o, t["to"]) for o, d in P["objects"].items() for t in d["transitions"]}
# state continuity along each derived scenario, one instance per object assumed
bad = 0; total = 0; examples = []
for u in UCS:
    idx = {sid: s for sid, s, _ in allsteps(u)}
    for scid, (path, end) in scenarios(u).items():
        total += 1; cur = {}; broke = None
        for sid in path:
            for t in idx[sid].get("transitions", []):
                o = t["object"]
                if o in cur and cur[o] != t["from"] and broke is None: broke = f"{u['id']} {scid}: step {sid} says {o} {t['from']}→{t['to']} but {o} is {cur[o]}"
                cur[o] = t["to"]
        if broke: bad += 1; examples.append(broke)
print(f"scenarios whose transitions do not chain (one instance per object assumed): {bad} of {total}")
for e in examples: print("  ", e)
# how many screen-state candidates name a state with an object-state twin
nstep_noscreen = sum(1 for u in UCS for sid, s, _ in allsteps(u) if not s.get("screen"))
print("steps with no screen:", nstep_noscreen, "| extension end kinds:", dict(collections.Counter(("rejoin-back" if isinstance(e["end"].get("rejoin"), int) and isinstance(e["at"], int) and e["end"]["rejoin"] <= e["at"] else "rejoin") if "rejoin" in e["end"] else e["end"]["outcome"] for u in UCS for e in u["extensions"])))
print("nested extensions:", sum(1 for u in UCS for e in u["extensions"] if not isinstance(e["at"], int)), "| ext notes:", sum(1 for u in UCS for e in u["extensions"] if e.get("note")), "| step notes:", sum(1 for u in UCS for sid, s, _ in allsteps(u) if s.get("note")))
