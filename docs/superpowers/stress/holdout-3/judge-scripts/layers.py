import sys, collections
sys.argv=['x','x','--raw']
sys.path.insert(0,'/tmp/claude-0/s/790147121819/scratchpad/holdout3')
import derive6 as d
d.RAW=True
H='/tmp/claude-0/s/790147121819/scratchpad/holdout3/'
def run(model,L):
    proj,ucs=d.load(f'{H}{model}/{L}/.journeys'); m=d.Model(proj,ucs)
    m.sq_keys=set(d.screen_questions(m)); m.cq_keys=set(); m.cq_keys=set(d.cond_questions(m)) if d.COND_ONCE else set()
    res={}
    for u in m.ucs.values():
        c=d.candidates(m,u); unp,_=d.status(m,u,c); res[u['id']]=(u,c,unp)
    return m,res
# labels: not-real keys. o=open; D dup N noise R real T real-dagger ; handled: C coincidence W link-wrong-only K link-correct (else genuine)
LAB={
'parking':{
 'uc-enforce-01':{'backout@next':'N','backout@scan':'N','input:plate@scan':'R','object:session:running':'N','object:zone:no-parking':'R','silent:officer@next':'N','backout@lookup':'W','backout@result':'W','external:city@lookup':'K'},
 'uc-park-01':{'after:session:ended':'T','condition:other-device':'T','object:session:ended':'D','object:session:expired':'D','external:city@started':'K','input:zone-number@zone':'K'},
 'uc-park-02':{'object:session:ended':'R','object:session:none':'N','object:zone:no-parking':'R','external:push@warn':'W','object:session:running':'C'},
 'uc-park-03':{'condition:other-device':'R','object:payment:disputed':'D','object:payment:none':'N','object:payment:refunded':'N','object:session:none':'N','object:session:running':'N','backout@confirm':'K','external:city@confirm':'W','external:payments@refund':'K','object:session:ended':'C'},
 'uc-park-04':{'after:payment:refunded':'T','condition:other-device':'T','object:payment:disputed':'R','object:session:expired':'R','external:carrier@reply':'K','external:carrier@send':'W','external:carrier@warn':'W','external:city@reply':'W','input:minutes@send':'K','input:plate@send':'K','input:zone@send':'K'},
 'uc-pay-01':{'after:payment:refunded':'D','object:payment:disputed':'R','backout@charge':'W','backout@review':'K','external:payments@charge':'K'},
},
'library':{
 'uc-desk-03':{'after:hold:collected':'D','condition:blocked':'N','condition:card-expired':'N','condition:card-type=child':'N','condition:notifications-off':'R','object:hold:cancelled':'D','object:hold:ready':'D','object:hold:waiting':'D','external:notifier@shelve':'W','object:loan:active':'C','object:loan:returned':'C'},
 'uc-fines-01':{},
 'uc-holds-02':{'backout@notify':'N','condition:card-expired':'R','condition:card-type=child':'N','object:hold:collected':'N','object:loan:active':'N','backout@see':'W'},
 'uc-desk-01':{'after:loan:returned':'D','object:loan:overdue':'D','object:loan:active':'C'},
},
'bank':{
 'uc-accounts-01':{'external:core':'K'},
 'uc-joint-01':{'backout@approve':'T','backout@see':'D','condition:account-type=sole':'N','condition:instant-payments=unavailable':'D','condition:non-working-day':'D','condition:notifications-off':'R','external:network@send':'D','object:payment:held':'R','object:payment:processing':'T','object:payment:queued':'D','object:payment:returned':'D','object:payment:scheduled':'T','silent:dev@see':'T','backout@request':'W','external:messaging':'W','input:amount@request':'K'},
 'uc-pay-03':{'condition:account-type=joint':'D','condition:first-run':'R','condition:notifications-off':'R','condition:other-session':'R','condition:recent-device':'R','object:payee:deleted':'R','object:payment:awaiting-approval':'D','object:payment:cancelled':'T','object:payment:failed':'T','object:payment:processing':'N','object:payment:returned':'D','backout@due':'W','external:fraud-engine@due':'W','external:messaging':'W','external:network@due':'W','input:date@setup':'W'},
 'uc-pay-06':{'condition:non-working-day':'D','condition:other-session':'R','object:payee:deleted':'N','backout@review':'W','external:core':'W','external:fraud-engine@send':'W','external:network@send':'K','input:amount@amount':'K','input:reference@amount':'W'},
 'uc-cards-03':{'backout@outcome':'N','condition:non-working-day':'R','condition:notifications-off':'R','external:cards-proc@review':'T','external:messaging':'D','input:note@evidence':'N'},
}}
tot=collections.Counter()
for model,ucs in LAB.items():
    first={}; snap={}
    for L in ['L0','L1','L2','L3','L4']:
        m,res=run(model,L)
        ne=sum(len(u.get('extensions',[]) or []) for u,_,_ in res.values())
        nun=sum(len(x[2]) for x in res.values()); nc=sum(len(x[1]) for x in res.values())
        nop=sum(1 for x in res.values() for c in x[1].values() if c['status']=='open')
        # judged subset
        je=sum(len(res[u][0].get('extensions',[]) or []) for u in ucs); ju=sum(len(res[u][2]) for u in ucs)
        snap[L]=(ne,nun,nc,nop,len(d.screen_questions(m)),je,ju)
        for uid,(u,c,unp) in res.items():
            for k in c: first.setdefault((uid,k),L)
    m,res=run(model,'L4')
    cnt=collections.Counter(); lay=collections.defaultdict(collections.Counter); kind=collections.defaultdict(collections.Counter)
    for uid,labs in ucs.items():
        c=res[uid][1]
        for k in labs: assert k in c,(uid,k)
        for k,x in c.items():
            l=labs.get(k)
            if x['status']=='open':
                assert l in 'RTDN',(uid,k,l); cat={'R':'open real','T':'open real+','D':'open dup','N':'open noise'}[l]
            else:
                assert l in (None,'C','W','K'),(uid,k,l); cat={None:'h genuine','K':'h link-correct','C':'h coincidence','W':'h link-wrong-only'}[l]
            cnt[cat]+=1; tot[cat]+=1
            real = cat in ('open real','open real+','h genuine','h link-correct')
            lay[first[(uid,k)]]['real' if real else 'not']+=1
            kind[x['kind']]['real' if real else 'not']+=1
            tot[first[(uid,k)]+(' real' if real else ' not')]+=1
            tot['kind '+x['kind']+(' real' if real else ' not')]+=1
    print(model, dict(cnt)); 
    for L in sorted(lay): print('  ',L,dict(lay[L]))
    print('   kinds',{k:dict(v) for k,v in kind.items()})
    print('   snapshots (exts,unpred,cands,open,screenq, judged exts, judged unpred):',snap)
print(dict(sorted(tot.items())))
