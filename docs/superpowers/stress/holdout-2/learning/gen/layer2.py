from layer1 import S

def apply(m):
    P = m.proj
    P['personas'] = {
        'ines':  {'label': 'Ines',  'description': 'Instructor; owns the course, its dates and its grades', 'roles': ['staff', 'grade', 'moderate', 'teach']},
        'tariq': {'label': 'Tariq', 'description': 'Teaching assistant; grades and moderates the forum', 'roles': ['staff', 'grade', 'moderate']},
        'sam':   {'label': 'Sam',   'description': 'Student; studies on a laptop and on the phone', 'roles': []}}
    P['actors'] = {
        'registration': {'label': 'University registration system', 'kind': 'external'},
        'records':      {'label': 'University records system', 'kind': 'external'},
        'plagiarism':   {'label': 'Plagiarism service', 'kind': 'external'},
        'video':        {'label': 'Video provider (live rooms)', 'kind': 'external'},
        'idp':          {'label': 'University sign-in', 'kind': 'external', 'askOnce': True},
        'mail':         {'label': 'Email', 'kind': 'external', 'askOnce': True},
        'captioner':    {'label': 'Automatic captions', 'kind': 'agent'},
        'clock':        {'label': 'Clock', 'kind': 'timer'}}
    scr = P['screens']
    scr['Sign in'] = {'surface': 'web', 'kind': 'sign-in', 'states': {'sign-in': {'default': True}, 'failed': {}}}
    scr['University sign-in'] = {'surface': 'web', 'external': True, 'states': {'page': {'default': True}}}
    scr['Upload'] = {'surface': 'web', 'states': {'choose': {'default': True}, 'uploading': {'ask': False}, 'refused': {}, 'paused': {}, 'done': {}}}
    for s in ('Student panel', 'Extension requests', 'Gradebook', 'Case file', 'Invite codes', 'Copy course', 'Session scheduler'):
        scr[s]['requires'] = 'teach'
    for s in ('Roster', 'Teaching list', 'Course editor'):
        scr[s]['requires'] = 'staff'
    for s in ('Grading queue', 'Grading view'):
        scr[s]['requires'] = 'grade'
    scr['Moderation queue']['requires'] = 'moderate'

    u, x, sp = m.uc, m.ext, m.sp
    # ---- sub-functions
    u('uc-sub-01', 'Sign in with the university account', 'Any use case that needs to know who the person is.', 'The person is signed in.', [
        ('start', 'Opens the platform and chooses Sign in.', 'They are sent to the university\'s sign-in page.', S('Sign in', to='University sign-in')),
        ('auth', 'Signs in there.', 'The university sends them back.', dict(S('University sign-in'), uses=['idp'])),
        ('land', 'The platform starts a session.', 'The dashboard, or the page they first asked for.', dict(S('Dashboard'), actor='system'))],
      level='subfunction', personas=['sam', 'ines', 'tariq'])
    x('uc-sub-01', 'idp-down', 'auth', 'The university sign-in does not answer.',
      [('Chooses Sign in.', 'The platform says the university sign-in is not answering and to try later.', S('Sign in', tostate='failed'))], ('fail', 'Not signed in.'), answers=['external:idp'])
    x('uc-sub-01', 'unknown-person', 'land', 'The university knows the person but the platform has never seen them.',
      [('The platform starts a session.', 'An account is made from the university\'s details; the dashboard is empty.', S('Dashboard', 'none'))], ('ok', 'Signed in, no courses.'))
    x('uc-sub-01', 'gives-up', 'auth', 'The person leaves the university page without signing in.',
      [('Goes back.', 'The sign-in page again.', S('University sign-in', to='Sign in'))], ('fail', 'Not signed in.'), answers=['backout@auth'])

    u('uc-sub-02', 'Upload a file', 'A use case needs a file from the person.', 'The file is stored and listed.', [
        ('pick', 'Chooses a file.', 'Its name and size are shown.', dict(S('Upload'), inputs=['file'])),
        ('send', 'The platform sends the file, showing progress.', 'The upload completes.', dict(S('Upload', 'uploading'), actor='system')),
        ('done', 'The platform checks and stores it.', 'The file is listed.', dict(S('Upload', tostate='done'), actor='system'))],
      level='subfunction', personas=['sam', 'ines'])
    x('uc-sub-02', 'bad-file', 'pick', 'The file is the wrong type or too big for this place.',
      [('Chooses the file.', 'Refused, with the types and the size allowed here.', S('Upload', tostate='refused'))], 'retry', answers=['input:file@pick'])
    x('uc-sub-02', 'drops', 'send', 'The connection drops during the upload.',
      [('The platform sends the file.', 'The upload pauses; the part sent is kept; it carries on when the connection is back.', S('Upload', 'uploading', tostate='paused'))], 'next')
    x('uc-sub-02', 'cancel', 'send', 'The person cancels the upload.',
      [('Cancels.', 'Nothing is kept.', dict(S('Upload', 'uploading', tostate='choose'), actor='sam'))], ('fail', 'Not uploaded.'))
    x('uc-sub-02', 'scan-fails', 'done', 'The file fails the malware scan.',
      [('The platform checks it.', 'The file is refused and removed; the person is told why.', S('Upload', tostate='refused'))], ('fail', 'Not uploaded.'))

    # ---- course-01
    m.up('uc-course-01', personas=['ines'])
    m.xdel('uc-course-01', 'upload-fail')   # now asked once, in uc-sub-02
    sp('uc-course-01', {'module': {'inputs': ['title', 'release-date']}, 'video': {'include': 'uc-sub-02'}, 'reading': {'optional': True, 'actor': 'ines'}})
    m.step('uc-course-01', 'video')['response'] = 'The video file is uploaded.'
    m.insert('uc-course-01', 'reading', dict(id='process', actor='system', action='The platform processes the video and has captions generated.', response='The video is ready to play, with captions marked as automatic.', uses=['captioner'], **S('Video upload', 'processing', tostate='ready')))
    m.xp('uc-course-01', {'captions-wrong': {'at': 'process', 'answers': ['agent:captioner@process']}})
    sp('uc-course-01', {'captions-wrong_1': {'actor': 'ines'}})
    x('uc-course-01', 'no-speech', 'process', 'The captioner cannot make captions (no speech, another language, bad sound).',
      [('The platform processes the video.', 'The video is ready with no captions; the instructor is asked to upload a caption file before publishing.', dict(S('Caption editor', 'generating', to='Caption editor'), actor='system'))], 'next', answers=['agent:captioner@process'])
    # ---- course-02..04
    m.up('uc-course-02', personas=['ines'])
    sp('uc-course-02', {'new': {'inputs': ['brief']}, 'rubric': {'inputs': ['points'], 'optional': True}, 'dates': {'inputs': ['open-date', 'deadline']}, 'check': {'optional': True}})
    m.xp('uc-course-02', {'no-rubric': {'answers': ['backout@rubric']}, 'rubric-total': {'answers': ['input:points@rubric']}, 'bad-dates': {'answers': ['input:deadline@dates']}})
    m.up('uc-course-03', personas=['ines'])
    sp('uc-course-03', {'new': {'inputs': ['questions']}, 'time': {'inputs': ['time-limit', 'window']}, 'preview': {'optional': True}})
    m.xp('uc-course-03', {'no-answer-key': {'answers': ['input:questions@new']}, 'window-too-short': {'answers': ['input:window@time']}})
    m.up('uc-course-04', personas=['ines'])
    sp('uc-course-04', {'shift': {'optional': True}})
    # ---- enrol-01
    m.up('uc-enrol-01', personas=['sam'])
    sp('uc-enrol-01', {'roster': {'actor': 'registration', 'viewer': 'sam'}, 'tell': {'actor': 'system', 'uses': ['mail']}, 'open': {'actor': 'sam'}, 'late-roster_1': {'actor': 'sam'}})
    m.insert('uc-enrol-01', 'open', dict(id='signin', actor='sam', action='The student signs in.', response='Signed in.', include='uc-sub-01'))
    m.step('uc-enrol-01', 'open')['action'] = 'The student opens the course.'
    x('uc-enrol-01', 'unknown-course', 'roster', 'The roster is for a course the platform does not have, or cannot be read.',
      [('The registration system sends the roster.', 'It is held; the university\'s administrator is told; nobody is enrolled from it.')], ('fail', 'Not enrolled.'), answers=['external:registration@roster'])
    x('uc-enrol-01', 'never-opens', 'open', 'The student never opens the course.',
      [('Two weeks pass.', 'The instructor\'s roster marks the student as never signed in.', dict(S('Roster'), actor='clock', viewer='sam'))], ('fail', 'Enrolled, never came.'), answers=['silent:sam@open'])
    # ---- enrol-02
    m.up('uc-enrol-02', personas=['ines', 'sam'])
    sp('uc-enrol-02', {'code': {'actor': 'ines', 'inputs': ['expiry', 'uses']}, 'enter': {'actor': 'sam', 'inputs': ['code']}, 'needs-approval_2': {'actor': 'ines'}, 'both-ways_1': {'actor': 'registration', 'viewer': 'ines'}})
    m.insert('uc-enrol-02', 'enter', dict(id='signin', actor='sam', action='The student signs in.', response='Signed in.', include='uc-sub-01'))
    m.xp('uc-enrol-02', {'bad-code': {'answers': ['input:code@enter']}})
    # ---- enrol-03
    m.up('uc-enrol-03', personas=['sam', 'ines'])
    sp('uc-enrol-03', {'drop': {'actor': 'registration', 'viewer': 'sam'}, 'lock': {'actor': 'system'}, 'roster': {'actor': 'ines'},
        're-enrol_1': {'actor': 'registration'}, 'code-student_1': {'actor': 'sam'}, 'instructor-removes_1': {'actor': 'ines'}})
    x('uc-enrol-03', 'opens-old-link', 'lock', 'The student opens a link to the course after dropping.',   # prompted by L1 output (Course home: access-ended)
      [('Opens the link.', 'A page says their access ended on the drop date and what they can still get (their own submissions and grades, as a download).', dict(S('Course home', 'access-ended'), actor='sam'))], ('ok', 'Knows why.'))
    # ---- learn
    m.up('uc-learn-01', personas=['sam'])
    m.up('uc-learn-02', personas=['sam'])
    sp('uc-learn-02', {'sync': {'actor': 'system'}})
    # ---- quiz-01
    m.up('uc-quiz-01', personas=['sam'])
    sp('uc-quiz-01', {'score': {'actor': 'system'}, 'connection-drops_2': {'actor': 'system'}, 'never-reconnects_1': {'actor': 'clock'}, 'never-reconnects_2': {'actor': 'system'}, 'time-up_1': {'actor': 'clock'}})
    x('uc-quiz-01', 'not-open-yet', 'start', 'The window has not opened.',   # prompted by L1 output (Quiz start: not-open)
      [('Opens the quiz.', 'It shows when it opens and the time limit; no Start.', S('Quiz start', 'not-open'))], ('fail', 'Not yet.'))
    # ---- quiz-02
    m.up('uc-quiz-02', personas=['ines', 'sam'])
    sp('uc-quiz-02', {'add': {'actor': 'ines', 'inputs': ['extra-time']}, 'apply': {'actor': 'system'}, 'see': {'actor': 'sam'},
        'from-university_1': {'actor': 'registration', 'viewer': 'ines'}, 'removed_1': {'actor': 'ines'}})
    x('uc-quiz-02', 'ta-view', 'add', 'A TA looks at the same student.',
      [('The TA opens the student in the roster.', 'They see that the student has extra time, not the reason, and cannot change it.', dict(S('Roster'), actor='tariq'))], ('ok', 'Seen, not changed.'))
    # ---- assign-01
    m.up('uc-assign-01', personas=['sam'])
    m.xdel('uc-assign-01', 'bad-file')   # asked once, in uc-sub-02
    sp('uc-assign-01', {'upload': {'include': 'uc-sub-02'}, 'submit': {'uses': ['mail']}, 'check': {'actor': 'system', 'uses': ['plagiarism']}})
    m.step('uc-assign-01', 'check')['action'] = 'The platform sends the work to the plagiarism service.'
    m.xp('uc-assign-01', {'service-down': {'answers': ['external:plagiarism@check']}})
    x('uc-assign-01', 'cannot-check', 'check', 'The plagiarism service cannot read the file (a scan of handwriting, a video, code).',
      [('The platform sends the work.', 'The service answers "not checkable"; the instructor sees that instead of a score.')], ('ok', 'Submitted; not checked.'), answers=['external:plagiarism@check'])
    # ---- assign-02
    m.up('uc-assign-02', personas=['sam', 'ines'])
    sp('uc-assign-02', {'ask': {'inputs': ['reason', 'new-date']}, 'grant': {'actor': 'ines', 'requires': 'teach', 'inputs': ['new-date']}, 'told': {'actor': 'sam'},
        'denied_1': {'actor': 'ines'}, 'no-answer_1': {'actor': 'clock', 'viewer': 'sam'}, 'unasked_1': {'actor': 'ines'}, 'granted-after-late_1': {'actor': 'ines'}, 'none-waiting_1': {'actor': 'ines'}})
    m.xp('uc-assign-02', {'no-answer': {'answers': ['silent:ines@grant']}})
    x('uc-assign-02', 'bad-date', 'ask', 'The date asked for is before the deadline or after the term ends.',
      [('Sends the request.', 'The date is refused with the range allowed.')], 'retry', answers=['input:new-date@ask'])
    # ---- grade-01
    m.up('uc-grade-01', personas=['tariq', 'ines'])
    sp('uc-grade-01', {'queue': {'actor': 'tariq'}, 'mark': {'inputs': ['feedback']}, 'release': {'actor': 'ines', 'requires': 'teach', 'uses': ['mail']},
        'ta-cannot-release_1': {'actor': 'tariq'}, 'regrade_1': {'actor': 'sam'}, 'regrade_2': {'actor': 'ines'}, 'under-case_1': {'actor': 'ines'}})
    m.xp('uc-grade-01', {'ta-cannot-release': {'answers': ['permission:teach@release']}})
    x('uc-grade-01', 'never-released', 'release', 'The instructor does not release the grades.',
      [('A week passes after grading was marked done.', 'The instructor is reminded; students see "grading done, not released".', dict(S('Email'), actor='clock', viewer='ines'))], 'retry', answers=['silent:ines@release'])
    # ---- grade-02
    m.up('uc-grade-02', personas=['ines'])
    sp('uc-grade-02', {'send': {'uses': ['records']}, 'accept': {'actor': 'records', 'viewer': 'ines'}, 'rejected_2': {'actor': 'ines'}, 'records-down_1': {'actor': 'system'}, 'change-after-sync_1': {'actor': 'ines', 'uses': ['records']}})
    m.xp('uc-grade-02', {'records-down': {'answers': ['external:records@accept', 'external:records@send']}, 'rejected': {'answers': ['external:records@accept']}})
    # ---- live-01
    m.up('uc-live-01', personas=['ines', 'sam'])
    sp('uc-live-01', {'schedule': {'actor': 'ines', 'inputs': ['time']}, 'remind': {'actor': 'clock', 'viewer': 'sam', 'uses': ['mail']}, 'join': {'actor': 'sam', 'uses': ['video']}, 'attend': {'uses': ['video']},
        'end': {'actor': 'ines', 'uses': ['video', 'captioner']}, 'missed_1': {'actor': 'sam'}})
    m.xp('uc-live-01', {'provider-down': {'answers': ['external:video@join']}, 'connection-lost': {'answers': ['external:video@attend']}, 'no-recording': {'answers': ['external:video@end']}, 'missed': {'answers': ['silent:sam@join']}})
    x('uc-live-01', 'instructor-absent', 'join', 'The instructor never starts the session.',
      [('Fifteen minutes pass in the waiting page.', 'Students are told the session has not started; the instructor is reminded.', dict(S('Session', 'waiting'), actor='clock'))], ('fail', 'No session.'))
    x('uc-live-01', 'leaves-early', 'attend', 'The student leaves before the end.',   # prompted by L1 output (backout@attend)
      [('Leaves the room.', 'Back on the session page with Rejoin; attendance records the minutes present.', S('Video room', to='Session', tostate='live'))], ('ok', 'Partly attended.'), answers=['backout@attend'])
    # ---- forum-01
    m.up('uc-forum-01', personas=['sam', 'tariq'])
    sp('uc-forum-01', {'post': {'actor': 'sam', 'inputs': ['question']}, 'reply': {'actor': 'sam#other'}, 'resolve': {'actor': 'sam', 'optional': True},
        'no-reply_1': {'actor': 'clock', 'viewer': 'tariq'}, 'flagged_1': {'actor': 'sam#other'}})
    m.xp('uc-forum-01', {'no-reply': {'answers': ['silent:sam#other@reply']}})
    x('uc-forum-01', 'wrong-answer', 'reply', 'A student\'s reply is wrong.',
      [('A TA replies with a correction and marks their own reply as endorsed.', 'The endorsed reply is shown first.', dict(S('Thread'), actor='tariq'))], 'next')
    x('uc-forum-01', 'never-resolved', 'resolve', 'The asker never marks an answer.',
      [('A TA marks the thread resolved.', 'It shows as resolved by staff.', dict(S('Thread', tostate='resolved'), actor='tariq'))], ('ok', 'Resolved by staff.'), answers=['backout@resolve'])
    # ---- forum-02
    m.up('uc-forum-02', personas=['sam', 'tariq', 'ines'])
    sp('uc-forum-02', {'flag': {'actor': 'sam#flagger', 'inputs': ['reason']}, 'queue': {'actor': 'tariq'}, 'hide': {'inputs': ['reason']}, 'notice': {'actor': 'sam'},
        'appeal_2': {'actor': 'ines'}, 'nobody-looks_1': {'actor': 'clock', 'viewer': 'ines'}, 'many-flags_1': {'actor': 'system'}, 'ta-post_1': {'actor': 'system', 'viewer': 'ines'}, 'queue-empty_1': {'actor': 'tariq'}})
    m.xp('uc-forum-02', {'nobody-looks': {'answers': ['silent:tariq@queue']}})
    # ---- integrity-01
    m.up('uc-integrity-01', personas=['ines', 'tariq', 'sam'])
    sp('uc-integrity-01', {'open': {'actor': 'ines', 'requires': 'teach', 'uses': ['mail']}, 'respond': {'actor': 'sam', 'inputs': ['response']}, 'decide': {'actor': 'ines', 'inputs': ['penalty']},
        'no-response_1': {'actor': 'clock', 'viewer': 'ines'}, 'appeal_1': {'actor': 'sam'}})
    m.xp('uc-integrity-01', {'no-response': {'answers': ['silent:sam@respond']}})
    x('uc-integrity-01', 'ta-finds-it', 'open', 'A TA is the one who sees the similarity.',
      [('The TA marks the submission for the instructor with a note.', 'The instructor is told; the TA cannot open a case.', dict(S('Similarity report'), actor='tariq'))], 'retry', answers=['permission:teach@open'])
