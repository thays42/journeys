import sys; sys.path.insert(0, __import__('os').path.dirname(__file__))
from up_common import *
d, P, U = fresh('slack')
def T(o, f, t): return {'object': o, 'from': f, 'to': t}
def addc(uc, eid, *keys):
    e = ext(uc, eid); e.setdefault('candidates', [])
    for k in keys:
        if k not in e['candidates']: e['candidates'].append(k)
def dec(uc, key, **kw): uc['decisions'][key] = dict(kw, by='owner')
NA = lambda uc, key, why: dec(uc, key, decision='not-applicable', reason=why)

# ---------- project ----------
P['version'] = 2
P['personas']['maya']['roles'] = ['member']
P['personas']['raj']['roles'] = ['member', 'admin']
P['personas']['gwen']['roles'] = []
P['personas']['omar']['roles'] = ['member']
P['actors'] = {
  'push': {'label': 'Phone push service', 'kind': 'external'},
  'deploybot': {'label': 'DeployBot (third-party app server)', 'kind': 'external'},
  'partner-admin': {'label': "The partner company's admin", 'kind': 'external'},
  'clock': {'label': 'Clock', 'kind': 'timer'},
}
B = {  # screen-state bindings
 'Channel': {'archived': 'object:channel:archived', 'offline-banner': 'condition:offline', 'history-limited': 'condition:free-plan'},
 'Composer': {'send-failed': 'object:message:failed', 'uploading': 'object:file:uploading', 'upload-failed': 'object:file:failed', 'external-warning': 'object:channel:shared'},
 'Thread': {'parent-deleted': 'object:message:deleted'},
 'Search': {'history-limited': 'condition:free-plan'},
 'File viewer': {'deleted': 'object:file:deleted'},
 'Huddle': {'sharing-screen': 'object:huddle:sharing', 'viewing-screen': 'object:huddle:sharing', 'reconnecting': 'condition:offline'},
 'Invite people': {'plan-upsell': 'condition:free-plan', 'sent': 'object:membership:invited'},
 'Connect invite': {'awaiting-approval': 'object:membership:pending-approval', 'expired': 'object:membership:none'},
 'Admin: Members': {'deactivated': 'object:account:deactivated'},
 'App directory': {'requested': 'object:app:requested'},
 'Sign in': {'signed-out-notice': 'condition:session-expired'},
 'M Channel': {'offline-banner': 'condition:offline', 'queued-messages': 'condition:offline'},
 'M Thread': {'send-failed': 'object:message:failed'},
}
for sc, m in B.items():
    for st, w in m.items(): P['screens'][sc]['states'][st]['when'] = w
O = P['objects']
O['message']['transitions'] = [T('', None, 'draft'), T('', None, 'sent')] + O['message']['transitions']
for t in O['message']['transitions']:
    t.pop('object', None)
    if (t['from'], t['to']) == ('scheduled', 'sending'): t['cause'] = 'timer'
O['membership']['description'] += ". 'none' now only means an invite that expired or was declined: revision 2 has from:null for creation but no to:null for removal."
mt = []
for t in O['membership']['transitions']:
    t = dict(t)
    if t['from'] == 'none': t['from'] = None
    if (t['from'], t['to']) == ('invited', 'none'): t['cause'] = 'timer'
    mt.append(t)
O['membership']['transitions'] = mt
O['notification']['transitions'] = [{'from': None, 'to': 'queued'}] + O['notification']['transitions']
for t in O['notification']['transitions']:
    if (t['from'], t['to']) == ('suppressed', 'delivered'): t['cause'] = 'timer'
O['file']['transitions'] = [{'from': None, 'to': 'uploading'}] + O['file']['transitions']
O['app']['transitions'] = [{'from': None, 'to': 'requested'}] + O['app']['transitions']
at = [{'from': None, 'to': 'invited'}]
for t in O['account']['transitions']:
    t = dict(t)
    if t['to'] == 'deactivated':
        if t['from'] == 'active': at.append({'from': '*', 'to': 'deactivated'})
        continue
    if t['to'] in ('away', 'dnd') or (t['from'], t['to']) in (('away', 'active'), ('dnd', 'active')): t['cause'] = 'timer'
    at.append(t)
O['account']['transitions'] = at
C = P['conditions']
C['dnd']['concerns'] = ['actor:push']
C['notifications-off']['concerns'] = ['actor:push']
C['multi-device']['concerns'] = ['actor:push', 'object:notification']
C['free-plan']['concerns'] = ['screen:Search', 'group:guest', 'group:connect']
R = P['rules']
R['r-offline-queue']['appliesTo'] = {'groups': ['msg', 'notif', 'offline']}
R['r-archived']['appliesTo'] = {'groups': ['msg', 'notif', 'search', 'offline']}

for u in U.values():
    generic(P, u); fix_null(u, 'membership')
    u.setdefault('start', {})

# ---------- uc-msg-01 ----------
u = U['uc-msg-01']
u['start'].update(objects={'message': None, 'channel': 'shared', 'notification': None}, conditions=[])
s = step(u, 1); s['transitions'] = [T('message', None, 'draft')]; s.pop('note', None)
s = step(u, 2); s['transitions'] += [T('notification', None, 'queued')]
s = step(u, 3); s.update(actor='push', viewer='omar'); s.pop('note', None)
s = step(u, 4); s['transitions'] = [T('notification', 'delivered', 'read'), T('message', None, 'draft'), T('message', 'draft', 'sending'), T('message', 'sending', 'sent')]
s['note'] = "The message transitions are for Omar's reply, a second message. Revision 2 has no instance names."
step(u, 5)['viewer'] = 'maya'
step(u, '3a.1')['viewer'] = 'omar'; step(u, '3a.2').update(actor='clock', viewer='omar')
step(u, '3a.1')['views'] = [{'viewer': 'maya', 'surface': 'desktop', 'screen': 'Channel', 'screenState': 'messages'}]
step(u, '3b.1')['viewer'] = 'omar'
step(u, '5a.1').update(actor='push', viewer='maya'); step(u, '5a.1')['transitions'] = [T('notification', None, 'queued'), T('notification', 'queued', 'delivered')]
step(u, '6a.1')['viewer'] = 'maya'
ext(u, '1a.2a')['end'] = {'continues': 'uc-connect-01'}
ext(u, '6a')['mode'] = 'after'
addc(u, '4b', 'silent:4'); addc(u, '5a', 'silent:6')

# ---------- uc-connect-01 ----------
u = U['uc-connect-01']
u['start'].update(objects={'channel': 'public', 'membership': None, 'message': None}, conditions=[])
step(u, 1)['requires'] = 'member'
step(u, 5)['requires'] = 'admin'
step(u, 6)['viewer'] = 'maya'
step(u, 6)['views'] = [{'viewer': 'omar', 'surface': 'desktop', 'screen': 'Channel', 'screenState': 'messages'}]
s = step(u, 7); s['transitions'] = [T('message', None, 'draft')] + s['transitions']
step(u, '1a.2')['requires'] = 'admin'
step(u, '3a.1').update(actor='clock', viewer='omar')
step(u, '4b.1')['viewer'] = 'omar'; step(u, '4b.1').pop('note', None)
step(u, '4b.1a.1').update(actor='partner-admin', viewer='omar')
step(u, '5a.1')['requires'] = 'admin'; step(u, '5b.1')['requires'] = 'admin'
ext(u, '7a')['mode'] = 'after'
addc(u, '3a', 'silent:3')
NA(u, 'silent:7', "Nothing waits on Omar's hello; it only shows the channel works.")
NA(u, 'permission:5', "Only admins ever see the approval request; nobody else can attempt this step.")

# ---------- uc-msg-02 ----------
u = U['uc-msg-02']
u['start'].update(objects={'notification': 'delivered', 'message': 'sent', 'channel': 'public'}, conditions=[])
u['repeat'] = [{'from': 3, 'to': 5, 'until': 'Every Activity item is read.'}]
step(u, 3)['objects'] = ['message', 'notification', 'channel']
s = step(u, 4); s['transitions'] = [T('message', None, 'draft')] + s['transitions']
step(u, 5)['note'] = 'Stands in for the repeat of steps 3-5 (see repeat).'
e = ext(u, '5a'); e['at'] = '3-5'; e['mode'] = 'after'; e['end'] = {'rejoin': 3}
step(u, '5a.1')['transitions'] = [T('notification', None, 'queued'), T('notification', 'queued', 'delivered')]
step(u, '5a.1')['viewer'] = 'maya'

# ---------- uc-msg-03 ----------
u = U['uc-msg-03']
u['start'].update(objects={'message': 'sent'}, conditions=[])
step(u, 3)['viewer'] = 'raj'; step(u, 3).pop('note', None)
step(u, 3)['views'] = [{'viewer': 'omar', 'surface': 'push', 'screen': 'Push', 'screenState': 'mention'}]
step(u, 3)['note'] = "Omar's push, delivered earlier, keeps the old text: written as a view."
step(u, '1b.1a.2')['requires'] = 'admin'
step(u, '2c.1').update(actor='push', viewer='omar')
step(u, '2c.1')['transitions'] = [T('notification', None, 'queued'), T('notification', 'queued', 'delivered')]

# ---------- uc-notif-01 ----------
u = U['uc-notif-01']
u['start'].update(objects={'notification': 'queued', 'message': 'sent', 'file': None}, conditions=[])
step(u, 1).update(actor='push', viewer='maya')
s = step(u, 3); s['transitions'] = [T('message', None, 'draft')] + s['transitions']
s = step(u, 5); s['transitions'] = [T('file', None, 'uploading'), T('file', 'uploading', 'shared'), T('message', None, 'draft'), T('message', 'draft', 'sending'), T('message', 'sending', 'sent')]
step(u, '1a.1').update(actor='clock', viewer='maya')
step(u, '1c.1')['viewer'] = 'maya'; step(u, '1d.1')['viewer'] = 'maya'
step(u, '5a.1')['transitions'] = [T('file', None, 'uploading'), T('file', 'uploading', 'failed')]

# ---------- uc-offline-01 ----------
u = U['uc-offline-01']
u['start'].update(objects={'channel': 'public', 'message': None}, conditions=['offline'])
step(u, 1).pop('note', None)
s = step(u, 2); s['transitions'] = [T('message', None, 'draft')] + s['transitions']
step(u, 3)['viewer'] = 'maya'

# ---------- uc-search-01 ----------
u = U['uc-search-01']
u['start'].update(objects={'file': 'shared', 'message': 'sent', 'channel': 'shared'}, conditions=[])
step(u, 2)['requires'] = 'member'
addc(u, '2d', 'permission:2')
u['decisions']['permission:2'] = {'decision': 'handled', 'extensions': ['2d'], 'by': 'owner'}
addc(u, '3b', 'object:channel:public')

# ---------- uc-huddle-01 ----------
u = U['uc-huddle-01']
u['start'].update(objects={'huddle': 'idle', 'channel': 'shared'}, conditions=[])
step(u, 2)['viewer'] = 'omar'; step(u, 2).pop('note', None)
s = step(u, 4); s.pop('note', None); s['views'] = [{'viewer': 'omar', 'surface': 'desktop', 'screen': 'Huddle', 'screenState': 'viewing-screen'}]
step(u, 5)['views'] = [{'viewer': 'maya', 'surface': 'desktop', 'screen': 'Huddle', 'screenState': 'sharing-screen'}]
step(u, 6)['views'] = [{'viewer': 'omar', 'surface': 'desktop', 'screen': 'Channel', 'screenState': 'messages'}]
step(u, '3a.1')['transitions'] = [T('notification', None, 'queued'), T('notification', 'queued', 'delivered')]
step(u, '3a.1')['views'] = [{'viewer': 'omar', 'surface': 'push', 'screen': 'Push', 'screenState': 'huddle'}]
step(u, '3a.1a.1')['viewer'] = 'maya'
e = ext(u, '5a'); e['at'] = '3-6'; e['when'] = "Maya's connection drops."; e['mode'] = 'after'; e['end'] = {'rejoin': 5}
step(u, '5a.1')['viewer'] = 'maya'
step(u, '5a.1')['views'] = [{'viewer': 'omar', 'surface': 'desktop', 'screen': 'Huddle', 'screenState': 'viewing-screen'}]
step(u, '5a.1a.1')['viewer'] = 'omar'
ext(u, '5b')['mode'] = 'after'; step(u, '5b.1')['viewer'] = 'omar'
addc(u, '3a', 'silent:3')
for k in ('silent:4', 'silent:5', 'silent:6'):
    NA(u, k, 'Both are in the same live call; nobody is waiting on the other to act.')

# ---------- uc-guest-01 ----------
u = U['uc-guest-01']
u['start'].update(objects={'account': None, 'membership': None, 'message': None, 'channel': 'public'}, conditions=[])
step(u, 1)['requires'] = 'admin'
s = step(u, 2); s['transitions'] = [T('account', None, 'invited'), T('membership', None, 'invited')]; s.pop('note', None)
s = step(u, 4); s['objects'] = ['message', 'channel']; s['transitions'] = [T('message', None, 'draft')] + s['transitions']
step(u, 5).update(actor='clock', viewer='gwen')
step(u, '1b.2')['requires'] = 'admin'
addc(u, '1b', 'permission:1')
u['decisions']['permission:1'] = {'decision': 'handled', 'extensions': ['1b'], 'by': 'owner'}
step(u, '5a.1').update(actor='clock', viewer='raj')
step(u, '5b.1')['viewer'] = 'gwen'

# ---------- uc-admin-01 ----------
u = U['uc-admin-01']
u['start'].update(objects={'account': 'active', 'message': 'sent', 'membership': 'member'}, conditions=[])
step(u, 1)['requires'] = 'admin'
s = step(u, 3); s['viewer'] = 'maya'
s['views'] = [{'viewer': 'maya', 'surface': 'desktop', 'screen': 'Composer', 'screenState': 'mention-picker'},
              {'viewer': 'maya', 'surface': 'desktop', 'screen': 'Sidebar', 'screenState': 'default'}]
s['note'] = "Several screens of one viewer change at once; written as views with the same viewer. Dan's own screen cannot be shown: he is not a persona."
step(u, '2a.1')['viewer'] = 'maya'
step(u, '2b.1')['note'] = "This is Dan's phone. Dan is not a persona, so viewer cannot name him."
step(u, '3a.1')['viewer'] = 'maya'

# ---------- uc-app-01 ----------
u = U['uc-app-01']
u['start'].update(objects={'app': None, 'message': None, 'membership': None}, conditions=[])
s = step(u, 1); s['transitions'] = [T('app', None, 'requested')]; s.pop('note', None)
step(u, 2)['requires'] = 'admin'
s = step(u, 4); s['transitions'] = [T('message', None, 'sent')]; s['note'] = 'The message is posted by DeployBot in answer; the step is still Maya\'s.'
s = step(u, 5); s.update(actor='deploybot', viewer='maya'); s['note'] = 'Many updates, one step.'
step(u, 6)['requires'] = 'admin'
step(u, '2a.1')['requires'] = 'admin'
step(u, '5a.1').update(actor='deploybot', viewer='maya')
step(u, '5a.1')['transitions'] = [T('notification', None, 'queued'), T('notification', 'queued', 'delivered'), T('message', 'sent', 'edited')]
step(u, '6b.1')['requires'] = 'admin'; step(u, '6c.1')['requires'] = 'admin'
addc(u, '2b', 'silent:2'); addc(u, '4a', 'external:5'); addc(u, '5a', 'external:5')
addc(u, '6a', 'permission:6'); addc(u, '6c', 'silent:6')
u['decisions']['permission:6'] = {'decision': 'handled', 'extensions': ['6a'], 'by': 'owner'}
u['decisions']['external:5'] = {'decision': 'handled', 'extensions': ['4a', '5a'], 'by': 'owner'}
NA(u, 'permission:2', 'Only admins ever see the request; Maya asking instead of approving is the main scenario.')

# huddle: Maya's screen changes when Omar joins
step(U['uc-huddle-01'], 3)['views'] = [{'viewer': 'maya', 'surface': 'desktop', 'screen': 'Huddle', 'screenState': 'connected'}]
step(U['uc-huddle-01'], '3a.1').update(surface='desktop', screen='Huddle', screenState='alone')
step(U['uc-connect-01'], 1)  # no-op
U['uc-connect-01']['decisions']['object:membership:none'] = {'decision': 'handled', 'extensions': ['3a', '4b.1a', '5a'], 'by': 'owner'}
OV = {  # hand corrections to the mechanical screen/ends pass: (screen, state, ends-or-None)
 'uc-app-01': {'3': ('App directory', 'app-page', None), '4': ('Channel', 'messages', ('App message', 'buttons')),
               '6': ('App message', 'working', ('App message', 'done')), '6b.1': ('App message', 'working', ('App message', 'done')),
               '6c.1': ('App message', 'done', ('App message', 'expired')), '4a.1': ('Channel', 'messages', None)},
 'uc-guest-01': {'4': ('Channel', 'messages', ('Sidebar', 'guest-limited')), '4a.1': ('Channel', 'messages', ('Composer', 'not-in-channel-warning')),
                 '4b.1': ('Channel', 'messages', ('Search', 'results'))},
 'uc-huddle-01': {'1': ('Channel', 'messages', ('Huddle', 'alone')), '1a.1': ('Channel', 'messages', ('Huddle', 'mic-blocked')),
                  '1b.1': ('Channel', 'messages', ('Huddle', 'connected')), '3a.1': ('Huddle', 'alone', None)},
 'uc-notif-01': {'5a.1': ('Thread', 'replies', ('Composer', 'upload-failed'))},
 'uc-search-01': {'1': ('Search', 'typing-suggestions', None)},
 'uc-offline-01': {'1': ('M Channel', 'offline-banner', None)},
 'uc-msg-02': {'1': ('Sidebar', 'unreads', None)},
}
import os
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
json.dump(report, open(STRESS + '/tools2/slack-pruned.json', 'w'), indent=1)
print({k: len(v) for k, v in report.items()}, sum(len(v) for v in report.values()))
