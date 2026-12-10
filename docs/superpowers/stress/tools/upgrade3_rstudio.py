#!/usr/bin/env python3
"""Re-express the revision-2 RStudio model in spec revision 3. Reads rstudio-v2/.journeys, writes rstudio-v3/.journeys."""
import json, os, glob, re, sys
B = '/tmp/claude-0/s/790147121819/scratchpad/stress'
SRC, DST = B + '/rstudio-v2/.journeys', B + '/rstudio-v3/.journeys'
P = json.load(open(SRC + '/project.json'))
U = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(SRC + '/use-cases/*.json')}

IDS = {  # main step ids, then old extension id -> new id
 'uc-run-01': (['read', 'env', 'view', 'summarise', 'plot', 'save'],
   {'1a': 'line-errors', '1b': 'pkg-missing', '3a': 'wide-data', '4a': 'incomplete', '4b': 'still-running', '5a': 'pane-small'}),
 'uc-run-02': (['source', 'stale', 'stop', 'fix', 'done'],
   {'1a': 'bg-job', '3a': 'wont-stop', '3a.1a': 'late-interrupt', '5a': 'out-of-memory', '5b': 'types-ahead'}),
 'uc-pkg-01': (['banner', 'install', 'unpack', 'load'],
   {'2a': 'offline', '2b': 'dep-loaded', '2b.1a': 'no-restart', '3a': 'no-binary', '3a.2a': 'no-compiler', '3b': 'not-writable', '3c': 'lock'}),
 'uc-pkg-02': (['open', 'restore', 'confirm', 'restored', 'run'],
   {'1a': 'offline', '1b': 'r-version', '3a': 'declines', '4a': 'compile-fails', '4a.1a': 'no-compiler', '4b': 'private-repo', '5a': 'later-install'}),
 'uc-session-01': (['start', 'drop', 'return', 'done'],
   {'3a': 'signin-expired', '3b': 'suspended', '3b.2a': 'dead-pointer', '3b.2b': 'cannot-load', '3c': 'killed', '3d': 'still-down', '3e': 'elsewhere', '4a': 'sim-failed'}),
 'uc-doc-01': (['chunk', 'render', 'html', 'render-pdf', 'pdf'],
   {'3a': 'chunk-error', '3b': 'session-only', '3c': 'stopped', '3d': 'popup-blocked', '5a': 'no-latex', '5a.2a': 'offline', '5b': 'latex-fails'}),
 'uc-doc-02': (['draw', 'export', 'save'],
   {'1a': 'pane-small', '2a': 'earlier-plot', '2b': 'plots-empty', '3a': 'overwrite', '3b': 'tiny-text'}),
 'uc-git-01': (['pane', 'stage', 'commit', 'push'],
   {'1a': 'no-repo', '2a': 'unsaved', '4a': 'auth', '4b': 'behind', '4b.2a': 'conflict', '4c': 'offline'}),
 'uc-build-01': (['edit', 'load-all', 'try', 'test', 'check'],
   {'2a': 'compile-error', '2b': 'no-compiler', '3a': 'old-copy', '4a': 'test-fails', '5a': 'stop-check', '5b': 'note'}),
 'uc-debug-01': (['set-bp', 'source', 'call', 'step', 'eval', 'stop', 'fix'],
   {'3a': 'error-first', '4a': 'no-source', '5a': 'edit-paused', '5b': 'continue'}),
 'uc-shiny-01': (['run', 'use', 'edit', 'reload', 'stop'],
   {'1a': 'wont-start', '1b': 'bg-job', '2a': 'reactive-error', '2b': 'line-while-running', '2c': 'browser-call'}),
 'uc-session-02': (['crash', 'new-session', 'recovered', 'save', 'rebuild'],
   {'2a': 'crash-on-start', '3a': 'lost-seconds', '5a': 'crash-again', '5b': 'results-lost'}),
 'uc-session-03': (['site-install', 'clone', 'students-clone', 'first-chunk'],
   {'2a': 'not-in-group', '2b': 'clone-fails', '4a': 'over-memory', '4b': 'personal-copy', '4c': 'stuck'}),
 'uc-settings-01': (['find', 'rebind', 'apply'],
   {'2a': 'key-conflict', '3a': 'browser-keys', '3b': 'other-computer'}),
}

def none(t):
    if 'from' in t and t['from'] is None: t['from'] = 'none'
    return t

# ---------------- generic: ids, references, answers, decisions ----------------
for k, uc in U.items():
    sids, emap = IDS[k]
    assert len(sids) == len(uc['steps']) and set(emap) == {e['id'] for e in uc['extensions']}, k
    for sid, st in zip(sids, uc['steps']):
        st['id'] = sid
    def ref(x):
        x = str(x)
        if x.isdigit(): return sids[int(x) - 1]
        m = re.match(r'^(\d+)-(\d+)$', x)
        if m: return f'{sids[int(m.group(1)) - 1]}..{sids[int(m.group(2)) - 1]}'
        m = re.match(r'^(.+)\.(\d+)$', x)
        return f'{emap[m.group(1)]}-{m.group(2)}'
    for e in uc['extensions']:
        e['id'] = emap[e['id']]
        for i, st in enumerate(e['steps'], 1): st['id'] = f'{e["id"]}-{i}'
        e['at'] = ref(e['at'])
        if 'rejoin' in e['end']: e['end']['rejoin'] = ref(e['end']['rejoin'])
        old = e.pop('candidates', [])
        conds = [c for c in old if c.startswith('condition:')]
        if conds: e['on'] = conds[0]
        # object and screen keys: kept in `answers` only if the first step does not already show them (checked after the run)
        rest = [c for c in old if c.split(':')[0] in ('object', 'screen')] + conds[1:]
        if rest: e['answers'] = rest
    for r in uc.get('repeat', []): r['from'], r['to'] = ref(r['from']), ref(r['to'])
    for st in uc['steps'] + [s for e in uc['extensions'] for s in e['steps']]:
        for t in st.get('transitions', []): none(t)
    so = (uc.get('start') or {}).get('objects') or {}
    for o in so:
        if so[o] is None: so[o] = 'none'
    # decisions: `handled` is derived now; new-kind keys are rewritten by hand below
    for key in list(uc['decisions']):
        d = uc['decisions'][key]
        if d['decision'] == 'handled' or re.match(r'^(external|silent|permission):\d+$', key): del uc['decisions'][key]; continue
        d.pop('extensions', None)
        if 'confirmed' in d: d['reviewed'] = d.pop('confirmed')
    f = uc.get('frequency') or {}
    if 'confirmed' in f: f['reviewed'] = f.pop('confirmed')

def step(uc, sid):
    for st in uc['steps'] + [s for e in uc['extensions'] for s in e['steps']]:
        if st['id'] == sid: return st
    raise KeyError(sid)
def ext(uc, eid):
    for e in uc['extensions']:
        if e['id'] == eid: return e
    raise KeyError(eid)
def ans(uc, eid, *keys):
    e = ext(uc, eid); e.setdefault('answers', [])
    for key in keys:
        if key not in e['answers']: e['answers'].append(key)
def uses(uc, **kw):
    for sid, lst in kw.items(): step(uc, sid.replace('_', '-'))['uses'] = lst
def nofrom(uc, sid, obj=None):
    for t in step(uc, sid).get('transitions', []):
        if obj is None or t['object'] == obj: t.pop('from', None)
def rename_obj(st, old, new):
    st['objects'] = [new if o == old else o for o in st.get('objects', [])]
    for t in st.get('transitions', []):
        if t['object'] == old: t['object'] = new

# ---------------- project.json ----------------
for o in P['objects'].values():
    for t in o['transitions']: none(t)
P['actors']['cran'] = {'label': 'CRAN and other package repositories', 'kind': 'external'}
P['actors']['git-host'] = {'label': 'The git remote (GitHub and the like)', 'kind': 'external'}
P['actors']['r']['label'] = 'R process (and what it runs locally: compilers, renv)'
ses = P['objects']['session']
for t in ses['transitions']:
    if t['to'] in ('suspended', 'disconnected') or (t['from'] == 'disconnected' and t.get('cause')): t['surfaces'] = ['browser']
    if t['from'] == '*': t['except'] = ['suspended', 'ended', 'crashed']
P['objects']['breakpoint']['states']['cleared'] = {'final': True}
S = P['screens']
S['Admin dashboard']['requires'] = 'admin'; S['Server shell']['requires'] = 'admin'
for sc, st in [('Source', 'chunk-output'), ('Plots', 'history'), ('Viewer', 'html'), ('Viewer', 'pdf'), ('Build', 'running'),
               ('Review changes', 'pushing'), ('New project wizard', 'clone')]:
    S[sc]['states'][st]['ask'] = False
C = P['conditions']
C['first-run']['concerns'] = ['group:settings']
C['client'] = {'label': 'Where the IDE runs', 'values': ['desktop', 'browser'], 'surfaces': ['desktop'],
               'concerns': ['screen:Viewer', 'screen:Keyboard shortcuts', 'screen:Export plot dialog', 'screen:Files']}
del P['rules']['r-crash']
P['rules']['r-error'] = {'text': 'When R code errors or is slow, the console prints the error in red (or stays busy with the Stop button shown) and the prompt returns; nothing else in the IDE changes.',
                         'decides': 'external:r@*'}
P['extensions'] = [{
    'id': 'crash', 'at': '*', 'when': 'The R session crashes.',
    'appliesTo': {'groups': ['run', 'debug', 'pkg', 'build', 'doc', 'shiny', 'session']},
    'steps': [{'id': 'crash-1', 'actor': 'r', 'viewer': 'ana', 'action': 'R hits a fatal error.',
               'response': "A dialog: R Session Aborted. The environment is lost; open source files, unsaved ones included, come back from autosave in the new session.",
               'surface': 'desktop', 'screen': 'Session aborted dialog', 'screenState': 'aborted',
               'transitions': [{'object': 'session', 'to': 'crashed'}]}],
    'end': {'continues': 'uc-session-02', 'outcome': 'failure', 'text': 'What was in memory is lost.'},
    'note': 'Was rule r-crash, whose text ended "See uc-session-02".'}]

# ---------------- uc-run-01 ----------------
u = U['uc-run-01']
env = step(u, 'env'); u['steps'].remove(env)   # the invented pane-reaction step becomes a view of step `read`
step(u, 'read')['views'] = [{'viewer': 'ana', 'surface': 'desktop', 'screen': 'Environment', 'screenState': 'global'}]
step(u, 'read')['note'] = 'The Environment pane listing the new data frame was a system step of its own in rounds 1 and 2. It is a second screen of this step.'
ext(u, 'line-errors')['end']['rejoin'] = 'view'
uses(u, read=['r'], summarise=['r'], plot=['r'])
step(u, 'summarise')['inputs'] = ['expression']
nofrom(u, 'summarise', 'script'); nofrom(u, 'save', 'script')
step(u, 'save').pop('note', None)
e = ext(u, 'pkg-missing')
e['steps'] = [{'id': 'pkg-missing-1', 'actor': 'ana', 'action': 'Open the script.', 'response': "A banner above the editor: package 'readr' is required but not installed. Install.",
               'surface': 'desktop', 'screen': 'Source', 'screenState': 'missing-package-banner', 'objects': ['package']},
              {'id': 'pkg-missing-2', 'actor': 'ana', 'action': 'Install the package.', 'surface': 'desktop', 'include': 'uc-pkg-01', 'from': 'install', 'to': 'load'}]
ans(u, 'line-errors', 'external:r@read'); ans(u, 'pane-small', 'external:r@plot'); ans(u, 'incomplete', 'input:expression@summarise')
ext(u, 'still-running')['end']['rejoin'] = 'resume'
del u['start']['objects']['package']   # no main step touches the package; in revision 3 a start object makes candidates

# ---------------- uc-run-02 ----------------
u = U['uc-run-02']
u['variants'] = {'run-in': ['console', 'background-job']}
uses(u, source=['r'], stop=['r'], fix=['r'])
rename_obj(step(u, 'bg-job-1'), 'session', 'session#job')
step(u, 'bg-job-1').pop('note', None)
ans(u, 'bg-job', 'variant:run-in:background-job'); ans(u, 'wont-stop', 'external:r@stop'); ans(u, 'out-of-memory', 'external:r@done')
nofrom(u, 'fix', 'script')

# ---------------- uc-pkg-01 ----------------
u = U['uc-pkg-01']
uses(u, install=['r', 'cran'], unpack=['cran'], load=['r'])
for sid in ('dep-loaded-1', 'dep-loaded-2', 'no-restart-1', 'no-restart-2'):
    st = step(u, sid)
    for t in st.get('transitions', []):
        if t['object'] == 'package': t['object'] = 'package#dep'
    if 'package' in st.get('objects', []): st['objects'].append('package#dep')
step(u, 'unpack')['note'] = 'Seven packages make this transition. The target is `package`; extension dep-loaded names one dependency as package#dep.'
ans(u, 'offline', 'external:cran@install'); ans(u, 'no-binary', 'external:cran@unpack'); ans(u, 'lock', 'external:r@unpack')
nofrom(u, 'no-compiler-1', 'session')
step(u, 'dep-loaded-2')['transitions'].append({'object': 'package', 'from': 'not-installed', 'to': 'installing'})

# ---------------- uc-pkg-02 ----------------
u = U['uc-pkg-02']
u['variants'] = {'proceed': ['Y', 'n']}
uses(u, open=['r'], restore=['r'], confirm=['r', 'cran'], run=['r'])
ans(u, 'declines', 'variant:proceed:n'); ans(u, 'compile-fails', 'external:r@restored'); ans(u, 'private-repo', 'external:r@restored')
nofrom(u, 'confirm', 'library'); nofrom(u, 'confirm', 'package')

# ---------------- uc-session-01 ----------------
u = U['uc-session-01']
uses(u, start=['r'])
ans(u, 'sim-failed', 'external:r@done')
nofrom(u, 'suspended-1')

# ---------------- uc-doc-01 ----------------
u = U['uc-doc-01']
uses(u, chunk=['r'], render=['quarto'], render_pdf=['quarto'])
ext(u, 'chunk-error')['at'] = ['html', 'pdf']; ext(u, 'stopped')['at'] = ['html', 'pdf']
ans(u, 'chunk-error', 'external:quarto@html', 'external:quarto@pdf'); ans(u, 'session-only', 'external:quarto@html')
ans(u, 'no-latex', 'external:quarto@pdf'); ans(u, 'latex-fails', 'external:quarto@pdf')
st = step(u, 'session-only-1'); st['objects'] = ['render', 'session#render']
st['note'] = "Two R processes: Ana's interactive `session`, which has the object, and session#render, which does not."
ext(u, 'popup-blocked')['on'] = 'condition:client=browser'
nofrom(u, 'render', 'script'); nofrom(u, 'render-pdf', 'render')
u['start']['objects']['script'] = 'saved'

# ---------------- uc-doc-02 ----------------
u = U['uc-doc-02']
uses(u, draw=['r']); step(u, 'save')['inputs'] = ['width', 'height', 'file-name']
ans(u, 'pane-small', 'external:r@draw')

# ---------------- uc-git-01 ----------------
u = U['uc-git-01']
uses(u, push=['git-host']); step(u, 'commit')['inputs'] = ['message']
step(u, 'push')['views'] = [{'viewer': 'ana', 'surface': 'desktop', 'screen': 'Git', 'screenState': 'clean'}]
for x in ('auth', 'behind', 'offline'): ans(u, x, 'external:git-host@push')
step(u, 'no-repo-1')['views'] = [{'viewer': 'ana', 'surface': 'desktop', 'screen': 'Git', 'screenState': 'no-repo'}]
step(u, 'behind-2')['views'] = [{'viewer': 'ana', 'surface': 'desktop', 'screen': 'Source', 'screenState': 'changed-on-disk'}]

# ---------------- uc-build-01 ----------------
u = U['uc-build-01']
uses(u, load_all=['r'], test=['r'], check=['r']); step(u, 'try')['uses'] = ['r']
ans(u, 'compile-error', 'external:r@load-all'); ans(u, 'stop-check', 'external:r@check'); ans(u, 'note', 'external:r@check')

# ---------------- uc-debug-01 ----------------
u = U['uc-debug-01']
uses(u, source=['r'], call=['r'], eval=['r'], fix=['r']); step(u, 'eval')['inputs'] = ['expression']
step(u, 'call')['views'] = [{'viewer': 'ana', 'surface': 'desktop', 'screen': 'Source', 'screenState': 'debug-line'},
                            {'viewer': 'ana', 'surface': 'desktop', 'screen': 'Environment', 'screenState': 'function-frame'}]
step(u, 'call')['note'] = 'Four panes change in one step: the other panes are views.'
ans(u, 'error-first', 'external:r@call')
nofrom(u, 'stop', 'breakpoint'); nofrom(u, 'fix', 'script'); nofrom(u, 'fix', 'breakpoint')

# ---------------- uc-shiny-01 ----------------
u = U['uc-shiny-01']
u['variants'] = {'run-in': ['console', 'background-job']}
uses(u, run=['r'], use=['r'], reload=['r'])
rename_obj(step(u, 'bg-job-1'), 'session', 'session#job')
ans(u, 'bg-job', 'variant:run-in:background-job'); ans(u, 'wont-start', 'external:r@run')
nofrom(u, 'stop', 'session')

# ---------------- uc-session-02 ----------------
u = U['uc-session-02']
u['start']['objects'] = {'session': 'busy', 'script#edited': 'unsaved', 'script#new': 'untitled'}
uses(u, new_session=['r'], rebuild=['r'])
st = step(u, 'recovered'); st['objects'] = ['script#edited', 'script#new']
st['transitions'] = [{'object': 'script#edited', 'from': 'unsaved', 'to': 'recovered'}, {'object': 'script#new', 'from': 'untitled', 'to': 'recovered'}]
st = step(u, 'save'); st['objects'] = ['script#edited', 'script#new']
st['transitions'] = [{'object': 'script#edited', 'from': 'recovered', 'to': 'saved'}, {'object': 'script#new', 'from': 'recovered', 'to': 'saved'}]
rename_obj(step(u, 'lost-seconds-1'), 'script', 'script#edited')
step(u, 'crash-again-1')['transitions'] = [{'object': 'session', 'to': 'busy'}, {'object': 'session', 'to': 'crashed'}]
step(u, 'lost-seconds-1')['transitions'].append({'object': 'script#new', 'from': 'untitled', 'to': 'recovered'})
ans(u, 'crash-on-start', 'external:r@new-session'); ans(u, 'crash-again', 'external:r@rebuild', 'extension:crash')
u['decisions']['external:r@crash'] = {'decision': 'not-applicable', 'reason': 'This step is the failure: the use case starts with R crashing.', 'by': 'owner'}

# ---------------- uc-session-03 ----------------
u = U['uc-session-03']
u['start']['objects'] = {'package': 'not-installed', 'repo': 'none'}
uses(u, site_install=['r', 'cran'], clone=['git-host'], first_chunk=['r'])
step(u, 'clone')['inputs'] = ['git-url']
rename_obj(step(u, 'clone'), 'session', 'session#tess')
st = step(u, 'students-clone'); st['objects'] = ['session#student']
st['transitions'] = [{'object': 'session#student', 'from': 'none', 'to': 'starting'}, {'object': 'session#student', 'from': 'starting', 'to': 'idle'}]
st['note'] = 'Thirty students, each with a session: session#student stands for one of them.'
for sid in ('first-chunk', 'over-memory-1', 'personal-copy-1', 'personal-copy-2', 'stuck-1'):
    rename_obj(step(u, sid), 'session', 'session#student')
e = ext(u, 'not-in-group'); e['at'] = 'students-clone'; e['end']['rejoin'] = 'students-clone'
e['note'] = 'Was attached to Tess\'s step (clone) in rounds 1 and 2; it is a student who cannot sign in.'
e['answers'] = ['silent:student@students-clone']
ans(u, 'clone-fails', 'input:git-url@clone', 'external:git-host@clone'); ans(u, 'stuck', 'external:r@first-chunk')
step(u, 'over-memory-1')['transitions'] = [{'object': 'session#student', 'to': 'busy'}, {'object': 'session#student', 'to': 'crashed'}]
step(u, 'stuck-1')['transitions'] = [{'object': 'session#student', 'to': 'busy'}, {'object': 'session#student', 'to': 'ended'}]
u['decisions']['silent:tess@clone'] = {'decision': 'not-applicable', 'reason': 'Tess is the one who wants this; if she does not act there is no use case. The real question at this hand-off is the reverse (Omar has not done the site install), which no key asks.', 'by': 'owner'}

# ---------------- uc-settings-01 ----------------
u = U['uc-settings-01']
step(u, 'rebind')['inputs'] = ['keys']
ans(u, 'key-conflict', 'input:keys@rebind')
ext(u, 'browser-keys')['on'] = 'condition:client=browser'

exec(open(B + '/tools/upgrade3_decisions.py').read()) if os.path.exists(B + '/tools/upgrade3_decisions.py') else None
json.dump(P, open(DST + '/project.json', 'w'), indent=2, ensure_ascii=False)
for k, uc in U.items():
    json.dump(uc, open(f'{DST}/use-cases/{k}.json', 'w'), indent=2, ensure_ascii=False)
print('written', len(U), 'main steps', sum(len(x['steps']) for x in U.values()), 'extensions', sum(len(x['extensions']) for x in U.values()))
