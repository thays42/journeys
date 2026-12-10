# Issues from building reading-list

> These issues were written against the old journey format, before the product model. Most are fixed; each carries its status. The file is kept as history.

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

## 8. The phone changes size between Mock and Live

**Status: fixed.** The caption and player bar have fixed heights and the slot is observed, so the device's size depends only on the window and the surface. The two-row bar makes it a little smaller than before: 315 × 681 at 1440 × 900.

Found on j-shelf-04 at 1440 × 900: the phone is drawn at 327 × 708 when the journey opens, and Mock shrinks it to 318 × 688 at beat 3, the screen beat.
Live keeps 327 × 708, so switching between Mock and Live, or playing past a screen beat, changes the phone's size and everything around it.

The right size is 688 tall: that is the slot's height once the stage has filled in.
`layoutStage` measures `.je-device-slot` when the stage first renders, before the player bar below it has its content and grows (to 78 px), so the first measurement is about 20 px too tall.
The `ResizeObserver` watches `.je-stage`, whose size does not change when the slot shrinks inside it, so nothing measures again until something else calls `layoutStage`: in Mock, the screen change does; in Live, nothing does.

**Proposed fix:** observe `.je-device-slot` instead of (or as well as) `.je-stage`.
A stronger rule is to size the phone from the stage's own box with the caption and player bar given fixed heights, so the phone's size depends only on the window and the surface, never on Mock or Live, Before or After, Frames or Video, or the step.

## 9. Mock and Live show different themes

**Status: fixed.** A surface has a `colorScheme` (light by default); previews are shown in it, and specs, `drift` and `check` run in it. The explorer's theme no longer reaches the device. No device-theme switch: it needs a run in each scheme.

The explorer sends its own theme to previews (`chrome.theme`), so with the explorer dark the mock is dark.
Live evidence is recorded in the browser's default, light, so the same step is dark in Mock and light in Live.
The app supports both (`prefers-color-scheme`); the run just records one.

**Proposed fix:** separate the device's theme from the explorer's.
The previews take the theme the run was recorded in (a `colorScheme` per surface, light by default, which export writes into `test.use`), so Mock and Live always match; a device-theme switch would then need a run in each scheme, or would show Live only when the run's scheme matches.
Recording both schemes doubles test time, so it belongs behind an option.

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

## 10. Build the mock from the app's own code

**Status: skills and message done; no `merge` form.** `screens` and `setup` make the app-code mock the default, the step message carries `start`, and `screen-client.js` makes the app's `prefers-color-scheme` styles follow the surface. For screen beats, `beats` now says to follow a `screen` beat with a `state` beat to keep the data; motion keys then have to be reset by hand, which a `merge` form would not fix either. The todo example now has a small app (`examples/todo/app/`) and its previews draw that app's views.

reading-list's mock was a hand-built page, and the app was written afterwards to match it by eye.
By the first Live review they differed in spacing (a 54 px status bar in the mock only), theme, sample data (the mock's own copy of the books, with an interest the app's data lacked) and sorting rules.
Tyler's expectation of the workflow is Mock first, then Live, with Live changing only timing and runtime behavior; two hand-kept copies cannot meet it.

reading-list now renders its mock from the app: the app's screens moved to a module that renders from data (`src/views.js`), and the preview page imports it, the app's stylesheet and the app's sample books, turns each step's state into app data with the app's own functions, and adds only the walkthrough's motion (sheet progress, glow, pulse, loading, focus, keyboard).
Mock and Live end frames now differ by 0.1% to 1.5% of pixels per step, where they differed in layout, theme and data before.

Tyler's view: this is opting into mocking the app's data up front, which is more infrastructure early, but it is what makes the mock a vehicle for realistic expectations.

**Proposed changes:**
- `screens` and `setup` recommend this as the default: pick the app's stack when the first screen is mocked (the default stack an agent would choose anyway), write screens as render-from-data functions, and keep sample data in the app (its dev seed), shared by previews and tests.
  A throwaway HTML mock stays an option for early exploration, named as such, with the cost stated.
- Step state describes app data ("Do Androids Dream is being read"), not pictures; motion-only keys (sheet, flash, pulse, loaded) stay as the preview's own layer.
- Previews served by `serve` already reach the app's modules under `/data/`, which this relies on; the skill should say so.
- A screen beat with `state` replaces the state, so data facts must be repeated on every screen beat (reading-list had to add `picked` twice to Rate a book).
  With data-shaped state, merging would usually be what the author means; consider a `merge` form, or making data keys persist across screen beats.
- The explorer could pass the journey's `start` (params, seed) to the preview, so a mock can start from the same named data set as the test.
