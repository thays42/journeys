---
name: review
description: Act on review comments on Journeys use cases - read open comments with `journeys comments`, address each one (model changes as a draft, app changes in code), reply and mark it addressed. Use when the user says they left comments, asks to address review feedback, pastes comments copied from a shared Journeys page, or asks which comments are still open.
argument-hint: "[comment id]"
---

# Address review comments

A reviewer reads the use cases in the explorer or in a built file (`journeys build`) and leaves comments. A comment is on a use case and one of its steps, or on the use case as a whole. The step is named by its id: a main step (`save`) or an extension step (`ua1`). The CLI also prints the display number (`2a.1`). Comments live in `.journeys/review/comments.json`.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below).

## 1. Read what is open

```bash
journeys comments              # open and addressed comments, with use case, step (2a.1 and its id) and text
journeys comments --json       # full records
journeys comments --all        # resolved ones too
```

If the user pasted comments copied from a built file ("Copy comments for Claude"), save them to a file and import it first:

```bash
journeys comments import /path/to/comments.json
```

## 2. Address each comment

- **A comment on a main step** is about the main scenario at that step.
- **A comment on an extension step** (`2a.1`) is about that extension: change the extension (its `when`, steps or `end`), not the main scenario.
- **A comment on the use case** is about its title, trigger, outcome, goal or scope.
- **About the model** (steps, extensions, decisions, screens): write a draft with the `author` skill and check it with `journeys draft check .journeys/drafts/<id>`. Never edit the model files directly. The owner accepts the draft in the explorer.
- **About a preview or beats**: change the preview page (`screens` skill) or the step's beats in a draft (`beats` skill).
- **About the running app**: change the app, then re-run its tests (`implement` skill).

If a comment is unclear or you disagree, reply with a question and leave it open. Do not resolve comments: the reviewer does that.

## 3. Reply

```bash
journeys comments reply c-x1y2z3 "Drafted extension 2b: Sam can tick the task at once (draft done-at-once)." --status addressed
journeys comments reply c-x1y2z3 "Do you mean the list row or the whole card?"   # stays open
```

One reply per comment. Say what changed and where, in one sentence: name the draft when the change waits for the owner's accept.

## 4. Hand back

Tell the user how many comments you addressed, which drafts wait in the explorer, and which comments are still open and why. The explorer (`journeys serve`) shows replies and statuses at once. For a shared page, rebuild it: `journeys build -o journeys.html`.

To leave a comment yourself (a question for the reviewer about a step): `journeys comments add uc-lists-01 "Text" --step o1`.
