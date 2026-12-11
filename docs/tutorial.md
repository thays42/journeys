# Tutorial: your first product model

Journeys keeps a model of your product in a folder of JSON files.
The model holds goals, personas, use cases, screens, objects, conditions and rules.
From the model, the tool derives questions that no use case answers yet. These are the open branches.
You edit and decide in a browser app, the explorer. Claude proposes drafts, and a draft changes nothing until you accept it.

This tutorial takes about 30 minutes. Parts 1 to 3 use an example. Parts 4 to 6 start your own model.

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
- **Branches**: use cases with open branches. A branch marked *Kept open* is one you chose to leave undecided for now.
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

The explorer has its own short version of this part: **Guide**, at the bottom of the rail. It lists twelve steps, from the first persona to the first draft from Claude, ticks each one when your model shows it, and links to the page where the next one is done. It stores nothing; the ticks are read from the model.

Work in your own project folder. Define a short name for the CLI, then create the model:

```bash
J="node /path/to/journeys/cli/journeys.mjs"
$J init --name "Reading list"
```

`init` writes `.journeys/project.json`, an empty `.journeys/use-cases/` and a `.gitignore`.

**Start in the explorer.** Run `$J serve` and open the page. An empty model opens on **Start your model**.
Type who uses the product, what they want, a use case title and the steps, one per line. Then click **Create**.
The explorer writes the persona, the goal and the use case file, and opens the use case.

In **Definition**, each step has controls on its right: move up, move down, details, add a step after it, and delete it.
The pencil edits any text. On the Use cases page, **New use case** and **New goal** add more.
A step that an extension starts at cannot be deleted; the explorer names the extension.

**Details** opens four fields under the step, and each saves as you set it:

- **Who acts:** a persona, an actor, or the product itself.
- **Screen:** one of the declared screens.
- **Enters:** the fields the person types or picks, with commas.
- **Changes:** an object and the state it goes from and to.

**More details** opens the rest:

- **Screen state** and **Leaves on:** the state the step starts on, and the screen it leaves the person on.
- **Needs the role:** a role of a persona, such as owner.
- **Depends on:** the actors the step uses, such as an email service.
- **Checks the limit:** the limits the step enforces.
- **Others see:** another person and the screen they see at this step.
- **Stands for:** another use case that this step runs as a whole.
- **Animation:** the step's beats, in order: wait, tap an anchor, type text, show or hide the keyboard, change what the screen shows, go to a screen. Add one at the bottom; the arrows reorder and the bin deletes.

The model reads these to ask its questions. A step that enters a title makes the model ask what happens when the title is empty.

**Add extension**, under Extensions, writes what else can happen at a step: the step, when it happens, its steps and how it ends.
**At step** also offers *Any step of the main scenario* and the steps of other extensions; **Through step** makes it cover a range. **How it ends** includes *Continues in another use case*.
An open branch has **Write it myself** in the **Map**, in **Coverage** and in the **Inbox**. It opens the same form and answers that branch.
Each written extension has two controls beside its id: one changes the step it starts at, how it ends, how it runs (replaces the step, comes after it, or alters it) and the condition it is under; the other deletes it.

**The rest of the model** is edited in its own lens:

- **People:** personas with their roles, and actors (outside systems, timers, AI agents) with their kind.
- **Screens:** *Delete screen* on a screen's page, and its **Settings** (surface, kind, route in the real app, preview page). **Surfaces** are at the bottom of the Screens list: name, size, light or dark.
- **Objects:** *Delete object*, a delete control on each state, and **New transition** under the lifecycle.
- **Conditions:** *Delete condition*, a condition's values (typed with commas), and the **Limits** list at the bottom of the page.
- **Coverage, Rules tab:** every rule, with its text, what it decides, its scope (*Edit scope*), how many questions it closes, and a delete control.
- **Use cases:** **Product areas** are at the bottom of the page. A use case's area is changed in its Definition.
- **A use case's Definition:** its level (use case or sub-function), status and note, how often it happens, evidence, *Add a trigger*, and **Starts from** (the state each object is already in, the conditions already true, the seed).
- **A screen's Settings**, further down: the role it needs, *Not our page (external)*, and its **Anchors** (a name and a box in pixels for each place an animation taps or types into).
- **Project:** the product's name, description and subject; the running app's address, anchor attribute and seed parameter; the fixtures as JSON.

**To delete or move things:**

- **A use case:** *Delete this use case…* is at the bottom of Definition. It asks once more, then removes the file.
- **A use case's goal:** the arrows beside the goal in Definition move the use case to another goal.
- **A goal:** *Delete goal* shows on a goal that no use case serves.
- **A persona:** a persona that holds no goal is listed at the bottom of the Use cases page, with *Delete persona*. The People lens has the same button.

Each of these has Undo in its toast and in History. If something still points to what you delete, the explorer refuses and names it.
**Screens**, **Objects** and **Conditions** are in the rail and say *add* while they are empty. Add a screen there, then set it on a step.

The rest of this part edits the files, so that you see what they hold. Stop the server with Ctrl+C.

**The project file.** Replace the content of `.journeys/project.json` with this:

```json
{
  "project": { "name": "Reading list" },
  "personas": {
    "reader": { "label": "Rae", "description": "Reads two books a month. Forgets the titles that people recommend." }
  },
  "goals": {
    "remember": { "title": "Remember the books people recommend", "personas": ["reader"] }
  }
}
```

A persona is a person the product serves. A goal is what a persona wants. The keys (`reader`, `remember`) are ids.

**One use case.** Each use case is one file, and the file name is the id.
Delete the file that the explorer made in `.journeys/use-cases/`, then save this as `.journeys/use-cases/uc-books-01.json`:

```json
{
  "id": "uc-books-01",
  "title": "Add a book a friend recommends",
  "goal": "remember",
  "trigger": "A friend names a book at dinner.",
  "outcome": "The book is on the list before Rae forgets the title.",
  "steps": [
    { "id": "open", "actor": "reader", "action": "Open the app and tap Add.",
      "response": "A field for the title appears." },
    { "id": "save", "action": "Type the title and tap Save.",
      "response": "The book is at the top of the list." }
  ],
  "extensions": [
    { "id": "duplicate", "at": "save", "when": "The book is already on the list.",
      "steps": [
        { "id": "dup1", "action": "Tap Save.", "response": "The app shows the book that is already there." }
      ],
      "end": { "outcome": "success", "text": "Nothing is added twice." } }
  ]
}
```

A step has an `action` (what the person does) and a `response` (what the product does back).
The extension starts at the step `save`. Its `end` is an `outcome`, or `{ "rejoin": "<step id>" }` to go back to the main scenario.

**Check it.**

```bash
$J validate
$J status
$J coverage
$J serve
```

`validate` prints `1 use case, 0 errors, 0 warnings`. An error names the file to fix.
`status` lists each use case by goal, with its layers, extensions and open branches. This one is a `sketch`.
`coverage` lists the open branches. A sketch has none, so it lists only the extension, as *Unpredicted*.
`serve` opens the same explorer on your model.

### Grow the model by layers

A model starts light. Each layer is optional, and each layer makes the model ask more questions.
The tool reads the layers from what a use case contains. After each layer, run `$J validate` and `$J coverage`.
What you have now is layer 0, a sketch. It is enough for a first interview.

**Layer 1, screens.** Add `surfaces` and `screens` to `project.json`:

```json
"surfaces": { "phone": { "label": "Phone", "viewport": { "width": 390, "height": 844 } } },
"screens": {
  "List": { "surface": "phone", "states": {
    "books": { "label": "Books on the list", "default": true },
    "empty": { "label": "No books yet" } } },
  "Add book": { "surface": "phone" }
}
```

Then name a screen on each step: `"screen": "List"` on `open`, and `"screen": "Add book"` on `save`.
The model now asks one question: which scenario shows *List* in the state *No books yet*?

**Layer 2, people and systems.** Add an outside system to `project.json`:
`"actors": { "catalogue": { "label": "Book catalogue", "kind": "external" } }`.
On the step `save`, add `"uses": ["catalogue"]` and `"inputs": ["title"]`.
The model now asks two more questions: what if the catalogue is slow or fails, and what if the title is empty or malformed?

**Layer 3, objects.** An object is a thing with states. Add it to `project.json`:

```json
"objects": {
  "book": { "label": "Book", "states": { "wanted": {}, "reading": {}, "finished": {} },
    "transitions": [{ "from": "none", "to": "wanted" }, { "from": "wanted", "to": "reading" },
                    { "from": "reading", "to": "finished" }] }
}
```

On the step `save`, add `"transitions": [{ "object": "book", "from": "none", "to": "wanted" }]`.
`validate` now warns that no step causes *wanted to reading* or *reading to finished*. Each warning is a use case you did not write yet.

**Layer 4, conditions and rules.** A condition is a fact about the world. A rule is one sentence that decides a question for the whole product.

```json
"conditions": { "offline": { "label": "Offline", "surfaces": ["phone"] } },
"rules": {
  "r-offline": { "text": "Offline, the list still opens and new books are saved on the phone.",
    "decides": "condition:offline" }
}
```

Without the rule, `status` shows `Condition questions: 1 open of 1`. With the rule, it shows `0 open of 1`.

For a small product, stop at layer 2 and add only the one or two objects that matter.
The full list of fields is in the README section "Data model" and in `schema/`.
`examples/todo/.journeys/` uses most of them, and `examples/calculator/` shows a light model.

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
