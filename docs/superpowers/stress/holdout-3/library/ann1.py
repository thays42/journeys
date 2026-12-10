# Layer 1: surfaces, screens with states, screen / screenState / ends on steps.
def st(*names, **special):
    d = {n: {} for n in names}
    d[names[0]]['default'] = True
    for k, v in special.items(): d[k.replace('_', '-')] = v
    return d
def scr(surface, states=None, **kw):
    d = {'surface': surface}
    if states: d['states'] = states
    d.update(kw); return d
MODE = {'ask': False}
P(surfaces={'phone': {'label': 'Phone app'}, 'web': {'label': 'Website'}, 'desk': {'label': 'Staff desk client'}, 'kiosk': {'label': 'Self-checkout kiosk'}},
  screens={
   'Home': scr('phone'),
   'Sign in': scr('phone', st('form', 'wrong'), kind='sign-in'),
   'Search': scr('phone', st('recent', 'offline', typing=MODE)),
   'Results': scr('phone', st('list', 'none', 'suggestion', 'error', loading=MODE, filtered=MODE)),
   'Title': scr('phone', st('available', 'all-out', 'signed-out', 'on-hold', 'on-loan', 'not-holdable', 'e-available', 'e-in-use', 'e-waiting', 'e-gone', 'age-restricted')),
   'Hold sheet': scr('phone', st('branches', 'estimate', 'branch-closed', 'limit', 'blocked', 'card-expired', 'age-rated', 'error')),
   'My holds': scr('phone', st('list', 'empty', 'ready', 'frozen', 'partly-frozen', 'lapsed')),
   'Freeze sheet': scr('phone', st('dates', 'some-ready', 'too-long')),
   'Notification': scr('phone', external=True),
   'Borrow sheet': scr('phone', st('length', 'borrowed', 'just-taken', 'limit', 'blocked', 'error', 'open-failed')),
   'Lender terms': scr('phone', external=True),
   'Reader': scr('phone', external=True),
   'Player': scr('phone', external=True),
   'My loans': scr('phone', st('list', 'empty', 'due-soon', 'overdue', 'renew-refused', 'no-renewals', 'renew-results', 'blocked', 'error', 'already-ended', 'return-note')),
   'Return confirm': scr('phone', st('ask', 'error'), kind='confirm'),
   'My account': scr('phone', st('owes', 'nothing-owed', 'paid', 'pending', 'under-review', 'accruing', 'family', 'lost-charge', 'too-small', 'seen-by-parent')),
   'Payment page': scr('phone', external=True),
   'Family': scr('phone', st('intro', 'children', 'pending')),
   'Add child': scr('phone', st('form', 'not-recognised', 'locked', 'adult-card', 'error')),
   'Register child': scr('phone'),
   'Family request': scr('phone', kind='prompt'),
   'Child loans': scr('phone', st('loans', 'empty', 'titles-hidden')),
   'Desk home': scr('desk'),
   'Member search': scr('desk', st('form', 'no-match')),
   'Member record': scr('desk', st('record', 'blocked', 'expired', 'lost-card', 'proxy')),
   'Checkout list': scr('desk', st('items', 'item-refused')),
   'Offline lending': scr('desk', st('lending', 'returns')),
   'Check-in': scr('desk', st('scan', 'hold-here', 'to-shelf', 'transit', 'late', 'not-on-loan', 'unknown', 'lost-found')),
   'Damage note': scr('desk'),
   'Kiosk start': scr('kiosk', st('ready', 'out-of-service')),
   'Kiosk PIN': scr('kiosk', st('entry', 'wrong', 'see-staff')),
   'Kiosk items': scr('kiosk', st('pad', 'listed', 'mismatch', 'item-refused', 'owes')),
  })
def a(uc, sid, screen=None, state=None, to=None, tostate=None):
    kw = {}
    if screen: kw['screen'] = screen
    if state: kw['screenState'] = state
    if to or tostate:
        kw['ends'] = {'screen': to or screen}
        if tostate: kw['ends']['screenState'] = tostate
    A(uc, sid, **kw)
u = 'uc-find-01'
a(u, 'open', 'Home', to='Search'); a(u, 'query', 'Search', to='Results'); a(u, 'filter', 'Results'); a(u, 'title', 'Results', to='Title')
a(u, 'no-results-1', 'Search', to='Results', tostate='none'); a(u, 'typo-1', 'Search', to='Results', tostate='suggestion')
a(u, 'catalogue-down-1', 'Search', to='Results', tostate='error'); a(u, 'scan-1', 'Search', to='Title')
a(u, 'all-out-1', 'Results', to='Title', tostate='all-out'); a(u, 'signed-out-1', 'Results', to='Title', tostate='signed-out')
a(u, 'signed-out-2', 'Sign in', to='Title'); a(u, 'child-card-1', 'Search', to='Results'); a(u, 'offline-1', 'Home', to='Search', tostate='offline')
u = 'uc-holds-01'
a(u, 'tap', 'Title', 'all-out', to='Hold sheet'); a(u, 'branch', 'Hold sheet', to='Hold sheet', tostate='estimate'); a(u, 'confirm', 'Hold sheet', 'estimate', to='My holds')
a(u, 'on-shelf-1', 'Title', 'available', to='Hold sheet'); a(u, 'limit-1', 'Hold sheet', 'estimate', tostate='limit')
a(u, 'blocked-1', 'Title', 'all-out', to='Hold sheet', tostate='blocked'); a(u, 'already-held-1', 'Title', 'on-hold'); a(u, 'on-loan-to-me-1', 'Title', 'on-loan')
a(u, 'branch-closed-1', 'Hold sheet', 'branch-closed'); a(u, 'branch-closed-2', 'Hold sheet', 'branch-closed', tostate='estimate')
a(u, 'place-fails-1', 'Hold sheet', 'estimate', tostate='error'); a(u, 'change-branch-1', 'My holds'); a(u, 'cancel-hold-1', 'My holds')
a(u, 'card-expired-1', 'Title', 'all-out', to='Hold sheet', tostate='card-expired'); a(u, 'not-holdable-1', 'Title', 'not-holdable')
a(u, 'age-rated-1', 'Hold sheet', 'estimate', tostate='age-rated')
u = 'uc-holds-02'
a(u, 'notify', 'Notification'); a(u, 'see', 'Notification', to='My holds', tostate='ready'); a(u, 'done', 'My loans')
a(u, 'no-notification-1', 'My holds', 'ready'); a(u, 'reminder-1', 'Notification'); a(u, 'expires-1', 'Notification', to='My holds', tostate='lapsed')
a(u, 'more-time-1', 'My holds', 'ready'); a(u, 'no-longer-1', 'My holds', 'ready', to='My holds'); a(u, 'proxy-1', 'My holds', 'ready')
a(u, 'wrong-branch-1', 'My holds', 'ready'); a(u, 'blocked-since-1', 'Kiosk PIN', to='Kiosk items', tostate='owes')
u = 'uc-holds-03'
a(u, 'open', 'Home', to='My holds'); a(u, 'freeze', 'My holds', to='Freeze sheet'); a(u, 'confirm', 'Freeze sheet', to='My holds', tostate='frozen'); a(u, 'thaw', 'Notification')
a(u, 'one-only-1', 'My holds', to='Freeze sheet'); a(u, 'already-ready-1', 'My holds', to='Freeze sheet', tostate='some-ready')
a(u, 'back-early-1', 'My holds', 'frozen', to='My holds'); a(u, 'longer-trip-1', 'My holds', 'frozen', to='Freeze sheet')
a(u, 'too-long-1', 'Freeze sheet', tostate='too-long'); a(u, 'turn-comes-1', 'My holds', 'frozen')
a(u, 'ebook-holds-1', 'Freeze sheet', to='My holds', tostate='partly-frozen'); a(u, 'no-holds-1', 'Home', to='My holds', tostate='empty')
u = 'uc-ebook-01'
a(u, 'tap', 'Title', 'e-available', to='Borrow sheet'); a(u, 'length', 'Borrow sheet'); a(u, 'borrow', 'Borrow sheet', tostate='borrowed'); a(u, 'read', 'Borrow sheet', 'borrowed', to='Reader')
a(u, 'none-free-1', 'Title', 'e-in-use'); a(u, 'none-free-2', 'Title', 'e-in-use', tostate='e-waiting'); a(u, 'turn-comes-1', 'Notification', to='Borrow sheet')
a(u, 'turn-missed-1', 'Notification'); a(u, 'snatched-1', 'Borrow sheet', tostate='just-taken'); a(u, 'loan-limit-1', 'Borrow sheet', tostate='limit')
a(u, 'service-down-1', 'Borrow sheet', tostate='error'); a(u, 'licence-used-up-1', 'Title', 'e-gone'); a(u, 'blocked-1', 'Title', 'e-available', to='Borrow sheet', tostate='blocked')
a(u, 'wont-open-1', 'Borrow sheet', 'borrowed', tostate='open-failed'); a(u, 'audiobook-1', 'Borrow sheet', 'borrowed', to='Player')
a(u, 'first-time-1', 'Borrow sheet', to='Lender terms'); a(u, 'first-time-2', 'Lender terms', to='Borrow sheet'); a(u, 'age-rated-1', 'Title', 'age-restricted'); a(u, 'due-1', 'My loans')
u = 'uc-ebook-02'
a(u, 'open', 'Home', to='My loans'); a(u, 'ret', 'My loans', to='Return confirm'); a(u, 'confirm', 'Return confirm', to='My loans')
a(u, 'cancel-1', 'Return confirm', to='My loans'); a(u, 'service-fails-1', 'Return confirm', tostate='error'); a(u, 'on-other-device-1', 'Return confirm', to='My loans', tostate='return-note')
a(u, 'by-mistake-1', 'Title', 'e-available', to='Borrow sheet'); a(u, 'last-loan-1', 'Return confirm', to='My loans'); a(u, 'already-ended-1', 'My loans', tostate='already-ended'); a(u, 'want-longer-1', 'My loans')
u = 'uc-loans-01'
a(u, 'remind', 'Notification'); a(u, 'open', 'Notification', to='My loans'); a(u, 'renew', 'My loans')
a(u, 'has-hold-1', 'My loans', tostate='renew-refused'); a(u, 'max-renewals-1', 'My loans', 'no-renewals'); a(u, 'overdue-1', 'My loans', 'overdue', to='My loans')
a(u, 'renew-all-1', 'My loans', tostate='renew-results'); a(u, 'blocked-1', 'My loans', tostate='blocked'); a(u, 'renew-fails-1', 'My loans', tostate='error')
a(u, 'auto-renew-1', 'Notification'); a(u, 'no-reminder-1', 'My loans', 'due-soon'); a(u, 'dvd-1', 'My loans', 'no-renewals'); a(u, 'ebook-1', 'My loans'); a(u, 'card-expiring-1', 'My loans')
u = 'uc-fines-01'
a(u, 'open', 'Home', to='My account'); a(u, 'pay', 'My account', to='Payment page'); a(u, 'enter', 'Payment page'); a(u, 'done', 'My account', 'paid')
a(u, 'declined-1', 'Payment page'); a(u, 'abandon-1', 'Payment page', to='My account'); a(u, 'pay-one-1', 'My account', to='Payment page')
a(u, 'dispute-1', 'My account', tostate='under-review'); a(u, 'still-out-1', 'Home', to='My account', tostate='accruing'); a(u, 'nothing-owed-1', 'Home', to='My account', tostate='nothing-owed')
a(u, 'no-answer-1', 'Payment page', to='My account', tostate='pending'); a(u, 'paid-at-desk-1', 'My account', tostate='nothing-owed')
a(u, 'childs-fines-1', 'Home', to='My account', tostate='family'); a(u, 'lost-item-1', 'Home', to='My account', tostate='lost-charge'); a(u, 'too-small-1', 'My account', tostate='too-small')
u = 'uc-family-01'
a(u, 'open', 'My account', to='Family'); a(u, 'add', 'Add child', to='Family', tostate='children'); a(u, 'view', 'Family', 'children', to='Child loans'); a(u, 'renew', 'Child loans')
a(u, 'wrong-pin-1', 'Add child', tostate='not-recognised'); a(u, 'no-card-1', 'Add child', to='Register child'); a(u, 'teen-1', 'Add child', to='Family', tostate='pending')
a(u, 'teen-2', 'Family request', to='Family', tostate='children'); a(u, 'teen-silent-1', 'Notification'); a(u, 'adult-card-1', 'Add child', tostate='adult-card')
a(u, 'second-parent-1', 'Add child', to='Family', tostate='children'); a(u, 'remove-1', 'Child loans', to='Family'); a(u, 'turns-18-1', 'Notification')
a(u, 'teen-privacy-1', 'Family', 'children', to='Child loans', tostate='titles-hidden'); a(u, 'child-sees-1', 'My account', 'seen-by-parent'); a(u, 'lookup-fails-1', 'Add child', tostate='error')
u = 'uc-desk-01'
a(u, 'card', 'Desk home', to='Member record'); a(u, 'items', 'Member record', to='Checkout list'); a(u, 'finish', 'Checkout list', to='Desk home')
a(u, 'no-card-1', 'Member search', to='Member record'); a(u, 'blocked-1', 'Desk home', to='Member record', tostate='blocked'); a(u, 'blocked-2', 'Member record', 'blocked', to='Member record')
a(u, 'expired-1', 'Desk home', to='Member record', tostate='expired'); a(u, 'expired-2', 'Member record', 'expired', to='Member record'); a(u, 'lost-card-1', 'Desk home', to='Member record', tostate='lost-card')
for x in ('held-for-other', 'loan-limit', 'reference', 'age-rated'): a(u, x + '-1', 'Member record', to='Checkout list', tostate='item-refused')
a(u, 'own-hold-1', 'Member record', to='Checkout list'); a(u, 'wont-scan-1', 'Member record', to='Checkout list'); a(u, 'catalogue-down-1', 'Desk home', to='Offline lending')
a(u, 'proxy-1', 'Desk home', to='Member record', tostate='proxy'); a(u, 'wrong-item-1', 'Checkout list')
u = 'uc-desk-02'
a(u, 'scan-card', 'Kiosk start', to='Kiosk PIN'); a(u, 'pin', 'Kiosk PIN', to='Kiosk items'); a(u, 'items', 'Kiosk items', tostate='listed'); a(u, 'finish', 'Kiosk items', 'listed', to='Kiosk start')
a(u, 'wrong-pin-1', 'Kiosk PIN', tostate='wrong'); a(u, 'blocked-1', 'Kiosk PIN', to='Kiosk items', tostate='owes'); a(u, 'unread-1', 'Kiosk items', tostate='mismatch')
a(u, 'held-for-other-1', 'Kiosk items', tostate='item-refused'); a(u, 'walks-away-1', 'Kiosk items', 'listed', to='Kiosk start'); a(u, 'loan-limit-1', 'Kiosk items', tostate='item-refused')
a(u, 'dvd-1', 'Kiosk items', tostate='listed'); a(u, 'out-of-service-1', 'Kiosk start', 'out-of-service'); a(u, 'expired-1', 'Kiosk PIN', tostate='see-staff')
u = 'uc-desk-03'
a(u, 'scan', 'Check-in', tostate='hold-here'); a(u, 'shelve', 'Check-in', 'hold-here')
a(u, 'no-hold-1', 'Check-in', tostate='to-shelf'); a(u, 'other-branch-1', 'Check-in', tostate='transit'); a(u, 'late-1', 'Check-in', tostate='late')
a(u, 'damaged-1', 'Check-in', to='Damage note'); a(u, 'not-on-loan-1', 'Check-in', tostate='not-on-loan'); a(u, 'not-ours-1', 'Check-in', tostate='unknown')
a(u, 'next-frozen-1', 'Check-in', tostate='hold-here'); a(u, 'parts-missing-1', 'Check-in'); a(u, 'by-mistake-1', 'Check-in', 'hold-here', to='Check-in')
a(u, 'found-after-lost-1', 'Check-in', tostate='lost-found'); a(u, 'catalogue-down-1', 'Check-in', to='Offline lending', tostate='returns')
# --- extensions written at layer 1, for questions the generator raised (backout@open in uc-loans-01; open/unreached screen states)
NX('uc-loans-01', X('ignored', 'open', 'She ignores the reminder.', [S('ignored-1', 'The due date passes.', 'The loan shows Overdue and a fine starts; she is told "Overdue: 0.30 a day".', screen='Notification', ends={'screen': 'My loans', 'screenState': 'overdue'})], fail('Overdue; a fine accrues.')))
NX('uc-ebook-02', X('no-loans', 'open', 'She has nothing on loan.', [S('no-loans-1', 'Open My loans.', '"Nothing on loan", with a link to Search.', screen='Home', ends={'screen': 'My loans', 'screenState': 'empty'})], ok('Nothing to return.')))
NX('uc-family-01', X('child-no-loans', 'view', 'Leo has nothing on loan.', [S('child-no-loans-1', 'Tap Leo.', '"Leo has nothing on loan."', screen='Family', screenState='children', ends={'screen': 'Child loans', 'screenState': 'empty'})], ok('Nothing to see.')))
NX('uc-family-01', X('locked', 'wrong-pin-1', 'It is the third wrong try.', [S('locked-1', 'Enter them again.', '"Too many tries. Try again in 15 minutes."', screen='Add child', ends={'screen': 'Add child', 'screenState': 'locked'})], fail('Locked for 15 minutes.')))
NX('uc-desk-01', X('not-found', 'no-card-1', 'No member matches the name.', [S('not-found-1', 'Search by name.', '"No member found." Dana offers to register them.', screen='Member search', ends={'screen': 'Member search', 'screenState': 'no-match'})], fail('Not lent.')))
NX('uc-find-01', X('wrong-sign-in', 'signed-out-2', 'The card number or PIN is wrong.', [S('wrong-sign-in-1', 'Sign in.', '"Card number or PIN not recognised", with "Forgot your PIN?".', screen='Sign in', ends={'screen': 'Sign in', 'screenState': 'wrong'})], retry))
