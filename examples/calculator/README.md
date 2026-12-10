# Graph: a graphing calculator, modelled in Journeys

**Graph** is a small graphing calculator for the browser. Maya, a student, types functions
(`y = x^2 - 4`, or just `2x + 1`), sees each one drawn in its own colour, pans and zooms, traces a point
on a curve, opens a table of values, and saves graphs in her browser to open again or share by link.
It runs on one surface: a laptop browser.

This folder holds three things:

| Folder | What it is |
| --- | --- |
| `app/` | The real app. Plain ES modules, no build. `math.js` reads expressions, `data.js` holds the state, `views.js` draws each screen. |
| `screens/desk.html` | The preview. It draws the app's own views (`app/views.js`) for each step, so the Walkthrough shows the real screens. |
| `.journeys/` | The product model: 7 use cases, the project file (screens, the saved graph object, conditions, rules), two drafts from Claude, two requests, review comments and interview notes. |

## What this example is meant to show

It is the **small** example. A light product should get a light model, and Journeys should not push for more.

- Most use cases stop at the screens and people layers. Only where it pays does the model go further:
  the saved graph is an object with states (saved, changed, deleted), and storage running out is a condition.
- Every lens has real content: the list by goal and layer, a definition, a walkthrough that plays like a
  real session, a map with lanes, a rejoin and a nested extension, coverage with every kind of answer,
  an Inbox with drafts and requests, and the Screens, Objects and Conditions pages.
- Some questions are left **open on purpose**, so you can answer them during the review.

## View it

From the repository root:

```sh
node cli/journeys.mjs serve examples/calculator
```

Open the address it prints. To use the app itself (optional):

```sh
node examples/calculator/app/serve.mjs      # http://localhost:4050
```

The review path below changes files in `examples/calculator/.journeys/` when you accept, edit or decide
something. To go back to the committed state afterwards:

```sh
git checkout -- examples/calculator/.journeys && git clean -fd examples/calculator/.journeys
```

## How the layers are used here

The layers are read from what a use case contains; nobody sets them.

| Use case | Layers | Why it stops there |
| --- | --- | --- |
| Plot functions and look around | sketch, screens, people | The core of the app. Screens and taps matter; no stored data. |
| Read points off a curve | sketch, screens | One person, one screen. |
| See a table of values | sketch, screens, people | Has a row limit (`limit:rows`) and inputs to check. |
| Explore a parameter with a slider | sketch | Wanted, not built. Only a title, three steps and two ideas. |
| Save a graph and come back to it | all five | The one place with stored data: the saved graph object and "storage is full". |
| Share a graph by link | sketch, screens, people | A second person (a friend) opens the link. |
| Clear out old graphs | sketch, screens, objects | Deletes a saved graph, so it uses the object's states. |

## Review path (11 stops)

**1. Use cases list.** Open *Use cases* in the left rail. Look at the two goals ("See how a function
behaves", "Keep my graph and show it to someone") and the layer chips on each row.
This shows a light model: only *Save a graph and come back to it* has all five layers (the sketch, which every
use case has and which has no chip, plus four filled chips: Screens, People, Objects, Conditions), and the slider
use case is still a sketch marked *wanted*.

**2. Definition.** Open *Plot functions and look around*, tab *Definition*. Look at the four main steps and the
extensions under them: *1a The expression cannot be read*, *1b undefined points*, *4a lost*, and *4a.2a*
inside 4a. **Try:** click the pencil next to the title or a step's text and edit it; the change is written to
`use-cases/uc-graph-01.json` at once (History can undo it).

**3. Walkthrough.** Same use case, tab *Walkthrough*. Press **Play**. Watch the preview: Maya types
`y = x^2 - 4` letter by letter on a blank Calculator, the parabola draws in red, a blue line is added, the
graph is dragged and zoomed. Each step names its screen state ("blank → plotted").
**Try:** pick scenario *1a* and play it: the line gets the warning "The expression ends too early: something is
missing after +". Pick *4a.2a*: the "no curve in view" state shows an arrow, and following it brings the curves back
at her zoom. The scenario ends there.

**4. Comments.** Step 1 (main) and step 1a.1 (extension) of *Plot functions and look around* each have a comment
from a reviewer; 1a.1 has Claude's reply. They show under the Map and the Walkthrough, and live in
`review/comments.json`.

**5. Map.** Tab *Map*. Look at the lanes: 1a and 1b branch off step 1 and rejoin at step 2; 4a branches off
step 4 (zoom) and tries it again; 4a.2a is nested inside 4a, on its step 4a.2, and ends with success. The *reload* band at the top is a product-wide extension
(it applies to every use case in the "graph" group). Then open *Clear out old graphs*, *Map*: *3a* (she is not sure it is
the right graph, so she presses Cancel and checks the row) goes back to step 2 and then deletes it (see "Warnings" below).

**6. Coverage.** Open *Coverage*. Look at the four counts: 22 extensions, 4 open, 7 dismissed (2 not applicable,
3 elsewhere, 2 by rule), 11 unpredicted. The list starts filtered to `decision:open`; clear the search box to see
every question. Each kind of answer is here:
- **open on purpose:** *See a table of values*, `input:x@own` (should π/2 be allowed as an x? Kept open by a
  decision with a reason); *Save a graph…*, `edit:graph` (rename); *Clear out old graphs*, `object:graph:changed`;
  and the condition *other-tab*.
- **not applicable, with a reason:** *Share a graph by link*, "what if the friend never opens the link?"
  (the link does not expire and Maya is not waiting, so nothing to show); the condition
  *offline* ("everything runs in the browser").
- **closed by a rule:** the condition *storage-full* (the Save dialog says the storage is full), and, in
  *Clear out old graphs*, "the graph is deleted" (rule "deleted in another tab", for the keep group).
- **elsewhere:** *Save a graph…* `after:graph:deleted` is handled in *Clear out old graphs*, and the condition
  *first-run* is handled in *Plot functions*.
- **unpredicted:** extensions no candidate asked for, such as *lost* and *follow-arrow* (screen only).
  The *1b* row (undefined points) says it sits beside `input:expression@type`. That is a suggestion from its
  position, not counted: 1a already handles that question, so there is nothing to say Yes or No to.

**7. Decide a question.** In Coverage, open `input:x@own` in *See a table of values*. **Try:** decide it,
for example *not applicable* with a reason, or write the extension. The open count drops by one.

**8. Inbox: a fresh draft in two groups.** Open *Inbox*. The draft "Two branches from the interview notes"
is ready. It has two groups: *rename* in *Save a graph* (wanted: the app has no rename yet) and *not-round* in
*Read points off a curve*. **Try:** press **Accept** on one group only; the other stays a draft.
Accepting *rename* closes `edit:graph` and causes the uncaused transition (stop 10).

**9. Inbox: a stale draft, a question and a queued request.**
- The draft "Bad expression: say what is missing…" is **stale**: since Claude wrote it, the words of step 1a.1
  changed. Use **Re-draft** or **Reject**.
- The request with status *question* is Claude asking before it drafts: "can she change a graph's lines
  straight from My graphs?" **Try:** answer it.
- The *queued* request (link text on a phone) is waiting for Claude.
- *Branches* and *Unreviewed* point at *Clear out old graphs*: it came from a proposal and one decision was
  made by Claude and not reviewed yet.

**10. Objects.** Open *Objects*, then *Saved graph*. Look at the state machine: none → saved → changed → saved,
and deleted. The transition *saved → saved* is **uncaused**: the model has it (renaming), but no step causes
it yet. This is a real gap in the app, and Claude's draft (stop 8) fills it. If you accepted the *rename* group at
stop 8, the transition is caused now: there is no Uncaused box, and the rail shows "Objects 1" (the count of objects) in place of "1 uncaused".

**11. Screens and Conditions.** Open *Screens*, then *Calculator*: each named state (blank, plotted,
expression-error, no-curve-in-view, tracing, point-shown, unsaved) with the steps that reach it. No state is
unreached. Open *Conditions*: four conditions, one per kind of answer (not applicable, rule, open, elsewhere).

## Warnings

`node cli/journeys.mjs validate examples/calculator` gives 0 errors and 2 warnings. Both are on purpose:

- `uc-keep-03 keep-it: rejoin delete goes back`: when Maya is not sure, she presses Cancel in the delete box,
  checks the row, and goes back to the delete step, which is before the step the extension leaves.
- `project: transition graph:saved>saved is uncaused`: renaming a saved graph is in the object model but no
  step does it yet. Claude's draft adds the step (stop 8); accepting that group removes the warning.

## Checks

```sh
node cli/journeys.mjs validate examples/calculator
node cli/journeys.mjs check examples/calculator --shots /tmp/calc-shots   # every preview loads, every tap lands
node cli/journeys.mjs coverage examples/calculator
node --test test/example-calculator.test.js
```

The test pins the coverage counts, so a change to the candidate rule shows up as a failing test.
