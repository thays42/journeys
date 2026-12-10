# ---------------- L0 content (prose only). Later layers add fields below.
UCS.append({'id': 'uc-habits-01', 'title': 'Create a habit',
 'trigger': 'I want to start doing something regularly.',
 'outcome': 'The habit is on Today and on the widget, with a reminder set.',
 'steps': [
  S('open', 'Tap New habit on Today.', 'The new-habit form opens.'),
  S('name', 'Type a name.', 'The name shows in the preview row.'),
  S('schedule', 'Pick how often: every day.', 'Every day is selected.'),
  S('remind', 'Set a reminder time.', 'The time shows under the schedule.'),
  S('save', 'Tap Save.', 'The habit shows on Today with a streak of 0.'),
 ],
 'extensions': [
  X('weekdays', 'schedule', 'The habit is for some days of the week.', [S('w1', 'Pick Certain days, tap Mon, Wed, Fri.', 'Those days are selected.')], nxt),
  X('n-per-week', 'schedule', 'The habit is N times a week, any days.', [S('n1', 'Pick Times a week, set 3.', '3 times a week is selected.')], nxt),
  X('no-name', 'save', 'The name is empty.', [S('nn1', 'Tap Save.', 'Save is greyed out; the name field is marked.')], retry),
  X('no-reminder', 'remind', 'I do not want a reminder.', [S('nr1', 'Leave the reminder off.', 'No time is shown.')], nxt),
  X('notif-off', 'remind', 'Notifications are turned off for the app.', [S('no1', 'Set a reminder time.', 'A note says notifications are off, with a button to turn them on.'), S('no2', 'Tap Turn on, allow notifications.', 'The time is kept.')], nxt),
  X('not-today', 'save', 'The schedule does not include today.', [S('nt1', 'Tap Save.', 'The habit is saved; Today says it starts on Monday.')], ok('Created, not due today.')),
  X('same-name', 'save', 'A habit with that name already exists.', [S('sn1', 'Tap Save.', 'A note says there is already a habit with this name; I can save anyway or rename.')], retry),
  X('cancel', 'name..remind', 'I change my mind.', [S('ca1', 'Tap Back.', 'A prompt asks whether to discard.'), S('ca2', 'Tap Discard.', 'Back on Today, nothing added.')], fail('No habit created.')),
 ]})

UCS.append({'id': 'uc-habits-02', 'title': 'Check off a habit from the widget',
 'trigger': 'I just did the thing.',
 'outcome': 'Today is ticked and the streak has gone up.',
 'steps': [
  S('look', 'Look at the widget on the home screen.', 'It lists the habits due today, each with its streak.'),
  S('tick', 'Tap the circle beside the habit.', 'The circle fills and the streak goes up by one.'),
  S('see', 'Tap the habit to open it in the app.', 'The habit page shows the streak and a calendar of ticked days.'),
 ],
 'extensions': [
  X('late', 'tick', 'I did it yesterday and forgot to tick it.', [S('l1', 'Open the habit in the app, tap yesterday on the calendar.', 'Yesterday can be ticked.'), S('l2', 'Tick yesterday.', 'The streak is mended as if I had ticked on time.')], ok('Yesterday ticked late.')),
  X('too-late', 'tick', 'The missed day is more than a few days back.', [S('tl1', 'Tap the old day on the calendar.', 'It cannot be ticked; a note says how far back I can go.')], fail('Streak stays broken.')),
  X('undo', 'tick', 'I ticked by mistake.', [S('u1', 'Tap the filled circle again.', 'It empties and the streak goes back down.')], fail('Not ticked.'), mode='after'),
  X('weekly-target', 'tick', 'The habit is N times a week.', [S('wt1', 'Tap the circle.', 'It shows 2 of 3 this week; the streak counts weeks, and goes up when the week is met.')], nxt),
  X('not-due', 'look', 'The habit is not scheduled today.', [S('nd1', 'Look at the widget.', 'The habit is not listed.'), S('nd2', 'Open the app, tick it under Not today.', 'It is recorded as extra and does not change the streak.')], ok('Extra day recorded.')),
  X('stale-widget', 'look', 'It is past midnight and the widget still shows yesterday.', [S('sw1', 'Tap the circle.', 'The widget refreshes to today first; nothing is ticked.')], retry),
  X('travel', 'tick', 'I have flown to another time zone since I last ticked.', [S('tr1', 'Tap the circle.', 'The tick counts for today where I am now; ticks already made keep their days.')], nxt),
  X('broken', 'look', 'I missed yesterday and the streak is broken.', [S('b1', 'Look at the widget.', 'The streak shows 0 and a small mark says yesterday was missed.')], nxt),
  X('other-device', 'tick', 'I already ticked it on the tablet.', [S('od1', 'Look at the widget.', 'It is already filled once the phone has synced.')], ok('Already ticked.')),
  X('no-habits', 'look', 'There are no habits yet.', [S('nh1', 'Look at the widget.', 'It says Add your first habit.')], {'continues': 'uc-habits-01'}),
  X('all-done', 'see', 'That was the last habit due today.', [S('ad1', 'Look at the widget.', 'It says All done today.')], ok('All done.')),
 ]})

UCS.append({'id': 'uc-habits-03', 'title': 'Skip a day without breaking the streak',
 'trigger': 'I am ill or away and cannot do it today.',
 'outcome': 'Today is marked skipped and the streak is kept.',
 'steps': [
  S('open', 'Press and hold the habit on Today.', 'A menu opens with Skip today.'),
  S('skip', 'Tap Skip today.', 'Today is marked skipped; the streak is unchanged; it says 2 skips left this month.'),
 ],
 'extensions': [
  X('none-left', 'skip', 'No skips are left this month.', [S('nl1', 'Tap Skip today.', 'Skip is greyed out; it says when skips come back.')], fail('Not skipped.')),
  X('skip-past', 'skip', 'The day I want to skip is yesterday.', [S('sp1', 'Open the habit, tap yesterday on the calendar, tap Skip.', 'Yesterday is marked skipped and the streak is mended.')], ok('Yesterday skipped.')),
  X('unskip', 'skip', 'I did it after all.', [S('us1', 'Tick the habit.', 'The skip is replaced by a tick and the skip is given back.')], ok('Ticked instead.'), mode='after'),
  X('already-done', 'open', 'Today is already ticked.', [S('ad1', 'Press and hold the habit.', 'Skip today is not offered.')], fail('Nothing to skip.')),
  X('weekly', 'open', 'The habit is N times a week.', [S('wk1', 'Press and hold the habit.', 'It offers Skip this week instead.')], nxt),
 ]})

UCS.append({'id': 'uc-habits-04', 'title': 'Edit or archive a habit',
 'trigger': 'The habit no longer fits my week.',
 'outcome': 'The habit has the new schedule and the history is kept.',
 'steps': [
  S('open', 'Open the habit, tap Edit.', 'The form opens with the current values.'),
  S('change', 'Change the schedule from every day to weekdays.', 'Weekdays are selected.'),
  S('save', 'Tap Save.', 'The habit is updated; past days keep the ticks they had and the streak is kept.'),
 ],
 'extensions': [
  X('archive', 'change', 'I want to stop the habit for now.', [S('ar1', 'Tap Archive.', 'A prompt asks to confirm.'), S('ar2', 'Confirm.', 'The habit leaves Today and the widget; its reminder stops; its history is kept.')], ok('Archived.')),
  X('restore', 'open', 'The habit is archived and I want it back.', [S('re1', 'Open Archived in settings, tap Restore.', 'The habit is back on Today; the streak starts again from 0.')], ok('Restored.')),
  X('delete', 'change', 'I want it gone for good.', [S('de1', 'Tap Delete.', 'A prompt warns that the history will be lost.'), S('de2', 'Confirm.', 'The habit and its history are removed on every device.')], ok('Deleted.')),
  X('reminder-only', 'change', 'I only want to change the reminder time.', [S('ro1', 'Change the reminder time.', 'The new time shows.')], nxt),
  X('streak-changes', 'save', 'The new schedule would change what counts as a missed day.', [S('sc1', 'Tap Save.', 'A note says the new schedule applies from today; the streak so far is kept.')], ok('Saved.')),
  X('cancel', 'save', 'I change my mind.', [S('c1', 'Tap Back, then Discard.', 'Nothing is changed.')], fail('Not changed.')),
  X('edited-elsewhere', 'save', 'The habit was edited on the tablet meanwhile.', [S('ee1', 'Tap Save.', 'The latest save wins; the other device shows the new values.')], ok('Saved; the other edit is lost.')),
 ]})

UCS.append({'id': 'uc-remind-01', 'title': 'Get a reminder and tick from it',
 'trigger': 'It is the time I chose.',
 'outcome': 'I was reminded and ticked the habit without opening the app.',
 'steps': [
  S('fire', 'The reminder time arrives.', 'A notification shows the habit name with Done and Skip.'),
  S('done', 'Tap Done on the notification.', 'The habit is ticked, the streak goes up, the notification goes away.'),
 ],
 'extensions': [
  X('already-ticked', 'fire', 'The habit is already ticked today.', [S('at1', 'The reminder time arrives.', 'No notification is sent.')], ok('Nothing to remind.')),
  X('notif-off', 'fire', 'Notifications have been turned off in the phone settings.', [S('nf1', 'The reminder time arrives.', 'Nothing shows.'), S('nf2', 'Open the app later.', 'A banner says reminders cannot be shown, with a link to settings.')], fail('Not reminded.')),
  X('ignored', 'done', 'I do not react.', [S('ig1', 'Leave the notification.', 'It stays until midnight, then goes; the day counts as missed.')], fail('Missed.')),
  X('skip', 'done', 'I cannot do it today.', [S('sk1', 'Tap Skip on the notification.', 'The day is skipped if a skip is left.')], {'continues': 'uc-habits-03'}),
  X('open-app', 'done', 'I tap the notification itself.', [S('oa1', 'Tap the notification.', 'The app opens on the habit.')], ok('In the app.')),
  X('travel', 'fire', 'I am in another time zone.', [S('tv1', 'The reminder time arrives, local time.', 'The notification shows at the chosen time where I am now.')], nxt),
  X('not-due', 'fire', 'The habit is not scheduled today.', [S('nd1', 'The reminder time arrives.', 'No notification is sent.')], ok('Nothing to remind.')),
  X('both-devices', 'done', 'The reminder also shows on the tablet.', [S('bd1', 'Tap Done on the phone.', 'The tablet notification goes away after it syncs.')], ok('Ticked once.')),
  X('snooze', 'done', 'Not now, later.', [S('sz1', 'Tap Later.', 'It comes back in an hour.')], retry),
 ]})

UCS.append({'id': 'uc-sync-01', 'title': 'Use the tablet as well',
 'trigger': 'I have the tablet on the sofa and the phone is elsewhere.',
 'outcome': 'Both devices show the same habits, ticks and streaks.',
 'steps': [
  S('signin', 'Open the app on the tablet and sign in with my account.', 'My habits are downloaded.'),
  S('see', 'Look at Today on the tablet.', 'It shows the same habits, ticks and streaks as the phone.'),
  S('tick', 'Tick a habit on the tablet.', 'The phone and its widget show the tick a moment later.'),
 ],
 'extensions': [
  X('no-account', 'signin', 'I have used the phone without an account.', [S('na1', 'Make an account on the phone.', 'The phone uploads its habits.')], retry),
  X('tablet-has-data', 'signin', 'The tablet already has habits of its own.', [S('th1', 'Sign in.', 'It asks whether to merge or replace.'), S('th2', 'Pick Merge.', 'Both sets show; same-named habits are joined.')], nxt),
  X('offline', 'tick', 'The tablet has no connection.', [S('of1', 'Tick a habit.', 'It is ticked on the tablet with a small not-synced mark; it is sent when the connection returns.')], ok('Ticked, synced later.')),
  X('conflict', 'tick', 'The same day was changed on both devices while apart.', [S('cf1', 'Reconnect.', 'A tick beats no tick; a tick beats a skip.')], ok('Merged.')),
  X('sync-fails', 'see', 'The download fails.', [S('sf1', 'Look at Today.', 'It shows what it has and says Last synced an hour ago, with Retry.')], retry),
  X('signed-out', 'tick', 'The tablet has been signed out.', [S('so1', 'Tick a habit.', 'It asks me to sign in again; the tick is kept and sent after.')], nxt),
  X('different-zone', 'see', 'The tablet clock is set to another time zone.', [S('dz1', 'Look at Today.', 'Today follows the tablet clock; ticks keep the calendar day they were made on.')], nxt),
 ]})

def project(n):
    return dict(PROJECT)

# ---------------- patch helpers
def allsteps(u):
    for s in u['steps']: yield s
    for e in u.get('extensions', []):
        for s in e['steps']: yield s
def patch(ucid, table):
    u = [x for x in UCS if x['id'] == ucid][0]
    idx = {s['id']: s for s in allsteps(u)}
    for k, v in table.items(): idx[k].update(v)
def addext(ucid, *exts):
    u = [x for x in UCS if x['id'] == ucid][0]; u['extensions'].extend(exts)
def ext(ucid, eid):
    u = [x for x in UCS if x['id'] == ucid][0]
    return [e for e in u['extensions'] if e['id'] == eid][0]
def sc(screen, state=None, ends=None, endstate=None, surface=None):
    d = {'screen': screen}
    if state: d['screenState'] = state
    if ends: d['ends'] = {'screen': ends, **({'screenState': endstate} if endstate else {})}
    elif endstate: d['ends'] = {'screen': screen, 'screenState': endstate}
    if surface: d['surface'] = surface
    return d

# ---------------- L1: screens
SCREENS = {
 'Today': {'states': {'list': {'label': 'Habits due', 'default': True}, 'empty': {'label': 'No habits yet'}, 'all-done': {'label': 'All done today'},
                      'notif-off': {'label': 'Reminders cannot be shown'}, 'not-synced': {'label': 'Changes not sent yet'},
                      'sync-failed': {'label': 'Last synced a while ago'}, 'syncing': {'label': 'Syncing', 'ask': False}}},
 'Widget': {'surface': 'widget', 'states': {'due': {'label': 'Due today', 'default': True}, 'empty': {'label': 'No habits'}, 'all-done': {'label': 'All done'}, 'loading': {'label': 'Loading', 'ask': False}}},
 'Habit form': {'states': {'new': {'label': 'New', 'default': True}, 'editing': {'label': 'Editing', 'ask': False}, 'days': {'label': 'Picking days', 'ask': False}, 'times': {'label': 'Picking times a week', 'ask': False},
                           'name-missing': {'label': 'Name missing'}, 'notif-off': {'label': 'Notifications off'}, 'same-name': {'label': 'Name already used'}}},
 'Habit page': {'states': {'calendar': {'label': 'Streak and calendar', 'default': True}, 'day': {'label': 'A day selected', 'ask': False}, 'day-locked': {'label': 'Day too old to change'}, 'archived': {'label': 'Archived'}}},
 'Habit menu': {'states': {'menu': {'label': 'Menu', 'default': True}, 'no-skips': {'label': 'No skips left'}, 'done': {'label': 'Already ticked'}, 'weekly': {'label': 'Skip this week'}}},
 'Discard prompt': {'kind': 'confirm'},
 'Archive prompt': {'kind': 'confirm'},
 'Delete prompt': {'kind': 'confirm'},
 'Merge prompt': {'surface': 'tablet', 'kind': 'prompt'},
 'Sign in': {'kind': 'sign-in', 'states': {'form': {'label': 'Form', 'default': True}, 'wrong': {'label': 'Wrong password'}}},
 'Reminder': {'states': {'one': {'label': 'One habit', 'default': True}, 'several': {'label': 'Several habits at once'}}},
 'Archived list': {'states': {'list': {'label': 'List', 'default': True}, 'empty': {'label': 'Nothing archived'}}},
 'Notification permission': {'external': True},
 'Phone settings': {'external': True},
}
patch('uc-habits-01', {
 'open': sc('Today', ends='Habit form', surface='phone'), 'name': sc('Habit form'), 'schedule': sc('Habit form'), 'remind': sc('Habit form'), 'save': sc('Habit form', ends='Today'),
 'w1': sc('Habit form', endstate='days'), 'n1': sc('Habit form', endstate='times'), 'nn1': sc('Habit form', endstate='name-missing'), 'nr1': sc('Habit form'),
 'no1': sc('Habit form', endstate='notif-off'), 'no2': sc('Notification permission', ends='Habit form'), 'nt1': sc('Habit form', ends='Today'),
 'sn1': sc('Habit form', endstate='same-name'), 'ca1': sc('Habit form', ends='Discard prompt'), 'ca2': sc('Discard prompt', ends='Today')})
patch('uc-habits-02', {
 'look': sc('Widget', surface='widget'), 'tick': sc('Widget'), 'see': sc('Widget', ends='Habit page') | {'ends': {'surface': 'phone', 'screen': 'Habit page'}},
 'l1': sc('Habit page', endstate='day', surface='phone'), 'l2': sc('Habit page', 'day', endstate='calendar'), 'tl1': sc('Habit page', endstate='day-locked', surface='phone'),
 'u1': sc('Widget'), 'wt1': sc('Widget'), 'nd1': sc('Widget'), 'nd2': sc('Today', surface='phone'), 'sw1': sc('Widget'), 'tr1': sc('Widget'), 'b1': sc('Widget'),
 'od1': sc('Widget'), 'nh1': sc('Widget', 'empty'), 'ad1': sc('Widget', 'all-done')})
patch('uc-habits-03', {
 'open': sc('Today', ends='Habit menu', surface='phone'), 'skip': sc('Habit menu', ends='Today'),
 'nl1': sc('Habit menu', 'no-skips'), 'sp1': sc('Habit page', 'day'), 'us1': sc('Today'), 'ad1': sc('Today', ends='Habit menu', endstate='done'), 'wk1': sc('Today', ends='Habit menu', endstate='weekly')})
patch('uc-habits-04', {
 'open': sc('Habit page', ends='Habit form', endstate='editing', surface='phone'), 'change': sc('Habit form', 'editing', endstate='days'), 'save': sc('Habit form', 'editing', ends='Habit page'),
 'ar1': sc('Habit form', 'editing', ends='Archive prompt'), 'ar2': sc('Archive prompt', ends='Today'), 're1': sc('Archived list', ends='Today'),
 'de1': sc('Habit form', 'editing', ends='Delete prompt'), 'de2': sc('Delete prompt', ends='Today'), 'ro1': sc('Habit form', 'editing'),
 'sc1': sc('Habit form', 'editing', ends='Habit page'), 'c1': sc('Habit form', 'editing', ends='Habit page'), 'ee1': sc('Habit form', 'editing', ends='Habit page')})
patch('uc-remind-01', {
 'fire': sc('Reminder', surface='phone'), 'done': sc('Reminder'),
 'nf2': sc('Today', 'notif-off'), 'ig1': sc('Reminder'), 'sk1': sc('Reminder'), 'oa1': sc('Reminder', ends='Habit page'),
 'tv1': sc('Reminder'), 'bd1': sc('Reminder') | {'views': [{'surface': 'tablet', 'screen': 'Reminder'}]}, 'sz1': sc('Reminder')})
# at1, nd1, nf1 show no screen: nothing appears. (fork: a step with no screen at layer 1)
patch('uc-sync-01', {
 'signin': sc('Sign in', ends='Today', endstate='syncing', surface='tablet'), 'see': sc('Today'), 'tick': sc('Today') | {'views': [{'surface': 'widget', 'screen': 'Widget'}]},
 'na1': sc('Sign in', surface='phone'), 'th1': sc('Sign in', ends='Merge prompt'), 'th2': sc('Merge prompt', ends='Today'),
 'of1': sc('Today', endstate='not-synced'), 'cf1': sc('Today'), 'sf1': sc('Today', 'sync-failed'), 'so1': sc('Today', ends='Sign in'), 'dz1': sc('Today')})
# L1 extensions, written before running
addext('uc-habits-01', X('first', 'open', 'This is the first habit; Today is empty.', [S('f1', 'Tap Add your first habit.', 'The new-habit form opens.', **sc('Today', 'empty', ends='Habit form', surface='phone'))], nxt, L=1))
addext('uc-habits-02', X('no-widget', 'look', 'The widget has not been added to the home screen.', [S('nw1', 'Open the app and tick the habit on Today.', 'The row is ticked and the streak goes up.', **sc('Today', surface='phone'))], ok('Ticked in the app.'), L=1))
addext('uc-sync-01', X('wrong-password', 'signin', 'The password is wrong.', [S('wp1', 'Sign in.', 'It says the password is wrong and offers a reset.', **sc('Sign in', endstate='wrong', surface='tablet'))], retry, L=1))
addext('uc-remind-01', X('several', 'fire', 'Three habits have the same reminder time.', [S('sv1', 'The reminder time arrives.', 'One notification lists the three, each with Done.', **sc('Reminder', 'several', surface='phone'))], nxt, L=1))

def project(n):
    p = dict(PROJECT)
    if n >= 1:
        p['surfaces'] = {'phone': {'label': 'Phone'}, 'widget': {'label': 'Home-screen widget'}, 'tablet': {'label': 'Tablet'}}
        p['screens'] = SCREENS
    return p

# ---------------- L2: actors, uses, inputs, optional, variants
def uc(ucid): return [x for x in UCS if x['id'] == ucid][0]
ACTORS = {'clock': {'label': 'Clock', 'kind': 'timer'},
          'notifier': {'label': 'Phone notification service', 'kind': 'external'},
          'widget-host': {'label': 'Home screen (draws and refreshes the widget)', 'kind': 'external'}}
PERSONAS = {'pat': {'label': 'Pat', 'description': 'Tracks a handful of habits on phone and tablet'}}
VAR = {'schedule': ['daily', 'weekdays', 'times-a-week']}
for i in ('uc-habits-01', 'uc-habits-02', 'uc-habits-03'): uc(i)['_variants'] = VAR
patch('uc-habits-01', {'name': {'inputs': ['name']}, 'remind': {'optional': True, 'uses': ['notifier']}, 'n1': {'inputs': ['count']}})
patch('uc-habits-02', {'look': {'uses': ['widget-host']}, 'see': {'optional': True}})
patch('uc-remind-01', {'fire': {'actor': 'clock', 'viewer': 'pat', 'uses': ['notifier']}, 'done': {'actor': 'pat'},
                       'at1': {'actor': 'clock'}, 'nf1': {'actor': 'clock'}, 'nf2': {'actor': 'pat'}, 'ig1': {'actor': 'pat'}, 'sk1': {'actor': 'pat'}, 'oa1': {'actor': 'pat'},
                       'tv1': {'actor': 'clock'}, 'nd1': {'actor': 'clock'}, 'bd1': {'actor': 'pat'}, 'sz1': {'actor': 'pat'}, 'sv1': {'actor': 'clock'}})
patch('uc-sync-01', {'signin': {'inputs': ['email', 'password']}})
def ans(ucid, eid, *keys):
    ext(ucid, eid).setdefault('answers', []).extend((2, k) for k in keys)
ans('uc-habits-01', 'weekdays', 'variant:schedule:weekdays'); ans('uc-habits-01', 'n-per-week', 'variant:schedule:times-a-week')
ans('uc-habits-01', 'no-name', 'input:name@name'); ans('uc-habits-01', 'no-reminder', 'backout@remind'); ans('uc-habits-01', 'notif-off', 'external:notifier@remind')
ans('uc-habits-02', 'weekly-target', 'variant:schedule:times-a-week'); ans('uc-habits-02', 'not-due', 'variant:schedule:weekdays'); ans('uc-habits-02', 'stale-widget', 'external:widget-host@look')
ans('uc-habits-03', 'weekly', 'variant:schedule:times-a-week')
ans('uc-remind-01', 'notif-off', 'external:notifier@fire'); ans('uc-remind-01', 'ignored', 'silent:pat@done'); ans('uc-remind-01', 'not-due', 'variant:schedule:weekdays')
ans('uc-sync-01', 'wrong-password', 'input:password@signin')
addext('uc-habits-01', X('long-name', 'name', 'The name is very long.', [S('ln1', 'Type a long name.', 'Typing stops at 40 letters; the widget shortens it with dots.', screen='Habit form', inputs=['name'])], nxt, L=2))
addext('uc-remind-01', X('focus', 'fire', 'The phone is in Do Not Disturb.', [S('fo1', 'The reminder time arrives.', 'The notification is delivered quietly; it is in the list when I look.', actor='clock', screen='Reminder')], nxt, L=2, answers=[(2, 'external:notifier@fire')]))
addext('uc-sync-01', X('no-such-account', 'signin', 'The email has no account.', [S('ns1', 'Sign in.', 'It says there is no account with this email and offers to make one.', screen='Sign in', surface='tablet')], retry, L=2, answers=[(2, 'input:email@signin')]))

def project(n):
    p = dict(PROJECT)
    if n >= 1:
        p['surfaces'] = {'phone': {'label': 'Phone'}, 'widget': {'label': 'Home-screen widget'}, 'tablet': {'label': 'Tablet'}}
        p['screens'] = SCREENS
    if n >= 2:
        p['personas'] = PERSONAS; p['actors'] = ACTORS
        for u in UCS:
            if '_variants' in u: u['variants'] = u['_variants']
    for u in UCS: u.pop('_variants', None) if n < 2 else None
    return p

# ---------------- L3: objects and transitions
OBJECTS = {
 'habit': {'label': 'Habit', 'description': 'A thing to do on a schedule', 'states': {'active': {}, 'archived': {}, 'deleted': {'final': True}},
   'transitions': [{'from': 'none', 'to': 'active'}, {'from': 'active', 'to': 'active'}, {'from': 'active', 'to': 'archived'}, {'from': 'archived', 'to': 'active'}, {'from': '*', 'to': 'deleted'}]},
 'day': {'label': 'Day', 'description': 'One due day of one habit', 'states': {'pending': {}, 'ticked': {}, 'skipped': {}, 'missed': {}},
   'transitions': [{'from': 'pending', 'to': 'ticked'}, {'from': 'ticked', 'to': 'pending'}, {'from': 'pending', 'to': 'skipped'}, {'from': 'skipped', 'to': 'ticked'}, {'from': 'skipped', 'to': 'pending'},
                   {'from': 'pending', 'to': 'missed', 'cause': 'timer'}, {'from': 'missed', 'to': 'ticked'}, {'from': 'missed', 'to': 'skipped'}]},
 'streak': {'label': 'Streak', 'states': {'running': {}, 'broken': {}},
   'transitions': [{'from': 'running', 'to': 'broken', 'cause': 'derived', 'on': 'object:day:missed'}, {'from': 'broken', 'to': 'running', 'cause': 'derived', 'on': 'object:day:ticked'}]},
 'skips': {'label': 'Skips allowance', 'description': 'Skips left this month', 'states': {'some-left': {}, 'none-left': {}},
   'transitions': [{'from': 'some-left', 'to': 'none-left', 'cause': 'derived', 'on': 'object:day:skipped'}, {'from': 'none-left', 'to': 'some-left', 'cause': 'timer'}]},
 'reminder': {'label': 'Reminder', 'states': {'off': {}, 'on': {}},
   'transitions': [{'from': 'none', 'to': 'on'}, {'from': 'none', 'to': 'off'}, {'from': 'off', 'to': 'on'}, {'from': 'on', 'to': 'off', 'cause': ['actor', 'derived'], 'on': 'object:habit:archived'}]},
 'sync': {'label': 'Sync', 'mode': True, 'states': {'synced': {}, 'pending': {}, 'failed': {}},
   'transitions': [{'from': 'synced', 'to': 'pending'}, {'from': 'pending', 'to': 'synced', 'cause': 'external'}, {'from': 'pending', 'to': 'failed', 'cause': 'external'}, {'from': 'failed', 'to': 'synced', 'cause': 'external'}]},
}
def T(o, f, t): return {'object': o, 'from': f, 'to': t}
def start(ucid, **objs): uc(ucid).setdefault('start', {})['objects'] = objs
def estart(ucid, eid, **objs): ext(ucid, eid).setdefault('start', {})['objects'] = objs
start('uc-habits-01', habit='none', reminder='none')
patch('uc-habits-01', {'remind': {'transitions': [T('reminder', 'none', 'on')]}, 'save': {'transitions': [T('habit', 'none', 'active')]}, 'nr1': {'transitions': [T('reminder', 'none', 'off')]}})
start('uc-habits-02', habit='active', day='pending', streak='running')
patch('uc-habits-02', {'tick': {'transitions': [T('day', 'pending', 'ticked')]}, 'u1': {'transitions': [T('day', 'ticked', 'pending')]}, 'l2': {'transitions': [T('day', 'missed', 'ticked'), T('streak', 'broken', 'running')]},
                       'nw1': {'transitions': [T('day', 'pending', 'ticked')]}, 'wt1': {'transitions': [T('day', 'pending', 'ticked')]}, 'tr1': {'transitions': [T('day', 'pending', 'ticked')]}})
estart('uc-habits-02', 'late', day='missed', streak='broken'); estart('uc-habits-02', 'too-late', day='missed', streak='broken'); estart('uc-habits-02', 'broken', streak='broken'); estart('uc-habits-02', 'other-device', day='ticked')
start('uc-habits-03', habit='active', day='pending', streak='running', skips='some-left')
patch('uc-habits-03', {'skip': {'transitions': [T('day', 'pending', 'skipped')]}, 'us1': {'transitions': [T('day', 'skipped', 'ticked')]}, 'sp1': {'transitions': [T('day', 'missed', 'skipped'), T('streak', 'broken', 'running')]}})
estart('uc-habits-03', 'none-left', skips='none-left'); estart('uc-habits-03', 'skip-past', day='missed', streak='broken'); estart('uc-habits-03', 'already-done', day='ticked')
start('uc-habits-04', habit='active', reminder='on')
patch('uc-habits-04', {'save': {'transitions': [T('habit', 'active', 'active')]}, 'ar2': {'transitions': [T('habit', 'active', 'archived'), T('reminder', 'on', 'off')]}, 're1': {'transitions': [T('habit', 'archived', 'active')]},
                       'de2': {'transitions': [T('habit', 'active', 'deleted')]}, 'sc1': {'transitions': [T('habit', 'active', 'active')]}, 'ee1': {'transitions': [T('habit', 'active', 'active')]}})
estart('uc-habits-04', 'restore', habit='archived', reminder='off')
start('uc-remind-01', habit='active', day='pending', reminder='on')
patch('uc-remind-01', {'done': {'transitions': [T('day', 'pending', 'ticked')]}, 'sk1': {'transitions': [T('day', 'pending', 'skipped')]}, 'ig1': {'transitions': [T('day', 'pending', 'missed')]}, 'bd1': {'transitions': [T('day', 'pending', 'ticked')]}})
estart('uc-remind-01', 'already-ticked', day='ticked')
start('uc-sync-01', habit='active', day='pending', sync='synced')
patch('uc-sync-01', {'tick': {'transitions': [T('day', 'pending', 'ticked'), T('sync', 'synced', 'pending'), T('sync', 'pending', 'synced')]},
                     'of1': {'transitions': [T('day', 'pending', 'ticked'), T('sync', 'synced', 'pending')]}, 'so1': {'transitions': [T('day', 'pending', 'ticked'), T('sync', 'synced', 'pending')]}})
estart('uc-sync-01', 'sync-fails', sync='failed'); estart('uc-sync-01', 'conflict', day='ticked')
# L3 extensions, written before running
addext('uc-remind-01',
 X('late-done', 'done', 'I tap Done on the notification after midnight.', [S('ld1', 'Tap Done on yesterday\'s notification.', 'Yesterday is ticked late and the streak is mended.', actor='pat', screen='Reminder', transitions=[T('day', 'missed', 'ticked')])], ok('Ticked late.'), L=3, start={'objects': {'day': 'missed'}}),
 X('archived', 'fire', 'The habit has been archived.', [S('ah1', 'The reminder time arrives.', 'No notification is sent.', actor='clock')], ok('Nothing to remind.'), L=3, start={'objects': {'habit': 'archived', 'reminder': 'off'}}))
addext('uc-habits-02', X('archived-elsewhere', 'tick', 'The habit was archived on the tablet a moment ago.', [S('ae1', 'Tap the circle.', 'The widget refreshes and the habit is gone; nothing is ticked.', screen='Widget')], fail('Not ticked.'), L=3, start={'objects': {'habit': 'archived'}}))
addext('uc-sync-01', X('deleted-elsewhere', 'tick', 'The habit was deleted on the phone while the tablet was offline.', [S('dl1', 'Reconnect.', 'The habit goes from the tablet and the tick is dropped; a note says it was deleted on another device.', screen='Today')], fail('Tick dropped.'), L=3, start={'objects': {'habit': 'deleted'}}))

_project2 = project
def project(n):
    p = _project2(n)
    if n >= 3: p['objects'] = OBJECTS
    return p

# ---------------- L4: conditions (guide checklist), bindings, `on`
CONDITIONS = {
 'offline': {'label': 'No connection', 'concerns': ['object:sync', 'screen:Sign in']},                  # checklist 1: the app is local-first, so only sync cares
 'signed-out': {'label': 'Signed out or session expired', 'concerns': ['object:sync']},                # checklist 2
 'notifications-off': {'label': 'Notifications turned off for the app', 'concerns': ['actor:notifier']},  # checklist 3
 'first-run': {'label': 'No habits yet', 'concerns': ['screen:Today', 'screen:Widget']},               # checklist 4
 # checklist 5 (storage or quota full): not added; the data is tiny and the brief has no plan limit.
 'changed-elsewhere': {'label': 'The other device changed the same habit or day', 'concerns': ['object:habit', 'object:day']},  # checklist 6
 'zone-changed': {'label': 'The time zone changed since the last tick', 'concerns': ['object:day']},     # product-specific
}
BIND = {('Today', 'notif-off'): 'condition:notifications-off', ('Today', 'not-synced'): 'object:sync:pending', ('Today', 'sync-failed'): 'object:sync:failed',
        ('Today', 'empty'): 'condition:first-run', ('Widget', 'empty'): 'condition:first-run', ('Habit form', 'notif-off'): 'condition:notifications-off',
        ('Habit page', 'archived'): 'object:habit:archived', ('Habit menu', 'no-skips'): 'object:skips:none-left', ('Habit menu', 'done'): 'object:day:ticked'}
for (u_, e_, k_) in [('uc-habits-01', 'notif-off', 'notifications-off'), ('uc-habits-01', 'first', 'first-run'), ('uc-remind-01', 'notif-off', 'notifications-off'), ('uc-remind-01', 'travel', 'zone-changed'),
                     ('uc-remind-01', 'already-ticked', 'changed-elsewhere'), ('uc-habits-02', 'travel', 'zone-changed'), ('uc-habits-02', 'other-device', 'changed-elsewhere'), ('uc-habits-02', 'no-habits', 'first-run'),
                     ('uc-habits-04', 'edited-elsewhere', 'changed-elsewhere'), ('uc-sync-01', 'offline', 'offline'), ('uc-sync-01', 'signed-out', 'signed-out'), ('uc-sync-01', 'conflict', 'changed-elsewhere'),
                     ('uc-sync-01', 'different-zone', 'zone-changed')]:
    ext(u_, e_)['on'] = 'condition:' + k_
addext('uc-habits-02', X('lost-day', 'tick', 'I crossed the date line and one calendar day never happened for me.', [S('ld1', 'Tap the circle.', 'The day that never happened is not counted as missed; the streak carries on.', screen='Widget', transitions=[T('day', 'pending', 'ticked')])], nxt, L=4, on='condition:zone-changed'))
addext('uc-habits-03', X('double-skip', 'skip', 'I skipped the same day on the tablet while it was offline.', [S('ds1', 'Tap Skip today.', 'When the devices meet, the day is skipped once and one skip is used.', screen='Habit menu', transitions=[T('day', 'pending', 'skipped')])], ok('Skipped once.'), L=4, on='condition:changed-elsewhere'))

_project3 = project
def project(n):
    p = _project3(n)
    if n >= 4:
        p['conditions'] = CONDITIONS
        p['screens'] = copy.deepcopy(p['screens'])
        for (s_, st_), w in BIND.items(): p['screens'][s_]['states'][st_]['when'] = w
    return p

# ---------------- Triage (layer 5: only built with `build.py 5 --triage`)
RULES = {
 'r-deleted': {'text': 'A deleted habit is gone from every device: not on Today, not on the widget, never reminded; a tick made for it elsewhere is dropped.', 'decides': 'object:habit:deleted'},
 'r-undo-reverse': {'text': 'A tick or a skip can be undone the same day, from where it was made or in the app; the streak and the skips left go back.', 'decides': 'reverse:day:*'},
 'r-undo-after': {'text': 'A tick or a skip can be undone the same day, from where it was made or in the app; the streak and the skips left go back.', 'decides': 'after:day:pending'},
 'r-noise-self': {'text': 'NOISE: "habit may be active, not active" comes from the edit transition active -> active. Not a real question.', 'decides': 'object:habit:active'},
}
def decide(ucid, key, d, **kw): uc(ucid).setdefault('decisions', {})[key] = {'decision': d, 'by': 'owner', **kw}
if N >= 5:
    decide('uc-habits-01', 'after:habit:archived', 'elsewhere', useCase='uc-habits-04'); decide('uc-habits-01', 'after:habit:deleted', 'elsewhere', useCase='uc-habits-04')
    decide('uc-habits-02', 'backout@see', 'not-applicable', reason='Opening the app is only to look; not opening it changes nothing.')
    decide('uc-habits-02', 'object:day:skipped', 'elsewhere', useCase='uc-habits-03')
    decide('uc-habits-03', 'object:habit:archived', 'not-applicable', reason='An archived habit is not on Today, so it cannot be skipped.')
    decide('uc-habits-03', 'condition:first-run', 'not-applicable', reason='With no habits there is nothing to skip.')
    decide('uc-sync-01', 'backout@signin', 'not-applicable', reason='The tablet works without an account; it just does not sync.')
    decide('uc-sync-01', 'object:day:missed', 'elsewhere', useCase='uc-habits-02'); decide('uc-sync-01', 'object:day:skipped', 'elsewhere', useCase='uc-habits-03')
    addext('uc-habits-01', X('dup-offline', 'save', 'I made the same habit on the tablet while it was offline.', [S('do1', 'Tap Save.', 'When the devices meet both habits show; a note offers to join the two with the same name.', screen='Habit form', ends={'screen': 'Today'}, transitions=[T('habit', 'none', 'active')])], ok('Two habits, can be joined.'), L=5, on='condition:changed-elsewhere'))
    addext('uc-habits-03',
      X('travel', 'skip', 'I am in another time zone.', [S('tz1', 'Tap Skip today.', 'Today is the day where I am now; that day is skipped.', screen='Habit menu', transitions=[T('day', 'pending', 'skipped')])], ok('Skipped.'), L=5, on='condition:zone-changed'),
      X('not-due-day', 'open', 'The habit is not due today.', [S('nd1', 'Press and hold the habit under Not today.', 'Skip is not offered; a day that is not due cannot break the streak.', screen='Today', ends={'screen': 'Habit menu'})], fail('Nothing to skip.'), L=5, answers=[(2, 'variant:schedule:weekdays')]),
      X('undo-skip', 'skip', 'I skipped by mistake.', [S('uk1', 'Tap Undo on Today.', 'The day is pending again and the skip is given back.', screen='Today', transitions=[T('day', 'skipped', 'pending')])], fail('Not skipped.'), L=5, mode='after'),
      X('last-one', 'skip', 'That was the last habit still open today.', [S('lo1', 'Tap Skip today.', 'Today says All done today.', screen='Habit menu', ends={'screen': 'Today', 'screenState': 'all-done'}, transitions=[T('day', 'pending', 'skipped')])], ok('Skipped; all done.'), L=5))
    addext('uc-habits-04',
      X('view-archived', 'open', 'I open an archived habit to look at its history.', [S('va1', 'Open Archived in settings, tap the habit.', 'The habit page shows the old calendar, read only, with Restore.', screen='Archived list', ends={'screen': 'Habit page', 'screenState': 'archived'})], ok('Looked.'), L=5, start={'objects': {'habit': 'archived', 'reminder': 'off'}}),
      X('add-reminder', 'change', 'The habit has no reminder and I want one.', [S('rm1', 'Turn the reminder on and set a time.', 'The time shows.', screen='Habit form', screenState='editing', transitions=[T('reminder', 'off', 'on')])], nxt, L=5, start={'objects': {'reminder': 'off'}}))
    addext('uc-sync-01',
      X('archived-too', 'signin', 'Some habits are archived.', [S('az1', 'Sign in.', 'Archived habits and their history come down too; they are in Archived, not on Today.', screen='Sign in', surface='tablet', ends={'screen': 'Today'})], nxt, L=5, start={'objects': {'habit': 'archived'}}),
      X('empty-account', 'see', 'The account has no habits yet.', [S('ea1', 'Look at Today.', 'It says Add your first habit.', screen='Today', screenState='empty')], {'continues': 'uc-habits-01'}, L=5, on='condition:first-run'))
    for t in uc('uc-sync-01')['steps'][2]['transitions']:
        if t['object'] == 'sync' and t['from'] == 'synced': del t['from']

_project4 = project
def project(n):
    p = _project4(n)
    if n >= 5: p['rules'] = RULES
    return p
