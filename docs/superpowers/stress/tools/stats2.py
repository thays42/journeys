import sys, json, collections, re
B='/tmp/claude-0/s/790147121819/scratchpad/stress'
src=open(B+'/derive2.py').read().rsplit('\nmain()',1)[0]
ns={}; exec(src, ns)
def run(root, literal=False):
    proj,ucs=ns['load'](root)
    keys=collections.Counter(); st=collections.Counter(); kinds=collections.Counter(); rules=collections.Counter(); anchors={}
    openk=collections.Counter()
    for uc in ucs:
        if literal:
            uc=json.loads(json.dumps(uc))
        c,w=ns['candidates'](proj,uc); ns['status'](proj,uc,c)
        anchors[uc['id']]=collections.Counter(str(v['anchor']) for v in c.values())
        for k,v in c.items():
            keys[k]+=1; st[v['status']]+=1; kinds[v['kind']]+=1
            if v['status']=='rule': rules[v['rule']]+=1
            if v['status']=='open': openk[k]+=1
    return keys,st,kinds,rules,anchors,openk
keys,st,kinds,rules,anchors,openk=run(sys.argv[1])
print('distinct keys',len(keys),'total',sum(keys.values()))
print('status',dict(st)); print('kinds',dict(kinds)); print('rules',dict(rules))
print('top keys'); 
for k,n in keys.most_common(22): print('  ',n,k, 'open',openk.get(k,0))
print('session object cands', sum(n for k,n in keys.items() if k.startswith('object:session:')))
print('Source screen cands', sum(n for k,n in keys.items() if k.startswith('screen:Source:')))
print('anchors uc-run-01', dict(anchors['uc-run-01']))
tot=collections.Counter()
for a in anchors.values(): tot.update(a)
print('anchors all', dict(tot))
