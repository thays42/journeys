from lib import *
p, U = load()
def ans(uc, eid, *keys): ext(U[uc], eid).setdefault('answers', []).extend(keys)
def S(uc, sid, **kw): step(U[uc], sid).update(kw)
# --- authoring bugs the walk found
ext(U['uc-household-01'], 'bounced')['mode'] = 'after'
S('uc-split-02', 'partial-1', transitions=[{'object': 'settlement', 'from': 'none', 'to': 'claimed'}])
step(U['uc-accounts-02'], 'consent')['transitions'] = [{'object': 'connection', 'to': 'active'}]
step(U['uc-tx-01'], 'fix')['transitions'] = [{'object': 'category', 'to': 'confirmed'}]
# --- answers a first step cannot show
ans('uc-accounts-01', 'cancel', 'backout@consent'); ans('uc-accounts-01', 'agg-down', 'external:aggregator@consent', 'external:bank@consent', 'external:aggregator@bank'); ans('uc-accounts-01', 'slow', 'external:aggregator@import')
ans('uc-accounts-02', 'ignored', 'silent:dan@open', 'backout@open'); ans('uc-accounts-02', 'refused', 'external:bank@consent', 'backout@consent', 'external:aggregator@consent'); ans('uc-accounts-02', 'gap', 'external:aggregator@backfill')
ans('uc-accounts-03', 'back-out', 'backout@confirm')
ans('uc-bills-01', 'bad', 'input:name@details', 'input:amount@details', 'input:due-date@details')
ans('uc-budget-01', 'bad', 'input:amount@amount'); ans('uc-budget-02', 'wrong', 'agent:categoriser@import')
ans('uc-household-01', 'not-admin', 'permission:admin@open'); ans('uc-household-01', 'bad', 'input:email@email'); ans('uc-household-01', 'bounced', 'external:email@email'); ans('uc-household-01', 'no-answer', 'silent:noor@accept')
ans('uc-household-02', 'self', 'permission:admin@open'); ans('uc-household-02', 'back-out', 'backout@confirm')
ans('uc-split-01', 'sum', 'input:shares@who'); ans('uc-split-01', 'edit', 'reverse:split:open>none', 'after:split:none')
ans('uc-split-02', 'partial', 'input:amount@pay'); ans('uc-split-02', 'no-confirm', 'silent:dan@confirm')
ans('uc-tx-01', 'no-guess', 'agent:categoriser@open')
U['uc-household-01']['variants'] = {'account': ['new', 'existing']}; ans('uc-household-01', 'has-account', 'variant:account:existing')
# --- real gaps the layers found: written as extensions
def add(uc, x, **first):
    U[uc]['extensions'].append(x); x['steps'][0].update(first)
add('uc-split-02', X('disputed', 'open', 'One of the splits is disputed.', [('Open Balances.', "The disputed split is left out of the amount to settle and listed under 'Disputed'.")], 'next', start={'objects': {'split#other': 'disputed'}}), screen='Balances', screenState='disputed')
add('uc-split-01', X('resolve', 'dispute-1', 'The payer answers the dispute.', [('Open the split, change the shares or remove it.', 'The split is open again with the new shares, or gone; the other member is told.')], ('ok', 'Dispute answered.'), 'after'),
    actor='priya', screen='Split sheet', transitions=[{'object': 'split', 'from': 'disputed', 'to': 'open'}])
add('uc-split-02', X('pay-again', 'not-received-1', 'The payer sends the money again, or finds the mistake.', [("Tap 'I've paid' again.", "The balance shows 'Waiting for Dan to confirm' again.")], 'confirm', 'after'),
    actor='priya', screen='Balances', ends={'screen': 'Balances', 'screenState': 'waiting'}, transitions=[{'object': 'settlement', 'from': 'rejected', 'to': 'claimed'}])
add('uc-tx-01', X('restore', 'dup-1', 'It was not a duplicate after all (two coffees, same price).', [('Open Hidden, tap Restore.', 'The transaction is back and counts again.')], ('ok', 'Restored.'), 'after'),
    screen='Transaction detail', screenState='hidden-duplicate', ends={'screen': 'Transaction detail'}, transitions=[{'object': 'transaction', 'from': 'hidden', 'to': 'posted'}])
add('uc-accounts-01', X('private', 'choose', 'The member marks an account private while linking.', [('Tick the account and switch it to Private.', 'It is linked; only the member sees it.')], 'next'),
    screen='Choose accounts', ends={'screen': 'Accounts', 'screenState': 'importing'}, transitions=[{'object': 'account', 'from': 'none', 'to': 'private'}])
add('uc-household-02', X('hand-over', 'last-admin-1', 'The admin makes another member admin first.', [('Open Dan in Household, tap Make admin, confirm.', 'Dan is admin; Priya is a member and can now leave.')], ('ok', 'Admin handed over.'), 'after', start={'objects': {'member#other': 'member'}}),
    actor='priya', screen='Household', transitions=[{'object': 'member#other', 'from': 'member', 'to': 'admin'}, {'object': 'member', 'from': 'admin', 'to': 'member'}])
add('uc-budget-01', X('first', 'open', 'No budget has been set yet.', [('Open Budgets.', "'No budgets yet', with suggested amounts from the last three months.")], 'retry', on='condition:no-data'), screen='Budgets', screenState='none-set')
f = ext(U['uc-bills-01'], 'first'); f['end'] = {'rejoin': 'retry'}; f['on'] = 'condition:no-data'; f['steps'][0].pop('ends')
add('uc-split-02', X('both-mark', 'pay', "Both tap at once: one says 'I've paid', the other 'Priya paid me'.", [("Tap 'I've paid'.", 'The app keeps one settlement, already confirmed.')], ('ok', 'Settled once.'), on='condition:changed-elsewhere'),
    screen='Settle up', ends={'screen': 'Balances', 'screenState': 'all-square'}, transitions=[{'object': 'settlement', 'from': 'none', 'to': 'confirmed'}, {'object': 'split', 'from': 'open', 'to': 'settled'}])
# --- rules for families
p['rules'].update({
 'r-after-import': {'text': 'What members do to a transaction after it imports (hide a duplicate, mark a transfer, link a refund, change the category) is review, and is answered there.',
   'decides': ['object:transaction:hidden', 'object:transaction:excluded', 'object:transaction:refunded', 'after:transaction:*', 'after:category:*', 'object:category:*'], 'appliesTo': {'useCases': ['uc-accounts-01', 'uc-accounts-02', 'uc-budget-02']}},
 'r-notice-ignored': {'text': 'A notification nobody opens stays in the in-app list; nothing else happens because of it.', 'decides': ['backout@notify', 'backout@remind', 'backout@alert', 'backout@open'], 'appliesTo': {'useCases': ['uc-accounts-02', 'uc-bills-01', 'uc-budget-02']}},
 'r-no-data': {'text': 'With nothing linked or set up, a list shows an empty state that says what to do first.', 'decides': 'condition:no-data'},
})
save(p, U)
