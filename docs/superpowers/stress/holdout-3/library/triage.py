# Final triage: rules and decisions for every question still open at layer 4.
P(rules={
 'r-catalogue-fails': {'text': 'When the catalogue system does not answer, the action fails with "Try again"; nothing is changed and nothing is done twice.', 'decides': 'external:catalogue*'},
 'r-blocked': {'text': 'A member whose fines are over the limit cannot place holds, borrow or renew, and is sent to pay. Returning, freezing, cancelling and paying always work.', 'decides': 'condition:blocked'},
 'r-expired': {'text': 'An expired card cannot place holds, borrow or renew: "Renew your membership". Returning, freezing, cancelling and paying always work.', 'decides': 'condition:card-expired'},
 'r-age': {'text': 'Age rating is checked when a hold is placed and when an item or e-book is lent, and nowhere else.', 'decides': 'condition:card-type=child'},
 'r-notify': {'text': 'Everything a notification says is also shown in the app (a badge on My holds or My loans). An undelivered notification changes nothing else.', 'decides': ['condition:notifications-off', 'external:notifier@*']},
 'r-offline': {'text': 'Offline, the app shows what it last loaded (loans, holds, due dates) read-only, and downloaded e-books open. Anything that changes something says "Needs a connection".', 'decides': 'condition:offline'},
 'r-signed-out': {'text': 'Signed out, the catalogue can be browsed; anything personal asks her to sign in and then returns to where she was.', 'decides': 'condition:signed-out'},
 'r-one-licence': {'text': 'A licence is never lent to two members at once.'},
 'r-hold-shelf': {'text': 'An item set aside for a hold is lent only to that member, or to someone showing their pickup code.'},
 'r-renew-hold': {'text': 'A loan cannot be renewed while another member has a hold on the title.'}})
def D(uc, key, decision, why=None, to=None):
    d = {'decision': decision, 'by': 'owner'}
    if why: d['reason'] = why
    if to: d['useCase'] = to
    UCS[uc].setdefault('decisions', {})[key] = d
D('uc-desk-01', 'after:loan:returned', 'elsewhere', to='uc-desk-03'); D('uc-desk-01', 'object:loan:overdue', 'elsewhere', to='uc-loans-01')
D('uc-desk-02', 'object:loan:active', 'elsewhere', to='uc-loans-01'); D('uc-desk-02', 'object:loan:overdue', 'elsewhere', to='uc-loans-01'); D('uc-desk-02', 'object:loan:returned', 'elsewhere', to='uc-desk-03')
D('uc-desk-03', 'after:hold:collected', 'elsewhere', to='uc-holds-02'); D('uc-desk-03', 'object:hold:waiting', 'elsewhere', to='uc-holds-02')
D('uc-desk-03', 'object:hold:cancelled', 'not-applicable', 'A hold cancelled before the scan is the same as nobody waiting (no-hold) or the next person.')
D('uc-desk-03', 'object:hold:ready', 'not-applicable', 'One hold is served by one copy; a second copy goes to the next hold.')
D('uc-ebook-02', 'race:licence:free', 'not-applicable', 'The same event as race:eloan:ended; answered by already-ended.')
D('uc-family-01', 'backout@renew', 'not-applicable', 'Renewing is optional; not renewing changes nothing.')
D('uc-find-01', 'backout@filter', 'not-applicable', 'Not filtering changes nothing.')
D('uc-holds-01', 'after:hold:frozen', 'elsewhere', to='uc-holds-03'); D('uc-holds-01', 'object:hold:ready', 'elsewhere', to='uc-holds-02')
D('uc-holds-02', 'object:hold:collected', 'not-applicable', 'A collected hold is no longer in My holds; the notification opens My loans.')
D('uc-holds-02', 'object:loan:active', 'not-applicable', 'She cannot have the same copy on loan while it sits on the hold shelf.')
D('uc-holds-02', 'backout@notify', 'not-applicable', 'The step is the notifier sending; her not reacting is silent:maya@see.')
D('uc-holds-03', 'object:hold:cancelled', 'elsewhere', to='uc-holds-01')
D('uc-loans-01', 'object:loan:none', 'not-applicable', 'No loan, no reminder.')
