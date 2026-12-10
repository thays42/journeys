import sys, collections, re
sys.argv=['x','x','--raw']
sys.path.insert(0,'/tmp/claude-0/s/790147121819/scratchpad/holdout3')
import derive6 as d
d.RAW=True
H='/tmp/claude-0/s/790147121819/scratchpad/holdout3/'
for model in ['parking','library','bank']:
    proj,ucs=d.load(f'{H}{model}/L4/.journeys'); m=d.Model(proj,ucs)
    m.sq_keys=set(d.screen_questions(m)); m.cq_keys=set(); m.cq_keys=set(d.cond_questions(m)) if d.COND_ONCE else set()
    C=collections.Counter(); ex=collections.defaultdict(list)
    for u in m.ucs.values():
        c=d.candidates(m,u); unp,_=d.status(m,u,c)
        steps={s.get('id'):s for s in d.main_steps(u)}
        unpids={e['id'] for e in unp}
        for k,x in c.items():
            q=x['q']; st=x['status']
            mm=re.search(r'(\S+) -> (\S+)',q)
            if (mm and mm.group(1)==mm.group(2)) or re.search(r'may be (\S+), not \1,',q):
                C['selfloop '+st]+=1; ex['selfloop'].append(u['id']+' '+k)
            if x['kind']=='backout':
                s=steps.get(x['anchor'],{}); a=s.get('actor')
                if m.kind(a)!='persona': C['backout nonpersona '+st]+=1; ex['bnp'].append(u['id']+' '+k)
                else: C['backout persona '+st]+=1
            if x['kind']=='after': C['after '+st]+=1
            if x['kind']=='condition': C['condition '+st]+=1
        C['cands']+=len(c)
        for e in u.get('extensions',[]) or []:
            C['exts']+=1
            ans=d.ext_answers(m,u,e)
            hit=ans&set(c)
            if e.get('_linked'):
                ats=e.get('at') if isinstance(e.get('at'),list) else [e.get('at')]
                n=sum(1 for k,x in c.items() if k.startswith(('silent:','external:','agent:','input:','backout@','permission:')) and x.get('anchor') in ats)
                C['linked exts']+=1; C['linked pairs']+=n
                if n>1: C['linked exts >1 key']+=1
            so=(e.get('start') or {}).get('objects') or {}
            for o,sv in so.items():
                if f'object:{d.obj_type(o)}:{sv}' not in c:
                    C['ext start state not asked']+=1; ex['startna'].append(f"{u['id']} {e['id']} {o}:{sv} {'UNPRED' if e['id'] in unpids else ''}")
            if e['id'] in unpids or e.get('_linked'):
                # transitions in later steps / multi transitions that would hit open keys
                ks=set()
                for s in d.ext_steps(e):
                    for t in s.get('transitions',[]) or []:
                        ks.add(f"object:{d.obj_type(t.get('object'))}:{t.get('to')}")
                h=[k for k in ks if k in c]
                if h: C['unpred/linked ext with any-step transition hitting a key']+=1; ex['anystep'].append(f"{u['id']} {e['id']} {h} {[c[k]['status'] for k in h]}")
                cont=(e.get('end') or {}).get('continues')
                if cont: C['unpred/linked ext continues']+=1; ex['cont'].append(f"{u['id']} {e['id']} -> {cont}")
            if not isinstance(e.get('at'),list) and e.get('at') not in steps and e.get('at')!='*' and '..' not in str(e.get('at')):
                C['nested exts']+=1
                if e['id'] in unpids: C['nested unpred']+=1
            st0=steps.get(e.get('at')) if not isinstance(e.get('at'),list) else None
            if st0 and st0.get('include'):
                C['ext at include step']+=1
                if e['id'] in unpids: C['ext at include step unpred']+=1; ex['inc'].append(u['id']+' '+e['id'])
    print(model,dict(sorted(C.items())))
    for k,v in ex.items(): print('  ',k,len(v),v[:40])
