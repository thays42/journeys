import json,glob,sys,os,copy,subprocess
WANT={'title','trigger','outcome','action','response','when','text','screen','label','description'}
def leaves(x,key=None):
    if isinstance(x,dict):
        if not x: yield (key,'{}')
        for k,v in x.items(): yield from leaves(v,k)
    elif isinstance(x,list):
        if not x: yield (key,'[]')
        for v in x: yield from leaves(v,key)
    else: yield (key,x)
for d in ['small-tip-v3','small-reading-v3']:
    tot=[0,0,0,0]
    for f in [d+'/.journeys/project.json']+sorted(glob.glob(d+'/.journeys/use-cases/*.json')):
        j=json.load(open(f)); L=list(leaves(j))
        want=[l for l in L if l[0] in WANT]
        pretty=len(json.dumps(j,indent=2).split('\n'))
        written=len(open(f).read().split('\n'))-1
        print(f'{os.path.basename(f):<18} leaves {len(L):>3} content {len(want):>3} overhead {len(L)-len(want):>3} lines written {written:>3} pretty {pretty:>4}')
        for i,v in enumerate([len(L),len(want),written,pretty]): tot[i]+=v
    print(d,'TOTAL leaves %d content %d lines %d pretty %d'%tuple(tot))
