# Layer 4: conditions (the guide's checklist, decided once), and which existing extensions are "when this condition holds".
P('conditions', {
 'offline': {'label': 'No connection', 'surfaces': ['phone', 'web']},
 'session-expired': {'label': 'Session expired (idle five minutes)', 'everywhere': True},
 'camera-denied': {'label': 'Camera permission denied', 'concerns': ['screen:Cheque camera', 'screen:Identity check']},
 'notifications-off': {'label': 'Notifications off', 'concerns': ['actor:messaging']},
 'instant-payments': {'label': 'Instant payments', 'values': ['available', 'unavailable'], 'concerns': ['actor:network']},
 'non-working-day': {'label': 'Weekend or bank holiday', 'concerns': ['actor:network', 'object:deposit', 'actor:disputes-team']},
 'daily-limit': {'label': 'Daily transfer limit', 'values': ['within', 'reached'], 'concerns': ['object:payment']},
 'account-type': {'label': 'Account the money leaves', 'values': ['sole', 'joint'], 'concerns': ['object:payment']},
 'recent-device': {'label': 'Device trusted less than 24 hours ago (lower limits)', 'concerns': ['object:payment']},
 'first-run': {'label': 'New customer, no data yet', 'concerns': ['screen:Account', 'screen:Pay', 'screen:Scheduled']},
 'other-session': {'label': 'Another device, or the other owner, changes the same thing', 'concerns': ['object:card', 'object:payment', 'object:request']},
 'out-of-hours': {'label': 'Support is closed', 'concerns': ['actor:adviser']}})
PROJECT['extensions'][0]['on'] = 'condition:session-expired'; PROJECT['extensions'][1]['on'] = 'condition:offline'
EA('uc-deposit-01', 'no-camera', on='condition:camera-denied'); EA('uc-fraud-01', 'push-off', on='condition:notifications-off')
EA('uc-pay-06', 'next-day', start={'conditions': {'instant-payments': 'unavailable'}}); EA('uc-pay-06', 'limit', start={'conditions': {'daily-limit': 'reached'}})
EA('uc-pay-06', 'joint', start={'conditions': {'account-type': 'joint'}}); EA('uc-pay-03', 'weekend', on='condition:non-working-day')
EA('uc-pay-03', 'limit-on-day', start={'conditions': {'daily-limit': 'reached'}}); EA('uc-pay-04', 'joint-other', start={'conditions': {'account-type': 'joint'}})
EA('uc-accounts-01', 'empty', on='condition:first-run'); EA('uc-pay-02', 'none', on='condition:first-run'); EA('uc-pay-04', 'nothing', on='condition:first-run')
EA('uc-support-01', 'closed', on='condition:out-of-hours')
U('uc-joint-01', start={'conditions': {'account-type': 'joint'}}); U('uc-joint-02', start={'conditions': {'account-type': 'joint'}})
# ---- extensions written at layer 4, for condition questions I judged real
P('screens/Approve request/states', {'device-too-new': {}}); P('screens/Amount/states', {'device-limit': {}})
E('uc-pay-06', X('recent-device', 'amount', 'The device was trusted less than 24 hours ago.', [sysstep('"On a new device you can send up to £250 until tomorrow 10:20." Use an older device or wait.', 'Amount:device-limit', 'maya')], retry, on='condition:recent-device'))
E('uc-joint-01', X('approve-new-device', 'approve', "Dev's device was trusted less than 24 hours ago.", [sysstep('"You can\'t approve from this device until tomorrow 10:20."', 'Approve request:device-too-new', 'dev')], fail('Not approved yet.'), on='condition:recent-device'))
E('uc-joint-01', X('changed-meanwhile', 'approve', 'Maya withdraws at the moment Dev approves.', [sysstep('The first change wins: "This request was withdrawn."', 'Approve request:expired', 'dev')], fail('Not paid.'), on='condition:other-session'))
E('uc-joint-01', X('limit-at-approval', 'send', 'The daily limit was used up between the request and the approval.', [sysstep('The payment counts on the day it is approved: not sent; it can be sent tomorrow without asking Dev again.', 'Joint request:not-sent', 'dev',
   transitions=tr((pm, 'processing', 'failed')))], fail('Not paid today.'), start={'conditions': {'daily-limit': 'reached'}}))
E('uc-joint-02', X('both-propose', 'propose', 'Dev proposed a different limit at the same moment.', [sysstep('The earlier proposal stands; Maya sees Dev\'s proposal to agree to or decline.', 'Joint settings:proposed', 'maya')], ok("Dev's proposal is the one open."), on='condition:other-session'))
E('uc-pay-03', X('non-instant', 'due', "The payee's bank only takes next-day payments.", [sysstep('It leaves on the date and arrives the next working day; this was said at set-up.', 'Notification', 'maya')], nxt, mode='alter', start={'conditions': {'instant-payments': 'unavailable'}}))
E('uc-deposit-01', X('cut-off', 'accept', 'Deposited after 5pm, or on a weekend.', [sysstep('"Available on Friday": the two days count from the next working day.', 'Cheque status', 'omar')], nxt, mode='alter', on='condition:non-working-day'))
