# Hand classification of every candidate of two use cases.
# M = the main scenario already passes through this state     -> not-applicable
# U = sibling state that cannot arise here / another use case   -> not-applicable
# D:<ext> = same branch as an extension handled under another key -> handled
# R = real and undrafted -> left open ; G = real but the same answer everywhere (wants a rule) -> left open
from sclib import na
C = {
"uc-msg-01": """
object:message:draft M|object:message:scheduled U|object:message:sending M|object:message:sent M|object:message:failed D:2a
object:channel:public M|object:channel:private U|object:channel:shared M|object:channel:deleted U
object:notification:queued M|object:notification:suppressed D:3a|object:notification:delivered M|object:notification:read M|object:notification:cleared D:3b
object:membership:none D:1a|object:membership:invited U|object:membership:pending-approval U|object:membership:member M|object:membership:left D:1a|object:membership:removed D:1a
screen:Composer:mention-picker M|screen:Composer:send-failed D:2a|screen:Composer:uploading U|screen:Composer:upload-failed U|screen:Composer:external-warning R
screen:Channel:empty U|screen:Channel:archived D:2b|screen:Channel:preview-not-member U|screen:Channel:history-limited U|screen:Channel:offline-banner D:2a|screen:Channel:new-messages-bar M
screen:Push:dm U|screen:Push:huddle U|screen:Push:thread-reply D:5a|screen:M Thread:send-failed R
screen:Thread:empty D:4b|screen:Thread:parent-deleted U|screen:Thread:new-replies R
screen:Sidebar:unreads U|screen:Sidebar:mention-badge D:3b|screen:Sidebar:drafts D:2b|screen:Sidebar:guest-limited U
screen:M Channel:offline-banner U|screen:M Channel:queued-messages U|screen:M Channel:not-cached U
condition:notifications-off R|condition:free-plan U|condition:session-expired G|persona:gwen R""",
"uc-connect-01": """
object:channel:public M|object:channel:shared M|object:channel:deleted U
object:membership:none M|object:membership:invited M|object:membership:pending-approval M|object:membership:member M|object:membership:left U|object:membership:removed U
object:message:draft M|object:message:scheduled U|object:message:sending M|object:message:sent M|object:message:failed U|object:message:edited U
screen:Invite people:external-email M|screen:Invite people:guest-options U|screen:Invite people:sent M|screen:Invite people:plan-upsell R
screen:Email:guest-invite U|screen:Email:expiry-warning U|screen:Connect invite:awaiting-approval M
screen:Admin: Approvals:empty U|screen:Admin: Approvals:approved D:1a
screen:Composer:mention-picker U|screen:Composer:not-in-channel-warning U|screen:Composer:everyone-warning U|screen:Composer:send-failed U|screen:Composer:uploading U|screen:Composer:upload-failed U|screen:Composer:external-warning M
screen:Channel:empty U|screen:Channel:archived U|screen:Channel:preview-not-member U|screen:Channel:history-limited U|screen:Channel:offline-banner U|screen:Channel:new-messages-bar U
condition:multi-device U|condition:free-plan R|condition:session-expired G|persona:gwen R"""}
REASON = {"M": "The main scenario already passes through this state.", "U": "Cannot arise in this use case; belongs to another one."}
def parse(uc):
    out = {}
    for item in C.get(uc, "").replace("\n", "|").split("|"):
        item = item.strip()
        if item: k, c = item.rsplit(" ", 1); out[k] = c
    return out
def apply(ucs):
    for u in ucs:
        for k, c in parse(u["id"]).items():
            if c in "MU": u["decisions"][k] = na(REASON[c])
            elif c.startswith("D:"): u["decisions"][k] = {"decision": "handled", "extension": c[2:], "by": "owner"}
