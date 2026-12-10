from lib import *
p, U = load()
p['surfaces'] = {'phone': {'label': 'Phone app'}, 'web': {'label': 'Web'}}
WEB = {'Household', 'Invite form', 'Remove member', 'Invite page', 'Sign in'}
META = {'Bank consent': {'external': True}, 'Notification': {'external': True},
        'Remove member': {'kind': 'confirm'}, 'Privacy confirm': {'kind': 'confirm'}, 'Sign in': {'kind': 'sign-in'}}
NOASK = {('Bank list', 'searching'), ('Budget form', 'editing'), ('Transactions', 'filtered')}
EXTRA = {'Accounts': ['empty'], 'Budgets': ['none-set'], 'Bills': ['empty'], 'Transaction detail': ['hidden-duplicate'],
         'Invite page': ['cancelled'], 'Bank list': ['searching'], 'Transactions': ['filtered'], 'Household': ['alone']}
screens = {}
def decl(ref):
    sc, _, st = ref.partition('/')
    d = screens.setdefault(sc, {'surface': 'web' if sc in WEB else 'phone', 'states': {'default': {'label': 'Default', 'default': True}}, **META.get(sc, {})})
    if st:
        d['states'].setdefault(st, {'label': st.replace('-', ' ').capitalize(), **({'ask': False} if (sc, st) in NOASK else {})})
    return sc, st
def place(uc, sid, spec):
    s = step(U[uc], sid)
    a, _, b = spec.partition('>')
    sc, st = decl(a.strip()); s['screen'] = sc
    if st: s['screenState'] = st
    if b:
        sc, st = decl(b.strip()); s['ends'] = {'screen': sc}
        if st: s['ends']['screenState'] = st
for sc, sts in EXTRA.items():
    for st in sts: decl(f'{sc}/{st}')
# new extensions thought of while laying out screens
U['uc-accounts-01']['extensions'].append(X('none-returned', 'choose', 'The bank returns no account the app can read (only a mortgage, say).', [('Come back from the bank.', "'No accounts we can link at this bank.'")], ('fail', 'Not linked.')))
U['uc-household-01']['extensions'].append(X('expired-link', 'accept', 'The invitee opens the link after it has expired.', [('Open the link.', "'This invite has expired. Ask Priya for a new one.'")], ('fail', 'Not joined.')))
U['uc-bills-01']['extensions'].append(X('first', 'add', 'There are no bills yet.', [('Open Bills.', "An empty calendar with 'Add your first bill' and suggestions from repeating payments.")], 'next'))
U['uc-household-02']['extensions'][4]['steps'][0]['response'] = "The list adds: '2 planned bills are paid from Dan's account and will show No paying account'."
PL = {
'uc-accounts-01': {'add': 'Accounts>Bank list', 'bank': 'Bank list>Bank consent', 'consent': 'Bank consent>Choose accounts', 'choose': 'Choose accounts>Accounts/importing', 'import': 'Accounts/importing>Accounts',
  'no-bank-1': 'Bank list/no-results>Accounts', 'cancel-1': 'Bank consent>Accounts', 'agg-down-1': 'Bank consent>Accounts/link-failed', 'joint-1': 'Choose accounts/already-linked', 'slow-1': 'Accounts/importing', 'none-returned-1': 'Bank consent>Choose accounts/none-returned'},
'uc-accounts-02': {'expire': 'Accounts/expired', 'notify': 'Notification', 'open': 'Notification>Bank consent', 'consent': 'Bank consent>Accounts', 'backfill': 'Accounts/importing>Accounts',
  'early-1': 'Notification>Accounts', 'ignored-1': 'Budgets/out-of-date', 'refused-1': 'Bank consent>Accounts/expired', 'closed-1': 'Bank consent>Accounts/closed', 'gap-1': 'Accounts/gap', 'dupes-1': 'Accounts/importing'},
'uc-accounts-03': {'open': 'Account settings', 'switch': 'Account settings>Privacy confirm', 'confirm': 'Privacy confirm>Account settings/private',
  'share-1': 'Account settings/private>Account settings/share-history', 'splits-1': 'Account settings>Privacy confirm/with-splits', 'bills-1': 'Account settings>Privacy confirm/with-bills', 'back-out-1': 'Privacy confirm>Account settings', 'budgets-1': 'Budgets', 'admin-1': 'Accounts'},
'uc-tx-01': {'open': 'Transactions', 'look': 'Transactions>Transaction detail', 'fix': 'Category picker>Transaction detail', 'always': 'Transaction detail', 'done': 'Transactions>Transactions/all-caught-up',
  'none-1': 'Transactions/all-caught-up', 'private-1': 'Transactions', 'dup-1': 'Transaction detail/duplicate', 'pending-1': 'Transaction detail/pending', 'refund-1': 'Transaction detail/refund', 'foreign-1': 'Transaction detail/foreign',
  'transfer-1': 'Transaction detail/transfer', 'two-cats-1': 'Category picker/split', 'both-1': 'Transaction detail/changed-by-other', 'posted-1': 'Transaction detail'},
'uc-split-01': {'pick': 'Transaction detail>Split sheet', 'who': 'Split sheet', 'save': 'Split sheet>Transaction detail/split', 'seen': 'Balances',
  'cash-1': 'Add expense>Split sheet', 'pending-1': 'Transaction detail/pending>Split sheet/pending', 'private-1': 'Transaction detail>Split sheet/private-warning', 'sum-1': 'Split sheet/uneven', 'foreign-1': 'Split sheet/foreign',
  'dispute-1': 'Balances>Balances/disputed', 'refunded-1': 'Transaction detail/split', 'edit-1': 'Transaction detail/split>Split sheet'},
'uc-split-02': {'open': 'Balances', 'start': 'Balances>Settle up', 'pay': 'Settle up>Balances/waiting', 'confirm': 'Balances/to-confirm>Balances/all-square',
  'nothing-1': 'Balances/all-square', 'ring-1': 'Balances/simplified', 'owed-marks-1': 'Balances>Balances/all-square', 'partial-1': 'Settle up/partial', 'imported-1': 'Balances/all-square', 'no-confirm-1': 'Balances/waiting',
  'not-received-1': 'Balances/to-confirm>Balances', 'new-split-1': 'Balances/waiting'},
'uc-budget-01': {'open': 'Budgets>Budget form', 'amount': 'Budget form', 'alert': 'Budget form', 'save': 'Budget form>Budgets',
  'exists-1': 'Budgets>Budget form/editing', 'bad-1': 'Budget form/invalid', 'both-1': 'Budget form/conflict', 'already-over-1': 'Budget form>Budget detail/over', 'private-spend-1': 'Budget detail/with-private', 'remove-1': 'Budget detail>Budgets'},
'uc-budget-02': {'import': 'Budgets', 'alert': 'Notification', 'open': 'Notification>Budget detail/close', 'act': 'Budget detail/close>Budgets',
  'over-1': 'Budgets', 'storm-1': 'Notification', 'muted-1': 'Budgets/badge', 'private-1': 'Budget detail/with-private', 'drops-1': 'Notification>Budget detail/back-under', 'wrong-1': 'Budget detail/close>Transaction detail',
  'over-later-1': 'Notification>Budget detail/over', 'month-end-1': 'Budgets'},
'uc-bills-01': {'add': 'Bills>Bill form', 'details': 'Bill form>Bills', 'remind': 'Notification', 'pay': 'Bill detail/paid', 'next': 'Bills',
  'suggest-1': 'Bills/suggestion>Bill form', 'bad-1': 'Bill form/invalid', 'by-hand-1': 'Bill detail>Bill detail/paid-by-hand', 'differs-1': 'Bill detail/match-question', 'two-1': 'Bill detail/which-one', 'overdue-1': 'Bill detail/overdue',
  'stale-1': 'Bill detail/cant-check', 'private-1': 'Bill detail/paid', 'unmatch-1': 'Bill detail/paid>Bill detail', 'stop-1': 'Bill detail>Bill detail/ended', 'first-1': 'Bills/empty>Bill form'},
'uc-household-01': {'open': 'Household>Invite form', 'email': 'Invite form>Household/invited', 'accept': 'Invite page', 'join': 'Invite page>Accounts', 'link': 'Accounts/empty',
  'not-admin-1': 'Household/member-view', 'full-1': 'Household/full', 'bad-1': 'Invite form/invalid', 'no-answer-1': 'Household/invite-expired', 'cancel-1': 'Household/invited>Household', 'has-account-1': 'Sign in>Invite page',
  'other-household-1': 'Sign in>Invite page/other-household', 'decline-1': 'Invite page', 'expired-link-1': 'Invite page/expired'},
'uc-household-02': {'open': 'Household>Remove member', 'confirm': 'Remove member>Household', 'told': 'Removed notice',
  'self-1': 'Household/member-view>Remove member/leaving', 'last-admin-1': 'Household>Remove member/last-admin', 'owes-1': 'Household>Remove member/with-balance', 'back-out-1': 'Remove member>Household',
  'bills-1': 'Household>Remove member/with-bills', 'joint-1': 'Remove member>Household', 'back-1': 'Household>Invite form'},
}
for uc, d in PL.items():
    for sid, spec in d.items(): place(uc, sid, spec)
# the bills warning shows before confirming, so it belongs at open
ext(U['uc-household-02'], 'bills')['at'] = 'open'
p['screens'] = screens
save(p, U); snap(1)
