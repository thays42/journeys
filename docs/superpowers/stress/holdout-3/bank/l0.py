# Layer 0: plain words only. Goals, personas, use cases, main scenarios, the extensions I thought of unaided.
P('project', {'name': 'Harbour Bank (retail online bank)'})
P('surfaces', {'phone': {'label': 'Phone app'}, 'web': {'label': 'Web'}})
P('personas', {
 'maya': {'label': 'Maya', 'description': 'Salaried, 31, banks only on her phone; shares a joint account with Dev'},
 'dev':  {'label': 'Dev', 'description': "Maya's partner, second owner of the joint account; checks money weekly, mostly on the web"},
 'omar': {'label': 'Omar', 'description': '68, careful, worried about scams; still gets paper cheques'}})
P('goals', {
 'g-know': {'title': 'Know where my money is', 'personas': ['maya', 'dev', 'omar']},
 'g-move': {'title': 'Pay people and bills without mistakes', 'personas': ['maya', 'omar']},
 'g-safe': {'title': 'Keep my money and cards safe', 'personas': ['omar', 'maya']},
 'g-joint': {'title': 'Run shared money together', 'personas': ['maya', 'dev']},
 'g-help': {'title': 'Get help when I am stuck', 'personas': ['omar', 'maya']}})
SCA = {'include': 'uc-access-03'}
PAY = {'include': 'uc-pay-06'}

UC('uc-access-01', 'Sign in', goal='g-know', personas=['maya', 'omar'],
 trigger='Wants to use the bank.', outcome='Signed in; accounts show.',
 steps=[
  ('open', 'Open the app.', 'The sign-in screen asks for user name and password.'),
  ('creds', 'Enter user name and password.', 'The bank texts a one-time code.'),
  ('code', 'Enter the code.', 'Signed in; the accounts list shows.')],
 extensions=[
  X('biometric', 'creds..code', 'The device is trusted and biometrics are on.', [('Look at the phone or touch the sensor.', 'Signed in without password or code.')], ok('Signed in.')),
  X('bio-fail', 'biometric.1', 'Face or fingerprint is not recognised three times.', [('', 'Falls back to password and code.')], rj('creds')),
  X('wrong-pass', 'creds', 'The password is wrong.', [('Enter it again.', '"That doesn\'t match. 2 tries left."')], retry),
  X('locked', 'creds', 'The password is wrong a third time.', [('', 'Sign-in is locked; reset through an identity check is offered.')], fail('Locked out until reset.')),
  X('forgot', 'creds', 'They forgot the password.', [('Tap Forgot password.', 'Identity check (ID photo and selfie).'), ('Set a new password.', 'Other devices are signed out.')], rj('creds')),
  X('no-code', 'code', 'The code does not arrive.', [('Tap Send again.', 'A new code is sent after 30 seconds; a voice call is offered.')], retry),
  X('wrong-code', 'code', 'The code is wrong or older than five minutes.', [('Enter it again.', '"Code not recognised"; after five tries sign-in locks.')], retry),
  X('new-device', 'code', 'This device has not been used before.', [('', '"We need to confirm this device."')], cont('uc-access-02'), mode='after'),
  X('blocked', 'code', 'The bank has blocked access after a suspected takeover.', [('', '"Call us to unlock your account."')], fail('Cannot sign in.'), mode='after')])

UC('uc-access-02', 'Set up a new device', goal='g-safe', personas=['maya'],
 trigger='New phone.', outcome='The new phone is trusted and signs in with biometrics.',
 steps=[
  ('signin', 'Sign in on the new phone with password and code.', 'The bank says the device is new and must be confirmed.'),
  ('approve', 'Approve the new device from the old phone.', 'The old phone shows "New device: approve?"; after approval the new phone carries on.'),
  ('bio', 'Turn on face or fingerprint sign-in.', 'Stored for this device.'),
  ('trusted', 'The bank marks the device trusted.', 'Device list shows both phones; payment limits are lower on the new device for 24 hours.')],
 extensions=[
  X('no-old', 'approve', 'The old phone is lost, broken or wiped.', [('Choose "I don\'t have my old device".', 'Asks for a photo of ID and a selfie.'), ('Take the photos.', 'The identity check passes.')], nxt),
  X('id-fail', 'no-old.2', 'The identity check does not pass.', [('', '"We couldn\'t confirm it\'s you." Told to call or visit a branch.')], fail('Device not trusted.')),
  X('id-review', 'no-old.2', 'The identity check needs a manual review.', [('', '"This can take up to a day. We\'ll notify you."')], ok('Set up finishes when the review passes.')),
  X('not-me', 'approve', 'Someone taps "This wasn\'t me" on the old phone.', [('', 'New device blocked, all sessions ended, password must be changed.')], fail('Device blocked.')),
  X('no-answer', 'approve', 'Nobody answers on the old phone within ten minutes.', [('', 'Request expires; send again or use the ID check.')], retry),
  X('skip-bio', 'bio', 'They do not want biometrics, or the phone has none.', [('Tap Not now.', 'Sign-in will need password and code each time.')], nxt),
  X('too-many', 'trusted', 'Five devices are already trusted.', [('Pick one to remove.', 'Removed; the new one is added.')], retry),
  X('remove-old', 'trusted', 'They want the old phone removed.', [('Tap Remove on the old device.', 'It is signed out and forgotten.')], ok('Only the new phone is trusted.'), mode='after')])

UC('uc-access-03', "Confirm it's really you", level='subfunction',
 trigger='A risky action: new payee, large payment, address change, unfreeze.', outcome='The action is confirmed.',
 steps=[
  ('ask', 'The bank asks to confirm the action.', 'A sheet shows exactly what is being confirmed (payee, amount) and asks for face or fingerprint.'),
  ('prove', 'Confirm with face or fingerprint.', 'The proof is checked.'),
  ('pass', 'The bank accepts it.', 'The action carries on.')],
 extensions=[
  X('code-instead', 'prove', 'No biometrics on this device, or on the web.', [('Enter the one-time code sent by text.', 'Code checked.')], nxt),
  X('bio-fail', 'prove', 'Not recognised.', [('Try again.', 'After three failures, asks for password and code.')], retry),
  X('cancel', 'prove', 'They cancel.', [('Tap Cancel.', 'Back where they were.')], fail('The action is not done; nothing changed.')),
  X('timeout', 'prove', 'No answer in two minutes.', [('', 'The sheet closes: "Confirmation timed out".')], fail('The action is not done.')),
  X('locked', 'prove', 'The code is wrong three times.', [('', 'Risky actions are locked for an hour.')], fail('Blocked.')),
  X('not-right', 'ask', 'The details shown are not what they meant (a scam changed the payee).', [('Tap "This isn\'t right".', 'Action stopped; offer to report it.')], fail('Stopped.'))])

UC('uc-accounts-01', 'Check balance and transactions', goal='g-know', personas=['maya', 'dev', 'omar'],
 trigger='Wants to know what has come in and gone out.', outcome='Knows the balance and what is pending.',
 steps=[
  ('list', 'Open the accounts list.', 'Each account shows balance and available balance.'),
  ('open', 'Tap an account.', 'Transactions: pending ones first, marked Pending; then posted ones by date.'),
  ('detail', 'Tap a transaction.', 'Merchant, date, amount, status, card used.')],
 extensions=[
  X('stale', 'list', 'The core banking system does not answer.', [('', 'Last known balances, labelled "as of 09:14", with Retry.')], ok('Sees old balances, labelled.')),
  X('differs', 'list', 'Balance and available balance differ.', [('Tap the info icon.', 'Breakdown: pending card payments, held cheque deposits.')], nxt),
  X('pending-changed', 'open', 'A pending amount changes or drops off (fuel, hotel hold).', [('Open it.', 'Explains that pending amounts can change; shows the hold released.')], nxt),
  X('empty', 'open', 'A new account with no transactions.', [('', 'Empty state: how to pay money in.')], ok('Nothing to see yet.')),
  X('search', 'open', 'Looking for one transaction.', [('Search by name or amount.', 'Matching transactions, or "No results".')], rj('detail')),
  X('statement', 'open', 'Needs a statement.', [('Tap Statements, pick a month.', 'PDF downloads.')], ok('Has the statement.')),
  X('unknown', 'detail', 'They do not recognise the transaction.', [('Tap "I don\'t recognise this".', 'Shows the merchant\'s trading name and a map; offers to dispute.')], cont('uc-cards-03'), mode='after')])

UC('uc-accounts-02', 'Move money between my own accounts', goal='g-move', personas=['maya'],
 trigger='Savings day; or the current account is short.', outcome='Money moved at once.',
 steps=[
  ('start', 'Tap Transfer, pick From and To accounts.', 'Both balances show.'),
  ('amount', 'Enter the amount.', 'Shows the balances after the move.'),
  ('confirm', 'Tap Move.', 'Money moves at once; both balances update.')],
 extensions=[
  X('one-account', 'start', 'They have only one account.', [('', 'Transfer is not offered; Pay someone is.')], fail('Nothing to move between.')),
  X('short', 'amount', 'More than the available balance.', [('', 'Error under the amount; Move disabled.')], retry),
  X('later', 'amount', 'They want it to happen on a later date.', [('Choose Later.', '')], cont('uc-pay-03')),
  X('notice', 'confirm', 'The From account is a notice or limited-withdrawal savings account.', [('', 'Warning: interest lost or notice needed; confirm or cancel.')], nxt),
  X('core-down', 'confirm', 'Core banking does not answer.', [('', '"Couldn\'t move the money. Nothing has left your account."')], fail('Not moved.')),
  X('unsure', 'confirm', 'The answer is lost; they do not know if it moved.', [('Reopen the app.', 'The transfer shows once in both accounts, or not at all.')], ok('Knows what happened.'), mode='after'),
  X('joint-limit', 'confirm', 'From is the joint account and the amount is above the approval limit.', [('', '"Dev needs to approve this."')], cont('uc-joint-01'))])

UC('uc-pay-06', 'Send a payment', level='subfunction',
 trigger='Included by: pay a new payee, pay a saved payee, pay a bill.', outcome='The payment is sent and the customer knows when it arrives.',
 steps=[
  ('amount', 'Enter amount and reference.', 'Shows when it will arrive (seconds) and what is left of today\'s limit.'),
  ('review', 'Review and tap Send.', 'Summary: from, to, amount, reference, arrival.'),
  ('sca', 'Confirm it is really them.', '', SCA),
  ('send', 'The bank sends the payment through the payments network.', '"Sent", with a receipt; the balance drops.')],
 extensions=[
  X('short', 'amount', 'Not enough money.', [('', 'Error under the amount.')], retry),
  X('limit', 'amount', 'It would pass the daily transfer limit.', [('', 'Shows what is left today; suggests splitting over days.')], retry),
  X('cooling', 'amount', 'The payee is less than 24 hours old and the amount is above the first-day cap.', [('', '"For the first 24 hours you can send up to £250 to a new payee." Offers £250 now and to schedule the rest.')], retry),
  X('next-day', 'amount', 'The payee\'s bank cannot take instant payments.', [('', 'Says it arrives the next working day.')], nxt),
  X('purpose', 'review', 'The payment is unusual for them (large, new payee).', [('', 'Asks what the payment is for.'), ('Pick a reason.', 'A warning fitted to the reason.')], nxt),
  X('scam', 'purpose.2', 'The reason is a known scam pattern ("asked to move money to a safe account").', [('', 'Full-screen warning; payment stopped; call offered.')], fail('Not sent.')),
  X('duplicate', 'review', 'Same amount to the same payee a few minutes ago.', [('', '"You sent £40 to Sam 2 minutes ago. Send again?"')], nxt),
  X('small', 'sca', 'Small payment to an established payee.', [('', 'No confirmation is asked.')], nxt),
  X('joint', 'review', 'From the joint account, above the approval limit.', [('', '"Dev needs to approve this."')], cont('uc-joint-01')),
  X('held', 'send', 'The fraud engine holds the payment.', [('', '"We\'re checking this payment."')], cont('uc-fraud-01')),
  X('net-down', 'send', 'The payments network is down.', [('', '"We can\'t send payments right now." Queue it, or cancel.'), ('Choose Queue.', 'Payment shows as Queued.')], ok('Sent when the network is back; notified.')),
  X('unknown-result', 'send', 'The network does not confirm either way.', [('', '"Processing"; resolved within two hours, with a notification.')], ok('Told later.')),
  X('returned', 'send', 'The receiving bank returns the payment.', [('', 'Notification; the money is back, with the reason.')], fail('Not paid.'), mode='after'),
  X('wrong-person', 'send', 'They realise they paid the wrong person.', [('Open the payment, tap Report a problem.', 'Recall requested; told recovery is not guaranteed.')], fail('May not get it back.'), mode='after')])

UC('uc-pay-01', 'Pay a new payee', goal='g-move', personas=['maya', 'omar'],
 trigger='Owes a friend; a builder\'s invoice.', outcome='Paid; the payee is saved.',
 steps=[
  ('new', 'Tap Pay, New payee; enter name, sort code and account number.', 'The bank checks the name against the account.'),
  ('match', 'The payee check answers.', '"Name matches."'),
  ('pay', 'Send the payment.', '', PAY),
  ('saved', 'The bank saves the payee.', 'The payee is in the list, marked New for 24 hours.')],
 extensions=[
  X('bad-number', 'new', 'Sort code or account number is not valid.', [('', 'Error on the field.')], retry),
  X('exists', 'new', 'The payee is already saved.', [('', '"You already have this payee."')], cont('uc-pay-02')),
  X('close', 'match', 'Close match: the account is in a slightly different name.', [('', 'Shows the real name: "Use this name" or "Go back".'), ('Accept the name.', 'Payee name corrected.')], nxt),
  X('no-match', 'match', 'The name does not match.', [('', '"We can\'t confirm this is the right account. You may not get the money back."'), ('Tick the box and continue anyway.', 'The choice is recorded.')], nxt),
  X('no-match-stop', 'no-match.2', 'They stop.', [('Tap Cancel.', '')], fail('No payee, no payment.')),
  X('check-down', 'match', 'The payee check is not available (the other bank does not support it, or the service is down).', [('', '"We couldn\'t check this name." Continue or cancel.')], nxt)])

UC('uc-pay-02', 'Pay a saved payee', goal='g-move', personas=['maya', 'dev'],
 trigger='Pays the same people often.', outcome='Paid.',
 steps=[
  ('pick', 'Tap Pay, pick a saved payee.', 'Past payments to them show.'),
  ('pay', 'Send the payment.', '', PAY)],
 extensions=[
  X('none', 'pick', 'No saved payees.', [('', 'Empty list with "Add a payee".')], cont('uc-pay-01')),
  X('repeat', 'pick', 'They want to repeat a past payment.', [('Tap a past payment, Repeat.', 'Amount and reference are filled in.')], nxt),
  X('changed', 'pick', 'The payee has a new account number.', [('Edit the payee.', 'Treated as a new payee: name check and first-day cap again.')], cont('uc-pay-01')),
  X('delete', 'pick', 'They want to remove the payee.', [('Swipe, Delete.', 'Lists the scheduled payments to them; all cancelled on confirm.')], ok('Payee removed.')),
  X('still-new', 'pick', 'The payee was added less than 24 hours ago.', [('', 'Badge: "New: up to £250 until tomorrow 14:10".')], nxt)])

UC('uc-pay-03', 'Schedule a future payment', goal='g-move', personas=['maya'],
 trigger='Rent is due on the 1st.', outcome='The payment leaves on the date without her doing anything.',
 steps=[
  ('setup', 'Pick a payee and amount; choose Later and a date.', 'Shows the date it will leave.'),
  ('sca', 'Confirm it is really them.', '', SCA),
  ('saved', 'The bank saves it.', 'It is under Scheduled with its date.'),
  ('due', 'On the date, the bank sends it.', 'Notification: "Paid £600 to Landlord".')],
 extensions=[
  X('weekend', 'setup', 'The date is a weekend or bank holiday.', [('', 'Says it will leave the next working day.')], nxt),
  X('recurring', 'setup', 'It should repeat (rent every month).', [('Choose Repeat monthly; optional end date.', 'Summary of the standing order.')], nxt),
  X('edit', 'saved', 'They want to change the amount or date before it runs.', [('Open it, Edit.', 'Saved; a higher amount needs confirming again.')], ok('Changed.'), mode='after'),
  X('cancel', 'saved', 'They no longer want it.', [('Open it.', '')], cont('uc-pay-04'), mode='after'),
  X('short-on-day', 'due', 'Not enough money on the day.', [('', 'Notification in the morning: "Add money by 3pm"; the bank tries again at 3pm.'), ('', 'Still short: the payment fails; a repeating one tries again next time.')], fail('Not paid.')),
  X('limit-on-day', 'due', 'It would pass the daily limit on the day.', [('', 'Scheduled payments count first; later manual payments are the ones refused.')], nxt),
  X('held-on-day', 'due', 'The fraud engine holds it.', [('', 'Alert sent.')], cont('uc-fraud-01')),
  X('net-down-day', 'due', 'The payments network is down on the day.', [('', 'Retried through the day; notification if it will be late.')], ok('Paid late.'))])

UC('uc-pay-04', 'Cancel a scheduled payment', goal='g-move', personas=['maya'],
 trigger='Moving out; rent no longer due.', outcome='It will not be paid.',
 steps=[
  ('find', 'Open Scheduled, tap the payment.', 'Details, with Cancel.'),
  ('cancel', 'Tap Cancel and confirm.', 'Gone from Scheduled; a "Cancelled" line stays in history.')],
 extensions=[
  X('direct-debit', 'find', 'It is a direct debit the company collects, not her own payment.', [('', 'Listed apart; cancelling warns to tell the company too.')], nxt),
  X('joint-other', 'find', 'The other joint owner set it up.', [('', 'Either owner can cancel; the other is notified.')], nxt),
  X('too-late', 'cancel', 'It is due today and already being processed.', [('', 'Cancel is not offered: "This payment is already on its way."')], fail('It is paid.')),
  X('series', 'cancel', 'It is a repeating payment.', [('', 'Asks: this one only, or all future ones.')], nxt),
  X('back-out', 'cancel', 'They do not confirm.', [('Tap Keep.', '')], ok('Nothing changed.')),
  X('mistake', 'cancel', 'Cancelled by mistake.', [('Tap Undo in the toast, or set it up again.', 'Restored if within ten seconds.')], ok('Back as it was.'), mode='after')])

UC('uc-pay-05', 'Pay a bill', goal='g-move', personas=['maya', 'omar'],
 trigger='A paper or emailed bill from a utility or the council.', outcome='Bill paid with the right reference.',
 steps=[
  ('biller', 'Tap Pay a bill, search for the company.', 'Found, with its logo; asks for the customer reference.'),
  ('ref', 'Enter the reference from the bill.', 'The format is checked.'),
  ('pay', 'Send the payment.', '', PAY)],
 extensions=[
  X('not-found', 'biller', 'The company is not in the list.', [('', '"Pay with their bank details instead."')], cont('uc-pay-01')),
  X('known', 'biller', 'They paid this company before.', [('Pick it under Recent.', 'Reference remembered.')], rj('pay')),
  X('bad-ref', 'ref', 'The reference fails the company\'s format check.', [('', '"That doesn\'t look like a Northern Water reference."')], retry),
  X('scan', 'ref', 'They would rather scan the bill.', [('Scan the code on the bill.', 'Company, reference and amount filled in.')], nxt),
  X('late', 'pay', 'Due today and the company only takes next-day payments.', [('', 'Warns it may arrive late.')], nxt),
  X('regular', 'pay', 'They want to pay it every month.', [('Tap Make this regular.', '')], cont('uc-pay-03'), mode='after')])

UC('uc-deposit-01', 'Deposit a cheque by photo', goal='g-move', personas=['omar', 'maya'],
 trigger='A cheque in the post.', outcome='The money is in the account without a trip to a branch.',
 steps=[
  ('start', 'Tap Deposit a cheque, pick the account, enter the amount.', 'The camera opens with a frame.'),
  ('front', 'Photograph the front.', 'Checked for focus and edges.'),
  ('back', 'Photograph the back.', 'Both photos shown for review.'),
  ('submit', 'Tap Deposit.', 'The cheque-imaging service reads amount, date, payee and account.'),
  ('accept', 'The bank accepts the deposit.', '"Received. £250 will be available on Thursday." Shown as held.'),
  ('clear', 'Two working days later the cheque clears.', 'The money is available; notification.')],
 extensions=[
  X('no-camera', 'start', 'Camera permission is denied.', [('', 'Explains why it is needed; button to open settings.')], retry),
  X('web', 'start', 'They are on the web.', [('', '"Use the phone app to deposit a cheque."')], fail('Not on web.')),
  X('over-limit', 'start', 'Above the photo-deposit limit (£1,000 a day).', [('', 'Told to post it or take it to a branch.')], fail('Not deposited here.')),
  X('blurry', ['front', 'back'], 'The photo is blurry, cropped or dark.', [('', '"Try again: hold steady, use a dark background."')], retry),
  X('mismatch', 'submit', 'The amount read does not match the amount typed.', [('', 'Shows both and asks which is right.'), ('Correct the amount.', '')], nxt),
  X('duplicate', 'submit', 'This cheque was already deposited.', [('', '"This cheque has already been paid in."')], fail('Refused.')),
  X('imaging-down', 'submit', 'The imaging service does not answer.', [('', '"We\'ve saved your photos and will submit them shortly."')], ok('Submitted later; notified.')),
  X('manual', 'submit', 'The service cannot read it; a person reviews it.', [('', '"We\'re reviewing your cheque", up to a day.')], nxt),
  X('rejected', 'accept', 'Rejected: unsigned, out of date, or made out to someone else.', [('', 'Notification with the reason and what to do.')], fail('Not deposited.')),
  X('spend-held', 'accept', 'They try to spend the held money.', [('', 'Available balance leaves it out; the payment is refused as "not enough money".')], nxt, mode='after'),
  X('bounced', 'clear', 'The cheque bounces.', [('', 'Hold removed, nothing credited; notification with the reason.')], fail('No money.'))])

UC('uc-cards-01', 'Freeze and unfreeze a card', goal='g-safe', personas=['maya', 'omar'],
 trigger='Cannot find the card; not sure it is lost.', outcome='Nobody can use the card while it is missing; it works again when found.',
 steps=[
  ('open', 'Open Cards, tap the card.', 'Card details with a Freeze switch.'),
  ('freeze', 'Turn Freeze on.', 'The card processor blocks new payments; the card shows Frozen.'),
  ('unfreeze', 'Later, having found the card, turn Freeze off.', 'The card works again at once.')],
 extensions=[
  X('bank-blocked', 'open', 'The bank blocked the card after a fraud alert.', [('', 'No switch: "Blocked for your protection", with a link to the alert.')], cont('uc-fraud-01')),
  X('gone', 'open', 'The card is expired or cancelled.', [('', 'No switch; replacement status shown.')], fail('Nothing to freeze.')),
  X('proc-down', 'freeze', 'The card processor does not answer.', [('', '"Couldn\'t freeze your card. Try again or call us." The switch flips back.')], fail('Not frozen.')),
  X('what', 'freeze', 'They ask what still works.', [('Tap "What does freezing do?".', 'Card, cash machine and online payments are blocked; direct debits and refunds are not; subscriptions are their choice.')], nxt, mode='after'),
  X('declined', 'unfreeze', 'A payment is tried while frozen.', [('', 'Declined; notification "Declined: your card is frozen."')], retry),
  X('still-frozen', 'unfreeze', 'They forget it is frozen.', [('', 'Reminder after 7 days: "Your card is still frozen."')], retry),
  X('never-found', 'unfreeze', 'They do not find the card.', [('Tap Lost or stolen.', '')], cont('uc-cards-02'))])

UC('uc-cards-02', 'Report a card lost and get a replacement', goal='g-safe', personas=['maya', 'omar'],
 trigger='The card is gone.', outcome='Old card dead, new card in hand.',
 steps=[
  ('report', 'Open the card, tap Lost or stolen, choose Lost.', 'Warns the card will be cancelled for good.'),
  ('confirm', 'Confirm.', 'Cancelled at the card processor; recent transactions shown to check.'),
  ('address', 'Confirm the delivery address.', 'New card ordered: 3 to 5 working days. A virtual card is ready now.'),
  ('arrive', 'The card arrives; activate it in the app with its last four digits.', 'New card active; PIN unchanged.')],
 extensions=[
  X('stolen', 'report', 'Stolen, not lost.', [('Choose Stolen.', 'Asks when they last had it; optional crime reference.')], nxt),
  X('back-out', 'confirm', 'They back out; maybe it will turn up.', [('Tap "Just freeze it".', '')], cont('uc-cards-01')),
  X('proc-down', 'confirm', 'The card processor does not answer.', [('', '"We couldn\'t cancel your card. Call us now", with the number.')], fail('Not cancelled in the app.')),
  X('not-mine', 'confirm', 'Some recent transactions are not theirs.', [('Mark them.', '')], cont('uc-cards-03'), mode='after'),
  X('found', 'confirm', 'They find the card after cancelling.', [('', 'Cannot be undone; told to destroy the old card.')], nxt, mode='after'),
  X('wrong-address', 'address', 'The address on file is out of date.', [('Change the address.', 'Needs confirming it is really them; the new address is used.')], retry),
  X('abroad', 'address', 'They are abroad.', [('Tap "I\'m away".', 'Courier to a temporary address, or emergency cash, via support.')], cont('uc-support-01')),
  X('wallet', 'address', 'They need to pay before the card arrives.', [('Add the virtual card to the phone wallet.', 'Works in shops and online at once.')], nxt, mode='after'),
  X('not-arrived', 'arrive', 'No card after 7 working days.', [('Tap "Card not arrived".', 'That card is cancelled and another sent.')], retry),
  X('bad-digits', 'arrive', 'The digits are wrong.', [('', 'Error; three tries.')], retry),
  X('subscriptions', 'arrive', 'Subscriptions used the old number.', [('', 'Most are updated by the card network; a list shows the ones to update by hand.')], ok('Knows what to update.'), mode='after')])

UC('uc-cards-03', 'Dispute a transaction', goal='g-safe', personas=['maya', 'omar'],
 trigger='Goods never came; charged twice; a charge they did not make.', outcome='Money back, or a clear reason why not.',
 steps=[
  ('pick', 'Open the transaction, tap Dispute.', 'Asks what went wrong: goods not received, charged twice, wrong amount, cancelled subscription, did not make it.'),
  ('reason', 'Choose "Goods not received" and answer the questions.', 'Asks for evidence.'),
  ('evidence', 'Attach the order confirmation, add a note, submit.', 'Dispute opened, with a reference; "about 10 days".'),
  ('review', 'The disputes team reviews it and raises a chargeback with the card processor.', 'Status "In review"; a temporary credit is applied.'),
  ('outcome', 'The bank decides for the customer.', 'Notification; the credit is permanent.')],
 extensions=[
  X('pending', 'pick', 'The transaction is still pending.', [('', 'Cannot dispute yet: wait for it to post, or freeze the card if it is fraud.')], fail('Not yet.')),
  X('too-old', 'pick', 'Older than 120 days.', [('', 'Dispute not offered; explains the time limit.')], fail('Too late.')),
  X('already', 'pick', 'Already disputed.', [('', 'Opens the existing dispute.')], ok('Sees its status.')),
  X('transfer', 'pick', 'It is a bank transfer, not a card payment (a scam).', [('', 'A different route: scam claim; recall is attempted.')], ok('Scam claim opened.')),
  X('fraud', 'reason', 'They choose "I didn\'t make this".', [('', 'The card is blocked; asks about other transactions; dispute opened without evidence.')], cont('uc-cards-02', 'Card replaced.', 'success')),
  X('merchant-first', 'reason', 'They have not contacted the merchant.', [('', 'Advised to try the merchant first; may continue anyway.')], nxt),
  X('more-info', 'review', 'The team needs more evidence.', [('', 'Notification asks for it; 10 days to answer.'), ('Upload it.', 'Back in review.')], nxt),
  X('no-reply', 'more-info.2', 'They do not answer in 10 days.', [('', 'Dispute closed; temporary credit taken back.')], fail('Closed.')),
  X('refunded', 'review', 'The merchant refunds meanwhile.', [('', 'Dispute closed; temporary credit taken back so they are not paid twice.')], ok('Refunded by merchant.')),
  X('withdraw', 'review', 'They recognise it after all.', [('Tap Withdraw dispute.', 'Closed; credit taken back.')], ok('Withdrawn.')),
  X('rejected', 'outcome', 'The merchant shows the charge is valid.', [('', 'Temporary credit taken back, with notice; the reasons; how to complain.')], fail('No refund.'))])

UC('uc-fraud-01', 'Answer a fraud alert', goal='g-safe', personas=['omar', 'maya'],
 trigger='The fraud engine thinks a payment is unusual.', outcome='A real payment goes through; a fraudulent one is stopped.',
 steps=[
  ('flag', 'The fraud engine flags a card payment and holds it.', 'The shop sees it waiting.'),
  ('alert', 'The bank asks "Was this you? £480 at ElectroMart, 14:02".', 'Push notification, and a banner in the app.'),
  ('open', 'Open the alert.', 'The payment details, with "Yes, it was me" and "No".'),
  ('yes', 'Tap "Yes, it was me".', 'Card released; the payment goes through, or "try it again".')],
 extensions=[
  X('transfer', 'flag', 'It is a bank transfer, not a card payment.', [('', 'In-app questions about what the payment is for.'), ('Answer them.', 'Released, or stopped with a call from the fraud team.')], ok('Decided.')),
  X('push-off', 'alert', 'Notifications are off.', [('', 'A text with no links: "Open your Harbour app".')], nxt),
  X('many', 'alert', 'Several payments are flagged at once.', [('', 'One alert listing them all; each is answered.')], nxt),
  X('real', 'open', 'They doubt the message is real.', [('Open the app directly.', 'The alert is in the app\'s inbox; "we never ask for codes".')], nxt),
  X('no-answer', 'open', 'No answer in 15 minutes.', [('', 'Payment declined; card restricted until they answer; a text and a call follow.')], fail('Declined.')),
  X('no', 'yes', 'They tap No.', [('Tap "No".', 'Payment declined; card blocked; recent transactions shown.'), ('Mark any others that are not theirs.', 'Disputes opened for them.')], cont('uc-cards-02', 'Card replaced.', 'success')),
  X('late', 'yes', 'They say yes after the shop gave up.', [('', '"Try the payment again": the next attempt is let through.')], ok('Can pay.')),
  X('yes-mistake', 'yes', 'They said yes by mistake, or a scammer coached them.', [('Tap Report a problem on the payment.', 'Card frozen; fraud team contacted.')], cont('uc-cards-03'), mode='after')])

UC('uc-joint-01', 'Approve a joint payment above the limit', goal='g-joint', personas=['maya', 'dev'],
 trigger='A big shared bill (a deposit on a flat).', outcome='Both owners agreed before a large payment left.',
 steps=[
  ('request', 'Maya sets up a payment from the joint account above the approval limit and confirms it.', '"Waiting for Dev to approve"; Dev is notified.'),
  ('see', 'Dev opens the request.', 'Who, to whom, amount, reference, when asked.'),
  ('approve', 'Dev taps Approve and confirms it is really him.', 'Approved.'),
  ('send', 'The bank sends the payment.', 'Both see "Sent"; both notified.')],
 extensions=[
  X('below', 'request', 'The amount is at or below the limit.', [('', 'Sent at once; Dev is notified.')], ok('Paid.')),
  X('scheduled', 'request', 'It is a scheduled payment.', [('', 'Approval is asked when it is set up, not on the day.')], nxt),
  X('no-answer', 'see', 'Dev does not answer.', [('', 'Reminder after a day; the request expires after 7 days; Maya is told.')], fail('Not paid.')),
  X('withdraw', 'see', 'Maya cancels while waiting.', [('Maya taps Cancel request.', 'Removed; Dev\'s notification says "withdrawn".')], fail('Not paid.')),
  X('decline', 'approve', 'Dev declines.', [('Tap Decline; optional reason.', 'Maya is told, with the reason.')], fail('Not paid.')),
  X('expired', 'approve', 'Dev opens an old notification after it expired.', [('', '"This request has expired."')], fail('Not paid.')),
  X('short-now', 'send', 'The balance has dropped by the time Dev approves.', [('', 'Not sent; both told.')], fail('Not paid.'))])

UC('uc-joint-02', 'Change the joint approval limit', goal='g-joint', personas=['maya', 'dev'],
 trigger='£500 is too low for the monthly bills.', outcome='Both agreed a new limit.',
 steps=[
  ('open', 'Maya opens the joint account\'s settings.', 'Both owners and the approval limit (£500).'),
  ('propose', 'Maya sets a higher limit.', '"Dev must agree"; Dev is notified.'),
  ('agree', 'Dev agrees.', 'The new limit applies; both notified.')],
 extensions=[
  X('remove-owner', 'open', 'One wants to remove the other, or close the account.', [('', 'Not in the app: both must agree, through support.')], cont('uc-support-01')),
  X('lower', 'propose', 'The new limit is lower.', [('', 'Applies at once; Dev is notified.')], ok('Lowered.')),
  X('max', 'propose', 'Above the bank\'s maximum.', [('', 'Error with the maximum.')], retry),
  X('both-sign', 'propose', 'The relationship is breaking down; one owner wants every payment to need both.', [('Turn on "Both must approve everything".', 'Applies at once; either can turn it on, both are needed to turn it off.')], ok('Account restricted.')),
  X('decline', 'agree', 'Dev declines.', [('Tap Decline.', 'Limit unchanged; Maya told.')], fail('Unchanged.')),
  X('no-answer', 'agree', 'Dev does not answer in 7 days.', [('', 'Request expires; Maya told.')], fail('Unchanged.')),
  X('pending', 'agree', 'A payment is waiting for approval when the limit rises.', [('', 'Waiting payments still need approval.')], ok('Limit changed.'), mode='after')])

UC('uc-joint-03', 'Add a second owner to an account', goal='g-joint', personas=['maya', 'dev'],
 trigger='Moving in together.', outcome='The account belongs to both.',
 steps=[
  ('invite', 'Maya opens account settings, taps Make joint, enters Dev\'s name, email and date of birth.', 'Explains joint ownership (both can spend, both are liable); invite sent.'),
  ('accept', 'Dev opens the invite and accepts.', 'The bank checks who Dev is.'),
  ('check', 'The identity check passes.', ''),
  ('done', 'The bank makes the account joint.', 'Both see the account; default approval limit £500; Dev can order a card.')],
 extensions=[
  X('already-joint', 'invite', 'The account already has two owners.', [('', 'Make joint is not offered.')], fail('Two owners at most.')),
  X('overdraft', 'invite', 'The account has an overdraft.', [('', 'Dev will need a credit check; says so before inviting.')], nxt),
  X('not-customer', 'accept', 'Dev is not a customer yet.', [('Dev installs the app and signs up.', 'ID photo and selfie.')], nxt),
  X('decline', 'accept', 'Dev declines.', [('Tap Decline.', 'Maya told.')], fail('Stays sole.')),
  X('no-answer', 'accept', 'Dev does not answer in 14 days.', [('', 'Invite expires; Maya told.')], fail('Stays sole.')),
  X('withdraw', 'accept', 'Maya withdraws the invite.', [('Maya taps Cancel invite.', 'Dev\'s invite says "withdrawn".')], fail('Stays sole.')),
  X('id-fail', 'check', 'The identity check fails.', [('', 'Dev is told to visit a branch; Maya is told only "not completed".')], fail('Stays sole.'))])

UC('uc-support-01', 'Chat with support', goal='g-help', personas=['omar', 'maya'],
 trigger='Something they cannot do or understand in the app.', outcome='Problem sorted, by the bot or a person.',
 steps=[
  ('open', 'Tap Help, then Chat.', 'The assistant (a bot) greets them and suggests topics.'),
  ('ask', 'Type the question.', 'The bot answers from help articles and their account.'),
  ('person', 'Ask for a person.', 'The bot sums up the chat and queues them: "About 4 minutes".'),
  ('join', 'An adviser joins.', '"You\'re chatting with Priya"; she has the history.'),
  ('resolve', 'The adviser sorts it out.', 'Summary message; chat closed; asked to rate it.')],
 extensions=[
  X('signed-out', 'open', 'They cannot sign in at all.', [('Tap Help on the sign-in screen.', 'Bot and general help only; an adviser asks identity questions first.')], nxt),
  X('bot-enough', 'ask', 'The bot\'s answer is enough.', [('Tap "That helped".', '')], ok('Sorted by the bot.'), mode='after'),
  X('bot-wrong', 'ask', 'The bot misunderstands.', [('Rephrase.', 'After two misses the bot offers a person.')], rj('person'), mode='after'),
  X('bot-action', 'ask', 'The question is something the app can do (freeze a card).', [('', 'The bot links to the screen.')], cont('uc-cards-01'), mode='after'),
  X('urgent', 'ask', 'They mention fraud, a scam or a lost card.', [('', 'Skips the queue to the fraud line; shows a Freeze card button.')], rj('join')),
  X('sensitive', 'ask', 'They type a full card number or password.', [('', 'Masked before sending; "never share this".')], retry),
  X('closed', 'person', 'Out of hours: no advisers.', [('', '"We\'re back at 8am." Leave a message; the answer comes as a notification.')], ok('Answered later.')),
  X('leaves', 'join', 'The wait is long and they leave the chat.', [('Close the app.', 'Place kept; push when the adviser joins; after 10 minutes unanswered it becomes a message thread.')], nxt),
  X('verify', 'resolve', 'The adviser must change something on the account.', [('Confirm it is really them, in the app.', '', SCA)], retry),
  X('transfer', 'resolve', 'A specialist is needed (disputes, bereavement).', [('', 'Handed over with notes; a new adviser or a call back.')], retry),
  X('drop', 'join..resolve', 'The connection drops mid-chat.', [('Reopen the chat.', 'History is there; the adviser stays for 5 minutes.')], rj('resolve')),
  X('complaint', 'resolve', 'They are unhappy with the answer.', [('Say so.', 'Formal complaint logged, with a reference.')], ok('Complaint open.'), mode='after')])

# product-wide: things that can happen at any step
P('extensions', [
 X('session-expired', '*', 'Left idle for five minutes.', [('', 'Hidden behind the sign-in screen; after signing in they are back where they were; an unsent payment is not sent.')], {'rejoin': 'resume'}),
 X('offline', '*', 'There is no connection.', [('', 'Banner "No connection"; last known balances greyed with their time; money actions disabled.')], {'rejoin': 'resume'})])
