# Tutorial: your first product model

> **Prefer to learn by doing?** Run `node cli/journeys.mjs tutorial` and open http://127.0.0.1:4321/. The same ideas,
> as an interactive tutorial inside the explorer: a coach panel points at each control, checks each step as you do it,
> and quizzes you. Claude is scripted there, so it needs no Claude Code session. This page is the written version.

Journeys keeps a model of your product in a folder of JSON files.
The model holds goals, personas, use cases, screens, objects, conditions and rules.
From the model, the tool derives questions that no use case answers yet. These are the open branches.
You edit and decide in a browser app, the explorer. Claude proposes drafts, and a draft changes nothing until you accept it.

This tutorial takes about 45 minutes. Parts 1 to 3 use an example. Part 4 builds your own model in the explorer. Parts 5 and 6 go back to the example.

## Before you start

You need Node 18 or later and a clone of this repository. Run the commands in parts 1 to 3 from its root.
You need Claude Code for part 5 only.

Four words are used throughout:

- **Use case**: one goal's path through the product. It has a trigger, an outcome and a main scenario of steps.
- **Extension**: what else can happen at a step. It has a `when`, its own steps and an end.
- **Open branch**: a question that the model asks and that nothing answers yet.
- **Draft**: a change that Claude proposes. It waits in the Inbox until you accept or reject it.

## 1. Look around

The todo example is a model of a shared todo app. It has 17 use cases.

```bash
node cli/journeys.mjs serve examples/todo
```

Start the explorer with this command. Then open http://127.0.0.1:4321/ in a browser.

The explorer saves your changes into `examples/todo/.journeys/`. Parts 2 and 3 change files there.
To go back to the committed state later, stop the server and run
`git checkout examples/todo && git clean -fdX examples/todo/.journeys`.
The first command restores the model files. The second removes what the explorer wrote beside them (its history and its own state).
File paths in this tutorial, such as `use-cases/uc-lists-02.json`, are inside that `.journeys/` folder.

**The rail.** The left rail has three parts.
**Work** holds Inbox, Coverage and History. **Model** holds Use cases, People, Screens, Objects and Conditions.
**Setup** holds Project and Guide. The words beside a name are counts: *2 missing* means two screens have no preview page, and
*4 uncaused* means four object changes that no step makes.
The header says *No Claude session* until Claude Code is listening (part 5).

**The Inbox.** The Inbox opens first. It lists everything that needs you.
The buttons at the top filter it by kind:

- **Drafts**: changes Claude proposes. **Requests**: what you asked Claude and it has not finished. **Replies**: Claude's questions to you.
- **Questions**: use cases with open questions. A branch marked *Kept open* is one you chose to leave undecided for now.
- **Unreviewed**: decisions in a use case that you have not confirmed yet. **Model checks**: gaps in the model itself, such as a use case with a layer not modelled. **Outside**: files changed outside Journeys.

The **Later** button on an item sets it aside; the *Later* filter at the top shows what you set aside.

**A use case.** Click **Use cases**, then click *Share a list with Alex* in the table. A use case has three tabs.
The table's *Layers* column says how much of each use case is described: a *sketch* has only steps, and each layer
(Screens, People, Objects, Conditions) is named once the use case uses it. *Not modelled* means that layer is not used yet.

- **Definition** shows everything in the file: goal, personas, trigger, outcome, the main scenario and the extensions.
  Extensions are numbered from the step where they start: *1a*, *2a*, *2d.2a*.
- **Walkthrough** plays a scenario on the screens. Click **Play**.
  The list under **Scenario** holds the main scenario and one entry for each extension. Click *2a* to see that path.
  The entry *\*crash* is an extension written once for the whole product, so it appears in every use case.
- **Map** shows the main scenario on the left and the branches of each step beside it.
  An extension is a branch. An open branch is in red dashes, marked **Open** or **Kept open**.

The keys `1`, `2` and `3` switch between the tabs.

**Coverage.** Click **Coverage**. It has four numbers at the top.
*Extensions* counts the extensions written. *Open* counts the questions still to decide.
*Dismissed* counts the questions closed as not applicable, as answered elsewhere, or by a rule.
*Unpredicted* counts the extensions that no question foresaw.
The search box starts with `decision:open`, so the list shows only open branches.
**By use case** and **By question** change the grouping.

## 2. Decide, edit, undo

### Decide an open branch

An extension, a decision or a rule closes an open branch. Here you decide one.

1. In **Coverage**, find *Archive a finished list*.
2. On the row *already there: already archived*, click **Not applicable…**.
3. Type a reason in the field *Why it does not apply*. **Save decision** stays off until you type one.
4. Click **Save decision**.

The Coverage count in the rail drops from 24 to 23.
The decision is now in `use-cases/uc-lists-02.json`, with your reason.
The other buttons on a row are **Write it myself** (you write the extension, see part 4), **Elsewhere…** (another use case
answers it) and **Draft an extension** (a request to Claude, see part 5).

The rail's count is two higher than the count on the Use cases page. The rail also counts the questions asked once for
the whole product; the Use cases page counts only the open branches of use cases.

### Edit a field in place

1. Click **Use cases**, then *Copy a list for the next trip*.
2. On the **Definition** tab, click the pencil next to the trigger. (A use case with several triggers has a pencil for each.)
3. Change the words.
4. Press Enter.

The explorer writes `use-cases/uc-lists-03.json` at once. A message at the bottom says *Saved trigger* and offers **Undo**.
Every field with a pencil works the same way.

### Undo from History

1. Click **History**. It lists your decision and your edit, newest first.
2. Click **Undo** on the decision.

The entry is marked *Undone*, and the Coverage count is 24 again. The undo is itself a new entry at the top of the list.
The explorer never commits to git. `node cli/journeys.mjs history examples/todo` prints the same entries in a terminal,
as the file and path each one changed.

## 3. Review a draft from Claude

The example has three drafts in the Inbox. Blue dashes always mean Claude.
A draft has one or more groups. Each group is one independent change, and you accept or reject groups one at a time.

### Accept one group

1. Click **Inbox**.
2. Find the first draft: *Sam deletes a task Alex was asked to do*. It has three groups, each marked *Ready*.
3. Click **Accept** on the group *Extension deleted-first*.
   A box shows what the group does: the file it writes and the change in the counts.
4. Click **Accept** in the box.

The group is marked *Accepted*. The other two groups stay a draft.
The Coverage count drops by one, because the new extension answers an open branch.
**Accept all…** accepts every group that is left. **Revise** asks Claude for a new version of the draft.

### Reject with a reason

1. Find the second draft: *Saving with nothing typed*.
2. Click **Reject**.
3. Type a reason in the *Reason (optional)* field. Claude reads it when it drafts again.
4. Click **Reject** below the field.

The draft leaves the Inbox. Its branch was open all along; it loses its *Draft* tag and goes back to the Inbox's Branches.
History lists the rejected draft with your reason.

The third draft is marked *Stale*: a step changed after Claude wrote the draft, so one group no longer applies.
You can accept the group that is still *Ready*, or click **Re-draft** to send the draft back to Claude.

Stop the server with Ctrl+C.

## 4. Start your own model

This part builds a small model, a reading list, in the explorer. You do not edit a file.
The explorer has its own short version of this part: **Guide**, at the bottom of the rail. It lists twelve steps in the same order and ticks each one when your model shows it. It stores nothing; the ticks are read from the model.

Work in your own project folder. Define a short name for the CLI, create the model, and start the explorer:

```bash
J="node /path/to/journeys/cli/journeys.mjs"
$J init --name "Reading list"
$J serve
```

`init` writes `.journeys/project.json`, an empty `.journeys/use-cases/` and `.journeys/.gitignore`.
`serve` prints the address to open. Keep it running, and run the other `$J` commands in a second terminal, in the same folder.

A model starts light. Each layer is optional, and each layer makes the model ask more questions.
The tool reads the layers from what a use case contains.

### Layer 0: a sketch

An empty model opens on **Start your model**.

1. In *Who uses the product?*, type `Rae`.
2. In *What do they want?*, type `Remember the books people recommend`.
3. In *Use case title*, type `Add a book a friend recommends`.
4. In *Steps, one per line*, type two lines: `Open the app and tap Add.` and `Type the title and tap Save.`
5. Click **Create**. It stays off until all four boxes are filled.

The explorer writes the persona, the goal and the use case file, and opens the **Definition** of the use case.
A persona is a person the product serves. A goal is what a persona wants.

6. Click the pencil beside *No trigger written*. Type `A friend names a book at dinner.` and press Enter.
7. In the same way, set the outcome: `The book is on the list before Rae forgets the title.`
8. Click the pencil beside *No response written* under step 1. Type `A field for the title appears.`
   For step 2, type `The book is at the top of the list.`

A step has an action (what the person does) and a response (what the product does back).
Now write one thing that can go differently:

9. Under **Extensions**, click **Add extension**.
10. In **At step**, choose *2 Type the title and tap Save.*
11. In **When**, type `The book is already on the list.` In **Steps, one per line**, type `Tap Save.`
12. In **How it ends**, choose *Ends: the goal is still reached*. A field *What the person is left with (optional)* appears. Type `Nothing is added twice.`
13. Click **Save extension**. The extension is listed as *2a*.
14. Click the pencil under step *2a.1* and type the response: `The app shows the book that is already there.`

Check it in the second terminal:

```bash
$J validate
$J status
$J coverage
```

`validate` prints `1 use case, 0 errors, 0 warnings`.
`status` lists each use case by goal: `uc-remember-01  wanted  sketch  ext 1  open 0  unpredicted 1`.
`coverage` lists the open branches. A sketch has none, so it lists only your extension, under `Unpredicted:`.
This is layer 0, a sketch. It is enough for a first interview.

### Layer 1: screens

**Screens**, **Objects** and **Conditions** are in the rail and say *add* while they are empty.

1. Click **Screens**. At the bottom, under **Surfaces**, click **+ Surface**. Type `Phone` and click **Add surface**.
2. In the two number boxes of the surface, type `390` (width) and `844` (height). Press Tab after each. A message says *Phone is 390 × 844*.
3. Click **+ Screen**. Type `List`, choose the surface *Phone*, and click **Add screen**. Do the same for `Add book`.
4. Click *List* in the table. Every screen starts with one state, *Default*. Click its pencil and rename it `Books on the list`.
5. In the box *New state*, type `No books yet` and click **Add state**.
6. Click **Use cases**, then the use case. Move the pointer over step 1. Five controls appear on its right: move up, move down, details, add a step after it, and delete it.
7. Click the details control (*Details of step 1*). In **Screen**, choose *List*. Each field saves as you set it. Click **Done**.
8. In the details of step 2, choose the screen *Add book*.

`$J validate` now warns `screen state List:no-books-yet is unreached`, and `$J status` shows `Screen questions: 1 open of 1`.
The model asks one question: which scenario shows *List* in the state *No books yet*?

9. Click **Inbox**. It says *1 new question*. New questions wait behind **Show them**; click it. The item is *List shows No books yet*.

This question is asked once for the whole product, so it has no **Write it myself** button.
You close it in one of two ways: a step that shows the screen in that state, or **Not applicable…** with a reason, in **Coverage**. Here you write the step:

10. In the use case's Definition, click **Add extension**. Choose **At step** *1 Open the app and tap Add.* Type the **When** `The list is empty.` and the step `Look at the empty list and tap Add.` Keep **How it ends** on *Goes on with the next step*. Click **Save extension**.
11. Open the details of step *1a.1*. In **Screen**, choose *List*. Click **More details**. In **Screen state**, choose *No books yet*. Click **Done**.

`$J validate` has no warning again, and `$J status` shows `Screen questions: 0 open of 1`. The layers column says `screens`.

A screen can also have a preview, an HTML page that draws it. You need such a file first, so this model has none: the rail says *2 missing*, and the Walkthrough shows a *Missing screen* card. Part 6 has more.

### Layer 2: people and inputs

1. Click **People**. Click the pencil beside *No description* under Rae and type `Reads two books a month. Forgets the titles that people recommend.`
2. Click **+ Actor**. Type `Book catalogue`, keep the kind *An outside system*, and click **Add actor**.
3. In the use case's Definition, open the details of step 1. In **Who acts**, choose *Rae*.
4. Open the details of step 2. In **Enters**, type `title` and press Enter.
5. Click **More details**. Under **Depends on**, tick *Book catalogue*. Click **Done**.

`$J status` now shows `screens+people` and `open 2`. `$J coverage` lists the two open branches:

```
uc-remember-01  s2         external:book-catalogue@s2  book-catalogue slow, fails or disagrees
uc-remember-01  s2         input:title@s2  title empty, out of range or malformed
```

Answer both yourself. An open branch of a use case has **Write it myself** in **Coverage**, in the **Map** and in the **Inbox**.

6. Click **Coverage**. On the row *title empty, out of range or malformed*, click **Write it myself**. The form is the extension form without **At step**.
   Type the **When** `The title is empty.` and the step `Tap Save with no title.` Choose *Tries the step again*. Click **Save extension**.
7. Open the use case and click **Map**. Under step 2, the branch *book-catalogue slow, fails or disagrees* is marked **Open**. Click its **Write it myself**.
   Type the **When** `The catalogue does not answer.` and the step `Wait, then tap Save again.` Choose *Ends: the goal is still reached*. Click **Save extension**.

`$J status` shows `ext 4  open 0`. The Map also asks *Does 2a answer …?* for extensions that no question foresaw; **Yes** links them, **No** dismisses the suggestion.

### Layer 3: objects

An object is a thing the product keeps track of, with the states it can be in.

1. Click **Objects**, then **+ Object**. Type `Book` and click **Add object**. Click *Book* in the table.
2. In *New state*, type `wanted` and click **Add state**. Add `reading` and `finished` in the same way.
3. Under **New transition**, choose **From** *Nothing (it is created)* and **To** *wanted*. Click **Add transition**.
   Add *wanted* to *reading*, and *reading* to *finished*.
4. In the use case's Definition, open the details of step 2. Under **Changes**, choose *Book*, then *It does not exist yet*, then *wanted*. Click **Add change**, then **Done**.

`$J validate` now prints two warnings:

```
warning  project: transition book:reading>finished is uncaused
warning  project: transition book:wanted>reading is uncaused
```

Each warning is a use case you did not write yet. The rail shows them as *1 uncaused* beside Objects.
`$J status` shows `screens+people+objects` and `open 1`: the model also asks what happens when the book goes from wanted to reading afterwards.
Leave that branch open, or close it as in layer 2.

### Layer 4: conditions and a rule

A condition is a fact about the world. A rule is one sentence that decides a question for the whole product.

1. Click **Conditions**, then **+ Condition**. Type `Offline` and click **Add condition**.

The table says *No scope*, and `$J validate` warns `condition offline has no scope`. A condition asks nothing until it has a scope.

2. Click *Offline* in the table, then **Edit scope**. Tick *Phone* under Surfaces and click **Save scope**.

`$J status` shows `Condition questions: 1 open of 1`. The question is *How does the product behave when offline?*

3. Under **Answer**, click **Make a rule…**. In **Rule text**, type `Offline, the list still opens and new books are saved on the phone.` Click **Save rule**.

`$J status` shows `Condition questions: 0 open of 1`. The rule is listed in **Coverage**, on the **Rules** tab.
You can make a rule from any open question in Coverage: tick the checkbox at the left of its row, then click **Make a rule…** in the bar that appears.

For a small product, stop at layer 2 and add only the one or two objects that matter.

### What the files hold

The explorer wrote two readable JSON files. You never need to open them, but you can. Each use case is one file, and the file name is its id.
This is the start of `.journeys/use-cases/uc-remember-01.json`:

```json
{
  "id": "uc-remember-01",
  "title": "Add a book a friend recommends",
  "goal": "remember-the-books",
  "steps": [
    { "action": "Open the app and tap Add.", "id": "s1",
      "response": "A field for the title appears.", "screen": "List", "actor": "rae" },
    { "action": "Type the title and tap Save.", "id": "s2",
      "response": "The book is at the top of the list.", "screen": "Add book",
      "inputs": ["title"], "uses": ["book-catalogue"],
      "transitions": [{ "object": "book", "from": "none", "to": "wanted" }] }
  ],
  "extensions": [
    { "id": "the-book-is", "at": "s2", "when": "The book is already on the list.",
      "steps": [{ "action": "Tap Save.", "id": "the-book-is.1",
                  "response": "The app shows the book that is already there." }],
      "end": { "outcome": "success", "text": "Nothing is added twice." } }
  ]
}
```

And part of `.journeys/project.json`:

```json
"personas": { "rae": { "label": "Rae", "description": "Reads two books a month. ..." } },
"goals": { "remember-the-books": { "title": "Remember the books people recommend", "personas": ["rae"] } },
"conditions": { "offline": { "label": "Offline", "surfaces": ["phone"] } },
"rules": { "r-offline-the-list-still": {
  "text": "Offline, the list still opens and new books are saved on the phone.", "decides": "condition:offline" } }
```

The explorer makes each id from the name you typed (`rae`, `remember-the-books`, `book-catalogue`, `the-book-is`). Steps are `s1`, `s2`. You cannot change an id in the explorer.
The full list of fields is in the README section "Data model" and in `schema/`. `examples/todo/.journeys/` uses most of them.

### Reference: where each thing is edited

**A use case's Definition.** The pencil edits any text. The step controls appear when the pointer is over a step.
A step that an extension starts at cannot be deleted; the explorer names the extension.
The top of the page holds the level (use case or sub-function), status and note, how often it happens, evidence, *Add a trigger*,
and **Starts from** (the state each object is already in, the conditions already true, the seed). **Starts from** shows once the model has an object or a condition.

**Details** of a step opens four fields, and each saves as you set it:

- **Who acts:** a persona, an actor, or the product itself.
- **Screen:** one of the declared screens.
- **Enters:** the fields the person types or picks, with commas. Press Enter to save.
- **Changes:** an object and the state it goes from and to.

**More details** opens the rest:

- **Screen state:** the state the step starts on. It shows only when the step's screen has more than one state.
- **Leaves on:** the screen the step leaves the person on.
- **Needs the role:** a role of a persona, such as owner. **Depends on:** the actors the step uses. **Checks the limit:** the limits the step enforces.
- **Others see:** another person and the screen they see at this step. **Stands for:** another use case that this step runs as a whole.
- **Animation:** the step's beats, in order: wait, tap, type text, show or hide the keyboard, change what the screen shows, go to a screen.

A field whose list is still empty says so and links to the lens where you add to it.

**Extensions.** **Add extension** takes the step, when it happens, its steps (actions only, one per line) and how it ends. Add the responses afterwards with the pencil.
**At step** also offers *Any step of the main scenario* and the steps of other extensions. **Through step** makes it cover a range; it shows when a later step exists.
**How it ends** includes *Continues in another use case* when the model has a second use case.
Each written extension has two controls beside its id. One changes the step it starts at, how it ends, how it runs (*Instead of the step*, *After the step*, *The step happens, but differently*) and the condition it is under. The other deletes it at once; **Undo** brings it back.

**The rest of the model** is edited in its own lens:

- **People:** personas with their description and roles, and actors (an outside system, a timer, an agent, another person).
- **Screens:** on a screen's page, its states, *Delete screen*, and its **Settings**: surface, kind, route in the real app, preview page, the role it needs, *Not our page (external)*, and its **Anchors** (a name and a box in pixels). **Surfaces** are at the bottom of the Screens list: name, size, light or dark.
- **Objects:** on an object's page, *Delete object*, a delete control on each state, and the **New transition** fields under the lifecycle.
- **Conditions:** click a condition for *Delete condition*, its values (typed with commas), its scope (**Edit scope**) and its answer. The **Limits** list is at the bottom of the page.
- **Coverage, Rules tab:** every rule, with its text, what it decides, its scope (*Edit scope*), how many questions it closes, and a delete control.
- **Use cases:** **New use case** under a goal and **New goal** at the top add more. **Product areas** are at the bottom of the page (**+ Area**). When an area is declared, a use case's Definition has a control to change its area.
- **Project:** the product's name, description and subject; the running app's address, anchor attribute and seed parameter; the fixtures as JSON.

**To delete or move things:**

- **A use case:** *Delete this use case…* is at the bottom of Definition. It asks once more, then removes the file.
- **A use case's goal:** the control beside the goal in Definition (*Change the goal*) opens a list of the goals.
- **A goal:** *Delete goal* shows on a goal that no use case serves.
- **A persona:** a persona that holds no goal is listed at the bottom of the Use cases page, with *Delete persona*. The People lens has a delete button for each persona.

Each change has **Undo** in its message and in History. If something still points to what you delete, the explorer refuses and says what uses it.

## 5. Work with Claude

This part uses the todo example again, so there is something to ask about. `$J` is the short name from part 4
(`J="node /path/to/journeys/cli/journeys.mjs"`). From the repository root you can type `node cli/journeys.mjs` instead.
Start the explorer with `$J serve examples/todo`.

Install the plugin first: see the README section "Install as a Claude Code plugin".

**An interview.** In Claude Code, in your project folder, run `/journeys:interview`.
Claude asks one question at a time: first the main scenarios, then the open branches of each use case.
It keeps notes in `.journeys/notes/` and ends with one draft for you to review.

**Requests from the explorer.** You ask in the explorer, and Claude answers in the Inbox.

- **Ask Claude**, a text box at the foot of the Inbox and of each use case. Type a question or a change, then press Ctrl+Enter (⌘+Enter on a Mac).
- **Draft an extension**, on an open branch in Coverage.
- **Ask Claude to draft them**, on a Branches item in the Inbox.
- **New use case**, on the Use cases page. Under *Or ask Claude*, describe the use case, then click **Ask Claude to draft it**.

Each request waits in a queue. A message says *Sent to Claude*, and the Inbox shows the request as *Request · queued*.
The row you asked from does not change; the Inbox is where you see what is already asked.
The example already has requests waiting, so Claude takes those before yours.

**Working the queue.** In Claude Code, in your project folder, run `/journeys:work`.
The top of the explorer shows the session:

- **No Claude session**: nothing is working the queue.
- **Claude listening**: a session is waiting for requests.
- **Claude working on 1**: it has taken a request.

Claude takes one request at a time and answers in the Inbox with one of three things:

- **A draft.** Review it as in part 3.
- **A reply**, in words.
- **A question for you.** Click **Answer…**, type, then **Send answer**. The request goes back into the queue with your answer.

A request Claude could not do shows as *Request · failed*, with **Retry** and **Cancel**.
While it works the queue, Claude never writes the model files itself.
`$J queue list` prints the requests and their status.

## 6. Previews, checks and tests, in brief

Run these against `examples/todo`. On a new model they have nothing to show until screens have previews (`check`, `build`)
and the product exists as a running app (`export`, `drift`).

- **Previews.** A screen can have a `preview`: a page that draws the screen. The Walkthrough then plays each step on it.
  Without a preview, the Walkthrough shows a *Missing screen* card. See the README sections "Screen previews" and "Beats: step animations".
- **Check.** `$J check examples/todo` loads every preview in a headless browser. It fails when a page throws or a tap has no target.
  It needs the `playwright` package. Use cases with no screens are left out of its count. See "Check the previews".
- **Share.** `$J build examples/todo -o journeys.html` writes one read-only HTML file of the explorer. Readers can comment in it:
  they click **Copy comments for Claude** and send you the text, and `$J comments import <file>` brings it in.
- **Drift.** Start the example's app first: `node examples/todo/app/serve.mjs` (it runs on port 4040).
  Then `$J drift examples/todo` walks the main scenarios on the running app and reports what no longer matches.
  It uses the address in the model (Project page, *Address of the running app*); `--url` overrides it.
- **Tests.** `$J export examples/todo --playwright` writes one Playwright spec for each use case, from its main scenario.
  It also writes a `test` link into each use case file, so the Inbox then reports those files as changed outside Journeys.
  To run the specs, the project needs the `@playwright/test` package and a `playwright.config` whose `use.baseURL` is the
  app's address. Then `npx playwright test e2e/journeys` runs them against the running app. See "Tests and drift".

Each command explains its options: `$J <command> --help`.

Next, follow the review path in `examples/todo/README.md` or `examples/calculator/README.md`. Each has 11 stops.
The README section "Working with Claude" explains requests, drafts and History in more detail.
