import json, sys, subprocess, collections, re
import slack_dec, claude_dec
def block(app, uc, mod):
    out = subprocess.run(["python3", "derive.py", f"../{app}/.journeys", uc], capture_output=True, text=True).stdout
    sec = out.split(f"===== {uc}")[1].split("\nuse case |")[0].split("\n=====")[0]
    cls = mod.parse(uc); u = json.load(open(f"../{app}/.journeys/use-cases/{uc}.json"))
    pre = {e["candidate"]: e["id"] for e in u["extensions"] if e.get("candidate")}
    lines = ["| # | Candidate key | Anchor | Status after my pass | What it really is |", "|---|---|---|---|---|"]
    names = {"M": "noise: main scenario already passes through it", "U": "noise: cannot arise here / other use case", "D": "duplicate: second key for an extension already written",
             "S": "duplicate of another open candidate", "R": "REAL, undrafted", "G": "REAL but generic (same answer in every use case)"}
    n = 0; anch = collections.Counter()
    for l in sec.split("\n"):
        m = re.match(r"  (\S.*?) \| (\S+) \| (\S+)", l)
        if not m or not m.group(1).split(":")[0] in ("object", "screen", "condition", "persona"): continue
        k, a, st = m.groups(); n += 1; anch[a] += 1
        if k in cls: what = names[cls[k][0]]
        elif k in pre: what = "real: predicted, extension written"
        else: what = "closed by project rule"
        lines.append(f"| {n} | `{k}` | {a} | {st.replace('OPEN','**open**')} | {what} |")
    sc = sec.split("scenarios:\n")[1].rstrip()
    nc = re.search(r"extensions with no candidate key: (.*)", sec).group(1)
    return "\n".join(lines) + f"\n\nLanes per anchor on the Map (candidates only): {dict(anch)}\n\nExtensions the candidate rule did not predict: {nc}\n\nDerived scenarios:\n\n```\n{sc}\n```\n"
if __name__ == "__main__":
    app, uc = sys.argv[1], sys.argv[2]
    print(block(app, uc, slack_dec if app == "slack" else claude_dec))
