import json, os
def s(actor, action, response, surface, screen=None, st=None, o=None, t=None, note=None):
    d = {"actor": actor, "action": action, "response": response, "surface": surface}
    if screen: d["screen"] = screen
    if st: d["screenState"] = st
    if o: d["objects"] = o
    if t:
        d["transitions"] = []
        for x in t:
            ob, r = x.split(":"); f, to = r.split(">")
            d["transitions"].append({"object": ob, "from": f, "to": to})
    if note: d["note"] = note
    return d
def x(id, at, when, steps, end, cand=None):
    d = {"id": id, "at": at, "when": when}
    if cand: d["candidate"] = cand
    d["steps"] = steps
    if isinstance(end, (int,)) or (isinstance(end, str) and end[0].isdigit()):
        d["end"] = {"rejoin": end}
    else:
        o, txt = end.split("|", 1); d["end"] = {"outcome": o, "text": txt}
    return d
def obj(label, desc, states, trans):
    return {"label": label, "description": desc, "states": {k: {} for k in states.split()},
            "transitions": [{"from": a.split(">")[0], "to": a.split(">")[1]} for a in trans.split()]}
def scr(surface, states, desc=None):
    names = states.split()
    d = {"status": "missing", "surface": surface, "states": {}}
    if desc: d["description"] = desc
    for i, n in enumerate(names):
        d["states"][n] = {"label": n.replace("-", " ").capitalize()}
        if i == 0: d["states"][n]["default"] = True
    return d
def write(root, project, ucs):
    os.makedirs(root + "/use-cases", exist_ok=True)
    json.dump(project, open(root + "/project.json", "w"), indent=2, ensure_ascii=False)
    for u in ucs:
        dec = u.setdefault("decisions", {})
        for e in u.get("extensions", []):
            if e.get("candidate") and e["candidate"] not in dec:
                dec[e["candidate"]] = {"decision": "handled", "extension": e["id"], "by": "owner"}
        json.dump(u, open(f"{root}/use-cases/{u['id']}.json", "w"), indent=2, ensure_ascii=False)
def na(reason, claude=False):
    d = {"decision": "not-applicable", "reason": reason, "by": "claude" if claude else "owner"}
    if claude: d["confirmed"] = False
    return d
def rule(r): return {"decision": "rule", "rule": r, "by": "owner"}
