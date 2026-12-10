import json,sys
p=json.load(open(f'../holdout3/{sys.argv[1]}/L4/.journeys/project.json'))
for o,v in p['objects'].items():
    print('OBJ',o,'mode' if v.get('mode') else '',list(v['states']), ' | '.join(f"{t.get('from')}>{t.get('to')}({t.get('cause','actor')}{','+str(t.get('surfaces')) if t.get('surfaces') else ''})" for t in v['transitions']))
for c,v in p['conditions'].items(): print('COND',c,{k:x for k,x in v.items()})
print('ACT',{k:(v.get('kind'),v.get('askOnce')) for k,v in p['actors'].items()})
print('PERS',{k:v.get('roles') for k,v in p['personas'].items()})
for e in p.get('extensions',[]): print('PWX',e['id'],e.get('when'),e.get('on'),e.get('appliesTo'))
for k,v in p['screens'].items():
    if v.get('kind') or v.get('external'): print('SCR',k,v.get('kind'),v.get('external'))
