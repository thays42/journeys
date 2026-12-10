import json,sys,glob
for f in sorted(glob.glob(sys.argv[1]+'/use-cases/*.json')):
    u=json.load(open(f)); print('==',u['id'],'start',json.dumps(u.get('start')), 'dec', {k:v['decision'] for k,v in u['decisions'].items() if v['decision'] not in('handled',)})
    def p(sid,s,extra=''):
        tr=' '.join(f"{t['object']}:{t.get('from')}>{t['to']}" for t in s.get('transitions',[]))
        o=','.join(s.get('objects',[])); print(f"  {sid:9}{s['actor']:9}{extra} [{o}] {tr} {('req='+s['requires']) if s.get('requires') else ''}")
    for i,s in enumerate(u['steps'],1): p(str(i),s)
    for e in u['extensions']:
        print(f"   ~{e['id']} at {e['at']} {e.get('mode','')} end {json.dumps(e['end'])[:60]} cands {e.get('candidates','')}")
        for j,s in enumerate(e['steps'],1): p(f"{e['id']}.{j}",s)
