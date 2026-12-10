# Layer 2: people and systems.
PROJECT['personas']['maya']['roles'] = ['member', 'guardian']
PROJECT['personas']['leo']['roles'] = ['member']
PROJECT['personas']['dana']['roles'] = ['staff']
P(actors={
  'catalogue': {'label': "Catalogue system (the library's)", 'kind': 'external', 'askOnce': True},
  'lender': {'label': 'E-book lending service', 'kind': 'external'},
  'payments': {'label': 'Payment provider', 'kind': 'external'},
  'notifier': {'label': 'Push and email delivery', 'kind': 'external'},
  'clock': {'label': 'Clock', 'kind': 'timer'},
  'partner': {'label': "Maya's partner", 'kind': 'person'}})
for s in ('Desk home', 'Member search', 'Member record', 'Checkout list', 'Offline lending', 'Check-in', 'Damage note'): PROJECT['screens'][s]['requires'] = 'staff'
u = 'uc-find-01'
A(u, 'open', actor='maya'); A(u, 'query', uses=['catalogue'], inputs=['query']); A(u, 'filter', optional=True); A(u, 'title', uses=['catalogue'])
AX(u, 'catalogue-down', answers=['external:catalogue']); AX(u, 'no-results', answers=['input:query@query']); AX(u, 'typo', answers=['input:query@query'])
u = 'uc-holds-01'
A(u, 'tap', actor='maya'); A(u, 'confirm', uses=['catalogue']); AX(u, 'place-fails', answers=['external:catalogue'])
u = 'uc-holds-02'
A(u, 'notify', actor='notifier', viewer='maya'); A(u, 'see', actor='maya'); A(u, 'go', actor='maya'); A(u, 'done', actor='system', viewer='maya')
A(u, 'no-notification-1', actor='system', viewer='maya'); A(u, 'reminder-1', actor='clock', viewer='maya', uses=['notifier']); A(u, 'expires-1', actor='clock', viewer='maya')
A(u, 'proxy-1', actor='partner', viewer='maya'); A(u, 'more-time-1', actor='maya'); A(u, 'no-longer-1', actor='maya'); A(u, 'not-on-shelf-1', actor='maya'); A(u, 'wrong-branch-1', actor='maya'); A(u, 'blocked-since-1', actor='maya')
AX(u, 'no-notification', answers=['external:notifier@notify']); AX(u, 'expires', answers=['silent:maya@see'])
u = 'uc-holds-03'
A(u, 'open', actor='maya'); A(u, 'freeze', inputs=['until']); A(u, 'confirm', uses=['catalogue']); A(u, 'thaw', actor='clock', viewer='maya', uses=['notifier'])
A(u, 'back-early-1', actor='maya'); A(u, 'longer-trip-1', actor='maya'); A(u, 'turn-comes-1', actor='system', viewer='maya'); A(u, 'ebook-holds-1', uses=['lender'])
AX(u, 'too-long', answers=['input:until@freeze']); AX(u, 'ebook-holds', answers=['external:lender@confirm'])
u = 'uc-ebook-01'
A(u, 'tap', actor='maya'); A(u, 'borrow', uses=['lender']); A(u, 'read', uses=['lender'])
A(u, 'turn-comes-1', actor='notifier', viewer='maya'); A(u, 'turn-missed-1', actor='clock', viewer='maya'); A(u, 'due-1', actor='clock', viewer='maya')
AX(u, 'service-down', answers=['external:lender@borrow']); AX(u, 'wont-open', answers=['external:lender@read'])
u = 'uc-ebook-02'
A(u, 'open', actor='maya'); A(u, 'confirm', uses=['lender']); AX(u, 'service-fails', answers=['external:lender@confirm']); AX(u, 'cancel', answers=['backout@confirm'])
u = 'uc-loans-01'
A(u, 'remind', actor='clock', viewer='maya', uses=['notifier']); A(u, 'open', actor='maya'); A(u, 'renew', uses=['catalogue'])
A(u, 'auto-renew-1', actor='system', viewer='maya'); A(u, 'no-reminder-1', actor='system', viewer='maya'); A(u, 'ignored-1', actor='clock', viewer='maya')
AX(u, 'renew-fails', answers=['external:catalogue']); AX(u, 'no-reminder', answers=['external:notifier@remind']); AX(u, 'ignored', answers=['silent:maya@open', 'backout@open'])
u = 'uc-fines-01'
A(u, 'open', actor='maya'); A(u, 'enter', inputs=['card'], uses=['payments']); A(u, 'done', actor='system', viewer='maya')
AX(u, 'declined', answers=['input:card@enter', 'external:payments@enter']); AX(u, 'no-answer', answers=['external:payments@enter']); AX(u, 'abandon', answers=['backout@enter'])
u = 'uc-family-01'
AU(u, personas=['maya', 'leo'])
A(u, 'open', actor='maya'); A(u, 'add', inputs=['card-number', 'pin'], uses=['catalogue'], requires='guardian'); A(u, 'renew', optional=True, uses=['catalogue'])
A(u, 'teen-2', actor='leo#teen'); A(u, 'teen-silent-1', actor='clock', viewer='maya'); A(u, 'turns-18-1', actor='clock', viewer='maya'); A(u, 'child-sees-1', actor='leo')
A(u, 'remove-1', actor='maya'); A(u, 'teen-privacy-1', actor='maya')
AX(u, 'wrong-pin', answers=['input:card-number@add', 'input:pin@add']); AX(u, 'lookup-fails', answers=['external:catalogue'])
u = 'uc-desk-01'
A(u, 'card', actor='dana', uses=['catalogue']); A(u, 'blocked-2', requires='supervisor'); AX(u, 'catalogue-down', answers=['external:catalogue'])
u = 'uc-desk-02'
A(u, 'scan-card', actor='maya', uses=['catalogue']); A(u, 'pin', inputs=['pin']); AX(u, 'wrong-pin', answers=['input:pin@pin']); AX(u, 'out-of-service', answers=['external:catalogue'])
u = 'uc-desk-03'
A(u, 'scan', actor='dana', uses=['catalogue']); A(u, 'shelve', uses=['notifier']); AX(u, 'catalogue-down', answers=['external:catalogue'])
# --- extension written at layer 2, for permission:guardian@add
NX('uc-family-01', X('child-tries', 'add', "The app is signed in with a child's card.", [S('child-tries-1', 'Leo opens My account.', 'Family is not offered on a child card; he sees "Maya can see your loans" if he is on hers.', actor='leo', screen='My account', screenState='seen-by-parent')], fail('Children cannot add cards.'), answers=['permission:guardian@add']))
