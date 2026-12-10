"""Triage: extensions the script's questions asked for, rules, decisions."""
from layer1 import S
from layer3 import T

def apply(m):
    P = m.proj
    sp, x, xp = m.sp, m.ext, m.xp
    def addstep(u_, e_, step):
        [e for e in m.ucs[u_]['extensions'] if e['id'] == e_][0]['steps'].append(step)
    # ---- extensions for real questions the passes raised
    x('uc-enrol-03', 'drop-not-reported', 'drop', 'The student dropped but the registration system has not said so.',
      [('Nothing arrives.', 'The student keeps access and deadlines; when the drop arrives with its date, work after that date is marked "after drop" and left out of grades.', dict(S('Roster'), actor='registration', viewer='ines'))], ('ok', 'Dropped late, backdated.'), answers=['external:registration@drop'])
    x('uc-integrity-01', 'never-decided', 'decide', 'The instructor does not decide.',
      [('Fourteen days pass.', 'The instructor is reminded and the department is told; the grade stays withheld and the final grade is sent as pending.', dict(S('Email'), actor='clock', viewer='ines'))], 'retry', answers=['silent:ines@decide'])
    x('uc-course-01', 'date-passes-in-draft', 'publish', 'A module\'s release date passes while the course is still a draft.',
      [('The date passes.', 'Nothing opens. The publish dialog will say which modules open at once.', dict(S('Course editor'), actor='clock', viewer='ines', **T('module: scheduled>released')))], 'retry')
    x('uc-course-01', 'delete-draft', 'module', 'The instructor abandons the draft.',
      [('Deletes the draft course.', 'Asked to confirm; the course returns to the teaching list as not built.', dict(S('Course editor', to='Teaching list'), **T('course: draft>none')))], ('fail', 'Deleted.'))
    addstep('uc-course-01', 'no-speech', dict(id='no-speech_2', actor='ines', action='Uploads a caption file.', response='The captions are attached and marked as supplied.', **S('Caption editor'), **T('captions: missing>corrected')))
    x('uc-course-04', 'still-running', 'pick', 'The course being copied is still running.',
      [('Chooses Copy to a new term.', 'Allowed; the copy is of the content as it is now, and later changes are not carried over.', S('Teaching list', to='Copy course'))], 'next', start={'objects': {'course': 'published'}})
    x('uc-course-03', 'edit-while-open', 'publish', 'The instructor edits the quiz when its window is open.',
      [('Opens the quiz editor.', 'With attempts in progress only typos and the answer key can change; time limit and questions are locked.', S('Quiz editor', 'published'))], ('ok', 'Edited within limits.'), mode='after', start={'objects': {'quiz': 'open'}})
    addstep('uc-enrol-01', 'no-account', dict(id='no-account_2', actor='sam', action='The student signs in for the first time.', response='The waiting enrolment becomes active.', **S('Dashboard'), **T('enrolment: pending>active')))
    xp('uc-enrol-01', {'no-account': {'end': {'rejoin': 'open'}}})
    x('uc-enrol-02', 'revokes', 'code', 'The code leaks and the instructor revokes it.',
      [('Revokes the code.', 'It stops working; students already in stay.', dict(S('Invite codes'), **T('code: active>revoked')))], ('ok', 'Revoked.'), mode='after')
    x('uc-assign-01', 'deadline-during-upload', 'submit', 'The connection fails as the student submits at the deadline.',
      [('Submits.', 'The attempt is timed from when Submit was pressed; if it reaches the platform within ten minutes it counts as on time.', dict(S('Assignment', 'draft'), **T('submission: draft>submitted')))], 'next', on='condition:offline')
    x('uc-forum-02', 'author-deletes', 'flag', 'The author deletes the post before a moderator looks.',
      [('The author deletes it.', 'It leaves the thread; moderators can still read it in the queue.', dict(S('Thread'), actor='sam', **T('post: visible>deleted')))], ('ok', 'Gone from the thread.'))
    x('uc-live-01', 'cannot-start', 'begin', 'The video provider is down when the instructor starts.',
      [('Starts the session.', 'It cannot start; the instructor can try again or move the session; students are told.', S('Session', 'scheduled', tostate='error'))], ('fail', 'No session.'), answers=['external:video@begin'])
    xp('uc-enrol-02', {'expired-code': {'answers': ['object:code:used-up']}, 'both-ways': {'on': 'condition:enrolment-kind=registered'}})
    xp('uc-forum-01', {'edit-delete': {'answers': ['after:post:deleted']}, 'never-resolved': {'answers': ['backout@resolve', 'silent:sam@resolve']}})
    xp('uc-forum-02', {'many-flags': {'answers': ['object:post:flagged']}})
    xp('uc-live-01', {'missed': {'answers': ['silent:sam@join', 'backout@remind']}, 'instructor-absent': {'answers': ['silent:ines@begin']}})
    # ---- screens
    sp('uc-assign-02', {'ask': S('Extension request', tostate='waiting'), 'grant': dict(S('Extension requests'), views=[{'viewer': 'sam', 'screen': 'Extension request', 'screenState': 'granted'}])})
    sp('uc-integrity-01', {'appeal_1': dict(S('My case', 'outcome', tostate='under-appeal'), views=[{'viewer': 'ines', 'screen': 'Case file', 'screenState': 'under-appeal'}])})
    sp('uc-grade-01', {'report-pending_1': dict(S('Grading view', 'report-pending'), views=[{'screen': 'Similarity report', 'screenState': 'pending'}])})
    del P['screens']['Video upload']['states']['failed']
    P['screens']['Offline player']['states']['captions']['ask'] = False
    # ---- objects: transitions nobody needs
    for o, f, t in (('thread', 'resolved', 'answered'), ('download', 'expired', 'none')):
        P['objects'][o]['transitions'] = [tr for tr in P['objects'][o]['transitions'] if not (tr['from'] == f and tr['to'] == t)]
    # ---- rules
    P['rules'].update({
        'r-unpublish': {'text': 'A course, quiz or assignment can be unpublished until a student has opened it; after that it can only be edited.', 'decides': ['reverse:*:published>draft', 'after:*:draft']},
        'r-cancel': {'text': 'An optional step skipped leaves the default. A dialog cancelled changes nothing.', 'decides': 'backout@*', 'appliesTo': {'groups': ['course']}},
        'r-seen-later': {'text': 'A change made for a person holds whether or not they open the page that shows it.', 'decides': ['silent:sam@told', 'silent:sam@see', 'silent:sam@notice', 'silent:ines@roster']}})
    P['rules']['r-dropped']['appliesTo'] = {'groups': ['learn', 'quiz', 'assign', 'enrol']}
    # ---- decisions
    def d(uc, key, kind, reason=None, useCase=None, by='owner'):
        dd = {'decision': kind, 'by': by}
        if reason: dd['reason'] = reason
        if useCase: dd['useCase'] = useCase
        m.ucs[uc].setdefault('decisions', {})[key] = dd
    for uc, key, kind, why in DEC:
        if kind == EL: d(uc, key, kind, useCase=why)
        else: d(uc, key, kind, reason=why)

NA, EL, OP = 'not-applicable', 'elsewhere', 'open'
DEC = [
    ('uc-assign-01', 'object:assignment:open', NA, 'Artefact of the open>open edit transition: "may be open, not open" asks nothing.'),
    ('uc-assign-02', 'object:assignment:open', NA, 'Same artefact.'),
    ('uc-assign-02', 'object:assignment:published', EL, 'uc-assign-01'),
    ('uc-assign-02', 'input:reason@ask', OP, 'Is a reason required? The rule on inputs cannot say; ask the owner.'),
    ('uc-course-04', 'reverse:course:draft>none', EL, 'uc-course-01'),
    ('uc-course-04', 'after:course:none', EL, 'uc-course-01'),
    ('uc-enrol-01', 'object:enrolment:requested', NA, 'Approval exists only for joins by code.'),
    ('uc-enrol-01', 'condition:enrolment-kind=by-code', EL, 'uc-enrol-02'),
    ('uc-enrol-01', 'backout@tell', NA, 'A system step that sends an email; nobody backs out of it.'),
    ('uc-enrol-02', 'object:enrolment:pending', NA, 'Pending is only for roster students with no account.'),
    ('uc-enrol-02', 'object:course:draft', OP, 'Can a student join by code before the course is published? Ask the owner.'),
    ('uc-enrol-02', 'input:expiry@code', OP, 'May a code never expire? Ask the owner.'),
    ('uc-grade-01', 'object:assignment:closed', NA, 'Grading is the same once the late period is over.'),
    ('uc-grade-01', 'object:submission:submitted', NA, 'Artefact of the submitted>submitted transition.'),
    ('uc-grade-01', 'object:assignment:open', OP, 'May work be graded before the deadline, while it can still be replaced? Ask the owner.'),
    ('uc-grade-01', 'input:feedback@mark', OP, 'May a grade be released with no feedback? Ask the owner.'),
    ('uc-grade-02', 'object:course:published', OP, 'May final grades be sent before the term ends? Ask the owner.'),
    ('uc-integrity-01', 'object:submission:submitted', NA, 'Artefact of the submitted>submitted transition.'),
    ('uc-integrity-01', 'object:report:pending', OP, 'Cases that do not start from a similarity report (a quiz, a forum post) need their own interview.'),
    ('uc-integrity-01', 'condition:other-device', NA, 'One instructor owns a case.'),
    ('uc-learn-01', 'object:captions:corrected', NA, 'Corrected captions play the same way.'),
    ('uc-learn-02', 'object:module:scheduled', EL, 'uc-learn-01'),
    ('uc-live-01', 'silent:ines@end', NA, 'The provider closes a room left open; the session then ends the same way.'),
    ('uc-live-01', 'external:video@end', NA, 'If ending fails the provider closes the room itself.'),
    ('uc-live-01', 'backout@end', NA, 'The instructor ending the session is not a gate to back out of.'),
    ('uc-live-01', 'agent:captioner@recording', EL, 'uc-course-01'),
    ('uc-sub-01', 'backout@start', NA, 'Leaving the sign-in page changes nothing.'),
    ('uc-sub-01', 'extension:session-expired', NA, 'There is no session yet while signing in.'),
]
