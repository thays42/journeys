import sys,os,json,copy; sys.path.insert(0, os.path.dirname(__file__))
from up_common import D, STRESS
def tot(proj,ucs):
    n=0; keys={}
    for uc in ucs:
        c,_=D['candidates'](proj,uc); n+=len(c); keys[uc['id']]=c
    return n,keys
for app in ('slack','claude-desktop'):
    proj,ucs=D['load'](f'{STRESS}/{app}-v2/.journeys'); base,bk=tot(proj,ucs)
    print('==',app,base)
    # (a) chained transitions in main steps
    nsteps=0; chained=0; created=0
    for uc in ucs:
        for s in uc['steps']:
            nsteps+=1; objs={}
            for t in s.get('transitions',[]) or []: objs.setdefault(t['object'],[]).append(t)
            if any(len(v)>1 for v in objs.values()): chained+=1
            if any(len(v)>1 and v[0].get('from') is None for v in objs.values()): created+=1
    print(' main steps',nsteps,'with 2+ transitions of one object',chained,'of which create-and-advance',created)
    # (b) step-number keys referenced
    refs=0; dec=0
    for uc in ucs:
        dec+=sum(1 for k in uc.get('decisions',{}) if k.split(':')[0] in('silent','agent','external','permission'))
        refs+=sum(1 for e in uc['extensions'] for k in e.get('candidates',[]) if k.split(':')[0] in('silent','agent','external','permission'))
    print(' step-number keys: in decisions',dec,' in extension candidates lists',refs)
    # (c) permission by spec text: goal personas only
    n=0
    for uc in ucs:
        gp=proj['goals'][uc['goal']]['personas']
        for i,s in enumerate(uc['steps'],1):
            r=s.get('requires')
            if r and f'permission:{i}' in bk[uc['id']] and not any(r not in proj['personas'][p].get('roles',[]) for p in gp):
                n+=1; print('   permission only by script (uc personas):',uc['id'],i)
    # (d) start states not treated as entered: patch by clearing start-state exclusion
    src=open(f'{STRESS}/derive2.py').read().rsplit('\nmain()',1)[0].replace("        main_entered.setdefault(o, set()).add(s)\n","        pass\n")
    D2={}; exec(compile(src,'d2','exec'),D2)
    n2=0; extra=[]
    for uc in ucs:
        c,_=D2['candidates'](proj,uc); n2+=len(c); extra+=[uc['id']+' '+k for k in c if k not in bk[uc['id']]]
    print(' if start states are not "entered" (spec text):',n2,'extra',extra)
    # (e) views
    p2=copy.deepcopy(ucs)
    for uc in p2:
        for s in uc['steps']: s.pop('views',None)
    print(' without views on main steps:',tot(proj,p2)[0])
    # (g) without when-bindings
    pr=copy.deepcopy(proj)
    for sc in pr['screens'].values():
        for st in sc['states'].values(): st.pop('when',None)
    print(' without when bindings:',tot(pr,ucs)[0])
    nb=sum(1 for sc in proj['screens'].values() for st in sc['states'].values() if st.get('when')); ns=sum(len(sc['states']) for sc in proj['screens'].values())
    print(' bound states',nb,'of',ns)
# (b2) insert a step in uc-msg-01 after step 2
proj,ucs=D['load'](f'{STRESS}/slack-v2/.journeys')
uc=[u for u in ucs if u['id']=='uc-msg-01'][0]
c0,_=D['candidates'](proj,uc)
uc2=copy.deepcopy(uc); uc2['steps'].insert(2,{'actor':'system','action':'The server confirms.','surface':'desktop','screen':'Channel','screenState':'messages'})
c1,_=D['candidates'](proj,uc2)
print('insert step after 2 in uc-msg-01: keys gone',sorted(set(c0)-set(c1)),'new',sorted(set(c1)-set(c0)))
print(' decisions now stale',[k for k in uc['decisions'] if k not in c1],' ext refs now wrong',[(e['id'],k) for e in uc['extensions'] for k in e.get('candidates',[]) if k not in c1])
# split step 2 so the send is two steps
uc3=copy.deepcopy(uc); s2=uc3['steps'][1]; tr=s2['transitions']
s2['transitions']=[tr[0]]; uc3['steps'].insert(2,{'actor':'system','action':'The server confirms.','surface':'desktop','screen':'Channel','screenState':'messages','viewer':'maya','transitions':tr[1:]})
c3,_=D['candidates'](proj,uc3); print(' split send into two steps: new object keys',sorted(k for k in set(c3)-set(c0) if k.startswith('object')))
# CD: split chat-01 step 1
proj,ucs=D['load'](f'{STRESS}/claude-desktop-v2/.journeys')
uc=[u for u in ucs if u['id']=='uc-chat-01'][0]; c0,_=D['candidates'](proj,uc)
uc3=copy.deepcopy(uc); s1=uc3['steps'][0]; tr=s1['transitions']; print(tr)
s1['transitions']=tr[:2]; uc3['steps'].insert(1,{'actor':'system','action':'The upload finishes.','surface':'desktop','screen':'Composer','screenState':'with-attachments','viewer':'nina','transitions':tr[2:]})
c3,_=D['candidates'](proj,uc3); print(' CD split upload: new',sorted(k for k in set(c3)-set(c0)),' gone',sorted(set(c0)-set(c3)))
