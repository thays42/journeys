# Layer 3: objects with states and transitions; start.objects; transitions on steps.
def T(o, f, t): return {'object': o, 'from': f, 'to': t}
P(objects={
 'hold': {'label': 'Hold', 'description': "A member's place in the queue for a title, with a pickup branch",
  'states': {'waiting': {}, 'frozen': {}, 'ready': {}, 'collected': {'final': True}, 'lapsed': {'final': True}, 'cancelled': {'final': True}},
  'transitions': [
   {'from': 'none', 'to': 'waiting'}, {'from': 'waiting', 'to': 'frozen'}, {'from': 'frozen', 'to': 'waiting', 'cause': ['actor', 'timer']},
   {'from': 'waiting', 'to': 'ready'}, {'from': 'ready', 'to': 'collected'}, {'from': 'ready', 'to': 'lapsed', 'cause': 'timer'},
   {'from': 'ready', 'to': 'waiting'}, {'from': '*', 'to': 'cancelled'}]},
 'loan': {'label': 'Loan', 'description': 'A physical item out to a member, with a due date',
  'states': {'active': {}, 'overdue': {}, 'returned': {}, 'lost': {}},
  'transitions': [
   {'from': 'none', 'to': 'active'}, {'from': 'active', 'to': 'active'}, {'from': 'active', 'to': 'overdue', 'cause': 'timer'},
   {'from': 'overdue', 'to': 'active'}, {'from': 'active', 'to': 'returned'}, {'from': 'overdue', 'to': 'returned'},
   {'from': 'overdue', 'to': 'lost', 'cause': 'timer'}, {'from': 'lost', 'to': 'returned'}, {'from': 'returned', 'to': 'active'}]},
 'eloan': {'label': 'E-book loan', 'description': 'An e-book or audiobook out to a member; ends by itself on the due date',
  'states': {'active': {}, 'ended': {'final': True}},
  'transitions': [{'from': 'none', 'to': 'active'}, {'from': 'active', 'to': 'active'}, {'from': 'active', 'to': 'ended', 'cause': ['actor', 'timer']}]},
 'licence': {'label': 'E-book licence', 'description': 'One lendable copy of an e-book; allows a fixed number of loans',
  'states': {'free': {}, 'lent': {}, 'used-up': {'final': True}},
  'transitions': [{'from': 'free', 'to': 'lent'}, {'from': 'lent', 'to': 'free', 'cause': ['actor', 'timer']},
   {'from': 'lent', 'to': 'used-up', 'cause': 'derived', 'on': 'object:eloan:ended'}, {'from': 'free', 'to': 'used-up', 'cause': 'external'}]},
 'fine': {'label': 'Fine', 'description': 'Money owed for a late or lost item',
  'states': {'owed': {}, 'pending': {}, 'disputed': {}, 'paid': {'final': True}, 'waived': {'final': True}},
  'transitions': [{'from': 'none', 'to': 'owed', 'cause': 'derived', 'on': 'object:loan:overdue'}, {'from': 'owed', 'to': 'paid'},
   {'from': 'owed', 'to': 'pending', 'cause': 'external'}, {'from': 'pending', 'to': 'paid', 'cause': 'external'}, {'from': 'pending', 'to': 'owed', 'cause': 'external'},
   {'from': 'owed', 'to': 'disputed'}, {'from': 'disputed', 'to': 'waived'}, {'from': 'disputed', 'to': 'owed'}, {'from': 'owed', 'to': 'waived'}]},
 'link': {'label': 'Family link', 'description': "A child's card shown on a parent's account",
  'states': {'pending': {}, 'linked': {}},
  'transitions': [{'from': 'none', 'to': 'linked'}, {'from': 'none', 'to': 'pending'}, {'from': 'pending', 'to': 'linked'},
   {'from': 'pending', 'to': 'none', 'cause': ['actor', 'timer']}, {'from': 'linked', 'to': 'none', 'cause': ['actor', 'timer']}]}})
def start(uc, **o): AU(uc, start={'objects': {k.replace('_', '#'): v for k, v in o.items()}})
def xstart(uc, x, **o): AX(uc, x, start={'objects': {k.replace('_', '#'): v for k, v in o.items()}})
u = 'uc-holds-01'; start(u, hold='none')
A(u, 'confirm', transitions=[T('hold', 'none', 'waiting')]); xstart(u, 'already-held', hold='waiting'); xstart(u, 'on-loan-to-me', loan='active')
A(u, 'cancel-hold-1', transitions=[T('hold', 'waiting', 'cancelled')]); A(u, 'change-branch-1', transitions=[T('hold', 'waiting', 'waiting')])
u = 'uc-holds-02'; start(u, hold='ready', loan='none')
A(u, 'done', transitions=[T('hold', 'ready', 'collected')]); A(u, 'expires-1', transitions=[T('hold', 'ready', 'lapsed')])
A(u, 'no-longer-1', transitions=[T('hold', 'ready', 'cancelled')]); A(u, 'not-on-shelf-1', transitions=[T('hold', 'ready', 'waiting')]); A(u, 'more-time-1', transitions=[T('hold', 'ready', 'ready')])
u = 'uc-holds-03'; start(u, hold='waiting')
A(u, 'confirm', transitions=[T('hold', 'waiting', 'frozen')]); A(u, 'thaw', transitions=[T('hold', 'frozen', 'waiting')])
xstart(u, 'already-ready', hold='ready'); xstart(u, 'no-holds', hold='none')
A(u, 'back-early-1', transitions=[T('hold', 'frozen', 'waiting')]); A(u, 'longer-trip-1', transitions=[T('hold', 'frozen', 'frozen')])
u = 'uc-ebook-01'; start(u, eloan='none', licence='free')
A(u, 'borrow', transitions=[T('eloan', 'none', 'active'), T('licence', 'free', 'lent')])
xstart(u, 'none-free', licence='lent'); xstart(u, 'snatched', licence='lent'); xstart(u, 'licence-used-up', licence='used-up')
A(u, 'due-1', transitions=[T('eloan', 'active', 'ended'), T('licence', 'lent', 'free')])
u = 'uc-ebook-02'; start(u, eloan='active', licence='lent')
A(u, 'confirm', transitions=[T('eloan', 'active', 'ended'), T('licence', 'lent', 'free')])
A(u, 'last-loan-1', transitions=[T('eloan', 'active', 'ended'), T('licence', 'lent', 'used-up')]); xstart(u, 'already-ended', eloan='ended', licence='free'); xstart(u, 'no-loans', eloan='none')
u = 'uc-loans-01'; start(u, loan='active')
A(u, 'renew', transitions=[T('loan', 'active', 'active')]); xstart(u, 'overdue', loan='overdue'); A(u, 'overdue-1', transitions=[T('loan', 'overdue', 'active')])
A(u, 'ignored-1', transitions=[T('loan', 'active', 'overdue'), T('fine', 'none', 'owed')])
u = 'uc-fines-01'; start(u, fine='owed')
A(u, 'done', transitions=[T('fine', 'owed', 'paid')]); A(u, 'no-answer-1', transitions=[T('fine', 'owed', 'pending')]); A(u, 'dispute-1', transitions=[T('fine', 'owed', 'disputed')])
xstart(u, 'nothing-owed', fine='none'); xstart(u, 'paid-at-desk', fine='paid')
u = 'uc-family-01'; start(u, link='none')
A(u, 'add', transitions=[T('link', 'none', 'linked')]); A(u, 'teen-1', transitions=[T('link', 'none', 'pending')]); A(u, 'teen-2', transitions=[T('link', 'pending', 'linked')])
A(u, 'teen-silent-1', transitions=[T('link', 'pending', 'none')]); A(u, 'remove-1', transitions=[T('link', 'linked', 'none')]); A(u, 'turns-18-1', transitions=[T('link', 'linked', 'none')])
u = 'uc-desk-01'; start(u, loan='none')
A(u, 'items', transitions=[T('loan', 'none', 'active')]); xstart(u, 'own-hold', hold='ready'); A(u, 'own-hold-1', transitions=[T('loan', 'none', 'active'), T('hold', 'ready', 'collected')])
xstart(u, 'held-for-other', hold_other='ready')
u = 'uc-desk-02'; start(u, loan='none')
A(u, 'items', transitions=[T('loan', 'none', 'active')]); xstart(u, 'held-for-other', hold_other='ready')
u = 'uc-desk-03'; start(u, loan='active', hold='waiting')
A(u, 'scan', transitions=[T('loan', 'active', 'returned')]); A(u, 'shelve', transitions=[T('hold', 'waiting', 'ready')])
xstart(u, 'late', loan='overdue'); A(u, 'late-1', transitions=[T('loan', 'overdue', 'returned'), T('fine', 'none', 'owed')])
xstart(u, 'no-hold', hold='none'); xstart(u, 'next-frozen', hold_first='frozen'); A(u, 'by-mistake-1', transitions=[T('loan', 'returned', 'active')])
xstart(u, 'found-after-lost', loan='lost'); A(u, 'found-after-lost-1', transitions=[T('loan', 'lost', 'returned')]); xstart(u, 'not-on-loan', loan='none')
# fixes after the first layer-3 run (walk warning; uncaused eloan renew; keys the first step could not show)
xstart('uc-holds-03', 'already-ready', hold_second='ready')
xstart('uc-loans-01', 'ebook', eloan='active'); A('uc-loans-01', 'ebook-1', transitions=[T('eloan', 'active', 'active')])
A('uc-ebook-02', 'by-mistake-1', transitions=[T('eloan#again', 'none', 'active'), T('licence', 'free', 'lent')])
AX('uc-ebook-02', 'already-ended', answers=['race:eloan:ended']); AX('uc-holds-03', 'back-early', answers=['race:hold:waiting'])
# --- extensions written at layer 3, for questions the generator raised
NX('uc-desk-03', X('never-collected', 'shelve', 'The member never collects it.', [
   S('never-collected-1', 'After 7 days the hold lapses.', 'The item appears on the morning "Clear the hold shelf" list.', actor='clock', viewer='dana', screen='Check-in', transitions=[T('hold', 'ready', 'lapsed')]),
   S('never-collected-2', 'Dana takes it off the hold shelf and scans it again.', 'It is routed to the next person waiting, or back to the shelf.', actor='dana', screen='Check-in')], ok('Shelf cleared.'), mode='after'))
NX('uc-loans-01', X('already-returned', 'open', 'She returned the book after the reminder was sent.', [
   S('already-returned-1', 'Open the old reminder.', 'My loans opens without the book; nothing to renew.', actor='maya', screen='Notification', ends={'screen': 'My loans'})], ok('Nothing to renew.'), start={'objects': {'loan': 'returned'}}))
NX('uc-fines-01', X('waived', 'open', 'Staff waived the fine.', [
   S('waived-1', 'Open My account.', 'The fine shows "Waived by the library"; it is not in the total.', actor='maya', screen='Home', ends={'screen': 'My account', 'screenState': 'nothing-owed'})], ok('Nothing to pay.'), start={'objects': {'fine': 'waived'}}))
