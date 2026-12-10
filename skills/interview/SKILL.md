---
name: interview
description: Interview a person about how they use (or want to use) a product and record their use cases in the Journeys product model (.journeys/) - main scenarios first, then an extension pass over the open questions - ending with one draft the owner accepts. Use when asked to map, collect or review use cases with a person, or to find what a product is missing.
---

# Use case interview

Collect the subject's use cases in two passes: notes while you talk, then one draft of the model.
The person you interview is the **subject**. If the project has no `.journeys/project.json`, follow the `setup` skill first.
For the file format, the modelling guide and drafts, follow the `author` skill. This skill covers how to get the content.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below).

## Before the interview

1. Read what exists: design docs, mocks, the app, `.journeys/project.json` and `.journeys/use-cases/*.json`.
2. Know the personas, goals, surfaces and screens. Add missing ones in the final draft, not now.
3. Write the question list to `.journeys/notes/questions.md`: the goals to cover and anything you already know is open.

## How to interview

- **One question per message.** The subject may be on a phone.
- Ask for the **last real time** they did the thing, not the ideal. Then ask what was annoying.
- Use their words. Titles, triggers and evidence should sound like them. Never invent a quote.
- When they give a number ("every other month"), keep the number. Do not round it to a cadence.
- Do not propose use cases until the subject has described their own. Then offer proposals as one multi-select question ("Which of these would you use?"). Confirmed ones get `"origin": "proposal"`.
- Do not stop for screens, beats or ids.

## Pass 1: main scenarios, at L0

For each goal, ask for the use cases under it. For each use case, get the main scenario: what the subject does and what the product does back, as sentences. That is layer 0: `title`, `trigger`, `outcome`, steps with `action` and `response`. Add a screen only when the subject names one.

## Pass 2: the extension pass

For each use case, after its main scenario:

1. Ask at each step: **"What else might this person want to do here?"** The rule cannot derive these answers; they are the unpredicted extensions, and the most useful ones.
2. Walk the open questions the model derives:
   ```bash
   journeys coverage <use case>
   ```
   A new use case is not in the model yet, so give coverage a scratch copy: copy `.journeys/` to a temporary folder, write the use case file into its `use-cases/`, and run `journeys coverage <temp folder> <use case>`. Never write the new file into `.journeys/` itself.
   Ask each open question in plain words: not `object:list:archived`, but "What if the list was archived?".
3. Record each answer as one of:
   - an **extension** (`at`, `when`, steps, and `end`: rejoin, end, or continue in another use case);
   - a **decision**: `not-applicable` with the subject's reason, or `elsewhere` with the use case that answers it;
   - nothing, when the subject does not know yet: the question stays open. Note it.
4. Deepen a layer only when the answers need it: a screen state for "it shows a warning", an object when the same thing changes state in several answers, a condition for "when I'm offline". Go through the condition checklist in the `author` skill's modelling guide once per product.

## Notes

Write notes as you go to `.journeys/notes/<yyyy-mm-dd>-<subject>.md`. Plain markdown, one section per use case:

```markdown
# Interview: Sam, 2026-12-09

## Capture a task
- Trigger: a thought while away from the desk. Several times a day.
- Last time: "On the train. Opened the app, hit plus, typed it, saved."
- Steps: tap + and type it (sheet slides up) -> save (lands at the top of Today).
- Pain: "If it takes more than two taps I just don't bother."
- At save: "Sometimes I add it twice by mistake." -> extension: delete the new task.
- Open: which list does it go to?
```

- Save after each use case. Do not batch to the end.
- Mark proposals "Proposal, confirmed" or "Proposal, rejected". Mark guessed frequencies "estimate".
- Keep the notes. When a use case is questioned later, the notes show what the subject said.

## End: one draft

After the interview, write **one draft** for the whole interview, in `.journeys/drafts/<id>/draft.json` (the `author` skill has the format):

- one group per new use case (`create-file` of `use-cases/<id>.json`), and one group per change to an existing one;
- one group for `project.json` additions (personas, goals, screens, objects, conditions), if any;
- frequencies you guessed and decisions you inferred have `"by": "claude", "reviewed": false`, so the owner sees them as unreviewed.

Rules from the `author` skill apply: a use case is a distinct path, not a distinct motive (two reasons for the same steps are one use case with a `trigger` list); fewest steps that tell the story; a step is an action and its response.

Check it, then list what is still open:

```bash
journeys draft check .journeys/drafts/<id>
journeys coverage
```

Report: the number of use cases and extensions in the draft, what is still open, and what the subject decided. Ask the subject to confirm estimates and proposals. Offer `/journeys:view`: the owner accepts the draft in the explorer. Use cases that refer to each other (`include`, `continues`) are accepted together.
