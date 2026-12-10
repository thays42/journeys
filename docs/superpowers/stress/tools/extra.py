import sys, io, contextlib, runpy, collections
app = sys.argv[1]; sys.argv = ["compute.py", app]
with contextlib.redirect_stdout(io.StringIO()): g = runpy.run_path("compute.py")
P, UCS = g["P"], g["UCS"]
rc = collections.Counter(); mism = 0; nsteps = 0; condc = collections.Counter(); multi = collections.Counter()
for u in UCS:
    c = g["candidates"](u)
    for k in c:
        st = g["status"](u, k)
        if st.startswith("rule") : rc[st] += 1
        if k.startswith("condition:"): condc[k] += 1
    for sid, s, w in g["allsteps"](u):
        nsteps += 1
        if s.get("screen") and P["screens"][s["screen"]]["surface"] != s["surface"]: mism += 1
    # candidates handled by more than one extension
    ec = collections.Counter(e.get("candidate") for e in u["extensions"] if e.get("candidate"))
    for k, n in ec.items():
        if n > 1: multi[u["id"] + " " + k] = n
    # anchors: lanes per main step
    lanes = collections.Counter()
    for e in u["extensions"]:
        lanes[str(e["at"]).split(".")[0][:1] if not isinstance(e["at"], int) else str(e["at"])] += 1
    opens = collections.Counter(); noanchor = 0
    for k in c:
        if g["status"](u, k) != "open": continue
        t = k.split(":")
        if t[0] in ("condition", "persona"): opens["above 1"] += 1; continue
        a = None
        for i, s in enumerate(u["steps"]):
            if t[0] == "object" and (t[1] in s.get("objects", []) or any(x["object"] == t[1] for x in s.get("transitions", []))): a = i + 1; break
            if t[0] == "screen" and s.get("screen") == t[1]: a = i + 1; break
        if a: opens[str(a)] += 1
        else: noanchor += 1
    print(u["id"], "ext lanes", dict(lanes), "open lanes", dict(opens), "open with no main-step anchor", noanchor)
print("rule decisions", dict(rc)); print("steps on a screen declared for another surface:", mism, "of", nsteps)
print("conditions as candidates in N use cases", dict(condc)); print("candidate named by >1 extension", dict(multi))
