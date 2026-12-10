"""Helpers for re-expressing the round-1 models in revision 2. Reads the pristine
round-1 dir, writes the -v2 dir. Uses derive2.py's functions without editing it."""
import json, os, glob, copy, re
B = "/tmp/claude-0/s/790147121819/scratchpad/stress/"
_src = open(B + "derive2.py").read()
_src = _src[:_src.rindex("\nmain()")]
D2 = {}
exec(compile(_src, "derive2", "exec"), D2)

def load(app):
    P = json.load(open(f"{B}{app}/.journeys/project.json"))
    U = {}
    for f in sorted(glob.glob(f"{B}{app}/.journeys/use-cases/*.json")):
        u = json.load(open(f)); U[u["id"]] = u
    return P, U

def ext(u, eid):
    return next(e for e in u["extensions"] if e["id"] == eid)

def step(u, ref):
    ref = str(ref)
    if re.fullmatch(r"\d+", ref): return u["steps"][int(ref) - 1]
    eid, n = ref.rsplit(".", 1)
    return ext(u, eid)["steps"][int(n) - 1]

def TR(*tr):
    return [({"object": o, "from": f, "to": t} if f != "-" else {"object": o, "to": t}) for (o, f, t) in tr]

def P_(u, ref, **kw):
    s = step(u, ref)
    for k, v in kw.items():
        if k == "state": k = "screenState"
        if v is DEL: s.pop(k, None)
        else: s[k] = v
    return s
class _Del: pass
DEL = _Del()
def E(sc, st=None):
    d = {"screen": sc}
    if st: d["screenState"] = st
    return d
def V(viewer, surface, sc, st=None):
    d = {"viewer": viewer, "surface": surface, "screen": sc}
    if st: d["screenState"] = st
    return d

def basic(P, U):
    """Mechanical changes every file needs."""
    n = {"persona_decisions": 0, "persona_ext": 0}
    for u in U.values():
        for e in u.get("extensions", []):
            c = e.pop("candidate", None)
            if c and c.startswith("persona:"): n["persona_ext"] += 1; c = None
            if c: e["candidates"] = [c]
        dec = {}
        for k, d in u.get("decisions", {}).items():
            if k.startswith("persona:"): n["persona_decisions"] += 1; continue
            if "extension" in d: d["extensions"] = [d.pop("extension")]
            dec[k] = d
        u["decisions"] = dec
    return n

def persona(P, a): return a in P["personas"]

def auto_ends(P, U, skip=()):
    """Main step i ends on the screen step i+1 starts on, when same surface and the next step is seen by the same person."""
    out = []
    for u in U.values():
        st = u["steps"]
        for i, s in enumerate(st[:-1]):
            nx = st[i + 1]
            if (u["id"], i + 1) in skip or "ends" in s or s.get("include") or nx.get("include"): continue
            if not s.get("screen") or not nx.get("screen"): continue
            if s.get("surface") != nx.get("surface"): continue
            v1 = s.get("viewer") or (s["actor"] if persona(P, s["actor"]) else None)
            v2 = nx.get("viewer") or (nx["actor"] if persona(P, nx["actor"]) else v1)
            if v1 is None or v1 != v2: continue
            a = (s["screen"], s.get("screenState")); b = (nx["screen"], nx.get("screenState"))
            if a != b:
                s["ends"] = E(*b); out.append(f'{u["id"]} {i+1}: {a} -> ends {b}')
    return out

def auto_ext_first(P, U, skip=()):
    """An 'instead' extension whose first step repeats the main step's action: the action happens on the
    main step's screen; what round 1 wrote as `screen` (the error state) is where it ends."""
    out = []
    for u in U.values():
        for e in u.get("extensions", []):
            if (u["id"], e["id"]) in skip or e.get("mode") == "after": continue
            at = str(e["at"])
            if at == "*": continue
            if "-" in at and not "." in at: at = at.split("-")[0]
            try: base = step(u, at)
            except Exception: continue
            s = e["steps"][0]
            if not persona(P, s["actor"]) or "ends" in s or not s.get("screen") or not base.get("screen"): continue
            if base.get("include") or s.get("surface") != base.get("surface") or s["actor"] != base["actor"]: continue
            a = (base["screen"], base.get("screenState")); b = (s["screen"], s.get("screenState"))
            if a == b: continue
            s["ends"] = E(*b); s["screen"] = a[0]
            if a[1]: s["screenState"] = a[1]
            else: s.pop("screenState", None)
            out.append(f'{u["id"]} {e["id"]}.1: on {a} -> ends {b}')
    return out

def finish(app, P, U):
    """Carry decisions from a screen key to the key it is now bound to; drop decisions and declared
    candidates whose key is no longer a candidate; write. Returns what was dropped."""
    rep = {"moved": [], "stale_decisions": [], "stale_declared": []}
    for u in U.values():
        cands, _ = D2["candidates"](P, copy.deepcopy(u))
        dec = u["decisions"]; new = {}
        for k, d in dec.items():
            if k in cands: new[k] = d; continue
            m = re.fullmatch(r"screen:(.+?):([^:]+)", k)
            w = m and D2["bound"](P["screens"].get(m.group(1), {}), m.group(2))
            if w and w in cands and w not in dec and w not in new and d['decision'] == 'handled':
                new[w] = d; rep["moved"].append(f'{u["id"]} {k} -> {w}')
            else:
                rep["stale_decisions"].append(f'{u["id"]} {k} ({d["decision"]})')
        u["decisions"] = new
        for e in u.get("extensions", []):
            if "candidates" in e:
                keep = [c for c in e["candidates"] if c in cands]
                for c in e["candidates"]:
                    if c not in cands: rep["stale_declared"].append(f'{u["id"]} {e["id"]} {c}')
                if keep: e["candidates"] = keep
                else: e.pop("candidates")
    base = f"{B}{app}-v2/.journeys"
    for f in glob.glob(base + "/use-cases/*.json"): os.remove(f)
    json.dump(P, open(base + "/project.json", "w"), indent=2, ensure_ascii=False)
    for u in U.values():
        json.dump(u, open(f"{base}/use-cases/{u['id']}.json", "w"), indent=2, ensure_ascii=False)
    return rep

def bind(P, screen, **kw):
    for st, w in kw.items():
        P["screens"][screen]["states"][st.replace("_", "-")]["when"] = w
def cause(P, obj, c, *pairs):
    for f, t in pairs:
        hit = [x for x in P["objects"][obj]["transitions"] if x["from"] == f and x["to"] == t]
        assert hit, (obj, f, t)
        hit[0]["cause"] = c
def start(u, objects=None, conditions=None):
    s = u.setdefault("start", {})
    if objects is not None: s["objects"] = objects
    if conditions: s["conditions"] = conditions
def cont(u, eid, uc_id):
    e = ext(u, eid)
    old = e["end"]
    e["end"] = {"continues": uc_id}
    e["note"] = (e.get("note", "") + " " if e.get("note") else "") + f'Round 1 end: {old.get("outcome")}: {old.get("text")}'
def addc(u, eid, *keys):
    e = ext(u, eid)
    c = e.setdefault("candidates", [])
    for k in keys:
        if k not in c: c.append(k)
