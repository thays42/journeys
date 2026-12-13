// The script of `journeys tutorial`: three chapters of steps for the coach panel (src/app/coach.js).
// A step: { id, section, title, text, kind?, target?, check?(ctx), success?, after?, hint?, choices?, answer?, explain?,
// wrong?, stay? }. kind is read (default without check or choices), do (check), exercise (check, fewer pointers) or
// quiz (choices). Values may be functions of ctx (src/app/tutorial-engine.js, makeCtx). Ids must stay unique: progress
// is saved by id.

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const lower = (s) => String(s || "").toLowerCase();
const byLabel = (dict, re) => Object.entries(isObj(dict) ? dict : {}).find(([k, v]) => re.test(k) || re.test(lower((v && (v.label || v.title)) || "")));

/** The learner's own use case in chapter 2: the first one (they made it in chapter 1). */
const mine = (ctx) => ctx.ucs[0];
const mainSteps = (u) => ((u && u.steps) || []).filter(isObj);
const route = (lens, tab) => (ctx) => ctx.route.lens === lens && (!tab || ctx.route.tab === tab);
const screenOf = (ctx, re) => byLabel(ctx.screens, re);
const inputVal = (ctx, sel) => { const el = ctx.findTarget({ sel }); return el ? el.value.trim() : ""; };
const extsOf = (u) => ((u && u.extensions) || []).filter(isObj);
const candidate = (ctx, ucId, re) => ((((ctx.data && ctx.data.derived) || {}).useCases || {})[ucId]?.candidates || []).find((c) => re.test(c.key));
const closedOrGone = (ctx, ucId, re) => { const c = candidate(ctx, ucId, re); return !c || c.status !== "open"; };
const ucLink = (id) => `#/uc/${id}/definition`;
/** The draft the learner asked for in chapter 3: a scripted one that the example did not start. */
const askedDraft = (ctx) => (ctx.data.drafts || []).filter((d) => /^d-tut-/.test(d.id) && !/^d-tut-20261210-000[12]$/.test(d.id)).pop();
const screenOpen = (ctx) => Object.values((ctx.data && ctx.data.derived && ctx.data.derived.screenQuestions) || {}).some((v) => v === "open");

/** Four choices around the right number n, in a fixed order, and the index of n. */
function around(n) {
  const set = [...new Set([n, n + 3, Math.max(0, n - 2), n + 7, 0, n + 1])].slice(0, 4).sort((a, b) => a - b);
  return { choices: set.map(String), answer: set.indexOf(n) };
}

// ---------------------------------------------------------------- chapter 1: the interface

const ch1 = {
  id: "interface", title: "The interface", fixture: "empty", home: "#/inbox",
  summary: "The minimum you need to start a project: the start page, the rail, a use case page, editing, undo and finding things.",
  // Only the steps up to the first sketch need an empty project; after it, the model has a use case.
  ready: (ctx) => ctx.ucs.length === 0, readyBefore: 3,
  readyText: "This chapter starts from an empty project. Your model already has use cases. Start again from an empty project to do the first steps.",
  readyButton: "Start from an empty project",
  steps: [
    { id: "welcome", section: "Welcome", title: "Welcome to Journeys",
      text: `Journeys keeps a **model of your product**: who uses it, what they want, and the steps they take. From that model it finds the **questions nobody has answered yet**, such as "what if the title is empty?". You decide each one. Claude can draft answers, and nothing Claude writes changes the model until you accept it.

This tutorial has three chapters:
1. **The interface**: the minimum you need to start a project.
2. **The concepts**: you build a todo app from scratch, one idea at a time.
3. **The workflows**: how Journeys works on a full model, with Claude.

How this panel works:
- A **blue outline** points at what to use next.
- Steps marked **Your turn** finish by themselves when you do them in the explorer.
- **Check yourself** steps are short quizzes. **Exercises** give you less help.
- **Back**, **Skip** and the chapter menu (click the chapter title) let you move around.

Everything happens in a sandbox copy. Claude is **scripted** here: you need no Claude session and nothing is sent anywhere.` },
    { id: "empty", section: "Your first sketch", title: "An empty project starts here", target: { sel: "h1", text: "Start your model" },
      text: `You are looking at a new, empty project called *Todo*. We will model a todo app for two people who share lists: **Sam** keeps the lists, and **Alex**, Sam's partner, helps.

A new project opens on **Start your model**. It asks for the smallest model worth saving, a *sketch*:
- **who** uses the product (a *persona*),
- **what** they want (a *goal*),
- one **use case**: a title and the steps the person takes when all goes well.` },
    { id: "who-what", section: "Your first sketch", title: "Say who and what", kind: "do",
      target: (ctx) => (inputVal(ctx, "#ja-start-who") ? { sel: "input[placeholder^='A goal']" } : { sel: "#ja-start-who" }),
      text: `Fill in the first two boxes:
- **Who uses the product?** \`Sam\`
- **What do they want?** \`Stay on top of what I've promised people\`

A goal is written in the person's own words. It is broad: many use cases can serve one goal.`,
      check: (ctx) => ctx.ucs.length > 0 || (inputVal(ctx, "#ja-start-who") && inputVal(ctx, "input[placeholder^='A goal']")),
      waiting: "Type a name and a goal…", success: "Persona and goal filled in." },
    { id: "create", section: "Your first sketch", title: "Sketch the first use case", kind: "do",
      target: (ctx) => (inputVal(ctx, "input[placeholder^='What the person gets done']") ? { sel: "button", text: "Create" } : { sel: "input[placeholder^='What the person gets done']" }),
      text: `Now the use case:
- **Use case title:** \`Capture a task\`
- **Steps, one per line:**
  \`Tap + and type the task.\` then, on a new line, \`Tap Save.\`

Then click **Create**. It stays off until every box has text.

Write only what the person does, in order. Screens, other people and what can go wrong come later.`,
      check: (ctx) => ctx.ucs.some((u) => mainSteps(u).length >= 2),
      success: "Created. The explorer opened the new use case.",
      after: `The explorer wrote three things into the sandbox's \`.journeys/\` folder: the persona and the goal in \`project.json\`, and the use case in \`use-cases/uc-stay-01.json\`. A model is a folder of JSON files that you can commit next to your code.` },
    { id: "definition", section: "A use case page", title: "The use case page", target: { sel: "[role=tablist], .ja-tabs" },
      text: `This is the **Definition** tab of your use case. It shows everything in its file: the goal, who it is for, the **trigger** (what starts it), the **outcome** (what is true when it ends), the **main scenario** (your two steps) and the **extensions** (none yet).

Above it are two more tabs: **Walkthrough** plays the steps on the product's screens, and **Map** draws the steps and their branches. The keys \`1\`, \`2\` and \`3\` switch tabs. You will use all three later.` },
    { id: "trigger", section: "A use case page", title: "Edit in place: the trigger", kind: "do", target: { sel: "button[aria-label='Edit trigger']" },
      text: `Every value with a **pencil** can be edited where it is. Click the pencil next to *No trigger written*, type

\`Someone asks Sam for something in a meeting.\`

and press **Enter**.`,
      check: (ctx) => mine(ctx) && ctx.triggerText(mine(ctx).trigger).length > 0,
      success: "Saved. The file changed at once.",
      after: "A message at the bottom says what was saved and offers **Undo**. Every edit is saved the moment you press Enter. There is no Save-all button to forget." },
    { id: "outcome", section: "A use case page", title: "Your turn: the outcome", kind: "exercise", target: { sel: "button[aria-label='Edit outcome']" },
      text: "Now set the **outcome**, the same way. Use: `The task is on today's list.`",
      hint: ["The outcome is under the trigger, next to *No outcome written*.", "Click its pencil, type, press Enter."],
      check: (ctx) => mine(ctx) && String(mine(ctx).outcome || "").trim().length > 0 },
    { id: "rail", section: "Find your way", title: "The rail", target: { sel: "nav.ja-rail" },
      text: `The column on the left is the **rail**. It has three groups:
- **Work**: where you decide things. **Inbox** (what needs you), **Coverage** (the open questions) and **History** (every change, with Undo).
- **Model**: what you edit. **Use cases** first; **People**, **Screens**, **Objects** and **Conditions** appear once you have a use case.
- **Setup**: **Project** (name and settings) and **Guide** (a checklist of how a model grows).

The words next to a name are counts, such as *2 open* or *1 missing*.` },
    { id: "inbox", section: "Find your way", title: "Open the Inbox", kind: "do", target: { sel: "nav.ja-rail a", text: "Inbox" },
      text: "Click **Inbox** in the rail.",
      check: route("inbox"),
      after: "The **Inbox** lists everything that needs you: drafts from Claude, Claude's questions and replies, open questions and model checks. It is the first page when you come back to a project. Yours is nearly empty because the model is a sketch." },
    { id: "use-cases", section: "Find your way", title: "Open Use cases", kind: "do", target: { sel: "nav.ja-rail a", text: "Use cases" },
      text: "Click **Use cases** in the rail.",
      check: route("use-cases"),
      after: "The table lists every use case by goal. The **Layers** column says how much of each is described: yours is a *sketch*, only steps. You will add layers in chapter 2." },
    { id: "history", section: "Edit and undo", title: "Open History", kind: "do", target: { sel: "nav.ja-rail a", text: "History" },
      text: "Click **History** in the rail.",
      check: route("history"),
      after: "History lists every change, newest first: the persona, the goal, the use case, the trigger and the outcome. Journeys never commits to git; History is its own record." },
    { id: "undo", section: "Edit and undo", title: "Undo a change", kind: "do", target: { sel: "button", text: "Undo" },
      text: "Click **Undo** on the newest entry, the outcome you just wrote.",
      check: (ctx) => ctx.newHistory("undo").length > 0,
      success: "Undone.",
      after: "The entry is marked *Undone*, and the undo is itself a new entry at the top. You can undo the undo the same way. Nothing is lost." },
    { id: "goto", section: "Edit and undo", title: "Go to anything", kind: "do", target: { sel: "button.ja-goto" },
      text: "Press **Ctrl K** (**⌘K** on a Mac), or click **Go to anything** at the top. Type `capture` and press **Enter**.",
      check: (ctx) => ctx.route.lens === "uc",
      success: "You are back on the use case.",
      after: "Go to anything finds use cases, goals, screens, objects and conditions by name. In a big model it is the fastest way around." },
    { id: "outcome-again", section: "Edit and undo", title: "Put the outcome back", kind: "exercise",
      text: "The undo removed the outcome. Write it again: `The task is on today's list.`",
      hint: ["It is on this page, under the trigger."],
      target: { sel: "button[aria-label='Edit outcome']" },
      check: (ctx) => mine(ctx) && String(mine(ctx).outcome || "").trim().length > 0 },
    { id: "header", section: "Edit and undo", title: "The header", target: { sel: "header.ja-header" },
      text: `The bar at the top shows where you are (the **breadcrumb**: project, goal, use case) and whether a **Claude session** is working for you.

Here it says **Claude listening** because the tutorial's scripted Claude is always on. In your own projects it says *No Claude session* until you run \`/journeys:work\` in Claude Code.` },
    { id: "q-inbox", section: "Check yourself", title: "Where do you look first?",
      text: "You come back to a project after a week away. Where do you look first?",
      choices: ["Use cases", "Inbox", "History", "Guide"], answer: 1,
      wrong: { 0: "Use cases shows the model, not what changed or what waits for you.", 2: "History shows what changed, but not what needs a decision.", 3: "The Guide is a checklist for growing a model." },
      explain: "The Inbox holds everything that waits for you: drafts, questions from Claude, open questions and model checks." },
    { id: "q-rail", section: "Check yourself", title: "Which group holds what you edit?",
      text: "Personas, screens and use cases are in which group of the rail?",
      choices: ["Work", "Model", "Setup"], answer: 1,
      explain: "**Model** holds the parts of the model. **Work** is where you decide, and **Setup** holds the project settings and the Guide." },
    { id: "q-undo", section: "Check yourself", title: "Saved by mistake",
      text: "You pressed Enter on a wrong value. What gets you back?",
      choices: ["Nothing: there is no undo", "Only `git checkout`", "**Undo** in the message at the bottom, or **Undo** in History", "Press Ctrl Z in the field"], answer: 2,
      explain: "Every change can be undone, from the message that appears right after, or later from History." },
    { id: "ch1-done", section: "Check yourself", title: "Chapter 1 done",
      text: `You can now start a project and find your way around:
- the **start page** makes the first sketch,
- the **rail** has Work, Model and Setup,
- a **use case** has Definition, Walkthrough and Map,
- every **pencil** saves on Enter, and **History** undoes anything.

Next, chapter 2 builds the todo app from this sketch, one concept at a time. Click **Next chapter**.` },
  ],
};

// ---------------------------------------------------------------- chapter 2: the concepts

const ch2 = {
  id: "concepts", title: "The concepts", fixture: "concepts", home: ucLink("uc-stay-01"),
  summary: "Build the todo app from scratch: steps and responses, extensions, then the layers (screens, people and inputs, objects, conditions and rules) and the questions each one makes the model ask.",
  ready: (ctx) => ctx.personas.length > 0 && ctx.ucs.some((u) => mainSteps(u).length >= 2),
  readyText: "This chapter starts from the sketch you made in chapter 1: Sam, a goal and the use case *Capture a task*. Load it to start here.",
  readyButton: "Load the chapter 1 sketch",
  steps: [
    { id: "c-intro", section: "A use case, closely", title: "What a use case is",
      text: `A **use case** is one goal's path through the product. It has:
- a **trigger**: what starts it,
- a **main scenario**: the steps when all goes well,
- an **outcome**: what is true at the end.

Each step has an **action** (what the person does) and a **response** (what the product does back). Your two steps have actions only.` },
    { id: "c-open", section: "A use case, closely", title: "Open your use case", kind: "do", target: { sel: "nav.ja-rail a", text: "Use cases" },
      text: "Open **Capture a task** (from **Use cases**, or with Go to anything).",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.tab === "definition" },
    { id: "c-resp1", section: "A use case, closely", title: "Write a response", kind: "do", target: { sel: "button[aria-label='Edit step 1 response']" },
      text: "Under step 1, click the pencil next to *No response written*. Type `The add sheet slides up with the keyboard.` and press Enter.",
      check: (ctx) => mine(ctx) && String((mainSteps(mine(ctx))[0] || {}).response || "").trim() },
    { id: "c-resp2", section: "A use case, closely", title: "Exercise: the second response", kind: "exercise", target: { sel: "button[aria-label='Edit step 2 response']" },
      text: "Write the response of step 2 yourself. What does the app do when Sam taps Save?",
      hint: ["Something like `The sheet closes and the task is at the top of Today.`"],
      check: (ctx) => mine(ctx) && mainSteps(mine(ctx)).every((s) => String(s.response || "").trim()) },
    { id: "q-action", section: "A use case, closely", title: "Action or response?",
      text: "Which of these is a good **action** for a step?",
      choices: ["The app saves the task.", "Tap Save.", "Saving", "The task is saved and shown."], answer: 1,
      wrong: { 0: "That is what the product does: a response.", 2: "A step says who does what, in a short sentence.", 3: "That is a response, or an outcome." },
      explain: "An action is what the person does, short and in the imperative. What the product does back is the response." },

    { id: "c-ext-why", section: "Extensions", title: "What else can happen",
      text: `The main scenario is the path where all goes well. An **extension** is what else can happen at a step: an error, a refusal, another choice. It has:
- **at**: the step where it starts,
- **when**: what is different,
- its own **steps**,
- **how it ends**: it goes on with the main scenario, the goal is still reached, or the goal fails.

Extensions are numbered from their step: the first extension at step 2 is **2a**, the next **2b**.` },
    { id: "c-ext1", section: "Extensions", title: "Add an extension", kind: "do", target: { sel: "button", text: "Add extension" },
      text: `Under **Extensions**, click **Add extension** and fill in:
- **At step:** *1 Tap + and type the task.*
- **When:** \`The task belongs on another list.\`
- **Steps:** \`Tap the list pill and pick Groceries.\`
- **How it ends:** *Goes on with the next step*

Then click **Save extension**.`,
      check: (ctx) => extsOf(mine(ctx)).length >= 1,
      after: "It is listed as **1a**. Click the pencil under its step to give it a response too, if you like." },
    { id: "c-ext2", section: "Extensions", title: "Exercise: an extension that ends", kind: "exercise", target: { sel: "button", text: "Add extension" },
      text: "Sam added a task by mistake. Write that extension **at step 2**, ending with **the goal still reached** (nothing is added twice, nothing is lost).",
      hint: ["**When:** `Sam added it by mistake.` **Steps:** `Swipe the task left and tap Delete.`", "Under **How it ends**, choose *Ends: the goal is still reached*."],
      check: (ctx) => { const u = mine(ctx); const s2 = (mainSteps(u)[1] || {}).id; return extsOf(u).some((e) => [].concat(e.at).includes(s2) && e.end && e.end.outcome === "success"); } },
    { id: "q-number", section: "Extensions", title: "Its number",
      text: "Your new extension is the first one at step 2. What is its number?",
      choices: ["1b", "2a", "2.1", "b2"], answer: 1,
      explain: "Extensions are numbered by their step and a letter: 2a, then 2b. Its steps are 2a.1, 2a.2." },
    { id: "q-open0", section: "Extensions", title: "How many open questions?",
      text: (ctx) => `Look at the rail: how many open questions does the model have now, next to **Coverage**?`,
      choices: (ctx) => around(ctx.openCount()).choices, answer: (ctx) => around(ctx.openCount()).answer,
      explain: (ctx) => (ctx.openCount() === 0
        ? "None. A sketch has nothing for the model to ask about: no screens, no inputs, no things that change. **Questions come from layers.** Next you add them."
        : "The rail's Coverage count is the number of questions the model asks and nothing answers yet. Questions come from the layers you add.") },

    { id: "c-layers", section: "Layer 1: screens", title: "Layers make the model ask",
      text: `A model starts light and grows in **layers**. Each one is optional, and each one makes the model **ask more questions**:
- **Screens**: where each step happens. The model asks about each screen's other states.
- **People and inputs**: who acts and what they type. It asks about bad input and people or systems that fail.
- **Objects**: the things the product keeps. It asks what else can happen to them.
- **Conditions**: circumstances such as offline. It asks about them in every use case they touch.

The model finds the questions; you answer them. That is the core idea of Journeys.` },
    { id: "c-surface", section: "Layer 1: screens", title: "Add a surface", kind: "do",
      target: (ctx) => (ctx.route.lens === "screens" ? { sel: "button", text: "+ Surface" } : { sel: "nav.ja-rail a", text: "Screens" }),
      text: "Click **Screens** in the rail. At the bottom, under **Surfaces**, click **+ Surface**, type `Phone` and click **Add surface**.\n\nA *surface* is a device or a window size the screens are drawn for.",
      check: (ctx) => Boolean(byLabel(ctx.surfaces, /phone/i)) },
    { id: "c-screens", section: "Layer 1: screens", title: "Add two screens", kind: "do", target: { sel: "button", text: "+ Screen" },
      text: "Click **+ Screen**. Type `Today`, choose the surface *Phone*, and click **Add screen**. Do the same for `Quick add`.",
      check: (ctx) => Boolean(screenOf(ctx, /^today$/i) && screenOf(ctx, /quick/i)) },
    { id: "c-states", section: "Layer 1: screens", title: "Give Today a second state", kind: "do",
      target: (ctx) => (ctx.route.lens === "screen" ? { sel: "input[placeholder*='state' i], input[aria-label*='state' i]" } : { sel: "a, td", text: "Today" }),
      text: "Click **Today** in the table. Every screen starts with one state, *Default*. In the box **New state**, type `No tasks yet` and click **Add state**.\n\nA *screen state* is one way the screen can look: full, empty, offline, an error.",
      check: (ctx) => { const s = screenOf(ctx, /^today$/i); return s && Object.keys((s[1] && s[1].states) || {}).length >= 2; } },
    { id: "c-place", section: "Layer 1: screens", title: "Put the steps on screens", kind: "do", target: { sel: "button[aria-label^='Details of step']" },
      text: `Open your use case. Move the pointer over step 1: five controls appear on its right. Click the **details** control (*Details of step 1*), choose the screen **Today**, and click **Done**.

Then put step 2 on **Quick add** the same way.`,
      check: (ctx) => { const st = mainSteps(mine(ctx)); return st.length >= 2 && st[0].screen && st[1].screen; },
      after: "The use case now has the **Screens** layer. Look at the rail: the model has started to ask." },
    { id: "q-why-screen", section: "Layer 1: screens", title: "Why a question appeared",
      text: (ctx) => `The model now asks: *Today shows No tasks yet*. Why?`,
      choices: ["Every new screen gets one question", "Today can show *No tasks yet*, and no step shows it, so the model asks what happens then", "The screen has no preview page yet", "Claude added it"], answer: 1,
      explain: "Step 1 happens on Today, which can also be *No tasks yet*. Nothing says what Sam sees then. That is an **open question**: a branch nobody has decided yet. The Inbox lists it as *1 new question*, and Coverage lists it under the whole product." },
    { id: "c-screen-ext", section: "Layer 1: screens", title: "Exercise: answer it", kind: "exercise", target: { sel: "button", text: "Add extension" },
      text: "Answer the question with an extension **at step 1**: **when** `There are no tasks yet.` Its step: `Look at the empty list and tap +.` Then open that step's details and put it on **Today**, in the screen state **No tasks yet** (under **More details**).",
      hint: ["Add the extension first, ending with *Goes on with the next step*.", "Then hover its step (1b.1 or similar), click its details control, choose the screen *Today*, click **More details**, and pick the state *No tasks yet*."],
      check: (ctx) => !screenOpen(ctx) && extsOf(mine(ctx)).some((e) => (e.steps || []).some((s) => s.screenState)),
      after: "The question is closed: the model sees an extension that shows the state." },

    { id: "c-people", section: "Layer 2: people and inputs", title: "Who acts, and what they type", kind: "do", target: { sel: "button[aria-label='Details of step 1']" },
      text: "Open the details of **step 1**. In **Who acts**, choose *Sam*. In **Enters**, type `title` and press Enter. Click **Done**.",
      check: (ctx) => { const s = mainSteps(mine(ctx))[0] || {}; return s.actor && (s.inputs || []).length > 0; },
      after: "The model now asks: *title empty, out of range or malformed*. Every input gets that question." },
    { id: "c-coverage", section: "Layer 2: people and inputs", title: "Open Coverage", kind: "do", target: { sel: "nav.ja-rail a", text: "Coverage" },
      text: "Click **Coverage** in the rail. It lists every open question, with the buttons that answer it.",
      check: route("coverage"),
      after: `Each row has four ways to answer:
- **Write it myself**: write the extension here.
- **Not applicable…**: say why it cannot happen. A reason is required.
- **Elsewhere…**: another use case answers it.
- **Draft an extension**: ask Claude.` },
    { id: "c-na", section: "Layer 2: people and inputs", title: "Exercise: close the input question", kind: "exercise", target: { sel: "button", text: "Write it myself" },
      text: "Close *title empty, out of range or malformed*. Your choice: **Write it myself** (when nothing is typed, Save stays off), or **Not applicable…** with a reason.",
      hint: ["Click **Write it myself** on its row. **When:** `Nothing is typed.` **Steps:** `Tap Save with the field empty.` End: *Goes on with the next step* or *retry*."],
      check: (ctx) => mine(ctx) && closedOrGone(ctx, mine(ctx).id, /^input:/) },
    { id: "q-na", section: "Layer 2: people and inputs", title: "Not applicable",
      text: "What does Journeys require when you mark a question **Not applicable**?",
      choices: ["Nothing", "A reason, kept in the use case file", "Claude's approval", "A second person to confirm"], answer: 1,
      explain: "A decision without a reason is a guess nobody can check later. The reason is saved next to the decision, in the use case file." },

    { id: "c-object", section: "Layer 3: objects", title: "Declare the Task object", kind: "do",
      target: (ctx) => (ctx.route.lens === "objects" ? { sel: "button", text: "+ Object" } : { sel: "nav.ja-rail a", text: "Objects" }),
      text: `**Objects** are the things the product keeps: a task, a list, an invite. Their states tell the model what else can happen to them.

Click **Objects**, then **+ Object**. Type \`Task\` and click **Add object**. Click **Task**, then add the states \`open\` and \`done\` (type each in **New state** and click **Add state**).`,
      check: (ctx) => { const o = byLabel(ctx.objects, /task/i); return o && Object.keys((o[1] && o[1].states) || {}).length >= 2; } },
    { id: "c-transition", section: "Layer 3: objects", title: "How a task is born", kind: "do", target: { sel: "button", text: "Add transition" },
      text: "Under **New transition**, choose **From** *Nothing (it is created)* and **To** *open*. Click **Add transition**. Add one more: from *open* to *done*.",
      check: (ctx) => { const o = byLabel(ctx.objects, /task/i); return o && ((o[1] && o[1].transitions) || []).length >= 2; },
      after: "The rail now says **Objects: 2 uncaused**: changes the object can make that no step makes yet. A step makes one next." },
    { id: "c-change", section: "Layer 3: objects", title: "The step that creates it", kind: "do", target: { sel: "button[aria-label='Details of step 2']" },
      text: "Open your use case and the details of **step 2**. Under **Changes**, choose *Task*, then *It does not exist yet*, then *open*. Click **Add change**, then **Done**.",
      check: (ctx) => mainSteps(mine(ctx)).some((s) => (s.transitions || []).length) },
    { id: "q-object", section: "Layer 3: objects", title: "What objects make the model ask",
      text: "Open the **Map** tab (key `3`) and look at the red dashed branches. What do the new questions ask about?",
      choices: ["How the task looks on screen", "What else can happen to the task, during or after the use case: here, it is ticked done afterwards", "Which database stores the task", "How fast the task is saved"], answer: 1,
      explain: "From the object's states and transitions, the model asks what else can happen to it during and after the use case. These are the questions people forget." },
    { id: "c-map", section: "Layer 3: objects", title: "Exercise: decide one on the Map", kind: "exercise", target: { sel: "button", text: "Not applicable" },
      text: "On the **Map**, each open branch has buttons. Decide one of them, any way you like.",
      hint: ["Press `3` for the Map. A red dashed box is an open branch; use **Write it myself** or **Not applicable…** on it."],
      check: (ctx) => ctx.openCount() < ctx.startOpen },

    { id: "c-condition", section: "Layer 4: conditions and rules", title: "A condition: offline", kind: "do",
      target: (ctx) => (ctx.route.lens === "conditions" ? { sel: "button", text: "+ Condition" } : { sel: "nav.ja-rail a", text: "Conditions" }),
      text: "**Conditions** are circumstances such as offline or signed out. Click **Conditions**, then **+ Condition**. Type `Offline` and click **Add condition**. Click **Offline**, then **Edit scope**, tick *Phone* and click **Save scope**.\n\nA condition asks nothing until its scope says where it applies.",
      check: (ctx) => { const c = byLabel(ctx.conditions, /offline/i); return c && c[1] && (c[1].surfaces || c[1].concerns || c[1].everywhere); } },
    { id: "c-rule", section: "Layer 4: conditions and rules", title: "Answer it once, with a rule", kind: "do", target: { sel: "button", text: "Make a rule" },
      text: "Offline now asks a question in every use case on the Phone. Instead of answering each, make a **rule**. Under **Answer**, click **Make a rule…**, type `Offline, everything stays usable; changes are sent when the connection is back.` and click **Save rule**.",
      check: (ctx) => ctx.rules.length > 0,
      after: "A rule decides the same question everywhere it comes up, in this use case and in every one you add later." },
    { id: "q-rule", section: "Layer 4: conditions and rules", title: "Rule or extension?",
      text: "When is a rule better than an extension?",
      choices: ["When the answer is the same in every use case", "When the question is hard", "When Claude cannot draft it", "Never: rules are for tests only"], answer: 0,
      explain: "Write an extension when the use case needs its own steps. Write a rule when the answer is the same everywhere." },

    { id: "c-walk", section: "See what you built", title: "Walk it through", kind: "do", target: { sel: "[role=tab]", text: "Walkthrough" },
      text: "Open the **Walkthrough** tab of your use case (key `2`). Pick an entry under **Scenario** to see that path.",
      check: route("uc", "walkthrough"),
      after: "Without a preview page, each screen is a placeholder. In the full example (chapter 3), the Walkthrough plays each step on a drawing of the real screen." },
    { id: "q-count", section: "See what you built", title: "Read the model",
      text: "How many open questions does your model have now? (The rail shows it next to Coverage.)",
      choices: (ctx) => around(ctx.openCount()).choices, answer: (ctx) => around(ctx.openCount()).answer,
      explain: "Coverage is the list of what is still undecided. A model is never \"done\": it is as decided as you need it to be before you build." },
    { id: "ch2-done", section: "See what you built", title: "Chapter 2 done",
      text: `You built a todo app's first use case from nothing, and every concept of the model:
- **use case**: trigger, steps (action and response), outcome,
- **extension**: at, when, steps, how it ends,
- **layers**: screens and states, people and inputs, objects and transitions, conditions,
- **open questions**, and the four ways to answer them: write it, not applicable, elsewhere, ask Claude,
- **rules** for answers that are the same everywhere.

Chapter 3 jumps ahead: the same todo app after weeks of work, with 17 use cases, previews and drafts from Claude. You will learn the workflows on it.` },
  ],
};

// ---------------------------------------------------------------- chapter 3: the workflows

const ch3 = {
  id: "workflows", title: "The workflows", fixture: "todo", home: "#/inbox",
  summary: "On the full todo example: how Journeys thinks, deciding at scale with Coverage and rules, working with Claude through the Inbox, and History.",
  ready: (ctx) => ctx.ucs.length >= 15 && ctx.ucs.some((u) => u.id === "uc-tasks-01"),
  readyText: "This chapter uses the full todo example: the same app as yours, after weeks of work. Load it to go on. (Your chapter 2 model is replaced in the sandbox.)",
  readyButton: "Load the full todo example",
  steps: [
    { id: "w-intro", section: "The whole model", title: "The same app, weeks later",
      text: `This is **Todo** after weeks of work: 17 use cases in five areas, three people (Sam, Alex and Jo next door), screens with **preview pages**, objects, conditions and rules.

Your *Capture a task* is here as **uc-tasks-01**, with more detail: two triggers, beats that animate the preview, and checks for tests.` },
    { id: "w-loop", section: "The whole model", title: "How Journeys thinks",
      text: `Journeys treats building an app as a loop:
1. **Describe** what people do, as use cases. Start with a sketch.
2. **Add layers** where they matter. The model asks the questions.
3. **Decide** each question: an extension, a reason it does not apply, another use case, or a rule.
4. **Delegate** to Claude: it drafts, you review. Nothing enters the model until you accept it.
5. **Check** against the real app: previews, \`journeys check\`, \`journeys drift\` and exported tests.

The model is the plan. Coverage tells you how much of the plan is decided.` },
    { id: "w-capture", section: "The whole model", title: "Play Capture a task", kind: "do", target: { sel: "button", text: "Play" },
      text: "Open **Capture a task** (Go to anything: `capture`), then the **Walkthrough** tab, and click **Play**.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-tasks-01" && ctx.route.tab === "walkthrough",
      stay: true, success: "Watch the preview: each step plays on a drawing of the real screen.",
      after: "The Walkthrough is how you, and the people you show it to, check that a use case makes sense before anything is built." },
    { id: "q-most", section: "The whole model", title: "Read the model",
      text: "Open **Use cases**. Which use case has the most open questions?",
      choices: (ctx) => ctx.ucs.map((u) => [u, ctx.openOf(u.id).length]).sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id)).slice(0, 4).map(([u]) => u.title).sort(),
      answer: (ctx) => { const top = ctx.ucs.map((u) => [u, ctx.openOf(u.id).length]).sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id)); const list = top.slice(0, 4).map(([u]) => u.title).sort(); return list.indexOf(top[0][0].title); },
      explain: "The **Open** column of the Use cases table counts each use case's open questions. It tells you where the model is least decided." },

    { id: "w-coverage", section: "Decide at scale", title: "Coverage on a big model", kind: "do", target: { sel: "nav.ja-rail a", text: "Coverage" },
      text: "Open **Coverage**.",
      check: route("coverage"),
      after: `Four numbers sit at the top:
- **Extensions**: written so far.
- **Open**: questions still to decide.
- **Dismissed**: closed as not applicable, elsewhere, or by a rule.
- **Unpredicted**: extensions no question foresaw. They show what the model missed.

The search box starts with \`decision:open\`. **By use case** and **By question** change the grouping.` },
    { id: "w-na", section: "Decide at scale", title: "Decide one", kind: "do", target: { sel: "button", text: "Not applicable" },
      text: "Find **Archive a finished list**. On the row *already there: already archived*, click **Not applicable…**, type a reason (for example `Archive is hidden once the list is archived.`) and click **Save decision**.",
      check: (ctx) => { const u = ctx.ucs.find((x) => x.id === "uc-lists-02"); return u && isObj(u.decisions) && Object.keys(u.decisions).some((k) => /archived/.test(k)); },
      after: "The decision and its reason are now in `use-cases/uc-lists-02.json`. The Open count dropped by one." },
    { id: "w-rule", section: "Decide at scale", title: "One answer for many: a rule", kind: "do", target: { sel: "button", text: "By question" },
      text: `Click **By question**. The question *they change the task again* is open in many use cases.

Tick the box at the left of each of its rows, then click **Make a rule…**. Type \`Edits are saved as you type; the newest edit wins.\` and click **Save rule**.`,
      check: (ctx) => ctx.rules.length > ((ctx.start && Object.keys((ctx.start.project || {}).rules || {}).length) || 0),
      after: (ctx) => `One rule closed that question everywhere it was open. Open is now **${ctx.openCount()}**.` },
    { id: "w-write", section: "Decide at scale", title: "Exercise: write one yourself", kind: "exercise", target: { sel: "button", text: "Write it myself" },
      text: "Pick any open question that needs its own steps and click **Write it myself**. Write the extension and save it.",
      hint: ["**When** says what is different; the steps say what the person does then and what the app does back."],
      check: (ctx) => ctx.newHistory("edit").some((e) => /^\/extensions\//.test((e.op && e.op.path) || "")) },
    { id: "q-decide", section: "Decide at scale", title: "Pick the right answer",
      text: "*Sam's phone is offline* comes up in every use case, and the answer is always the same: changes wait on the phone. What do you do?",
      choices: ["Write the same extension in each use case", "Make a rule", "Mark each one Not applicable", "Leave them open"], answer: 1,
      explain: "Same answer everywhere: a rule. This example already has one, *r-offline*." },

    { id: "w-claude", section: "Work with Claude", title: "How Claude fits in",
      text: `In your own projects, Claude works through a **queue**:
1. You ask in the explorer (**Draft an extension**, **Ask Claude**, **New use case**). A *request* is saved in \`.journeys/requests/\`.
2. A Claude Code session running \`/journeys:work\` takes it.
3. Claude answers with a **draft**, a **reply**, or a **question** for you.
4. You review the draft in the Inbox. **Blue dashes always mean Claude.**

Here the same queue is worked by the scripted Claude. The header says *Claude listening*, and *Claude working on 1* while it thinks.` },
    { id: "w-inbox", section: "Work with Claude", title: "What waits for you", kind: "do", target: { sel: "nav.ja-rail a", text: "Inbox" },
      text: "Open the **Inbox**. The buttons at the top filter it by kind: **Drafts**, **Requests**, **Replies**, **Branches** and more.",
      check: route("inbox"),
      after: "The example came with requests already sent. Claude has answered one with a new draft while you were reading, asked a question about another, and replied in words to a third." },
    { id: "w-reply", section: "Work with Claude", title: "Read Claude's reply", kind: "do", target: { sel: "button", text: "Mark read" },
      text: "Find Claude's reply to *Why does Copy a list for the next trip have no open questions?* Read it, then mark it read.",
      check: (ctx) => !(ctx.data.requests || []).some((r) => r.id === "rq-20261210-0003"),
      hint: ["Click **Replies** at the top of the Inbox to see only replies."],
      after: "A reply you have read moves to History." },
    { id: "w-answer", section: "Work with Claude", title: "Answer Claude's question", kind: "do", target: { sel: "button", text: "Answer" },
      text: "Claude asks which wins when Sam unticks a task while Alex, offline, has it ticked. Click **Answer…**, write what you think, and click **Send answer**.",
      check: (ctx) => (ctx.data.requests || []).some((r) => r.id === "rq-20261210-0002" && (r.answers || []).length),
      hint: ["Click **Requests** or **Replies** at the top of the Inbox to find it."],
      after: "The request went back into the queue with your answer. Watch the header: Claude takes it, and a draft that uses your answer arrives in a few seconds." },
    { id: "w-wait", section: "Work with Claude", title: "Claude drafts", kind: "do",
      text: "Wait for the draft *Sam unticks the task while Alex, offline, still has it ticked*. It appears under **Drafts**.",
      check: (ctx) => (ctx.data.drafts || []).some((d) => d.id === "d-tut-20261210-0002") || ctx.newHistory("accept").length > 0,
      waiting: "Claude is thinking. The header says Claude working on 1…", success: "The draft arrived." },
    { id: "w-accept-group", section: "Work with Claude", title: "Accept one group", kind: "do", target: { sel: "button", text: /^Accept$/, near: "Extension deleted-first" },
      text: `Find the draft *Sam deletes a task Alex was asked to do*. A draft has one or more **groups**; each group is one independent change.

Click **Accept** on the group *Extension deleted-first*. A box shows what it writes and how the counts change. Click **Accept** in the box.`,
      check: (ctx) => ctx.newHistory("accept").length > 0,
      after: "The group is marked *Accepted*; the other groups stay a draft. **Accept all…** takes every group that is left. **Revise** sends the draft back to Claude." },
    { id: "w-reject", section: "Work with Claude", title: "Reject with a reason", kind: "do", target: { sel: "button", text: /^Reject$/, near: "Saving with nothing typed" },
      text: "Find the draft *Saving with nothing typed*. Click **Reject**, type a reason (Claude reads it when it drafts again) and click **Reject** below the field.",
      check: (ctx) => ctx.newHistory("reject").length > 0,
      after: "The draft left the Inbox, and its question is open again under **Branches**. History keeps the draft and your reason." },
    { id: "w-review-yours", section: "Work with Claude", title: "Exercise: review the draft from your answer", kind: "exercise",
      text: "Open the draft Claude wrote from your answer. Check that it says what you meant, then accept it, or reject it with a reason.",
      hint: ["It is under **Drafts**: *Sam unticks the task while Alex, offline, still has it ticked*. Its group says *Extension untick-offline*."],
      check: (ctx) => ctx.newHistory().some((e) => (e.type === "accept" || e.type === "reject") && JSON.stringify(e.draft || "").includes("d-tut-20261210-0002")) },
    { id: "q-stale", section: "Work with Claude", title: "A stale draft",
      text: "The draft *Say where Alex is when ticking…* is marked **Stale**. What does that mean?",
      choices: ["Claude is still working on it", "Something it changes was edited after Claude wrote it, so a group no longer applies", "It is older than a week", "It failed the tests"], answer: 1,
      explain: "A draft records what it expects to find. When the model changed since, the group cannot apply safely. Accept the groups still *Ready*, or **Re-draft** to send it back to Claude." },
    { id: "w-ask-draft", section: "Work with Claude", title: "Ask for a draft", kind: "do", target: { sel: "button", text: "Draft an extension" },
      text: "Open **Coverage**, pick any open question, and click **Draft an extension**. The request goes to the queue; the scripted Claude answers in a few seconds.",
      check: (ctx) => (ctx.data.drafts || []).some((d) => /^d-tut-/.test(d.id) && d.id !== "d-tut-20261210-0001" && d.id !== "d-tut-20261210-0002"),
      waiting: "Waiting for your request, then for Claude's draft…", success: "Claude's draft is in the Inbox.",
      after: "The row you asked from does not change: the Inbox is where you see what is asked and what came back." },
    { id: "w-review", section: "Work with Claude", title: "Exercise: review it", kind: "exercise",
      text: (ctx) => `Review that draft in the Inbox${askedDraft(ctx) ? `, *${askedDraft(ctx).summary}*` : ""}: accept it, or reject it with a reason.`,
      hint: ["Click **Drafts** at the top of the Inbox to see only drafts. **Review on the map** shows where it would go in the use case."],
      check: (ctx) => ctx.newHistory().some((e) => (e.type === "accept" || e.type === "reject") && /d-tut-(?!20261210-000[12])/.test(JSON.stringify(e.draft || ""))) },
    { id: "w-new-uc", section: "Work with Claude", title: "Ask Claude for a whole use case", kind: "do", target: { sel: "button", text: "New use case" },
      text: "Open **Use cases** and click **New use case**. Under *Or ask Claude*, type `Clear the ticked tasks from a list` and click **Ask Claude to draft it**. When the draft arrives in the Inbox, accept it.",
      check: (ctx) => ctx.ucs.some((u) => u.origin === "claude"),
      hint: ["The draft's group is called *Use case uc-…*. Accepting it creates the use case file."],
      after: "Claude drafted a sketch. From here it is your use case: add layers, and the model starts asking about it." },

    { id: "w-history", section: "History and undo", title: "Undo an accepted draft", kind: "do", target: { sel: "nav.ja-rail a", text: "History" },
      text: "Open **History**. Find an *Accepted draft* entry and click its **Undo**.",
      check: (ctx) => ctx.newHistory("undo").length > 0,
      after: "Accepting a draft is one entry, and one Undo takes it all back. `journeys history` prints the same list in a terminal." },
    { id: "q-git", section: "History and undo", title: "Who commits?",
      text: "Does Journeys commit your changes to git?",
      choices: ["Yes, after every edit", "Yes, when you accept a draft", "No: it writes the files, and you commit them when you choose", "Only Claude commits"], answer: 2,
      explain: "Journeys writes `.journeys/` and keeps its own History. Git is yours: commit the model next to the code." },

    { id: "q-final-1", section: "Final check", title: "The core idea",
      text: "Where do Journeys' open questions come from?",
      choices: ["Claude reads your code", "The layers you add: screens, inputs, objects, conditions", "A fixed checklist", "Your users"], answer: 1,
      explain: "The model derives them from what you described. Add a layer and it asks more; answer them and Coverage shrinks." },
    { id: "q-final-2", section: "Final check", title: "Claude's place",
      text: "Claude drafted an extension. When does it change the model?",
      choices: ["At once", "When the Claude session ends", "Only when you accept it (a group at a time, or all)", "When the tests pass"], answer: 2,
      explain: "Claude proposes; you decide. A draft waits in the Inbox until you accept or reject it." },
    { id: "q-final-3", section: "Final check", title: "Start your own",
      text: "You want to model your own product. What do you run first?",
      choices: ["`journeys init`, then `journeys serve`", "`journeys tutorial --fresh`", "`journeys build`", "`journeys drift`"], answer: 0,
      explain: "`init` makes `.journeys/` in your project, and `serve` opens the explorer on the start page you saw in chapter 1. With Claude Code, `/journeys:interview` builds the first model from a conversation." },
    { id: "the-end", section: "Final check", title: "You are done",
      text: `You have used the whole loop: **describe**, **add layers**, **decide**, **delegate** and **review**.

Next steps:
- In your own project: \`journeys init\`, then \`journeys serve\`.
- With Claude Code: install the plugin, run \`/journeys:interview\` to start a model from a conversation, and \`/journeys:work\` so Claude answers requests from the explorer.
- Read \`docs/tutorial.md\` part 6 for previews, checks and exported tests.

The sandbox stays as you left it. \`journeys tutorial --fresh\` starts over.` },
  ],
};

export const CHAPTERS = [ch1, ch2, ch3];
