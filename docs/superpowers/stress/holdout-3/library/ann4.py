# Layer 4: conditions (rules and decisions are written at triage).
P(conditions={
 'offline': {'label': 'Phone has no connection', 'surfaces': ['phone']},
 'signed-out': {'label': 'Signed out, or the session expired', 'surfaces': ['phone', 'web']},
 'notifications-off': {'label': 'Notifications off or email undeliverable', 'concerns': ['actor:notifier']},
 'blocked': {'label': 'Fines over the borrowing limit', 'concerns': ['object:hold', 'object:loan', 'object:eloan']},
 'card-expired': {'label': 'Membership expired', 'concerns': ['object:hold', 'object:loan', 'object:eloan']},
 'card-type': {'label': 'Card type', 'values': ['adult', 'child'], 'concerns': ['object:hold', 'object:loan', 'object:eloan']}})
for uc, x, k in [
 ('uc-find-01', 'offline', 'offline'), ('uc-find-01', 'signed-out', 'signed-out'),
 ('uc-holds-01', 'blocked', 'blocked'), ('uc-holds-01', 'card-expired', 'card-expired'), ('uc-holds-01', 'age-rated', 'card-type=child'),
 ('uc-holds-02', 'no-notification', 'notifications-off'), ('uc-holds-02', 'blocked-since', 'blocked'),
 ('uc-ebook-01', 'blocked', 'blocked'), ('uc-ebook-01', 'age-rated', 'card-type=child'),
 ('uc-loans-01', 'blocked', 'blocked'), ('uc-loans-01', 'no-reminder', 'notifications-off'),
 ('uc-desk-01', 'blocked', 'blocked'), ('uc-desk-01', 'expired', 'card-expired'), ('uc-desk-01', 'age-rated', 'card-type=child'),
 ('uc-desk-02', 'blocked', 'blocked'), ('uc-desk-02', 'expired', 'card-expired')]:
    AX(uc, x, on='condition:' + k)
# --- extension written at layer 4, for condition:card-type=child in uc-desk-02
NX('uc-desk-02', X('age-rated', 'items', "An adult-rated DVD on a child's card.", [
   S('age-rated-1', 'Place the items.', 'The DVD shows in red: "Needs an adult card. Please see staff."', screen='Kiosk items', ends={'screen': 'Kiosk items', 'screenState': 'item-refused'})], nxt, on='condition:card-type=child'))
