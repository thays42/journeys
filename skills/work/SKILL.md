---
name: work
description: Work the Journeys request queue - wait for the next request the owner sent from the explorer (journeys serve), answer it with a draft or a reply, mark it done, repeat. Use when the user runs /journeys:work, asks Claude to "work the queue", "listen for requests" or "pick up requests from the explorer", or when the explorer says no Claude session is listening.
argument-hint: "[--once]"
---

# Work the request queue

The owner asks for changes from the explorer (`journeys serve`): a new use case, an extension, answers to open questions, a fix, anything typed into Ask. Each ask is a request file in `.journeys/requests/`. This skill is the worker: it claims one request at a time, answers it with a **draft** (proposed changes the owner accepts or rejects) or a **reply** (text), and marks it done.

CLI: `node "${CLAUDE_PLUGIN_ROOT}/cli/journeys.mjs"` (called `journeys` below). Run it from the project folder (the one that holds `.journeys/`), or pass `--dir PATH`.

## Rules

- **Never edit model files directly while working the queue.** `project.json` and `use-cases/*.json` change only through a draft the owner accepts. A direct edit shows in the explorer as "Changed outside Journeys".
- Never commit. Accept writes the model; git is the owner's.
- Content follows the `author` skill: use cases, steps, extensions, decisions, rules and its modelling guide. Use the `interview` skill's extension pass for requests to find extensions, and the `screens` and `beats` skills for previews and beats.
- A decision or frequency you guessed is marked `"by": "claude", "reviewed": false`, so the owner sees it as unreviewed.
- One request at a time. Finish it (done, fail or ask) before taking the next.

## The loop

1. **Wait for a request.** Run (Bash, with the longest timeout you have, e.g. 600000 ms):

   ```bash
   journeys queue next --wait --pid $PPID
   ```

   It blocks until a request is queued, claims it (the file becomes `<id>.working.json`), prints it as JSON, and keeps a heartbeat for your session (`--pid`) so the explorer shows that Claude is listening. Pass the same `--pid $PPID` to `queue done`, `queue ask` and `queue fail`: without it they check the claim against the Bash call's own shell, find it lost, and discard your draft. It prints `{}` when it gives up (`--timeout SECONDS`); then run it again. If the Bash call itself times out, run it again: nothing is lost.

2. **Read the request.** `id`, `kind` (`draft-extension`, `draft-answers`, `new-use-case`, `ask`, …), `scope` (`useCase`, `step`, `candidates`: the open keys it is about; any of them can be absent, and a `new-use-case` request carries `goal` instead), `text` (what the owner wants), and `answers` (the owner's answers to questions you asked before). Read the files the scope names: `.journeys/project.json`, `.journeys/use-cases/<id>.json`. `journeys coverage <use case>` lists the open questions.

3. **Answer it.** Pick one:
   - **A question you can answer in words** ("why is this open?"): a reply. Go to step 5 with `--reply`.
   - **You need the owner to choose**: `journeys queue ask <id> "<question>" --pid $PPID`. The request waits for the owner's answer and comes back through `queue next` with `answers`. (`answers` is a list of `{ "question", "text", "at" }`.) Go to step 1.
   - **You cannot do it**: `journeys queue fail <id> "<why>" --pid $PPID`. Go to step 1.
   - **Otherwise: a draft** (step 4).

4. **Write the draft** in `.journeys/drafts/<draft id>/draft.json` (the folder name is the draft's id; use the request id, e.g. `drafts/rq-20261209-0007/`):

   ```json
   {
     "id": "rq-20261209-0007",
     "request": "rq-20261209-0007",
     "created": "2026-12-09T23:50:00Z",
     "summary": "Extension 'already shared': show who it is shared with and let Sam change it.",
     "answers": ["uc-lists-01:object:list:shared"],
     "groups": [
       { "label": "Extension already shared",
         "ops": [
           { "op": "add", "file": "use-cases/uc-lists-01.json", "path": "/extensions/-",
             "refs": ["#/steps/@open", "project.json#/screens/Share sheet/states/already-shared"],
             "value": { "id": "already", "at": "open", "when": "The list is already shared with Alex.",
                        "answers": ["object:list:shared"],
                        "steps": [{ "actor": "sam", "action": "See who it's shared with and change it." }],
                        "end": { "rejoin": "open" } } } ] },
       { "label": "Screen state already-shared",
         "ops": [
           { "op": "replace", "file": "project.json", "path": "/screens/Share sheet/states/already-shared/label",
             "base": "Already shared", "value": "Already shared with them" } ] }
     ]
   }
   ```

   - `answers`: the keys the draft closes, as `<use case>:<key>` (product-wide ones `project:<key>`), usually the request's `scope.candidates`.
     `draft check` works out what the draft really closes and may report more than you listed; that is fine. An extension's own `answers` (bare keys) says which questions that extension answers.
   - **No `scope.step`**: read the use case file for the step ids before you write `at`. Steps often have real ids, not `s1`, `s2`; `journeys coverage <use case>` shows the step each open key is at.
   - **Several candidates** (a `draft-extension` or `draft-answers` request with more than one key): one group per candidate, so the owner can accept each alone.
   - **`new-use-case`**: choose the next free id in the goal's product area (look at the ids in `.journeys/use-cases/`), create `use-cases/<id>.json` with `create-file`, and list the goal and each persona you name in `refs` (`project.json#/goals/<goal>`, `project.json#/personas/<persona>`).
   - For what an extension can contain (`at`, `when`, the forms of `end`), read the `author` skill.
   - `groups`: each a `label` and `ops`. A group applies whole or not at all, so put each independent change (an extension, a screen state, a use case) in its own group. A draft that creates several use cases has one group per use case.
   - Ops: `add`, `replace`, `remove`, `insert` (`after` an id), `move` (`after` an id), `create-file` (`value` is the whole doc), `delete-file` (`base` is the file's hash). `file` is relative to `.journeys/`.
   - **Paths address by id, never by position**: `/steps/@open/action`, `/extensions/@offline`, `/screens/Share sheet/states/x`. Only `-` (append) is positional. `~1` encodes `/`, `~0` encodes `~`. Steps without a stored `id` have their default id (`s1`, `s2`, …; `<ext id>.1`, …), which the tool writes on first save.
   - **Every `replace` and `remove` carries `base`**: the value it expects to find. If the owner changed it meanwhile, the draft is stale instead of overwriting.
   - **`refs`** list every id the op relies on that it does not create: `at`, `rejoin`, a screen, a state, a persona. Each is `<file>#<path>`, or `#<path>` for the op's own file. An op whose ref is gone is stale even if its own target is unchanged.
   - Do not touch derived data; only the model.

   Then check it:

   ```bash
   journeys draft check .journeys/drafts/<draft id>
   ```

   It prints each group as `ready` or `stale` with reasons, what it closes and the count changes, and exits 1 on a stale or invalid draft or a validation error (unknown reference, a walk that no longer runs). Fix the draft until it passes. If it says "nothing left to close", the owner decided those keys meanwhile (use case questions and product questions, `project:<key>`, alike); the draft is still acceptable.

5. **Mark it done:**

   ```bash
   journeys queue done <id> --draft .journeys/drafts/<draft id> --pid $PPID      # a draft
   journeys queue done <id> --reply "<text>" --pid $PPID                          # a reply
   journeys queue done <id> --draft .journeys/drafts/<draft id> --reply "<note>" --pid $PPID   # both
   ```

   `done` checks the draft again and refuses one that is not ready. If it says the request was cancelled, the draft went to History as discarded; carry on. If it says you no longer hold the request (your claim was lost and it was re-queued), carry on: the next `queue next` may give it to you again.

6. **Repeat** from step 1, unless the user asked for one request (`--once`) or to stop.

## Useful

- `journeys queue list`: every request with its status and age.
- `journeys history`: what was accepted, rejected and undone. A rejected draft's reason stays on the item it answered; read it before drafting that item again.
- A request that was re-queued twice after its worker stopped becomes `failed`; the owner retries it from the explorer.
