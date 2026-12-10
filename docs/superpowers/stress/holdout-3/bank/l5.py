# Final triage. 1) confirm the genuine links with `answers` (the spec's Confirm), 2) rules, 3) decisions.
CONF = {
 'uc-access-01': {'wrong-code': ['input:code@code'], 'no-code': ['external:messaging'], 'wrong-pass': ['input:password@creds']},
 'uc-access-02': {'not-me': ['backout@approve'], 'no-answer': ['external:messaging'], 'skip-bio': ['backout@bio']},
 'uc-access-03': {'not-right': ['backout@ask'], 'cancel': ['backout@prove']},
 'uc-accounts-01': {'stale': ['external:core']}, 'uc-accounts-02': {'short': ['input:amount@amount'], 'core-down': ['external:core']},
 'uc-cards-01': {'proc-down': ['external:cards-proc@freeze']},
 'uc-cards-02': {'bad-digits': ['input:last-four@arrive'], 'back-out': ['backout@confirm'], 'proc-down': ['external:cards-proc@confirm']},
 'uc-deposit-01': {'over-limit': ['input:amount@start'], 'imaging-down': ['external:imaging@submit']},
 'uc-fraud-01': {'no-answer': ['silent:omar@open', 'backout@open']},
 'uc-joint-01': {'decline': ['backout@approve'], 'below': ['input:amount@request', 'object:payment:processing'], 'no-answer': ['silent:dev@see', 'backout@see'], 'scheduled': ['object:payment:scheduled']},
 'uc-joint-02': {'decline': ['backout@agree'], 'no-answer': ['silent:dev@agree'], 'max': ['input:limit@propose']},
 'uc-joint-03': {'decline': ['backout@accept'], 'no-answer': ['silent:dev@accept'], 'id-fail': ['external:idcheck@check']},
 'uc-pay-01': {'check-down': ['external:network@match'], 'bad-number': ['input:account-number@new', 'input:sort-code@new']},
 'uc-pay-03': {'held-on-day': ['external:fraud-engine@due'], 'net-down-day': ['external:network@due'], 'weekend': ['input:date@setup'], 'cancel': ['object:payment:cancelled'], 'short-on-day': ['object:payment:failed']},
 'uc-pay-04': {'back-out': ['backout@cancel']}, 'uc-pay-05': {'bad-ref': ['input:reference@ref']},
 'uc-pay-06': {'short': ['input:amount@amount'], 'held': ['external:fraud-engine@send'], 'net-down': ['external:network@send']},
 'uc-support-01': {'bot-wrong': ['agent:bot@ask'], 'sensitive': ['input:message@ask']}}
for uc, m in CONF.items():
    for e, ks in m.items(): EA(uc, e, answers=ks)
P('rules', {
 'r-notify': {'text': 'Every notification is also a message in the app inbox; codes, fraud alerts and approval requests also go by text. Nothing depends on a push arriving.', 'decides': ['condition:notifications-off', 'external:messaging']},
 'r-first-wins': {'text': 'When two devices or two owners change the same thing, the first change wins; the other sees the new state and "this has changed" on their next action.', 'decides': 'condition:other-session'},
 'r-core': {'text': 'If core banking does not answer: balances show the last known values with their time; a money action says "nothing has left your account" and offers Retry.', 'decides': 'external:core'},
 'r-camera': {'text': 'With the camera denied, the screen explains why it is needed and links to settings; nothing else is blocked.', 'decides': 'condition:camera-denied'},
 'r-working-days': {'text': 'Next-day payments and cheque clearing count working days; every date shown is the day the money really arrives.', 'decides': 'condition:non-working-day'},
 'r-card-expired': {'text': 'A replacement is sent three weeks before a card expires; freezing, reporting and alerts then act on the new card.', 'decides': 'object:card:expired'},
 'r-payee-deleted': {'text': 'A deleted payee cannot be picked; its scheduled payments were cancelled when it was deleted.', 'decides': 'object:payee:deleted'},
 'r-payment-in-06': {'text': 'A payment is created only inside Send a payment (uc-pay-06); its states are asked there.', 'decides': 'object:payment:*', 'appliesTo': {'useCases': ['uc-pay-01', 'uc-pay-02', 'uc-pay-05']}},
 'r-ignored-notification': {'text': 'A notification that is ignored changes nothing; the item waits in the inbox.', 'decides': 'backout@*', 'appliesTo': {'useCases': ['uc-pay-03', 'uc-deposit-01', 'uc-cards-03']}},
 'r-sca': {'text': 'Adding a payee, a payment above £250, changing an address, trusting a device and unfreezing a card always ask for strong confirmation (uc-access-03).'}})
def na(r): return {'decision': 'not-applicable', 'reason': r, 'by': 'owner'}
def el(uc): return {'decision': 'elsewhere', 'useCase': uc, 'by': 'owner'}
D = {
 'uc-access-01': {'external:core': el('uc-accounts-01'), 'extension:session-expired': na('Nothing to expire before sign-in.')},
 'uc-access-02': {'input:code@signin': el('uc-access-01'), 'input:password@signin': el('uc-access-01')},
 'uc-access-03': {'backout@pass': na('A system step; the customer has already confirmed.')},
 'uc-cards-01': {'object:card:frozen': na('An already frozen card just shows the switch on.')},
 'uc-cards-02': {'object:card:blocked': na('A card the bank blocked is reported lost the same way.')},
 'uc-cards-03': {'input:note@evidence': na('Optional free text.'), 'external:cards-proc@review': na('Between the disputes team and the processor; the customer only sees "In review" for longer.')},
 'uc-fraud-01': {'object:card:blocked': na('A second flagged payment while blocked joins the same alert (extension many).')},
 'uc-joint-01': {'backout@request': na('Backing out before asking changes nothing.'), 'external:network@send': el('uc-pay-06'), 'object:payment:held': el('uc-pay-06'), 'object:payment:queued': el('uc-pay-06'),
                 'object:payment:returned': el('uc-pay-06'), 'condition:account-type=sole': na('A sole account has no approval.'), 'condition:instant-payments=unavailable': el('uc-pay-06')},
 'uc-joint-03': {'after:account:restricted': el('uc-joint-02')},
 'uc-pay-01': {'object:payee:established': na('Time passing; nothing to show at this step.'), 'after:payee:deleted': el('uc-pay-02'), 'condition:instant-payments=unavailable': na('The name check does not depend on the payment rail.')},
 'uc-pay-03': {'object:payment:returned': el('uc-pay-06'), 'object:payment:awaiting-approval': el('uc-joint-01'), 'object:payment:processing': na('Paying now is uc-pay-06.'),
               'condition:account-type=joint': el('uc-joint-01'), 'condition:first-run': na('Needs a payee, so never the first thing done.'),
               'condition:recent-device': {'decision': 'open', 'reason': 'Does the new-device limit apply when scheduling, or on the day? Ask compliance.', 'by': 'owner'}},
 'uc-pay-04': {'object:payment:cancelled': na('A cancelled payment is not in Scheduled.'), 'object:payment:failed': na('A failed payment is in history, not in Scheduled.'),
               'condition:daily-limit=reached': na('Cancelling does not use the limit.'), 'condition:recent-device': na('Cancelling is allowed from any trusted device.')},
 'uc-pay-05': {'object:payee:new': na('Companies from the directory are not new payees; no first-day cap.')},
 'uc-pay-06': {'input:reference@amount': na('Optional; the field limits its length.')}}
for uc, d in D.items(): U(uc, decisions=d)
