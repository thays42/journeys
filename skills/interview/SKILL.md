---
name: interview
description: Interview a person about how they use (or want to use) a product and record their user journeys in .journeys/ for the Journeys explorer. Use when asked to map, collect or review user journeys, or to find which screens a product is missing.
---

# Journey interview

Collect the subject's journeys and write them as files in `.journeys/journeys/`.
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

## Writing it down

- Write each journey as soon as the subject confirms it, one file per journey
  (`.journeys/journeys/<id>.json`), using the author skill's rules. Do not batch to the end.
- Titles, triggers and evidence use the subject's words.
- When a step needs a screen that does not exist, add it to `project.json` as missing.
- Mark frequencies you guessed with `"estimated": true`.
- Beats and previews come later (beats and screens skills). Do not stop the interview for them.
- Run `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs" validate` after each group.

## After the interview

Run `status` and report: number of journeys, how many exist vs wanted, the top screens
to build, and any decisions the subject made. Offer `/journeys:view` to look at them. Ask the subject to confirm estimated frequencies and
any proposals before you treat them as settled.
