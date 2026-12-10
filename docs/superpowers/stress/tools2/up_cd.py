import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from up_common import *
d, P, U = fresh('claude-desktop')
def T(o, f, t): return {'object': o, 'from': f, 'to': t}
def addc(uc, eid, *keys):
    e = ext(uc, eid); e.setdefault('candidates', [])
    for k in keys:
        if k not in e['candidates']: e['candidates'].append(k)
def NA(uc, key, why): uc['decisions'][key] = {'decision': 'not-applicable', 'reason': why, 'by': 'owner'}
def H(uc, key, *exts): uc['decisions'][key] = {'decision': 'handled', 'extensions': list(exts), 'by': 'owner'}
def EL(uc, key, other): uc['decisions'][key] = {'decision': 'elsewhere', 'useCase': other, 'by': 'owner'}

P['version'] = 2
P['personas']['leo']['roles'] = []
P['personas']['nina']['roles'] = ['paid', 'publish-public']
P['personas']['tom']['roles'] = ['paid', 'team']
P['personas']['ada']['roles'] = ['paid', 'team', 'org-admin']
P['actors'] = {
  'assistant': {'label': 'The assistant (the model)', 'kind': 'agent'},
  'drive': {'label': "The drive service (its sign-in and API)", 'kind': 'external'},
  'clock': {'label': 'Clock', 'kind': 'timer'},
}
B = {
 'Chat': {'thinking': 'object:response:thinking', 'streaming': 'object:response:streaming', 'complete': 'object:response:complete',
          'stopped': 'object:response:stopped', 'error': 'object:response:errored', 'limit-warning': 'object:quota:warning',
          'limit-reached': 'object:quota:exhausted', 'length-warning': 'object:conversation:at-length-limit',
          'tool-running': 'object:tool-call:running', 'branched': 'object:response:superseded'},
 'Composer': {'uploading': 'object:attachment:uploading', 'with-attachments': 'object:attachment:ready',
              'attachment-rejected': 'object:attachment:rejected', 'disabled-limit': 'object:quota:exhausted', 'disabled-offline': 'condition:offline'},
 'Model picker': {'plan-locked': 'condition:free-plan'},
 'Permission prompt': {'org-blocked': 'condition:org-policy'},
 'Artifact panel': {'generating': 'object:artifact:generating', 'error': 'object:artifact:failed', 'published': 'object:artifact:published',
                    'publish-blocked': 'condition:org-policy'},
 'Project': {'empty': 'object:project:empty', 'indexing': 'object:project:indexing', 'near-capacity': 'object:project:over-capacity'},
 'Connectors': {'oauth-pending': 'object:connector:connecting', 'needs-reauth': 'object:connector:auth-expired', 'admin-disabled': 'object:connector:disabled-by-admin'},
 'Usage': {'limit-reached': 'object:quota:exhausted', 'extra-usage': 'object:quota:extra-usage', 'extra-usage-blocked': 'condition:org-policy'},
 'OS notification': {'permission-needed': 'object:tool-call:awaiting-permission'},
 'M Chat': {'streaming-elsewhere': 'object:response:streaming', 'error': 'object:response:errored', 'offline': 'condition:offline'},
}
for sc, m in B.items():
    for st, w in m.items(): P['screens'][sc]['states'][st]['when'] = w
P['screens']['OAuth consent']['external'] = True; P['screens']['OAuth consent'].pop('status', None)
P['screens']['Checkout']['external'] = True; P['screens']['Checkout'].pop('status', None)
O = P['objects']
def create(o, to): O[o]['transitions'] = [{'from': None, 'to': to}] + O[o]['transitions']
create('conversation', 'new'); create('response', 'thinking'); create('attachment', 'uploading')
create('artifact', 'generating'); create('tool-call', 'proposed'); create('project', 'empty')
ct = []
for t in O['connector']['transitions']:
    t = dict(t)
    if t['to'] == 'disabled-by-admin':
        if t['from'] == 'connected': ct.append({'from': '*', 'to': 'disabled-by-admin'})
        continue
    if (t['from'], t['to']) == ('connected', 'auth-expired'): t['cause'] = 'external'
    ct.append(t)
O['connector']['transitions'] = ct
for t in O['quota']['transitions']:
    if t['to'] == 'ok': t['cause'] = 'timer'
C = P['conditions']
C['overloaded']['concerns'] = ['object:response']
C['free-plan']['concerns'] = ['screen:Model picker', 'object:project', 'object:connector', 'object:quota']
C['org-policy']['concerns'] = ['object:connector', 'object:tool-call', 'object:artifact', 'object:quota']
C['in-background']['concerns'] = ['object:response']
R = P['rules']
R['r-offline']['appliesTo'] = {'groups': ['chat', 'art', 'limit']}
R['r-overloaded']['appliesTo'] = {'groups': ['chat', 'art', 'limit', 'sync']}

for u in U.values():
    generic(P, u); u.setdefault('start', {})

# ---------- uc-chat-01 ----------
u = U['uc-chat-01']
u['start'].update(objects={'attachment': None, 'conversation': None, 'response': None, 'quota': 'ok'}, conditions=[])
u['repeat'] = [{'from': 2, 'to': 4, 'until': 'She has what she needs.'}]
s = step(u, 1); s['objects'] = ['attachment', 'conversation']
s['transitions'] = [T('conversation', None, 'new'), T('attachment', None, 'uploading')] + s['transitions']
s = step(u, 2); s['requires'] = 'paid'; s['transitions'] += [T('response', None, 'thinking')]
s = step(u, 3); s.update(actor='assistant', viewer='nina'); s['note'] = 'How long, how much and what it says vary every time.'
step(u, 4).update(actor='assistant')
step(u, 5)['note'] = 'Stands in for the repeat of steps 2-4 (see repeat).'
ext(u, '2a')['end'] = {'continues': 'uc-limit-01'}
for e in ('3a', '3c', '3d'): ext(u, e)['mode'] = 'after'
step(u, '3b.1')['viewer'] = 'nina'; step(u, '3c.1')['viewer'] = 'nina'
step(u, '4a.1')['transitions'] = [T('response', 'complete', 'superseded'), T('response', None, 'thinking'), T('response', 'thinking', 'streaming')]
addc(u, '2b', 'permission:2', 'condition:free-plan'); H(u, 'permission:2', '2b')
addc(u, '4a', 'agent:4'); H(u, 'agent:4', '4a')
EL(u, 'object:quota:warning', 'uc-limit-01')

# ---------- uc-tool-01 ----------
u = U['uc-tool-01']
u['start'].update(objects={'connector': 'available', 'tool-call': None, 'response': None}, conditions=[])
step(u, 3).update(actor='drive', viewer='nina')
s = step(u, 4); s['transitions'] = [T('response', None, 'thinking'), T('response', 'thinking', 'awaiting-tool'), T('tool-call', None, 'proposed'), T('tool-call', 'proposed', 'awaiting-permission')]
s = step(u, 6); s.update(actor='assistant', viewer='nina'); s['note'] = 'It may make one tool call or six; each may need its own permission.'
step(u, '3a.1').update(actor='drive', viewer='nina')
step(u, '4b.1').update(actor='assistant', viewer='nina'); step(u, '4b.1')['transitions'] = [T('tool-call', None, 'proposed')] + step(u, '4b.1')['transitions']
step(u, '5b.1')['viewer'] = 'nina'
step(u, '5c.1').update(actor='drive', viewer='nina')
step(u, '6a.1').update(actor='assistant', viewer='nina'); step(u, '6a.1')['transitions'] = [T('response', 'streaming', 'awaiting-tool'), T('tool-call', None, 'proposed'), T('tool-call', 'proposed', 'awaiting-permission')]
step(u, '6b.1')['transitions'] = [T('tool-call', None, 'proposed'), T('tool-call', 'proposed', 'awaiting-permission')]
step(u, '6c.1').update(actor='assistant', viewer='nina')
addc(u, '3a', 'external:3'); H(u, 'external:3', '3a')
for e in ('4a', '6a', '6b', '6c'): addc(u, e, 'agent:6')
H(u, 'agent:6', '4a', '6a', '6b', '6c')

# ---------- uc-chat-02 ----------
u = U['uc-chat-02']
u['start'].update(objects={'conversation': 'active', 'response': 'complete'}, conditions=[])
s = step(u, 2); s['transitions'] = [T('response', 'complete', 'superseded'), T('response', None, 'thinking'), T('response', 'thinking', 'streaming')]
s['note'] = 'Two later responses are superseded at once and one new one starts: three instances of one object in one step. Revision 2 has no instance names.'
step(u, 3).update(actor='assistant', viewer='nina'); step(u, 3).pop('note', None)
step(u, '1a.1')['transitions'] = [T('response', 'complete', 'superseded'), T('response', None, 'thinking'), T('response', 'thinking', 'streaming')]
step(u, '2a.1')['viewer'] = 'nina'; step(u, '2b.1')['viewer'] = 'nina'
ext(u, '4a')['mode'] = 'after'

# ---------- uc-limit-01 ----------
u = U['uc-limit-01']
u['start'].update(objects={'quota': 'ok', 'response': None}, conditions=[])
step(u, 1)['viewer'] = 'nina'
s = step(u, 2); s['transitions'] = [T('response', None, 'thinking')] + s['transitions']
step(u, 5)['requires'] = 'paid'
s = step(u, 6); s.update(actor='clock', viewer='nina'); s.pop('note', None)
step(u, '6a.1').update(actor='clock', viewer='nina')
ext(u, '3a')['mode'] = 'after'; ext(u, '3a')['at'] = 2
ext(u, '3a')['end'] = {'rejoin': 4}
addc(u, '5c', 'permission:5'); H(u, 'permission:5', '5c')

# ---------- uc-art-01 ----------
u = U['uc-art-01']
u['start'].update(objects={'artifact': None, 'response': None}, conditions=[])
u['repeat'] = [{'from': 3, 'to': 3, 'until': 'She is happy with it.'}]
s = step(u, 1); s['transitions'] = [T('response', None, 'thinking'), T('response', 'thinking', 'streaming'), T('artifact', None, 'generating')]; s.pop('note', None)
step(u, 2).update(actor='assistant', viewer='nina'); step(u, 2).pop('note', None)
step(u, 3).pop('note', None)
step(u, 5)['requires'] = 'publish-public'
step(u, '2a.1').update(actor='assistant', viewer='nina'); step(u, '2b.1')['viewer'] = 'nina'
ext(u, '5b')['mode'] = 'after'
addc(u, '1a', 'agent:2'); addc(u, '3a', 'agent:2'); H(u, 'agent:2', '1a', '3a')
addc(u, '5a', 'permission:5'); H(u, 'permission:5', '5a')

# ---------- uc-auth-01 ----------
u = U['uc-auth-01']
u['start'].update(objects={}, conditions=[])
step(u, 3)['viewer'] = 'nina'

# ---------- uc-proj-01 ----------
u = U['uc-proj-01']
u['start'].update(objects={'project': None, 'attachment': None, 'conversation': None, 'response': None}, conditions=[])
step(u, 1)['transitions'] = [T('project', None, 'empty')]
s = step(u, 2); s['transitions'] = s['transitions'][:2] + [T('attachment', None, 'uploading')] + s['transitions'][2:]
s = step(u, 3); s['transitions'] = [T('conversation', None, 'new'), T('conversation', 'new', 'active'), T('response', None, 'thinking'), T('response', 'thinking', 'streaming'), T('response', 'streaming', 'complete')]
step(u, 4)['requires'] = 'team'
step(u, 5).pop('note', None); step(u, 5)['note'] = 'Ada sees the view-only page because of her role on this project; a screen state cannot be bound to a role.'
ext(u, '5a')['mode'] = 'after'; ext(u, '5b')['mode'] = 'after'
step(u, '5a.1')['views'] = [{'viewer': 'ada', 'surface': 'desktop', 'screen': 'Chat', 'screenState': 'complete'}]
addc(u, '4a', 'permission:4'); H(u, 'permission:4', '4a')
NA(u, 'silent:5', "Nothing waits on Ada; her opening the project only shows that sharing worked.")

# ---------- uc-admin-01 ----------
u = U['uc-admin-01']
u['start'].update(objects={'connector': 'connected', 'response': None}, conditions=[])
step(u, 1)['requires'] = 'org-admin'
s = step(u, 2); s['transitions'] = [T('connector', 'connected', 'disabled-by-admin')]
step(u, 3)['viewer'] = 'tom'; step(u, 3).pop('note', None)
s = step(u, 4); s['transitions'] = [T('response', None, 'thinking')] + s['transitions']
step(u, '2a.1')['viewer'] = 'tom'; step(u, '3a.1')['viewer'] = 'tom'
step(u, '4a.1').update(actor='assistant', viewer='tom'); step(u, '4a.1')['transitions'] = [T('tool-call', None, 'proposed')] + step(u, '4a.1')['transitions']
NA(u, 'permission:1', 'Only the organisation owner can open the admin console; Tom is in this use case as the person affected.')
NA(u, 'silent:4', "Nothing waits on Tom; his question only shows what a member sees afterwards.")

# ---------- uc-sync-01 ----------
u = U['uc-sync-01']
u['start'].update(objects={'response': None, 'conversation': 'active'}, conditions=[])
s = step(u, 1); s['transitions'] = [T('response', None, 'thinking')] + s['transitions']
step(u, 2).pop('note', None)
step(u, 2)['views'] = [{'viewer': 'nina', 'surface': 'desktop', 'screen': 'Chat', 'screenState': 'streaming'}]
step(u, 3).update(actor='assistant', viewer='nina')
s = step(u, 4); s['transitions'] = [T('response', None, 'thinking')] + s['transitions']
step(u, '3a.1')['viewer'] = 'nina'

# ---------- uc-tool-02 ----------
u = U['uc-tool-02']
u['start'].update(objects={'response': None, 'conversation': None, 'tool-call': None, 'artifact': None}, conditions=[])
u['repeat'] = [{'from': 2, 'to': 2, 'until': 'The assistant has enough for the report.'}]
step(u, 1)['transitions'] = [T('conversation', None, 'new'), T('conversation', 'new', 'active'), T('response', None, 'thinking')]
s = step(u, 2); s.update(actor='assistant', viewer='nina'); s['note'] = 'One step stands for 10 minutes and about 40 tool calls.'
s['transitions'] = [T('response', 'thinking', 'awaiting-tool'), T('tool-call', None, 'proposed'), T('tool-call', 'proposed', 'running'), T('tool-call', 'running', 'succeeded')]
step(u, 4).update(actor='assistant', viewer='nina')
s = step(u, 5); s['transitions'] = [T('artifact', None, 'generating')] + s['transitions']
step(u, '2a.1').update(actor='assistant', viewer='nina'); step(u, '2a.1')['transitions'] = [T('tool-call', None, 'proposed'), T('tool-call', 'proposed', 'awaiting-permission')]
step(u, '2b.1').update(actor='assistant', viewer='nina')
step(u, '2c.1')['viewer'] = 'nina'; step(u, '4a.1')['viewer'] = 'nina'
ext(u, '3a')['mode'] = 'after'; ext(u, '3b')['mode'] = 'after'; ext(u, '5a')['mode'] = 'after'
addc(u, '2a', 'agent:2'); addc(u, '2b', 'agent:2'); H(u, 'agent:2', '2a', '2b')

OV = {
 'uc-admin-01': {'4': ('Chat', 'new', ('Chat', 'complete')), '4b.1': ('Connectors', 'admin-disabled', None)},
 'uc-art-01': {'1': ('Chat', 'new', ('Artifact panel', 'generating'))},
 'uc-tool-01': {'4': ('Chat', 'new', ('Permission prompt', 'ask')), '5': ('Permission prompt', 'ask', ('Chat', 'tool-running'))},
 'uc-tool-02': {'1': ('Chat', 'new', ('Chat', 'thinking'))},
 'uc-sync-01': {'1': ('Chat', 'new', ('Chat', 'streaming'))},
 'uc-limit-01': {'2': ('Chat', 'limit-warning', ('Chat', 'streaming'))},
 'uc-proj-01': {'1': ('Project', 'empty', None), '3': ('Project', 'home', ('Chat', 'complete')), '5': ('Project', 'view-only', None)},
 'uc-chat-02': {'1': ('Chat', 'complete', ('Composer', 'editing-earlier')), '1a.1': ('Chat', 'complete', ('Chat', 'streaming'))},
 'uc-chat-01': {'4a.1': ('Chat', 'complete', ('Chat', 'branched'))},
}
OV['uc-sync-01'].update({'5': ('Chat', 'complete', None), '5a.1': ('Chat', 'complete', ('Chat', 'streaming'))})
OV['uc-tool-01'].update({'4a.1': ('Chat', 'complete', None)})
OV['uc-art-01'].update({'4': ('Artifact panel', 'preview', ('Artifact panel', 'versions'))})
ext(U['uc-chat-01'], '4a')['mode'] = 'after'
report = {}
for u in U.values():
    if os.environ.get('NO_ENDS'): continue
    ends_pass(P, u)
    for sid, (sc, st, en) in OV.get(u['id'], {}).items():
        x = step(u, sid); x['screen'] = sc; x['screenState'] = st
        if en: x['ends'] = {'screen': en[0], 'screenState': en[1]}
        else: x.pop('ends', None)
for u in U.values():
    report[u['id']] = prune(P, u)
if os.environ.get('OUT'): d = os.environ['OUT']; os.makedirs(d + '/use-cases', exist_ok=True)
save(d, P, U)
json.dump(report, open(STRESS + '/tools2/cd-pruned.json', 'w'), indent=1)
print({k: len(v) for k, v in report.items()}, sum(len(v) for v in report.values()))
