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
   Sample data goes in `fixtures` in `project.json` (the books, tasks or accounts every screen shows), not in each journey.

## How to interview

- One group at a time, then journeys that cross groups. Cross-group journeys matter most.
- Ask for the **last real time** they did the thing, not the ideal. Then ask what was annoying.
- **One question per message** while interviewing. The subject may be on a phone.
- Do not propose journeys until the subject has described their own. Fill gaps
  afterwards and mark them `"origin": "proposal"`. Only confirmed proposals go in the file.
- Confirming proposals can be one multi-select question ("Which of these would you use?"), not one message per proposal.
- When the subject gives a number ("every other month"), keep the number.
  Do not round it to a cadence.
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
- Steps: tap + and type it (sheet slides up) -> save (lands at the top of Today).
- Pain: "If it takes more than two taps I just don't bother."
- Screens: Today, Quick add. Missing: none.
- Open questions: which list does it go to?
```

- One section per journey as the subject tells it, even when two sound alike.
  The notes are the record, so they keep journeys apart; merging happens in pass 2.
- Steps in the notes are what the subject does, each with what the app does back.
  Something done away from the product (went to the shop, talked to a friend) is part of the trigger or of the next step, not a step.
- Use the subject's words. Quote them where you can.
- Save after each journey. Do not batch to the end.
- Mark proposals you made as "Proposal, confirmed" or "Proposal, rejected".
- Mark frequencies you guessed as "estimate".
- Do not stop the interview for screens, beats or ids.

## Pass 2: journeys (after the interview, or after each group)

Convert the notes to journey files with the author skill's rules:

- A journey is a distinct path through the product, not a distinct motive.
  One file per path (`.journeys/journeys/<id>.json`).
  Titles, triggers and evidence come from the notes.
- Merge journeys whose steps match except for sample data.
  Two notes sections that end in the same taps on the same screens ("spotted it in a bookstore", "heard about it on a podcast") become one journey with a `trigger` list: one item per section, each keeping its own frequency and quote.
  Keep every trigger and every quote.
  The notes stay as they are.
- Steps follow the author skill's step rule: the user acts and the app responds (`action` plus `response`), or the app gives feedback the user did not trigger.
  Fewest steps that tell the story; a step that could merge into its neighbour without losing anything worth reviewing should.
- A frequency given as a number becomes a `rate`: "every other month" is `{ "rate": { "per": "month", "times": 0.5 } }`.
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
