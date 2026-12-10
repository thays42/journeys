from layer1 import S
from layer3 import T

def apply(m):
    P = m.proj
    sp, x, xp = m.sp, m.ext, m.xp
    # ---- repairs after the L3 warnings: an `instead` extension that rejoins must repeat the replaced step's transitions
    sp('uc-assign-02', {'after-submitting_1': T('extension: none>requested')})
    sp('uc-forum-01', {'image-no-alt_1': T('thread: none>open', 'post: none>visible'), 'first-post_1': T('thread: none>open', 'post: none>visible')})
    xp('uc-forum-02', {'many-flags': {'end': {'outcome': 'success', 'text': 'Hidden until a moderator looks.'}}})
    sp('uc-grade-01', {'no-submission_1': T('grade: none>draft'), 'report-pending_1': T('grade: none>draft'), 'waive-penalty_1': T('grade: none>draft')})
    xp('uc-grade-01', {'someone-else-grading': {'end': {'outcome': 'success', 'text': 'The other grader finishes it.'}}})
    sp('uc-grade-02', {'missing-grades_1': T('final: none>computed')})
    sp('uc-integrity-01', {'close': T('case: >closed'), 'decide': T('case: >upheld', 'grade: withheld>released'), 'student-dropped_1': T('case: open>responded'), 'two-students_1': T('case: none>open', 'grade: draft>withheld')})
    for u_, e_, step in (('uc-learn-02', 'download-interrupted', dict(id='download-interrupted_2', actor='system', action='The connection returns.', response='The download finishes.', **S('Lecture', 'downloading', to='Downloads'), **T('connection: offline>online', 'download: paused>downloading>stored'))),
                         ('uc-live-01', 'not-started', dict(id='not-started_2', actor='ines', action='The instructor starts the session.', response='The room opens.', **S('Session', 'waiting', to='Video room'), **T('session: scheduled>live')))):
        [e for e in m.ucs[u_]['extensions'] if e['id'] == e_][0]['steps'].append(step)
    sp('uc-quiz-01', {'extra-time_1': T('attempt: none>running')})

    # ---- conditions: the guide's checklist, one by one
    P['conditions'] = {
        # 1 offline per surface: the phone app and the three places on the web where work is in flight
        'offline': {'label': 'No connection', 'concerns': ['object:attempt', 'object:download', 'object:submission', 'actor:video']},
        # 2 signed out or session expired
        'session-expired': {'label': 'The session has expired', 'everywhere': True},
        # 3 the OS denies a permission: microphone and camera in live sessions (notifications: not added, email is the channel)
        'mic-denied': {'label': 'Microphone or camera refused by the browser or phone', 'concerns': ['actor:video']},
        # 4 first run with no data: not added; the empty states of Dashboard, Teaching list, Forum say it
        # 5 storage or quota full
        'storage-full': {'label': 'The phone has no room', 'concerns': ['object:download']},
        'quota-full': {'label': 'The course has used its storage', 'concerns': ['screen:Upload']},
        # 6 another device or tab changes the same thing
        'other-device': {'label': 'The same thing is open on another device or by another person', 'concerns': ['object:attempt', 'object:grade', 'object:submission', 'group:course']},
        # product facts
        'screen-reader': {'label': 'The person uses a screen reader or only a keyboard', 'everywhere': True},
        'time-zone': {'label': 'The person is in another time zone than the university', 'concerns': ['object:assignment', 'object:quiz', 'object:session', 'object:extension']},
        'late-policy': {'label': 'Late policy of the assignment', 'values': ['penalty', 'not-accepted', 'no-penalty'], 'concerns': ['object:submission']},
        'enrolment-kind': {'label': 'How the student got in', 'values': ['registered', 'by-code'], 'concerns': ['object:enrolment', 'object:final']}}
    P['rules'] = {
        'r-term-over': {'text': 'When the term ends the course is read-only for students for a year: lectures, the forum and their own work can be opened; nothing can be submitted, posted, taken or joined.',
                        'decides': ['object:enrolment:completed', 'object:course:ended']},
        'r-dropped': {'text': 'A dropped student can open nothing in the course. Whatever was in progress when the drop arrived is finished and kept.',
                      'decides': 'object:enrolment:dropped', 'appliesTo': {'groups': ['learn', 'quiz', 'assign']}},
        'r-a11y': {'text': 'Every screen works with a keyboard and a screen reader (WCAG 2.2 AA). Timers, banners and errors are announced. Every video has captions before its module is released.',
                   'decides': 'condition:screen-reader'},
        'r-mail': {'text': 'Every email is also a notification inside the product. Nothing depends on the email arriving.', 'decides': 'external:mail'},
        'r-inputs': {'text': 'A required field left empty, out of range or malformed is refused in place with the reason; nothing is saved until it is right.', 'decides': 'input:*'},
        'r-offline': {'text': 'Without a connection the page says so and keeps what was typed. Only downloads and a running quiz attempt go on working.', 'decides': 'condition:offline'},
        'r-last-save': {'text': 'When two people edit the same course content, the last save wins and the other is told it changed.', 'decides': 'condition:other-device', 'appliesTo': {'groups': ['course']}},
        'r-time-zone': {'text': 'Dates are kept in the university\'s time zone and shown in the viewer\'s, with the zone named.', 'decides': 'condition:time-zone'},
        'r-no-early-grade': {'text': 'A student never sees a grade or feedback before it is released.'},
        'r-no-people-copied': {'text': 'Students, submissions, grades and posts are never copied between terms.'},
        'r-case-privacy': {'text': 'In an integrity case a student never sees another student\'s name or work.'}}
    P['extensions'] = [
        {'id': 'session-expired', 'at': '*', 'when': 'The session has expired.', 'on': 'condition:session-expired',
         'steps': [{'id': 'se1', 'action': 'Does anything that needs the platform.', 'response': 'Asked to sign in again; afterwards the same page, with what was typed still there.', 'screen': 'Sign in'}],
         'end': {'rejoin': 'resume'}}]

    m.up('uc-enrol-02', start={'objects': m.ucs['uc-enrol-02']['start']['objects'], 'conditions': {'enrolment-kind': 'by-code'}})
    xp('uc-quiz-01', {'second-device': {'on': 'condition:other-device'}, 'connection-drops': {'on': 'condition:offline'}})
    xp('uc-grade-01', {'someone-else-grading': {'on': 'condition:other-device'}})
    xp('uc-learn-02', {'no-space': {'on': 'condition:storage-full'}})
    xp('uc-live-01', {'mic-denied': {'on': 'condition:mic-denied'}, 'connection-lost': {'on': 'condition:offline'}})
    xp('uc-assign-01', {'closed': {'on': 'condition:late-policy=not-accepted'}})
    xp('uc-enrol-03', {'code-student': {'on': 'condition:enrolment-kind=by-code'}})

    # ---- extensions written at this pass, before running the script
    x('uc-quiz-01', 'session-expires', 'answer', 'The session expires during the attempt.',
      [('Keeps answering.', 'Answers are kept on the device; a sign-in box opens over the quiz; the timer keeps running.', S('Quiz attempt', tostate='offline')),
       ('Signs in.', 'The kept answers are sent.', S('Quiz attempt', 'offline', to='Quiz attempt'))], 'next', on='condition:session-expired')
    x('uc-quiz-01', 'screen-reader', 'answer', 'The student uses a screen reader.',
      [('Answers with the keyboard.', 'Every question has a text form; time left is announced at set points and can be asked for with a key.', S('Quiz attempt'))], 'next', on='condition:screen-reader')
    x('uc-grade-02', 'code-students', 'send', 'Some students joined by code and are not in the university\'s records.',
      [('Submits.', 'They are left out of the sync and listed as "not in records"; their grades stay in the platform.', dict(S('Gradebook', tostate='locked-waiting'), **T('final: computed>locked')))], 'next', on='condition:enrolment-kind=by-code')
    x('uc-assign-01', 'two-tabs', 'submit', 'The student has the assignment open in two tabs with different files.',
      [('Submits in the second tab.', 'The later submission counts; the first tab says a newer submission exists.', dict(S('Assignment', 'draft', to='Submit confirm'), **T('submission: draft>submitted')))], 'next', on='condition:other-device')
    x('uc-assign-01', 'late-no-penalty', 'submit', 'The assignment takes late work with no penalty.',
      [('Submits after the deadline.', 'Submitted, marked late, no penalty shown.', dict(S('Assignment', 'late-open', to='Submit confirm'), **T('submission: draft>late')))], 'next', on='condition:late-policy=no-penalty', start={'objects': {'assignment': 'due'}})
    x('uc-sub-02', 'quota-full', 'pick', 'The course has used all its storage.',
      [('Chooses a file.', 'Refused: the course is full; an instructor is told how to get more room, a student is told to ask the instructor.', S('Upload', tostate='refused'))], ('fail', 'Not uploaded.'), on='condition:quota-full')
    x('uc-live-01', 'room-captions-missing', 'attend', 'The provider\'s room cannot be used with a screen reader.',
      [('Joins.', 'The platform offers a plain page with the live captions and the chat beside the room.', S('Session', 'live'))], 'next', on='condition:screen-reader')
