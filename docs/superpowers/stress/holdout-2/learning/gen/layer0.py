def apply(m):
    u, x = m.uc, m.ext
    # ------------------------------------------------ course building
    u('uc-course-01', 'Build and publish a course',
      'A new term is coming and the instructor has a course to teach.',
      'Enrolled students see the course; modules open on their release dates.', [
        ('create', 'Instructor creates a course from their teaching list for the term.', 'An empty course opens, as a draft.'),
        ('module', 'Adds a module with a title and a release date.', 'The module shows in the outline with its date.'),
        ('video', 'Uploads a lecture video to the module.', 'The video is processed and captions are generated.'),
        ('reading', 'Adds a reading: a file or a link.', 'The reading is listed under the module.'),
        ('publish', 'Publishes the course.', 'Students see the course; each module opens on its release date.')])
    x('uc-course-01', 'upload-fail', 'video', 'The upload fails, or the file is not a video the platform can play.',
      [('Uploads the video.', 'The upload stops with the reason; the part already sent is kept.')], 'retry')
    x('uc-course-01', 'captions-wrong', 'video', 'The generated captions are wrong.',
      [('Opens the caption editor and corrects the lines.', 'Corrected captions replace the generated ones.')], 'next')
    x('uc-course-01', 'empty-module', 'publish', 'A module has no content or no release date.',
      [('Publishes.', 'A warning lists the empty modules; the instructor can publish anyway or go back.')], 'retry')
    x('uc-course-01', 'date-outside-term', 'module', 'The release date is before today or after the term ends.',
      [('Sets the date.', 'The date is refused with the term dates shown.')], 'retry')
    x('uc-course-01', 'change-after-publish', 'publish', 'The instructor moves a release date after students have seen it.',
      [('Changes the date of a module.', 'Students are told the new date; a module already open stays open.')], ('ok', 'Date changed.'))

    u('uc-course-02', 'Set up an assignment with a rubric',
      'The course needs graded written work.',
      'Students see the assignment from its open date, with the rubric and the deadline.', [
        ('new', 'Instructor adds an assignment to a module and writes the brief.', 'The assignment is saved as a draft.'),
        ('rubric', 'Builds a rubric: criteria, levels and points.', 'The rubric total is shown beside the assignment total.'),
        ('dates', 'Sets the open date, the deadline and the late policy.', 'The dates and the policy are shown as students will see them.'),
        ('check', 'Turns on the plagiarism check.', 'Submissions will be sent to the plagiarism service.'),
        ('publish', 'Publishes the assignment.', 'Students see it from the open date.')])
    x('uc-course-02', 'rubric-total', 'rubric', 'The rubric points do not add up to the assignment total.',
      [('Saves the rubric.', 'The difference is shown; the rubric is not saved.')], 'retry')
    x('uc-course-02', 'no-rubric', 'rubric', 'The instructor does not want a rubric.',
      [('Skips the rubric.', 'The assignment will be graded with one mark and a comment.')], 'next')
    x('uc-course-02', 'bad-dates', 'dates', 'The deadline is before the open date or after the term ends.',
      [('Sets the dates.', 'The dates are refused with the reason.')], 'retry')
    x('uc-course-02', 'change-after-submissions', 'publish', 'The instructor changes the rubric or the deadline after students have submitted.',
      [('Edits the rubric or deadline.', 'A warning says how many submissions exist; a later deadline is allowed, an earlier one is refused.'),
       ('Confirms.', 'Students are told what changed; grades already given with the old rubric are marked for re-grading.')], ('ok', 'Changed.'))

    u('uc-course-03', 'Build a timed quiz',
      'The instructor wants to test a module.',
      'Students can take the quiz in its window, with a time limit.', [
        ('new', 'Instructor adds a quiz to a module and writes the questions, marking the right answers.', 'The questions are saved as a draft.'),
        ('time', 'Sets the time limit, the window it is open, and the attempts allowed.', 'The settings are shown as students will see them.'),
        ('preview', 'Takes the quiz as a student would.', 'A preview attempt runs and is scored; it is not recorded.'),
        ('publish', 'Publishes the quiz.', 'Students see it; it opens at the start of the window.')])
    x('uc-course-03', 'no-answer-key', 'new', 'A question has no right answer marked.',
      [('Saves the questions.', 'The question is marked; the quiz cannot be published until it is fixed.')], 'retry')
    x('uc-course-03', 'window-too-short', 'time', 'The window is shorter than the time limit.',
      [('Sets the window.', 'A warning: a student starting late would be cut off when the window closes.')], 'retry')
    x('uc-course-03', 'wrong-question', 'publish', 'A question turns out to be wrong after students took the quiz.',
      [('Opens the quiz results, corrects the answer key for the question.', 'Every attempt is rescored; students whose score changed are told.')], ('ok', 'Rescored.'))

    u('uc-course-04', 'Copy a course to a new term',
      'The instructor teaches the same course again.',
      'A draft course for the new term with last term\'s content and shifted dates.', [
        ('pick', 'Instructor opens last term\'s course and chooses Copy to a new term.', 'The copy dialog asks for the term and what to copy.'),
        ('choose', 'Picks the term and the content: modules, quizzes, assignments and rubrics.', 'Students, submissions, grades and forum posts are never copied; this is stated.'),
        ('shift', 'Asks to shift the dates to the new term.', 'Every release date and deadline is moved by the gap between the terms and listed for review.'),
        ('confirm', 'Confirms the copy.', 'A new draft course opens.')])
    x('uc-course-04', 'date-on-holiday', 'shift', 'A shifted date lands outside the new term or on a holiday.',
      [('Reviews the dates.', 'The bad dates are marked.'), ('Fixes each one.', 'All dates are inside the term.')], 'next')
    x('uc-course-04', 'long-copy', 'confirm', 'The course has many large videos and the copy takes minutes.',
      [('Confirms.', 'The copy runs in the background; the instructor is told when the draft is ready.')], ('ok', 'Copied.'))
    x('uc-course-04', 'not-their-course', 'pick', 'Someone else taught the old course.',
      [('Looks for the course.', 'Only courses they taught are offered; they can ask the other instructor to share it.')], ('fail', 'Not copied.'))
    x('uc-course-04', 'dangling', 'confirm', 'Copied content points at things that were not copied (an old forum thread, a live session recording).',
      [('Confirms.', 'The new course opens with a list of links that need attention.')], ('ok', 'Copied, with a list to fix.'))

    # ------------------------------------------------ enrolment
    u('uc-enrol-01', 'Get enrolled through registration',
      'A student registers for the course with the university.',
      'The student sees the course on their dashboard.', [
        ('roster', 'The registration system sends the roster for the course.', 'Each student on it is matched to an account and enrolled.'),
        ('tell', 'The platform tells the student they are enrolled.', 'An email; the course is on the dashboard.'),
        ('open', 'The student signs in and opens the course.', 'The course home shows the modules released so far.')])
    x('uc-enrol-01', 'no-account', 'roster', 'A student on the roster has never signed in to the platform.',
      [('The registration system sends the roster.', 'An account is prepared for the student; the enrolment waits for their first sign-in.')], 'next')
    x('uc-enrol-01', 'not-published', 'open', 'The course is not published yet.',
      [('Opens the course.', 'A page says when the course opens.')], ('fail', 'Nothing to see yet.'))
    x('uc-enrol-01', 'late-roster', 'roster', 'The student registered late and the roster has not arrived.',
      [('The student looks for the course.', 'It is not there; the help text says to ask the instructor for an invite code.')], ('cont', 'uc-enrol-02', 'Joins with a code meanwhile.'))
    x('uc-enrol-01', 'removed-from-roster', 'roster', 'A later roster no longer lists a student who was enrolled.',
      [('The registration system sends the roster.', 'The student is treated as dropped.')], ('cont', 'uc-enrol-03', 'Dropped.'))

    u('uc-enrol-02', 'Join a course with an invite code',
      'A student is not on the roster (auditing, registered late, a guest).',
      'The student is enrolled and sees the course.', [
        ('code', 'Instructor creates an invite code for the course, with an expiry and a number of uses.', 'The code is shown to copy.'),
        ('enter', 'The student enters the code.', 'The course is shown with its instructor and term.'),
        ('confirm', 'The student confirms.', 'They are enrolled; the course is on their dashboard.')])
    x('uc-enrol-02', 'bad-code', 'enter', 'The code is mistyped.',
      [('Enters the code.', 'No course matches; try again.')], 'retry')
    x('uc-enrol-02', 'expired-code', 'enter', 'The code has expired or all its uses are taken.',
      [('Enters the code.', 'The code is no longer valid; ask the instructor.')], ('fail', 'Not enrolled.'))
    x('uc-enrol-02', 'already-enrolled', 'enter', 'The student is already enrolled, through registration.',
      [('Enters the code.', 'They are told they are already in and taken to the course.')], ('ok', 'Nothing to do.'))
    x('uc-enrol-02', 'needs-approval', 'confirm', 'The course asks the instructor to approve code joins.',
      [('Confirms.', 'The request waits.'), ('The instructor approves it.', 'The student is enrolled and told.')], ('ok', 'Enrolled after approval.'))
    x('uc-enrol-02', 'both-ways', 'confirm', 'The student joined by code and later appears on the roster.',
      [('The registration system sends the roster.', 'The two enrolments become one, kept as a registered one.')], ('ok', 'One enrolment.'))

    u('uc-enrol-03', 'Drop a course mid-term',
      'A student withdraws from the course with the university.',
      'The student no longer has access; their work is kept for the record.', [
        ('drop', 'The registration system reports that the student dropped.', 'The enrolment is marked dropped with the date.'),
        ('lock', 'The platform ends the student\'s access.', 'The course leaves their dashboard; their submissions and grades are kept.'),
        ('roster', 'The instructor opens the roster.', 'The student is shown as dropped; they are left out of grading queues and of the final grade sync.')])
    x('uc-enrol-03', 'mid-quiz', 'lock', 'The student is in a timed quiz when the drop arrives.',
      [('The platform ends access.', 'The attempt is left to finish; access ends when it is submitted.')], 'next')
    x('uc-enrol-03', 're-enrol', 'lock', 'The student re-registers before the add/drop date.',
      [('The registration system sends the roster with the student on it again.', 'Access returns with all their work and deadlines as they were.')], ('ok', 'Back in.'))
    x('uc-enrol-03', 'code-student', 'drop', 'The student joined by invite code and is not in registration.',
      [('The student chooses Leave course.', 'They are asked to confirm; the enrolment is marked dropped.')], 'next')
    x('uc-enrol-03', 'forum-posts', 'lock', 'The student has forum posts.',
      [('The platform ends access.', 'Posts stay, shown as by a former student.')], 'next')
    x('uc-enrol-03', 'instructor-removes', 'drop', 'The instructor removes a student (a guest who should not be there).',
      [('The instructor removes the student from the roster.', 'The enrolment is marked removed; a registered student cannot be removed this way.')], 'next')

    # ------------------------------------------------ learning
    u('uc-learn-01', 'Watch a lecture',
      'A module has opened.',
      'The lecture is watched and marked complete.', [
        ('open', 'The student opens the module and picks the lecture.', 'The player opens.'),
        ('play', 'Plays the video.', 'The video plays; progress is remembered.'),
        ('finish', 'Watches to the end.', 'The lecture is marked complete; the next item is offered.')])
    x('uc-learn-01', 'not-released', 'open', 'The module has not been released yet.',
      [('Opens the module.', 'It is locked, with the date it opens.')], ('fail', 'Not yet.'))
    x('uc-learn-01', 'captions-on', 'play', 'The student wants captions or the transcript.',
      [('Turns captions on, or opens the transcript.', 'Captions show; the transcript follows the video and each line can be jumped to.')], 'next')
    x('uc-learn-01', 'captions-not-ready', 'play', 'The captions are still being generated.',
      [('Turns captions on.', 'Captions are not ready; the student can ask to be told when they are.')], 'next')
    x('uc-learn-01', 'resume', 'open', 'The student watched part of it before.',
      [('Opens the lecture.', 'It offers to resume where they stopped.')], 'next')
    x('uc-learn-01', 'slow', 'play', 'The connection is slow.',
      [('Plays.', 'The quality drops to keep playing; audio only is offered.')], 'next')

    u('uc-learn-02', 'Download a lecture and watch it offline',
      'The student will be on a train with no connection.',
      'The lecture is watched on the phone with no connection and counted as watched.', [
        ('download', 'On the phone, the student taps Download on a lecture.', 'It downloads with its captions and shows under Downloads.'),
        ('watch', 'Later, with no connection, opens Downloads and plays it.', 'It plays, with captions if wanted.'),
        ('sync', 'The phone is online again.', 'Progress is sent; the lecture is marked complete on every device.')])
    x('uc-learn-02', 'no-space', 'download', 'The phone has no room.',
      [('Taps Download.', 'Not enough space: the size needed and the downloads that could be removed are shown.')], ('fail', 'Not downloaded.'))
    x('uc-learn-02', 'on-mobile-data', 'download', 'The phone is on mobile data.',
      [('Taps Download.', 'Asks: download now, or wait for wi-fi.')], 'next')
    x('uc-learn-02', 'download-interrupted', 'download', 'The connection drops during the download.',
      [('Taps Download.', 'The download pauses and carries on when the connection is back.')], 'next')
    x('uc-learn-02', 'download-expired', 'watch', 'The download is older than 30 days, or the instructor replaced the video.',
      [('Opens Downloads.', 'The lecture is marked expired; it must be downloaded again.')], ('fail', 'Not watched.'))
    x('uc-learn-02', 'dropped-meanwhile', 'watch', 'The student dropped the course since downloading.',
      [('Opens Downloads.', 'The next time the phone is online the download is removed; until then it plays.')], ('ok', 'Watched, then removed.'))

    # ------------------------------------------------ quizzes
    u('uc-quiz-01', 'Take a timed quiz',
      'A quiz window is open.',
      'The attempt is submitted and scored.', [
        ('start', 'The student opens the quiz, reads the rules and starts.', 'The timer starts and the first question shows.'),
        ('answer', 'Answers the questions.', 'Each answer is saved as it is given; the time left is always shown.'),
        ('submit', 'Submits.', 'A confirmation shows how many questions are unanswered.'),
        ('score', 'The platform scores the attempt.', 'The student sees the score, or that results come when the window closes.')])
    x('uc-quiz-01', 'connection-drops', 'answer', 'The connection drops mid-quiz.',
      [('Keeps answering.', 'A banner says answers are kept on this device; the timer keeps running.'),
       ('The connection returns.', 'The kept answers are sent; the banner clears.')], 'next')
    x('uc-quiz-01', 'never-reconnects', 'answer', 'The connection does not return before time is up.',
      [('Time runs out with no connection.', 'The answers are sealed on the device with the time.'),
       ('The connection returns later.', 'They are sent and accepted as on time; the attempt is marked for the instructor.')], ('ok', 'Submitted, marked.'))
    x('uc-quiz-01', 'time-up', 'answer', 'Time runs out.',
      [('The clock reaches zero.', 'The attempt is submitted as it stands.')], 'score')
    x('uc-quiz-01', 'extra-time', 'start', 'The student has an accommodation for extra time.',
      [('Starts.', 'The timer shows their longer time; nothing else differs.')], 'next')
    x('uc-quiz-01', 'window-closed', 'start', 'The window has closed, or has not opened.',
      [('Opens the quiz.', 'It shows when it opens, or that it is closed.')], ('fail', 'Not taken.'))
    x('uc-quiz-01', 'no-attempts', 'start', 'The student has used all their attempts.',
      [('Opens the quiz.', 'Their past attempts and scores are shown; no Start.')], ('fail', 'Not taken.'))
    x('uc-quiz-01', 'closes-browser', 'answer', 'The student closes the browser or the device dies.',
      [('Opens the quiz again.', 'The attempt resumes with the saved answers; the timer never stopped.')], 'next')
    x('uc-quiz-01', 'second-device', 'answer', 'The student opens the same attempt on another device.',
      [('Opens the quiz on the other device.', 'The attempt moves there; the first device shows that it moved.')], 'next')
    x('uc-quiz-01', 'unanswered', 'submit', 'Some questions are unanswered.',
      [('Submits.', 'The confirmation lists them; go back or submit anyway.')], 'retry')

    u('uc-quiz-02', 'Give a student extra time',
      'A student has a documented need for more time on timed work.',
      'Every quiz in the course gives that student the extra time.', [
        ('add', 'The instructor opens the student in the roster and adds an accommodation: time and a half on quizzes.', 'It is saved against the student for this course.'),
        ('apply', 'The platform applies it to every quiz, open or still to come.', 'The student\'s time limit is longer on each.'),
        ('see', 'The student opens a quiz.', 'The start page shows their own time limit.')])
    x('uc-quiz-02', 'mid-attempt', 'apply', 'The student is in an attempt when it is added.',
      [('The platform applies it.', 'The running attempt gets the extra time at once.')], 'next')
    x('uc-quiz-02', 'from-university', 'add', 'The accommodation comes from the university with the roster.',
      [('The registration system sends the roster with the accommodation.', 'It is saved against the student for all their courses; the instructor sees it but cannot change it.')], 'next')
    x('uc-quiz-02', 'past-window', 'apply', 'The longer time would run past the end of the quiz window.',
      [('The platform applies it.', 'For this student the window ends later by the extra time.')], 'next')
    x('uc-quiz-02', 'removed', 'see', 'The accommodation is removed later.',
      [('The instructor removes it.', 'Future attempts use the normal time; past attempts stand.')], ('ok', 'Removed.'))

    # ------------------------------------------------ assignments
    u('uc-assign-01', 'Submit an assignment',
      'A deadline is coming.',
      'The work is submitted, with a receipt, and checked for plagiarism.', [
        ('open', 'The student opens the assignment and reads the brief and the rubric.', 'The deadline is shown in their time zone.'),
        ('upload', 'Uploads their file.', 'The file is listed; the work is saved as a draft.'),
        ('submit', 'Submits.', 'A receipt with the time; an email copy.'),
        ('check', 'The plagiarism service checks the work.', 'A similarity report is attached for the instructor.')])
    x('uc-assign-01', 'late', 'submit', 'The deadline has passed but late work is accepted.',
      [('Submits.', 'Before confirming, the late penalty is shown.'), ('Confirms.', 'Submitted, marked late.')], 'next')
    x('uc-assign-01', 'closed', 'submit', 'The late period is over, or late work is not accepted.',
      [('Opens the assignment.', 'Submitting is closed; the student can ask for an extension.')], ('cont', 'uc-assign-02', 'Asks for an extension.', 'failure'))
    x('uc-assign-01', 'has-extension', 'submit', 'The student has an extension.',
      [('Submits.', 'Their own deadline applies; no penalty.')], 'next')
    x('uc-assign-01', 'bad-file', 'upload', 'The file is the wrong type or too big.',
      [('Uploads.', 'Refused with the types and size allowed.')], 'retry')
    x('uc-assign-01', 'resubmit', 'submit', 'The student submits again before the deadline.',
      [('Uploads a new file and submits.', 'The new one replaces the old; both are kept in history; it is checked again.')], ('ok', 'Latest counts.'))
    x('uc-assign-01', 'service-down', 'check', 'The plagiarism service does not answer.',
      [('The platform sends the work.', 'The submission stands; the check is tried again later; the instructor sees "report pending".')], ('ok', 'Submitted; report pending.'))
    x('uc-assign-01', 'high-similarity', 'check', 'The report shows high similarity.',
      [('The service returns the report.', 'The submission is flagged in the grading queue.')], ('cont', 'uc-integrity-01', 'The instructor may open a case.'))
    x('uc-assign-01', 'not-open', 'open', 'The assignment has not opened yet.',
      [('Opens the assignment.', 'The brief is hidden until the open date.')], ('fail', 'Not yet.'))

    u('uc-assign-02', 'Get an extension on an assignment',
      'A student cannot make the deadline.',
      'The student has their own deadline for this assignment.', [
        ('ask', 'The student asks for an extension, with a reason and the date they want.', 'The request is sent to the instructor.'),
        ('grant', 'The instructor grants it, perhaps with a different date.', 'The student\'s own deadline is set.'),
        ('told', 'The student opens the assignment.', 'It shows their deadline and that an extension was granted.')])
    x('uc-assign-02', 'denied', 'grant', 'The instructor says no.',
      [('The instructor denies it with a reason.', 'The student is told; the normal deadline stands.')], ('fail', 'No extension.'))
    x('uc-assign-02', 'no-answer', 'grant', 'The instructor does not answer before the deadline.',
      [('The deadline passes.', 'The request still shows as waiting; the late policy applies unless it is granted later.')], ('fail', 'No answer yet.'))
    x('uc-assign-02', 'unasked', 'ask', 'The instructor gives an extension without being asked, to one student or everyone.',
      [('The instructor sets a new deadline for chosen students.', 'Each has their own deadline and is told.')], 'told')
    x('uc-assign-02', 'after-submitting', 'ask', 'The student has already submitted.',
      [('Asks for an extension.', 'If granted, they may submit again until the new date.')], 'next')
    x('uc-assign-02', 'granted-after-late', 'grant', 'The extension is granted after the student already submitted late.',
      [('The instructor grants it.', 'The late mark and penalty are removed from that submission.')], 'next')

    # ------------------------------------------------ grading
    u('uc-grade-01', 'Grade submissions with the rubric',
      'The deadline has passed.',
      'Every student has a grade and feedback, released together.', [
        ('queue', 'A TA opens the grading queue for the assignment.', 'Submissions are listed, with late and similarity marks.'),
        ('mark', 'Opens a submission, picks a level for each criterion and writes feedback.', 'The total is worked out, any late penalty taken off, and saved as a draft grade.'),
        ('rest', 'Does the same for the others.', 'The queue shows all graded.'),
        ('release', 'The instructor releases the grades.', 'Students are told and see their grade, the rubric and the feedback.')])
    x('uc-grade-01', 'no-submission', 'mark', 'A student did not submit.',
      [('Opens the student.', 'No work; the TA can give zero or mark it excused.')], 'next')
    x('uc-grade-01', 'report-pending', 'mark', 'The similarity report is not back yet.',
      [('Opens the submission.', 'A note says the report is pending; grading is allowed.')], 'next')
    x('uc-grade-01', 'someone-else-grading', 'mark', 'Another grader has the same submission open.',
      [('Opens the submission.', 'It shows who is grading it; read-only until they leave.')], 'next')
    x('uc-grade-01', 'waive-penalty', 'mark', 'The grader wants to waive the late penalty.',
      [('Removes the penalty with a note.', 'The full mark stands; the note is kept.')], 'next')
    x('uc-grade-01', 'ta-cannot-release', 'release', 'A TA tries to release.',
      [('The TA looks for Release.', 'Only the instructor can release; the TA can mark grading as done.')], 'next')
    x('uc-grade-01', 'regrade', 'release', 'A student disputes the grade.',
      [('The student asks for a regrade with a reason.', 'The request shows in the queue.'),
       ('The instructor changes the grade, or not, and answers.', 'The student is told; the change is logged.')], ('ok', 'Answered.'))
    x('uc-grade-01', 'under-case', 'release', 'A submission is under an integrity case.',
      [('The instructor releases.', 'That student\'s grade is held back; they see "grade withheld".')], 'next')

    u('uc-grade-02', 'Send final grades to the records system',
      'The term has ended.',
      'The university\'s records hold each student\'s final grade.', [
        ('review', 'The instructor opens the gradebook and checks the final grades worked out from the weights.', 'Each student has a final grade; gaps are marked.'),
        ('send', 'Submits the final grades.', 'The grades are locked and sent to the records system.'),
        ('accept', 'The records system accepts them.', 'The gradebook shows them as synced, with the time.')])
    x('uc-grade-02', 'missing-grades', 'review', 'A student has ungraded or missing work.',
      [('Reviews.', 'The student is marked; the instructor gives a grade, a zero or an Incomplete.')], 'next')
    x('uc-grade-02', 'rejected', 'accept', 'The records system rejects some grades (a student it does not have, a grade not on its scale).',
      [('The records system answers.', 'The rejected students are listed with the reason; the rest are synced.'),
       ('The instructor fixes them and sends again.', 'They are sent.')], 'retry')
    x('uc-grade-02', 'records-down', 'accept', 'The records system does not answer.',
      [('The platform sends.', 'The grades stay locked and show as waiting; it tries again and tells the instructor when done.')], ('ok', 'Sent later.'))
    x('uc-grade-02', 'change-after-sync', 'accept', 'A grade must change after the sync (a regrade, an integrity outcome).',
      [('The instructor files a grade change with a reason.', 'The change is sent to the records system as a correction.')], ('ok', 'Corrected.'))
    x('uc-grade-02', 'held-grade', 'send', 'A student has an open integrity case.',
      [('Submits.', 'That student is sent as "grade pending"; the rest go as normal.')], 'next')
    x('uc-grade-02', 'past-deadline', 'send', 'The university\'s deadline for grades has passed.',
      [('Submits.', 'Sent, with a warning that the registrar may need to accept them by hand.')], 'next')

    # ------------------------------------------------ live
    u('uc-live-01', 'Join a live session',
      'The instructor runs a live class each week.',
      'The student took part; the recording is in the module.', [
        ('schedule', 'The instructor schedules a live session in a module.', 'It shows in the course calendar.'),
        ('remind', 'Ten minutes before, students are reminded.', 'A notification with a Join link.'),
        ('join', 'The student taps Join.', 'The video provider\'s room opens, microphone and camera off.'),
        ('attend', 'Watches, raises a hand, writes in the chat.', 'The session runs.'),
        ('end', 'The instructor ends the session.', 'The recording is processed and posted to the module with captions.')])
    x('uc-live-01', 'not-started', 'join', 'The instructor has not started the session.',
      [('Taps Join.', 'A waiting page; it opens the room when the instructor starts.')], 'next')
    x('uc-live-01', 'provider-down', 'join', 'The video provider cannot open the room.',
      [('Taps Join.', 'An error; the student can try again; the instructor is told students cannot join.')], ('fail', 'Did not join.'))
    x('uc-live-01', 'mic-denied', 'attend', 'The browser or phone refuses the microphone or camera.',
      [('Tries to speak.', 'Shown how to allow it; watching and chat still work.')], 'next')
    x('uc-live-01', 'missed', 'join', 'The student misses the session.',
      [('Opens the session afterwards.', 'The recording is offered once it is ready.')], ('cont', 'uc-learn-01', 'Watches the recording.'))
    x('uc-live-01', 'live-captions', 'attend', 'The student needs captions.',
      [('Turns on live captions.', 'Captions show in the room.')], 'next')
    x('uc-live-01', 'connection-lost', 'attend', 'The student\'s connection drops.',
      [('Is thrown out of the room.', 'A Rejoin button; no waiting room the second time.')], 'next')
    x('uc-live-01', 'no-recording', 'end', 'The recording fails.',
      [('The instructor ends the session.', 'The instructor is told there is no recording and can upload their own.')], ('fail', 'No recording.'))

    # ------------------------------------------------ forum
    u('uc-forum-01', 'Ask a question in the forum',
      'A student is stuck on the week\'s material.',
      'The question is answered and marked resolved.', [
        ('post', 'The student writes a question in the module\'s forum and posts it.', 'It is visible to the course.'),
        ('reply', 'Another student or a TA replies.', 'The asker is told.'),
        ('resolve', 'The asker marks the reply as the answer.', 'The thread shows as resolved.')])
    x('uc-forum-01', 'similar-exists', 'post', 'A similar question is already there.',
      [('Types the title.', 'Similar threads are suggested before posting.')], ('ok', 'Found the answer.'))
    x('uc-forum-01', 'anonymous', 'post', 'The student does not want their name shown.',
      [('Posts anonymously.', 'Other students see "Anonymous"; staff see the name.')], 'next')
    x('uc-forum-01', 'no-reply', 'reply', 'Nobody replies for two days.',
      [('Two days pass.', 'The thread is put in front of the TAs as unanswered.')], 'retry')
    x('uc-forum-01', 'edit-delete', 'post', 'The student edits or deletes their post.',
      [('Edits or deletes it.', 'An edit is marked edited; a post with replies cannot be deleted, only emptied.')], ('ok', 'Changed.'))
    x('uc-forum-01', 'flagged', 'post', 'Someone flags the post.',
      [('Another student flags it.', 'It goes to the moderation queue.')], ('cont', 'uc-forum-02', 'Moderated.'))
    x('uc-forum-01', 'image-no-alt', 'post', 'The post has an image with no description.',
      [('Attaches an image.', 'Asked to describe the image for people who cannot see it; can skip.')], 'next')

    u('uc-forum-02', 'Moderate a flagged post',
      'A post breaks the course rules.',
      'The post is hidden and its author knows why.', [
        ('flag', 'A student flags a post, with a reason.', 'It goes to the moderation queue; the flagger is thanked.'),
        ('queue', 'A TA opens the moderation queue and reads the post in its thread.', 'The flags and reasons are shown.'),
        ('hide', 'Hides the post with a reason.', 'In the thread it reads "hidden by a moderator".'),
        ('notice', 'The author opens the notice.', 'It shows the post, the reason and how to appeal.')])
    x('uc-forum-02', 'post-is-fine', 'hide', 'The post is fine.',
      [('Dismisses the flags.', 'The post stays; nothing is sent to the author.')], ('ok', 'Kept.'))
    x('uc-forum-02', 'escalate', 'hide', 'The post is serious: harassment, or it shares answers to graded work.',
      [('Hides it and sends it to the instructor.', 'The instructor sees it with the thread.')], ('cont', 'uc-integrity-01', 'A case may follow.'))
    x('uc-forum-02', 'appeal', 'notice', 'The author appeals.',
      [('The author appeals with a reason.', 'The instructor sees it.'), ('The instructor restores the post, or not.', 'The author is told.')], ('ok', 'Appeal answered.'))
    x('uc-forum-02', 'nobody-looks', 'queue', 'No TA looks at the queue for a day.',
      [('A day passes.', 'The instructor is told there are flags waiting.')], 'retry')
    x('uc-forum-02', 'many-flags', 'flag', 'Three people flag the same post.',
      [('The third flag arrives.', 'The post is hidden at once, until a moderator looks.')], 'next')
    x('uc-forum-02', 'ta-post', 'queue', 'The flagged post is by a TA.',
      [('The flag arrives.', 'It goes to the instructor, not to the TAs.')], 'next')

    # ------------------------------------------------ integrity
    u('uc-integrity-01', 'Handle an academic integrity case',
      'A submission looks copied.',
      'The case has an outcome, the student knows it, and the grade reflects it.', [
        ('open', 'The instructor opens a case from the flagged submission, attaching the similarity report.', 'The case is created; the grade is withheld; the student is told.'),
        ('respond', 'The student reads the allegation and the evidence and responds by the date given.', 'The response is added to the case.'),
        ('decide', 'The instructor records the outcome: upheld, with a penalty.', 'The grade is changed; the student is told; the outcome is kept on file.'),
        ('close', 'The instructor closes the case.', 'The case is read-only.')])
    x('uc-integrity-01', 'dismissed', 'decide', 'There was no breach.',
      [('The instructor dismisses the case.', 'The grade is released as it was; the student is told; nothing stays on their file.')], 'next')
    x('uc-integrity-01', 'no-response', 'respond', 'The student does not respond by the date.',
      [('The date passes.', 'The case goes on without a response; this is noted.')], 'next')
    x('uc-integrity-01', 'appeal', 'decide', 'The student appeals the outcome.',
      [('The student appeals.', 'The case is marked under appeal and sent to the university\'s panel; the penalty waits.')], ('ok', 'Under appeal, decided outside.'))
    x('uc-integrity-01', 'student-dropped', 'respond', 'The student has dropped the course.',
      [('The student opens the case from the email.', 'They can still read and respond to the case, though not the course.')], 'next')
    x('uc-integrity-01', 'grade-already-sent', 'decide', 'The final grade was already sent to the records system.',
      [('The instructor records the outcome.', 'A grade change is needed.')], ('cont', 'uc-grade-02', 'A correction is sent.'))
    x('uc-integrity-01', 'two-students', 'open', 'Two students\' submissions match each other.',
      [('The instructor opens a case for both.', 'Each student sees only their own part; the other is not named to them.')], 'next')
