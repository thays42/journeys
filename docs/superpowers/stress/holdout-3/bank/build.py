#!/usr/bin/env python3
"""python3 build.py N [outdir]  -- builds the bank model up to layer N (5 = final triage) from l0.py..lN.py overlays."""
import json, sys, os, shutil, copy
N = int(sys.argv[1]); HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, {5: 'final'}.get(N, f'L{N}'), '.journeys')
PROJECT = {}; UCS = {}; CUR = [0]
nxt = {'rejoin': 'next'}; retry = {'rejoin': 'retry'}
def ok(t): return {'outcome': 'success', 'text': t}
def fail(t): return {'outcome': 'failure', 'text': t}
def cont(uc, t=None, outcome=None):
    d = {'continues': uc}
    if t: d['text'] = t
    if outcome: d['outcome'] = outcome
    return d
def rj(s): return {'rejoin': s}
def mkstep(id, t):
    d = {'id': id, 'action': t[0]}
    if len(t) > 1 and t[1]: d['response'] = t[1]
    if len(t) > 2: d.update(t[2])
    return d
def UC(id, title, steps, extensions=(), **kw):
    u = {'id': id, 'title': title}; u.update(kw)
    u['steps'] = [mkstep(s[0], s[1:]) for s in steps]
    u['extensions'] = []
    UCS[id] = u
    for e in extensions: E(id, e)
def X(id, at, when, steps, end, **kw):
    d = {'id': id, 'at': at, 'when': when}; d.update(kw)
    d['steps'] = [mkstep(f'{id}.{i}', s) for i, s in enumerate(steps, 1)]
    d['end'] = end; d['layer'] = CUR[0]   # 'layer' = the layer this extension was written at (my tag; not a spec field)
    return d
def E(uc, e): UCS[uc]['extensions'].append(e)
def find(uc, sid):
    u = UCS[uc]
    for s in u['steps'] + [s for e in u['extensions'] for s in e['steps']]:
        if s['id'] == sid: return s
    raise KeyError(f'{uc} {sid}')
def A(uc, sid, **f): find(uc, sid).update(f)
def EA(uc, eid, **f):
    e = [e for e in UCS[uc]['extensions'] if e['id'] == eid][0]
    for k, v in f.items():
        if k == 'answers': e.setdefault('answers', []).extend(v)
        elif k == 'start': e.setdefault('start', {}).update(v)
        else: e[k] = v
def U(uc, **f):
    for k, v in f.items():
        if isinstance(v, dict) and isinstance(UCS[uc].get(k), dict): UCS[uc][k].update(v)
        else: UCS[uc][k] = v
def P(path, value):
    d = PROJECT; parts = path.split('/')
    for p in parts[:-1]: d = d.setdefault(p, {})
    if isinstance(value, dict) and isinstance(d.get(parts[-1]), dict): d[parts[-1]].update(value)
    elif isinstance(value, list) and isinstance(d.get(parts[-1]), list): d[parts[-1]].extend(value)
    else: d[parts[-1]] = value
def SC(uc, **m):
    """screens: stepid='Screen[:state][ > Screen[:state]]' ; '.' in ids written as '_'? no: use dict form SCD"""
    SCD(uc, m)
def SCD(uc, m):
    for sid, v in m.items():
        a, _, b = v.partition(' > ')
        s = find(uc, sid)
        sc, _, st = a.partition(':')
        if sc: s['screen'] = sc
        if st: s['screenState'] = st
        if b:
            sc, _, st = b.partition(':'); s['ends'] = {'screen': sc}
            if st: s['ends']['screenState'] = st
def T(obj, f, to): return {'object': obj, 'from': f, 'to': to}
for n in range(0, N + 1):
    CUR[0] = n; fn = os.path.join(HERE, f'l{n}.py')
    if os.path.exists(fn): exec(open(fn).read())
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT + '/use-cases')
json.dump(PROJECT, open(OUT + '/project.json', 'w'), indent=1)
def wc(o):
    if isinstance(o, str): return len(o.split())
    if isinstance(o, list): return sum(wc(x) for x in o)
    if isinstance(o, dict): return sum(wc(v) + 1 for v in o.values())
    return 1
for u in UCS.values():
    if not u['extensions']: u.pop('extensions')
    json.dump(u, open(f'{OUT}/use-cases/{u["id"]}.json', 'w'), indent=1)
nx = sum(len(u.get('extensions', [])) for u in UCS.values())
from collections import Counter
print(f'L{N}: words {wc(PROJECT) + sum(wc(u) for u in UCS.values())}, use cases {len(UCS)}, extensions {nx}, by layer written {dict(Counter(e["layer"] for u in UCS.values() for e in u.get("extensions", [])))}')
