import json,sys,glob,os
root=sys.argv[1]; only=sys.argv[2:] 
def tr(t): 
    f=t.get('from','~'); return f"{t['object']}:{'none' if f is None else f}>{t['to']}"
def st(s):
    if not isinstance(s,dict): return repr(s)
    o=[]
    if s.get('id'): o.append('#'+s['id'])
    for k in ('actor','viewer','surface'):
        if s.get(k): o.append(f"{k[0]}={s[k]}")
    if s.get('screen'): o.append(f"[{s['screen']}:{s.get('screenState','')}]")
    if s.get('ends'): o.append(f"ends[{s['ends'].get('screen')}:{s['ends'].get('screenState','')}]")
    if s.get('transitions'): o.append(' '.join(tr(t) for t in s['transitions']))
    for k in ('requires','include','from','to','uses','inputs','objects','views'):
        if s.get(k): o.append(f"{k}={json.dumps(s[k])}")
    o.append('"'+str(s.get('action',''))[:60]+'"')
    return ' '.join(o)
for f in sorted(glob.glob(root+'/use-cases/*.json')):
    u=json.load(open(f))
    if only and u['id'] not in only: continue
    print('=====',u['id'],u.get('title'),'| goal',u.get('goal'),'| personas',u.get('personas'),'| start',json.dumps(u.get('start')),'| repeat',u.get('repeat'),'| variants',u.get('variants'))
    for i,s in enumerate(u['steps'],1): print(f' {i}.',st(s))
    for e in u.get('extensions',[]):
        x={k:v for k,v in e.items() if k not in('id','at','when','steps','end')}
        print(f"  ext {e['id']} at={e.get('at')} when=\"{e.get('when')}\" end={json.dumps(e.get('end'))} {json.dumps(x) if x else ''}")
        for i,s in enumerate(e.get('steps',[]),1): print(f'     {i}.',st(s))
    for k,d in (u.get('decisions') or {}).items(): print('  dec',k,d.get('decision'),'|',str(d.get('note',d.get('reason','')))[:60], '|', {a:b for a,b in d.items() if a not in('decision','note','reason')})
