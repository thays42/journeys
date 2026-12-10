def S(screen=None, state=None, to=None, tostate=None, **kw):
    d = {}
    if screen: d['screen'] = screen
    if state: d['screenState'] = state
    if to or tostate:
        d['ends'] = {'screen': to or screen}
        if tostate: d['ends']['screenState'] = tostate
    d.update(kw)
    return d

def apply(m):
    P = m.proj
    P['surfaces'] = {'web': {'label': 'Web'}, 'phone': {'label': 'Phone app'}}
    P['screens'] = {}
    def sc(name, states, surface='web', **kw):
        st = {}
        for i, s in enumerate(states):
            d = {}
            if s.endswith('!'): s = s[:-1]; d['ask'] = False
            if i == 0: d['default'] = True
            st[s] = d
        P['screens'][name] = dict(surface=surface, states=st, **kw)
    # instructor
    sc('Teaching list', ['courses', 'none'])
    sc('Course editor', ['outline', 'new', 'published', 'publish-warning'])
    sc('Module editor', ['module', 'date-refused'])
    sc('Video upload', ['pick', 'uploading!', 'processing!', 'failed', 'ready'])
    sc('Caption editor', ['captions', 'generating'])
    sc('Assignment editor', ['brief', 'dates', 'dates-refused', 'has-submissions', 'published'])
    sc('Rubric builder', ['rubric', 'total-differs'])
    sc('Quiz editor', ['questions', 'settings', 'no-answer-key', 'window-warning', 'published'])
    sc('Quiz preview', ['attempt'])
    sc('Quiz results', ['results', 'rescored'])
    sc('Copy course', ['what', 'dates', 'dates-marked', 'copying', 'needs-attention'], kind='confirm')
    sc('Invite codes', ['codes', 'none'])
    sc('Roster', ['students', 'requests-waiting', 'student-dropped'])
    sc('Student panel', ['student', 'accommodation', 'accommodation-university'])
    sc('Extension requests', ['requests', 'none'])
    sc('Grading queue', ['submissions', 'nothing-submitted', 'all-graded', 'regrade-requests'])
    sc('Grading view', ['submission', 'no-submission', 'report-pending', 'someone-else', 'graded'])
    sc('Gradebook', ['grades', 'gaps', 'locked-waiting', 'synced', 'rejected', 'grade-change'])
    sc('Session scheduler', ['form'])
    sc('Moderation queue', ['flags', 'none'])
    sc('Case file', ['open', 'responded', 'no-response', 'decided', 'under-appeal', 'closed'])
    # student
    sc('Dashboard', ['courses', 'none'])
    sc('Course home', ['modules', 'not-published', 'access-ended'])
    sc('Join course', ['enter-code', 'no-match', 'expired', 'confirm', 'waiting-approval', 'already-in'])
    sc('Module', ['items', 'locked'])
    sc('Player', ['playing', 'captions', 'captions-pending', 'resume', 'low-quality', 'complete'])
    sc('Lecture', ['lecture', 'data-prompt', 'downloading!', 'no-space'], surface='phone')
    sc('Downloads', ['list', 'none', 'expired'], surface='phone')
    sc('Offline player', ['playing', 'captions'], surface='phone')
    sc('Quiz start', ['rules', 'not-open', 'closed', 'no-attempts', 'own-time', 'in-progress'])
    sc('Quiz attempt', ['question', 'offline', 'time-low', 'moved', 'sealed'])
    sc('Quiz submit', ['confirm', 'unanswered'], kind='confirm')
    sc('Quiz result', ['score', 'later'])
    sc('Assignment', ['brief', 'not-open', 'draft', 'submitted', 'late-open', 'closed', 'own-deadline', 'graded', 'withheld'])
    sc('Submit confirm', ['confirm', 'late-penalty'], kind='confirm')
    sc('Extension request', ['form', 'waiting', 'granted', 'denied'])
    sc('Session', ['scheduled', 'waiting', 'live', 'ended', 'recording', 'error'])
    sc('Forum', ['threads', 'none'])
    sc('New post', ['form', 'similar', 'describe-image'])
    sc('Thread', ['open', 'resolved', 'post-hidden', 'unanswered'])
    sc('Flag post', ['reason'], kind='prompt')
    sc('Notice', ['hidden', 'appealed', 'restored'])
    sc('My case', ['allegation', 'responded', 'outcome', 'under-appeal'])
    sc('Similarity report', ['report', 'pending'])
    # outside
    sc('Email', ['message'], external=True)
    sc('Video room', ['room'], external=True)
    sc('University registration', ['page'], external=True)

    sp, x = m.sp, m.ext
    sp('uc-course-01', {
        'create': S('Teaching list', to='Course editor', tostate='new'),
        'module': S('Course editor', 'new', to='Module editor'),
        'video': S('Video upload', to='Video upload', tostate='ready'),
        'reading': S('Module editor', to='Course editor'),
        'publish': S('Course editor', tostate='published'),
        'upload-fail_1': S('Video upload', tostate='failed'),
        'captions-wrong_1': S('Caption editor'),
        'empty-module_1': S('Course editor', tostate='publish-warning'),
        'date-outside-term_1': S('Module editor', tostate='date-refused'),
        'change-after-publish_1': S('Course editor', 'published', to='Module editor')})
    sp('uc-course-02', {
        'new': S('Course editor', to='Assignment editor'),
        'rubric': S('Rubric builder', to='Assignment editor'),
        'dates': S('Assignment editor', 'dates'),
        'check': S('Assignment editor', 'dates'),
        'publish': S('Assignment editor', tostate='published'),
        'rubric-total_1': S('Rubric builder', tostate='total-differs'),
        'no-rubric_1': S('Assignment editor'),
        'bad-dates_1': S('Assignment editor', 'dates', tostate='dates-refused'),
        'change-after-submissions_1': S('Assignment editor', 'published', tostate='has-submissions'),
        'change-after-submissions_2': S('Assignment editor', 'has-submissions', tostate='published')})
    sp('uc-course-03', {
        'new': S('Course editor', to='Quiz editor'),
        'time': S('Quiz editor', 'settings'),
        'preview': S('Quiz preview', to='Quiz editor'),
        'publish': S('Quiz editor', tostate='published'),
        'no-answer-key_1': S('Quiz editor', tostate='no-answer-key'),
        'window-too-short_1': S('Quiz editor', 'settings', tostate='window-warning'),
        'wrong-question_1': S('Quiz results', tostate='rescored')})
    sp('uc-course-04', {
        'pick': S('Teaching list', to='Copy course'),
        'choose': S('Copy course'),
        'shift': S('Copy course', tostate='dates'),
        'confirm': S('Copy course', 'dates', to='Course editor', tostate='new'),
        'date-on-holiday_1': S('Copy course', tostate='dates-marked'),
        'date-on-holiday_2': S('Copy course', 'dates-marked', tostate='dates'),
        'long-copy_1': S('Copy course', 'dates', tostate='copying'),
        'not-their-course_1': S('Teaching list'),
        'dangling_1': S('Copy course', 'dates', to='Course editor', tostate='needs-attention' and None)})
    m.step('uc-course-04', 'dangling_1')['ends'] = {'screen': 'Copy course', 'screenState': 'needs-attention'}
    sp('uc-enrol-01', {
        'roster': S(),
        'tell': S('Email'),
        'open': S('Dashboard', to='Course home'),
        'not-published_1': S('Dashboard', to='Course home', tostate='not-published'),
        'late-roster_1': S('Dashboard', 'none')})
    sp('uc-enrol-02', {
        'code': S('Invite codes'),
        'enter': S('Join course', tostate='confirm'),
        'confirm': S('Join course', 'confirm', to='Course home'),
        'bad-code_1': S('Join course', tostate='no-match'),
        'expired-code_1': S('Join course', tostate='expired'),
        'already-enrolled_1': S('Join course', tostate='already-in'),
        'needs-approval_1': S('Join course', 'confirm', tostate='waiting-approval'),
        'needs-approval_2': S('Roster', 'requests-waiting', to='Roster'),
        'both-ways_1': S('Roster')})
    sp('uc-enrol-03', {
        'drop': S(),
        'lock': S('Dashboard'),
        'roster': S('Roster', 'student-dropped'),
        'mid-quiz_1': S('Quiz attempt'),
        're-enrol_1': S('Dashboard'),
        'code-student_1': S('Course home', to='Dashboard'),
        'forum-posts_1': S('Thread'),
        'instructor-removes_1': S('Roster', tostate='student-dropped')})
    sp('uc-learn-01', {
        'open': S('Module', to='Player'),
        'play': S('Player'),
        'finish': S('Player', tostate='complete'),
        'not-released_1': S('Course home', to='Module', tostate='locked'),
        'captions-on_1': S('Player', tostate='captions'),
        'captions-not-ready_1': S('Player', tostate='captions-pending'),
        'resume_1': S('Module', to='Player', tostate='resume'),
        'slow_1': S('Player', tostate='low-quality')})
    sp('uc-learn-02', {
        'download': S('Lecture', to='Downloads'),
        'watch': S('Downloads', to='Offline player'),
        'sync': S('Offline player'),
        'no-space_1': S('Lecture', tostate='no-space'),
        'on-mobile-data_1': S('Lecture', tostate='data-prompt'),
        'download-interrupted_1': S('Lecture', tostate='downloading'),
        'download-expired_1': S('Downloads', 'expired'),
        'dropped-meanwhile_1': S('Downloads', to='Offline player')})
    sp('uc-quiz-01', {
        'start': S('Quiz start', to='Quiz attempt'),
        'answer': S('Quiz attempt'),
        'submit': S('Quiz attempt', to='Quiz submit'),
        'score': S('Quiz result'),
        'connection-drops_1': S('Quiz attempt', tostate='offline'),
        'connection-drops_2': S('Quiz attempt', 'offline', to='Quiz attempt'),
        'never-reconnects_1': S('Quiz attempt', 'offline', tostate='sealed'),
        'never-reconnects_2': S('Quiz attempt', 'sealed', to='Quiz result', tostate='later'),
        'time-up_1': S('Quiz attempt', to='Quiz result'),
        'extra-time_1': S('Quiz start', 'own-time', to='Quiz attempt'),
        'window-closed_1': S('Quiz start', 'closed'),
        'no-attempts_1': S('Quiz start', 'no-attempts'),
        'closes-browser_1': S('Quiz start', 'in-progress', to='Quiz attempt'),
        'second-device_1': S('Quiz start', 'in-progress', to='Quiz attempt', views=[{'screen': 'Quiz attempt', 'screenState': 'moved'}]),
        'unanswered_1': S('Quiz attempt', to='Quiz submit', tostate='unanswered')})
    sp('uc-quiz-02', {
        'add': S('Roster', to='Student panel', tostate='accommodation'),
        'apply': S(),
        'see': S('Quiz start', 'own-time'),
        'mid-attempt_1': S('Quiz attempt'),
        'from-university_1': S('Student panel', 'accommodation-university'),
        'past-window_1': S('Quiz start', 'own-time'),
        'removed_1': S('Student panel', 'accommodation', tostate='student')})
    sp('uc-assign-01', {
        'open': S('Module', to='Assignment'),
        'upload': S('Assignment', tostate='draft'),
        'submit': S('Assignment', 'draft', to='Submit confirm'),
        'check': S('Assignment', 'submitted'),
        'late_1': S('Assignment', 'late-open', to='Submit confirm', tostate='late-penalty'),
        'late_2': S('Submit confirm', 'late-penalty', to='Assignment', tostate='submitted'),
        'closed_1': S('Assignment', 'closed'),
        'has-extension_1': S('Assignment', 'own-deadline', to='Submit confirm'),
        'bad-file_1': S('Assignment'),
        'resubmit_1': S('Assignment', 'submitted', to='Submit confirm'),
        'service-down_1': S('Assignment', 'submitted'),
        'high-similarity_1': S('Assignment', 'submitted'),
        'not-open_1': S('Module', to='Assignment', tostate='not-open')})
    sp('uc-assign-02', {
        'ask': S('Assignment', to='Extension request', tostate='waiting'),
        'grant': S('Extension requests'),
        'told': S('Assignment', 'own-deadline'),
        'denied_1': S('Extension requests', views=[{'screen': 'Extension request', 'screenState': 'denied'}]),
        'no-answer_1': S('Extension request', 'waiting'),
        'unasked_1': S('Roster'),
        'after-submitting_1': S('Assignment', 'submitted', to='Extension request', tostate='waiting'),
        'granted-after-late_1': S('Extension requests')})
    sp('uc-grade-01', {
        'queue': S('Grading queue'),
        'mark': S('Grading view', tostate='graded'),
        'rest': S('Grading view', to='Grading queue', tostate='all-graded'),
        'release': S('Grading queue', 'all-graded', views=[{'screen': 'Assignment', 'screenState': 'graded'}]),
        'no-submission_1': S('Grading view', 'no-submission'),
        'report-pending_1': S('Grading view', 'report-pending'),
        'someone-else-grading_1': S('Grading view', 'someone-else'),
        'waive-penalty_1': S('Grading view'),
        'ta-cannot-release_1': S('Grading queue', 'all-graded'),
        'regrade_1': S('Assignment', 'graded'),
        'regrade_2': S('Grading queue', 'regrade-requests', to='Grading view'),
        'under-case_1': S('Grading queue', 'all-graded', views=[{'screen': 'Assignment', 'screenState': 'withheld'}])})
    sp('uc-grade-02', {
        'review': S('Gradebook'),
        'send': S('Gradebook', tostate='locked-waiting'),
        'accept': S('Gradebook', 'locked-waiting', tostate='synced'),
        'missing-grades_1': S('Gradebook', 'gaps', to='Gradebook'),
        'rejected_1': S('Gradebook', 'locked-waiting', tostate='rejected'),
        'rejected_2': S('Gradebook', 'rejected', tostate='locked-waiting'),
        'records-down_1': S('Gradebook', 'locked-waiting'),
        'change-after-sync_1': S('Gradebook', 'synced', tostate='grade-change'),
        'held-grade_1': S('Gradebook', tostate='locked-waiting'),
        'past-deadline_1': S('Gradebook', tostate='locked-waiting')})
    sp('uc-live-01', {
        'schedule': S('Session scheduler', to='Course editor'),
        'remind': S('Email'),
        'join': S('Session', 'live', to='Video room'),
        'attend': S('Video room'),
        'end': S('Video room', to='Session', tostate='ended'),
        'not-started_1': S('Session', 'scheduled', tostate='waiting'),
        'provider-down_1': S('Session', 'live', tostate='error'),
        'mic-denied_1': S('Video room'),
        'missed_1': S('Session', 'ended', tostate='recording'),
        'live-captions_1': S('Video room'),
        'connection-lost_1': S('Video room', to='Session', tostate='live'),
        'no-recording_1': S('Video room', to='Session', tostate='ended')})
    sp('uc-forum-01', {
        'post': S('Forum', to='Thread'),
        'reply': S('Thread'),
        'resolve': S('Thread', tostate='resolved'),
        'similar-exists_1': S('New post', tostate='similar'),
        'anonymous_1': S('New post', to='Thread'),
        'no-reply_1': S('Thread', 'unanswered'),
        'edit-delete_1': S('Thread'),
        'flagged_1': S('Thread', to='Flag post'),
        'image-no-alt_1': S('New post', tostate='describe-image')})
    sp('uc-forum-02', {
        'flag': S('Thread', to='Flag post'),
        'queue': S('Moderation queue'),
        'hide': S('Moderation queue', to='Thread', tostate='post-hidden'),
        'notice': S('Notice'),
        'post-is-fine_1': S('Moderation queue'),
        'escalate_1': S('Moderation queue'),
        'appeal_1': S('Notice', tostate='appealed'),
        'appeal_2': S('Moderation queue', views=[{'screen': 'Notice', 'screenState': 'restored'}]),
        'nobody-looks_1': S('Email'),
        'many-flags_1': S('Thread', 'post-hidden'),
        'ta-post_1': S('Moderation queue')})
    sp('uc-integrity-01', {
        'open': S('Similarity report', to='Case file'),
        'respond': S('My case', tostate='responded'),
        'decide': S('Case file', 'responded', tostate='decided'),
        'close': S('Case file', 'decided', tostate='closed'),
        'dismissed_1': S('Case file', 'responded', tostate='closed'),
        'no-response_1': S('Case file', 'no-response'),
        'appeal_1': S('My case', 'outcome', tostate='under-appeal'),
        'student-dropped_1': S('Email', to='My case'),
        'grade-already-sent_1': S('Case file', 'responded', tostate='decided'),
        'two-students_1': S('Similarity report', to='Case file')})

    # ---- extensions written at this pass (thinking screen by screen, before running the script)
    x('uc-course-01', 'no-courses', 'create', 'The instructor has no course in the teaching list for the term.',
      [('Opens the teaching list.', 'It is empty; it says courses come from the university and who to ask.', S('Teaching list', 'none'))], ('fail', 'Nothing to build.'))
    x('uc-grade-01', 'nothing-submitted', 'queue', 'Nobody has submitted.',
      [('Opens the queue.', 'It is empty, with the deadline and the number of students who have not submitted.', S('Grading queue', 'nothing-submitted'))], ('fail', 'Nothing to grade.'))
    x('uc-quiz-01', 'time-low', 'answer', 'Five minutes are left.',
      [('Keeps answering.', 'The timer changes colour and the time left is announced once, also to a screen reader.', S('Quiz attempt', tostate='time-low'))], 'next')
    x('uc-enrol-02', 'no-codes-yet', 'code', 'The instructor has made no codes before.',
      [('Opens invite codes.', 'An empty page explains what a code is for.', S('Invite codes', 'none', tostate='codes'))], 'next')
    x('uc-forum-01', 'first-post', 'post', 'The forum has no threads yet.',
      [('Opens the forum.', 'An empty forum invites the first question.', S('Forum', 'none', to='New post'))], 'next')
    x('uc-forum-02', 'queue-empty', 'queue', 'The flag was already dealt with by another TA.',
      [('Opens the queue.', 'Nothing is waiting.', S('Moderation queue', 'none'))], ('ok', 'Already done.'))
    x('uc-assign-02', 'none-waiting', 'grant', 'The student withdrew the request before the instructor looked.',
      [('Opens extension requests.', 'There are none.', S('Extension requests', 'none'))], ('fail', 'Withdrawn.'))
    x('uc-live-01', 'recording-ready', 'end', 'The student comes back for the recording.',
      [('Opens the session later.', 'The recording plays from the session page.', S('Session', 'recording', to='Player'))], ('ok', 'Watched again.'))
    x('uc-learn-02', 'nothing-downloaded', 'watch', 'The student opens Downloads with nothing in it.',
      [('Opens Downloads.', 'Empty; it says downloads must be made while online.', S('Downloads', 'none'))], ('fail', 'Nothing to watch.'))
