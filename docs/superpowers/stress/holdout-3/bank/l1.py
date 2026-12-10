# Layer 1: screens and their states; where each step happens and ends.
def SCREEN(name, states, **kw):
    d = {}
    for i, s in enumerate(states.split()):
        k = s.lstrip('~')
        d[k] = {'default': True} if i == 0 else ({'ask': False} if s.startswith('~') else {})
    P('screens/' + name, dict(states=d, **kw))
SCREEN('Sign in', 'default wrong locked biometric blocked')
SCREEN('Enter code', 'default wrong resent')
SCREEN('Reset password', 'default')
SCREEN('Identity check', 'default reviewing failed')
SCREEN('Confirm device', 'default expired blocked')
SCREEN('Approve device', 'default', kind='confirm')
SCREEN('Biometrics', 'default', kind='prompt')
SCREEN('Devices', 'default full')
SCREEN("Confirm it's you", 'default code retry timed-out locked', kind='confirm')
SCREEN('Accounts', 'default stale breakdown')
SCREEN('Account', 'default empty ~search no-results')
SCREEN('Transaction', 'default pending unknown-help')
SCREEN('Statements', 'default')
SCREEN('Transfer', 'default one-account short notice')
SCREEN('Transfer done', 'default failed')
SCREEN('Amount', 'default short over-limit new-payee-cap next-day')
SCREEN('Review payment', 'default purpose scam-warning duplicate needs-approval', kind='confirm')
SCREEN('Payment result', 'default held network-down queued processing')
SCREEN('Payment', 'default returned recall')
SCREEN('Pay', 'default empty')
SCREEN('New payee', 'default invalid exists')
SCREEN('Payee check', 'default close no-match unavailable')
SCREEN('Payee', 'default new ~edit delete-confirm')
SCREEN('Schedule', 'default non-working-day repeat')
SCREEN('Scheduled', 'default')
SCREEN('Scheduled payment', 'default ~edit too-late direct-debit cancelled')
SCREEN('Cancel payment', 'default series', kind='confirm')
SCREEN('Notification', 'default', external=True)
SCREEN('Bills', 'default not-found recent')
SCREEN('Bill reference', 'default invalid ~scan')
SCREEN('Cheque start', 'default camera-denied over-limit')
SCREEN('Cheque on web', 'default', surface='web')
SCREEN('Cheque camera', 'default retake')
SCREEN('Cheque review', 'default mismatch')
SCREEN('Cheque status', 'default submitting manual-review duplicate rejected cleared bounced')
SCREEN('Card', 'default frozen blocked gone proc-error freeze-info')
SCREEN('Lost card', 'default stolen proc-error', kind='confirm')
SCREEN('Delivery', 'default edit-address away virtual-card')
SCREEN('Activate card', 'default wrong not-arrived subscriptions')
SCREEN('Dispute start', 'default pending too-old scam-claim')
SCREEN('Dispute questions', 'default merchant-first fraud')
SCREEN('Dispute evidence', 'default')
SCREEN('Dispute', 'default in-review more-info upheld rejected closed')
SCREEN('Fraud alert', 'default list expired released blocked questions')
SCREEN('Inbox', 'default')
SCREEN('Joint request', 'default expired declined withdrawn not-sent sent')
SCREEN('Approve request', 'default expired', kind='confirm')
SCREEN('Joint settings', 'default proposed both-sign limit-error no-make-joint')
SCREEN('Agree limit', 'default', kind='confirm')
SCREEN('Make joint', 'default overdraft')
SCREEN('Invite', 'default sign-up withdrawn', kind='prompt')
SCREEN('Help', 'default')
SCREEN('Chat', 'default queue adviser out-of-hours ended masked reconnect')

for uc in UCS: UCS[uc]['steps'][0]['surface'] = 'phone'
SCD('uc-access-01', {'open': 'Sign in', 'creds': 'Sign in > Enter code', 'code': 'Enter code > Accounts',
 'biometric.1': 'Sign in:biometric > Accounts', 'bio-fail.1': 'Sign in:biometric > Sign in', 'wrong-pass.1': 'Sign in:wrong', 'locked.1': 'Sign in:locked',
 'forgot.1': 'Sign in > Identity check', 'forgot.2': 'Reset password > Sign in', 'no-code.1': 'Enter code > Enter code:resent', 'wrong-code.1': 'Enter code:wrong',
 'new-device.1': 'Confirm device', 'blocked.1': 'Sign in:blocked'})
SCD('uc-access-02', {'signin': 'Sign in > Confirm device', 'approve': 'Approve device > Biometrics', 'bio': 'Biometrics', 'trusted': 'Devices',
 'no-old.1': 'Confirm device > Identity check', 'no-old.2': 'Identity check > Biometrics', 'id-fail.1': 'Identity check:failed', 'id-review.1': 'Identity check:reviewing',
 'not-me.1': 'Confirm device:blocked', 'no-answer.1': 'Confirm device:expired', 'skip-bio.1': 'Biometrics', 'too-many.1': 'Devices:full', 'remove-old.1': 'Devices'})
SCD('uc-access-03', {'ask': "Confirm it's you", 'code-instead.1': "Confirm it's you:code", 'bio-fail.1': "Confirm it's you:retry", 'timeout.1': "Confirm it's you:timed-out", 'locked.1': "Confirm it's you:locked"})
SCD('uc-accounts-01', {'list': 'Accounts', 'open': 'Accounts > Account', 'detail': 'Account > Transaction',
 'stale.1': 'Accounts:stale', 'differs.1': 'Accounts > Accounts:breakdown', 'pending-changed.1': 'Account > Transaction:pending', 'empty.1': 'Account:empty',
 'search.1': 'Account:search', 'statement.1': 'Account > Statements', 'unknown.1': 'Transaction > Transaction:unknown-help'})
SCD('uc-accounts-02', {'start': 'Transfer', 'confirm': 'Transfer > Transfer done', 'one-account.1': 'Transfer:one-account', 'short.1': 'Transfer:short', 'later.1': 'Transfer > Schedule',
 'notice.1': 'Transfer:notice', 'core-down.1': 'Transfer done:failed', 'unsure.1': 'Account', 'joint-limit.1': 'Joint request'})
SCD('uc-pay-06', {'amount': 'Amount', 'review': 'Review payment', 'send': 'Payment result',
 'short.1': 'Amount:short', 'limit.1': 'Amount:over-limit', 'cooling.1': 'Amount:new-payee-cap', 'next-day.1': 'Amount:next-day',
 'purpose.1': 'Review payment:purpose', 'purpose.2': 'Review payment:purpose', 'scam.1': 'Review payment:scam-warning', 'duplicate.1': 'Review payment:duplicate',
 'small.1': 'Review payment', 'joint.1': 'Review payment:needs-approval', 'held.1': 'Payment result:held', 'net-down.1': 'Payment result:network-down',
 'net-down.2': 'Payment result:network-down > Payment result:queued', 'unknown-result.1': 'Payment result:processing', 'returned.1': 'Notification > Payment:returned', 'wrong-person.1': 'Payment > Payment:recall'})
SCD('uc-pay-01', {'new': 'New payee > Payee check', 'match': 'Payee check', 'saved': 'Payee:new',
 'bad-number.1': 'New payee:invalid', 'exists.1': 'New payee:exists', 'close.1': 'Payee check:close', 'close.2': 'Payee check:close', 'no-match.1': 'Payee check:no-match',
 'no-match.2': 'Payee check:no-match', 'no-match-stop.1': 'Payee check:no-match > Pay', 'check-down.1': 'Payee check:unavailable'})
SCD('uc-pay-02', {'pick': 'Pay > Payee', 'none.1': 'Pay:empty', 'repeat.1': 'Payee', 'changed.1': 'Payee:edit', 'delete.1': 'Payee > Payee:delete-confirm', 'still-new.1': 'Payee:new'})
SCD('uc-pay-03', {'setup': 'Schedule', 'saved': 'Scheduled', 'due': 'Notification', 'weekend.1': 'Schedule:non-working-day', 'recurring.1': 'Schedule:repeat',
 'edit.1': 'Scheduled payment:edit', 'cancel.1': 'Scheduled payment'})
SCD('uc-pay-04', {'find': 'Scheduled > Scheduled payment', 'cancel': 'Cancel payment > Scheduled payment:cancelled', 'direct-debit.1': 'Scheduled payment:direct-debit',
 'joint-other.1': 'Scheduled payment', 'too-late.1': 'Scheduled payment:too-late', 'series.1': 'Cancel payment:series', 'back-out.1': 'Cancel payment > Scheduled payment', 'mistake.1': 'Scheduled'})
SCD('uc-pay-05', {'biller': 'Bills > Bill reference', 'ref': 'Bill reference', 'not-found.1': 'Bills:not-found', 'known.1': 'Bills:recent', 'bad-ref.1': 'Bill reference:invalid',
 'scan.1': 'Bill reference:scan', 'late.1': 'Amount:next-day', 'regular.1': 'Payment result > Schedule'})
SCD('uc-deposit-01', {'start': 'Cheque start > Cheque camera', 'front': 'Cheque camera', 'back': 'Cheque camera > Cheque review', 'submit': 'Cheque review', 'accept': 'Cheque status',
 'clear': 'Notification > Cheque status:cleared', 'no-camera.1': 'Cheque start:camera-denied', 'web.1': 'Cheque on web', 'over-limit.1': 'Cheque start:over-limit', 'blurry.1': 'Cheque camera:retake',
 'mismatch.1': 'Cheque review:mismatch', 'mismatch.2': 'Cheque review:mismatch', 'duplicate.1': 'Cheque status:duplicate', 'imaging-down.1': 'Cheque status:submitting',
 'manual.1': 'Cheque status:manual-review', 'rejected.1': 'Notification > Cheque status:rejected', 'spend-held.1': 'Amount:short', 'bounced.1': 'Notification > Cheque status:bounced'})
A('uc-deposit-01', 'web.1', surface='web')
SCD('uc-cards-01', {'open': 'Card', 'freeze': 'Card > Card:frozen', 'unfreeze': 'Card:frozen > Card', 'bank-blocked.1': 'Card:blocked', 'gone.1': 'Card:gone', 'proc-down.1': 'Card:proc-error',
 'what.1': 'Card:frozen > Card:freeze-info', 'declined.1': 'Notification', 'still-frozen.1': 'Notification', 'never-found.1': 'Card:frozen > Lost card'})
SCD('uc-cards-02', {'report': 'Card > Lost card', 'confirm': 'Lost card > Card:gone', 'address': 'Delivery', 'arrive': 'Activate card > Card',
 'stolen.1': 'Lost card:stolen', 'back-out.1': 'Lost card > Card', 'proc-down.1': 'Lost card:proc-error', 'not-mine.1': 'Card:gone', 'found.1': 'Card:gone',
 'wrong-address.1': 'Delivery:edit-address', 'abroad.1': 'Delivery:away', 'wallet.1': 'Delivery:virtual-card', 'not-arrived.1': 'Activate card:not-arrived',
 'bad-digits.1': 'Activate card:wrong', 'subscriptions.1': 'Activate card:subscriptions'})
SCD('uc-cards-03', {'pick': 'Transaction > Dispute start', 'reason': 'Dispute questions > Dispute evidence', 'evidence': 'Dispute evidence > Dispute', 'review': 'Dispute:in-review',
 'outcome': 'Notification > Dispute:upheld', 'pending.1': 'Dispute start:pending', 'too-old.1': 'Dispute start:too-old', 'already.1': 'Dispute', 'transfer.1': 'Dispute start:scam-claim',
 'fraud.1': 'Dispute questions:fraud', 'merchant-first.1': 'Dispute questions:merchant-first', 'more-info.1': 'Notification > Dispute:more-info', 'more-info.2': 'Dispute:more-info > Dispute:in-review',
 'no-reply.1': 'Dispute:closed', 'refunded.1': 'Dispute:closed', 'withdraw.1': 'Dispute:in-review > Dispute:closed', 'rejected.1': 'Notification > Dispute:rejected'})
SCD('uc-fraud-01', {'alert': 'Notification', 'open': 'Notification > Fraud alert', 'yes': 'Fraud alert > Fraud alert:released', 'transfer.1': 'Fraud alert:questions', 'transfer.2': 'Fraud alert:questions',
 'push-off.1': 'Notification', 'many.1': 'Fraud alert:list', 'real.1': 'Inbox > Fraud alert', 'no-answer.1': 'Fraud alert:expired', 'no.1': 'Fraud alert > Fraud alert:blocked',
 'no.2': 'Fraud alert:blocked', 'late.1': 'Fraud alert:released', 'yes-mistake.1': 'Transaction'})
SCD('uc-joint-01', {'request': 'Review payment:needs-approval > Joint request', 'see': 'Notification > Approve request', 'approve': 'Approve request', 'send': 'Joint request:sent',
 'below.1': 'Payment result', 'scheduled.1': 'Schedule', 'no-answer.1': 'Joint request:expired', 'withdraw.1': 'Joint request > Joint request:withdrawn',
 'decline.1': 'Approve request > Joint request:declined', 'expired.1': 'Approve request:expired', 'short-now.1': 'Joint request:not-sent'})
SCD('uc-joint-02', {'open': 'Joint settings', 'propose': 'Joint settings > Joint settings:proposed', 'agree': 'Agree limit > Joint settings', 'max.1': 'Joint settings:limit-error',
 'both-sign.1': 'Joint settings > Joint settings:both-sign', 'decline.1': 'Agree limit > Joint settings', 'no-answer.1': 'Notification', 'pending.1': 'Joint request'})
SCD('uc-joint-03', {'invite': 'Make joint', 'accept': 'Invite > Identity check', 'check': 'Identity check', 'done': 'Accounts', 'already-joint.1': 'Joint settings:no-make-joint',
 'overdraft.1': 'Make joint:overdraft', 'not-customer.1': 'Invite:sign-up > Identity check', 'decline.1': 'Invite', 'no-answer.1': 'Notification', 'withdraw.1': 'Joint settings > Invite:withdrawn', 'id-fail.1': 'Identity check:failed'})
SCD('uc-support-01', {'open': 'Help > Chat', 'ask': 'Chat', 'person': 'Chat > Chat:queue', 'join': 'Chat:queue > Chat:adviser', 'resolve': 'Chat:adviser > Chat:ended',
 'signed-out.1': 'Sign in > Chat', 'bot-enough.1': 'Chat > Chat:ended', 'bot-action.1': 'Chat > Card', 'urgent.1': 'Chat > Chat:queue', 'sensitive.1': 'Chat:masked',
 'closed.1': 'Chat:out-of-hours', 'leaves.1': 'Chat:queue > Notification', 'transfer.1': 'Chat:adviser > Chat:queue', 'drop.1': 'Chat:reconnect > Chat:adviser', 'complaint.1': 'Chat:adviser'})
PROJECT['extensions'][0]['steps'][0]['screen'] = 'Sign in'
# written at layer 1, for screen question screen:Account:no-results
E('uc-accounts-01', X('no-results', 'search.1', 'Nothing matches.', [('', '"No results"; suggests widening the dates.', {'screen': 'Account', 'screenState': 'no-results'})], rj('open')))
