from layer1 import S

def T(*specs):
    """'obj: a>b>c' -> chained transitions; 'obj: >b' omits from."""
    out = []
    for sp in specs:
        o, _, chain = sp.partition(':')
        parts = [p.strip() for p in chain.split('>')]
        for a, b in zip(parts, parts[1:]):
            t = {'object': o.strip(), 'to': b}
            if a: t['from'] = a
            out.append(t)
    return {'transitions': out}

def apply(m):
    P = m.proj
    def obj(name, label, desc, states, trans, **kw):
        st = {}
        for s in states:
            st[s.rstrip('.')] = {'final': True} if s.endswith('.') else {}
        tr = []
        for t in trans:
            a, b, *rest = t
            d = {'from': a, 'to': b}
            if rest: d.update(rest[0])
            tr.append(d)
        P.setdefault('objects', {})[name] = dict(label=label, description=desc, states=st, transitions=tr, **kw)
    tm, ex = {'cause': 'timer'}, {'cause': 'external'}
    obj('course', 'Course', 'One course in one term', ['draft', 'published', 'ended'],
        [('none', 'draft'), ('draft', 'published'), ('published', 'draft'), ('draft', 'none'), ('published', 'ended', tm)])
    obj('module', 'Module', 'A dated part of a course', ['scheduled', 'released'],
        [('none', 'scheduled'), ('scheduled', 'released', tm), ('scheduled', 'scheduled')])
    obj('captions', 'Captions', 'Captions of one video', ['automatic', 'corrected', 'missing'],
        [('none', 'automatic'), ('none', 'missing'), ('automatic', 'corrected'), ('missing', 'corrected')])
    obj('enrolment', 'Enrolment', 'One student in one course', ['pending', 'requested', 'active', 'dropped', 'completed.'],
        [('none', 'active', {'cause': ['external', 'actor']}), ('none', 'pending', ex), ('pending', 'active'), ('none', 'requested'), ('requested', 'active'),
         ('active', 'dropped', {'cause': ['external', 'actor']}), ('dropped', 'active', ex), ('active', 'completed', tm)])
    obj('code', 'Invite code', 'A code that lets a student join', ['active', 'expired', 'used-up', 'revoked'],
        [('none', 'active'), ('active', 'expired', tm), ('active', 'used-up', {'cause': 'derived', 'on': 'object:enrolment:active'}), ('active', 'revoked')])
    obj('quiz', 'Quiz', 'A timed quiz with a window', ['draft', 'published', 'open', 'closed'],
        [('none', 'draft'), ('draft', 'published'), ('published', 'draft'), ('published', 'open', tm), ('open', 'closed', tm)])
    obj('attempt', 'Attempt', 'One student\'s go at a quiz', ['running', 'sealed', 'submitted', 'scored'],
        [('none', 'running'), ('running', 'submitted', {'cause': ['actor', 'timer']}), ('running', 'sealed', tm), ('sealed', 'submitted'), ('submitted', 'scored'), ('scored', 'scored')])
    obj('connection', 'Connection', 'Whether the device can reach the platform', ['online', 'offline'],
        [('online', 'offline', ex), ('offline', 'online', ex)], mode=True)
    obj('accommodation', 'Accommodation', 'Extra time for one student', ['active', 'removed'],
        [('none', 'active', {'cause': ['actor', 'external']}), ('active', 'removed')])
    obj('assignment', 'Assignment', 'Graded work with a deadline', ['draft', 'published', 'open', 'due', 'closed'],
        [('none', 'draft'), ('draft', 'published'), ('published', 'draft'), ('published', 'open', tm), ('open', 'due', tm), ('due', 'closed', tm), ('open', 'open')])
    obj('submission', 'Submission', 'One student\'s work for an assignment', ['draft', 'submitted', 'late'],
        [('none', 'draft'), ('draft', 'submitted'), ('draft', 'late'), ('submitted', 'submitted'), ('late', 'submitted')])
    obj('report', 'Similarity report', 'What the plagiarism service says about a submission', ['pending', 'ready', 'flagged', 'uncheckable'],
        [('none', 'pending'), ('pending', 'ready', ex), ('pending', 'flagged', ex), ('pending', 'uncheckable', ex)])
    obj('extension', 'Extension', 'A student\'s own deadline for one assignment', ['requested', 'granted', 'denied', 'withdrawn'],
        [('none', 'requested'), ('requested', 'granted'), ('requested', 'denied'), ('requested', 'withdrawn'), ('none', 'granted')])
    obj('grade', 'Grade', 'The grade of one submission', ['draft', 'released', 'withheld'],
        [('none', 'draft'), ('draft', 'released'), ('draft', 'withheld'), ('withheld', 'released'), ('released', 'released')])
    obj('final', 'Final grade', 'A student\'s grade for the course, as sent to records', ['computed', 'locked', 'synced', 'rejected'],
        [('none', 'computed'), ('computed', 'locked'), ('locked', 'synced', ex), ('locked', 'rejected', ex), ('rejected', 'locked'), ('synced', 'locked')])
    obj('session', 'Live session', 'A scheduled live class', ['scheduled', 'live', 'ended', 'recorded', 'no-recording', 'cancelled.'],
        [('none', 'scheduled'), ('scheduled', 'live'), ('live', 'ended'), ('ended', 'recorded', ex), ('ended', 'no-recording', ex), ('scheduled', 'cancelled')])
    obj('download', 'Download', 'A lecture stored on the phone', ['downloading', 'paused', 'stored', 'expired'],
        [('none', 'downloading'), ('downloading', 'stored'), ('downloading', 'paused', {'cause': 'derived', 'on': 'object:connection:offline'}), ('paused', 'downloading', {'cause': 'derived', 'on': 'object:connection:online'}),
         ('stored', 'expired', tm), ('stored', 'none'), ('expired', 'none')])
    obj('thread', 'Thread', 'A question and its replies', ['open', 'answered', 'resolved'],
        [('none', 'open'), ('open', 'answered'), ('answered', 'resolved'), ('resolved', 'answered')])
    obj('post', 'Post', 'One message in a thread', ['visible', 'flagged', 'hidden', 'deleted.'],
        [('none', 'visible'), ('visible', 'flagged'), ('flagged', 'hidden'), ('flagged', 'visible'), ('hidden', 'visible'), ('visible', 'visible'), ('visible', 'deleted')])
    obj('case', 'Integrity case', 'An allegation against one student about one piece of work', ['open', 'responded', 'no-response', 'upheld', 'dismissed', 'appealed', 'closed.'],
        [('none', 'open'), ('open', 'responded'), ('open', 'no-response', tm), ('responded', 'upheld'), ('no-response', 'upheld'), ('responded', 'dismissed'), ('no-response', 'dismissed'),
         ('upheld', 'appealed'), ('upheld', 'closed'), ('dismissed', 'closed')])

    sp, x, xp, up = m.sp, m.ext, m.xp, m.up
    def st(ucid, **objs): up(ucid, start={'objects': objs})
    def xs(**objs): return {'start': {'objects': objs}}
    AFTER = {'mode': 'after'}

    st('uc-course-01', course='none')
    sp('uc-course-01', {'create': T('course: none>draft'), 'module': T('module: none>scheduled'), 'process': T('captions: none>automatic'), 'publish': T('course: draft>published'),
        'captions-wrong_1': T('captions: automatic>corrected'), 'no-speech_1': T('captions: none>missing'), 'change-after-publish_1': T('module: scheduled>scheduled')})
    xp('uc-course-01', {'captions-wrong': dict(AFTER), 'change-after-publish': dict(AFTER)})
    x('uc-course-01', 'unpublish', 'publish', 'The instructor published too early and takes it back.',
      [('Unpublishes the course.', 'Students no longer see it; anything they already did is kept.', dict(S('Course editor', 'published', tostate='outline'), **T('course: published>draft')))], ('ok', 'Draft again.'), mode='after')

    st('uc-course-02', assignment='none')
    sp('uc-course-02', {'new': T('assignment: none>draft'), 'publish': T('assignment: draft>published'), 'change-after-submissions_2': T('assignment: open>open')})
    xp('uc-course-02', {'change-after-submissions': dict(AFTER, **xs(assignment='open'))})
    st('uc-course-03', quiz='none')
    sp('uc-course-03', {'new': T('quiz: none>draft'), 'publish': T('quiz: draft>published'), 'wrong-question_1': T('attempt: scored>scored')})
    xp('uc-course-03', {'wrong-question': dict(AFTER, **xs(quiz='closed', attempt='scored'))})
    st('uc-course-04', course='ended')
    sp('uc-course-04', {'confirm': T('course#new: none>draft'), 'long-copy_1': T('course#new: none>draft'), 'dangling_1': T('course#new: none>draft')})

    st('uc-enrol-01', course='published', enrolment='none')
    sp('uc-enrol-01', {'roster': T('enrolment: none>active'), 'no-account_1': T('enrolment: none>pending'), 'removed-from-roster_1': T('enrolment: active>dropped')})
    xp('uc-enrol-01', {'not-published': xs(course='draft'), 'removed-from-roster': xs(enrolment='active')})
    st('uc-enrol-02', course='published', enrolment='none', code='none')
    sp('uc-enrol-02', {'code': T('code: none>active'), 'confirm': T('enrolment: none>active'), 'needs-approval_1': T('enrolment: none>requested'), 'needs-approval_2': T('enrolment: requested>active')})
    xp('uc-enrol-02', {'expired-code': xs(code='expired'), 'already-enrolled': xs(enrolment='active'), 'both-ways': dict(AFTER)})
    x('uc-enrol-02', 'code-revoked', 'enter', 'The code leaked and the instructor revoked it.',
      [('Enters the code.', 'The code is no longer valid; students who already joined with it stay.', S('Join course', tostate='expired'))], ('fail', 'Not enrolled.'), start={'objects': {'code': 'revoked'}})
    st('uc-enrol-03', enrolment='active')
    sp('uc-enrol-03', {'drop': T('enrolment: active>dropped'), 're-enrol_1': T('enrolment: dropped>active'), 'code-student_1': T('enrolment: active>dropped'), 'instructor-removes_1': T('enrolment: active>dropped')})
    xp('uc-enrol-03', {'mid-quiz': xs(attempt='running'), 're-enrol': dict(AFTER), 'opens-old-link': dict(AFTER), 'forum-posts': xs(post='visible')})

    st('uc-learn-01', module='released', enrolment='active', captions='automatic')
    sp('uc-learn-01', {'open': {'objects': ['module']}, 'play': {'objects': ['captions']}})
    xp('uc-learn-01', {'not-released': xs(module='scheduled'), 'captions-not-ready': xs(captions='none')})
    st('uc-learn-02', module='released', enrolment='active', download='none', connection='online')
    sp('uc-learn-02', {'download': T('download: none>downloading>stored'), 'watch': T('connection: online>offline'), 'sync': T('connection: offline>online'),
        'download-interrupted_1': T('download: none>downloading>paused', 'connection: online>offline'), 'dropped-meanwhile_1': T('connection: online>offline')})
    xp('uc-learn-02', {'download-expired': xs(download='expired'), 'dropped-meanwhile': xs(enrolment='dropped'), 'nothing-downloaded': xs(download='none')})
    x('uc-learn-02', 'frees-space', 'watch', 'The student deletes a download to make room.',
      [('Swipes the lecture away in Downloads.', 'It is removed from the phone; progress is kept.', dict(S('Downloads'), **T('download: stored>none')))], ('ok', 'Removed.'))

    st('uc-quiz-01', quiz='open', attempt='none', enrolment='active', connection='online', accommodation='none')
    sp('uc-quiz-01', {'start': T('attempt: none>running'), 'submit': T('attempt: running>submitted'), 'score': T('attempt: submitted>scored'),
        'connection-drops_1': T('connection: online>offline'), 'connection-drops_2': T('connection: offline>online'),
        'never-reconnects_1': T('attempt: running>sealed'), 'never-reconnects_2': T('attempt: sealed>submitted', 'connection: offline>online'), 'time-up_1': T('attempt: running>submitted')})
    xp('uc-quiz-01', {'never-reconnects': xs(connection='offline'), 'extra-time': xs(accommodation='active'), 'window-closed': xs(quiz='closed'), 'not-open-yet': xs(quiz='published'), 'no-attempts': xs(attempt='scored')})
    st('uc-quiz-02', accommodation='none', enrolment='active')
    sp('uc-quiz-02', {'add': T('accommodation: none>active'), 'from-university_1': T('accommodation: none>active'), 'removed_1': T('accommodation: active>removed')})
    xp('uc-quiz-02', {'mid-attempt': xs(attempt='running'), 'removed': dict(AFTER)})

    st('uc-assign-01', assignment='open', submission='none', enrolment='active', extension='none', report='none')
    sp('uc-assign-01', {'upload': T('submission: none>draft'), 'submit': T('submission: draft>submitted'), 'check': T('report: none>pending>ready'),
        'late_2': T('submission: draft>late'), 'resubmit_1': T('submission: submitted>submitted'), 'service-down_1': T('report: none>pending'),
        'cannot-check_1': T('report: none>pending>uncheckable'), 'high-similarity_1': T('report: none>pending>flagged')})
    xp('uc-assign-01', {'late': xs(assignment='due'), 'closed': xs(assignment='closed'), 'has-extension': xs(extension='granted'), 'not-open': xs(assignment='published'), 'resubmit': dict(AFTER)})
    st('uc-assign-02', assignment='open', extension='none', submission='none')
    sp('uc-assign-02', {'ask': T('extension: none>requested'), 'grant': T('extension: requested>granted'), 'denied_1': T('extension: requested>denied'), 'no-answer_1': T('assignment: open>due'),
        'unasked_1': T('extension: none>granted'), 'granted-after-late_1': T('extension: requested>granted', 'submission: late>submitted')})
    xp('uc-assign-02', {'after-submitting': xs(submission='submitted'), 'granted-after-late': xs(submission='late'), 'none-waiting': xs(extension='withdrawn')})
    x('uc-assign-02', 'withdraws', 'ask', 'The student no longer needs it and withdraws the request.',
      [('Withdraws the request.', 'It leaves the instructor\'s list; the normal deadline stands.', dict(S('Extension request', 'waiting', to='Assignment'), **T('extension: requested>withdrawn')))], ('ok', 'Withdrawn.'), mode='after')

    st('uc-grade-01', assignment='due', submission='submitted', report='ready', grade='none')
    sp('uc-grade-01', {'mark': T('grade: none>draft'), 'release': T('grade: draft>released'), 'regrade_2': T('grade: released>released'), 'under-case_1': T('grade: draft>withheld')})
    xp('uc-grade-01', {'no-submission': xs(submission='none'), 'report-pending': xs(report='pending'), 'regrade': dict(AFTER), 'under-case': xs(case='open')})
    st('uc-grade-02', course='ended', final='none')
    sp('uc-grade-02', {'review': T('final: none>computed'), 'send': T('final: computed>locked'), 'accept': T('final: locked>synced'),
        'rejected_1': T('final: locked>rejected'), 'rejected_2': T('final: rejected>locked'), 'change-after-sync_1': T('final: synced>locked'),
        'held-grade_1': T('final: computed>locked'), 'past-deadline_1': T('final: computed>locked')})
    xp('uc-grade-02', {'change-after-sync': dict(AFTER), 'held-grade': xs(case='open')})

    # live: modelling the session showed the main scenario had no step where the instructor starts it
    st('uc-live-01', session='none')
    m.insert('uc-live-01', 'join', dict(id='begin', actor='ines', action='The instructor starts the session.', response='The room opens for everyone waiting.', uses=['video'], **S('Session', 'scheduled', to='Video room'), **T('session: scheduled>live')))
    m.step('uc-live-01', 'end')['uses'] = ['video']
    m.step('uc-live-01', 'end')['response'] = 'The room closes for everyone.'
    m.ucs['uc-live-01']['steps'].append(dict(id='recording', actor='video', viewer='sam', action='The video provider delivers the recording.', response='It is posted to the module with automatic captions.', uses=['captioner'], **S('Session', 'ended', tostate='recording'), **T('session: ended>recorded')))
    sp('uc-live-01', {'schedule': T('session: none>scheduled'), 'end': T('session: live>ended'), 'no-recording_1': dict(T('session: ended>no-recording'), actor='video', viewer='ines')})
    xp('uc-live-01', {'not-started': xs(session='scheduled'), 'instructor-absent': xs(session='scheduled'), 'no-recording': {'at': 'recording', 'answers': ['external:video@recording']},
        'recording-ready': {'at': 'recording', 'mode': 'after'}, 'missed': xs(session='ended')})
    x('uc-live-01', 'cancelled', 'begin', 'The instructor cancels the session.',
      [('Cancels it with a note.', 'Students are told; the calendar shows it as cancelled.', dict(S('Session scheduler', to='Course editor'), **T('session: scheduled>cancelled')))], ('fail', 'No session.'))

    st('uc-forum-01', thread='none', post='none')
    sp('uc-forum-01', {'post': T('thread: none>open', 'post: none>visible'), 'reply': T('post#reply: none>visible', 'thread: open>answered'), 'resolve': T('thread: answered>resolved'),
        'edit-delete_1': T('post: visible>visible'), 'flagged_1': T('post: visible>flagged'), 'never-resolved_1': T('thread: answered>resolved'),
        'anonymous_1': T('thread: none>open', 'post: none>visible'), 'wrong-answer_1': T('post#correction: none>visible')})
    xp('uc-forum-01', {'edit-delete': dict(AFTER), 'flagged': dict(AFTER), 'wrong-answer': dict(AFTER)})
    st('uc-forum-02', post='visible')
    sp('uc-forum-02', {'flag': T('post: visible>flagged'), 'hide': T('post: flagged>hidden'), 'post-is-fine_1': T('post: flagged>visible'), 'escalate_1': T('post: flagged>hidden'),
        'appeal_2': T('post: hidden>visible'), 'many-flags_1': T('post: visible>flagged>hidden')})
    xp('uc-forum-02', {'appeal': dict(AFTER)})

    st('uc-integrity-01', submission='submitted', report='flagged', grade='draft', case='none', enrolment='active')
    sp('uc-integrity-01', {'open': T('case: none>open', 'grade: draft>withheld'), 'respond': T('case: open>responded'), 'decide': T('case: responded>upheld', 'grade: withheld>released'), 'close': T('case: upheld>closed'),
        'dismissed_1': T('case: responded>dismissed', 'grade: withheld>released'), 'no-response_1': T('case: open>no-response'), 'appeal_1': T('case: upheld>appealed')})
    xp('uc-integrity-01', {'appeal': dict(AFTER), 'student-dropped': xs(enrolment='dropped'), 'grade-already-sent': xs(final='synced')})
