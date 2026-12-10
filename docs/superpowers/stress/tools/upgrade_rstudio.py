#!/usr/bin/env python3
"""Re-express the round-1 RStudio model in spec revision 2. Reads rstudio/.journeys, writes rstudio-v2/.journeys."""
import json, os, glob, copy
B = '/tmp/claude-0/s/790147121819/scratchpad/stress'
SRC, DST = B + '/rstudio/.journeys', B + '/rstudio-v2/.journeys'
P = json.load(open(SRC + '/project.json'))
U = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(SRC + '/use-cases/*.json')}

# ---------------- project.json ----------------
P['personas']['ana']['roles'] = []
P['personas']['dev']['roles'] = []
P['personas']['tess']['roles'] = ['instructor']
P['personas']['omar']['roles'] = ['admin']
P['personas']['student'] = {'label': 'Student', 'roles': [],
    'description': 'One of thirty in Tess\'s class. Acts in the classroom use case; has no goal of their own in this model.'}
P['actors'] = {
    'r':      {'label': 'R process (and what it calls: CRAN downloads, compilers, renv)', 'kind': 'external'},
    'quarto': {'label': 'Quarto render process (with pandoc and LaTeX)', 'kind': 'external'},
    'clock':  {'label': 'Server idle timeout', 'kind': 'timer'},
}
def bind(screen, state, when): P['screens'][screen]['states'][state]['when'] = when
for sc, st, w in [
    ('Source', 'unsaved', 'object:script:unsaved'), ('Source', 'debug-line', 'object:session:debugging'),
    ('Source', 'breakpoint-deferred', 'object:breakpoint:deferred'), ('Source', 'changed-on-disk', 'object:script:changed-on-disk'),
    ('Source', 'recovered', 'object:script:recovered'), ('Source', 'missing-package-banner', 'object:package:not-installed'),
    ('Source', 'conflict-markers', 'object:repo:conflicted'),
    ('Console', 'busy', 'object:session:busy'), ('Console', 'continuation', 'object:session:awaiting-input'),
    ('Console', 'browse', 'object:session:debugging'), ('Console', 'restarted', 'object:session:starting'),
    ('Environment', 'function-frame', 'object:session:debugging'), ('Environment', 'stale', 'object:session:busy'),
    ('Packages', 'renv-library', 'object:library:synced'), ('Packages', 'renv-out-of-sync', 'object:library:out-of-sync'),
    ('Packages', 'updates-available', 'object:package:outdated'),
    ('Viewer', 'shiny-running', 'object:app:running'), ('Viewer', 'shiny-greyed', 'object:app:greyed'),
    ('Git', 'clean', 'object:repo:clean'), ('Git', 'conflict', 'object:repo:conflicted'), ('Git', 'no-repo', 'object:repo:none'),
    ('Render', 'failed', 'object:render:failed'), ('Render', 'done', 'object:render:succeeded'), ('Render', 'stopped', 'object:render:stopped'),
    ('Reconnect overlay', 'reconnecting', 'object:session:disconnected'),
    ('Server home', 'session-suspended', 'object:session:suspended'),
    ('Session aborted dialog', 'aborted', 'object:session:crashed'),
]: bind(sc, st, w)
P['screens']['Server shell'] = {'surface': 'shell', 'external': True, 'description': 'The admin\'s shell on the server. Not part of the product.'}
P['screens']['OS file manager'] = {'surface': 'desktop', 'external': True, 'description': 'Finder / Explorer.'}
P['screens']['Git host'] = {'surface': 'desktop', 'external': True, 'description': 'The git host\'s token page, in a web browser.'}

def tr(obj): return P['objects'][obj]['transitions']
def cause(obj, f, t, c):
    for x in tr(obj):
        if x['from'] == f and x['to'] == t: x['cause'] = c; return
    raise KeyError((obj, f, t))
# session: crash from any state, by an outside cause; network and timeout causes
P['objects']['session']['transitions'] = [x for x in tr('session') if x['to'] != 'crashed']
tr('session').insert(0, {'from': None, 'to': 'starting'})
tr('session').append({'from': '*', 'to': 'crashed', 'cause': 'external'})
cause('session', 'idle', 'disconnected', 'external'); cause('session', 'busy', 'disconnected', 'external')
cause('session', 'disconnected', 'idle', 'external'); cause('session', 'idle', 'suspended', 'timer')
tr('script').insert(0, {'from': None, 'to': 'untitled'})
cause('script', 'saved', 'changed-on-disk', 'external'); cause('script', 'unsaved', 'changed-on-disk', 'external')
tr('render').insert(0, {'from': None, 'to': 'running'})
cause('package', 'installed', 'outdated', 'external')
cause('repo', 'clean', 'diverged', 'external'); cause('repo', 'ahead', 'diverged', 'external')
tr('breakpoint').insert(0, {'from': None, 'to': 'deferred'})

C = P['conditions']
C['offline']['concerns'] = ['object:package', 'object:library', 'object:repo']
C['no-build-tools']['concerns'] = ['object:package', 'object:library']
C['library-not-writable']['concerns'] = ['object:package', 'object:library']
C['low-memory']['concerns'] = ['object:session']
C['workspace-restored']['concerns'] = ['object:session']
C['same-project-twice']['concerns'] = ['object:script', 'object:session']
C['r-version-mismatch']['concerns'] = ['object:package', 'object:library', 'group:session']
R = P['rules']
R['r-busy']['appliesTo'] = {'groups': ['run', 'doc', 'debug', 'shiny', 'build']}
R['r-conn']['appliesTo'] = {'surfaces': ['browser']}

# ---------------- helpers ----------------
def S(st, screen='keep', state=None, ends=None, actor=None, **kw):
    if screen != 'keep':
        st['screen'] = screen
        st.pop('screenState', None)
        if state: st['screenState'] = state
    if ends:
        st['ends'] = {'screen': ends[0]}
        if len(ends) > 1 and ends[1]: st['ends']['screenState'] = ends[1]
    if actor: st['actor'] = actor
    st.update(kw)
def ext(uc, eid):
    for e in uc['extensions']:
        if e['id'] == eid: return e
    raise KeyError(eid)
def E(uc, eid, n): return ext(uc, eid)['steps'][n - 1]

for uc in U.values():
    for e in uc['extensions']:
        c = e.pop('candidate', None)
        if c: e['candidates'] = [c]
    for k in list(uc['decisions']):
        d = uc['decisions'][k]
        if k.startswith('persona:'): del uc['decisions'][k]; continue
        if 'extension' in d: d['extensions'] = [d.pop('extension')]
def addc(uc, eid, *keys):
    e = ext(uc, eid); e.setdefault('candidates', [])
    for k in keys:
        if k not in e['candidates']: e['candidates'].append(k)

# ---------------- uc-run-01 ----------------
u = U['uc-run-01']; s = u['steps']
u['start'] = {'objects': {'script': 'saved', 'session': 'idle', 'package': 'loaded'}}
u['repeat'] = [{'from': 4, 'to': 5, 'until': 'The picture answers the question.'}]
u['frequency'].pop('note', None)
S(s[0], 'Source', ends=('Console',))
S(s[2], 'Environment', ends=('Data viewer', 'table'))
S(s[3], 'Source', ends=('Console',))
S(s[4], 'Source', ends=('Plots', 'plot'))
S(s[5], 'Source', 'unsaved', ends=('Source',)); s[5]['note'] = 'The repeat of steps 4-5 is now in `repeat`.'
S(E(u, '1a', 1), 'Source', ends=('Console', 'error')); S(E(u, '1a', 2), 'Source', ends=('Console',))
ext(u, '1b')['steps'] = [{'actor': 'ana', 'action': 'Install the package.', 'surface': 'desktop', 'include': 'uc-pkg-01',
    'note': 'Was two steps (banner, Click Install) that squashed uc-pkg-01 into one line. Now an include.'}]
S(E(u, '3a', 1), 'Environment', ends=('Data viewer', 'truncated'))
S(E(u, '4a', 1), 'Source', ends=('Console', 'continuation')); S(E(u, '4a', 2), 'Console', 'continuation', ends=('Console',))
addc(u, '4a', 'object:session:awaiting-input')
ext(u, '4b')['at'] = '4-5'
S(E(u, '4b', 1), 'Source', ends=('Console', 'busy'))
S(E(u, '5a', 1), 'Source', ends=('Plots', 'error')); S(E(u, '5a', 2), 'Plots', 'error', ends=('Plots', 'plot'))

# ---------------- uc-run-02 ----------------
u = U['uc-run-02']; s = u['steps']
u['start'] = {'objects': {'script': 'saved', 'session': 'idle'}}
S(s[0], 'Source', ends=('Console', 'busy'))
S(s[2], 'Console', 'busy', ends=('Console',))
S(s[3], 'Source', ends=('Console', 'busy'))
S(s[4], actor='r')
S(E(u, '1a', 1), 'Source', ends=('Render', 'running')); S(E(u, '1a', 2), actor='r')
S(E(u, '3a', 1), 'Console', 'busy', ends=('Terminate R dialog',)); S(E(u, '3a', 2), 'Terminate R dialog', ends=('Console', 'restarted'))
S(E(u, '3a.1a', 1), actor='r'); S(E(u, '5a', 1), actor='r')
addc(u, '5a', 'external:5')

# ---------------- uc-pkg-01 ----------------
u = U['uc-pkg-01']; s = u['steps']
u['start'] = {'objects': {'script': 'saved', 'package': 'not-installed', 'session': 'idle'}}
S(s[1], 'Source', 'missing-package-banner', ends=('Console', 'busy'))
S(s[2], actor='r')
S(s[3], 'Console', ends=('Packages',))
S(E(u, '2a', 1), 'Source', 'missing-package-banner', ends=('Console', 'error'))
S(E(u, '2b', 1), 'Source', 'missing-package-banner', ends=('Install packages dialog', 'restart-prompt'))
S(E(u, '2b', 2), 'Install packages dialog', 'restart-prompt', ends=('Console', 'restarted'))
S(E(u, '2b.1a', 1), 'Install packages dialog', 'restart-prompt', ends=('Console', 'busy'))
S(E(u, '2b.1a', 2), 'Console', ends=('Console', 'error'))
S(E(u, '3a', 1), actor='r'); S(E(u, '3a', 2), 'Install packages dialog', 'compile-prompt', ends=('Console', 'busy'))
S(E(u, '3a.2a', 1), actor='r'); S(E(u, '3b', 1), actor='r')
S(E(u, '3b', 2), 'Install packages dialog', 'personal-library-prompt', ends=('Console', 'busy'))
S(E(u, '3c', 1), actor='r')
addc(u, '3a', 'external:3'); addc(u, '3c', 'external:3')

# ---------------- uc-pkg-02 ----------------
u = U['uc-pkg-02']; s = u['steps']
u['start'] = {'objects': {'session': 'idle', 'library': 'out-of-sync', 'package': 'not-installed'}}
S(s[0], 'Console', ends=('Console', 'restarted'))
S(s[1], 'Console', ends=('Console', 'continuation'))
S(s[2], 'Console', 'continuation', ends=('Console', 'busy'))
S(s[3], actor='r')
S(E(u, '1a', 1), 'Console', ends=('Console', 'error')); S(E(u, '1b', 1), 'Console', ends=('Console', 'restarted'))
S(E(u, '3a', 1), 'Console', 'continuation', ends=('Console',))
S(E(u, '4a', 1), actor='r'); S(E(u, '4a', 2), 'Console', ends=('Packages', 'renv-library'))
S(E(u, '4a.1a', 1), actor='r'); S(E(u, '4b', 1), actor='r')
S(E(u, '4b', 2), 'Console', ends=('Console', 'restarted'))
S(E(u, '5a', 1), 'Packages', 'renv-library', ends=('Packages', 'renv-out-of-sync'))
S(E(u, '5a', 2), 'Console', ends=('Packages', 'renv-library'))
ext(u, '5a')['mode'] = 'after'
addc(u, '4a', 'external:4'); addc(u, '4b', 'external:4')

# ---------------- uc-session-01 ----------------
u = U['uc-session-01']; s = u['steps']
u['start'] = {'objects': {'session': 'idle'}, 'conditions': ['connection-drop']}
S(s[0], 'Console', ends=('Console', 'busy'))
S(s[2], 'Reconnect overlay', 'reconnecting', ends=('Console', 'busy'))
S(s[3], actor='r')
S(E(u, '3a', 2), 'Sign in', 'expired', ends=('Console', 'busy'))
e = ext(u, '3b'); e['at'] = 2; e['mode'] = 'after'
S(E(u, '3b', 1), actor='clock'); E(u, '3b', 1)['note'] = 'Was attached at 3 for want of a place. Now: at 2, mode after, done by a timer.'
addc(u, '3b', 'object:session:suspended')
S(E(u, '3b.2a', 1), 'Console', ends=('Console', 'error'))
addc(u, '3e', 'condition:same-project-twice')
S(E(u, '4a', 1), actor='r'); addc(u, '4a', 'external:4')

# ---------------- uc-doc-01 ----------------
u = U['uc-doc-01']; s = u['steps']
u['start'] = {'objects': {'script': 'unsaved', 'session': 'idle', 'render': None}}
S(s[0], 'Source', ends=('Source', 'chunk-output'))
S(s[1], 'Source', ends=('Render', 'running')); s[1]['transitions'].append({'object': 'render', 'to': 'running'})
s[1]['note'] = 'The render is created here (start.objects says render: null). `from` is omitted because extensions 3a and 3b rejoin this step with the render in state failed.'
S(s[2], actor='quarto')
S(s[3], 'Source', ends=('Render', 'running'))
S(s[4], actor='quarto')
S(E(u, '3a', 1), actor='quarto'); S(E(u, '3a', 2), 'Render', 'failed', ends=('Source', 'unsaved'))
S(E(u, '3b', 1), actor='quarto')
S(E(u, '3c', 1), 'Render', 'running', ends=('Render', 'stopped'))
S(E(u, '3d', 2), 'Render', 'done', ends=('Viewer', 'html'))
S(E(u, '5a', 1), actor='quarto'); S(E(u, '5b', 1), actor='quarto')
addc(u, '3a', 'external:3'); addc(u, '3b', 'external:3'); addc(u, '5a', 'external:5'); addc(u, '5b', 'external:5')

# ---------------- uc-doc-02 ----------------
u = U['uc-doc-02']; s = u['steps']
u['start'] = {'objects': {'session': 'idle'}}
S(s[0], 'Source', ends=('Plots', 'plot'))
S(s[1], 'Plots', 'plot', ends=('Export plot dialog', 'form'))
S(s[2], 'Export plot dialog', 'form', ends=('Files', 'list'))
S(E(u, '1a', 1), 'Source', ends=('Plots', 'error'))
S(E(u, '2a', 1), 'Plots', 'plot', ends=('Plots', 'history'))
S(E(u, '3a', 1), 'Export plot dialog', 'form', ends=('Export plot dialog', 'overwrite-confirm'))

# ---------------- uc-git-01 ----------------
u = U['uc-git-01']; s = u['steps']
u['start'] = {'objects': {'repo': 'modified', 'script': 'saved'}}
S(s[1], 'Git', 'changes', ends=('Review changes', 'diff'))
S(s[3], 'Review changes', 'diff', ends=('Review changes', 'pushing'))
S(E(u, '1a', 2), 'Files', 'list', ends=('Git', 'changes'))
S(E(u, '2a', 1), 'Git', 'changes', ends=('Review changes', 'diff'))
S(E(u, '4a', 1), 'Review changes', 'diff', ends=('Review changes', 'auth-failed'))
S(E(u, '4a', 2), 'Git host')
S(E(u, '4b', 1), 'Review changes', 'diff', ends=('Review changes', 'push-rejected'))
S(E(u, '4b', 2), 'Review changes', 'push-rejected', ends=('Review changes', 'diff'))
S(E(u, '4b.2a', 1), 'Review changes', 'push-rejected', ends=('Git', 'conflict'))
S(E(u, '4b.2a', 2), 'Source', 'conflict-markers', ends=('Git', 'changes'))
S(E(u, '4c', 1), 'Review changes', 'diff', ends=('Review changes', 'push-rejected'))

# ---------------- uc-build-01 ----------------
u = U['uc-build-01']; s = u['steps']
u['start'] = {'objects': {'script': 'saved', 'package': 'loaded', 'session': 'idle'}}
S(s[3], 'Source', ends=('Build', 'passed'))
S(s[4], 'Source', ends=('Build', 'passed'))
S(E(u, '2a', 1), 'Console', ends=('Source', 'diagnostics'))
S(E(u, '2b', 1), 'Console', ends=('Console', 'error'))
S(E(u, '3a', 1), 'Console', ends=('Console', 'restarted'))
S(E(u, '4a', 1), 'Source', ends=('Build', 'failed'))
S(E(u, '5a', 1), 'Build', 'running', ends=('Build', 'idle'))
S(E(u, '5b', 1), 'Build', 'passed', ends=('Source',))

# ---------------- uc-debug-01 ----------------
u = U['uc-debug-01']; s = u['steps']
u['start'] = {'objects': {'script': 'saved', 'session': 'idle', 'breakpoint': None}}
S(s[0], 'Source', ends=('Source', 'breakpoint-deferred')); s[0]['transitions'] = [{'object': 'breakpoint', 'from': None, 'to': 'deferred'}]
s[0]['note'] = 'The breakpoint is created here: from null.'
S(s[1], 'Source')
S(s[2], 'Console', ends=('Console', 'browse'))
s[2]['note'] = 'Four panes change in one step. Source:debug-line and Environment:function-frame are now bound to session:debugging, so they are reached by the transition.'
S(s[3], 'Source', 'debug-line', ends=('Environment', 'function-frame'))
S(s[4], 'Console', 'browse')
S(s[5], 'Console', 'browse', ends=('Console',))
S(s[6], 'Source')
S(E(u, '3a', 1), 'Console', ends=('Console', 'error')); S(E(u, '3a', 2), 'Console', 'error', ends=('Console', 'browse'))
S(E(u, '4a', 1), 'Source', 'debug-line', ends=('Source', 'read-only-code'))
S(E(u, '5a', 1), 'Source', 'debug-line', ends=('Source', 'unsaved'))
S(E(u, '5b', 1), 'Console', 'browse', ends=('Console',))

# ---------------- uc-shiny-01 ----------------
u = U['uc-shiny-01']; s = u['steps']
u['start'] = {'objects': {'app': 'stopped', 'session': 'idle', 'script': 'saved'}}
S(s[0], 'Source', ends=('Viewer', 'shiny-running'))
S(s[4], 'Console', 'busy', ends=('Console',))
s[3]['transitions'] = [{'object': 'app', 'to': 'stopped'}, {'object': 'app', 'to': 'running'}]
s[3]['note'] = '`from` omitted: extension 2a rejoins before this step with the app greyed.'
S(E(u, '1a', 1), 'Source', ends=('Console', 'error'))
S(E(u, '1b', 1), 'Source', ends=('Viewer', 'shiny-running'))
S(E(u, '2a', 1), 'Viewer', 'shiny-running', ends=('Viewer', 'shiny-greyed'))
ext(u, '2b')['at'] = '2-4'
S(E(u, '2b', 1), 'Source', ends=('Console', 'busy'))
S(E(u, '2c', 1), 'Viewer', 'shiny-running', ends=('Console', 'browse'))
S(E(u, '2c', 2), 'Console', 'browse', ends=('Viewer', 'shiny-running'))

# ---------------- uc-session-02 ----------------
u = U['uc-session-02']; s = u['steps']
u['start'] = {'objects': {'session': 'busy', 'script': 'unsaved'}}
S(s[0], actor='r', viewer='ana')
S(s[1], 'Session aborted dialog', 'aborted', ends=('Console', 'restarted'))
S(s[3], 'Source', 'recovered', ends=('Source',))
S(s[4], 'Source', ends=('Environment', 'global'))
S(E(u, '2a', 2), 'OS file manager', ends=('Console', 'restarted'))
E(u, '2a', 2)['note'] = 'The fix is outside the product: an external screen.'
S(E(u, '5a', 1), actor='r')

# ---------------- uc-session-03 ----------------
u = U['uc-session-03']; s = u['steps']
u['personas'] = ['tess', 'omar', 'student']
u['start'] = {'objects': {'package': 'not-installed', 'repo': 'none', 'session': None}}
S(s[0], 'Server shell', requires='admin')
S(s[1], 'New project wizard', 'clone', ends=('Console',))
s[1]['transitions'] = [{'object': 'repo', 'from': 'none', 'to': 'clean'}, {'object': 'session', 'from': None, 'to': 'starting'}, {'object': 'session', 'from': 'starting', 'to': 'idle'}]
S(s[2], actor='student'); s[2]['note'] = 'The actors are thirty students: now a persona with no goal. One `session` still stands for thirty.'
S(s[3], 'Console', ends=('Console',), actor='student')
S(E(u, '2a', 1), 'Sign in', 'form', ends=('Sign in', 'refused'), actor='student')
S(E(u, '2a', 2), 'Server shell', requires='admin')
S(E(u, '2b', 1), 'New project wizard', 'clone', ends=('New project wizard', 'clone-failed'))
S(E(u, '4b', 1), 'Console', ends=('Console', 'error'), actor='student', surface='browser')
S(E(u, '4c', 1), requires='admin')
addc(u, '2a', 'silent:3')

# ---------------- uc-settings-01 ----------------
u = U['uc-settings-01']; s = u['steps']
S(s[1], 'Keyboard shortcuts', 'list', ends=('Keyboard shortcuts', 'modified'))
S(s[2], 'Keyboard shortcuts', 'modified', ends=('Source',))
S(E(u, '2a', 1), 'Keyboard shortcuts', 'list', ends=('Keyboard shortcuts', 'conflict'))

json.dump(P, open(DST + '/project.json', 'w'), indent=2, ensure_ascii=False)
for k, uc in U.items():
    json.dump(uc, open(f'{DST}/use-cases/{k}.json', 'w'), indent=2, ensure_ascii=False)
print('written', len(U))

# ---------------- decisions: drop keys that are no longer candidates; decide the new kinds ----------------
src = open(B + '/derive2.py').read().rsplit('\nmain()', 1)[0]
ns = {}; exec(src, ns)
dropped = {}
for k, uc in U.items():
    c, _ = ns['candidates'](P, copy.deepcopy(uc))
    for key in list(uc['decisions']):
        if key not in c:
            dropped.setdefault(uc['decisions'][key]['decision'], []).append((k, key)); del uc['decisions'][key]
print('dropped stale decisions:', {d: len(v) for d, v in dropped.items()})
D = U['uc-session-02']['decisions']
D['external:1'] = {'decision': 'not-applicable', 'reason': 'This step is the failure: the use case starts with R crashing.', 'by': 'owner'}
D = U['uc-session-03']['decisions']
D['silent:2'] = {'decision': 'not-applicable', 'reason': 'Tess is the one who wants this; if she does not act there is no use case. The real question at this hand-off is the reverse (Omar has not done step 1), which no key asks.', 'by': 'owner'}
D['silent:3'] = {'decision': 'handled', 'extensions': ['2a'], 'by': 'owner'}
D['permission:1'] = {'decision': 'elsewhere', 'useCase': 'uc-pkg-01', 'by': 'owner'}
# not-applicable decisions whose reason was "another use case covers it" become `elsewhere`
ELSE = {('uc-run-01', 'screen:Source:chunk-output'): 'uc-doc-01', ('uc-run-01', 'screen:Source:read-only-code'): 'uc-debug-01',
        ('uc-pkg-01', 'screen:Source:chunk-output'): 'uc-doc-01', ('uc-pkg-01', 'screen:Source:read-only-code'): 'uc-debug-01',
        ('uc-pkg-01', 'screen:Source:diagnostics'): 'uc-build-01',
        ('uc-doc-01', 'screen:Source:read-only-code'): 'uc-debug-01', ('uc-doc-01', 'screen:Source:diagnostics'): 'uc-build-01'}
for (k, key), target in ELSE.items():
    d = U[k]['decisions'].get(key)
    if d and d['decision'] == 'not-applicable':
        U[k]['decisions'][key] = {'decision': 'elsewhere', 'useCase': target, 'by': d['by'], **({'confirmed': False} if d.get('confirmed') is False else {})}
for k, uc in U.items():
    json.dump(uc, open(f'{DST}/use-cases/{k}.json', 'w'), indent=2, ensure_ascii=False)
for k in ['uc-run-01', 'uc-pkg-01', 'uc-session-01', 'uc-doc-01']:
    for key, d in U[k]['decisions'].items():
        if d['decision'] != 'handled': print(k, key, d['decision'], '|', d.get('reason', d.get('useCase')))
