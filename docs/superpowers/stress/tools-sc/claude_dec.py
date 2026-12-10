# Same codes as slack_dec.py, plus S = same branch as another candidate that is still open (a second key for one question) -> not-applicable
from sclib import na
C = {
"uc-chat-01": """
object:attachment:uploading M|object:attachment:processing M|object:attachment:ready M|object:attachment:removed U
object:conversation:new M|object:conversation:active M|object:conversation:deleted U
object:response:thinking M|object:response:streaming M|object:response:awaiting-tool U|object:response:complete M|object:response:errored D:3b|object:response:cut-off U
object:quota:ok M|object:quota:warning G|object:quota:extra-usage U
screen:Composer:uploading M|screen:Composer:with-attachments M|screen:Composer:attachment-rejected D:1a|screen:Composer:editing-earlier U|screen:Composer:disabled-limit D:2a|screen:Composer:disabled-offline R
screen:Chat:thinking M|screen:Chat:streaming M|screen:Chat:complete M|screen:Chat:stopped D:3a|screen:Chat:error D:3b|screen:Chat:limit-warning S|screen:Chat:limit-reached D:2a|screen:Chat:length-warning D:2c|screen:Chat:tool-running U|screen:Chat:branched D:4a
screen:Model picker:plan-locked D:2b|condition:free-plan D:2b|condition:org-policy R|persona:tom U""",
"uc-tool-01": """
object:connector:available M|object:connector:connecting M|object:connector:connected M
object:tool-call:proposed M|object:tool-call:awaiting-permission M|object:tool-call:running M|object:tool-call:succeeded M|object:tool-call:failed D:5c
object:response:thinking M|object:response:streaming M|object:response:awaiting-tool M|object:response:complete M|object:response:stopped R|object:response:errored G|object:response:cut-off U|object:response:superseded U
screen:Connectors:oauth-pending M|screen:Connectors:needs-reauth D:5c|screen:Connectors:admin-disabled D:1a|screen:Permission prompt:org-blocked R
screen:Chat:thinking M|screen:Chat:streaming M|screen:Chat:complete M|screen:Chat:stopped S|screen:Chat:error S|screen:Chat:limit-warning G|screen:Chat:limit-reached U|screen:Chat:length-warning R|screen:Chat:tool-running M|screen:Chat:branched U
screen:OS notification:permission-needed D:5b|screen:OS notification:limit-reset U
condition:free-plan R|condition:org-policy D:1a|persona:tom D:1a"""}
REASON = {"M": "The main scenario already passes through this state.", "U": "Cannot arise in this use case; belongs to another one.", "S": "Same question as another open candidate of this use case."}
def parse(uc):
    out = {}
    for item in C.get(uc, "").replace("\n", "|").split("|"):
        item = item.strip()
        if item: k, c = item.rsplit(" ", 1); out[k] = c
    return out
def apply(ucs):
    for u in ucs:
        for k, c in parse(u["id"]).items():
            if c in "MUS": u["decisions"][k] = na(REASON[c])
            elif c.startswith("D:"): u["decisions"][k] = {"decision": "handled", "extension": c[2:], "by": "owner"}
