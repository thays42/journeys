# Example 3: Journeys, modelled in Journeys

## What the product is

Journeys keeps a product model next to the code: use cases with steps, the extensions that branch off them,
the questions the model asks about each step, and the decisions that close them.
`journeys serve` opens the explorer on the model. Claude writes changes as drafts; the owner accepts them in the explorer.

This example is Journeys itself. The model is in `.journeys/` at the repo root (not in this folder):
15 use cases of the owner and a reader (Jordan) using the explorer, the CLI and Claude Code.
This folder holds what the model needs to play: the previews of the explorer's screens.

## What the example shows

- Every lens with real content: Inbox, Coverage, History, Use cases (Definition, Walkthrough, Map), Screens, Objects, Conditions.
- A Walkthrough that plays like a real session. Each explorer screen's preview is the real explorer
  (`src/app/main.js`), mounted on a small fixed product: a frozen copy of the todo example, in `sample/`.
  Beats tap its buttons, type into its fields and move between its pages.
- The two gaps that were fixed, in the model:
  - Not applicable needs a reason. uc-decide-01 has the extension `no-reason` (2a), which answers the question `input:reason@pick`.
  - A draft can be accepted group by group. uc-review-01 has the extension `one-group` (3a), and the extension `some-only` in uc-model-01 is no longer only wanted.
- An Inbox with a fresh draft in two groups, a stale draft, a question from Claude, a queued request, and the Branches rows.
- Review comments from Jordan on a main step and on an extension step.

## View it

From the repo root:

```bash
node cli/journeys.mjs serve .
```

Open the address it prints (http://127.0.0.1:4321/ by default).
Everything you do in the page writes to `.journeys/` in this repo. To start again: `git checkout .journeys && git clean -fd .journeys`, or Undo in History.

Claude is not listening, so the header says "No Claude session": requests you send stay queued. Run `/journeys:work` in Claude Code to have them answered.

## Review path

1. **Inbox** (the first page). Look at the first row: Claude's draft "Cancel a request Claude asked about, or one that failed", in two groups, each with its own Accept, and Accept all… under them.
   The second row is stale: someone edited `uc-edit-01` after Claude wrote it, so one group says "No longer applies" and the button is Accept the rest….
   Below: a question from Claude (Answer…), then five Branches rows, then a queued request (Cancel).
   *Try:* click Accept on "Extension cancel-question", then Accept. One group is written; the draft stays with the other group.
   Open Objects: `request: question → cancelled` is no longer uncaused.
2. **Use cases** (rail). 15 use cases under 4 goals, and one sub-function (Review and accept a draft) at the end.
   The Layers column shows which layers each use case uses; an outlined chip (Objects?) is a layer not modelled for it yet.
   *Try:* Group by Product area.
3. **Review and accept a draft → Walkthrough** (`#/uc/uc-review-01/walkthrough`). Press Space.
   The preview is the explorer itself, on the todo sample: Review on the map opens the Map with Claude's blue dashed lane,
   press 2 and pick the draft, Accept all… lists what it writes and closes, Accept writes it.
   *Try:* pick **3a** in the Scenario switch and play it: Accept on one group, the confirm names only that group, the rest stays a draft.
4. **Review and accept a draft → Definition** (`1`). Steps with their screen and state chips, extensions under them,
   and at the bottom Jordan's comment on step 3a.1 with Claude's reply (Addressed).
   *Try:* click a pencil on a step's response, change a word, press Enter. Then open History and Undo it.
5. **Decide the open branches → Walkthrough** (`#/uc/uc-decide-01/walkthrough`). Step 2 opens Not applicable… on a row
   and types the reason; Save decision is off until there is one. Step 3 saves it and the row leaves the open list.
   Pick **2a** (The owner gives no reason) to see the fix for the first gap.
6. **Decide the open branches → Map** (`3`). The main scenario on the left, each extension a lane beside its step:
   "Tries step 2 again" and "Rejoins step 3" are rejoins; **2d.1a** is an extension of extension 2d (nested);
   *disconnected at the top is the product-wide extension.
7. **Coverage** (rail). 5 open, on purpose: questions the code does not answer yet (clearing a field in place, a model file
   that does not parse while serve runs, when a request is read, a reader who never comments, resolving a comment nobody addressed).
   Dismissed: 30 not applicable (each with a reason), 16 answered elsewhere, 1 closed by a rule (`r-read-only` closes the
   condition "the page is the built file").
   *Try:* on "text empty, out of range or malformed" (Fix a word in place), click Not applicable…: Save decision stays off until you type why.
8. **Ask Claude for a change → Walkthrough** (`#/uc/uc-queue-01/walkthrough`). Play it: the owner types into the Ask box
   on the Map and sends it, the lane says Queued, the header says Claude working on 1, then the request turns into a draft lane.
   Scenario **3b** (failed) has Retry on the request in the Inbox, then rejoins the main scenario at step 2 and goes on to the draft.
9. **Walk through a use case → Walkthrough** (`#/uc/uc-walk-01/walkthrough`). ⌘K and "capture" in Go to anything,
   Enter, 2, then → through the todo sample's own Walkthrough, whose preview is the todo app. Jordan's open comment is on step 3.
10. **Screens** (rail). 17 screens, 0 to build: the 15 explorer screens have a preview; Claude Code and Editor are external.
    *Try:* open **Walkthrough**: one tile per state (draft, confirm, refused, …), each drawn by the real explorer, none "Not drawn".
11. **Objects** and **Conditions** (rail). Objects: draft, request, comment, worker and others, with 6 transitions no
    use case causes yet (they are real gaps; accepting the draft from stop 1 closes two). Conditions: 4, each with its scope;
    `file-changed` and `first-run` are asked per use case.
12. **History** (rail). Empty in a fresh clone (`history.jsonl` is local and not in git); after stops 1 and 4 it lists your
    accept and your edit, each with Undo.

## How the model's layers are used

- **Screens**: 17 screens. 15 are explorer pages (Inbox, Coverage, Map, …) plus the Header, Go to anything and the built
  file, each with named states (`draft`, `confirm`, `stale-lane`, …). Screen states bound to an object state (`when`) say
  when they show: `Map · queued` is `when object:request:queued`.
- **People**: two personas (the owner, and Jordan the reader) and three actors: Claude, the worker heartbeat (a timer) and
  the file system (an editor, git or a script outside Journeys).
- **Objects**: use case, extension, decision, draft, request, comment, and the worker (a mode: absent, listening, working).
  Steps move them (`request: none → queued`); the questions "what if the draft is stale here?" come from their states.
- **Conditions**: serve stopped (answered once by the product-wide extension `disconnected`), the built file is
  read-only (closed by rule `r-read-only`), first run and a file changed on disk (asked per use case).

## How the previews work

- `screens/explorer.html` is the preview of every explorer screen. `screens/explorer.js` mounts the real explorer with a
  stub of serve's API and, for each step message, shows the route and screen state the step names: it opens the page,
  then clicks, types and scrolls as a person would (an Accept, a reason form, the Ask box).
  It marks the buttons beats tap with `data-je-anchor`.
- The product it shows is `sample/`: a frozen copy of the todo example with drafts, requests, history and comments.
  `sample/product.json` is what serve's `/__product__` answers for it, plus the states after an action
  (`asked`, `accepted`, `decided-one`, …), each made by the real server code. A step picks one with `"sample"` in its
  state. After changing `sample/.journeys/`, run `node examples/journeys/sample/snapshot.mjs`.
- A step's `state` also names the page: `uc`, `scenario`, `typed` (the text in the field the step types into), `group`, `at`.
- The previews need `journeys serve` (they import from `/src/`); they do not work in a file made by `journeys build`.

## Checks

```bash
node cli/journeys.mjs validate .    # 15 use cases, 0 errors, 12 warnings
node cli/journeys.mjs check .       # every preview loads, no console errors, every tap lands
node cli/journeys.mjs coverage .    # 5 open
node --test test/example-journeys.test.js test/self-model.test.js
```

The 12 warnings of `validate`, all real:

- **3 × "screen state … is unreached"** (`People:list`, `Project:page`, `Guide:checklist`): the People, Project and
  Guide pages exist, but no use case shows them yet.
- **3 × "rejoin … goes back"**: a question or a failure sends the request back to Claude (uc-queue-01 `question` and
  `failed` rejoin `claim`), and a comment reply that does not settle it goes back to `draft` (uc-share-02 `disagree`).
  These are loops in the product; the spec has no way to mark an intended loop in an extension.
- **6 × "transition … is uncaused"**: cancelling a request that is working, asked or failed; resolving a comment nobody
  addressed; rejecting a stale draft; editing an extension. The explorer allows them, but no use case shows them yet.
  The fresh draft in the Inbox adds two of them (question → cancelled, failed → cancelled).
