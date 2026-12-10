from lib import *
p, U = load()
ext(U['uc-household-02'], 'hand-over')['start'] = {'objects': {'member#other': 'member', 'member': 'admin'}}
def D(uc, key, kind, why, by='claude'):
    d = {'decision': {'na': 'not-applicable', 'el': 'elsewhere', 'open': 'open'}[kind], 'by': by}
    if kind == 'el': d['useCase'] = why
    else: d['reason'] = why
    if by == 'claude': d['reviewed'] = False
    U[uc].setdefault('decisions', {})[key] = d
D('uc-accounts-01', 'object:connection:expired', 'el', 'uc-accounts-02'); D('uc-accounts-01', 'object:connection:revoked', 'el', 'uc-accounts-02'); D('uc-accounts-01', 'object:account:closed', 'el', 'uc-accounts-02')
D('uc-accounts-01', 'object:account:none', 'open', 'No use case yet for a member unlinking one account while staying in the household: what happens to its history, splits and bills?')
D('uc-accounts-02', 'object:account:private', 'open', "When a private account's connection expires, do the others see anything out of date? They should not learn the account exists.")
D('uc-accounts-02', 'object:account:none', 'na', 'An unlinked account has no connection to expire.')
D('uc-accounts-03', 'object:account:closed', 'na', 'A closed account keeps the visibility it had.'); D('uc-accounts-03', 'object:account:none', 'el', 'uc-accounts-01')
D('uc-budget-01', 'object:budget:close', 'el', 'uc-budget-02'); D('uc-budget-01', 'backout@alert', 'na', 'Skipping leaves the default of 80%.')
D('uc-budget-02', 'object:budget:none', 'na', 'Removing the budget clears its alert; nothing more to say.'); D('uc-budget-02', 'object:budget:close', 'na', 'The question does not make sense: the path is about reaching close.')
D('uc-household-01', 'after:member:admin', 'el', 'uc-household-02'); D('uc-household-01', 'after:member:gone', 'el', 'uc-household-02')
D('uc-household-01', 'input:name@accept', 'na', 'Ordinary sign-up validation.'); D('uc-household-01', 'input:password@accept', 'na', 'Ordinary sign-up validation.'); D('uc-household-01', 'backout@link', 'na', 'Later is a fine answer; Accounts keeps offering it.')
for k in ('object:connection:expired', 'object:connection:revoked', 'object:account:closed'): D('uc-household-02', k, 'na', 'The account is unlinked whatever state it was in.')
D('uc-household-02', 'object:account:private', 'na', "The main path already says private data goes with the member.")
D('uc-household-02', 'object:member:gone', 'na', 'A member who is gone is not listed.'); D('uc-household-02', 'external:email@told', 'na', 'They also see the Removed notice when they next open the app.')
D('uc-split-01', 'object:transaction:hidden', 'na', 'A hidden duplicate cannot be opened to split.'); D('uc-split-01', 'object:transaction:excluded', 'na', 'A transfer between own accounts is not an expense.')
D('uc-split-01', 'after:split:settled', 'el', 'uc-split-02'); D('uc-split-01', 'condition:members=three-four', 'na', 'The main path already chooses who shares.'); D('uc-split-01', 'silent:dan@seen', 'na', 'A split needs no acceptance; it stands until disputed.')
D('uc-split-01', 'condition:offline', 'open', 'Abroad with no data is when cash expenses happen. Read-only offline may be wrong here: should adding an expense queue?')
D('uc-split-02', 'object:split:none', 'open', 'What if the payer removes a split while a settlement that covers it is waiting?')
D('uc-tx-01', 'object:category:confirmed', 'na', "Same as the 'both' extension."); D('uc-tx-01', 'backout@always', 'na', 'Not ticking it changes only this transaction.')
p['decisions'] = {'screen:Household:alone': {'decision': 'not-applicable', 'reason': 'The default screen with one row.', 'by': 'claude', 'reviewed': False}}
save(p, U)
