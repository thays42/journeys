import sys, json, os
sys.argv = ['x', sys.argv[1], '--raw'] + sys.argv[2:]
MODEL = sys.argv[1]
sys.path.insert(0, '/tmp/claude-0/s/790147121819/scratchpad/holdout3')
import derive6 as d
d.RAW = True
def run(layer):
    root = f'{MODEL}/{layer}/.journeys'
    proj, ucs = d.load(root)
    m = d.Model(proj, ucs)
    m.sq_keys = set(d.screen_questions(m)); m.cq_keys = set()
    m.cq_keys = set(d.cond_questions(m)) if d.COND_ONCE else set()
    res = {}
    for u in m.ucs.values():
        c = d.candidates(m, u)
        unp, _ = d.status(m, u, c)
        res[u['id']] = (u, c, unp)
    return m, res
first = {}
for L in ['L0','L1','L2','L3','L4']:
    m, res = run(L)
    for uid, (u, c, unp) in res.items():
        for k in c:
            first.setdefault((uid, k), L)
only = sys.argv[3:]
def st(s):
    bits = []
    for f in ('actor','screen','screenState','uses','inputs','optional','requires','include'):
        if s.get(f): bits.append(f'{f}={s[f]}')
    if s.get('ends'): bits.append(f"ends={s['ends'].get('screen')}:{s['ends'].get('screenState')}")
    for t in s.get('transitions',[]) or []: bits.append(f"T {t.get('object')}:{t.get('from')}>{t.get('to')}")
    return f"{s.get('id')}: {s.get('action')} / {s.get('response','')}  [{'; '.join(bits)}]"
for uid, (u, c, unp) in res.items():
    if only and uid not in only: continue
    print(f"\n===== {uid}: {u.get('title')}  personas={u.get('personas')} start={u.get('start')} variants={u.get('variants')}")
    for s in d.main_steps(u): print('  M', st(s))
    print('  -- candidates')
    for x in sorted(c.values(), key=lambda x:(x['status'], x['key'])):
        print(f"  {x['status']:<8} {first[(uid,x['key'])]} [{x['anchor']}] {x['key']}  {x.get('ext','')}  -- {x['q']}")
    print('  -- extensions')
    unpids = {e['id'] for e in unp}
    for e in u.get('extensions',[]) or []:
        ans = d.ext_answers(m, u, e)
        decl = set(e.get('answers') or []) | ({e['on']} if e.get('on') else set())
        hit = ans & set(c)
        flag = 'LINKED' if e.get('_linked') else ('SCREENONLY' if e.get('_screen_only') else ('UNPRED' if e['id'] in unpids else ''))
        cq = ans & m.cq_keys; sq = ans & m.sq_keys
        print(f"  X {e['id']} at={e.get('at')} mode={e.get('mode','')} {flag} hit={sorted(hit)} declared={sorted(decl)} cq={sorted(cq)} sq={sorted(sq)} start={e.get('start')}")
        print(f"      when: {e.get('when')}  end={e.get('end')}")
        for s in d.ext_steps(e)[:3]: print('      ', st(s))
print('\nscreen q', d.screen_questions(m)); print('cond q', d.cond_questions(m))
