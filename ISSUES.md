# Issues from building reading-list

Feedback on journeys from taking the reading-list app from journeys to a built, tested app, and from Tyler's review of its live evidence in the explorer (December 2026).
The app is in `~/src/reading-list`, on the branch `worktree-journey-step-rules`.

Issues 1 to 4 came out of the Live review and share a theme: live evidence should play like the mock, at the mock's pace, with the same overlays, and as sharp.
reading-list works around all four by editing its exported specs by hand, and a forced re-export throws those edits away, so the fixes belong in export and the explorer.

## 1. Screenshots catch animations partway

**Status: fixed.** Specs and `drift` take screenshots with `animations: "disabled"`; a paced run first lets running animations finish, so the video keeps them.

Specs take each screenshot the instant an action returns.
A sheet that rises over 280 ms is caught partway, so in Frames a step ends with the sheet half up and the next step opens with it fully up.
In reading-list three of seven journeys jumped like this at a step boundary, by 14% to 68% of the screen's pixels.

**Workaround in reading-list:** `snap` passes `animations: "disabled"` to `page.screenshot`, which fast-forwards finite CSS animations to their end state.
Every step's end frame now matches the next step's start frame pixel for pixel.

**Proposed fix:** export emits `animations: "disabled"` in `snap`.
The cost is that a transient highlight (a row that flashes and fades) is gone by the time of the capture; the video still shows it.

## 2. Live video runs at machine speed

**Status: fixed.** Export writes the waits from the beats, `drift` paces when it saves a run, and `JOURNEYS_PACE=0` (or `drift --no-pace`) turns pacing off. Recorded steps came out within 2 ms of their mock lengths on the test app.

A spec runs as fast as the app responds, so the recording of a step lasts a fraction of the mock's.
Shelf-01's two steps recorded at 0.7 s and 0.3 s against 2.4 s each in the mock: too fast to watch.

**Workaround in reading-list:** each spec has an `at(page, ms)` helper that waits until `ms` after the step started.
Before each tap it waits for the tap beat's start; before typing it waits for the type beat's start and types at the beat's per-character speed; and each step ends at the mock step's total length.
The times come from `compile()` of each step's beats, so recording and walkthrough share one clock.
Recorded steps now run within 40 ms of their mock lengths; the suite went from 2.4 s to about 10 s.

**Proposed fix:** export computes the times from the beats and emits the waits.
Because the times are generated, a change to a journey's beats needs a re-export to keep the spec in step, which is one more reason export should own them.
A switch to run unpaced (say `JOURNEYS_PACE=0`) would keep quick local runs quick, as long as the runs recorded for review are paced.

## 3. Video shows no taps

**Status: fixed.** Runs keep each tap's time (`taps` per step) and the explorer draws the marker over the video for the tap beat's length, ending at the click.

Frames draws the tap marker from the recorded boxes, but the explorer hides it while video plays, so the video shows screens changing with nothing to say why.
Tyler wants the video with the same overlay as Frames.

**Workaround in reading-list:** the spec's `tap` helper draws the explorer's tap marker (the same press box and fading dot, the same colors, over the tap beat's 360 ms) into the page before each click, then removes it.
It is a fixed overlay with `pointer-events: none`, so it never takes the click, and it has faded out by the time of the post-tap screenshot, so Frames does not show it twice.

**Proposed fix:** the explorer draws the marker over the video itself.
Specs record each tap's time from the start of the video beside its box, `results` keeps it, and the explorer plays the marker at that time.
The recording then stays a plain capture of the app, and drift walks get the same overlay.
With issue 2 fixed, the beat timeline would line up with the video too, but recorded times would also hold for unpaced runs.

## 4. Video is softer than Frames

**Status: fixed at standard density; high-density screens still open (below).** Specs record at the viewport's size.

Playwright shrinks any recording to fit 800 px on its longest side, so a 390 × 844 phone records at 368 × 800, and the explorer stretches it back up.
The video is also compressed twice: JPEG frames from Chrome, then VP9 at about 1 Mbps.

The explorer never draws the phone above its real size.
Measured on shelf-01:

| Window | Phone drawn at |
|---|---|
| 1920 × 1080, full screen | 388 × 842 (99%) |
| 1920 × 1080, maximized | 353 × 766 (91%) |
| 1440 × 900 | 274 × 596 (70%) |
| 1366 × 768 | 213 × 463 (55%) |
| 2560 × 1440 | 388 × 842 (99%) |

So recording at the viewport size is never stretched up on a standard-density screen, and it is a default that needs no prompt.

**Workaround in reading-list:** specs set `video: { mode: "on", size: <viewport> }`.
Videos grew about 10%, to 2.4 MB for seven journeys.

**Proposed fix:** export emits the video size from the surface's viewport.

**Still open: high-density screens.**
At 2× pixel density the explorer shows the phone at up to 780 × 1688 device pixels, so a 1× video is stretched and looks soft beside a lossless PNG.
Recording at 2× does not help: with `deviceScaleFactor: 2` and a 780 × 1688 video size, Playwright still captures at 1× and pads the rest of the frame with grey.
A sharp video there needs another way to record, such as screenshots at 2× during the run encoded by the tool, and Frames would need 2× screenshots to match.

## 5. The Video switch is easy to miss

**Status: fixed.** The switch is in the top bar beside Mock | Live, `V` toggles it, and Live opens on Video when the run was paced.

Live opens in Frames, and the Frames | Video switch sits in the right panel under Comments, often below the fold.
Tyler did not find it until he asked.
Frames also cuts from screenshot to screenshot with no motion, which is what he first called choppy.

**Proposed fix:** put the switch on the stage, beside the Mock | Live switch or in the player bar.
Once issues 2 and 3 are fixed, consider opening Live in Video by default, since it is then the closer match to the mock.

## 6. A journey cannot start on a screen whose route has a parameter

**Status: fixed.** `"start": { "params": { "id": "burning" } }` on the journey; `validate` warns when the values are missing.

Export opens the first on-screen step's route literally, so a journey that starts on Book (`/books/:id`) exports as `page.goto("/books/:id")`.
In reading-list, Check the library and Rate a book had to be rewritten to start on a list screen and tap into the book, which added a beat and changed what the step is about.

**Proposed fix:** let a journey give the values for its first route, for example `"start": { "id": "burning" }` beside the first step, or a concrete `"path"` that overrides the screen's route.
Validate would warn when a journey starts on a parameterized route with no values.

## 7. Every journey shares one set of test data

**Status: fixed.** `start.seed` (opens the first screen with `?seed=<name>`) and `start.storage` (`localStorage` entries); the explorer shows them as Starts from. The app still has to read the seed parameter.

Each test starts with a fresh browser, so journeys that need data depend on the app's dev seed, and one seed has to serve every journey.
In reading-list that forced content changes to the journeys: Rate a book moved from Do Androids Dream to another book, because Pick my next book needs Do Androids Dream still unread.
As journeys accumulate, the seed becomes a puzzle no single journey owns.

**Proposed fix:** a per-journey setup that export turns into a `beforeEach`, such as a `fixture` name the app's dev mode understands (`/?fixture=reading-02`) or a `localStorage` payload.
The journey file would name the state it starts from, which also documents its preconditions for the reviewer.

## Smaller notes

- **Typing needs a tap first.**
  **Status: `validate` now warns** when a `type` beat changes field with no `tap` before it. Export still types into the focused field.
  A `type` beat exports as keyboard input into whatever has focus, and its `into` state key is ignored, so typing into a second field needs an explicit `tap` beat on it.
  The test skill says so; the mock does not need the tap, so the two drift apart quietly.
  Export could emit a `fill` into the anchor named by `into` when the anchor exists, or validate could warn.
- **Hand edits and `--force`.**
  **Status: open.** Export still cannot merge hand edits; the four workarounds no longer need any.
  The skill says to keep spec hand edits, but export cannot merge them, so a changed journey means re-exporting and redoing the edits, or editing the spec by hand.
  Moving the four workarounds above into export removes most of the edits reading-list needed.
