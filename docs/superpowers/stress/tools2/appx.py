from verdicts2 import tables
import sys
app, out = sys.argv[1], sys.argv[2]
s = "\n## Appendix: every revision-2 candidate of the two hand-classified use cases\n\nStatus is what `derive2.py` gives on the upgraded files. \"derived\" means no decision and no `candidates` entry: the status comes only from an extension step showing that state.\n"
for (a, uc), (title, rows, tally, undec, n) in tables().items():
    if a != app: continue
    s += f"\n### {uc}: {title} ({n} candidates)\n\n| # | Anchor | Candidate | Status | Verdict |\n|---|---|---|---|---|\n" + "\n".join(rows) + "\n\nTally: " + "; ".join(f"{k}: {v}" for k, v in tally.items()) + ".\n"
open(out, "a").write(s)
