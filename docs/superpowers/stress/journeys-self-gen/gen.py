#!/usr/bin/env python3
"""Writes the Journeys-in-Journeys stress model (spec revision 2 shape)."""
import json, os, sys
OUT = sys.argv[1]

def S(actor, action, response, screen=None, ss=None, surface='browser', **kw):
    d = {'actor': actor, 'action': action, 'response': response, 'surface': surface}
    if screen: d['screen'] = screen
    if ss: d['screenState'] = ss
    for k, v in kw.items():
        if k == 'ends':
            d['ends'] = {'screen': v[0], **({'screenState': v[1]} if len(v) > 1 and v[1] else {})}
        elif k == 'tr':
            d['transitions'] = [dict(object=o, **({'from': f} if f != '-' else {}), to=t) for o, f, t in v]
        else:
            d[k] = v
    return d

def X(id, at, when, steps, end, cands=None, mode=None):
    d = {'id': id, 'at': at, 'when': when}
    if mode: d['mode'] = mode
    if cands: d['candidates'] = cands
    d['steps'] = steps; d['end'] = end
    return d
rejoin = lambda n: {'rejoin': n}
fail = lambda t: {'outcome': 'failure', 'text': t}
ok = lambda t: {'outcome': 'success', 'text': t}
cont = lambda u: {'continues': u}
TERM = dict(surface='terminal', screen='Terminal')

project = {
 'version': 2,
 'project': {'name': 'Journeys', 'subject': 'the owner',
             'description': 'Journeys modelled in itself, as revision 2 of the product-model design plans it.'},
 'surfaces': {
   'browser': {'label': 'Explorer (browser)', 'viewport': {'width': 1280, 'height': 800}},
   'terminal': {'label': 'Terminal / Claude Code', 'viewport': {'width': 900, 'height': 600}},
   'editor': {'label': "The owner's editor and git", 'viewport': {'width': 900, 'height': 600}}},
 'groups': [{'id': g, 'label': l} for g, l in [('model', 'Model'), ('queue', 'Queue and drafts'), ('coverage', 'Coverage'),
            ('walkthrough', 'Walkthrough'), ('edit', 'Editing'), ('screens', 'Screens'), ('live', 'Live and drift'), ('review', 'Review')]],
 'personas': {
   'owner': {'label': 'The owner', 'description': 'Builds the product alone with Claude. Owns the model and decides everything in it.', 'roles': ['owner']},
   'guest': {'label': 'Jordan', 'description': 'Someone the owner shows the product to. Reads, plays, comments. Never edits.', 'roles': []}},
 'actors': {
   'claude': {'label': 'Claude (working the queue, or in a session)', 'kind': 'agent'},
   'worktree': {'label': 'The working tree: an editor, git, or Claude outside the queue', 'kind': 'external'},
   'app': {'label': "The owner's running app, walked by tests", 'kind': 'external'}},
 'goals': {
   'model': {'title': 'Have a model of my product I can trust', 'personas': ['owner']},
   'missing': {'title': 'See what is missing before it gets built', 'personas': ['owner']},
   'control': {'title': 'Let Claude do the writing without losing control of the spec', 'personas': ['owner']},
   'match': {'title': 'Know the built product still matches the model', 'personas': ['owner']},
   'show': {'title': 'Show someone how the product will work and hear what they think', 'personas': ['owner', 'guest']},
   'understand': {'title': 'Understand a product I was shown, in ten minutes', 'personas': ['guest']}},
 'screens': {
   'Terminal': {'status': 'built', 'surface': 'terminal', 'external': True,
                'note': 'Claude Code or a shell. Journeys owns the words (skills, CLI output), not the screen.'},
   'Editor': {'status': 'built', 'surface': 'editor', 'external': True},
   'Inbox': {'status': 'missing', 'surface': 'browser', 'states': {
       'rows': {'label': 'Rows', 'default': True},
       'empty': {'label': 'Nothing needs you'},
       'question-open': {'label': 'Answering a question', 'when': 'object:request:question'},
       'first-run': {'label': 'No model yet', 'when': 'condition:empty-model'}}},
   'Ask box': {'status': 'missing', 'surface': 'browser', 'states': {
       'empty': {'label': 'Empty', 'default': True},
       'filled': {'label': 'Filled with a scope'},
       'no-worker': {'label': 'Nobody is listening', 'when': 'condition:no-worker'}}},
   'Map': {'status': 'missing', 'surface': 'browser', 'states': {
       'lanes': {'label': 'Lanes', 'default': True},
       'editing': {'label': 'A field is being edited'},
       'conflict': {'label': 'Save refused: both versions', 'when': 'condition:file-changed'},
       'queued': {'label': 'Request queued on a branch', 'when': 'object:request:queued'},
       'drafting': {'label': 'Claude is drafting', 'when': 'object:request:working'},
       'question': {'label': 'Claude has a question', 'when': 'object:request:question'},
       'failed': {'label': 'Request failed', 'when': 'object:request:failed'},
       'draft-lane': {'label': 'Draft lane', 'when': 'object:draft:ready'},
       'stale-lane': {'label': 'Stale draft lane', 'when': 'object:draft:stale'},
       'rejected-note': {'label': 'Open branch carrying a rejection reason', 'when': 'object:draft:rejected'}}},
   'Accept dialog': {'status': 'missing', 'surface': 'browser', 'states': {
       'summary': {'label': 'Writes, closes, changes', 'default': True},
       'per-file': {'label': 'Per file: keep mine, take the draft, ask Claude to merge', 'when': 'object:draft:stale'},
       'refused': {'label': 'Refused: a file changed'}}},
   'Undo bar': {'status': 'missing', 'surface': 'browser', 'states': {
       'offered': {'label': 'Accepted. Undo', 'default': True},
       'unavailable': {'label': 'Undo no longer possible'}}},
   'Walkthrough': {'status': 'missing', 'surface': 'browser', 'states': {
       'main': {'label': 'Main scenario', 'default': True},
       'extension': {'label': 'An extension scenario'},
       'draft': {'label': 'A draft scenario', 'when': 'object:draft:ready'},
       'stale-draft': {'label': 'A stale draft scenario', 'when': 'object:draft:stale'},
       'missing-screen': {'label': 'Step on a screen with no preview', 'when': 'object:screen:missing'},
       'two-viewers': {'label': "Two people's screens side by side"},
       'live-match': {'label': 'Live: matches'},
       'live-differs': {'label': 'Live: differs'}}},
   'Coverage': {'status': 'missing', 'surface': 'browser', 'states': {
       'open': {'label': 'Open branches by use case', 'default': True},
       'by-candidate': {'label': 'Grouped by candidate'},
       'selection': {'label': 'Rows selected, bulk bar'},
       'reason-form': {'label': 'Why not applicable'},
       'rule-form': {'label': 'New rule from selection'},
       'empty': {'label': 'Nothing open'}}},
   'Use cases': {'status': 'missing', 'surface': 'browser', 'states': {
       'list': {'label': 'List', 'default': True},
       'empty': {'label': 'No use cases', 'when': 'condition:empty-model'}}},
   'Screens': {'status': 'missing', 'surface': 'browser', 'states': {'list': {'label': 'List', 'default': True}}},
   'Screen': {'status': 'missing', 'surface': 'browser', 'states': {
       'tiles': {'label': 'State tiles', 'default': True},
       'missing': {'label': 'No preview: tiles are placeholders', 'when': 'object:screen:missing'},
       'unreached-tile': {'label': 'A tile no scenario reaches', 'when': 'object:screen-state:unreached'},
       'draft-tile': {'label': 'A tile reached or added by a draft only'}}},
   'Built page': {'status': 'built', 'surface': 'browser', 'states': {
       'walkthrough': {'label': 'Read-only walkthrough', 'default': True},
       'comment-form': {'label': 'Writing a comment'},
       'copy-comments': {'label': 'Copy comments for Claude'}}}},
 'objects': {
   'request': {'label': 'Request', 'description': 'One thing asked of Claude, as a file in requests/',
     'states': {k: {} for k in ['queued', 'working', 'question', 'done', 'failed', 'cancelled']},
     'transitions': [
       {'from': None, 'to': 'queued'}, {'from': 'queued', 'to': 'working'}, {'from': 'working', 'to': 'done'},
       {'from': 'working', 'to': 'failed'}, {'from': 'working', 'to': 'question'}, {'from': 'question', 'to': 'queued'},
       {'from': 'failed', 'to': 'queued', 'note': 'Retry: in the Inbox table, not in the status list'},
       {'from': 'queued', 'to': 'cancelled'}, {'from': 'working', 'to': 'cancelled'},
       {'from': 'question', 'to': 'cancelled'}, {'from': 'failed', 'to': 'cancelled'}]},
   'draft': {'label': 'Draft', 'description': "Claude's proposed change, a folder in drafts/. The spec never lists its states; these are inferred.",
     'states': {k: {} for k in ['ready', 'stale', 'accepted', 'rejected', 'replaced', 'undone']},
     'transitions': [
       {'from': None, 'to': 'ready'},
       {'from': 'ready', 'to': 'stale', 'cause': 'external'}, {'from': 'stale', 'to': 'ready', 'cause': 'external'},
       {'from': 'ready', 'to': 'accepted'}, {'from': 'stale', 'to': 'accepted'},
       {'from': 'ready', 'to': 'rejected'}, {'from': 'stale', 'to': 'rejected'},
       {'from': 'ready', 'to': 'replaced'}, {'from': 'stale', 'to': 'replaced'},
       {'from': 'accepted', 'to': 'undone'}]},
   'branch': {'label': 'Branch (candidate)', 'description': 'Something that may need an extension in one use case. Derived, never stored; only its decision is stored.',
     'states': {k: {} for k in ['open', 'handled', 'not-applicable', 'elsewhere', 'rule', 'gone']},
     'transitions': [
       {'from': None, 'to': 'open'}, {'from': 'open', 'to': 'handled'}, {'from': 'open', 'to': 'not-applicable'},
       {'from': 'open', 'to': 'elsewhere'}, {'from': 'open', 'to': 'rule'}, {'from': 'rule', 'to': 'open'},
       {'from': 'handled', 'to': 'open'}, {'from': 'not-applicable', 'to': 'open'}, {'from': 'elsewhere', 'to': 'open'},
       {'from': '*', 'to': 'gone'}]},
   'use-case': {'label': 'Use case', 'description': 'One file in use-cases/',
     'states': {k: {} for k in ['wanted', 'exists', 'removed']},
     'transitions': [{'from': None, 'to': 'wanted'}, {'from': 'wanted', 'to': 'exists'}, {'from': '*', 'to': 'removed'}]},
   'screen': {'label': 'Screen', 'description': 'A screen of the modelled product, with or without a preview',
     'states': {k: {} for k in ['missing', 'built', 'removed']},
     'transitions': [{'from': None, 'to': 'missing'}, {'from': 'missing', 'to': 'built'}, {'from': '*', 'to': 'removed'}]},
   'screen-state': {'label': 'Screen state', 'description': 'One state of a screen. Reached and unreached are derived.',
     'states': {k: {} for k in ['unreached', 'reached', 'removed']},
     'transitions': [{'from': None, 'to': 'unreached'}, {'from': 'unreached', 'to': 'reached'},
                     {'from': 'reached', 'to': 'unreached'}, {'from': 'unreached', 'to': 'removed'}]},
   'value': {'label': 'Value Claude set', 'description': 'A frequency or a decision written by Claude',
     'states': {'unconfirmed': {}, 'confirmed': {}},
     'transitions': [{'from': None, 'to': 'unconfirmed'}, {'from': 'unconfirmed', 'to': 'confirmed'}, {'from': 'confirmed', 'to': 'unconfirmed'}]},
   'comment': {'label': 'Review comment', 'description': 'Anchored to a use case and a step id',
     'states': {'open': {}, 'addressed': {}},
     'transitions': [{'from': None, 'to': 'open'}, {'from': 'open', 'to': 'addressed'}]}},
 'conditions': {
   'no-worker': {'label': 'No Claude session is working the queue', 'concerns': ['object:request']},
   'file-changed': {'label': 'A model file changed on disk since the page loaded it', 'concerns': ['group:edit', 'group:coverage', 'object:draft']},
   'serve-stopped': {'label': 'serve has stopped; the page is cut off', 'surfaces': ['browser']},
   'invalid-model': {'label': 'A model file does not parse, or fails validate'},
   'empty-model': {'label': 'There is no model yet'},
   'read-only-build': {'label': 'The page is the built HTML file', 'surfaces': ['browser']}},
 'rules': {
   'r-read-only': {'text': 'The built file has no pencil, no Ask box and no decision buttons, and says "Read-only copy".',
                   'decides': 'condition:read-only-build'},
   'r-empty': {'text': 'With no model, every lens shows one line: "Run /journeys:interview to start."',
               'decides': 'condition:empty-model'},
   'r-cancel': {'text': 'Cancel is offered while a request is queued, working or asking. A draft that arrives for a cancelled request is dropped and never shown.',
                'decides': 'object:request:cancelled', 'appliesTo': {'groups': ['queue', 'coverage', 'screens', 'live', 'review']}},
   'r-draft-only': {'text': 'While working a request Claude writes only the draft folder, never the spec.'},
   'r-no-silent-writes': {'text': 'Nothing writes a model file without first naming the file to the owner.'}},
}

ucs = []
def UC(**kw): ucs.append(kw)

# 1 ---------------------------------------------------------------
UC(id='uc-model-01', title='Get a first model from an interview', goal='model', personas=['owner'], group='model',
   status='wanted', origin='spec',
   trigger='I have a product idea and nothing written down.',
   outcome='A model exists; the owner has seen every value Claude guessed and confirmed or changed it.',
   frequency={'cadence': 'rarely', 'by': 'claude', 'confirmed': False},
   start={'objects': {'use-case': None, 'branch': None, 'value': None}, 'conditions': ['empty-model']},
   steps=[
     S('owner', 'In Claude Code, run /journeys:interview and say who the product is for.', 'Claude starts from the person, not from screens.', **TERM),
     S('claude', 'Ask about one recent time: what set it off, what they did, how often.', 'One question at a time.', viewer='owner', **TERM),
     S('owner', 'Answer. Say "I don\'t know" where that is true.', 'Claude writes notes to .journeys/notes/.', **TERM),
     S('claude', 'Write project.json and one file per use case. Mark each frequency and decision it guessed as unconfirmed.',
       'validate passes. Claude lists what it wrote and what it guessed.', viewer='owner',
       tr=[('use-case', None, 'wanted'), ('branch', None, 'open'), ('value', None, 'unconfirmed')], **TERM),
     S('owner', 'Run journeys serve and open the page.', 'The Inbox lists what needs a decision: unconfirmed values, then open branches.',
       'Inbox', 'rows', objects=['branch', 'value']),
     S('owner', 'Open the Unconfirmed row of the first use case, read the values, click Confirm all.', 'The blue marks go. The row leaves the Inbox.',
       'Inbox', 'rows', tr=[('value', 'unconfirmed', 'confirmed')])],
   extensions=[
     X('2a', 2, 'Claude fills in a frequency instead of asking.', [
        S('claude', 'Write "weekly" for a use case the owner never timed.', 'The value is marked unconfirmed.', viewer='owner', **TERM)], rejoin(4), ['agent:2']),
     X('3a', 3, "The owner doesn't know the answer.", [
        S('claude', 'Add the question to the interview question list in notes/.', 'Claude moves on to the next question.', viewer='owner', **TERM)], rejoin(2)),
     X('4a', 4, 'What Claude wrote fails validate.', [
        S('claude', 'Run journeys validate, read the errors, fix the files.', 'validate passes.', viewer='owner', **TERM)], rejoin(5), ['agent:4', 'condition:invalid-model']),
     X('4b', 4, 'Claude wrote a use case the owner never described.', [
        S('owner', 'On the Use cases list, try to remove it.', 'Removing a use case goes to Claude: the Ask box opens.', 'Use cases', 'list', ends=('Ask box', 'filled'), tr=[('use-case', 'wanted', 'removed')])],
        cont('uc-queue-01'), ['agent:4'], mode='after'),
     X('6a', 6, 'One of the values is wrong.', [
        S('owner', 'Click Change… on that value and pick "monthly".', 'The value is the owner\'s now; the screen ranking changes.', 'Inbox', 'rows', tr=[('value', 'unconfirmed', 'confirmed')])],
        ok('Confirmed with a change.')),
     X('*a', '*', 'The Claude session ends in the middle.', [
        S('owner', 'Run /journeys:interview again.', 'Claude reads notes/ and carries on from the last answered question.', **TERM)], rejoin(2))],
   decisions={})

# 2 ---------------------------------------------------------------
UC(id='uc-queue-01', title='Have Claude draft an extension for an open branch, and accept it', goal='control', personas=['owner'], group='queue',
   status='wanted', origin='spec',
   trigger='An open branch needs more than a sentence: steps, a screen state, a decision.',
   outcome='The extension is in the spec; the owner saw what was written before it was written.',
   frequency={'cadence': 'daily', 'rate': 'several a day', 'by': 'claude', 'confirmed': False},
   start={'objects': {'branch': 'open', 'request': None, 'draft': None, 'screen-state': 'unreached'}},
   steps=[
     S('owner', 'On the Map, on the open branch at step 1, click Draft an extension.', 'The Ask box fills with the use case, the step and the branch.',
       'Map', 'lanes', objects=['branch'], ends=('Ask box', 'filled')),
     S('owner', 'Add a sentence. Send.', 'The branch lane says "Queued". The Inbox shows the same item as waiting.',
       'Ask box', 'filled', tr=[('request', None, 'queued')], ends=('Map', 'queued')),
     S('claude', 'Claim the request (journeys queue next --wait).', 'The lane says "Claude is drafting 1b… 0:12", with Cancel.',
       'Map', 'drafting', viewer='owner', tr=[('request', 'queued', 'working')],
       views=[{'viewer': 'owner', 'surface': 'terminal', 'screen': 'Terminal'}]),
     S('claude', 'Write the draft folder; mark the request done.', 'A blue dashed lane "1b · Claude\'s draft" appears at step 1. The Inbox row becomes "Draft ready".',
       'Map', 'draft-lane', viewer='owner', tr=[('request', 'working', 'done'), ('draft', None, 'ready')]),
     S('owner', 'Click Play draft.', 'The Walkthrough plays scenario "1b draft", blue and dashed.', 'Map', 'draft-lane', objects=['draft'], ends=('Walkthrough', 'draft')),
     S('owner', 'Click Accept…', 'A dialog lists the files it writes, the items it closes and the count changes.', 'Map', 'draft-lane', objects=['draft'], ends=('Accept dialog', 'summary')),
     S('owner', 'Click Accept.', 'The files are written. The lane turns rust. "Accepted 1b. Undo. Next: 3b draft".', 'Accept dialog', 'summary',
       tr=[('draft', 'ready', 'accepted'), ('branch', 'open', 'handled'), ('screen-state', 'unreached', 'reached')], ends=('Undo bar', 'offered'))],
   extensions=[
     X('2a', 2, 'No Claude session is working the queue.', [
        S('owner', 'Send.', 'The lane says "Queued" and stays that way. (The spec gives nothing that tells the owner nobody is listening.)', 'Ask box', 'no-worker', tr=[('request', None, 'queued')]),
        S('owner', 'In Claude Code, run /journeys:work.', 'The session waits on the queue.', **TERM)], rejoin(3), ['condition:no-worker']),
     X('2b', '3-4', 'The owner cancels while the request is queued or working.', [
        S('owner', 'Click Cancel on the lane.', 'The lane is an open branch again.', 'Map', 'drafting', tr=[('request', '-', 'cancelled')])], fail('Nothing drafted.')),
     X('2b.1a', '2b.1', 'Claude had already finished: the draft lands after Cancel.', [
        S('system', 'serve sees a draft folder for a cancelled request.', 'It is dropped and never shown (rule r-cancel; the spec is silent).', 'Map', 'lanes')], fail('Nothing drafted.'), mode='after'),
     X('3a', 3, 'Claude cannot do it.', [
        S('claude', 'journeys queue fail <id> <message>.', 'The lane says "Failed: <message>" with Retry and Cancel.', 'Map', 'failed', viewer='owner', tr=[('request', 'working', 'failed')]),
        S('owner', 'Click Retry.', 'The lane says "Queued".', 'Map', 'failed', tr=[('request', 'failed', 'queued')])], rejoin(3), ['agent:3'], mode='after'),
     X('3b', 3, 'Claude needs an answer before it can draft.', [
        S('claude', 'journeys queue ask <id> <question>.', 'The lane says "Claude has a question".', 'Map', 'question', viewer='owner', tr=[('request', 'working', 'question')])],
        cont('uc-queue-03'), ['agent:3'], mode='after'),
     X('3c', 3, 'The session dies after claiming the request.', [
        S('system', 'Nothing happens.', 'The lane says "Claude is drafting… 41:07". The request file stays "working". (The spec has no timeout and no way back to queued.)', 'Map', 'drafting'),
        S('owner', 'Give up waiting: Cancel, then ask again.', 'A new request is queued.', 'Map', 'drafting', tr=[('request', 'working', 'cancelled')])], rejoin(2), ['agent:3'], mode='after'),
     X('4a', 4, 'The draft answers the wrong thing, or only part of it.', [
        S('owner', 'Click Revise, say what is wrong, Send.', 'A request scoped to the draft is queued; the lane says "Revising".', 'Map', 'draft-lane', tr=[('request', None, 'queued')]),
        S('claude', 'Write a new draft.', 'It replaces the old one in the same lane.', 'Map', 'draft-lane', viewer='owner', tr=[('draft', 'ready', 'replaced')])], rejoin(5), ['agent:4'], mode='after'),
     X('5a', 5, 'The draft uses a screen that has no preview.', [
        S('owner', 'Click Play draft.', 'The stage shows a "Missing" placeholder for that step.', 'Map', 'draft-lane', ends=('Walkthrough', 'missing-screen'))], rejoin(6)),
     X('6a', 6, 'The draft has gone stale.', [
        S('owner', 'Look at the lane.', 'Amber: "Stale. You changed step 1 after Claude drafted 1b." Re-draft, Review anyway.', 'Map', 'stale-lane')], cont('uc-queue-02')),
     X('6b', 6, 'The owner does not want it.', [
        S('owner', 'Click Reject, type a reason.', 'The lane is an open branch again, carrying the reason.', 'Map', 'rejected-note', tr=[('draft', 'ready', 'rejected')])],
        fail('The branch stays open.')),
     X('7a', 7, 'A file changed between opening the dialog and clicking Accept.', [
        S('owner', 'Click Accept.', 'Refused: "uc-lists-01.json changed since you opened this." Nothing is written.', 'Accept dialog', 'refused', tr=[('draft', 'ready', 'stale')])],
        cont('uc-queue-02'), ['condition:file-changed']),
     X('7b', 7, 'The owner sees the result and wants it gone.', [
        S('owner', 'Click Undo.', 'See Take back an accept.', 'Undo bar', 'offered')], cont('uc-queue-04'), mode='after')],
   decisions={})

# 3 ---------------------------------------------------------------
UC(id='uc-queue-02', title='Deal with a draft that went stale', goal='control', personas=['owner'], group='queue',
   status='wanted', origin='spec',
   trigger='I kept working while Claude drafted, and changed the file the draft was based on.',
   outcome="Either a fresh draft is accepted, or the old one is merged by the owner's choice; no edit is lost without the owner choosing.",
   frequency={'cadence': 'daily', 'by': 'claude', 'confirmed': False},
   start={'objects': {'draft': 'ready', 'request': 'done', 'branch': 'open'}},
   steps=[
     S('worktree', 'The owner saves a change to the same use case file in their editor.', 'Nothing shows in the editor.', 'Editor', surface='editor', viewer='owner', objects=['draft']),
     S('system', 'serve sees the file change and compares it with the draft\'s base hash.', 'The draft lane turns amber: "Stale. You changed step 1 after Claude drafted 1b."',
       'Map', 'stale-lane', viewer='owner', tr=[('draft', 'ready', 'stale')]),
     S('owner', 'Click Re-draft.', 'A new request with the same scope is queued. (The spec does not say what happens to the stale draft; here it is replaced when the new one lands.)',
       'Map', 'stale-lane', tr=[('request', None, 'queued')]),
     S('claude', 'Claim it and read the file as it is now.', 'The lane says "Claude is drafting 1b…".', 'Map', 'drafting', viewer='owner', tr=[('request', 'queued', 'working')]),
     S('claude', 'Write a new draft; mark the request done.', 'A blue lane replaces the amber one.', 'Map', 'draft-lane', viewer='owner',
       tr=[('request', 'working', 'done'), ('draft', 'stale', 'replaced')], note='Two drafts exist here: the old one becomes replaced, a new one becomes ready. One object, one state: the new draft cannot be written.'),
     S('owner', 'Click Accept…, then Accept.', 'Written; the branch is handled.', 'Map', 'draft-lane', ends=('Accept dialog', 'summary'),
       tr=[('draft', None, 'ready'), ('branch', 'open', 'handled')], note='Should be draft ready to accepted, for the second draft.')],
   extensions=[
     X('1a', 1, 'The change was the owner accepting another draft on the same file.', [
        S('owner', 'Accept 1b. "Next: 3b draft".', '3b was drafted against the file before 1b. It is stale the moment 1b is written.', 'Accept dialog', 'summary')], rejoin(2), ['external:1']),
     X('1b', 1, 'The change was a direct edit in the explorer: a field in place, or a rule or state added to project.json.', [
        S('owner', 'Save the field.', 'Saved. Nothing warned that a draft was based on this file.', 'Map', 'editing')], rejoin(2), ['external:1']),
     X('1c', 1, 'The change was Claude editing files outside the queue.', [
        S('claude', 'Edit the use case file directly in another session.', 'The page reloads on the change.', viewer='owner', **TERM)], rejoin(2), ['external:1']),
     X('2a', 2, 'The owner puts the file back as it was.', [
        S('worktree', 'git checkout the file.', 'The hash matches the base again; the lane turns blue.', 'Map', 'draft-lane', viewer='owner', tr=[('draft', 'stale', 'ready')])], rejoin(6), mode='after'),
     X('3a', 3, 'The owner wants to keep both: Review anyway.', [
        S('owner', 'Click Review anyway.', 'The dialog lists each changed file with three choices.', 'Map', 'stale-lane', ends=('Accept dialog', 'per-file')),
        S('owner', 'Pick "take the draft" for the use case file.', "The draft's whole file is written. The owner's edit to step 1 is gone, because the choice is per file.", 'Accept dialog', 'per-file',
          tr=[('draft', 'stale', 'accepted'), ('branch', 'open', 'handled')])], ok('Accepted, with the owner\'s edit overwritten.')),
     X('3a.2a', '3a.2', 'The owner picks "ask Claude to merge".', [
        S('owner', 'Pick "ask Claude to merge".', 'A request is queued. (The spec does not say what comes back: a new draft, presumably.)', 'Accept dialog', 'per-file', tr=[('request', None, 'queued')])], rejoin(4)),
     X('3a.2b', '3a.2', 'The owner picks "keep mine" for every file.', [
        S('owner', 'Pick "keep mine" throughout, Accept.', 'Nothing is written. (Is this an accept or a reject? The spec does not say.)', 'Accept dialog', 'per-file', tr=[('draft', 'stale', 'rejected')])], fail('Draft dropped.')),
     X('3b', 3, "The owner's edit made the draft pointless.", [
        S('owner', 'Click Reject.', 'The lane goes.', 'Map', 'stale-lane', tr=[('draft', 'stale', 'rejected')])], fail('Draft rejected.')),
     X('4a', 4, 'No Claude session is working the queue.', [
        S('system', 'Nothing claims the request.', 'The lane shows the amber stale draft and "Queued" together.', 'Map', 'queued')], fail('Waiting.'), ['condition:no-worker'])],
   decisions={})

# 4 ---------------------------------------------------------------
UC(id='uc-queue-03', title="Answer Claude's question so it can finish a draft", goal='control', personas=['owner'], group='queue',
   status='wanted', origin='spec',
   trigger='Claude cannot draft the branch without a product decision only I can make.',
   outcome='Claude has the answer and the draft reflects it.',
   frequency={'cadence': 'weekly', 'by': 'claude', 'confirmed': False},
   start={'objects': {'request': 'working', 'draft': None, 'branch': 'open'}},
   steps=[
     S('claude', 'journeys queue ask: "Can Alex stop sharing a list Sam owns, or only Sam?"', 'The Inbox puts "Claude has a question" at the top; the branch lane says the same.',
       'Inbox', 'rows', viewer='owner', tr=[('request', 'working', 'question')]),
     S('owner', 'Open the row, type the answer, click Answer.', 'The answer is appended to the request. The row says "Queued".', 'Inbox', 'question-open', tr=[('request', 'question', 'queued')]),
     S('claude', 'Claim the request again.', 'The lane says "Claude is drafting…".', 'Map', 'drafting', viewer='owner', tr=[('request', 'queued', 'working')]),
     S('claude', 'Write the draft; mark the request done.', 'A blue lane appears.', 'Map', 'draft-lane', viewer='owner', tr=[('request', 'working', 'done'), ('draft', None, 'ready')]),
     S('owner', 'Click Accept…, then Accept.', 'Written; the branch is handled.', 'Map', 'draft-lane', ends=('Accept dialog', 'summary'), tr=[('draft', 'ready', 'accepted'), ('branch', 'open', 'handled')])],
   extensions=[
     X('2a', 2, 'The owner does not answer for days.', [
        S('system', 'Nothing happens.', 'The row stays at the top of the Inbox. Claude\'s loop has moved on to other requests.', 'Inbox', 'rows')], fail('The request sits in "question".')),
     X('2b', 2, 'The question shows the branch does not apply.', [
        S('owner', 'Click Not applicable… on the question, give the reason.', 'The branch is decided; the request is cancelled.', 'Inbox', 'question-open',
          tr=[('request', 'question', 'cancelled'), ('branch', 'open', 'not-applicable')])], ok('Decided without a draft.')),
     X('2c', 2, 'The owner does not know either.', [
        S('owner', 'Click Ask in interview.', 'The question goes to the interview question list. (Not offered on a question in the spec; the request has no state for "parked".)', 'Inbox', 'question-open',
          tr=[('request', 'question', 'cancelled')])], fail('Parked until the next interview.')),
     X('3a', 3, 'The session that asked is gone; another one picks the request up.', [
        S('claude', 'Claim the request, read the question and the answer from the file.', 'Drafting starts with no memory of why it asked.', 'Map', 'drafting', viewer='owner', tr=[('request', 'queued', 'working')])],
        rejoin(4), ['agent:3']),
     X('4a', 4, 'The answer raises another question.', [
        S('claude', 'journeys queue ask again.', 'The row is back at the top.', 'Inbox', 'rows', viewer='owner', tr=[('request', 'working', 'question')])], rejoin(2), ['agent:4'])],
   decisions={})

# 5 ---------------------------------------------------------------
UC(id='uc-cov-01', title='Clear the open branches in one sitting', goal='missing', personas=['owner'], group='coverage',
   status='wanted', origin='spec',
   trigger='The Inbox says 40 branches are open and most look like noise.',
   outcome='Noise is dismissed with a reason, repeated answers are one rule, and the real ones are with Claude.',
   frequency={'cadence': 'weekly', 'by': 'claude', 'confirmed': False},
   start={'objects': {'branch': 'open', 'request': None}},
   steps=[
     S('owner', 'Open Coverage; group by candidate.', '"serve has stopped" is open in 9 use cases.', 'Coverage', 'open', objects=['branch'], ends=('Coverage', 'by-candidate')),
     S('owner', 'Tick four rows that plainly do not apply, click Not applicable…, type one reason, Save.', 'Four files are written and named. The rows move to Decided.',
       'Coverage', 'selection', ends=('Coverage', 'reason-form'), tr=[('branch', 'open', 'not-applicable')]),
     S('owner', 'Tick every row of "serve has stopped" and click Make a rule.', 'A form: rule text, what it decides, where it applies.', 'Coverage', 'selection', ends=('Coverage', 'rule-form')),
     S('owner', 'Write the rule, leave the scope at "everywhere", Save.', 'project.json is written. Each row says "by rule r-serve-stopped".', 'Coverage', 'rule-form', tr=[('branch', 'open', 'rule')]),
     S('owner', 'Open the one use case where the rule is wrong and mark it "not here".', 'That branch is open again in this use case only.', 'Map', 'lanes', tr=[('branch', 'rule', 'open')]),
     S('owner', 'Back in Coverage, click Ask Claude to draft all 9.', 'Nine requests are queued; nine rows say "Queued".', 'Coverage', 'open', tr=[('request', None, 'queued')])],
   extensions=[
     X('2a', 2, 'One of the ticked rows already has a draft or a running request.', [
        S('owner', 'Save.', 'The branch is decided not applicable. (The spec does not say what happens to its draft or request.)', 'Coverage', 'reason-form', tr=[('branch', 'open', 'not-applicable')])], rejoin(3)),
     X('2b', 2, 'One of the four files changed on disk.', [
        S('owner', 'Save.', 'Three are written, one is refused with a conflict. (All or nothing? The spec says one POST writes one file.)', 'Coverage', 'reason-form')], rejoin(3), ['condition:file-changed']),
     X('4a', 4, 'The rule would close branches the owner did not tick.', [
        S('owner', 'Save.', '"Closes 14 branches in 9 use cases, 5 of them not selected." (Needed; the spec only shows closures after the write.)', 'Coverage', 'rule-form')], rejoin(5)),
     X('4b', 4, 'A ready draft is based on project.json.', [
        S('owner', 'Save.', 'The rule is written; the draft turns stale.', 'Coverage', 'rule-form')], cont('uc-queue-02'), mode='after'),
     X('5a', 5, 'The branch was decided by hand, not by rule, and the owner changes their mind.', [
        S('owner', 'Look for a way to reopen a "not applicable".', 'There is none: the spec lists no action that removes a decision.', 'Coverage', 'open', tr=[('branch', 'not-applicable', 'open')])], fail('Edit the JSON by hand.')),
     X('6a', 6, 'Nine drafts come back for three files.', [
        S('owner', 'Accept the first.', 'Every other draft on that file turns stale.', 'Accept dialog', 'summary')], cont('uc-queue-02'), mode='after'),
     X('6b', 6, 'No Claude session is working the queue.', [
        S('owner', 'Click Ask Claude to draft all 9.', 'Nine rows say "Queued".', 'Ask box', 'no-worker')], fail('Waiting.'), ['condition:no-worker'])],
   decisions={})

# 6 ---------------------------------------------------------------
UC(id='uc-walk-01', title='Play a use case, an extension and a draft', goal='model', personas=['owner'], group='walkthrough',
   status='wanted', origin='spec',
   trigger='I want to see the thing happen, not read JSON.',
   outcome='The owner has watched the main scenario, one extension and one draft on the real previews.',
   frequency={'cadence': 'daily', 'by': 'claude', 'confirmed': False},
   start={'objects': {'draft': 'ready', 'screen': 'built'}},
   steps=[
     S('owner', 'Open the use case and press 2.', 'The Walkthrough opens on the main scenario, step 1, Mock.', 'Use cases', 'list', ends=('Walkthrough', 'main')),
     S('owner', 'Press Space.', 'The steps play with their beats. The stage follows each step\'s screen and state.', 'Walkthrough', 'main', objects=['screen']),
     S('owner', 'Pick 2a in the Scenario switch.', 'Main step 1, then 2a\'s steps marked, then "rejoins 3".', 'Walkthrough', 'extension'),
     S('owner', 'Pick "1b draft".', 'Blue and dashed. The draft\'s steps play on the same previews.', 'Walkthrough', 'draft', objects=['draft']),
     S('owner', 'At the step with two viewers, look at both phones.', "Sam's phone and Alex's phone side by side.", 'Walkthrough', 'two-viewers')],
   extensions=[
     X('2a', 2, 'A step is on a screen with no preview.', [
        S('owner', 'Press Space.', 'A "Missing" placeholder with the screen name and state.', 'Walkthrough', 'missing-screen')], rejoin(3)),
     X('2b', 2, "The preview ignores the step's screenState.", [
        S('owner', 'Press Space.', 'The step says "Share sheet · Offline"; the stage shows the default sheet. Nothing flags it.', 'Walkthrough', 'main')], fail('The owner believes a state is drawn that is not.')),
     X('3a', 3, 'The extension is at "*" or a range.', [
        S('owner', 'Pick "*a".', 'It plays leaving at step 1, labelled "at any step".', 'Walkthrough', 'extension')], rejoin(4)),
     X('4a', 4, 'The draft is not one extension: it reorders main steps, adds a use case, or touches three use cases.', [
        S('owner', 'Look for the draft in the Scenario switch.', 'The spec only defines "<id> draft" scenarios, one per drafted extension.', 'Walkthrough', 'main')], fail('The draft cannot be played.')),
     X('4b', 4, 'The owner likes the draft and wants to accept it from here.', [
        S('owner', 'Look for Accept.', 'Accept is on the Map and in the Inbox, not in the Walkthrough.', 'Walkthrough', 'draft', ends=('Map', 'draft-lane'))], cont('uc-queue-01'), mode='after'),
     X('5a', 5, 'The owner switches to Live on an extension or a draft.', [
        S('owner', 'Press L.', 'Live is for the main scenario only this round.', 'Walkthrough', 'extension')], fail('No Live.'))],
   decisions={})

# 7 ---------------------------------------------------------------
UC(id='uc-edit-01', title="Fix a line of text where I'm reading it", goal='model', personas=['owner'], group='edit',
   status='wanted', origin='spec',
   trigger='The outcome reads wrong and I know the right words.',
   outcome='The file holds the new text; the owner knew which file before saving.',
   frequency={'cadence': 'daily', 'rate': 'many a day', 'by': 'claude', 'confirmed': False},
   start={'objects': {'use-case': 'wanted'}},
   steps=[
     S('owner', 'On the Map, click the pencil beside the Outcome.', 'The field opens with a dark border: "Saves to .journeys/use-cases/uc-lists-01.json".', 'Map', 'lanes', objects=['use-case'], ends=('Map', 'editing')),
     S('owner', 'Type the new text. Save.', 'The file is written. The Map and every other lens show the new text.', 'Map', 'editing', ends=('Map', 'lanes'))],
   extensions=[
     X('1a', 1, 'The change is not text: reorder steps, or remove something that is referred to.', [
        S('owner', 'Click the control.', 'The Ask box opens, filled.', 'Map', 'lanes', ends=('Ask box', 'filled'))], cont('uc-queue-01')),
     X('2a', 2, 'The file changed on disk since the page loaded it.', [
        S('system', 'Refuse the save.', 'Both versions are shown side by side. (Of the field or of the file? The spec does not say.)', 'Map', 'conflict', viewer='owner'),
        S('owner', 'Keep mine.', 'Saved over the other change to that field.', 'Map', 'conflict', ends=('Map', 'lanes'))], ok('Saved.'), ['condition:file-changed']),
     X('2b', 2, 'A ready draft was based on this file.', [
        S('system', 'Compare hashes.', 'The draft lane turns amber. Nothing warned before the save.', 'Map', 'stale-lane', viewer='owner')], cont('uc-queue-02'), mode='after'),
     X('2c', 2, 'serve has stopped.', [
        S('owner', 'Save.', '"Could not save: the server is not running." The typed text stays in the field.', 'Map', 'editing')], fail('Not saved.'), ['condition:serve-stopped']),
     X('2d', 2, 'A live update arrives while the owner is typing.', [
        S('system', 'Push a change event; the page reloads the document.', 'The field must keep its text and focus, and say the file changed under it. (Not in the spec.)', 'Map', 'editing', viewer='owner')], rejoin(2), ['condition:file-changed']),
     X('2e', 2, 'The new text is empty or breaks validate.', [
        S('owner', 'Save.', 'Refused, with the validate message beside the field.', 'Map', 'editing')], rejoin(2), ['condition:invalid-model'])],
   decisions={})

# 8 ---------------------------------------------------------------
UC(id='uc-queue-04', title='Take back an accept', goal='control', personas=['owner'], group='queue',
   status='wanted', origin='spec',
   trigger='I accepted a draft and saw at once it was wrong.',
   outcome='The files are as they were before the accept and the branch is open again.',
   frequency={'cadence': 'weekly', 'by': 'claude', 'confirmed': False},
   start={'objects': {'draft': 'accepted', 'branch': 'handled', 'screen-state': 'reached'}},
   steps=[
     S('owner', 'Click Undo on "Accepted 1b."', 'The previous contents are restored from the log entry.', 'Undo bar', 'offered',
       tr=[('draft', 'accepted', 'undone'), ('branch', 'handled', 'open'), ('screen-state', 'reached', 'unreached')], ends=('Map', 'lanes')),
     S('owner', 'Check the Map.', 'Lane 1b is gone. The branch at step 1 is open. The counts are what they were.', 'Map', 'lanes', objects=['branch'])],
   extensions=[
     X('1a', 1, 'A later write touched one of those files.', [
        S('owner', 'Look for Undo.', '"Undo is no longer possible: uc-lists-01.json changed since."', 'Undo bar', 'unavailable')], fail('Ask Claude to remove the extension, or use git.')),
     X('1b', 1, 'The page was reloaded, or the owner came back the next day.', [
        S('owner', 'Look for Undo.', 'The bar is gone. No screen lists the log.', 'Map', 'lanes')], fail('Use git.')),
     X('1c', 1, 'The owner wants to undo a reject instead.', [
        S('owner', 'Click Undo on "1b rejected".', 'The mockup offers it. The draft folder was deleted on reject, so the log entry would have to hold the whole draft.', 'Map', 'rejected-note')], fail('Not defined.')),
     X('2a', 2, 'The owner wants the draft back to change one line of it.', [
        S('owner', 'Look for the draft.', 'Gone: accept deleted the folder, undo restored only the old files. Ask again.', 'Map', 'lanes')], cont('uc-queue-01'), mode='after')],
   decisions={})

# 9 ---------------------------------------------------------------
UC(id='uc-screens-01', title='Get a missing screen drawn and its unreached state walked', goal='missing', personas=['owner'], group='screens',
   status='wanted', origin='spec',
   trigger='Screens says the Share sheet is first to build and one of its states is reached by nothing.',
   outcome='The screen has a preview and every state is reached by an accepted scenario, or removed.',
   frequency={'cadence': 'weekly', 'by': 'claude', 'confirmed': False},
   start={'objects': {'screen': 'missing', 'screen-state': 'unreached', 'branch': 'open'}},
   steps=[
     S('owner', 'Open Screens, then Share sheet.', 'Missing, rank 1. Four state tiles, all placeholders; "Already shared: no scenario reaches it".', 'Screens', 'list', objects=['screen', 'screen-state'], ends=('Screen', 'missing')),
     S('owner', 'In Claude Code, ask for the Share sheet preview (/journeys:screens).', 'Claude reads the screen, its states and the steps that show it.', **TERM),
     S('claude', 'Build the preview page; set the screen to built in project.json.', 'The Screen page redraws: four tiles, each the one preview sent a different screenState.',
       'Screen', 'tiles', viewer='owner', tr=[('screen', 'missing', 'built')]),
     dict(S('owner', 'On the "Already shared" tile, click Draft an extension; review and accept the draft.', 'The loop of uc-queue-01.', 'Screen', 'unreached-tile'), include='uc-queue-01'),
     S('owner', 'Go back to the Share sheet page.', '"Already shared: reached by uc-lists-01 1b."', 'Screen', 'tiles', tr=[('screen-state', 'unreached', 'reached'), ('branch', 'open', 'handled')],
       note='These transitions happen inside the included use case; they are repeated here because an include passes no state back.')],
   extensions=[
     X('2a', 2, "The owner asks in the explorer's Ask box instead.", [
        S('owner', 'Type "build the Share sheet preview" and Send.', 'Queued.', 'Ask box', 'filled'),
        S('claude', 'Claim it.', 'A preview is not a model file, so it cannot go in a draft. Claude fails the request, or breaks the draft-only rule.', 'Map', 'failed', viewer='owner')], fail('Not built.')),
     X('3a', 3, "The preview ignores screenState.", [
        S('claude', 'Build a page that draws only the default state.', 'Four identical tiles. Nothing flags it.', 'Screen', 'tiles', viewer='owner', tr=[('screen', 'missing', 'built')])], fail('States look drawn that are not.'), ['agent:3']),
     X('3b', 3, 'A ready draft is based on project.json.', [
        S('claude', 'Write "status": "built" into project.json.', 'The draft turns stale.', 'Screen', 'tiles', viewer='owner', tr=[('screen', 'missing', 'built')])], cont('uc-queue-02'), ['agent:3'], mode='after'),
     X('4a', 4, 'The state should not exist.', [
        S('owner', 'Click Remove the state.', 'Removed, since nothing refers to it.', 'Screen', 'unreached-tile', tr=[('screen-state', 'unreached', 'removed')])], ok('State cut.')),
     X('4b', 4, 'The draft is there but not accepted yet.', [
        S('owner', 'Go back to the Share sheet page.', '"Already shared: reached by 1b draft. Unreached today; Accept would change that."', 'Screen', 'draft-tile')], rejoin(4))],
   decisions={})

# 10 --------------------------------------------------------------
UC(id='uc-live-01', title='Find out the app no longer matches the main scenario, and put it right', goal='match', personas=['owner'], group='live',
   status='wanted', origin='spec',
   trigger='I changed the app last week and have not looked at this use case since.',
   outcome='The app and the main scenario agree again, and the owner chose which one changed.',
   frequency={'cadence': 'weekly', 'by': 'claude', 'confirmed': False},
   start={'objects': {'use-case': 'exists', 'request': None}},
   steps=[
     S('owner', 'Run journeys drift against the running app.', 'Each main scenario is walked.', objects=['use-case'], **TERM),
     S('app', 'Put the new task at the bottom of Today, not the top.', 'The run records that step 2 differs.', viewer='owner', **TERM),
     S('system', 'Compare the run with the main scenario.', 'An Inbox row: "Drift. Capture a task: step 2 differs on the app."', 'Inbox', 'rows', viewer='owner'),
     S('owner', 'Click See Live.', 'The Walkthrough shows the mock and what the test saw at step 2.', 'Inbox', 'rows', ends=('Walkthrough', 'live-differs')),
     S('owner', 'Click Ask Claude to fix, and say the app is wrong.', 'A request is queued.', 'Walkthrough', 'live-differs', tr=[('request', None, 'queued')]),
     S('claude', 'Claim the request.', 'The row says "Claude is working on it".', 'Inbox', 'rows', viewer='owner', tr=[('request', 'queued', 'working')]),
     S('claude', 'Fix the app code; mark the request done.', 'The row says "Done". (The spec says done comes "with draft"; there is none here, because code is not a model file.)',
       'Inbox', 'rows', viewer='owner', tr=[('request', 'working', 'done')]),
     S('owner', 'Run journeys drift again.', 'The row leaves the Inbox.', **TERM)],
   extensions=[
     X('2a', 2, 'The app is not running, or the walk times out.', [
        S('app', 'Refuse the connection.', 'drift exits with an error; no run is saved; the Inbox does not change.', viewer='owner', **TERM)], fail('No result.'), ['external:2']),
     X('4a', 4, 'The difference is in an extension, not the main scenario.', [
        S('system', 'Nothing.', 'Extensions are not walked this round, so no row ever appears.', 'Inbox', 'rows')], fail('Drift not found.')),
     X('5a', 5, 'The spec is wrong, not the app.', [
        S('owner', 'Go to the Map and edit step 2 in place.', 'See Fix a line of text.', 'Map', 'editing')], cont('uc-edit-01')),
     X('5b', 5, 'The owner does not say which is wrong.', [
        S('claude', 'Ask: "Should the spec change, or the app?"', '"Claude has a question."', 'Inbox', 'rows', viewer='owner', tr=[('request', '-', 'question')])], cont('uc-queue-03'), ['agent:6'], mode='after'),
     X('8a', 8, 'The owner does not run drift again.', [
        S('system', 'Nothing.', 'The row stays, though the app is fixed: neither See Live nor Ask Claude to fix clears it.', 'Inbox', 'rows')], fail('A stale row.'))],
   decisions={})

# 11 --------------------------------------------------------------
UC(id='uc-review-01', title="Show a use case to someone and act on what they say", goal='show', personas=['owner', 'guest'], group='review',
   status='wanted', origin='spec',
   trigger='Jordan will use this product; I want to know if the sharing flow makes sense to them.',
   outcome="Jordan's comment is answered in the model or with a reply, and marked addressed.",
   frequency={'cadence': 'monthly', 'by': 'claude', 'confirmed': False},
   start={'objects': {'comment': None, 'use-case': 'wanted'}, 'conditions': ['read-only-build']},
   steps=[
     S('owner', 'Run journeys build and send Jordan the file.', 'One self-contained HTML file.', requires='owner', objects=['use-case'], **TERM),
     S('guest', 'Open the file and play the Walkthrough.', 'The main scenario plays; the page says it is a read-only copy.', 'Built page', 'walkthrough'),
     S('guest', 'Press C, click the element, type a comment. Then Copy comments for Claude, and send the text to the owner.', 'The comment is kept in the browser until copied.',
       'Built page', 'comment-form', ends=('Built page', 'copy-comments')),
     S('owner', 'Run journeys comments import <file>.', 'review/comments.json has the comment, anchored to the use case and step 2.', requires='owner', tr=[('comment', None, 'open')], **TERM),
     dict(S('owner', 'In the Inbox, on the comment row, click Ask Claude to address; review and accept the draft.', 'The loop of uc-queue-01.', 'Inbox', 'rows', requires='owner'), include='uc-queue-01'),
     S('owner', 'Click Mark addressed.', 'The row leaves the Inbox.', 'Inbox', 'rows', requires='owner', tr=[('comment', 'open', 'addressed')])],
   extensions=[
     X('2a', 2, 'Jordan never opens it.', [
        S('system', 'Nothing.', 'Nothing in Journeys knows a file was sent.', 'Inbox', 'rows')], fail('No feedback.'), ['silent:2']),
     X('2b', 2, 'The owner shows it on their own machine instead.', [
        S('guest', 'Press C on the served page, type a comment.', 'Saved straight to review/comments.json, with every edit control in reach of a guest.', 'Walkthrough', 'main')], rejoin(5), ['permission:1']),
     X('3a', 3, 'The steps were renumbered between the build and the import.', [
        S('owner', 'Import.', 'The comment says step 2; step 2 is now a different step. Nothing detects it.', **TERM)], fail('The comment points at the wrong step.')),
     X('5a', 5, 'The comment needs a reply, not a change.', [
        S('owner', 'Click Reply, type, Mark addressed.', 'The reply is saved. Jordan never sees it unless the owner sends a new file.', 'Inbox', 'rows', tr=[('comment', 'open', 'addressed')])], ok('Answered.'))],
   decisions={})

os.makedirs(os.path.join(OUT, 'use-cases'), exist_ok=True)
DEC = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
json.dump(project, open(os.path.join(OUT, 'project.json'), 'w'), indent=2, ensure_ascii=False)
for u in ucs:
    u['decisions'] = DEC.get(u['id'], {})
    json.dump(u, open(os.path.join(OUT, 'use-cases', u['id'] + '.json'), 'w'), indent=2, ensure_ascii=False)
print(len(ucs), 'use cases,', sum(len(u['extensions']) for u in ucs), 'extensions')
