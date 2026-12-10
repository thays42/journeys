import sys,os,json,re; sys.path.insert(0, os.path.dirname(__file__))
from up_common import D, STRESS, viewers, default_state
for app in ('slack','claude-desktop'):
    proj,ucs=D['load'](f'{STRESS}/{app}-v2/.journeys'); n=0; mism=[]; back=0; modes={}; ats={}
    for uc in ucs:
        for e in uc['extensions']:
            modes[e.get('mode','instead')]=modes.get(e.get('mode','instead'),0)+1
            a=str(e['at']); k='range' if '-' in a else ('*' if a=='*' else ('nested' if '.' in a else 'step')); ats[k]=ats.get(k,0)+1
            r=e['end'].get('rejoin')
            if r is None or '.' in str(r): continue
            n+=1
            first=re.match(r'\d+',str(e['at'])).group(0)
            if int(r)<=int(first): back+=1
            tgt=uc['steps'][int(r)-1]
            vs=viewers(proj,uc,e['steps']); tv=tgt.get('viewer') or tgt.get('actor')
            left=None
            for s,v in zip(e['steps'],vs):
                if v==tv:
                    en=s.get('ends') or s
                    left=(en.get('screen'),en.get('screenState') or default_state(proj,en.get('screen')))
            want=(tgt.get('screen'),tgt.get('screenState') or default_state(proj,tgt.get('screen')))
            if left and left!=want and tv in proj['personas'] and tgt['actor'] in proj['personas']:
                mism.append(f"{uc['id']} {e['id']}->{r}: left on {left}, step {r} acts on {want}")
    print(app,'rejoins',n,'backward-or-same',back,'mismatch',len(mism),modes,ats)
    for m in mism: print('  ',m)
