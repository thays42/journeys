import json, os, glob, shutil, re, copy
HERE = os.path.dirname(os.path.abspath(__file__))
STRESS = os.path.dirname(HERE)
src = open(os.path.join(STRESS, 'derive2.py')).read().rsplit('\nmain()', 1)[0]
D = {}
exec(compile(src, 'derive2', 'exec'), D)

def fresh(app):
    s = os.path.join(STRESS, app, '.journeys'); d = os.path.join(STRESS, app + '-v2', '.journeys')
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

def ext(uc, eid):
    for e in uc['extensions']:
        if e['id'] == eid: return e
    raise KeyError(eid)

def step(uc, sid):
    sid = str(sid)
    if '.' not in sid: return uc['steps'][int(sid) - 1]
    eid, n = sid.rsplit('.', 1)
    return ext(uc, eid)['steps'][int(n) - 1]

def default_state(proj, sc):
    for k, v in (proj['screens'].get(sc, {}).get('states') or {}).items():
        if v.get('default'): return k
    return None

def is_persona(proj, a): return a in proj['personas']

def generic(proj, uc):
    """Mechanical conversions every file needs."""
    for e in uc['extensions']:
        c = e.pop('candidate', None)
        if c and not c.startswith('persona:'):
            e['candidates'] = [c]
    dec = uc.get('decisions', {})
    for k in list(dec):
        if k.startswith('persona:'):
            del dec[k]; continue
        d = dec[k]
        if 'extension' in d:
            d['extensions'] = [d.pop('extension')]
    # note: persona-only extension keys are re-pointed by the per-app patch

def all_steps(uc):
    for i, s in enumerate(uc['steps'], 1): yield str(i), s
    for e in uc['extensions']:
        for j, s in enumerate(e['steps'], 1): yield f"{e['id']}.{j}", s

def viewers(proj, uc, seq, start=None):
    """seq: list of steps in play order. Sets nothing; returns viewer per step using the spec default."""
    out = []; prev = start
    for s in seq:
        v = s.get('viewer') or (s['actor'] if is_persona(proj, s.get('actor')) else prev)
        out.append(v); prev = v
    return out

def prefix(uc, e):
    """Steps played before extension e starts (main up to before `at`, or incl. when mode after)."""
    at = str(e['at']); after = e.get('mode') == 'after'
    if at == '*': return []
    if re.fullmatch(r'\d+-\d+', at): at = at.split('-')[0]
    if '.' not in at:
        n = int(at); return uc['steps'][: n if after else n - 1]
    pid, n = at.rsplit('.', 1); n = int(n); p = ext(uc, pid)
    return prefix(uc, p) + p['steps'][: n if after else n - 1]

def ends_pass(proj, uc):
    """screen = where the action happens (where the viewer was left); ends = the result (round-1 screen)."""
    res = {}
    for sid, s in all_steps(uc):
        res[id(s)] = (s.get('surface'), s.get('screen'), s.get('screenState') or default_state(proj, s.get('screen')))
    def run(seq, convert_from):
        left = {}; vs = viewers(proj, uc, seq)
        for i, (s, v) in enumerate(zip(seq, vs)):
            R = res[id(s)]
            if i >= convert_from and R[1] and is_persona(proj, s.get('actor')) and not s.get('_fixed'):
                prev = left.get(v)
                if prev and prev[0] == R[0] and prev[1]:
                    start = prev
                else:
                    start = (R[0], R[1], default_state(proj, R[1]))
                s['screen'] = start[1]
                if start[2]: s['screenState'] = start[2]
                else: s.pop('screenState', None)
                if (start[1], start[2]) != (R[1], R[2]):
                    s['ends'] = {'screen': R[1]}
                    if R[2]: s['ends']['screenState'] = R[2]
            if R[1]: left[v] = R
            for w in s.get('views', []) or []:
                left[w['viewer']] = (w.get('surface'), w['screen'], w.get('screenState') or default_state(proj, w['screen']))
    run(uc['steps'], 0)
    for e in uc['extensions']:
        p = prefix(uc, e)
        run(p + e['steps'], len(p))
    for sid, s in all_steps(uc): s.pop('_fixed', None)

def prune(proj, uc):
    """Drop decisions whose key is no longer a candidate (validate would warn). Returns dropped keys."""
    cands, _ = D['candidates'](proj, uc)
    gone = [k for k in uc.get('decisions', {}) if k not in cands]
    for k in gone: del uc['decisions'][k]
    return gone

def fix_null(uc, obj, state='none'):
    for sid, s in all_steps(uc):
        for t in s.get('transitions', []) or []:
            if t['object'] == obj and t.get('from') == state: t['from'] = None
