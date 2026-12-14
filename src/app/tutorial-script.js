// The script of `journeys tutorial`: four chapters of steps for the coach panel (src/app/coach.js), written to the
// writing-tutorials rules: one job (plan a todo app), the payoff (the model asks) in chapter 1, a prediction before
// each reveal, help that fades (exact values, then values on request, then none in the final task).
// A step: { id, section, title, text, kind?, target?, check?(ctx), success?, after?, hint?, values?, choices?, answer?,
// explain?, wrong?, reveal?, stay? }. kind is read (default without check or choices), do (check), exercise (check,
// the exact values only behind "Show the values"), quiz (choices, one right answer) or predict (choices, any answer
// goes on; reveal says what comes). Values may be functions of ctx (src/app/tutorial-engine.js, makeCtx). Ids must stay unique: progress
// is saved by id.

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const norm = (s) => String(s || "").trim().replace(/[‘’]/g, "'").replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
const same = (a, b) => norm(a) === norm(b);
const lower = (s) => String(s || "").toLowerCase();
const byLabel = (dict, re) => Object.entries(isObj(dict) ? dict : {}).find(([k, v]) => re.test(k) || re.test(lower((v && (v.label || v.title)) || "")));

/** The learner's own use case: the first one (they made it in chapter 1). */
const mine = (ctx) => ctx.ucs[0];
/** The learner's second use case, made in chapter 2. */
const tick = (ctx) => ctx.ucs.find((u) => same(u.title, "Tick off a task"));
const onTick = (ctx) => ctx.route.lens === "uc" && tick(ctx) && ctx.route.id === tick(ctx).id;
const mainSteps = (u) => ((u && u.steps) || []).filter(isObj);
const route = (lens, tab) => (ctx) => ctx.route.lens === lens && (!tab || ctx.route.tab === tab);
const screenOf = (ctx, re) => byLabel(ctx.screens, re);
const inputVal = (ctx, sel) => { const el = ctx.findTarget({ sel }); return el ? el.value.trim() : ""; };
const extsOf = (u) => ((u && u.extensions) || []).filter(isObj);
const candidate = (ctx, ucId, re) => ((((ctx.data && ctx.data.derived) || {}).useCases || {})[ucId]?.candidates || []).find((c) => re.test(c.key));
const closedOrGone = (ctx, ucId, re) => { const c = candidate(ctx, ucId, re); return !c || c.status !== "open"; };
const ucLink = (id) => `#/uc/${id}/definition`;
/** The newest draft the learner asked for: a scripted one that the todo example did not start. */
const askedDraft = (ctx) => (ctx.data.drafts || []).filter((d) => /^d-tut-/.test(d.id) && !/^d-tut-20261210-000[12]$/.test(d.id)).pop();
const screenOpen = (ctx) => Object.values((ctx.data && ctx.data.derived && ctx.data.derived.screenQuestions) || {}).some((v) => v === "open");

/** Four choices around the right number n, in a fixed order, and the index of n. */
function around(n) {
  const set = [...new Set([n, n + 3, Math.max(0, n - 2), n + 7, 0, n + 1])].slice(0, 4).sort((a, b) => a - b);
  return { choices: set.map(String), answer: set.indexOf(n) };
}

// ---------------------------------------------------------------- chapter 1: sketch it, and let the model ask

const ch1 = {
  id: "sketch", title: "Sketch it", fixture: "empty", home: "#/inbox",
  summary: "Sketch a todo app's first use case, give one screen a second state, and answer the first question the model asks.",
  // Only the steps up to the first sketch need an empty project; after it, the model has a use case.
  ready: (ctx) => ctx.ucs.length === 0,
  readyText: "This chapter starts from an empty project. Your model already has use cases. Start again from an empty project to do the first steps.",
  readyButton: "Start from an empty project",
  steps: [
    { id: "welcome", section: "Welcome", title: "Welcome to Journeys",
      text: `Journeys keeps a **model** of your product and finds the **questions nobody has answered yet**. You will plan a small todo app for Sam in four chapters: **Sketch it**, **Grow the model**, **Work with Claude** and **At scale**.

**Next** unlocks when a step is done, **Do this step for me** does it for you, and everything runs in a sandbox with a scripted Claude.` },
    { id: "who-what", section: "Sketch it", title: "Say who and what", kind: "do",
      target: (ctx) => (inputVal(ctx, "#ja-start-who") ? { sel: "input[placeholder^='A goal']" } : { sel: "#ja-start-who" }),
      text: `A new project opens on **Start your model**. Fill in the first two boxes:
- **Who uses the product?** \`Sam\`
- **What do they want?** \`Stay on top of what I've promised people\``,
      check: (ctx) => ctx.ucs.length > 0 || (inputVal(ctx, "#ja-start-who") && inputVal(ctx, "input[placeholder^='A goal']")),
      waiting: "Type a name and a goal…", success: "Persona and goal filled in.",
      after: "Sam is a **persona**, one kind of person who uses the app. The goal is in Sam's own words; many use cases can serve it." },
    { id: "create", section: "Sketch it", title: "Sketch the first use case", kind: "do",
      target: (ctx) => (inputVal(ctx, "input[placeholder^='What the person gets done']") ? { sel: "button", text: "Create" } : { sel: "input[placeholder^='What the person gets done']" }),
      text: `Now the **use case**, one path Sam takes to get something done:
- **Use case title:** \`Capture a task\`
- **Steps, one per line:** \`Tap + and type the task.\` then, on a new line, \`Tap Save.\`

Click **Create**.`,
      check: (ctx) => ctx.ucs.some((u) => mainSteps(u).length >= 2),
      success: "Created. The explorer opened the new use case.",
      after: "The model is a folder of JSON files, `.journeys/`, that you commit next to your code. This page shows the use case's file: its two steps are the **main scenario**, the path where all goes well." },
    { id: "c-resp1", section: "Sketch it", title: "What the app does back", kind: "do", target: { sel: "button[aria-label='Edit step 1 response']" },
      text: "Each step has an **action** (what Sam does) and a **response** (what the app does back). Under step 1, click the pencil next to *No response written*, type `The add sheet slides up with the keyboard.` and press **Enter**.",
      check: (ctx) => mine(ctx) && String((mainSteps(mine(ctx))[0] || {}).response || "").trim(),
      success: "Saved.",
      after: "Every edit saves the moment you press Enter. The message at the bottom offers **Undo**, and **History** in the rail keeps every change." },
    { id: "p-empty", section: "Let the model ask", title: "Predict: an empty list", kind: "predict",
      text: "Sam installs the app and opens it: the list is empty. Does your model say what Sam sees then?",
      choices: ["Yes: step 1 covers it", "No: nothing in the model knows the list can be empty", "Journeys fills it in by itself"], answer: 1,
      reveal: "Next you tell the model where step 1 happens, and that the place can be empty. Watch what it does." },
    { id: "c-screen", section: "Let the model ask", title: "Add the screen Today", kind: "do",
      target: (ctx) => (ctx.route.lens === "screens" ? BTN("+ Screen") : RAIL("Screens")),
      text: "A **screen** is a place in the app where steps happen. Click **Screens** in the rail, then **+ Screen**, type `Today` and click **Add screen**.",
      check: (ctx) => Boolean(screenOf(ctx, /^today$/i)),
      after: "Today is drawn for the surface **Phone**, the one device this project has. A surface is a device or window size." },
    { id: "c-states", section: "Let the model ask", title: "Today can be empty", kind: "do",
      target: (ctx) => (ctx.route.lens === "screen" ? { sel: "input[aria-label='New state']" } : { sel: "a, td", text: "Today" }),
      text: "A screen **state** is one way it can look: full, empty, offline. Click **Today** in the table, type `No tasks yet` in **New state** and click **Add state**.",
      check: (ctx) => { const s = screenOf(ctx, /^today$/i); return s && Object.keys((s[1] && s[1].states) || {}).length >= 2; } },
    { id: "c-place", section: "Let the model ask", title: "Put step 1 on Today", kind: "do", target: { sel: "button[aria-label^='Details of step']" },
      text: `Now say where step 1 happens.
1. Click **Use cases** in the rail, then **Capture a task**.
2. To the right of step 1, click the **details** button (the sliders icon, *Details of step 1*).
3. Under **Screen**, choose **Today** and click **Done**.`,
      check: (ctx) => { const st = mainSteps(mine(ctx))[0] || {}; const t = screenOf(ctx, /^today$/i); return Boolean(t && st.screen === t[0]); },
      after: "Look at the rail: **Inbox** and **Coverage** have new numbers. The model has started to ask." },
    { id: "c-see-q", section: "Let the model ask", title: "The model asks", kind: "do",
      target: (ctx) => (ctx.route.lens === "inbox" ? { sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ } : RAIL("Inbox")),
      text: "Click **Inbox** in the rail, then the **Questions** filter at the top.",
      check: (ctx) => ctx.route.lens === "inbox" && Boolean(ctx.findTarget({ sel: "[aria-label='Filter the Inbox'] button[aria-pressed=true]", text: /^Questions/ })),
      after: `This is what you predicted the model could not answer. Step 1 happens on Today, Today can show *No tasks yet*, and no step says what Sam sees then.

That is an **open question**: something your model makes possible but does not answer yet. Journeys finds them; you decide them.` },
    { id: "c-screen-ext", section: "Let the model ask", title: "Answer it with an extension", kind: "do", target: { sel: "button", text: "Add extension" },
      text: `An **extension** says what else can happen at a step. Open **Capture a task**, click **Add extension** and fill in:
- **At step:** *1 Tap + and type the task.*
- **When:** \`There are no tasks yet.\`
- **Steps:** \`Look at the empty list and tap +.\`
- **How it ends:** *Goes on with the next step*

Click **Save extension**. Then click the details button of its step **1a.1**, choose **Screen** *Today*, click **More details**, choose **Screen state** *No tasks yet*, and click **Done**.`,
      check: (ctx) => !screenOpen(ctx) && extsOf(mine(ctx)).some((e) => (e.steps || []).some((s) => s.screenState)),
      after: "The question is closed: an extension now shows Today in the state *No tasks yet*. Extensions are numbered from their step: this one is **1a**." },
    { id: "q-why-screen", section: "Let the model ask", title: "Why did it ask?",
      text: "Why did the model ask what Sam sees on an empty Today?",
      choices: ["Every new screen gets one question", "Step 1 happens on Today, Today can be empty, and no step showed that", "Claude added the question", "Screens always need two states"], answer: 1,
      wrong: { 0: "A screen with one state asks nothing. The question came from the second state.", 2: "No Claude was asked. The model found it from what you described.", 3: "Many screens have one state. The second state made the question." },
      explain: "The model asks only about what you described: a place a step happens, and a way that place can look that no step shows." },
    { id: "ch1-done", section: "Let the model ask", title: "Chapter 1 done",
      text: "You sketched a use case, the model asked a question you had not written, and you answered it. That loop, **describe, let the model ask, decide**, is all of Journeys. Chapter 2 grows the model the same way, one kind of detail at a time." },
  ],
};

// ---------------------------------------------------------------- chapter 2: grow the model where it matters

const ch2 = {
  id: "grow", title: "Grow the model", fixture: "concepts", home: "#/use-cases",
  summary: "Grow your model one kind of detail at a time: inputs, objects and conditions. Each one makes the model ask, and you answer with an extension, Not applicable, Elsewhere or a rule.",
  ready: (ctx) => ctx.ucs.length >= 1 && Boolean(screenOf(ctx, /^today$/i)) && !ctx.ucs.some((u) => u.id === "uc-tasks-01"),
  readyText: "This chapter starts where chapter 1 ends: *Capture a task*, with Today and its empty state. Load it to start here.",
  readyButton: "Load where chapter 1 ends",
  steps: [
    { id: "c-resp2", section: "The main scenario", title: "Exercise: the second response", kind: "exercise", target: { sel: "button[aria-label='Edit step 2 response']" },
      text: "Open **Capture a task** and write the response of step 2: what the app does when Sam taps Save.",
      values: "Click the pencil under step 2, type `The sheet closes and the task is at the top of Today.` and press **Enter**.",
      check: (ctx) => mine(ctx) && mainSteps(mine(ctx)).every((s) => String(s.response || "").trim()) },
    { id: "q-action", section: "The main scenario", title: "Action or response?",
      text: "Which of these is a good **action** for a step?",
      choices: ["The app saves the task.", "Tap Save.", "Saving", "The task is saved and shown."], answer: 1,
      wrong: { 0: "That is what the product does: a response.", 2: "A step says who does what, in a short sentence.", 3: "That is a response, or an outcome." },
      explain: "An action is what the person does, short and in the imperative. What the product does back is the response." },
    { id: "c-ext2", section: "The main scenario", title: "Exercise: an extension that ends", kind: "exercise", target: { sel: "button", text: "Add extension" },
      text: "Sam can add a task by mistake. Write an extension **at step 2** for that, which **ends with the goal still reached**.",
      values: `Click **Add extension** and fill in:
- **At step:** *2 Tap Save.*
- **When:** \`Sam added it by mistake.\`
- **Steps:** \`Swipe the task left and tap Delete.\`
- **How it ends:** *Ends: the goal is still reached*

Click **Save extension**.`,
      check: (ctx) => { const u = mine(ctx); const s2 = (mainSteps(u)[1] || {}).id; return extsOf(u).some((e) => [].concat(e.at).includes(s2) && e.end && e.end.outcome === "success"); } },
    { id: "q-number", section: "The main scenario", title: "Its number",
      text: "Your new extension is the first one at step 2. What is its number?",
      choices: ["1b", "2a", "2.1", "b2"], answer: 1,
      wrong: { 0: "1b would be the second extension at step 1.", 2: "2.1 is not used; an extension's own steps are 2a.1, 2a.2.", 3: "The step number comes first, then the letter." },
      explain: "Extensions are numbered by their step and a letter: 2a, then 2b. Its steps are 2a.1, 2a.2." },

    { id: "p-input", section: "Inputs", title: "Predict: Sam types a title", kind: "predict",
      text: "Next you tell the model that Sam **types a title** in step 1. What will it ask?",
      choices: ["Nothing: typing is not a question", "What if the title is empty, too long, or not valid", "Which keyboard Sam uses"], answer: 1,
      reveal: "Add the input, then open Coverage to see." },
    { id: "c-people", section: "Inputs", title: "Who acts, and what they type", kind: "do", target: { sel: "button[aria-label='Details of step 1']" },
      text: "Open the details of **step 1**. In **Who acts**, choose *Sam*. In **Enters**, type `title` and press **Enter**. Click **Done**.",
      check: (ctx) => { const s = mainSteps(mine(ctx))[0] || {}; return s.actor && (s.inputs || []).length > 0; } },
    { id: "c-coverage", section: "Inputs", title: "Open Coverage", kind: "do", target: { sel: "nav.ja-rail a", text: "Coverage" },
      text: "Click **Coverage** in the rail. It lists every open question in the model.",
      check: route("coverage"),
      after: `The new question: *Sam enters the title. What if it is empty, too long, or not valid?* Every input gets it. Each row has four answers:
- **Write it myself**: write an extension here.
- **Not applicable…**: say why it cannot happen. A reason is required.
- **Elsewhere…**: another use case answers it.
- **Draft an extension**: ask Claude.` },
    { id: "c-na", section: "Inputs", title: "Exercise: close the input question", kind: "exercise", target: { sel: "button", text: "Write it myself" },
      text: "Close the title question with an extension that says what happens when nothing is typed.",
      values: `On its row, click **Write it myself** and fill in:
- **When:** \`Nothing is typed.\`
- **Steps:** \`Tap Save with the field empty.\`

Leave **How it ends** as it is and click **Save extension**.`,
      check: (ctx) => mine(ctx) && closedOrGone(ctx, mine(ctx).id, /^input:/) },
    { id: "q-na", section: "Inputs", title: "Not applicable",
      text: "What does Journeys require when you mark a question **Not applicable**?",
      choices: ["Nothing", "A reason, kept in the use case file", "Claude's approval", "A second person to confirm"], answer: 1,
      wrong: { 0: "Then nobody could check later why it was dropped.", 2: "Claude never decides for you.", 3: "Journeys has no review step; the reason is the record." },
      explain: "A decision without a reason is a guess nobody can check later. The reason is saved next to the decision, in the use case file." },

    { id: "c-object", section: "Objects", title: "Declare the Task object", kind: "do",
      target: (ctx) => (ctx.route.lens === "objects" ? { sel: "button", text: "+ Object" } : { sel: "nav.ja-rail a", text: "Objects" }),
      text: "**Objects** are the things the app keeps, and their **states**. Click **Objects**, then **+ Object**, type `Task` and click **Add object**. Click **Task** and add the states `open` and `done` (type each in **New state**, click **Add state**).",
      check: (ctx) => { const o = byLabel(ctx.objects, /task/i); return o && Object.keys((o[1] && o[1].states) || {}).length >= 2; } },
    { id: "c-transition", section: "Objects", title: "How a task changes", kind: "do", target: { sel: "button", text: "Add transition" },
      text: "A **transition** is a change of state. Under **New transition**, choose **From** *Nothing (it is created)* and **To** *open*, and click **Add transition**. Add one more: from *open* to *done*.",
      check: (ctx) => { const o = byLabel(ctx.objects, /task/i); return o && ((o[1] && o[1].transitions) || []).length >= 2; },
      after: "The rail says **Objects: 2 uncaused**: changes the object can make that no step makes yet." },
    { id: "p-object", section: "Objects", title: "Predict: after Save", kind: "predict",
      text: "Next, step 2 will create the task as *open*. A task can also go from *open* to *done*. What will the model ask?",
      choices: ["Nothing new", "What if the task becomes done later, after this use case", "Where the task is stored"], answer: 1,
      reveal: "Make step 2 create the task, then look at the Map." },
    { id: "c-change", section: "Objects", title: "The step that creates it", kind: "do", target: { sel: "button[aria-label='Details of step 2']" },
      text: "Open **Capture a task** and the details of **step 2**. Under **Changes**, choose *Task*, then *It does not exist yet*, then *open*. Click **Add change**, then **Done**.",
      check: (ctx) => mainSteps(mine(ctx)).some((s) => (s.transitions || []).length) },
    { id: "q-object", section: "Objects", title: "What objects make the model ask",
      text: "Open the **Map** tab (key `3`). Each red dashed box is an open question. What do the new ones ask about?",
      choices: ["How the task looks on screen", "What else can happen to the task, during or after the use case", "Which database stores the task", "How fast the task is saved"], answer: 1,
      wrong: { 0: "Looks come from screens and states, not objects.", 2: "Journeys models what people see and do, not storage.", 3: "Speed is not part of the model." },
      explain: "Two kinds: **while held** (something else changes the object while the use case goes on) and **afterwards** (someone changes it later). Here: *the task is open… later, someone can change it to done*." },
    { id: "c-uc2", section: "Objects", title: "A second use case", kind: "do", target: { sel: "button", text: "New use case" },
      text: `Ticking a task done is its own job for Sam, so it gets its own use case. Click **Use cases** in the rail, then **New use case**, and fill in:
- **Title:** \`Tick off a task\`
- **Steps:** \`Open Today.\` then, on a new line, \`Tick the task.\`

Click **Create**.`,
      check: (ctx) => ctx.ucs.some((u) => same(u.title, "Tick off a task")) },
    { id: "c-elsewhere", section: "Objects", title: "Exercise: answer it elsewhere", kind: "exercise", target: { sel: "button", text: "Elsewhere" },
      text: "In **Coverage**, answer the *afterwards* question of **Capture a task** (*…Later, someone can change it to done…*) with **Elsewhere…**: *Tick off a task* covers it.",
      values: "On that row, click **Elsewhere…**, pick *Tick off a task* and click **Save decision**.",
      check: (ctx) => mine(ctx) && closedOrGone(ctx, mine(ctx).id, /^after:task:done|^object:task:open>done/) },

    { id: "p-rule", section: "Conditions and rules", title: "Predict: offline", kind: "predict",
      text: "Next you add the condition **Offline** for the Phone. Your two use cases are both on the Phone. What will the model do?",
      choices: ["Ask about offline once, for the whole app", "Ask about offline in each use case on the Phone", "Nothing until Claude is asked"], answer: 1,
      reveal: "Add the condition and see where it asks." },
    { id: "c-condition", section: "Conditions and rules", title: "A condition: offline", kind: "do",
      target: (ctx) => (ctx.route.lens === "conditions" ? { sel: "button", text: "+ Condition" } : { sel: "nav.ja-rail a", text: "Conditions" }),
      text: "A **condition** is a circumstance such as offline. Click **Conditions**, then **+ Condition**, type `Offline` and click **Add condition**. Click **Offline**, then **Edit scope**, tick *Phone* and click **Save scope**.",
      check: (ctx) => { const c = byLabel(ctx.conditions, /offline/i); return c && c[1] && (c[1].surfaces || c[1].concerns || c[1].everywhere); } },
    { id: "c-rule", section: "Conditions and rules", title: "Answer it once, with a rule", kind: "do", target: { sel: "button", text: "Make a rule" },
      text: "Offline now asks in every use case on the Phone. A **rule** answers the same question everywhere. Under **Answer**, click **Make a rule…**, type `Offline, everything stays usable; changes are sent when the connection is back.` and click **Save rule**.",
      check: (ctx) => ctx.rules.length > 0,
      after: "One rule answered offline in both use cases, and it will answer it in every use case you add later." },
    { id: "q-rule", section: "Conditions and rules", title: "Rule or extension?",
      text: "When is a rule better than an extension?",
      choices: ["When the answer is the same in every use case", "When the question is hard", "When Claude cannot draft it", "Never: rules are for tests only"], answer: 0,
      wrong: { 1: "Hard questions often need their own steps: an extension.", 2: "Claude can draft extensions and rules alike.", 3: "Rules decide questions in the model." },
      explain: "Write an extension when the use case needs its own steps. Write a rule when the answer is the same everywhere." },

    { id: "c-walk", section: "See what you built", title: "Walk it through", kind: "do", target: { sel: "a.ja-tab", text: "Walkthrough" },
      text: "Open **Capture a task** and click its **Walkthrough** tab (key `2`).",
      check: route("uc", "walkthrough"),
      after: "Each step plays on its screen. Without a preview page, a screen is a placeholder; chapter 4 shows real ones." },
    { id: "ch2-done", section: "See what you built", title: "Chapter 2 done",
      text: "Each kind of detail you added made the model ask something new, and you answered with an extension, **Not applicable**, **Elsewhere** and a **rule**. Chapter 3 hands some of the answering to Claude, on this same model." },
  ],
};

// ---------------------------------------------------------------- chapter 3: work with Claude, on your model

const ch3 = {
  id: "claude", title: "Work with Claude", fixture: "claude", home: "#/coverage",
  summary: "On your own model: ask Claude for a draft, accept one, reject one with a reason, and undo it in History.",
  ready: (ctx) => ctx.ucs.length >= 2 && !ctx.ucs.some((u) => u.id === "uc-tasks-01"),
  readyText: "This chapter works on the model you built in chapter 2. Load where chapter 2 ends to start here.",
  readyButton: "Load where chapter 2 ends",
  steps: [
    { id: "c3-start", section: "More to ask", title: "Tick off a task, from open", kind: "do",
      target: (ctx) => (onTick(ctx) ? { sel: "select[aria-label='Task at the start']" } : ctx.route.lens === "use-cases" ? LINK("Tick off a task") : RAIL("Use cases")),
      text: "Your model has no open questions left, but *Tick off a task* is still a sketch. Open it from **Use cases**. Under **Start**, set **Task at the start** to *open*.",
      check: (ctx) => { const u = tick(ctx); return Boolean(u && u.start && u.start.objects && u.start.objects.task === "open"); } },
    { id: "c3-change", section: "More to ask", title: "Ticking makes it done", kind: "do", target: { sel: "button[aria-label='Details of step 2']" },
      text: "Open the details of **step 2**. Under **Changes**, choose *Task*, then *open*, then *done*. Click **Add change**, then **Done**.",
      check: (ctx) => ((mainSteps(tick(ctx))[1] || {}).transitions || []).length > 0,
      after: "The rail shows new open questions: *What if the task is already done?* and *What if there is no task yet?* Next, Claude drafts answers." },
    { id: "w-claude", section: "Claude drafts, you decide", title: "How Claude fits in",
      text: "You ask from the explorer, a Claude Code session running `/journeys:work` answers with a **draft**, and nothing changes the model until you accept it. **Blue dashes always mean Claude.** Here a scripted Claude answers in a few seconds." },
    { id: "w-ask-draft", section: "Claude drafts, you decide", title: "Ask for a draft", kind: "do", target: { sel: "button", text: "Draft an extension" },
      text: "In **Coverage**, on the first open question, click **Draft an extension**.",
      check: (ctx) => Boolean(askedDraft(ctx)),
      waiting: "Waiting for your request, then for Claude's draft…", success: "Claude's draft is in the Inbox.",
      after: "The question in Coverage is still open: a draft changes nothing until you accept it." },
    { id: "w-review", section: "Claude drafts, you decide", title: "Accept it", kind: "do",
      text: (ctx) => `Open the **Inbox** and find the draft${askedDraft(ctx) ? ` *${askedDraft(ctx).summary}*` : ""}. Click **Accept…** on it, then **Accept** in the box.`,
      check: (ctx) => ctx.newHistory("accept").length > 0,
      after: "The draft is now part of your use case, and the question is closed." },
    { id: "p-reject", section: "Claude drafts, you decide", title: "Predict: a rejected draft", kind: "predict",
      text: "Next you ask for a second draft and **reject** it with a reason. What happens to its question?",
      choices: ["It closes anyway", "It is open again, and Claude reads your reason if asked again", "It is deleted from the model"], answer: 1,
      reveal: "Ask, then reject, and look where the question goes." },
    { id: "w-ask2", section: "Claude drafts, you decide", title: "Ask for another", kind: "do", target: { sel: "button", text: "Draft an extension" },
      text: "In **Coverage**, click **Draft an extension** on the next open question.",
      check: (ctx) => (ctx.data.drafts || []).filter((d) => /^d-tut-/.test(d.id)).length >= 1 && ctx.newHistory("accept").length > 0 && (ctx.data.drafts || []).some((d) => /^d-tut-/.test(d.id) && d.state !== "accepted" && !ctx.newHistory("accept").some((e) => JSON.stringify(e.draft || "").includes(d.id))),
      waiting: "Waiting for Claude's draft…", success: "The second draft is in the Inbox." },
    { id: "w-reject", section: "Claude drafts, you decide", title: "Reject it with a reason", kind: "do",
      text: "In the **Inbox**, click **Reject** on the new draft, type `Say what Sam sees, not only what the app does.` and click **Reject** below the field.",
      check: (ctx) => ctx.newHistory("reject").length > 0,
      after: "The draft left the Inbox, and its question is open again under **Questions**. History keeps the draft and your reason." },
    { id: "w-history", section: "Claude drafts, you decide", title: "Undo the accepted draft", kind: "do", target: { sel: "nav.ja-rail a", text: "History" },
      text: "Open **History**. Find the *Accepted draft* entry and click its **Undo**.",
      check: (ctx) => ctx.newHistory("undo").length > 0,
      after: "Accepting a draft is one entry, and one Undo takes it all back. Its question is open again." },
    { id: "q-git", section: "Claude drafts, you decide", title: "Who commits?",
      text: "Does Journeys commit your changes to git?",
      choices: ["Yes, after every edit", "Yes, when you accept a draft", "No: it writes the files, and you commit them when you choose", "Only Claude commits"], answer: 2,
      wrong: { 0: "Journeys writes the files and keeps its own History; git is yours.", 1: "Accepting writes the files, and nothing more.", 3: "Claude writes drafts, not commits." },
      explain: "Journeys writes `.journeys/` and keeps its own History. Git is yours: commit the model next to the code." },
    { id: "ch3-done", section: "Claude drafts, you decide", title: "Chapter 3 done",
      text: "You asked, accepted, rejected with a reason and undid, all on your own model. Chapter 4 does the same work on a model of 17 use cases, where answering one question at a time is too slow." },
  ],
};

// ---------------------------------------------------------------- chapter 4: at scale

const ch4 = {
  id: "workflows", title: "At scale", fixture: "todo", home: "#/inbox",
  summary: "The same todo app after weeks of work: read a use case before deciding, answer many questions with one rule, and a final task with no help.",
  ready: (ctx) => ctx.ucs.length >= 15 && ctx.ucs.some((u) => u.id === "uc-tasks-01"),
  readyText: "This chapter uses the full todo example: the same app after weeks of work. Load it to go on. (Your own model is replaced in the sandbox.)",
  readyButton: "Load the full todo example",
  steps: [
    { id: "w-intro", section: "A bigger model", title: "The same app, weeks later",
      text: "This is Todo with 17 use cases, three people (Sam, Alex, and Jo next door) and **previews**: drawings of each screen that the Walkthrough plays, with **beats**, small animations inside a step. Everything else is what you already used." },
    { id: "w-capture", section: "A bigger model", title: "Play Capture a task", kind: "do", target: { sel: "button", text: "Play" },
      text: "Open **Capture a task** (Go to anything, **Ctrl K**: `capture`), then the **Walkthrough** tab, and click **Play**.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-tasks-01" && ctx.route.tab === "walkthrough",
      stay: true, success: "Watch each step play on a drawing of the real screen.",
      after: "The Walkthrough is how you, and the people you show it to, check that a use case makes sense before anything is built." },
    { id: "b-inbox", section: "Read before you decide", title: "Questions arrive in the Inbox", kind: "do",
      target: { sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ },
      text: "Click **Inbox** in the rail, then the **Questions** filter.",
      check: (ctx) => ctx.route.lens === "inbox" && Boolean(ctx.findTarget({ sel: "[aria-label='Filter the Inbox'] button[aria-pressed=true]", text: /^Questions/ })),
      stay: true,
      after: `Each open question is a card:
- **The sentence** says the situation and what the model wants to know.
- **Where** names the use case, step, screen and person.
- **Why it asks** links to the one fact that made the question.
- **Show on the Map** and **Details** are one click away.` },
    { id: "b-uc", section: "Read before you decide", title: "Read one use case first", kind: "do", target: "button.ja-goto",
      text: "Open **Archive a finished list** (Go to anything: `archive`). Read its Definition.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-lists-02",
      after: "One step: Sam opens the finished list and taps Archive, and the list goes from **shared** to **archived** for both Sam and Alex." },
    { id: "b-object", section: "Read before you decide", title: "The object behind it", kind: "do", target: { sel: "nav.ja-rail a", text: "Objects" },
      text: "Click **Objects** in the rail, then **List**. Look at its states and transitions.",
      check: (ctx) => ctx.route.lens === "object" && ctx.route.id === "list",
      after: "One transition has no person behind it: **archived → deleted** is made by a **timer**. That timer is why *Archive a finished list* gets a question nobody wrote." },
    { id: "b-map", section: "Read before you decide", title: "Find it on the Map", kind: "do", target: { sel: "a.ja-tab", text: "Map" },
      text: "Open **Archive a finished list** again and click its **Map** tab. Find the red dashed box that starts *After step 1*.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-lists-02" && ctx.route.tab === "map",
      after: "It is a *while held* question, the kind you met on your Task: something other than Sam can change the list while the use case goes on." },
    { id: "q-held", section: "Read before you decide", title: "What does it ask?",
      text: "The question says: *the list is archived… a timer can move it to deleted. What happens then?* What is it really asking?",
      choices: ["Whether Sam may delete the list", "What Sam and Alex see if the timer deletes the list while they still use it", "Whether archived lists should be kept forever", "How long the timer waits"], answer: 1,
      wrong: { 0: "Sam does not delete anything here; the timer does.", 2: "That is a product choice the question does not ask.", 3: "The model does not ask about durations." },
      explain: "It asks about a clash in time: the use case is still going when the timer acts. You decide it at the end of this chapter." },

    { id: "w-coverage", section: "Decide at scale", title: "Coverage on a big model", kind: "do", target: { sel: "nav.ja-rail a", text: "Coverage" },
      text: "Open **Coverage**.",
      check: route("coverage"),
      after: "**Open** counts the questions still to decide, and **Unpredicted** counts extensions no question foresaw. **By use case** and **By question** change the grouping." },
    { id: "p-many", section: "Decide at scale", title: "Predict: one rule, many places", kind: "predict",
      text: "The question *they change the task again* is open in several use cases. You will answer it with one rule. What happens to its rows?",
      choices: ["Only the row you start from closes", "Every row of that question closes, in every use case", "Each use case must accept the rule first"], answer: 1,
      reveal: "Make the rule and watch the Open count." },
    { id: "w-rule", section: "Decide at scale", title: "One answer for many: a rule", kind: "do", target: { sel: "button", text: "By question" },
      text: `Click **By question**. Tick the box at the left of each row of *they change the task again*, then click **Make a rule…**. Type \`Edits are saved as you type; the newest edit wins.\` and click **Save rule**.`,
      check: (ctx) => ctx.rules.length > ((ctx.start && Object.keys((ctx.start.project || {}).rules || {}).length) || 0),
      after: (ctx) => `One rule closed that question everywhere it was open. Open is now **${ctx.openCount()}**.` },
    { id: "w-answer", section: "Claude at scale", title: "Answer Claude's question", kind: "do", target: { sel: "button", text: "Answer" },
      text: "Claude sometimes asks before it drafts. In the **Inbox**, find Claude's question *…which wins…*, click **Answer…**, type `Alex's tick wins: Alex has the eggs in the basket.` and click **Send answer**.",
      check: (ctx) => (ctx.data.requests || []).some((r) => r.id === "rq-20261210-0002" && (r.answers || []).length),
      after: "The request went back to the queue with your answer, and Claude drafts from it." },
    { id: "w-wait", section: "Claude at scale", title: "Claude drafts", kind: "do",
      text: "Wait for the draft *Sam unticks the task while Alex, offline, still has it ticked*. It appears under **Drafts**.",
      check: (ctx) => (ctx.data.drafts || []).some((d) => d.id === "d-tut-20261210-0002") || ctx.newHistory("accept").length > 0,
      waiting: "Claude is thinking. The header says Claude working on 1…", success: "The draft arrived." },
    { id: "q-stale", section: "Claude at scale", title: "A stale draft",
      text: "The draft *Say where Alex is when ticking…* is marked **Stale**. What does that mean?",
      choices: ["Claude is still working on it", "Something it changes was edited after Claude wrote it, so a group no longer applies", "It is older than a week", "It failed the tests"], answer: 1,
      wrong: { 0: "A draft in progress shows as a request, not a draft.", 2: "Age does not matter; changes do.", 3: "Drafts are not tested." },
      explain: "A draft records what it expects to find. When the model changed since, the group cannot apply safely. Accept the groups still *Ready*, or **Re-draft** it." },

    { id: "c-final", section: "Your turn", title: "Final task: decide the timer question", kind: "exercise",
      text: "*Archive a finished list* still has the open question about the timer that deletes archived lists. Decide it the way you think is right, with any of the four answers, or by accepting Claude's draft for it.",
      check: (ctx) => closedOrGone(ctx, "uc-lists-02", /archived>deleted/) },
    { id: "the-end", section: "Your turn", title: "You are done",
      text: "You described a product, let the model ask, and decided, alone, with Claude and at scale. To start your own: `journeys init`, then `journeys serve`; with Claude Code, `/journeys:interview` and `/journeys:work`. `journeys tutorial --fresh` starts this tutorial over." },
  ],
};


// ---------------------------------------------------------------- what each step allows, and how the coach does it

// While a step is open, only the controls in its allow list work (src/app/tutorial-actions.js, the lock); keys names
// the shortcut keys it lets through. doIt(api) does the step the way a learner would, for "Do this step for me".
const RAIL = (t) => ({ sel: "nav.ja-rail a", text: t });
const BTN = (t) => ({ sel: "button", text: t });
const LINK = (t) => ({ sel: "main a", text: t });
const GOTO = ["button.ja-goto", ".ja-palette"];
const PEN = (label) => [`button[aria-label="${label}"]`, ".ja-field-editing"];
const EXT = [BTN("Add extension"), "[role=group][aria-label='Write the extension']"];
const DETAILS = (n) => [`button[aria-label='Details of step ${n}']`, `[role=group][aria-label='Details of step ${n}']`];
const ANY_DETAILS = ["button[aria-label^='Details of step']", "[role=group][aria-label^='Details of step']"];
const TO_UC = (title) => [RAIL("Use cases"), LINK(title), ...GOTO];
const FILTER = "[role=group][aria-label='Filter the Inbox']";
const ROW = (re) => ({ sel: "li.ja-inbox-row", text: re });
const COV = (re) => ({ sel: "li.ja-cov-row", text: re });
const TAB = (t) => ({ sel: "a.ja-tab", text: t });

const T = {
  goal: "Stay on top of what I've promised people", trigger: "Someone asks Sam for something in a meeting.",
  outcome: "The task is on today's list.", resp1: "The add sheet slides up with the keyboard.",
  resp2: "The sheet closes and the task is at the top of Today.",
  offlineRule: "Offline, everything stays usable; changes are sent when the connection is back.",
  editRule: "Edits are saved as you type; the newest edit wins.",
};
const ext2 = { at: "2 ", when: "Sam added it by mistake.", steps: "Swipe the task left and tap Delete.", end: "Ends: the goal is still reached" };
const ext3 = { at: "1 ", when: "There are no tasks yet.", steps: "Look at the empty list and tap +.", end: "Goes on with the next step" };
const hasExt = (u, e) => extsOf(u).some((x) => same(x.when, e.when) && same(((x.steps || [])[0] || {}).action, e.steps));

const F = "[role=group][aria-label='Write the extension']";
/** Fill and save the extension form (open: click Add extension first). */
async function writeExt(api, e, open = true) {
  if (open) await api.click(BTN("Add extension"));
  if (e.at) await api.select(`${F} select`, e.at);
  if (e.when) await api.fill(`${F} input[placeholder^='What is different']`, e.when);
  await api.fill(`${F} textarea`, e.steps);
  if (e.end) await api.select(`${F} select[id$='-end']`, e.end);
  await api.click({ sel: `${F} button`, text: "Save extension" });
  await api.sleep(300);
}
/** Open a step's details, run fn with the group's selector, click Done. */
async function details(api, n, fn) {
  await api.click(`button[aria-label='Details of step ${n}']`);
  const g = `[role=group][aria-label='Details of step ${n}']`;
  await api.waitFor(g);
  await fn(g);
  await api.click({ sel: `${g} button`, text: /^Done/ });
  await api.sleep(300);
}
const openMine = (api) => api.go(ucLink(mine(api.ctx()).id));
const goto = async (api, text) => {
  await api.click("button.ja-goto");
  await api.fill(".ja-palette input", text);
  await api.press(".ja-palette input", "Enter");
};
/** Accept a draft (or one of its groups) inside an Inbox row: the first Accept opens the box, the second confirms. */
async function acceptIn(api, re, first = /^Accept…?$/) {
  (await api.inRow("li.ja-inbox-row", re, first, 15000)).click();
  await api.sleep(350);
  const row = api.rowOf("li.ja-inbox-row", re);
  const confirm = [...row.querySelectorAll("button")].filter((b) => /^Accept$/.test(b.textContent.trim())).pop();
  if (confirm) confirm.click();
  await api.sleep(400);
}

const played = { on: false };
/** A scripted draft that came after the step started. */
const newDraft = (ctx) => (ctx.data.drafts || []).find((d) => /^d-tut-/.test(d.id) && !(((ctx.start || {}).drafts) || []).some((x) => x.id === d.id));
const NEW_UC = ".ja-new-uc-box [role=group]";
const EXTRA = {
  // chapter 1
  "who-what": { allow: ["#ja-start-who", "input[placeholder^='A goal']"],
    check: (ctx) => ctx.ucs.length > 0 || (same(inputVal(ctx, "#ja-start-who"), "Sam") && same(inputVal(ctx, "input[placeholder^='A goal']"), T.goal)),
    waiting: "Type Sam and the goal exactly as shown. Next unlocks when both match.",
    doIt: async (api) => { await api.fill("#ja-start-who", "Sam"); await api.fill("input[placeholder^='A goal']", T.goal); } },
  create: { allow: ["#ja-start-who", "input[placeholder^='A goal']", "input[placeholder^='What the person gets done']", "main textarea", BTN("Create")],
    check: (ctx) => ctx.ucs.some((u) => same(u.title, "Capture a task") && mainSteps(u).length === 2
      && same(mainSteps(u)[0].action, "Tap + and type the task.") && same(mainSteps(u)[1].action, "Tap Save.")),
    waiting: "Type the title and the two steps exactly as shown, then click Create. (If the first two boxes are empty again, fill them in as in the last step.)",
    doIt: async (api) => {
      // The boxes of the step before are not saved until Create: after a reload they are empty again.
      if (!document.querySelector("#ja-start-who").value.trim()) await api.fill("#ja-start-who", "Sam");
      if (!document.querySelector("input[placeholder^='A goal']").value.trim()) await api.fill("input[placeholder^='A goal']", T.goal);
      await api.fill("input[placeholder^='What the person gets done']", "Capture a task");
      await api.fill("main textarea", "Tap + and type the task.\nTap Save.");
      await api.click(BTN("Create")); await api.sleep(600);
    } },
  "c-resp1": { allow: PEN("Edit step 1 response"), check: (ctx) => same((mainSteps(mine(ctx))[0] || {}).response, T.resp1),
    waiting: "Type the response exactly as shown and press Enter.", doIt: (api) => api.pen("Edit step 1 response", T.resp1) },
  "c-screen": { allow: [RAIL("Screens"), BTN("+ Screen"), "[role=group][aria-label='New screen']"],
    check: (ctx) => Object.entries(ctx.screens).some(([k, v]) => same((v && v.label) || k, "Today")),
    waiting: "Add the screen Today exactly as shown.",
    doIt: async (api) => {
      await api.click(RAIL("Screens")); await api.sleep(300);
      if (!document.querySelector("input[aria-label='New screen']")) await api.click(BTN("+ Screen"));
      await api.fill("input[aria-label='New screen']", "Today");
      if (document.querySelector("[role=group][aria-label='New screen'] select")) await api.select("[role=group][aria-label='New screen'] select", "Phone");
      await api.click(BTN("Add screen")); await api.sleep(400);
    } },
  "c-states": { allow: [RAIL("Screens"), LINK("Today"), "input[aria-label='New state']", BTN("Add state")],
    check: (ctx) => { const sc = screenOf(ctx, /^today$/i); return sc && Object.values((sc[1] && sc[1].states) || {}).some((v) => same(v && v.label, "No tasks yet")); },
    waiting: "Add the state No tasks yet to Today.",
    doIt: async (api) => {
      if (api.ctx().route.lens !== "screen") await api.click(LINK("Today"));
      await api.fill("input[aria-label='New state']", "No tasks yet");
      await api.click(BTN("Add state"));
    } },
  "c-place": { allow: [...TO_UC("Capture a task"), ...DETAILS(1)], keys: ["k"],
    doIt: async (api) => { await openMine(api); await details(api, 1, (g) => api.select(`${g} select[aria-label^='Screen of step']`, "Today")); } },
  "c-see-q": { allow: [RAIL("Inbox"), FILTER],
    doIt: async (api) => { await api.click(RAIL("Inbox")); await api.sleep(300); await api.click({ sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ }); } },
  "c-screen-ext": { allow: [...TO_UC("Capture a task"), ...EXT, ...ANY_DETAILS], keys: ["k"],
    check: (ctx) => !screenOpen(ctx) && hasExt(mine(ctx), ext3),
    waiting: "Write the extension exactly as shown, then put its step on Today, No tasks yet.",
    doIt: async (api) => {
      await openMine(api);
      if (!hasExt(mine(api.ctx()), ext3)) await writeExt(api, ext3);
      const labs = [...document.querySelectorAll("button[aria-label^='Details of step']")].map((b) => b.getAttribute("aria-label").replace("Details of step ", ""));
      const lab = labs.filter((x) => /^1[a-z]\.1$/.test(x)).pop();
      await details(api, lab, async (g) => {
        await api.select(`${g} select[aria-label^='Screen of step']`, "Today");
        if (!document.querySelector(`${g} select[aria-label^='Screen state of step']`)) await api.click({ sel: `${g} button`, text: "More details" });
        await api.select(`${g} select[aria-label^='Screen state of step']`, "No tasks yet");
      });
    } },
  "q-why-screen": { allow: [RAIL("Inbox"), RAIL("Coverage")] },

  // chapter 2
  "c-resp2": { allow: [...TO_UC("Capture a task"), ...PEN("Edit step 2 response")], keys: ["k"], doIt: (api) => api.pen("Edit step 2 response", T.resp2) },
  "c-ext2": { allow: [...TO_UC("Capture a task"), ...EXT], keys: ["k"], doIt: (api) => writeExt(api, ext2) },
  "c-people": { allow: [...TO_UC("Capture a task"), ...DETAILS(1)], keys: ["k"],
    check: (ctx) => { const st = mainSteps(mine(ctx))[0] || {}; return st.actor === "sam" && (st.inputs || []).some((i) => same(typeof i === "string" ? i : i && (i.name || i.id), "title")); },
    waiting: "Choose Sam, add the input title, then click Done.",
    doIt: async (api) => {
      await openMine(api);
      await details(api, 1, async (g) => {
        await api.select(`${g} select[aria-label^='Who acts']`, "sam");
        await api.fill(`${g} input[aria-label^='What step']`, "title");
        await api.press(`${g} input[aria-label^='What step']`, "Enter");
      });
    } },
  "c-coverage": { allow: [RAIL("Coverage")], doIt: (api) => api.click(RAIL("Coverage")) },
  "c-na": { allow: [RAIL("Coverage"), COV(/enters the title/)],
    doIt: async (api) => {
      (await api.inRow("li.ja-cov-row", /enters the title/, "Write it myself")).click(); await api.sleep(300);
      await writeExt(api, { when: "Nothing is typed.", steps: "Tap Save with the field empty." }, false);
    } },
  "c-object": { allow: [RAIL("Objects"), BTN("+ Object"), "[role=group][aria-label='New object']", LINK("Task"), "input[aria-label='New state']", BTN("Add state")],
    check: (ctx) => { const o = byLabel(ctx.objects, /^task$/i); const labels = Object.values((o && o[1] && o[1].states) || {}).map((v) => norm(v && v.label)); return labels.includes("open") && labels.includes("done"); },
    waiting: "Add the object Task, then its states open and done.",
    doIt: async (api) => {
      if (!byLabel(api.ctx().objects, /^task$/i)) {
        await api.click(RAIL("Objects"));
        if (!document.querySelector("input[aria-label='New object']")) await api.click(BTN("+ Object"));
        await api.fill("input[aria-label='New object']", "Task");
        await api.click(BTN("Add object")); await api.sleep(400);
      }
      if (api.ctx().route.lens !== "object") await api.click(LINK("Task"));
      for (const st of ["open", "done"]) { await api.fill("input[aria-label='New state']", st); await api.click(BTN("Add state")); await api.sleep(300); }
    } },
  "c-transition": { allow: ["[role=group][aria-label='New transition']"],
    check: (ctx) => { const o = byLabel(ctx.objects, /^task$/i); const tr = (o && o[1] && o[1].transitions) || []; return tr.some((t) => t.from === "none" && t.to === "open") && tr.some((t) => t.from === "open" && t.to === "done"); },
    waiting: "Add both transitions: Nothing to open, then open to done.",
    doIt: async (api) => {
      const g = "[role=group][aria-label='New transition']";
      for (const [f, t] of [["Nothing", "open"], ["open", "done"]]) {
        await api.select(`${g} select[aria-label='From']`, f); await api.select(`${g} select[aria-label='To']`, t);
        await api.click({ sel: `${g} button`, text: "Add transition" }); await api.sleep(300);
      }
    } },
  "c-change": { allow: [...TO_UC("Capture a task"), ...DETAILS(2)], keys: ["k"],
    check: (ctx) => ((mainSteps(mine(ctx))[1] || {}).transitions || []).length > 0,
    doIt: async (api) => {
      await openMine(api);
      await details(api, 2, async (g) => {
        await api.select(`${g} select[aria-label='Object']`, "Task");
        await api.select(`${g} select[aria-label='From']`, "It does not exist");
        await api.select(`${g} select[aria-label='To']`, "open");
        await api.click({ sel: `${g} button`, text: "Add change" });
      });
    } },
  "q-object": { allow: [...TO_UC("Capture a task"), TAB("Map")], keys: ["k", "3"] },
  "c-uc2": { allow: [RAIL("Use cases"), BTN("New use case"), NEW_UC],
    check: (ctx) => ctx.ucs.some((u) => same(u.title, "Tick off a task") && mainSteps(u).length >= 2),
    waiting: "Create the use case Tick off a task with its two steps.",
    doIt: async (api) => {
      await api.click(RAIL("Use cases")); await api.sleep(300);
      if (!document.querySelector(`${NEW_UC} input`)) await api.click(BTN("New use case"));
      await api.fill(`${NEW_UC} input[placeholder^='What the person gets done']`, "Tick off a task");
      await api.fill(`${NEW_UC} textarea`, "Open Today.\nTick the task.");
      await api.click({ sel: `${NEW_UC} button`, text: "Create" }); await api.sleep(600);
    } },
  "c-elsewhere": { allow: [RAIL("Coverage"), COV(/Later, someone can change it to done/)],
    doIt: async (api) => {
      await api.click(RAIL("Coverage")); await api.sleep(300);
      (await api.inRow("li.ja-cov-row", /Later, someone can change it to done/, /^Elsewhere/)).click(); await api.sleep(300);
      const row = api.rowOf("li.ja-cov-row", /Later, someone can change it to done/);
      await api.select(row.querySelector("select[aria-label='The use case that answers it']"), "Tick off a task");
      await api.click([...row.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save decision"));
    } },
  "c-condition": { allow: [RAIL("Conditions"), BTN("+ Condition"), "[role=group][aria-label='New condition']", LINK("Offline"), BTN("Edit scope"), "[role=group][aria-label^='Scope of']"],
    doIt: async (api) => {
      if (!byLabel(api.ctx().conditions, /offline/i)) {
        await api.click(RAIL("Conditions"));
        if (!document.querySelector("input[aria-label='New condition']")) await api.click(BTN("+ Condition"));
        await api.fill("input[aria-label='New condition']", "Offline");
        await api.click(BTN("Add condition")); await api.sleep(400);
      }
      if (api.ctx().route.lens !== "condition") await api.click(LINK("Offline"));
      if (!document.querySelector("[role=group][aria-label^='Scope of']")) await api.click(BTN("Edit scope"));
      const box = [...document.querySelectorAll("[role=group][aria-label^='Scope of'] label")].find((l) => /phone/i.test(l.textContent));
      const cb = box && (box.querySelector("input") || document.getElementById(box.htmlFor));
      if (cb && !cb.checked) cb.click();
      await api.click(BTN("Save scope"));
    } },
  "c-rule": { allow: [BTN("Make a rule"), "#ja-rule-text", BTN("Save rule")],
    check: (ctx) => ctx.rules.some((r) => same(r && r.text, T.offlineRule)),
    waiting: "Type the rule exactly as shown and click Save rule.",
    doIt: async (api) => {
      if (!document.querySelector("#ja-rule-text")) {
        if (!(await api.waitFor(BTN("Make a rule"), 800).catch(() => null))) await api.click(LINK("Offline"));
        await api.click(BTN("Make a rule"));
      }
      await api.fill("#ja-rule-text", T.offlineRule); await api.click(BTN("Save rule"));
    } },
  "c-walk": { allow: [...TO_UC("Capture a task"), TAB("Walkthrough"), "[role=group][aria-label='Scenario']"], keys: ["k", "2"],
    doIt: async (api) => { if (api.ctx().route.lens !== "uc") await openMine(api); await api.click(TAB("Walkthrough")); } },

  // chapter 3
  "c3-start": { allow: [RAIL("Use cases"), LINK("Tick off a task"), "select[aria-label='Task at the start']"],
    doIt: async (api) => { await api.go(ucLink(tick(api.ctx()).id)); await api.select("select[aria-label='Task at the start']", "open"); } },
  "c3-change": { allow: [RAIL("Use cases"), LINK("Tick off a task"), ...DETAILS(2)],
    doIt: async (api) => {
      await api.go(ucLink(tick(api.ctx()).id));
      await details(api, 2, async (g) => {
        await api.select(`${g} select[aria-label='Object']`, "Task");
        await api.select(`${g} select[aria-label='From']`, "open");
        await api.select(`${g} select[aria-label='To']`, "done");
        await api.click({ sel: `${g} button`, text: "Add change" });
      });
    } },
  "w-ask-draft": { allow: [RAIL("Coverage"), { sel: "li.ja-cov-row button", text: "Draft an extension" }],
    doIt: async (api) => { await api.click(RAIL("Coverage")); await api.sleep(300); await api.click({ sel: "li.ja-cov-row button", text: "Draft an extension" }); } },
  "w-review": { allow: (ctx) => [RAIL("Inbox"), FILTER, ...(askedDraft(ctx) ? [ROW(askedDraft(ctx).summary)] : [])],
    doIt: async (api) => { await api.click(RAIL("Inbox")); await api.sleep(400); const d = askedDraft(api.ctx()); if (d) await acceptIn(api, d.summary); } },
  "w-ask2": { allow: [RAIL("Coverage"), { sel: "li.ja-cov-row button", text: "Draft an extension" }],
    check: (ctx) => Boolean(newDraft(ctx)),
    doIt: async (api) => { await api.click(RAIL("Coverage")); await api.sleep(300); await api.click({ sel: "li.ja-cov-row button", text: "Draft an extension" }); } },
  "w-reject": { allow: (ctx) => [RAIL("Inbox"), FILTER, ...(askedDraft(ctx) ? [ROW(askedDraft(ctx).summary)] : [])],
    doIt: async (api) => {
      await api.click(RAIL("Inbox")); await api.sleep(400);
      const d = askedDraft(api.ctx()); if (!d) throw new Error("No draft to reject");
      (await api.inRow("li.ja-inbox-row", d.summary, /^Reject$/)).click(); await api.sleep(300);
      await api.fill("#ja-reject-why", "Say what Sam sees, not only what the app does.");
      await api.click({ sel: "[role=group][aria-label='Reject this draft'] button", text: /^Reject$/ });
    } },
  "w-history": { allow: [RAIL("History"), { sel: "li.ja-hist-row", text: "Accepted draft" }],
    doIt: async (api) => {
      await api.click(RAIL("History")); await api.sleep(300);
      const rows = [...document.querySelectorAll("li.ja-hist-row")].filter((r) => /Accepted draft/.test(r.textContent));
      const b = rows.map((r) => [...r.querySelectorAll("button")].find((x) => x.textContent.trim() === "Undo")).find(Boolean);
      if (b) await api.click(b);
    } },

  // chapter 4
  "w-capture": { allow: [...GOTO, TAB("Walkthrough"), BTN(/^(Play|Pause)/)], keys: ["k", "2", " "],
    // Done once it has played: the Pause button shows while it plays.
    check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-tasks-01" && ctx.route.tab === "walkthrough"
      && (played.on = played.on || Boolean(ctx.findTarget(BTN(/^Pause/)))),
    doIt: async (api) => {
      if (api.ctx().route.id !== "uc-tasks-01") await goto(api, "capture");
      await api.click(TAB("Walkthrough")); await api.sleep(300);
      await api.click(BTN(/^Play/));
    } },
  "b-inbox": { allow: [RAIL("Inbox"), FILTER],
    doIt: async (api) => { await api.click(RAIL("Inbox")); await api.sleep(300); await api.click({ sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ }); } },
  "b-uc": { allow: [...GOTO], keys: ["k"], doIt: (api) => goto(api, "archive") },
  "b-object": { allow: [RAIL("Objects"), { sel: "a", text: /^List$/ }],
    doIt: async (api) => { await api.click(RAIL("Objects")); await api.sleep(300); await api.go("#/object/list"); } },
  "b-map": { allow: [...GOTO, TAB("Map")], keys: ["k", "3"],
    doIt: async (api) => { if (api.ctx().route.id !== "uc-lists-02") { await goto(api, "archive"); await api.sleep(400); } await api.click(TAB("Map")); } },
  "w-coverage": { allow: [RAIL("Coverage")], doIt: (api) => api.click(RAIL("Coverage")) },
  "w-rule": { allow: [RAIL("Coverage"), BTN("By question"), "input[aria-label^='Select edit:task in']", "section[aria-label='Selection']"],
    doIt: async (api) => {
      await api.click(BTN("By question")); await api.sleep(400);
      for (const c of document.querySelectorAll("input[aria-label^='Select edit:task in']")) if (!c.checked) { c.click(); await api.sleep(60); }
      await api.click({ sel: "section[aria-label='Selection'] button", text: "Make a rule" });
      await api.fill("#ja-rule-text", T.editRule); await api.click(BTN("Save rule"));
    } },
  "w-answer": { allow: [RAIL("Inbox"), FILTER, ROW(/which wins/)],
    doIt: async (api) => {
      if (!document.querySelector("[aria-label='Your answer']")) (await api.inRow("li.ja-inbox-row", /which wins/, "Answer")).click();
      await api.fill("[aria-label='Your answer']", "Alex's tick wins: Alex has the eggs in the basket.");
      await api.click(BTN("Send answer"));
    } },
  "w-wait": { allow: [RAIL("Inbox"), FILTER] },
  // The final task: no outline and no values; everything a learner might use to decide it works.
  "c-final": { allow: [RAIL("Inbox"), RAIL("Coverage"), RAIL("Use cases"), RAIL("Objects"), RAIL("History"), ...GOTO, FILTER, "main"], keys: ["k", "1", "2", "3"],
    doIt: async (api) => {
      await api.click(RAIL("Coverage")); await api.sleep(400);
      const re = /timer can move it to deleted/;
      (await api.inRow("li.ja-cov-row", re, "Not applicable")).click(); await api.sleep(300);
      const row = api.rowOf("li.ja-cov-row", re);
      await api.fill(row.querySelector("input[placeholder='Why it does not apply']"), "Archived lists are deleted after 30 days, long after this use case ends.");
      await api.click([...row.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save decision"));
    } },
};

// The page each step's doIt starts from. "Do this step for me" goes there first, so it works from wherever the
// learner is: after a reload, Back, Reset or a jump from the chapter menu.
const UC_PAGE = (ctx) => (mine(ctx) ? ucLink(mine(ctx).id) : null);
const PAGES = {
  "who-what": "#/inbox", create: "#/inbox", "c-resp1": UC_PAGE, "c-states": "#/screens",
  "c-resp2": UC_PAGE, "c-ext2": UC_PAGE, "c-na": "#/coverage",
  "c-transition": (ctx) => { const o = byLabel(ctx.objects, /^task$/i); return o ? `#/object/${encodeURIComponent(o[0])}` : "#/objects"; },
  "c-rule": "#/conditions",
  "w-rule": "#/coverage", "w-answer": "#/inbox",
};
for (const [id, page] of Object.entries(PAGES)) EXTRA[id].page = page;

// Targets that follow the learner: each page on the way to the control gets the outline first.
const TABS = { definition: "Definition", walkthrough: "Walkthrough", map: "Map" };
const onMine = (ctx) => ctx.route.lens === "uc" && mine(ctx) && ctx.route.id === mine(ctx).id;
const toMine = (inner, tab = "definition") => (ctx) => (onMine(ctx) ? (ctx.route.tab === tab ? valueOf2(inner, ctx) : TAB(TABS[tab]))
  : ctx.route.lens === "use-cases" ? LINK("Capture a task") : RAIL("Use cases"));
const via = (lens, rail, inner) => (ctx) => (ctx.route.lens === lens ? valueOf2(inner, ctx) : RAIL(rail));
const valueOf2 = (v, ctx) => (typeof v === "function" ? v(ctx) : v);
const openGroup = (n) => Boolean(document.querySelector(`[role=group][aria-label='Details of step ${n}']`));
const TARGETS = {
  "c3-change": (ctx) => (onTick(ctx) ? "button[aria-label='Details of step 2']" : ctx.route.lens === "use-cases" ? LINK("Tick off a task") : RAIL("Use cases")),
  "c-place": toMine(() => (openGroup(1) ? "[role=group][aria-label='Details of step 1'] select[aria-label^='Screen of step']" : "button[aria-label='Details of step 1']")),
  "c-screen-ext": toMine((ctx) => (hasExt(mine(ctx), ext3) ? "button[aria-label^='Details of step 1a']" : BTN("Add extension"))),
  "c-people": toMine("button[aria-label='Details of step 1']"),
  "c-change": toMine("button[aria-label='Details of step 2']"),
  "c-walk": toMine(null, "walkthrough"),
  "c-na": via("coverage", "Coverage", { sel: "button", text: "Write it myself", near: "enters the title" }),
  "c-uc2": via("use-cases", "Use cases", () => (document.querySelector(`${NEW_UC} input`) ? { sel: `${NEW_UC} button`, text: "Create" } : BTN("New use case"))),
  "w-ask-draft": via("coverage", "Coverage", { sel: "li.ja-cov-row button", text: "Draft an extension" }),
  "w-ask2": via("coverage", "Coverage", { sel: "li.ja-cov-row button", text: "Draft an extension" }),
  "w-review": via("inbox", "Inbox", (ctx) => (askedDraft(ctx) ? { sel: "button", text: /^Accept/, near: askedDraft(ctx).summary } : null)),
  "w-reject": via("inbox", "Inbox", (ctx) => (askedDraft(ctx) ? { sel: "button", text: /^Reject$/, near: askedDraft(ctx).summary } : null)),
  "w-history": via("history", "History", { sel: "li.ja-hist-row button", text: /^Undo$/ }),
  "w-capture": (ctx) => (ctx.route.lens === "uc" && ctx.route.id === "uc-tasks-01" ? (ctx.route.tab === "walkthrough" ? BTN(/^Play/) : TAB("Walkthrough")) : "button.ja-goto"),
  "b-inbox": via("inbox", "Inbox", { sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ }),
  "b-object": (ctx) => (ctx.route.lens === "objects" ? { sel: "a", text: /^List$/ } : RAIL("Objects")),
  "b-map": (ctx) => (ctx.route.lens === "uc" && ctx.route.id === "uc-lists-02" ? TAB("Map") : "button.ja-goto"),
  "w-rule": via("coverage", "Coverage", BTN("By question")),
  "w-answer": via("inbox", "Inbox", { sel: "button", text: "Answer", near: "which wins" }),
};
for (const [id, t] of Object.entries(TARGETS)) EXTRA[id].target = t;

for (const ch of [ch1, ch2, ch3, ch4]) for (const st of ch.steps) if (EXTRA[st.id]) Object.assign(st, EXTRA[st.id]);

export const CHAPTERS = [ch1, ch2, ch3, ch4];
