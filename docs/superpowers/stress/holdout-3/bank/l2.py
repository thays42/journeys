# Layer 2: people and systems.
P('personas/maya', {'roles': ['holder', 'joint']}); P('personas/dev', {'roles': ['joint']}); P('personas/omar', {'roles': ['holder']})
P('actors', {
 'core': {'label': 'Core banking system', 'kind': 'external', 'askOnce': True},
 'cards-proc': {'label': 'Card processor', 'kind': 'external'},
 'network': {'label': 'Payments network (instant or next-day; payee name check)', 'kind': 'external'},
 'imaging': {'label': 'Cheque-imaging service', 'kind': 'external'},
 'fraud-engine': {'label': 'Fraud engine', 'kind': 'external'},
 'idcheck': {'label': 'Identity check', 'kind': 'external'},
 'messaging': {'label': 'Push and text delivery', 'kind': 'external', 'askOnce': True},
 'bot': {'label': 'Support assistant', 'kind': 'agent'},
 'adviser': {'label': 'Support adviser', 'kind': 'person'},
 'disputes-team': {'label': 'Disputes team', 'kind': 'person'},
 'clock': {'label': 'Clock', 'kind': 'timer'}})
for s in ('Joint request', 'Approve request', 'Joint settings', 'Agree limit'): P('screens/' + s, {'requires': 'joint'})
for uc in ('uc-access-03', 'uc-pay-06'): U(uc, personas=['maya', 'omar', 'dev'])   # a sub-function has no goal, so no personas: who acts?
# main steps: actors that are not the first persona; systems used; inputs
M = {
 'uc-access-01': {'open': dict(actor='maya'), 'creds': dict(inputs=['username', 'password'], uses=['messaging']), 'code': dict(inputs=['code'], uses=['core'])},
 'uc-access-02': {'signin': dict(actor='maya', inputs=['password', 'code']), 'approve': dict(uses=['messaging']), 'bio': dict(optional=True), 'trusted': dict(actor='system', viewer='maya')},
 'uc-access-03': {'ask': dict(actor='system', viewer='maya'), 'prove': dict(actor='maya'), 'pass': dict(actor='system')},
 'uc-accounts-01': {'list': dict(actor='maya', uses=['core']), 'open': dict(uses=['core'])},
 'uc-accounts-02': {'start': dict(actor='maya'), 'amount': dict(inputs=['amount']), 'confirm': dict(uses=['core'])},
 'uc-pay-06': {'amount': dict(actor='maya', inputs=['amount', 'reference']), 'send': dict(actor='system', viewer='maya', uses=['fraud-engine', 'network', 'core'])},
 'uc-pay-01': {'new': dict(actor='maya', inputs=['name', 'sort-code', 'account-number']), 'match': dict(actor='network', viewer='maya'), 'pay': dict(actor='maya'), 'saved': dict(actor='system')},
 'uc-pay-02': {'pick': dict(actor='maya')},
 'uc-pay-03': {'setup': dict(actor='maya', inputs=['amount', 'date']), 'saved': dict(actor='system'), 'due': dict(actor='clock', viewer='maya', uses=['network', 'fraud-engine', 'messaging'])},
 'uc-pay-04': {'find': dict(actor='maya')},
 'uc-pay-05': {'biller': dict(actor='maya'), 'ref': dict(inputs=['reference'])},
 'uc-deposit-01': {'start': dict(actor='omar', inputs=['amount']), 'submit': dict(uses=['imaging']), 'accept': dict(actor='system', uses=['core']), 'clear': dict(actor='clock', viewer='omar', uses=['messaging'])},
 'uc-cards-01': {'open': dict(actor='maya'), 'freeze': dict(uses=['cards-proc']), 'unfreeze': dict(uses=['cards-proc'])},
 'uc-cards-02': {'report': dict(actor='maya'), 'confirm': dict(uses=['cards-proc']), 'arrive': dict(inputs=['last-four'], uses=['cards-proc'])},
 'uc-cards-03': {'pick': dict(actor='maya'), 'evidence': dict(inputs=['note', 'attachment']), 'review': dict(actor='disputes-team', viewer='maya', uses=['cards-proc']), 'outcome': dict(actor='disputes-team', uses=['messaging'])},
 'uc-fraud-01': {'flag': dict(actor='fraud-engine', viewer='omar'), 'alert': dict(actor='system', uses=['messaging']), 'open': dict(actor='omar'), 'yes': dict(uses=['cards-proc'])},
 'uc-joint-01': {'request': dict(actor='maya', inputs=['amount'], uses=['messaging'], views=[{'viewer': 'dev', 'screen': 'Notification'}]), 'see': dict(actor='dev'),
                 'send': dict(actor='system', viewer='dev', uses=['network'], views=[{'viewer': 'maya', 'screen': 'Joint request', 'screenState': 'sent'}])},
 'uc-joint-02': {'open': dict(actor='maya'), 'propose': dict(inputs=['limit'], uses=['messaging']), 'agree': dict(actor='dev')},
 'uc-joint-03': {'invite': dict(actor='maya', inputs=['name', 'email', 'date-of-birth'], requires='holder', uses=['messaging']), 'accept': dict(actor='dev'), 'check': dict(actor='idcheck', viewer='dev'), 'done': dict(actor='system')},
 'uc-support-01': {'open': dict(actor='omar'), 'ask': dict(inputs=['message'], uses=['bot']), 'join': dict(actor='adviser', viewer='omar')},
}
for uc, m in M.items():
    for sid, f in m.items(): A(uc, sid, **f)
# extension steps: an empty action is the system answering; otherwise the persona who was at the step
def viewer_of(uc, at):
    u = UCS[uc]; at = at[0] if isinstance(at, list) else at.split('..')[0]
    if at == '*': return u['personas'][0]
    main = u['steps']; ids = [s['id'] for s in main]
    if at not in ids:   # nested: the parent extension's step
        par = [e for e in u['extensions'] if any(s['id'] == at for s in e['steps'])][0]
        return viewer_of(uc, par['at'])
    v = None
    for s in main[:ids.index(at) + 1]:
        a = s.get('actor')
        if a in PROJECT['personas']: v = a
        elif s.get('viewer'): v = s['viewer']
    return v or u.get('personas', ['maya'])[0]
for uc, u in UCS.items():
    for e in u['extensions']:
        who = viewer_of(uc, e['at'])
        for s in e['steps']:
            s['actor'] = 'system' if not s['action'] else who
            if not s['action']: s['viewer'] = who
for e in PROJECT['extensions']: e['steps'][0]['actor'] = 'system'
A('uc-joint-01', 'withdraw.1', actor='maya'); A('uc-joint-03', 'withdraw.1', actor='maya')
A('uc-access-02', 'no-old.2', uses=['idcheck']); A('uc-access-01', 'forgot.1', uses=['idcheck'])
A('uc-joint-01', 'decline.1', views=[{'viewer': 'maya', 'screen': 'Joint request', 'screenState': 'declined'}])
A('uc-joint-03', 'withdraw.1', views=[{'viewer': 'dev', 'screen': 'Invite', 'screenState': 'withdrawn'}])
# ---- extensions written at layer 2, for questions the generator raised that I judged real
def sysstep(resp, screen, who, **kw): return ('', resp, dict(dict(actor='system', viewer=who, screen=screen.split(':')[0], **({'screenState': screen.split(':')[1]} if ':' in screen else {})), **kw))
P('screens/Card/states', {'unfreeze-error': {}}); P('screens/Fraud alert/states', {'release-error': {}}); P('screens/Dispute evidence/states', {'file-error': {}})
P('screens/Invite/states', {'mismatch': {}}); P('screens/Schedule/states', {'over-limit': {}}); P('screens/Identity check/states', {'unavailable': {}})
E('uc-access-01', X('unknown-user', 'creds', 'The user name is not known.', [sysstep('The same message as a wrong password, so nobody learns which user names exist.', 'Sign in:wrong', 'maya')], retry, answers=['input:username@creds']))
E('uc-cards-01', X('unfreeze-fail', 'unfreeze', 'The card processor does not answer when unfreezing.', [sysstep('"Couldn\'t unfreeze your card." It stays frozen; try again or call.', 'Card:unfreeze-error', 'maya')], retry, answers=['external:cards-proc@unfreeze']))
E('uc-cards-03', X('bad-file', 'evidence', 'The file is too large or the wrong type, or they have no evidence.', [sysstep('Says what is accepted (photo or PDF, 10 MB); the dispute can be sent without evidence, and the team may ask later.', 'Dispute evidence:file-error', 'maya')], retry, answers=['input:attachment@evidence']))
E('uc-fraud-01', X('engine-down', 'flag', 'The fraud engine does not answer in time.', [sysstep('Small card payments go through on the processor\'s own rules; large ones are declined with "try again"; no alert is sent.', 'Notification', 'omar')], fail('No alert; the payment follows the fallback rule.'), answers=['external:fraud-engine@flag']))
E('uc-fraud-01', X('release-fail', 'yes', 'The card processor does not release the card.', [sysstep('"We couldn\'t release your card yet. We\'ll keep trying and tell you."', 'Fraud alert:release-error', 'omar')], ok('Released later; notified.'), mode='after', answers=['external:cards-proc@yes']))
E('uc-joint-03', X('mismatch', 'accept', 'The person who accepts does not match the name and date of birth Maya entered.', [sysstep('The invite is void: "Ask Maya to check your details." Maya is told only that it did not match.', 'Invite:mismatch', 'dev')], fail('Stays sole.'), mode='after', answers=['input:name@invite', 'input:date-of-birth@invite', 'input:email@invite']))
E('uc-joint-03', X('id-down', 'check', 'The identity check is not available.', [sysstep('"We\'ll finish this as soon as we can"; the invite stays accepted, the account stays sole until the check passes.', 'Identity check:unavailable', 'dev')], ok('Finishes later.')))
E('uc-pay-03', X('over-limit-setup', 'setup', 'The amount is above the daily transfer limit.', [sysstep('Refused when setting up, not on the day.', 'Schedule:over-limit', 'maya')], retry, answers=['input:amount@setup']))
