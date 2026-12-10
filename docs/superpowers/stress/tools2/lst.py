import sys,os; sys.path.insert(0, os.path.dirname(__file__))
from up_common import D
import json
root=sys.argv[1]; pat=sys.argv[2:] 
proj,ucs=D['load'](root)
for uc in ucs:
    c,w=D['candidates'](proj,uc); D['status'](proj,uc,c)
    for k,v in c.items():
        if not pat or any(k.startswith(p) or v['status']==p for p in pat):
            print(uc['id'], f"[{v['anchor']}]", k, v['status'], v.get('ext',''), '|', v['why'])
