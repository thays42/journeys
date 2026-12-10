# Layer 3: objects, their states and transitions; what each step changes.
def OBJ(name, label, states, trans, **kw):
    st = {s.rstrip('!'): ({'final': True} if s.endswith('!') else {}) for s in states.split()}
    tr = []
    for t in trans:
        f, to = t[0].split('>'); d = {'from': f, 'to': to}
        if len(t) > 1: d['cause'] = t[1]
        tr.append(d)
    P('objects/' + name, dict(label=label, states=st, transitions=tr, **kw))
OBJ('device', 'Device', 'pending trusted expired blocked! removed!',
    [('none>pending',), ('pending>trusted',), ('pending>blocked',), ('pending>expired', 'timer'), ('expired>pending',), ('trusted>removed',)])
OBJ('payee', 'Payee', 'new established deleted!', [('none>new',), ('new>established', 'timer'), ('*>deleted',)])
OBJ('payment', 'Payment (bank transfer)', 'scheduled awaiting-approval processing held queued sent returned! failed! cancelled expired!',
    [('none>processing',), ('none>scheduled',), ('none>awaiting-approval',), ('scheduled>scheduled',), ('scheduled>processing', 'timer'), ('scheduled>cancelled',), ('scheduled>failed', 'timer'),
     ('cancelled>scheduled',), ('awaiting-approval>processing',), ('awaiting-approval>cancelled',), ('awaiting-approval>expired', 'timer'),
     ('processing>sent', 'external'), ('processing>held', 'external'), ('processing>queued', 'external'), ('processing>failed', 'external'),
     ('held>processing',), ('held>failed', ['actor', 'timer']), ('queued>processing', 'external'), ('queued>cancelled',), ('sent>returned', 'external')])
OBJ('card', 'Card', 'ordered active frozen blocked cancelled! expired!',
    [('none>ordered',), ('ordered>active',), ('ordered>ordered',), ('active>frozen',), ('frozen>active',), ('active>blocked', 'external'), ('blocked>active',), ('blocked>cancelled',),
     ('active>cancelled',), ('frozen>cancelled',), ('active>expired', 'timer')])
OBJ('transaction', 'Card transaction', 'pending posted dropped!', [('none>pending', 'external'), ('pending>posted', 'external'), ('pending>dropped', 'external')])
OBJ('dispute', 'Dispute', 'open in-review more-info upheld! rejected! closed!',
    [('none>open',), ('open>in-review',), ('in-review>more-info',), ('more-info>in-review',), ('more-info>closed', 'timer'), ('in-review>upheld',), ('in-review>rejected',),
     ('in-review>closed', ['actor', 'external']), ('open>closed',)])
OBJ('alert', 'Fraud alert', 'sent confirmed! denied! expired!', [('none>sent',), ('sent>confirmed',), ('sent>denied',), ('sent>expired', 'timer')])
OBJ('deposit', 'Cheque deposit', 'submitted manual-review held cleared rejected! bounced!',
    [('none>submitted',), ('submitted>held', 'external'), ('submitted>manual-review', 'external'), ('submitted>rejected', 'external'), ('manual-review>held',), ('manual-review>rejected',),
     ('held>cleared', 'timer'), ('held>bounced', 'external'), ('cleared>bounced', 'external')])
OBJ('request', 'Request to the other owner (limit change, invite)', 'pending agreed! declined! expired! withdrawn!',
    [('none>pending',), ('pending>agreed',), ('pending>declined',), ('pending>expired', 'timer'), ('pending>withdrawn',)])
OBJ('account', 'Account ownership', 'sole joint restricted', [('sole>joint',), ('joint>restricted',), ('restricted>joint',)])
OBJ('chat', 'Support chat', 'bot queued with-adviser message ended!',
    [('none>bot',), ('bot>queued',), ('bot>ended',), ('bot>message',), ('queued>with-adviser',), ('queued>message', 'timer'), ('with-adviser>queued',), ('with-adviser>ended', ['actor', 'timer']), ('message>ended',)])
for sc, st, key in [('Card', 'frozen', 'card:frozen'), ('Card', 'blocked', 'card:blocked'), ('Card', 'gone', 'card:cancelled'), ('Payment result', 'held', 'payment:held'),
    ('Payment result', 'queued', 'payment:queued'), ('Payment', 'returned', 'payment:returned'), ('Payee', 'new', 'payee:new'), ('Cheque status', 'rejected', 'deposit:rejected'),
    ('Cheque status', 'cleared', 'deposit:cleared'), ('Cheque status', 'bounced', 'deposit:bounced'), ('Cheque status', 'manual-review', 'deposit:manual-review'),
    ('Dispute', 'in-review', 'dispute:in-review'), ('Dispute', 'more-info', 'dispute:more-info'), ('Dispute', 'upheld', 'dispute:upheld'), ('Dispute', 'rejected', 'dispute:rejected'),
    ('Dispute', 'closed', 'dispute:closed'), ('Joint request', 'expired', 'payment:expired'), ('Joint request', 'sent', 'payment:sent'), ('Fraud alert', 'expired', 'alert:expired'),
    ('Transaction', 'pending', 'transaction:pending'), ('Dispute start', 'pending', 'transaction:pending'), ('Scheduled payment', 'cancelled', 'payment:cancelled'),
    ('Chat', 'queue', 'chat:queued'), ('Chat', 'adviser', 'chat:with-adviser'), ('Chat', 'ended', 'chat:ended'), ('Confirm device', 'expired', 'device:expired'), ('Confirm device', 'blocked', 'device:blocked')]:
    P(f'screens/{sc}/states/{st}', {'when': 'object:' + key})
def TR(uc, sid, *ts): A(uc, sid, transitions=[(T(*t) if len(t) == 3 else {'object': t[0], 'to': t[1]}) for t in ts])
def ST(uc, **o): U(uc, start={'objects': {k.replace('_', '#'): v for k, v in o.items()}})
def XS(uc, eid, **o): EA(uc, eid, start={'objects': {k.replace('_', '#'): v for k, v in o.items()}})
pm, cd, dp, dv = 'payment', 'card', 'deposit', 'device'
ST('uc-access-02', device='none', device_old='trusted')
TR('uc-access-02', 'signin', (dv, 'none', 'pending')); TR('uc-access-02', 'trusted', (dv, 'pending', 'trusted'))
TR('uc-access-02', 'not-me.1', (dv, 'pending', 'blocked')); TR('uc-access-02', 'no-answer.1', (dv, 'pending', 'expired'), (dv, 'expired', 'pending')); TR('uc-access-02', 'remove-old.1', ('device#old', 'trusted', 'removed'))
ST('uc-accounts-01', transaction='posted'); A('uc-accounts-01', 'detail', objects=['transaction'])
XS('uc-accounts-01', 'pending-changed', transaction='pending'); TR('uc-accounts-01', 'pending-changed.1', ('transaction', 'pending', 'dropped'))
ST('uc-pay-06', payment='none', payee='established')
TR('uc-pay-06', 'send', (pm, 'none', 'processing'), (pm, 'processing', 'sent'))
XS('uc-pay-06', 'cooling', payee='new'); TR('uc-pay-06', 'held.1', (pm, 'none', 'processing'), (pm, 'processing', 'held'))
TR('uc-pay-06', 'net-down.1', (pm, 'none', 'processing'), (pm, 'processing', 'queued')); TR('uc-pay-06', 'unknown-result.1', (pm, 'none', 'processing'))
TR('uc-pay-06', 'returned.1', (pm, 'sent', 'returned')); TR('uc-pay-06', 'joint.1', (pm, 'none', 'awaiting-approval'))
ST('uc-pay-01', payee='none', payment='none'); TR('uc-pay-01', 'match', ('payee', 'none', 'new'))
EA('uc-pay-01', 'close', mode='alter'); EA('uc-pay-01', 'check-down', mode='alter'); TR('uc-pay-01', 'no-match.2', ('payee', 'none', 'new'))
ST('uc-pay-02', payee='established', payment='none'); A('uc-pay-02', 'pick', objects=['payee'])
TR('uc-pay-02', 'delete.1', ('payee', 'established', 'deleted')); XS('uc-pay-02', 'still-new', payee='new')
ST('uc-pay-03', payment='none', payee='established')
TR('uc-pay-03', 'saved', (pm, 'none', 'scheduled')); TR('uc-pay-03', 'due', (pm, 'scheduled', 'processing'), (pm, 'processing', 'sent'))
TR('uc-pay-03', 'edit.1', (pm, 'scheduled', 'scheduled')); TR('uc-pay-03', 'short-on-day.2', (pm, 'scheduled', 'failed')); EA('uc-pay-03', 'limit-on-day', mode='alter')
TR('uc-pay-03', 'held-on-day.1', (pm, 'scheduled', 'processing'), (pm, 'processing', 'held')); TR('uc-pay-03', 'net-down-day.1', (pm, 'scheduled', 'processing'), (pm, 'processing', 'queued'))
ST('uc-pay-04', payment='scheduled'); TR('uc-pay-04', 'cancel', (pm, 'scheduled', 'cancelled'))
XS('uc-pay-04', 'too-late', payment='processing'); TR('uc-pay-04', 'mistake.1', (pm, 'cancelled', 'scheduled'))
ST('uc-pay-05', payment='none', payee='established')
ST('uc-deposit-01', deposit='none')
TR('uc-deposit-01', 'submit', (dp, 'none', 'submitted')); TR('uc-deposit-01', 'accept', (dp, 'held')); TR('uc-deposit-01', 'clear', (dp, 'held', 'cleared'))
TR('uc-deposit-01', 'duplicate.1', (dp, 'none', 'submitted'), (dp, 'submitted', 'rejected')); TR('uc-deposit-01', 'manual.1', (dp, 'none', 'submitted'), (dp, 'submitted', 'manual-review'))
TR('uc-deposit-01', 'rejected.1', (dp, 'submitted', 'rejected')); TR('uc-deposit-01', 'bounced.1', (dp, 'held', 'bounced'))
ST('uc-cards-01', card='active'); TR('uc-cards-01', 'freeze', (cd, 'active', 'frozen')); TR('uc-cards-01', 'unfreeze', (cd, 'frozen', 'active'))
XS('uc-cards-01', 'bank-blocked', card='blocked'); XS('uc-cards-01', 'gone', card='cancelled')
ST('uc-cards-02', card='active', card_new='none')
TR('uc-cards-02', 'confirm', (cd, 'active', 'cancelled')); TR('uc-cards-02', 'address', ('card#new', 'none', 'ordered')); TR('uc-cards-02', 'arrive', ('card#new', 'ordered', 'active'))
TR('uc-cards-02', 'not-arrived.1', ('card#new', 'ordered', 'ordered'))
ST('uc-cards-03', transaction='posted', dispute='none'); A('uc-cards-03', 'pick', objects=['transaction'])
TR('uc-cards-03', 'evidence', ('dispute', 'none', 'open')); TR('uc-cards-03', 'review', ('dispute', 'open', 'in-review')); TR('uc-cards-03', 'outcome', ('dispute', 'in-review', 'upheld'))
XS('uc-cards-03', 'pending', transaction='pending'); XS('uc-cards-03', 'already', dispute='in-review'); TR('uc-cards-03', 'fraud.1', ('dispute', 'none', 'open'))
for e in ('more-info', 'refunded', 'withdraw'): EA('uc-cards-03', e, mode='after')   # they happen after review has begun; the walk showed 'instead' was wrong
TR('uc-cards-03', 'more-info.1', ('dispute', 'in-review', 'more-info')); TR('uc-cards-03', 'more-info.2', ('dispute', 'more-info', 'in-review')); TR('uc-cards-03', 'no-reply.1', ('dispute', 'more-info', 'closed'))
TR('uc-cards-03', 'refunded.1', ('dispute', 'in-review', 'closed')); TR('uc-cards-03', 'withdraw.1', ('dispute', 'in-review', 'closed')); TR('uc-cards-03', 'rejected.1', ('dispute', 'in-review', 'rejected'))
ST('uc-fraud-01', card='active', alert='none')
TR('uc-fraud-01', 'flag', (cd, 'active', 'blocked')); TR('uc-fraud-01', 'alert', ('alert', 'none', 'sent')); TR('uc-fraud-01', 'yes', ('alert', 'sent', 'confirmed'), (cd, 'blocked', 'active'))
TR('uc-fraud-01', 'no.1', ('alert', 'sent', 'denied'), (cd, 'blocked', 'cancelled')); TR('uc-fraud-01', 'no-answer.1', ('alert', 'sent', 'expired')); EA('uc-fraud-01', 'late', mode='alter')
TR('uc-fraud-01', 'yes-mistake.1', (cd, 'active', 'frozen')); XS('uc-fraud-01', 'transfer', payment='held'); TR('uc-fraud-01', 'transfer.2', (pm, 'held', 'processing'))
ST('uc-joint-01', payment='none')
TR('uc-joint-01', 'request', (pm, 'none', 'awaiting-approval')); TR('uc-joint-01', 'approve', (pm, 'awaiting-approval', 'processing')); TR('uc-joint-01', 'send', (pm, 'processing', 'sent'))
TR('uc-joint-01', 'below.1', (pm, 'none', 'processing'), (pm, 'processing', 'sent')); TR('uc-joint-01', 'no-answer.1', (pm, 'awaiting-approval', 'expired'))
TR('uc-joint-01', 'withdraw.1', (pm, 'awaiting-approval', 'cancelled')); TR('uc-joint-01', 'decline.1', (pm, 'awaiting-approval', 'cancelled'))
XS('uc-joint-01', 'expired', payment='expired'); TR('uc-joint-01', 'short-now.1', (pm, 'processing', 'failed'))
ST('uc-joint-02', request='none', account='joint')
TR('uc-joint-02', 'propose', ('request', 'none', 'pending')); TR('uc-joint-02', 'agree', ('request', 'pending', 'agreed'))
TR('uc-joint-02', 'both-sign.1', ('account', 'joint', 'restricted')); TR('uc-joint-02', 'decline.1', ('request', 'pending', 'declined')); TR('uc-joint-02', 'no-answer.1', ('request', 'pending', 'expired'))
ST('uc-joint-03', request='none', account='sole')
TR('uc-joint-03', 'invite', ('request', 'none', 'pending')); TR('uc-joint-03', 'accept', ('request', 'pending', 'agreed')); TR('uc-joint-03', 'done', ('account', 'sole', 'joint'))
XS('uc-joint-03', 'already-joint', account='joint'); TR('uc-joint-03', 'decline.1', ('request', 'pending', 'declined')); TR('uc-joint-03', 'no-answer.1', ('request', 'pending', 'expired'))
TR('uc-joint-03', 'withdraw.1', ('request', 'pending', 'withdrawn'))
ST('uc-support-01', chat='none')
TR('uc-support-01', 'open', ('chat', 'none', 'bot')); TR('uc-support-01', 'person', ('chat', 'bot', 'queued')); TR('uc-support-01', 'join', ('chat', 'queued', 'with-adviser')); TR('uc-support-01', 'resolve', ('chat', 'with-adviser', 'ended'))
TR('uc-support-01', 'bot-enough.1', ('chat', 'bot', 'ended')); TR('uc-support-01', 'closed.1', ('chat', 'bot', 'message')); EA('uc-support-01', 'leaves', mode='alter')
TR('uc-support-01', 'transfer.1', ('chat', 'with-adviser', 'queued'), ('chat', 'queued', 'with-adviser')); TR('uc-support-01', 'urgent.1', ('chat', 'bot', 'queued'))
# walk warnings: informational extensions written as 'instead ... next' skipped the step's state change
EA('uc-fraud-01', 'push-off', mode='alter'); EA('uc-fraud-01', 'many', mode='alter'); EA('uc-joint-01', 'scheduled', mode='alter'); EA('uc-joint-03', 'overdraft', mode='alter')
EA('uc-support-01', 'signed-out', mode='alter'); EA('uc-support-01', 'drop', at='resolve', end={'rejoin': 'retry'})
# ---- extensions written at layer 3, for object questions and uncaused transitions I judged real
def tr(*ts): return [T(*t) for t in ts]
P('screens/Payment result/states', {'failed': {'when': 'object:payment:failed'}}); P('screens/Scheduled/states', {'empty': {}}); P('screens/Payment/states', {'cancelled': {}})
E('uc-joint-02', X('withdraw', 'agree', 'Maya withdraws the proposal before Dev answers.', [('Maya taps Cancel request.', 'Removed; Dev is told.',
   dict(actor='maya', screen='Joint settings', screenState='proposed', ends={'screen': 'Joint settings'}, transitions=tr(('request', 'pending', 'withdrawn'))))], fail('Unchanged.')))
E('uc-pay-06', X('refused', 'send', 'The network refuses the payment at once (the account is closed).', [sysstep('"This payment couldn\'t be made: the account is closed." Nothing left the account.', 'Payment result:failed', 'maya',
   transitions=tr((pm, 'none', 'processing'), (pm, 'processing', 'failed')))], fail('Not sent.')))
E('uc-pay-06', X('later', 'amount', 'They want it sent on a later date.', [('Choose Later.', '', dict(actor='maya', screen='Amount', ends={'screen': 'Schedule'}))], cont('uc-pay-03'), answers=['object:payment:scheduled']))
E('uc-pay-06', X('cancel-queued', 'net-down.2', 'They change their mind while it is queued.', [('Open the payment, tap Cancel.', 'Cancelled; nothing left the account.',
   dict(actor='maya', screen='Payment', ends={'screen': 'Payment', 'screenState': 'cancelled'}, transitions=tr((pm, 'queued', 'cancelled'))))], fail('Not sent.'), mode='after'))
E('uc-pay-03', X('new-payee', 'setup', 'The payee is less than 24 hours old.', [sysstep('The first-day cap applies only if the date is within 24 hours of adding the payee; says so.', 'Schedule', 'maya')], nxt, mode='alter', start={'objects': {'payee': 'new'}}))
E('uc-support-01', X('idle', 'resolve', 'The customer stops answering.', [sysstep('"Are you still there?" after 10 minutes; 5 minutes later the chat ends with a summary; reopening shows the history.', 'Chat:ended', 'omar',
   transitions=tr(('chat', 'with-adviser', 'ended')))], ok('Ended; can be reopened.'), answers=['race:chat:ended']))
E('uc-joint-02', X('lift-both', 'both-sign.1', 'Later they want to lift "both must approve".', [('Maya asks to turn it off.', 'Dev must agree; until then it stays on.', dict(actor='maya', screen='Joint settings', screenState='both-sign', transitions=tr(('request', 'none', 'pending')))),
   ('Dev agrees.', 'Back to the approval limit.', dict(actor='dev', screen='Agree limit', ends={'screen': 'Joint settings'}, transitions=tr(('request', 'pending', 'agreed'), ('account', 'restricted', 'joint'))))], ok('Lifted.'), mode='after'))
E('uc-deposit-01', X('bounced-late', 'clear', 'The cheque bounces after the money was made available.', [sysstep('The money is taken back, even if that overdraws the account; notification with the reason.', 'Notification', 'omar',
   ends={'screen': 'Cheque status', 'screenState': 'bounced'}, transitions=tr((dp, 'cleared', 'bounced')))], fail('Money taken back.'), mode='after'))
E('uc-deposit-01', X('manual-rejected', 'manual.1', 'The reviewer rejects it.', [sysstep('Notification with the reason.', 'Notification', 'omar', ends={'screen': 'Cheque status', 'screenState': 'rejected'},
   transitions=tr((dp, 'manual-review', 'rejected')))], fail('Not deposited.'), mode='after'))
E('uc-pay-04', X('nothing', 'find', 'Nothing is scheduled.', [sysstep('Empty list: "No scheduled payments".', 'Scheduled:empty', 'maya')], fail('Nothing to cancel.'), start={'objects': {'payment': 'none'}}))
E('uc-cards-02', X('was-frozen', 'confirm', 'The card was frozen first.', [('Confirm.', 'The frozen card is cancelled the same way.', dict(actor='maya', screen='Lost card', ends={'screen': 'Card', 'screenState': 'gone'}, transitions=tr((cd, 'frozen', 'cancelled'))))],
   rj('address'), start={'objects': {'card': 'frozen'}}))
