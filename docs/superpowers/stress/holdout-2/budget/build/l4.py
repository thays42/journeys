from lib import *
p, U = load()
p['conditions'] = {
 'offline': {'label': 'No connection on the phone', 'surfaces': ['phone']},
 'notifications-off': {'label': 'Notifications are off or denied', 'concerns': ['actor:push']},
 'no-data': {'label': 'First run: nothing linked or set up yet', 'concerns': ['screen:Budgets', 'screen:Bills', 'screen:Balances', 'screen:Transactions']},
 'changed-elsewhere': {'label': 'Another member or device changes the same thing', 'concerns': ['object:budget', 'object:split', 'object:category', 'object:bill', 'object:settlement']},
 'out-of-date': {'label': 'An account that feeds this has an expired connection', 'concerns': ['object:budget', 'object:bill']},
 'currency': {'label': 'Currency of the transaction', 'values': ['home', 'foreign'], 'concerns': ['object:transaction', 'object:category', 'object:split', 'object:settlement']},
 'private-account': {'label': 'The money moved through a private account', 'concerns': ['object:category', 'object:split', 'object:budget', 'object:bill']},
 'members': {'label': 'Household size', 'values': ['two', 'three-four'], 'concerns': ['object:split', 'object:settlement']},
}
p['rules'] = {
 'r-offline': {'text': "Offline, the phone shows what it last loaded, marked 'Offline'; nothing can be added or changed until the connection is back.", 'decides': 'condition:offline'},
 'r-push': {'text': 'Every push is also an in-app notice with a badge; if the push fails or is off, the member sees it the next time they open the app.', 'decides': ['external:push@*', 'condition:notifications-off']},
 'r-last-write': {'text': 'When two people change the same thing, the last save wins; the screen refreshes and says who changed it.', 'decides': 'condition:changed-elsewhere'},
 'r-aggregator': {'text': "If the aggregator is slow or fails during an import, the app keeps what it has, shows 'Last updated' with the time, and tries again within the hour.", 'decides': 'external:aggregator@*'},
 'r-guess': {'text': 'A guessed category counts in budgets until a member changes it; wrong or missing guesses are fixed in review.', 'decides': 'agent:categoriser@*', 'appliesTo': {'useCases': ['uc-accounts-01', 'uc-accounts-02', 'uc-budget-02']}},
 'r-pending': {'text': "A pending transaction counts in budgets and balances at its pending amount, marked 'Pending', and is corrected when it posts or is dropped.", 'decides': 'object:transaction:pending', 'appliesTo': {'useCases': ['uc-accounts-01', 'uc-accounts-02', 'uc-budget-02']}},
 'r-foreign': {'text': "A foreign transaction shows both amounts; budgets, splits and settlements use the home amount at the bank's posted rate.", 'decides': 'condition:currency=foreign'},
 'r-private': {'text': "A private account's transactions are seen only by its owner and count in no shared total. If one is split or matched to a bill, the others see that one item's merchant, date and amount.", 'decides': 'condition:private-account'},
 'r-out-of-date': {'text': "Anything worked out from an account whose connection has expired shows 'Out of date since' with the date.", 'decides': 'condition:out-of-date'},
 'r-zero-sum': {'text': 'Balances between members always add up to zero.'},
 'r-one-admin': {'text': 'A household always has exactly one admin.'},
}
p['extensions'] = [
 {'id': 'signed-out', 'at': '*', 'when': 'The session has expired.',
  'steps': [{'id': 'so1', 'action': 'Sign in again.', 'response': 'The app returns to where the member was; nothing typed is lost.', 'screen': 'Sign in'}], 'end': {'rejoin': 'resume'}},
]
p['screens']['Sign in'].pop('surface')
ST = p['screens']
ST['Budgets']['states']['none-set']['when'] = 'condition:no-data'; ST['Bills']['states']['empty']['when'] = 'condition:no-data'; ST['Accounts']['states']['empty']['when'] = 'condition:no-data'
ST['Budgets']['states']['out-of-date']['when'] = 'condition:out-of-date'; ST['Bill detail']['states']['cant-check']['when'] = 'condition:out-of-date'
ST['Transaction detail']['states']['foreign']['when'] = 'condition:currency=foreign'; ST['Split sheet']['states']['foreign']['when'] = 'condition:currency=foreign'
ST['Split sheet']['states']['private-warning']['when'] = 'condition:private-account'; ST['Budget detail']['states']['with-private']['when'] = 'condition:private-account'
ST['Balances']['states']['simplified']['when'] = 'condition:members=three-four'; ST['Budget form']['states']['conflict']['when'] = 'condition:changed-elsewhere'
ST['Transaction detail']['states']['changed-by-other']['when'] = 'condition:changed-elsewhere'; ST['Budgets']['states']['badge']['when'] = 'condition:notifications-off'
for uc, eid, on in [('uc-tx-01', 'private', 'condition:private-account'), ('uc-bills-01', 'private', 'condition:private-account'), ('uc-accounts-02', 'no-push', 'condition:notifications-off')]:
    ext(U[uc], eid)['on'] = on
U['uc-tx-01']['extensions'].append(X('refund-rate', 'look', 'A purchase abroad is refunded at a different exchange rate.', [("Tap 'Refund of', pick the original.", 'The two home amounts differ; the difference stays in the category as a small cost or gain, labelled Exchange difference.')], 'next', start={'conditions': {'currency': 'foreign'}}))
step(U['uc-tx-01'], 'refund-rate-1').update(screen='Transaction detail', screenState='refund')
U['uc-split-02']['extensions'].append(X('abroad', 'pay', 'The two are abroad and one pays the other back in the local currency.', [('Enter the amount paid and pick the currency.', 'The app converts at the day rate and shows what is left, if anything.')], 'next', on='condition:currency=foreign'))
step(U['uc-split-02'], 'abroad-1').update(screen='Settle up', screenState='currency', transitions=[{'object': 'settlement', 'from': 'none', 'to': 'claimed'}])
ST['Settle up']['states']['currency'] = {'label': 'Other currency'}
save(p, U); snap(4)
