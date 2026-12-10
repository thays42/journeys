import json, os, shutil
ROOT = '/tmp/claude-0/s/790147121819/scratchpad/holdout2/budget'
J = ROOT + '/.journeys'
def load():
    p = json.load(open(J + '/project.json'))
    u = {}
    for f in sorted(os.listdir(J + '/use-cases')):
        d = json.load(open(J + '/use-cases/' + f)); u[d['id']] = d
    return p, u
def save(p, u):
    os.makedirs(J + '/use-cases', exist_ok=True)
    json.dump(p, open(J + '/project.json', 'w'), indent=1)
    for k, d in u.items():
        json.dump(d, open(f'{J}/use-cases/{k}.json', 'w'), indent=1)
def snap(n):
    d = f'{ROOT}/L{n}/.journeys'
    if os.path.exists(d): raise SystemExit('snapshot exists')
    shutil.copytree(J, d)
def step(u, sid):
    for s in u['steps']:
        if s['id'] == sid: return s
    for e in u.get('extensions', []):
        for s in e['steps']:
            if s['id'] == sid: return s
    raise KeyError(sid)
def ext(u, eid):
    for e in u['extensions']:
        if e['id'] == eid: return e
    raise KeyError(eid)
def END(e):
    if e in ('next', 'retry'): return {'rejoin': e}
    if isinstance(e, str): return {'rejoin': e}
    if e[0] == 'ok': return {'outcome': 'success', 'text': e[1]}
    if e[0] == 'fail': return {'outcome': 'failure', 'text': e[1]}
    if e[0] == 'cont':
        d = {'continues': e[1]}
        if len(e) > 2: d['text'] = e[2]
        return d
def X(id, at, when, steps, end, mode=None, **kw):
    d = {'id': id, 'at': at, 'when': when,
         'steps': [{'id': f'{id}-{i}', 'action': a, 'response': r} for i, (a, r) in enumerate(steps, 1)],
         'end': END(end)}
    if mode: d['mode'] = mode
    d.update(kw)
    return d
def UC(id, title, trigger, outcome, steps, exts):
    return {'id': id, 'title': title, 'trigger': trigger, 'outcome': outcome,
            'steps': [{'id': i, 'action': a, 'response': r} for i, a, r in steps], 'extensions': exts}
