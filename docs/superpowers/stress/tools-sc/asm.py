import re, sys, tables, slack_dec, claude_dec
tpl, out = sys.argv[1], sys.argv[2]
t = open(tpl).read()
def rep(m):
    app, uc = m.group(1), m.group(2)
    return tables.block(app, uc, slack_dec if app == "slack" else claude_dec)
open(out, "w").write(re.sub(r"@@(\S+) (\S+)@@", rep, t))
