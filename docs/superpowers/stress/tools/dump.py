import json,sys,glob,os
def st(s,ind):
    if not isinstance(s,dict): print(ind,repr(s)); return
    extra={k:v for k,v in s.items() if k not in('actor','action','response','surface','screen','screenState','note','beats')}
    print(f"{ind}[{s.get('actor')}|{s.get('surface')}|{s.get('screen')}:{s.get('screenState')}] {s.get('action')} => {s.get('response','')}")
    if extra: print(ind,'   ',json.dumps(extra))
    if s.get('note'): print(ind,'    NOTE:',s['note'])
for f in sorted(glob.glob(sys.argv[1]+'/use-cases/*.json')):
    if len(sys.argv)>2 and sys.argv[2] not in f: continue
    u=json.load(open(f))
    print('=====',u['id'],u['title'])
    print({k:v for k,v in u.items() if k not in('steps','extensions','decisions','id','title')})
    for i,s in enumerate(u['steps'],1):
        st(s,f' {i}.')
    for e in u.get('extensions',[]):
        print('  EXT',{k:v for k,v in e.items() if k!='steps'})
        for i,s in enumerate(e['steps'],1): st(s,f"     {e['id']}.{i}")
    print('  DECISIONS')
    for k,v in u.get('decisions',{}).items(): print('    ',k,json.dumps(v))
