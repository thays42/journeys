# Street-parking payment app. One source; build.py strips fields by layer.
def project(N):
    p = {'project': {'name': 'Street parking'},
         'personas': {'driver': {'label': 'Dana', 'description': 'Driver who has just parked on a paid street'},
                      'officer': {'label': 'Omar', 'description': 'Enforcement officer walking the street for the city'}},
         'goals': {'legal': {'title': 'Park without a ticket and pay only for the time I use', 'personas': ['driver']},
                   'enforce': {'title': 'Know at once whether a parked car has paid', 'personas': ['officer']}}}
    if N >= 1:
        p['surfaces'] = {'app': {'label': 'Phone app'}, 'sms': {'label': 'Text messages'}, 'handheld': {'label': "Officer's handheld (city's)"}}
        st = lambda **kw: kw
        sc = {
         'Zone map': {'surface': 'app', 'states': {'nearby': st(label='Zones nearby', default=True), 'no-location': st(label='No position, type the zone number'),
                      'not-found': st(label='Zone number not found'), 'offline': st(label='No connection, shows the text number')}},
         'Session setup': {'surface': 'app', 'states': {'ready': st(label='Zone, vehicle, duration, price', default=True), 'free-now': st(label='Free right now'),
                      'no-parking': st(label='No parking right now'), 'no-vehicle': st(label='No vehicle saved'), 'over-max': st(label='Capped at the maximum stay'),
                      'until-free': st(label='Pay only until parking turns free')}},
         'Add vehicle': {'surface': 'app'},
         'Pay sheet': {'surface': 'app', 'kind': 'confirm', 'states': {'review': st(label='Price and method', default=True), 'no-method': st(label='No payment method'),
                      'declined': st(label='Declined'), 'checking': st(label='Checking the payment')}},
         'Add card': {'surface': 'app'},
         'Bank check': {'surface': 'app', 'external': True},
         'Session': {'surface': 'app', 'states': {'running': st(label='Countdown', default=True), 'syncing': st(label='Not yet confirmed by the city'),
                      'at-max': st(label='At the maximum stay, Extend off'), 'expired': st(label='Expired'), 'ended': st(label='Ended early')}},
         'Extend sheet': {'surface': 'app', 'states': {'pick': st(label='Pick extra time', default=True), 'capped': st(label='Only the time left to the maximum')}},
         'End sheet': {'surface': 'app', 'kind': 'confirm', 'states': {'refund': st(label='Unused time and refund', default=True), 'no-refund': st(label='No refund in this city'),
                      'too-small': st(label='Too little left to refund')}},
         'Receipt': {'surface': 'app', 'states': {'paid': st(label='Paid', default=True), 'refund-pending': st(label='Refund pending')}},
         'Notification': {'surface': 'app'},
         **({'Sign in': {'surface': 'app', 'kind': 'sign-in'}} if N >= 4 else {}),
         'Text thread': {'surface': 'sms'},
         'Handheld': {'surface': 'handheld', 'external': True},
        }
        if N >= 3:
            sc['Session setup']['states']['free-now']['when'] = 'object:zone:free'
            sc['Session setup']['states']['no-parking']['when'] = 'object:zone:no-parking'
            sc['Session']['states']['expired']['when'] = 'object:session:expired'
            sc['Session']['states']['ended']['when'] = 'object:session:ended'
            sc['Pay sheet']['states']['declined']['when'] = 'object:payment:declined'
        if N >= 4:
            sc['Zone map']['states']['offline']['when'] = 'condition:offline'
            sc['Zone map']['states']['no-location']['when'] = 'condition:location-off'
            sc['End sheet']['states']['no-refund']['when'] = 'condition:refunds=none'
        p['screens'] = sc
    if N >= 2:
        p['actors'] = {'payments': {'label': 'Payment provider', 'kind': 'external'},
                       'city': {'label': "City's parking system (zone rules, enforcement)", 'kind': 'external'},
                       'push': {'label': 'Push service', 'kind': 'external'},
                       'carrier': {'label': 'Mobile carrier (texts and phone-bill charges)', 'kind': 'external'},
                       'clock': {'label': 'Clock', 'kind': 'timer'}}
    if N >= 3:
        p['objects'] = {
         'session': {'label': 'Parking session', 'description': 'Paid time for one plate in one zone',
                     'states': {'running': {}, 'expired': {'final': True}, 'ended': {'final': True}},
                     'transitions': [{'from': 'none', 'to': 'running'}, {'from': 'running', 'to': 'running'},
                                     {'from': 'running', 'to': 'expired', 'cause': 'timer'}, {'from': 'running', 'to': 'ended'}]},
         'payment': {'label': 'Payment', 'states': {'charged': {}, 'declined': {'final': True}, 'refunded': {'final': True}, 'disputed': {'final': True}},
                     'transitions': [{'from': 'none', 'to': 'charged'}, {'from': 'none', 'to': 'declined'},
                                     {'from': 'charged', 'to': 'refunded'}, {'from': 'charged', 'to': 'disputed', 'cause': 'external'}]},
         'zone': {'label': 'Zone', 'description': 'A stretch of street with one rule set; the rule in force changes with the time of day', 'mode': True,
                  'states': {'paid': {}, 'free': {}, 'no-parking': {}},
                  'transitions': [{'from': 'paid', 'to': 'free', 'cause': 'timer'}, {'from': 'free', 'to': 'paid', 'cause': 'timer'},
                                  {'from': 'paid', 'to': 'no-parking', 'cause': 'timer'}, {'from': 'no-parking', 'to': 'paid', 'cause': 'timer'}]}}
    if N >= 4:
        p['conditions'] = {
         'offline': {'label': 'No mobile data', 'surfaces': ['app']},
         'signed-out': {'label': 'Signed out or session expired', 'surfaces': ['app']},
         'notifications-off': {'label': 'Notifications denied', 'concerns': ['actor:push']},
         'location-off': {'label': 'Location denied or unavailable', 'concerns': ['screen:Zone map']},
         'first-run': {'label': 'First run: no vehicle, no card', 'concerns': ['screen:Session setup', 'screen:Pay sheet']},
         'other-device': {'label': 'Someone else changes the session from another phone', 'concerns': ['object:session']},
         'refunds': {'label': "City's refund policy", 'values': ['prorated', 'none'], 'concerns': ['screen:End sheet']}}
        p['rules'] = RULES; p['decisions'] = PDEC
        if PWX: p['extensions'] = [e for e in PWX]
    return p
RULES = {
 'r-offline': {'text': 'Without a connection the app shows the last known countdown and the number to text; nothing is started, extended or ended in the app until it is back.', 'decides': 'condition:offline'},
 'r-dispute': {'text': 'A charge the driver disputes with their bank goes to support, outside the app; the session it paid for is not touched.', 'decides': 'object:payment:disputed'},
 'r-closed': {'text': 'Time is never sold past the start of a no-parking period, so a running session never sits in a no-parking zone.', 'decides': 'object:zone:no-parking', 'appliesTo': {'useCases': ['uc-park-02', 'uc-enforce-01']}},
 'r-handheld': {'text': "The handheld is the city's; what the officer does or leaves undone on it is outside the product.", 'decides': ['backout@*', 'silent:officer@*'], 'appliesTo': {'useCases': ['uc-enforce-01']}}}
PDEC = {}
PWX = [{'id': 'signed-out', 'at': '*', 'when': 'The app has signed them out.', 'on': 'condition:signed-out', 'appliesTo': {'surfaces': ['app']},
        'steps': [{'id': 'so1', 'actor': 'driver', 'action': 'Sign in again.', 'response': 'They are back where they were; running sessions kept counting.', 'screen': 'Sign in'}],
        'end': {'rejoin': 'resume'}}]

A, SMS, HH = 'app', 'sms', 'handheld'
UCS.append({'id': 'uc-pay-01', 'title': 'Pay for parking time', 'level': 'subfunction', 'personas': ['driver'],
 'outcome': 'The price is charged once and a receipt is kept.',
 'start': {'objects': {'payment': 'none'}},
 'steps': [
  S('review', 'Check the price and the payment method, tap Pay.', 'The payment is sent.', actor='driver', screen='Pay sheet'),
  S('charge', 'Charge the saved card or wallet.', 'Payment confirmed; the receipt is kept.', actor='system', viewer='driver', uses=['payments'], screen='Pay sheet',
    transitions=[T('payment', 'none', 'charged')])],
 'extensions': [
  X('no-method', 'review', 'No card or wallet is saved.', [
    S('nm1', 'Tap Add a card.', 'The card form opens.', screen='Pay sheet', screenState='no-method', ends={'screen': 'Add card'}),
    S('nm2', 'Enter the card.', 'The card is saved and selected.', screen='Add card', inputs=['card'], uses=['payments'], ends={'screen': 'Pay sheet'})], retry, on='condition:first-run'),
  X('other-method', 'review', 'They want to pay with the wallet, not the card.', [
    S('om1', 'Tap the method, pick the wallet.', 'The wallet is selected.', screen='Pay sheet')], retry),
  X('cancel', 'review', 'They change their mind and close the sheet.', [
    S('ca1', 'Close the sheet.', 'Nothing is charged.', screen='Pay sheet')], fail('Not paid.')),
  X('declined', 'charge', 'The card is declined.', [
    S('de1', 'Refuse the charge.', '"Card declined. Try another method."', actor='system', screen='Pay sheet', ends={'screen': 'Pay sheet', 'screenState': 'declined'},
      transitions=[T('payment', 'none', 'declined')])], {'rejoin': 'review'}),
  X('slow', 'charge', "The payment provider doesn't answer in time.", [
    S('sl1', 'Keep asking for a minute, then give up.', '"We could not confirm the payment. You have not been charged."', actor='system', screen='Pay sheet', screenState='checking')],
    fail('Not paid; a charge that lands later is refunded.')),
  X('bank-check', 'charge', 'The bank asks the driver to confirm the payment.', [
    S('bc1', "Confirm in the bank's page.", 'The bank approves.', actor='driver', screen='Bank check', ends={'screen': 'Pay sheet'})], retry),
 ]})

UCS.append({'id': 'uc-park-01', 'title': 'Start a parking session', 'goal': 'legal',
 'trigger': 'Dana has just parked on a paid street.',
 'outcome': "A session is running with a countdown, and the city's system knows the plate has paid.",
 'start': {'objects': {'session': 'none', 'zone': 'paid'}},
 'steps': [
  S('open', 'Open the app.', 'The map shows the zones nearby, the nearest one marked.', actor='driver', screen='Zone map'),
  S('zone', 'Pick the zone: tap it on the map or type the number on the sign.', "The zone's rate, hours and maximum stay are shown.",
    screen='Zone map', inputs=['zone-number'], objects=['zone'], ends={'screen': 'Session setup'}),
  S('vehicle', 'Pick the vehicle.', 'Its plate is shown.', screen='Session setup'),
  S('duration', 'Pick how long.', 'The price and the end time are shown.', screen='Session setup', ends={'screen': 'Pay sheet'}),
  {'id': 'pay', 'action': 'Pay.', 'include': 'uc-pay-01'},
  S('started', "Start the session and tell the city's system.", 'The countdown starts.', actor='system', viewer='driver', uses=['city'], screen='Session',
    transitions=[T('session', 'none', 'running')])],
 'extensions': [
  X('no-location', 'open', "The phone can't tell where it is.", [
    S('nl1', 'Open the app.', 'The map shows the whole city and a field for the zone number.', screen='Zone map', screenState='no-location')], nxt, on='condition:location-off'),
  X('no-signal', 'open', 'There is no mobile data.', [
    S('ns1', 'Open the app.', '"No connection. Text zone, plate and minutes to 12345."', screen='Zone map', screenState='offline')],
    {'continues': 'uc-park-04'}, on='condition:offline'),
  X('not-found', 'zone', "The zone number they typed doesn't exist.", [
    S('nf1', 'Type the number.', '"No zone 4012. Check the sign."', screen='Zone map', ends={'screen': 'Zone map', 'screenState': 'not-found'})], retry),
  X('free-now', 'zone', 'Parking in the zone is free right now (after 8pm).', [
    S('fn1', 'Pick the zone.', '"Free until 8:00 tomorrow. Nothing to pay."', screen='Zone map', ends={'screen': 'Session setup', 'screenState': 'free-now'})],
    ok('Nothing to pay.'), start={'objects': {'zone': 'free'}}),
  X('no-parking', 'zone', "Parking isn't allowed there right now (street cleaning, market day).", [
    S('np1', 'Pick the zone.', '"No parking here until 14:00."', screen='Zone map', ends={'screen': 'Session setup', 'screenState': 'no-parking'})],
    fail('No session; they must move the car.'), start={'objects': {'zone': 'no-parking'}}),
  X('no-vehicle', 'vehicle', 'No vehicle is saved yet.', [
    S('nv1', 'Tap Add a vehicle.', 'The plate form opens.', screen='Session setup', screenState='no-vehicle', ends={'screen': 'Add vehicle'}),
    S('nv2', 'Type the plate.', 'The vehicle is saved and picked.', screen='Add vehicle', inputs=['plate'], ends={'screen': 'Session setup'})], nxt, on='condition:first-run'),
  X('other-car', 'vehicle', "They are in a car that isn't saved (a rental).", [
    S('oc1', 'Tap Add a vehicle, type the plate.', 'The vehicle is saved and picked.', screen='Add vehicle', inputs=['plate'], ends={'screen': 'Session setup'})], nxt),
  X('already', 'vehicle', 'That plate already has a running session.', [
    S('al1', 'Pick the vehicle.', 'The running session is shown, with Extend.', screen='Session setup', ends={'screen': 'Session'})],
    {'continues': 'uc-park-02'}, start={'objects': {'session': 'running'}}),
  X('over-max', 'duration', "They want longer than the zone's maximum stay.", [
    S('ov1', 'Pick how long.', 'The time stops at 2 hours: "Maximum stay here".', screen='Session setup', screenState='over-max', ends={'screen': 'Pay sheet'})], nxt),
  X('into-free', 'duration', 'The time they pick runs past 8pm, when parking turns free.', [
    S('if1', 'Pick how long.', 'The price covers the time until 8pm only; the session is good until morning.', screen='Session setup', screenState='until-free', ends={'screen': 'Pay sheet'})], nxt),
  X('into-no-parking', 'duration', 'The time they pick runs into hours when parking is not allowed (street cleaning at 14:00).', [
    S('ip1', 'Pick how long.', 'The time stops at 14:00: "No parking here from 14:00. Move the car by then."', screen='Session setup', screenState='over-max', ends={'screen': 'Pay sheet'})], nxt, L=3),
  X('city-down', 'started', "The city's system doesn't confirm the session.", [
    S('cd1', 'Start the session and keep trying the city.', 'The countdown runs, marked "Confirming with the city".', actor='system', uses=['city'], screen='Session', screenState='syncing',
      transitions=[T('session', 'none', 'running')])], ok('The session counts from the payment time.')),
  X('wrong', 'started', 'They notice they picked the wrong zone or plate.', [
    S('wr1', 'Tap End parking.', 'The end sheet opens.', actor='driver', screen='Session', ends={'screen': 'End sheet'})],
    {'continues': 'uc-park-03'}, mode='after'),
 ]})

UCS.append({'id': 'uc-park-02', 'title': 'Extend a session', 'goal': 'legal',
 'trigger': 'Lunch runs long and the parking is about to end.',
 'outcome': "The session ends later; the city's system knows.",
 'start': {'objects': {'session': 'running', 'zone': 'paid'}},
 'steps': [
  S('warn', 'Ten minutes before the end, send a warning.', '"Your parking ends in 10 minutes."', actor='clock', viewer='driver', uses=['push'], screen='Notification', objects=['session']),
  S('open', 'Tap the warning.', 'The session opens with its countdown and Extend.', actor='driver', screen='Notification', ends={'screen': 'Session'}),
  S('more', 'Tap Extend, pick the extra time.', 'The new end time and the price are shown.', screen='Session', ends={'screen': 'Extend sheet'}),
  {'id': 'pay', 'action': 'Pay.', 'include': 'uc-pay-01'},
  S('extended', "Move the end time and tell the city's system.", 'The countdown shows the new time.', actor='system', viewer='driver', uses=['city'], screen='Session',
    transitions=[T('session', 'running', 'running')])],
 'extensions': [
  X('notif-off', 'warn', 'Notifications are turned off for the app.', [
    S('no1', 'Ten minutes before the end, try to warn.', 'Nothing reaches the driver; the countdown turns amber only inside the app.', actor='clock', screen='Session')],
    fail('No warning; they have to remember.'), on='condition:notifications-off'),
  X('early', 'warn', 'They want to extend before any warning (the meeting runs long).', [
    S('ea1', 'Open the app.', 'The running session is shown.', actor='driver', screen='Session')], {'rejoin': 'more'}),
  X('ignored', 'open', "They don't see the warning, or ignore it.", [
    S('ig1', 'At the end time, end the session and say so.', '"Your parking ended at 14:35."', actor='clock', viewer='driver', uses=['push'], screen='Notification',
      transitions=[T('session', 'running', 'expired')])], fail('The session expired; the car is unpaid.'), answers=[(3, 'silent:driver@open')]),
  X('too-late', 'open', 'They open the app after the session has run out.', [
    S('tl1', 'Tap the warning.', 'The session shows as expired, with Start a new one.', screen='Notification', ends={'screen': 'Session', 'screenState': 'expired'})],
    {'continues': 'uc-park-01'}, start={'objects': {'session': 'expired'}}),
  X('at-max', 'more', "The session is already at the zone's maximum stay.", [
    S('am1', 'Look for Extend.', 'Extend is off: "Maximum 2 hours here. Move the car."', screen='Session', screenState='at-max')], fail('Not extended.')),
  X('capped', 'more', 'They ask for more than is left to the maximum stay.', [
    S('cp1', 'Tap Extend.', 'Only the minutes left to the maximum are offered.', screen='Session', ends={'screen': 'Extend sheet', 'screenState': 'capped'})], nxt),
  X('into-free', 'more', 'The extra time would run past 8pm, when parking turns free.', [
    S('xf1', 'Tap Extend, pick the extra time.', 'They pay only until 8pm.', screen='Session', ends={'screen': 'Extend sheet'})], nxt),
  X('pay-fails', 'pay', 'The payment fails or they give up on it.', [
    S('pf1', 'Close the pay sheet.', 'The session keeps its old end time.', screen='Session')], fail('Not extended.')),
  X('city-down', 'extended', "The city's system doesn't confirm the new end time.", [
    S('xc1', 'Move the end time and keep trying the city.', 'The countdown shows the new time, marked "Confirming with the city".', actor='system', uses=['city'], screen='Session', screenState='syncing',
      transitions=[T('session', 'running', 'running')])], ok('Extended from the payment time.'),L=2, answers=[(3, 'external:city@extended')]),
  X('no-warn', 'warn', 'The session ends at the moment parking turns free anyway.', [
    S('nw1', 'Send no warning.', 'Nothing is sent; the session just ends at 8pm.', actor='clock', screen='Session')], ok('Nothing to extend.'), L=3, answers=[(3, 'object:zone:free')]),
  X('elsewhere', 'more', 'Someone else on the account has just extended the same session from another phone.', [
    S('el1', 'Tap Extend.', 'The session shows the new end time first: "Extended by Kim until 15:05".', screen='Session')], ok('Already extended; no second payment.'), L=4, on='condition:other-device'),
 ]})

UCS.append({'id': 'uc-park-03', 'title': 'End a session early', 'goal': 'legal',
 'trigger': 'Dana is back at the car sooner than planned.',
 'outcome': 'The session is ended; where the city allows, the unused time is refunded.',
 'start': {'objects': {'session': 'running', 'payment': 'charged'}},
 'steps': [
  S('open', 'Open the app.', 'The running session is shown.', actor='driver', screen='Session', objects=['session']),
  S('end', 'Tap End parking.', 'The unused time and the refund are shown.', screen='Session', ends={'screen': 'End sheet'}),
  S('confirm', 'Confirm.', "The session ends; the city's system is told.", screen='End sheet', uses=['city'], ends={'screen': 'Session', 'screenState': 'ended'},
    transitions=[T('session', 'running', 'ended')]),
  S('refund', 'Refund the unused time.', 'The receipt shows the refund.', actor='system', viewer='driver', uses=['payments'], screen='Receipt',
    transitions=[T('payment', 'charged', 'refunded')])],
 'extensions': [
  X('expired', 'open', 'The session has already run out.', [
    S('ex1', 'Open the app.', 'The session shows as expired; there is nothing to end.', screen='Session', screenState='expired')],
    ok('Nothing to end.'), start={'objects': {'session': 'expired'}}),
  X('no-refund', 'end', "The city doesn't refund unused time.", [
    S('nr1', 'Tap End parking.', '"No refund in this city. End anyway?"', screen='Session', ends={'screen': 'End sheet', 'screenState': 'no-refund'}),
    S('nr2', 'Confirm.', 'The session ends.', screen='End sheet', screenState='no-refund', uses=['city'], ends={'screen': 'Session', 'screenState': 'ended'},
      transitions=[T('session', 'running', 'ended')])], ok('Ended; no refund.'), start={'conditions': {'refunds': 'none'}}),
  X('too-small', 'end', 'The unused time is worth less than the smallest refund.', [
    S('ts1', 'Tap End parking.', '"Too little time left to refund."', screen='Session', ends={'screen': 'End sheet', 'screenState': 'too-small'}),
    S('ts2', 'Confirm.', 'The session ends.', screen='End sheet', screenState='too-small', uses=['city'], ends={'screen': 'Session', 'screenState': 'ended'},
      transitions=[T('session', 'running', 'ended')])], ok('Ended; no refund.')),
  X('keep', 'confirm', 'They decide to keep the session.', [
    S('ke1', 'Tap Cancel.', 'The session keeps running.', screen='End sheet', ends={'screen': 'Session'})], ok('Still parked.')),
  X('refund-fails', 'refund', "The refund can't be sent.", [
    S('rf1', 'Try the refund again later.', 'The receipt says "Refund pending".', actor='system', uses=['payments'], screen='Receipt', screenState='refund-pending')],
    fail('Ended; the refund is still owed.')),
 ]})

UCS.append({'id': 'uc-park-04', 'title': 'Start a session by text message', 'goal': 'legal',
 'trigger': 'Dana has no app (or no data); the sign says "Text zone, plate and minutes to 12345".',
 'outcome': 'A session is running, charged to the phone bill, and a text confirms it.',
 'start': {'objects': {'session': 'none', 'zone': 'paid', 'payment': 'none'}},
 'steps': [
  S('send', 'Text "4021 ABC123 60" to the number on the sign.', 'The text is read: zone, plate, minutes.', actor='driver', surface=SMS, screen='Text thread',
    inputs=['zone', 'plate', 'minutes'], uses=['carrier'], objects=['zone']),
  S('charge', 'Charge the price to the phone bill.', 'The carrier accepts the charge.', actor='system', viewer='driver', uses=['carrier'], screen='Text thread',
    transitions=[T('payment', 'none', 'charged')]),
  S('reply', "Start the session, tell the city's system, and answer.", '"Parking in zone 4021 for ABC123 until 14:35. Cost 2.40. Text MORE 30 to extend, STOP to end."',
    actor='system', uses=['carrier', 'city'], screen='Text thread', transitions=[T('session', 'none', 'running')]),
  S('warn', 'Ten minutes before the end, send a warning text.', '"Parking for ABC123 ends at 14:35. Text MORE 30 to extend."', actor='clock', viewer='driver', uses=['carrier'], screen='Text thread')],
 'extensions': [
  X('bad-format', 'send', "The text can't be read (no plate, a typo).", [
    S('bf1', 'Answer with the format.', '"Sorry, we could not read that. Text: zone plate minutes, like 4021 ABC123 60."', actor='system', screen='Text thread')], retry),
  X('unknown-zone', 'send', "The zone number doesn't exist.", [
    S('uz1', 'Answer.', '"There is no zone 4012. Check the sign."', actor='system', screen='Text thread')], retry),
  X('no-minutes', 'send', 'They leave out the minutes.', [
    S('nm1', 'Take one hour.', 'The session is priced for 60 minutes.', actor='system', screen='Text thread')], nxt, mode='alter'),
  X('over-max', 'send', 'They ask for more minutes than the zone allows.', [
    S('om1', 'Cut the time to the maximum stay.', 'The session is priced for 2 hours; the answer will say so.', actor='system', screen='Text thread')], nxt, mode='alter'),
  X('free', 'send', 'Parking is free right now.', [
    S('fr1', 'Answer.', '"Parking in zone 4021 is free until 8:00. You were not charged."', actor='system', screen='Text thread')],
    ok('Nothing to pay.'), start={'objects': {'zone': 'free'}}),
  X('no-parking', 'send', 'Parking is not allowed there right now.', [
    S('zp1', 'Answer.', '"No parking in zone 4021 until 14:00. You were not charged."', actor='system', screen='Text thread')],
    fail('No session.'), start={'objects': {'zone': 'no-parking'}}, L=3),
  X('already', 'send', 'That plate already has a running session.', [
    S('ar1', 'Answer.', '"ABC123 is already paid until 14:35. Text MORE 30 to extend."', actor='system', screen='Text thread')],
    ok('Already paid.'), start={'objects': {'session': 'running'}}),
  X('no-billing', 'charge', 'The carrier refuses the charge (no credit, paid texts blocked).', [
    S('nb1', 'Answer.', '"We could not charge your phone bill. No parking was started."', actor='system', screen='Text thread',
      transitions=[T('payment', 'none', 'declined')])], fail('No session.'), answers=[(3, 'external:carrier@charge')]),
  X('no-answer', 'reply', "The confirmation text doesn't arrive.", [
    S('na1', 'Send the same text again.', '"ABC123 is already paid until 14:35."', actor='driver', screen='Text thread')], ok('Paid once.'), mode='after'),
  X('more', 'warn', 'They text MORE 30.', [
    S('mo1', 'Text MORE 30.', '"Extended until 15:05. Cost 1.20."', actor='driver', screen='Text thread', inputs=['minutes'],
      transitions=[T('session', 'running', 'running')])], ok('Extended.'), mode='after'),
  X('stop', 'warn', 'They text STOP when they leave.', [
    S('sp1', 'Text STOP.', '"Parking ended at 13:50." Unused time is refunded where the city allows.', actor='driver', screen='Text thread',
      transitions=[T('session', 'running', 'ended')])], ok('Ended.')),
 ]})

UCS.append({'id': 'uc-enforce-01', 'title': 'Check whether a parked car has paid', 'goal': 'enforce', 'personas': ['officer'],
 'trigger': 'Omar walks the street and comes to a parked car.',
 'outcome': 'Omar knows whether the car has paid, and tickets only those that have not.',
 'start': {'objects': {'session': 'running', 'zone': 'paid'}},
 'steps': [
  S('scan', 'Scan or type the plate on the handheld.', "The city's system looks the plate up.", actor='officer', surface=HH, screen='Handheld', inputs=['plate']),
  S('lookup', 'Ask the parking service for sessions on that plate.', 'The question reaches the service.', actor='city', viewer='officer', screen='Handheld'),
  S('result', 'Answer with the running session.', 'The handheld shows "Paid until 14:35, zone 4021".', actor='system', screen='Handheld', objects=['session']),
  S('next', 'Move on to the next car.', None, actor='officer', screen='Handheld')],
 'extensions': [
  X('free', 'scan', 'Parking in the zone is free right now.', [
    S('fz1', 'Scan the plate.', 'The handheld shows "No payment needed now".', screen='Handheld')], ok('No ticket.'), start={'objects': {'zone': 'free'}}),
  X('down', 'lookup', "The parking service doesn't answer.", [
    S('dn1', 'Wait, then give up.', 'The handheld shows "Cannot verify".', actor='city', screen='Handheld')], fail('Not verified; no ticket.')),
  X('unpaid', 'result', 'There is no running session for the plate (never paid, or ended early).', [
    S('up1', 'Answer that nothing is running.', 'The handheld shows "Not paid".', actor='system', screen='Handheld'),
    S('up2', 'Write a ticket.', None, actor='officer', screen='Handheld')], ok('Ticket issued.'), start={'objects': {'session': 'none'}}, answers=[(3, 'object:session:ended')]),
  X('grace', 'result', 'The session ran out a few minutes ago.', [
    S('gr1', 'Answer with the expired session.', 'The handheld shows "Expired 3 minutes ago"; inside the grace time there is no ticket.', actor='system', screen='Handheld')],
    ok('No ticket yet.'), start={'objects': {'session': 'expired'}}),
  X('other-zone', 'result', 'The plate has a session, but for another zone.', [
    S('oz1', 'Answer with that session.', 'The handheld shows "Paid in zone 4012, not here".', actor='system', screen='Handheld'),
    S('oz2', 'Write a ticket.', None, actor='officer', screen='Handheld')], ok('Ticket issued.')),
  X('just-paid', 'result', 'The driver pays while Omar is writing the ticket.', [
    S('jp1', 'Check the plate again before printing.', 'The handheld shows "Paid since 14:02"; the ticket is dropped.', actor='officer', screen='Handheld')],
    ok('No ticket.'), start={'objects': {'session': 'none'}}),
  X('typo', 'result', 'The driver mistyped one character of the plate.', [
    S('ty1', 'Answer that nothing is running.', 'The handheld shows "Not paid"; a ticket is written.', actor='system', screen='Handheld')],
    fail('Ticketed despite paying; the driver appeals with the receipt.')),
 ]})

def na(r): return {'decision': 'not-applicable', 'reason': r, 'by': 'owner'}
def els(u): return {'decision': 'elsewhere', 'useCase': u, 'by': 'owner'}
DEC = {
 'uc-enforce-01': {'input:plate@scan': na("Typed on the city's handheld; a wrong plate reads as Not paid, the same as 'typo'."),
                   'object:session:running': na('Extending changes the end time only; the answer is still Paid.')},
 'uc-park-01': {'after:session:ended': els('uc-park-03'), 'object:session:ended': els('uc-park-03'), 'object:session:expired': els('uc-park-02'),
                'condition:other-device': na("A session someone else started for the plate is the 'already' branch.")},
 'uc-park-02': {'object:session:ended': na('No warning is sent for a session that was ended early.'), 'object:session:none': na('No session, no warning.')},
 'uc-park-03': {'object:session:running': na('Extending first does not change how ending works.'), 'object:session:none': na('End parking is only offered on a running session.'),
                'object:payment:none': {'decision': 'open', 'reason': 'A session paid on the phone bill has no card payment: how is unused time given back?', 'by': 'owner'},
                'object:payment:refunded': na('A payment is refunded only by ending the session, which is this path.'),
                'condition:other-device': na('Ending a session that is already ended shows it as ended; nothing happens twice.')},
 'uc-park-04': {'object:session:expired': na('Running out is the normal end; the warning text comes first.'), 'condition:other-device': na("Covered by 'already'."),
                'after:payment:refunded': na("Only by STOP, the 'stop' branch.")},
 'uc-pay-01': {'after:payment:refunded': els('uc-park-03')}}
for u in UCS:
    if u['id'] in DEC: u['decisions'] = DEC[u['id']]
