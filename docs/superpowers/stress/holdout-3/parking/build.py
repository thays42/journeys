#!/usr/bin/env python3
"""Parking model up to layer N: python3 build.py N <outdir> [--triage]. Fields are stripped by layer."""
import json, sys, os, shutil, copy
N = int(sys.argv[1]); OUT = sys.argv[2]; TRIAGE = '--triage' in sys.argv
KEYL = {'screen':1,'screenState':1,'ends':1,'views':1,'surface':1,
        'actor':2,'uses':2,'inputs':2,'optional':2,'requires':2,'viewer':2,
        'transitions':3,'objects':3,'on':4}
def S(id, action, response=None, **kw):
    d = {'id': id, 'action': action}
    if response: d['response'] = response
    d.update(kw); return d
def X(id, at, when, steps, end, L=0, **kw):
    d = {'id': id, 'at': at, 'when': when, 'steps': steps, 'end': end, '_L': L}; d.update(kw); return d
def strip(o):
    if isinstance(o, list): return [strip(x) for x in o if not (isinstance(x, dict) and x.get('_L', 0) > N)]
    if isinstance(o, dict):
        out = {}
        for k, v in o.items():
            if k == '_L': continue
            if KEYL.get(k, 0) > N: continue
            if k == 'start':
                v = {a: b for a, b in v.items() if (a == 'objects' and N >= 3) or (a == 'conditions' and N >= 4) or a == 'seed'}
                if not v: continue
            if k == 'answers':
                v = [key for (l, key) in v if l <= N]
                if not v: continue
            out[k] = strip(v)
        return out
    return o
nxt = {'rejoin': 'next'}; retry = {'rejoin': 'retry'}
def ok(t): return {'outcome': 'success', 'text': t}
def fail(t): return {'outcome': 'failure', 'text': t}
def T(o, f, t): return {'object': o, 'from': f, 'to': t}
UCS = []
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content.py')).read())
root = os.path.join(OUT, '.journeys')
shutil.rmtree(root, ignore_errors=True); os.makedirs(root + '/use-cases')
proj = project(N)
if not TRIAGE:
    proj.pop('rules', None); proj.pop('decisions', None)
json.dump(proj, open(root + '/project.json', 'w'), indent=1)
def wc(o):
    if isinstance(o, str): return len(o.split())
    if isinstance(o, list): return sum(wc(x) for x in o)
    if isinstance(o, dict): return sum(wc(v) + 1 for v in o.values())
    return 1
words = wc(proj); nx = 0; byL = {}
for u in UCS:
    for e in u.get('extensions', []):
        if e.get('_L', 0) <= N: byL[e.get('_L', 0)] = byL.get(e.get('_L', 0), 0) + 1
    u = strip(copy.deepcopy(u))
    if not TRIAGE: u.pop('decisions', None)
    nx += len(u.get('extensions', [])); words += wc(u)
    json.dump(u, open(f'{root}/use-cases/{u["id"]}.json', 'w'), indent=1)
print(f'L{N} words {words} extensions {nx} written-at {byL}')
