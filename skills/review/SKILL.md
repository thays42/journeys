---
name: review
description: Act on review comments left in the Journeys explorer - read open comments with `journeys comments`, change the journeys or the app to address each one, reply and mark it addressed. Use when the user says they left comments, asks to address review feedback on journeys, pastes comments copied from a shared Journeys page, or asks which comments are still open.
argument-hint: "[comment id]"
---

# Address review comments

A reviewer (often a PM) walks the use cases in the explorer and clicks the exact element a comment is about. Each comment records the use case, the step (by id: a main step such as `pick`, or an extension step such as `o1`; none when it is about the use case as a whole), source (mock or live), beat, time, and the element (anchor, text, selector, rectangle) or point. Comments live in one file, `.journeys/review/comments.json`.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (below: `$J`).

## 1. Read what is open

```bash
$J comments              # open and addressed comments, with the step (2a.1 and its id), its text and element
$J comments --json       # full records
$J comments --all        # include resolved
```

If the user pasted JSON copied from a shared page ("Copy comments for Claude"), save it to a file and import it first:

```bash
$J comments import /path/to/comments.json
```

## 2. Address each comment

For each open comment, decide what it is about from its fields:

- **source `mock`:** the use case or its mock. Change the use case file (steps, extensions, beats, checks, notes) or the preview page. A comment on an extension step is about that extension: change the extension, not the main scenario. Use the `author` and `screens` skills.
- **source `live`:** the running app, as captured by the last test run. Change the app, then re-run the tests (`implement` skill) so new evidence replaces the old capture.
- **element.anchor** names the `data-je-anchor` (or `app.anchorAttr`) element. Find it in the preview or the app code. With no anchor, use `element.text`, `element.selector` or `point` (viewport px) with the step's screen.
- **beat / t:** the moment in the step's animation. `$J comments` prints the beat type.

If a comment is unclear or you disagree, reply with a question and leave it open. Do not resolve comments: the reviewer does that.

## 3. Reply

```bash
$J comments reply c-x1y2z3 "Made the + button 56px and moved it above the tab bar." --status addressed
$J comments reply c-x1y2z3 "Do you mean the list row or the whole card?"   # stays open
```

One reply per comment. Say what changed and where, in one sentence. Then run `$J validate`.

## 4. Hand back

Tell the user how many comments you addressed and which are still open and why. The explorer (`$J serve`) shows replies and statuses on reload. On a shared static page, they rebuild it (`$J build`).

To leave a comment yourself (a question for the reviewer about a step): `$J comments add uc-lists-01 "Text" --step o1`.
