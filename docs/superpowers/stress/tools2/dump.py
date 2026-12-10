import json,sys,glob,os
root=sys.argv[1]
p=json.load(open(root+'/project.json'))
for k,v in p.items():
    if k in('screens','objects'): continue
    print(k, json.dumps(v,ensure_ascii=False))
print('SCREENS')
for k,v in p['screens'].items():
    print(' ',k,{kk:vv for kk,vv in v.items() if kk!='states'}, ' | '.join(s+('*' if d.get('default') else '')+(('['+d['when']+']') if d.get('when') else '') for s,d in v.get('states',{}).items()))
print('OBJECTS')
for k,v in p['objects'].items():
    print(' ',k,v.get('description','')[:150]); print('    states',list(v['states'])); print('    tr',' '.join(f"{t['from']}>{t['to']}"+(('('+t['cause']+')') if t.get('cause') else '') for t in v['transitions']))
def st(s,ind):
    if not isinstance(s,dict): print(ind,s);return
    x=f"{ind}[{s.get('actor')}|{s.get('surface')}|{s.get('screen')}/{s.get('screenState')}] {s.get('action')} => {s.get('response','')}"
    ex={k:v for k,v in s.items() if k not in('actor','surface','screen','screenState','action','response','beats')}
    print(x, json.dumps(ex,ensure_ascii=False) if ex else '')
for f in sorted(glob.glob(root+'/use-cases/*.json')):
    if len(sys.argv)>2 and sys.argv[2] not in f: continue
    u=json.load(open(f))
    print('\n=====',u['id'],u['title'],'| goal',u['goal'],'personas',u['personas'],'group',u.get('group'))
    print(' meta',json.dumps({k:v for k,v in u.items() if k not in('id','title','goal','personas','group','steps','extensions','decisions')},ensure_ascii=False))
    for i,s in enumerate(u['steps'],1): st(s,f' {i}. ')
    for e in u['extensions']:
        print(f"  EXT {e['id']} at {e['at']} when: {e['when']}", json.dumps({k:v for k,v in e.items() if k not in('id','at','when','steps','end')},ensure_ascii=False), 'END',json.dumps(e['end'],ensure_ascii=False))
        for j,s in enumerate(e['steps'],1): st(s,f'      .{j} ')
    print('  DEC',json.dumps(u.get('decisions',{}),ensure_ascii=False))
