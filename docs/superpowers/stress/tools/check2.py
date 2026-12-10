"""Supplement to derive2.py (not a replacement): stale decisions, declared-but-not-candidate keys, strict uncaused,
literal-start variant. Imports derive2's functions without running its main()."""
import sys, json
B='/tmp/claude-0/s/790147121819/scratchpad/stress'
src=open(B+'/derive2.py').read().rsplit('\nmain()',1)[0]
ns={}; exec(src, ns)
root=sys.argv[1]
proj,ucs=ns['load'](root)
stale=[];decl=[];tot=0
per={}
for uc in ucs:
    c,w=ns['candidates'](proj,uc); ns['status'](proj,uc,c); tot+=len(c)
    per[uc['id']]=c
    for k in uc.get('decisions',{}):
        if k not in c: stale.append((uc['id'],k,uc['decisions'][k]['decision']))
    for e in uc.get('extensions',[]):
        dc=e.get('candidates',e.get('candidate')) or []
        if isinstance(dc,str): dc=[dc]
        for k in dc:
            if k not in c: decl.append((uc['id'],e['id'],k))
print('total',tot,'stale decisions',len(stale),'declared-not-candidate',len(decl))
if '-v' in sys.argv:
    for s in stale: print('  stale',s)
    for s in decl: print('  decl',s)
# strict uncaused: explicit null != omitted
taken=[]
for uc in ucs:
    steps=[s for s in uc['steps'] if isinstance(s,dict)]+[st for _,st in ns['ext_steps_all'](uc)]
    for st in steps:
        for t in st.get('transitions',[]) or []:
            taken.append((t['object'], t['from'] if 'from' in t else 'OMIT', t['to']))
unc=[]
for o,obj in proj['objects'].items():
    for t in obj['transitions']:
        if t.get('cause') in ('timer','external'): continue
        f,to=t['from'],t['to']
        if not any(oo==o and tt==to and (ff=='OMIT' or ff==f or f=='*') for oo,ff,tt in taken): unc.append(f'{o}:{f}>{to}')
print('strict uncaused',len(unc),unc)
# by status
import collections
st=collections.Counter(); 
for uid,c in per.items():
    for k,v in c.items(): st[v['status']]+=1
print(dict(st))
