from lib import *
p, U = load()
def T(spec):
    out = []
    for t in spec:
        f, to, *rest = t
        d = {'from': f, 'to': to}
        if rest:
            c = rest[0]
            d['cause'] = c
            if len(rest) > 1: d['on'] = rest[1]
        out.append(d)
    return out
TP = 'object:transaction:posted'
p['objects'] = {
 'connection': {'label': 'Bank connection', 'description': 'Consent through the aggregator to read one bank', 'mode': True,
   'states': {'active': {}, 'expired': {}, 'revoked': {}},
   'transitions': T([('none', 'active'), ('active', 'expired', 'timer'), ('expired', 'active'), ('active', 'revoked', 'external'), ('revoked', 'active'), ('*', 'none')])},
 'account': {'label': 'Account', 'description': 'A linked bank account; shared with the household or private to one member',
   'states': {'shared': {}, 'private': {}, 'closed': {'final': True}},
   'transitions': T([('none', 'shared'), ('none', 'private'), ('shared', 'private'), ('private', 'shared'), ('shared', 'closed', 'external'), ('private', 'closed', 'external'), ('*', 'none')])},
 'transaction': {'label': 'Transaction', 'description': 'One imported or hand-entered movement of money',
   'states': {'pending': {}, 'posted': {}, 'hidden': {}, 'excluded': {}, 'refunded': {}, 'dropped': {'final': True}},
   'transitions': T([('none', 'pending', 'external'), ('none', 'posted', 'external'), ('pending', 'posted', 'external'), ('pending', 'dropped', 'external'), ('posted', 'hidden'), ('hidden', 'posted'),
                     ('posted', 'excluded'), ('excluded', 'posted'), ('posted', 'refunded', 'external')])},
 'category': {'label': 'Category of a transaction', 'description': 'Guessed by the categoriser until a member confirms or changes it',
   'states': {'guessed': {}, 'uncategorised': {}, 'confirmed': {}},
   'transitions': T([('none', 'guessed'), ('none', 'uncategorised'), ('guessed', 'confirmed'), ('uncategorised', 'confirmed'), ('confirmed', 'confirmed')])},
 'split': {'label': 'Split', 'description': 'Who shares one expense and in what parts',
   'states': {'open': {}, 'disputed': {}, 'settled': {}},
   'transitions': T([('none', 'open'), ('open', 'disputed'), ('disputed', 'open'), ('open', 'open'), ('open', 'none'), ('disputed', 'none'), ('open', 'settled'), ('settled', 'open', 'derived', 'object:transaction:refunded')])},
 'settlement': {'label': 'Settlement', 'description': 'One payment between two members that clears their balance',
   'states': {'claimed': {}, 'confirmed': {}, 'rejected': {}},
   'transitions': T([('none', 'claimed'), ('claimed', 'confirmed', ['actor', 'external']), ('claimed', 'rejected'), ('none', 'confirmed'), ('rejected', 'claimed')])},
 'budget': {'label': 'Budget', 'description': 'A monthly limit for one category, and where spending stands against it',
   'states': {'under': {}, 'close': {}, 'over': {}},
   'transitions': T([('none', 'under'), ('none', 'over'), ('under', 'close', 'derived', TP), ('under', 'over', 'derived', TP), ('close', 'over', 'derived', TP), ('close', 'under', ['derived', 'timer'], 'object:transaction:refunded'),
                     ('over', 'under', ['derived', 'timer'], 'object:transaction:refunded'), ('over', 'close', 'derived', 'object:transaction:refunded'), ('under', 'under'), ('*', 'none')])},
 'bill': {'label': 'Bill', 'description': 'One planned payment with a due date',
   'states': {'planned': {}, 'paid': {}, 'overdue': {}, 'ended': {'final': True}},
   'transitions': T([('none', 'planned'), ('planned', 'paid', ['derived', 'actor'], TP), ('planned', 'overdue', 'timer'), ('overdue', 'paid', ['derived', 'actor'], TP), ('paid', 'planned'), ('planned', 'ended'), ('paid', 'ended'), ('overdue', 'ended')])},
 'invite': {'label': 'Invite', 'states': {'sent': {}, 'accepted': {'final': True}, 'expired': {}, 'cancelled': {'final': True}, 'declined': {'final': True}},
   'transitions': T([('none', 'sent'), ('sent', 'accepted'), ('sent', 'expired', 'timer'), ('sent', 'cancelled'), ('sent', 'declined'), ('expired', 'sent')])},
 'member': {'label': 'Member', 'description': 'A person in the household; one of them is admin',
   'states': {'member': {}, 'admin': {}, 'gone': {'final': True}},
   'transitions': T([('none', 'member'), ('member', 'admin'), ('admin', 'member'), ('member', 'gone'), ('admin', 'gone')])},
}
BIND = {('Transaction detail', 'pending'): 'transaction:pending', ('Transaction detail', 'hidden-duplicate'): 'transaction:hidden', ('Transaction detail', 'split'): 'split:open',
        ('Accounts', 'expired'): 'connection:expired', ('Accounts', 'closed'): 'account:closed', ('Bill detail', 'overdue'): 'bill:overdue', ('Bill detail', 'paid'): 'bill:paid', ('Bill detail', 'ended'): 'bill:ended',
        ('Balances', 'disputed'): 'split:disputed', ('Balances', 'waiting'): 'settlement:claimed', ('Budget detail', 'over'): 'budget:over', ('Budget detail', 'close'): 'budget:close',
        ('Account settings', 'private'): 'account:private', ('Household', 'invite-expired'): 'invite:expired', ('Invite page', 'expired'): 'invite:expired', ('Invite page', 'cancelled'): 'invite:cancelled'}
for (sc, st), k in BIND.items(): p['screens'][sc]['states'][st]['when'] = 'object:' + k
def tr(uc, sid, *ts):
    step(U[uc], sid)['transitions'] = [dict(object=o, **({'from': f} if f is not None else {}), to=t) for o, f, t in ts]
def start(uc, **objs): U[uc].setdefault('start', {})['objects'] = objs
def xstart(uc, eid, **objs): ext(U[uc], eid)['start'] = {'objects': objs}
N = 'none'
start('uc-accounts-01', connection=N, account=N)
tr('uc-accounts-01', 'consent', ('connection', N, 'active')); tr('uc-accounts-01', 'choose', ('account', N, 'shared')); tr('uc-accounts-01', 'import', ('transaction', N, 'posted'), ('category', N, 'guessed'))
start('uc-accounts-02', connection='active', account='shared')
tr('uc-accounts-02', 'expire', ('connection', 'active', 'expired')); tr('uc-accounts-02', 'consent', ('connection', 'expired', 'active')); tr('uc-accounts-02', 'backfill', ('transaction', N, 'posted'), ('category', N, 'guessed'))
tr('uc-accounts-02', 'closed-1', ('account', 'shared', 'closed'))
U['uc-accounts-02']['extensions'].append(X('revoked', 'expire', 'The member withdraws consent at the bank, or the bank drops the connection, before the 90 days are up.', [('The aggregator reports the consent is gone.', "The account shows 'Connection lost'; the member is told as for an expiry.")], 'next'))
step(U['uc-accounts-02'], 'revoked-1').update(actor='aggregator', viewer='dan', screen='Accounts', screenState='lost')
p['screens']['Accounts']['states']['lost'] = {'label': 'Connection lost', 'when': 'object:connection:revoked'}
tr('uc-accounts-02', 'revoked-1', ('connection', 'active', 'revoked'))
start('uc-accounts-03', account='shared'); tr('uc-accounts-03', 'confirm', ('account', 'shared', 'private'))
xstart('uc-accounts-03', 'share', account='private'); tr('uc-accounts-03', 'share-1', ('account', 'private', 'shared'))
start('uc-tx-01', transaction='posted', category='guessed'); tr('uc-tx-01', 'fix', ('category', 'guessed', 'confirmed'))
tr('uc-tx-01', 'dup-1', ('transaction', 'posted', 'hidden')); tr('uc-tx-01', 'transfer-1', ('transaction', 'posted', 'excluded')); tr('uc-tx-01', 'refund-1', ('transaction#original', 'posted', 'refunded'))
xstart('uc-tx-01', 'pending', transaction='pending'); xstart('uc-tx-01', 'posted', transaction='pending'); tr('uc-tx-01', 'posted-1', ('transaction', 'pending', 'posted'))
xstart('uc-tx-01', 'no-guess', category='uncategorised'); xstart('uc-tx-01', 'refund', **{'transaction#original': 'posted'})
U['uc-tx-01']['extensions'].append(X('dropped', 'look', 'A pending one never posts: a hold is released.', [('The bank drops the pending transaction.', 'It disappears from the list and from budget totals; a category or split set on it goes with it.')], ('ok', 'Gone.'), start={'objects': {'transaction': 'pending'}}))
step(U['uc-tx-01'], 'dropped-1').update(actor='bank', viewer='priya', screen='Transactions'); tr('uc-tx-01', 'dropped-1', ('transaction', 'pending', 'dropped'))
start('uc-split-01', transaction='posted', split=N); tr('uc-split-01', 'save', ('split', N, 'open'))
tr('uc-split-01', 'dispute-1', ('split', 'open', 'disputed')); tr('uc-split-01', 'edit-1', ('split', 'open', 'open')); tr('uc-split-01', 'refunded-1', ('transaction', 'posted', 'refunded'))
xstart('uc-split-01', 'pending', transaction='pending'); xstart('uc-split-01', 'cash', transaction=N)
start('uc-split-02', split='open', settlement=N); tr('uc-split-02', 'pay', ('settlement', N, 'claimed')); tr('uc-split-02', 'confirm', ('settlement', 'claimed', 'confirmed'), ('split', 'open', 'settled'))
tr('uc-split-02', 'owed-marks-1', ('settlement', N, 'confirmed'), ('split', 'open', 'settled')); tr('uc-split-02', 'imported-1', ('settlement', 'claimed', 'confirmed'), ('split', 'open', 'settled'))
tr('uc-split-02', 'not-received-1', ('settlement', 'claimed', 'rejected')); tr('uc-split-02', 'new-split-1', ('split#new', N, 'open')); xstart('uc-split-02', 'nothing', split='settled')
start('uc-budget-01', budget=N); tr('uc-budget-01', 'save', ('budget', N, 'under'))
xstart('uc-budget-01', 'exists', budget='under'); tr('uc-budget-01', 'exists-1', ('budget', 'under', 'under'))
e = ext(U['uc-budget-01'], 'already-over'); e.pop('mode'); tr('uc-budget-01', 'already-over-1', ('budget', N, 'over'))
tr('uc-budget-01', 'remove-1', ('budget', 'under', N))
start('uc-budget-02', budget='under'); tr('uc-budget-02', 'import', ('transaction', N, 'posted'), ('budget', 'under', 'close'))
tr('uc-budget-02', 'over-1', ('transaction', N, 'posted'), ('budget', 'under', 'over')); tr('uc-budget-02', 'drops-1', ('budget', 'close', 'under')); tr('uc-budget-02', 'over-later-1', ('budget', 'close', 'over')); tr('uc-budget-02', 'month-end-1', ('budget', 'close', 'under'))
start('uc-bills-01', bill=N); tr('uc-bills-01', 'details', ('bill', N, 'planned')); tr('uc-bills-01', 'pay', ('bill', 'planned', 'paid')); tr('uc-bills-01', 'next', ('bill#next', N, 'planned'))
tr('uc-bills-01', 'overdue-1', ('bill', 'planned', 'overdue')); tr('uc-bills-01', 'by-hand-1', ('bill', 'planned', 'paid')); tr('uc-bills-01', 'unmatch-1', ('bill', 'paid', 'planned')); tr('uc-bills-01', 'stop-1', ('bill', 'paid', 'ended'))
U['uc-bills-01']['extensions'].append(X('late', 'overdue-1', 'The payment arrives after the due date.', [('The payment imports.', "The bill shows 'Paid 3 days late'.")], ('ok', 'Paid late.'), 'after'))
step(U['uc-bills-01'], 'late-1').update(actor='system', viewer='priya', screen='Bill detail', screenState='paid'); tr('uc-bills-01', 'late-1', ('bill', 'overdue', 'paid'))
start('uc-household-01', invite=N, member=N); tr('uc-household-01', 'email', ('invite', N, 'sent')); tr('uc-household-01', 'join', ('invite', 'sent', 'accepted'), ('member', N, 'member'))
tr('uc-household-01', 'no-answer-1', ('invite', 'sent', 'expired')); tr('uc-household-01', 'cancel-1', ('invite', 'sent', 'cancelled')); tr('uc-household-01', 'decline-1', ('invite', 'sent', 'declined')); xstart('uc-household-01', 'expired-link', invite='expired')
start('uc-household-02', member='member', account='shared', connection='active')
tr('uc-household-02', 'confirm', ('member', 'member', 'gone'), ('connection', 'active', N), ('account', 'shared', N))
xstart('uc-household-02', 'last-admin', member='admin'); xstart('uc-household-02', 'owes', split='open')
save(p, U); snap(3)
