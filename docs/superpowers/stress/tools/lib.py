import json, os
def S(actor, action, response, surface, screen=None, st=None, objs=None, tr=None, note=None):
    d = {"actor": actor, "action": action, "response": response, "surface": surface}
    if screen: d["screen"] = screen
    if st: d["screenState"] = st
    if objs: d["objects"] = objs
    if tr: d["transitions"] = [{"object": o, "from": f, "to": t} for (o, f, t) in tr]
    if note: d["note"] = note
    return d
def X(id, at, when, steps, end, candidate=None, note=None):
    d = {"id": id, "at": at, "when": when}
    if candidate: d["candidate"] = candidate
    d["steps"] = steps; d["end"] = end
    if note: d["note"] = note
    return d
def R(n): return {"rejoin": n}
def OK(t): return {"outcome": "success", "text": t}
def FAIL(t): return {"outcome": "failure", "text": t}
def H(ext, by="owner"): return {"decision": "handled", "extension": ext, "by": by}
def NA(reason, by="owner", confirmed=None):
    d = {"decision": "not-applicable", "reason": reason, "by": by}
    if by == "claude": d["confirmed"] = False
    return d
def RULE(r): return {"decision": "rule", "rule": r, "by": "owner"}
def screens(spec):
    out = {}
    for name, (surface, states) in spec.items():
        out[name] = {"status": "missing", "surface": surface,
                     "states": {s: ({"label": s.replace("-", " ").capitalize(), "default": True} if i == 0 else {"label": s.replace("-", " ").capitalize()}) for i, s in enumerate(states)}}
    return out
def obj(label, desc, states, trans):
    return {"label": label, "description": desc, "states": {s: {} for s in states},
            "transitions": [{"from": f, "to": t} for f, t in trans]}
def write(app, project, ucs):
    base = f"/tmp/claude-0/s/790147121819/scratchpad/stress/{app}/.journeys"
    os.makedirs(base + "/use-cases", exist_ok=True)
    for f in os.listdir(base + "/use-cases"): os.remove(base + "/use-cases/" + f)
    json.dump(project, open(base + "/project.json", "w"), indent=2, ensure_ascii=False)
    for u in ucs:
        # auto-fill handled decisions from extension candidates (spec: filled in on accept)
        dec = {}
        for e in u.get("extensions", []):
            if e.get("candidate") and e["candidate"] not in dec: dec[e["candidate"]] = H(e["id"])
        dec.update(u.get("decisions", {})); u["decisions"] = dec
        json.dump(u, open(f"{base}/use-cases/{u['id']}.json", "w"), indent=2, ensure_ascii=False)
