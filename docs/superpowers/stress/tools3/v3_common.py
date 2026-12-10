import json, os, glob, shutil, re, copy, sys
HERE = os.path.dirname(os.path.abspath(__file__)); STRESS = os.path.dirname(HERE)
D = {}
exec(compile(open(os.path.join(STRESS, 'derive3.py')).read(), 'derive3', 'exec'), dict(D, __name__='derive3'), D) if False else None
src = open(os.path.join(STRESS, 'derive3.py')).read()
D = {'__name__': 'derive3'}
exec(compile(src, 'derive3', 'exec'), D)

def fresh(app):
    s = os.path.join(STRESS, app + '-v2', '.journeys'); d = os.path.join(STRESS, app + '-v3', '.journeys')
    shutil.rmtree(d); shutil.copytree(s, d)
    proj = json.load(open(d + '/project.json'))
    ucs = {}
    for f in sorted(glob.glob(d + '/use-cases/*.json')):
        u = json.load(open(f)); ucs[u['id']] = u
    return d, proj, ucs

def save(d, proj, ucs):
    json.dump(proj, open(d + '/project.json', 'w'), indent=2, ensure_ascii=False)
    for u in ucs.values():
        json.dump(u, open(f"{d}/use-cases/{u['id']}.json", 'w'), indent=2, ensure_ascii=False)

def migrate(proj, u, names):
    """Mechanical part: stable ids, at/rejoin by id, none, answers, key migration, no stored handled."""
    smap = {}
    for i, s in enumerate(u['steps'], 1):
        s['id'] = f's{i}'; smap[str(i)] = s['id']
    emap = {e['id']: names[e['id']] for e in u['extensions']}
    for e in u['extensions']:
        for j, s in enumerate(e['steps'], 1):
            s['id'] = f"{emap[e['id']]}-{j}"; smap[f"{e['id']}.{j}"] = s['id']
    def keymig(k):
        m = re.fullmatch(r'(silent|agent|external|permission):(\d+)', k)
        if not m: return k
        st = u['steps'][int(m.group(2)) - 1]
        who = st.get('requires') if m.group(1) == 'permission' else st['actor']
        return f"{m.group(1)}:{who}@{smap[m.group(2)]}"
    for e in u['extensions']:
        at = str(e['at'])
        if re.fullmatch(r'\d+-\d+', at):
            a, b = at.split('-'); e['at'] = f'{smap[a]}..{smap[b]}'
        else: e['at'] = smap[at]
        if 'rejoin' in e['end']: e['end']['rejoin'] = smap[str(e['end']['rejoin'])]
        c = e.pop('candidates', None)
        if c: e['answers'] = [keymig(k) for k in c]
        e['id'] = emap[e['id']]
    for r in u.get('repeat', []) or []:
        r['from'] = smap[str(r['from'])]; r['to'] = smap[str(r['to'])]
    for s in [s for s in u['steps']] + [s for e in u['extensions'] for s in e['steps']]:
        for t in s.get('transitions', []) or []:
            if 'from' in t and t['from'] is None: t['from'] = 'none'
    so = u.get('start', {}).get('objects')
    if so:
        for k in list(so):
            if so[k] is None: so[k] = 'none'
    dec = {}
    for k, d in u.get('decisions', {}).items():
        if d['decision'] in ('handled', 'rule'): continue
        dec[keymig(k)] = d
    u['decisions'] = dec
    u.pop('group', None) if False else None
    return smap

def ext(u, eid):
    for e in u['extensions']:
        if e['id'] == eid: return e
    raise KeyError(eid)

def step(u, sid):
    for s in u['steps']:
        if s['id'] == sid: return s
    for e in u['extensions']:
        for s in e['steps']:
            if s['id'] == sid: return s
    raise KeyError(sid)

def T(o, *states):
    """T('message#q','none','draft','sending') -> chained transitions."""
    return [{'object': o, 'from': a, 'to': b} for a, b in zip(states, states[1:])]

def derive(d):
    proj, ucs = D['load'](d); m = D['Model'](proj, ucs); out = {}
    for u in m.ucs.values():
        c = D['candidates'](m, u); unp, stale = D['status'](m, u, c)
        out[u['id']] = (u, c, [e['id'] for e in unp], stale)
    return m, out
