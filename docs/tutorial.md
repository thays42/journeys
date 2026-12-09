# Tutorial: build a toy app with the Journeys loop

This tutorial builds a small phone app, **Reading list**, in two passes of the loop:

- **Loop 1, from nothing:** interview, mock, red tests, build to green, review Mock and Live.
- **Loop 2, a change, as a PM would review it:** propose journeys on a branch, review the batch Before and After, comment on elements, let Claude revise, build test-first, review the live result, approve and merge.

You talk to Claude in one terminal and look at the explorer in a browser. Claude does the editing. Each step says what to type, what Claude should do, and what you should see.

Time: about an hour. Claude's exact output will vary; the checkpoints say what must be true.

## 0. Set up

You need Node 18+, git, npm and Claude Code.

Get this branch of Journeys:

```bash
git clone https://github.com/thays42/journeys.git ~/src/journeys
```

```bash
cd ~/src/journeys && git checkout claude/vigilant-knuth-gie534
```

Make an empty project for the toy app:

```bash
mkdir -p ~/src/reading-list && cd ~/src/reading-list && git init -b main
```

```bash
npm init -y && npm i -D @playwright/test && npx playwright install chromium
```

```bash
printf 'node_modules\ntest-results\n' > .gitignore
```

Start Claude in the toy project with the plugin loaded from your clone (no install needed):

```bash
claude --plugin-dir ~/src/journeys
```

Check: type `/journeys:` and the list completes with the plugin's skills, among them `interview`, `screens`, `test`, `implement` and `review`.

Keep a second terminal for the explorer. In it, define a short name for the CLI:

```bash
alias J="node ~/src/journeys/cli/journeys.mjs"
```

---

## Loop 1: from nothing

### 1.1 Interview

Type to Claude:

> /journeys:interview I want a phone app to keep a list of books to read. Interview me.

Answer its questions in two or three short replies. For example: you hear about a book from a friend and want to save it in seconds; later you open the list to pick the next book. Keep the scope to **adding a book** and **seeing the list**.

Claude should:
- run `journeys init` (creates `.journeys/` with `project.json`, `journeys/` and `notes/`),
- write your answers as markdown in `.journeys/notes/<date>-<subject>.md`,
- then, after a second pass with you, write one or two journey files in `.journeys/journeys/`.

A journey is one path through the app, so two reasons to do the same thing (a friend's tip, a review you read) become one journey with two triggers, not two journeys.
Each journey should have few steps: one per thing you do, with the app's reply as that step's `response`.
Adding a book is about two steps: type it and see it is new, then save and see it on the list.
If Claude asks for sample data (a few books), it goes in `fixtures` in `project.json`.

Check:

```bash
J status
```

You should see your journeys as `wanted`, with gaps (screens marked `missing`) and `no test`.

### 1.2 Mock

> Make preview pages for the screens so I can walk the journeys. Plain HTML, phone size. Add beats so the taps and typing animate.

Claude uses the `screens` and `beats` skills. It should write one preview page that draws every phone screen (for example `mock/app.html`), set each screen's `preview` to it, mark the screens `built`, and add `data-je-anchor` names to the tappable elements.

Open the explorer:

```bash
J serve
```

Go to http://127.0.0.1:4321/. Open a journey.
It opens on **Walkthrough**, because its screens are built now; before the mocks it opened on **Definition**.
Press **Play journey**.

Check: each step renders its mock screen; taps show a ring on the right element; typing fills the field. A step that changes screen (tap Add, the Add screen opens) does so without leaving the step.
If the mocks are one page registered under one `preview` URL, the screen changes without a reload.
A mock that throws shows its error over the screen.
The panel above the step list gives the journey's trigger, outcome, frequency and evidence.
The **Tests** row on the **Definition** (press `1`) says `No test`.

```bash
J validate
```

It should print no warnings about steps that could merge or journeys that walk the same path.
If it does, ask Claude to merge them.

`validate` reads the files; it does not open the mocks.
`check` does, for every step, without you playing them:

```bash
J check --shots /tmp/reading-list-shots
```

It needs Playwright in the project (`npm i -D playwright && npx playwright install chromium`).
It should end with `0 failed`.
A failure names the journey, step, beat and screen, for example `step 1, beat 2, List: anchor "add" not found`: ask Claude to fix the mock or the beat.
The folder has one screenshot per step, in journey and step order.

Commit the proposal.
These first journeys go straight to `main`; branches start with the next batch.

```bash
git add -A && git commit -m "Reading list: journeys and mocks"
```

### 1.3 Red tests

> /journeys:implement Set up the app so it runs on localhost:3000, then export the journeys as Playwright tests. Don't build the screens yet; I want to see the tests fail first.

Claude should:
- add `app.url`, a `route` per screen and 1-3 `checks` per step (the `test` skill),
- add a `playwright.config.ts` with `baseURL`, `actionTimeout: 5000`, the JSON reporter (`test-results/journeys.json`) and a `webServer` that starts the app,
- add a minimal app that serves an empty page,
- run `journeys export --playwright` (specs in `e2e/journeys/`, each journey's `test` field set),
- run `npx playwright test` and `journeys results`.

Check:

```bash
J status
```

Each journey shows `failing 0/2` (or similar). In the explorer, the definition's **Tests** row says `Failing`, with the error.

### 1.4 Build to green

> Now build the app until the journey tests pass. Record each run.

Claude loops: build a screen, run the spec, `journeys results`. When a journey passes, it sets the journey's status to `exists`.

Check: `J status` shows `passing` for every journey. `npx playwright test` passes.

### 1.5 Review Mock and Live

Reload the explorer. Open a journey; it opens on **Walkthrough**.

- Press `L` (or the **Live** button). The device now shows screenshots from the test run: one at step start, one after each tap or typing, one at step end. Taps show where the test clicked. The caption says `Live · <date>`.
- Beside **Mock | Live**, **Frames | Video** (`V`) picks screenshots or the recording. Live opens on **Video**: press Space and the step plays at the mock's pace, with each tap marked. **Frames** shows the screenshots instead.
- Press `L` again to go back to Mock. Compare the two.

Check: Live and Mock tell the same story, and the Live frames are the real app.

Commit:

```bash
git add -A && git commit -m "Reading list: app passes its journeys"
```

---

## Loop 2: a change, reviewed like a PM

The ask: **mark a book as read**, and **save the author** when adding a book.

### 2.1 Propose on a branch

> Start a branch feature/mark-read. /journeys:author Add a journey for marking a book read from its detail page, and change "Add a book" so it also asks for the author. Mock only the new parts.

Claude should create the branch, change the existing journey in place (same id), add the new journey as `wanted`, add a `Book` screen (`missing` or with a new preview), and update the Add mock for the author field.

Check:

```bash
J batch
```

It lists `changed j-...-01 Add a book (steps: ~1)` and `new j-...-02 Mark a book read`, against `main`. `J status` shows the changed journey as `stale (passed before)`: its steps changed since the last run.

### 2.2 Review the batch: Before and After

Reload the explorer.

- On the home page the batch's journeys are marked **New** or **Changed** in the table's last column.
  **Batch** above the table (or `batch:any` in the filter field) shows only those.
- Open **Add a book**. Changed steps are marked `Changed`; in **Definition** (`1`) a removed step shows as a ghost row.
- Press `B` (or **Before** / **After** in the bar's second row). Before is the journey as it is on `main`, with `main`'s mock. You stay on the same step.
- On After, press `L`. Unchanged steps show the live app; the changed step shows the mock, labeled `Mock · this step changed since the last run`.

This is the "live app plus changes" view: real captures where nothing changed, mocks where the batch changes it.

### 2.3 Comment on elements

On a walkthrough step:

1. Press `C` (or **Comment** in the right panel). The cursor becomes a crosshair; hovering outlines the element under it.
2. Click the element, for example the **Mark read** button on the Book screen.
3. Type the comment, for example: *Let me undo this right after.* Press `Ctrl+Enter` (or **Comment**).

A numbered pin appears on the element. The right panel lists the step's comments, each with its beat and time. Leave two or three comments, some on the Before version or on Live frames.

Check:

```bash
J comments
```

Each comment shows its journey, step, beat, the element (`anchor "mark-read"`) and your text. They are saved in `.journeys/review/feature-mark-read.json`.

### 2.4 Claude revises

> /journeys:review Address my comments.

Claude reads `journeys comments`, changes the journeys or mocks, and replies to each comment with `journeys comments reply <id> "..." --status addressed`.

Reload the explorer. Each comment shows Claude's reply and the `Addressed` status, and the journey shows the change. Resolve the ones you accept (**Resolve**); reply to the others and run `/journeys:review` again. Repeat until the proposal is right.

Commit the agreed proposal:

```bash
git add -A && git commit -m "Mark read: agreed journeys"
```

### 2.5 Build test-first

> /journeys:implement Build the batch test-first.

Claude should:
- add checks to the new and changed steps,
- export red specs for the batch (`journeys export --playwright --journey ...`); steps on the missing `Book` screen throw, so the new journey fails,
- run the tests and `journeys results` to show red,
- build the Book screen and the author field, set `Book` to `built`, re-export that journey with `--force`, and loop until green, recording runs,
- seed a book in the app (each test starts with empty storage) or create one in an earlier step.

Check: `J status` shows both batch journeys `passing`, and none `stale`.

### 2.6 Review the real result

Reload the explorer. On the batch journeys, press `L`. Every step now shows Live captures, including the new Book screen. Compare with Mock (`L`) or with Before (`B`) where needed.

Comment on Live frames if something is off (for example: *the Read label is hard to see*). Live comments are marked `Live`. Then:

> /journeys:review Address my comments, and re-run the tests so Live shows the fix.

Repeat until you are satisfied.

### 2.7 Approve and merge

First resolve the comments you accept in the explorer. Then:

> Looks good. Merge feature/mark-read into main.

Claude merges only when you say so. Comments stay in `.journeys/review/feature-mark-read.json` as the review record.

After the merge, on `main`, `J batch` is empty and `J status` shows every journey `passing`.

---

## Share instead of serve

To send the batch to someone without a server:

```bash
J build --compare --evidence embed -o reading-list.html
```

The file has Before and After, Live captures and the comments. A reader's comments stay in their browser: they click **Copy comments for Claude** and send you the text. Then:

```bash
J comments import comments.json
```

## Keys

`←` `→` steps · `Space` play · `J` play journey · `1` definition · `2` walkthrough · `L` mock or live · `V` frames or video · `B` before or after · `C` comment · `Esc` cancel or back · `⌘K` open a journey.

## Known limits

- On a Live frame, a comment names an element only if the test tapped it; otherwise it records a point.
- A changed step on a built screen shows that screen's current mock unless the branch updates the mock.
- On a screen with twice the pixel density, Live video is softer than Frames.
- Live captures only exist for steps a test reached. A failing step shows the frames up to the failure and the error.
