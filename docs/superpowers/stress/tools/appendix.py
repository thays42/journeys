import sys, json, io, contextlib, runpy, collections
app, ids = sys.argv[1], sys.argv[2:]
sys.argv = ["compute.py", app]
with contextlib.redirect_stdout(io.StringIO()): g = runpy.run_path("compute.py")
cat = json.load(open("verdicts.json"))
for u in g["UCS"]:
    if u["id"] not in ids: continue
    c = g["candidates"](u)
    print(f"\n### {u['id']}: {u['title']}\n")
    print(f"Candidates: {len(c)}. Status is what the spec's rule gives after my triage was written into `decisions`; Verdict is my own judgement of the candidate.\n")
    print("| # | Candidate | Status per spec | Verdict |\n|---|---|---|---|")
    tally = collections.Counter()
    for i, k in enumerate(c):
        st = g["status"](u, k); v = cat.get(u["id"] + "|" + k)
        if v is None: v = "decided by a project rule" if st.startswith("rule") and k not in u["decisions"] else "handled when the extensions were written"
        tally[v] += 1
        print(f"| {i+1} | `{k}` | {st} | {v} |")
    print("\nTally: " + "; ".join(f"{v}: {n}" for v, n in tally.most_common()) + ".\n")
    print("Derived scenarios (" + str(len(u["extensions"]) + 1) + "):\n\n```")
    for sid, (path, end) in g["scenarios"](u).items(): print(f"{sid:7} {' → '.join(path)}   ⇒ {end}")
    print("```")
