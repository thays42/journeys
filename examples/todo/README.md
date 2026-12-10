# Todo: a todo app for two people who share lists

This is the medium example of Journeys, and its richest model.

**The product.** Todo is a phone app (with a watch for notifications and a desk view for the week). Sam keeps the
lists. Alex, Sam's partner, edits the lists Sam shares. Jo, next door, may only look at the shopping list. The
interesting part is what happens between them: inviting someone by email or by link, saying yes or no, roles (Can
edit, Can view), two people changing the same list at the same moment, asking someone to do a task, comments on a
task, notifications to the other person, leaving a list or taking someone off it, and ticking things off in a shop
with no signal.

**What the example shows.** A model the way a person has it after one interview with Sam and Alex
(`.journeys/notes/`) and a first round of review: 3 personas, 5 goals, 17 use cases, 44 extensions, 7 objects,
4 conditions, 10 rules, 17 screens. Some questions are answered, some are open on purpose, and Claude has left
drafts, a question and a reply in the Inbox. The previews are the app's own views (`app/`), so the Walkthrough plays
on real screens.

## View it

From the repository root:

```bash
node cli/journeys.mjs serve examples/todo
# open http://127.0.0.1:4321/
```

The explorer saves edits into `examples/todo/.journeys/` and writes git-ignored files there (`history.jsonl`,
`requests/.worker`). To start again: `git checkout examples/todo && git clean -fdX examples/todo/.journeys`.

The app on its own, to try the flows by hand:

```bash
node examples/todo/app/serve.mjs   # http://127.0.0.1:4040/lists
```

`?seed=shared` starts with Groceries shared with Alex (editor) and Jo (viewer); `?as=alex` or `?as=jo` shows the app
as that person. For example: `http://127.0.0.1:4040/lists/groceries?seed=shared&as=jo`.

## A review path, in 11 stops

1. **Use cases** (left rail). The 17 use cases, grouped by persona, then goal. Each row has layer chips: filled
   means the use case has that layer, outlined ("People?") means not modelled yet, which counts as unknown, not as
   zero. Look at *Copy a list for the next trip* (`uc-lists-03`): a sketch with steps and one extension only. *Tell
   the others about a change* is a sub-function, listed under its own heading. The goal *Plan the week's meals
   together* has no use case yet (Alex named it at the end of the interview). Try **Group by: Product area**.

2. **Share a list with Alex → Definition** (`uc-lists-01`). Two variants (by email or by link; as editor or as
   viewer). Step 2 shows the people-and-systems layer: it needs the role *owner*, uses the *Email service*, enters
   *email* and checks the limit *list-people*. Step 4 has a second viewer: Sam sees Alex join on the List screen.
   **Try:** click the pencil next to a trigger, change the words, press Enter. The file
   `use-cases/uc-lists-01.json` changes, and History lists the edit with Undo.

3. **Change the shopping list while Alex is in it → Walkthrough** (`uc-together-01`). Press **Play**. Step 1 taps
   the title of *Buy oat milk* on Sam's phone; step 2 types *Oat milk (2 litres)*; on Alex's phone (switch the
   viewer at step 2) the row lights up with Sam's face; step 3 is Alex ticking it in the shop. Then pick scenario
   **2a**: both change the title at the same moment, and the second save shows both titles with *Keep mine* and
   *Keep Alex's*. The dashed **Draft Main** is Claude's draft, which is now stale (stop 7).

4. **Shop with no signal → Walkthrough** (`uc-together-05`). The List screen in state *offline*: Alex's ticks wait
   on the phone ("Offline · 2 changes waiting to be sent"), then *synced*, and on Sam's phone they arrive. Scenario **2a** is the hard
   one: Sam deleted *Bin bags* while Alex was offline, so that tick cannot be sent and Alex is told which.

5. **Share a list with Alex → Map**. The main scenario down the left, the branches of each step beside it.
   Look for: *1b* ends in success; *2a* (send a link instead) rejoins step 4; *2c* (mistyped address) tries step 2
   again; *2d* (Alex is not on Todo) has a **nested** extension *2d.2a* (Alex already has an account); *3a*
   (Alex doesn't open the invite) nests *3a.1a* (Sam gives up). The open branch (the limit of 10 people) is red.
   At the top, *\*crash* is the product-wide extension; **Not here…** would decide it does not apply here.

6. **Coverage**. The four numbers: 44 extensions, 24 open, 48 dismissed (18 not applicable, 8 elsewhere, 22 by
   rule), 11 unpredicted. The open ones include questions kept open on purpose (*Kept open*, with the reason: "Ten
   is a guess…"). Switch to **By question** and find *Someone else changes it at the same moment*: one rule
   (*r-ticks*: two ticks of one task agree) closes it in three use cases, one has an extension for it, two decide it
   does not apply, and two are kept open. **Try:** on an open row, **Not applicable…**: Save stays off until you type a reason.

7. **Inbox**. What Claude left for you:
   - a fresh draft with three groups (*Sam deletes a task Alex was asked to do*): **Accept** one group on its own,
     then look at Coverage: its open count drops by one;
   - a stale draft on *Change the shopping list…*: its step change no longer applies, because the step was edited
     after Claude wrote it. Its other group still shows **Accept**; **Re-draft** sends it back to Claude;
   - a question from Claude (*which wins, Sam's untick or Alex's offline tick?*): **Try:** **Answer…** or
     **Decide: not applicable…**;
   - a reply from Claude about the sketch in stop 1, and a queued request nobody has claimed yet;
   - *they change the task again is open in 5 use cases*: **Decide for all…** writes one rule for all five;
   - unreviewed decisions Claude made, and model checks (stop 9).

8. **Screens**. 17 screens; *Date picker* and *Sign up* are still to build, ranked by how often their use cases
   happen. Open **List**: 9 states, each drawn by the app (shared, offline, synced, could not send, someone else
   live, view only, removed, archived). Open **Share sheet** for the invite states, **Invite** for the four answers.
   *Today: empty*, *Today: offline* and *Activity: empty* are unreached (see Warnings).

9. **Objects**. Open **Invite**: waiting, accepted, said no, expired (the timer: a week), cancelled, bounced (the
   email service). Every transition has a cause. **List**, **Member**, **Assignment** and **Comment** show the
   uncaused ones, each a real gap (see Warnings).

10. **Conditions**. *Offline* is asked once for the product and closed by the rule *r-offline*. *First run* is open.
    *Notifications off* and *Someone else changes it at the same moment* vary by use case; the second has every
    status at once.

11. **Comments**. On *Change the shopping list while Alex is in it*, at the foot of the Definition: Dana's comment
    on step 2 (a main step) and Lee's on step 2a.1 (an extension step). *Share a list with Alex* has one on step 2,
    with a reply. In a terminal: `node cli/journeys.mjs comments examples/todo`.

## How the layers are used

| Layer | Where in this example |
|---|---|
| 0. Sketch | every use case; `uc-lists-03` stops here (plus the Conditions chip, see Known issues) |
| 1. Screens | 17 screens with named states; every step has a screen except in the sketch and the first (system) step of *Plan the week* |
| 2. People and systems | personas Sam, Alex and Jo with roles owner, editor, viewer; actors *Email service* (external), *Push service* (external) and *clock* (timer); `requires`, `inputs`, `checks`, `uses` and `views` on steps |
| 3. Objects | task, list, invite, member, assignment, comment, change (made offline); `transitions` on steps and `start.objects` |
| 4. Conditions and rules | offline, first run, notifications off, someone else at the same moment; 10 rules, among them the permission rules *r-owner* and *r-viewer* |

The question kinds the collaboration brings: **timer** (`object:invite:expired`, the clock), **other person**
(`silent:alex@read`: Alex never opens the invite), **permission** (`permission:owner@send`,
`permission:editor@rename`: closed by the rules *r-owner* and *r-viewer*), **external**
(`external:mail@send`: the email bounces). Run `node cli/journeys.mjs coverage examples/todo` for the full list.

## Warnings

`node cli/journeys.mjs validate examples/todo` gives `17 use cases, 0 errors, 10 warnings`. Each is left on purpose:

- **goal meals has no use case**: Alex named the goal at the end of the interview; there was no time for it.
- **Activity:empty, Today:empty, Today:offline unreached**: the screens draw them and the app has them, but no use
  case is written that starts there yet (first run is still open; see Conditions).
  *Activity: empty* is decided not applicable as a question, but the state stays.
- **Quick add:empty-title unreached**: Claude's draft *Saving with nothing typed* in the Inbox reaches it.
- **assignment assigned>assigned, comment posted>posted uncaused**: giving a task to someone else and editing a
  comment. The first is decided by the rule *r-reassign*; the second is the open question in *Ask about a task
  where it is* (Sam and Alex disagree).
- **list archived>private, private>archived uncaused**: archiving a list nobody shares, and restoring it. *Archive a
  finished list* covers the shared list only.
- **member viewer>none uncaused**: taking a viewer off a list. *Take someone off a list* is written for Alex, an
  editor; for Jo it is the same steps, not yet written down.

## Files

```
.journeys/project.json          personas, goals, screens, objects, conditions, rules, product decisions
.journeys/use-cases/*.json      one file per use case
.journeys/drafts/               Claude's drafts (d-deleted-first, d-tick-wording, d-empty-title)
.journeys/requests/             requests to Claude: queued, a question, a reply (force-added; requests/ is git-ignored)
.journeys/review/comments.json  review comments
.journeys/notes/                the interview notes and question list
app/                            the app: data.js (state and actions), views.js (screens), main.js (routes and taps)
screens/app.html                the previews: each screen state, drawn by the app's own views
```

`node --test test/example-todo.test.js` checks the example: it validates, every preview loads and every tap lands
(`journeys check`), the coverage counts, and the app's share, remove and assign flows.

## Known issues

- The layer chips show *Conditions* on every use case, also the sketch, because one condition is asked per use case.
- Review comments show at the foot of the Definition only, not in the Inbox.
