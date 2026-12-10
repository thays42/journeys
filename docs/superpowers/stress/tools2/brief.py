import json,sys,glob
root=sys.argv[1]
for f in sorted(glob.glob(root+'/use-cases/*.json')):
    u=json.load(open(f)); print('==',u['id'])
    def p(sid,s):
        e=s.get('ends'); v=s.get('views')
        print(f"  {sid:8} {s.get('actor'):9} {str(s.get('screen'))+'/'+str(s.get('screenState')):34}"+(f" -> {e['screen']}/{e.get('screenState')}" if e else '')+(f" v={s['viewer']}" if s.get('viewer') else '')+(f" views={[(w['viewer'],w['screen'],w.get('screenState')) for w in v]}" if v else '')+' | '+s['action'][:45])
    for i,s in enumerate(u['steps'],1): p(str(i),s)
    for e in u['extensions']:
        for j,s in enumerate(e['steps'],1): p(f"{e['id']}.{j}",s)
