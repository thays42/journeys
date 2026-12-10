#!/usr/bin/env python3
"""Builds the library model up to layer N into <out>/.journeys: python3 build.py N <out> [--triage]
content0.py = layer-0 sketch (frozen); ann1..ann4.py add fields/extensions per layer; triage.py = decisions and rules."""
import json, sys, os, shutil, copy
N = int(sys.argv[1]); OUT = sys.argv[2]; TRIAGE = '--triage' in sys.argv
HERE = os.path.dirname(os.path.abspath(__file__))
UCS = {}; PROJECT = {}; CUR = [0]
def S(id, action, response=None, **kw):
    d = {'id': id, 'action': action}
    if response: d['response'] = response
    d.update(kw); return d
def X(id, at, when, steps, end, **kw):
    st = [s if isinstance(s, dict) else S(f'{id}-{i}', *s) for i, s in enumerate(steps, 1)]
    d = {'id': id, 'at': at, 'when': when, 'steps': st, 'end': end, 'writtenAt': CUR[0]}; d.update(kw); return d
def UC(id, title, goal, trigger, outcome, steps, exts, **kw):
    UCS[id] = dict(id=id, title=title, goal=goal, trigger=trigger, outcome=outcome, steps=steps, extensions=exts, **kw)
def _find(uc, sid):
    u = UCS[uc]
    for s in u['steps'] + [s for e in u['extensions'] for s in e['steps']]:
        if s['id'] == sid: return s
    raise KeyError((uc, sid))
def A(uc, sid, **kw): _find(uc, sid).update(kw)          # annotate a step (main or extension)
def AX(uc, xid, **kw):                                     # annotate an extension
    e = [e for e in UCS[uc]['extensions'] if e['id'] == xid][0]; e.update(kw)
def AU(uc, **kw): UCS[uc].update(kw)                       # annotate a use case
def NX(uc, x): UCS[uc]['extensions'].append(x)             # new extension written at this layer
def P(**kw):
    for k, v in kw.items():
        if isinstance(v, dict) and isinstance(PROJECT.get(k), dict): PROJECT[k].update(v)
        else: PROJECT[k] = v
nxt = {'rejoin': 'next'}; retry = {'rejoin': 'retry'}
def ok(t): return {'outcome': 'success', 'text': t}
def fail(t): return {'outcome': 'failure', 'text': t}
def cont(uc, t=None, outcome=None):
    d = {'continues': uc}
    if t: d['text'] = t
    if outcome: d['outcome'] = outcome
    return d
for n, f in enumerate(['content0.py', 'ann1.py', 'ann2.py', 'ann3.py', 'ann4.py']):
    if n <= N and os.path.exists(os.path.join(HERE, f)):
        CUR[0] = n; exec(open(os.path.join(HERE, f)).read())
if TRIAGE: exec(open(os.path.join(HERE, 'triage.py')).read())
root = os.path.join(OUT, '.journeys')
shutil.rmtree(root, ignore_errors=True); os.makedirs(root + '/use-cases')
json.dump(PROJECT, open(root + '/project.json', 'w'), indent=1)
def wc(o):
    if isinstance(o, str): return len(o.split())
    if isinstance(o, list): return sum(wc(x) for x in o)
    if isinstance(o, dict): return sum(wc(v) + 1 for v in o.values())
    return 1
words = wc(PROJECT); nx = 0; byL = {}
for u in UCS.values():
    json.dump(u, open(f'{root}/use-cases/{u["id"]}.json', 'w'), indent=1)
    words += wc(u); nx += len(u['extensions'])
    for e in u['extensions']: byL[e['writtenAt']] = byL.get(e['writtenAt'], 0) + 1
print(f'L{N}: words {words}, use cases {len(UCS)}, extensions {nx}, by layer written {byL}')
