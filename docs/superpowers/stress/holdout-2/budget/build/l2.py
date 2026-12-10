from lib import *
p, U = load()
p['personas'] = {
 'priya': {'label': 'Priya', 'description': 'Set the household up; pays most shared bills', 'roles': ['admin', 'member']},
 'dan': {'label': 'Dan', 'description': "Priya's partner; has his own accounts, one of them private", 'roles': ['member']},
 'noor': {'label': 'Noor', 'description': 'A housemate about to join; not a member yet'},
}
p['actors'] = {
 'aggregator': {'label': 'Bank aggregator', 'kind': 'external'},
 'bank': {'label': 'The bank', 'kind': 'external'},
 'categoriser': {'label': 'Auto-categoriser', 'kind': 'agent'},
 'push': {'label': 'Push notifications', 'kind': 'external'},
 'email': {'label': 'Email', 'kind': 'external'},
 'clock': {'label': 'Clock', 'kind': 'timer'},
}
p['screens']['Invite form']['requires'] = 'admin'
PERS = {'uc-accounts-01': ['dan'], 'uc-accounts-02': ['dan', 'priya'], 'uc-accounts-03': ['dan', 'priya'], 'uc-tx-01': ['priya', 'dan'], 'uc-split-01': ['priya', 'dan'], 'uc-split-02': ['priya', 'dan'],
        'uc-budget-01': ['priya', 'dan'], 'uc-budget-02': ['priya', 'dan'], 'uc-bills-01': ['priya', 'dan'], 'uc-household-01': ['priya', 'noor'], 'uc-household-02': ['priya', 'dan']}
for k, v in PERS.items(): U[k]['personas'] = v
def S(uc, sid, **kw):
    s = step(U[uc], sid)
    for k, v in kw.items(): s[k] = v
# accounts-01
S('uc-accounts-01', 'add', actor='dan'); S('uc-accounts-01', 'bank', uses=['aggregator']); S('uc-accounts-01', 'consent', uses=['bank', 'aggregator'])
S('uc-accounts-01', 'import', actor='system', viewer='dan', uses=['aggregator', 'categoriser'])
# accounts-02
S('uc-accounts-02', 'expire', actor='aggregator', viewer='dan'); S('uc-accounts-02', 'notify', actor='system', uses=['push'])
S('uc-accounts-02', 'open', actor='dan'); S('uc-accounts-02', 'consent', uses=['bank', 'aggregator'])
S('uc-accounts-02', 'backfill', actor='system', viewer='dan', uses=['aggregator', 'categoriser'])
S('uc-accounts-02', 'ignored-1', actor='priya'); S('uc-accounts-02', 'dupes-1', actor='system', viewer='dan')
# accounts-03
S('uc-accounts-03', 'open', actor='dan'); S('uc-accounts-03', 'confirm', views=[{'viewer': 'priya', 'surface': 'phone', 'screen': 'Accounts'}])
S('uc-accounts-03', 'budgets-1', actor='priya'); S('uc-accounts-03', 'admin-1', actor='priya')
# tx-01
S('uc-tx-01', 'open', actor='priya', uses=['categoriser']); S('uc-tx-01', 'always', optional=True)
S('uc-tx-01', 'posted-1', actor='bank', viewer='priya')
U['uc-tx-01']['extensions'].append(X('no-guess', 'open', 'The categoriser has no guess for a merchant it has not seen.', [('Open To review.', "The transaction shows 'Uncategorised' at the top; it counts in no budget until someone picks.")], 'next'))
# split-01
S('uc-split-01', 'pick', actor='priya'); S('uc-split-01', 'who', inputs=['shares']); S('uc-split-01', 'save', uses=['push'])
S('uc-split-01', 'seen', actor='dan'); S('uc-split-01', 'refunded-1', actor='system', viewer='priya')
# split-02
S('uc-split-02', 'open', actor='priya'); S('uc-split-02', 'pay', inputs=['amount'], uses=['push']); S('uc-split-02', 'confirm', actor='dan')
S('uc-split-02', 'owed-marks-1', actor='dan'); S('uc-split-02', 'imported-1', actor='system', viewer='priya', uses=['aggregator'])
S('uc-split-02', 'no-confirm-1', actor='clock', viewer='priya', uses=['push']); S('uc-split-02', 'not-received-1', actor='dan'); S('uc-split-02', 'new-split-1', actor='dan')
# budget-01
S('uc-budget-01', 'open', actor='priya'); S('uc-budget-01', 'amount', inputs=['amount']); S('uc-budget-01', 'alert', optional=True)
S('uc-budget-01', 'save', views=[{'viewer': 'dan', 'surface': 'phone', 'screen': 'Budgets'}])
# budget-02
S('uc-budget-02', 'import', actor='system', viewer='priya', uses=['aggregator', 'categoriser']); S('uc-budget-02', 'alert', uses=['push'], views=[{'viewer': 'dan', 'surface': 'phone', 'screen': 'Notification'}])
S('uc-budget-02', 'open', actor='priya')
for s in ('over-1', 'storm-1', 'private-1', 'over-later-1', 'month-end-1'): S('uc-budget-02', s, actor='system', viewer='priya')
S('uc-budget-02', 'month-end-1', actor='clock'); S('uc-budget-02', 'muted-1', actor='dan')
# bills-01
S('uc-bills-01', 'add', actor='priya'); S('uc-bills-01', 'details', inputs=['name', 'amount', 'due-date'])
S('uc-bills-01', 'remind', actor='clock', viewer='priya', uses=['push']); S('uc-bills-01', 'pay', actor='system', viewer='priya', uses=['aggregator']); S('uc-bills-01', 'next', actor='system')
S('uc-bills-01', 'by-hand-1', actor='priya'); S('uc-bills-01', 'overdue-1', actor='clock', viewer='priya', uses=['push']); S('uc-bills-01', 'stale-1', actor='priya'); S('uc-bills-01', 'unmatch-1', actor='priya'); S('uc-bills-01', 'stop-1', actor='priya')
S('uc-bills-01', 'two-1', actor='priya', action='Open the bill and pick which payment it was.')
# household-01
S('uc-household-01', 'open', actor='priya', requires='admin'); S('uc-household-01', 'email', inputs=['email'], uses=['email'])
S('uc-household-01', 'accept', actor='noor', inputs=['name', 'password']); S('uc-household-01', 'join', views=[{'viewer': 'priya', 'surface': 'web', 'screen': 'Household'}])
S('uc-household-01', 'link', optional=True, action='Tap Link a bank account, or Later.')
S('uc-household-01', 'not-admin-1', actor='dan'); S('uc-household-01', 'no-answer-1', actor='clock', viewer='priya')
S('uc-household-01', 'cancel-1', actor='priya', views=[{'viewer': 'noor', 'surface': 'web', 'screen': 'Invite page', 'screenState': 'cancelled'}])
U['uc-household-01']['extensions'].append(X('bounced', 'email', 'The invite email bounces or lands in spam.', [('Tap Copy link on the invited row.', 'The admin can send the link another way.')], 'next'))
S('uc-household-01', 'bounced-1', screen='Household', screenState='invited')
# household-02
S('uc-household-02', 'open', actor='priya', requires='admin'); S('uc-household-02', 'told', actor='system', viewer='dan', uses=['email'])
S('uc-household-02', 'self-1', actor='dan'); S('uc-household-02', 'last-admin-1', actor='priya'); S('uc-household-02', 'back-1', actor='priya')
U['uc-accounts-02']['extensions'].append(X('no-push', 'notify', 'The member has notifications off.', [('Open the app some days later.', "A banner on Accounts: 'Reconnect your bank'.")], 'next'))
S('uc-accounts-02', 'no-push-1', actor='dan', screen='Accounts', screenState='expired')
save(p, U); snap(2)
