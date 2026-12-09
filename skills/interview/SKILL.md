---
name: interview
description: Interview a person about how they use (or want to use) a product and record their user journeys in .journeys/ for the Journeys explorer. Use when asked to map, collect or review user journeys, or to find which screens a product is missing.
---

# Journey interview

Collect the subject's journeys in two passes: first as markdown notes in
`.journeys/notes/`, then as journey files in `.journeys/journeys/`. The notes are the
record of what the subject said; the journey files are derived from them.
The person you interview is the **subject**. If the project has no `.journeys/`
folder, follow the setup skill first. For the file format, follow the author skill:
this skill covers how to get the content.

## Before the interview

1. Read what exists: design docs, mocks, the app. List the screens that exist today.
2. Decide the **groups** (apps or product areas) and the **surfaces** (for example
   phone, desk, voice, watch). A surface with a viewport is a frame; a surface like
   voice or watch can render inside another frame.
3. If there is sample data the mocks use, note it. Journeys should be walkable on it,
   or say what data is missing.

## How to interview

- One group at a time, then journeys that cross groups. Cross-group journeys matter most.
- Ask for the **last real time** they did the thing, not the ideal. Then ask what was annoying.
- **One question per message.** The subject may be on a phone.
- Do not propose journeys until the subject has described their own. Fill gaps
  afterwards and mark them `"origin": "proposal"`. Only confirmed proposals go in the file.
- Probe known gaps: capture, review, notifications, offline, the desk.
- Record their words: the title and evidence should sound like them.

## Pass 1: notes (during the interview)

Write notes as you go to `.journeys/notes/<yyyy-mm-dd>-<subject>.md` (create the folder if
needed). Plain markdown, no schema. One section per journey the subject describes:

```markdown
# Interview: Sam, 2026-12-09

## Capture a task before I forget it
- Trigger: a thought while away from the desk. Several times a day.
- Last time: "On the train. Opened the app, hit plus, typed it, saved."
- Steps: open app on Today -> tap + -> type -> save -> sees it at top.
- Pain: "If it takes more than two taps I just don't bother."
- Screens: Today, Quick add. Missing: none.
- Open questions: which list does it go to?
```

- Use the subject's words. Quote them where you can.
- Save after each journey. Do not batch to the end.
- Mark proposals you made as "Proposal, confirmed" or "Proposal, rejected".
- Mark frequencies you guessed as "estimate".
- Do not stop the interview for screens, beats or ids.

## Pass 2: journeys (after the interview, or after each group)

Convert the notes to journey files with the author skill's rules:

- One file per journey (`.journeys/journeys/<id>.json`). Titles, triggers and evidence come from the notes.
- Proposals the subject confirmed get `"origin": "proposal"`. Rejected ones stay in the notes only.
- Guessed frequencies get `"estimated": true`.
- When a step needs a screen that does not exist, add it to `project.json` as missing.
- Beats and previews come later (beats and screens skills).
- Run `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate` after each group.
- Keep the notes. When a journey is questioned later, the notes show what the subject said.

## After the interview

Run `status` and report: number of journeys, how many exist vs wanted, the top screens
to build, and any decisions the subject made. Offer `/journeys:view` to look at them. Ask the subject to confirm estimated frequencies and
any proposals before you treat them as settled.
