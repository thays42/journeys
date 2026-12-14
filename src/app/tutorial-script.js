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
  ready: (ctx) => ctx.ucs.length === 0,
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
- Each step tells you exactly what to do. A **blue outline** points at it.
- Only the controls the step needs work. The rest are dimmed until you press **Next**.
- **Next** unlocks when the step is done. Nothing moves on by itself.
- **Do this step for me** does the step for you. **Reset this step** puts things back as they were when the step started.
- **Check yourself** steps are short quizzes. **Exercises** give you less help.
- **Back** and the chapter menu (click the chapter title) let you move around. **Hide** closes this panel and turns every control back on.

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

Above it are two more tabs: **Walkthrough** plays the steps on the product's screens, and **Map** draws the steps with their extensions and open questions. The keys \`1\`, \`2\` and \`3\` switch tabs. You will use all three later.` },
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

The words next to a name are counts, such as *2 open* next to Coverage, or how many screens there are next to Screens.` },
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
  id: "concepts", title: "The concepts", fixture: "concepts", home: "#/use-cases",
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
      text: "In the **Use cases** table, click **Capture a task**.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.tab === "definition" },
    { id: "c-resp1", section: "A use case, closely", title: "Write a response", kind: "do", target: { sel: "button[aria-label='Edit step 1 response']" },
      text: "Under step 1, click the pencil next to *No response written*. Type `The add sheet slides up with the keyboard.` and press Enter.",
      check: (ctx) => mine(ctx) && String((mainSteps(mine(ctx))[0] || {}).response || "").trim() },
    { id: "c-resp2", section: "A use case, closely", title: "Exercise: the second response", kind: "exercise", target: { sel: "button[aria-label='Edit step 2 response']" },
      text: `Now write the response of step 2: what does the app do when Sam taps Save?

Click the pencil under step 2, type \`The sheet closes and the task is at the top of Today.\` (or your own words) and press **Enter**.`,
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
      after: "It is listed as **1a**: the first extension at step 1." },
    { id: "c-ext2", section: "Extensions", title: "Exercise: an extension that ends", kind: "exercise", target: { sel: "button", text: "Add extension" },
      text: `Sam added a task by mistake. Write that extension. Click **Add extension** and fill in:
- **At step:** *2 Tap Save.*
- **When:** \`Sam added it by mistake.\`
- **Steps:** \`Swipe the task left and tap Delete.\`
- **How it ends:** *Ends: the goal is still reached* (nothing is added twice, nothing is lost)

Then click **Save extension**.`,
      hint: ["You can write your own **When** and **Steps**. What counts is **at step 2** and the ending *the goal is still reached*."],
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
      text: `Now say which screen each step happens on.
1. Click **Use cases** in the rail, then **Capture a task**.
2. To the right of step 1 is a row of small buttons. Click the **details** button (the sliders icon, *Details of step 1*). A panel opens under the step.
3. Under **Screen**, choose **Today**. Click **Done**.
4. Do the same for step 2, with the screen **Quick add**.`,
      check: (ctx) => { const st = mainSteps(mine(ctx)); return st.length >= 2 && st[0].screen && st[1].screen; },
      after: "The use case now has the **Screens** layer. Look at the rail: **Coverage** has a number next to it now. The model has started to ask." },
    { id: "c-see-q", section: "Layer 1: screens", title: "See what the model asks", kind: "do", target: { sel: "nav.ja-rail a", text: "Coverage" },
      text: `An **open question** is something your model makes possible but does not answer yet. Journeys finds them for you. The rail counts them next to **Coverage**, and the **Inbox** lists the new ones.

Click **Coverage** in the rail. You will see one row: *Today can show No tasks yet, and no step shows it yet. What does the person see and do then?*`,
      check: route("coverage"),
      after: `Here is why it appeared:
- You gave the screen **Today** a second state, *No tasks yet*: the list can be empty.
- Step 1 now happens on Today.
- But no step says what Sam sees or does when Today is empty.

So the model asks. The row's buttons are the ways to answer it; you will use them in a moment.` },
    { id: "q-why-screen", section: "Layer 1: screens", title: "Why a question appeared",
      text: (ctx) => `The model asks what Sam sees when **Today** shows *No tasks yet*. Why does it ask?`,
      choices: ["Every new screen gets one question", "Today can show *No tasks yet*, and no step shows it, so the model asks what happens then", "The screen has no preview page yet", "Claude added it"], answer: 1,
      explain: "Step 1 happens on Today, which can also be *No tasks yet*. Nothing says what Sam sees then. That is an **open question**: something the model asks that nothing answers yet. Next you answer it." },
    { id: "c-screen-ext", section: "Layer 1: screens", title: "Exercise: answer it", kind: "exercise", target: { sel: "button", text: "Add extension" },
      text: `Answer the question with an extension. Click **Add extension** and fill in:
- **At step:** *1 Tap + and type the task.*
- **When:** \`There are no tasks yet.\`
- **Steps:** \`Look at the empty list and tap +.\`
- **How it ends:** *Goes on with the next step*

Click **Save extension**. Then put its step on the empty screen:
1. Hover the new extension's step (**1b.1**) and click its details control (*Details of step 1b.1*).
2. Under **Screen**, choose *Today*.
3. Click **More details**, and under **Screen state** choose *No tasks yet*.
4. Click **Done**.`,
      hint: ["The question closes when an extension's step shows Today in the state *No tasks yet*."],
      check: (ctx) => !screenOpen(ctx) && extsOf(mine(ctx)).some((e) => (e.steps || []).some((s) => s.screenState)),
      after: "The question is closed: the model sees an extension that shows the state." },

    { id: "c-people", section: "Layer 2: people and inputs", title: "Who acts, and what they type", kind: "do", target: { sel: "button[aria-label='Details of step 1']" },
      text: "Open the details of **step 1**. In **Who acts**, choose *Sam*. In **Enters**, type `title` and press Enter. Click **Done**.",
      check: (ctx) => { const s = mainSteps(mine(ctx))[0] || {}; return s.actor && (s.inputs || []).length > 0; },
      after: "The model now asks: *Sam enters the title. What if it is empty, too long, or not valid?* Every input gets that question." },
    { id: "c-coverage", section: "Layer 2: people and inputs", title: "Open Coverage", kind: "do", target: { sel: "nav.ja-rail a", text: "Coverage" },
      text: "Click **Coverage** in the rail. It lists every open question, with the buttons that answer it.",
      check: route("coverage"),
      after: `Each row has four ways to answer:
- **Write it myself**: write the extension here.
- **Not applicable…**: say why it cannot happen. A reason is required.
- **Elsewhere…**: another use case answers it.
- **Draft an extension**: ask Claude.` },
    { id: "c-na", section: "Layer 2: people and inputs", title: "Exercise: close the input question", kind: "exercise", target: { sel: "button", text: "Write it myself" },
      text: `Close the question *…Sam enters the title. What if it is empty, too long, or not valid?* On its row, click **Write it myself** and fill in:
- **When:** \`Nothing is typed.\`
- **Steps:** \`Tap Save with the field empty.\`

Leave **How it ends** as it is and click **Save extension**.`,
      hint: ["**Not applicable…** with a reason would close it too. Use it when the case truly cannot happen."],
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
      text: "Open the **Map** tab (key `3`) and look at the red dashed boxes. What do the new questions ask about?",
      choices: ["How the task looks on screen", "What else can happen to the task, during or after the use case: here, it is ticked done afterwards", "Which database stores the task", "How fast the task is saved"], answer: 1,
      explain: "From the object's states and transitions, the model asks what else can happen to it during and after the use case. These are the questions people forget." },
    { id: "c-map", section: "Layer 3: objects", title: "Exercise: decide one on the Map", kind: "exercise", target: { sel: "button", text: "Not applicable" },
      text: `Decide one open question on the Map:
1. Click the **Map** tab (key \`3\`). Each red dashed box is an open question.
2. On the first one, click **Not applicable…**.
3. Type \`Ticking a task is its own use case.\` and click **Save decision**.`,
      hint: ["**Write it myself** on an open question works too: any decision closes it."],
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

    { id: "c-walk", section: "See what you built", title: "Walk it through", kind: "do", target: { sel: "a.ja-tab", text: "Walkthrough" },
      text: "Open your use case, **Capture a task** (from **Use cases**, or with Go to anything). Then click its **Walkthrough** tab (key `2`).",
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
      explain: "The **Open questions** column of the Use cases table counts each use case's open questions. It tells you where the model is least decided." },

    { id: "b-inbox", section: "Read before you decide", title: "Questions arrive in the Inbox", kind: "do",
      target: { sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ },
      text: `Before you decide anything in a model this big, read what it asks.

Click **Inbox** in the rail, then the **Questions** filter at the top.`,
      check: (ctx) => ctx.route.lens === "inbox" && Boolean(ctx.findTarget({ sel: "[aria-label='Filter the Inbox'] button[aria-pressed=true]", text: /^Questions/ })),
      stay: true,
      after: `Each open question is a card:
- **The sentence** says the situation: which step, what is true, what can change, and what the model wants to know.
- **Where** names the use case, step, screen and person.
- **Why it asks** links to the one fact that made the question, such as an object's change of state.
- **Show on the Map** and **Details** are one click away when you want more.` },
    { id: "b-uc", section: "Read before you decide", title: "Read one use case first", kind: "do", target: "button.ja-goto",
      text: "Open **Archive a finished list** (Go to anything: \`archive\`). Read its Definition.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-lists-02",
      after: `It is short:
- **Who:** Sam. **Trigger:** the trip is over and the packing list is done.
- **One step:** Sam opens the list and taps Archive. The list goes from **shared** to **archived** for both Sam and Alex.
- **Outcome:** the list is out of the way but can still be found.` },
    { id: "b-object", section: "Read before you decide", title: "The object behind the questions", kind: "do", target: { sel: "nav.ja-rail a", text: "Objects" },
      text: "Click **Objects** in the rail, then **List**. Look at its states and the changes between them.",
      check: (ctx) => ctx.route.lens === "object" && ctx.route.id === "list",
      after: `A list can be **private**, **shared**, **archived** or **deleted**. Most changes are made by a person. One is not: **archived → deleted** is made by a **timer**, so archived lists go away after a while without anyone tapping anything.

That timer is why *Archive a finished list* gets a question nobody wrote.` },
    { id: "b-kinds", section: "Read before you decide", title: "Two new kinds of question",
      text: `Chapter 2 showed questions about an input and a screen state. A big model adds two kinds about objects:
- **While held:** after a step, an object is in some state, and something other than this person (a timer, an outside system, someone else) can change it while the use case is still going. *After step 1 (Open the finished list, tap Archive), the list is archived. While this use case goes on, a timer can move it to deleted. What happens then?*
- **Afterwards:** when the use case ends, someone can later change the object again. *When this use case ends, the task is done. Later, someone can change it to open. Does this use case need to say what happens then?*

You answer both the same way as before: an extension, Not applicable with a reason, Elsewhere, or a rule.` },
    { id: "b-map", section: "Read before you decide", title: "Find it on the Map", kind: "do", target: { sel: "a.ja-tab", text: "Map" },
      text: "Open **Archive a finished list** again and click its **Map** tab. Find the red dashed box that starts *After step 1*.",
      check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-lists-02" && ctx.route.tab === "map",
      after: "The box sits next to step 1, where the question is asked. Its title is the same sentence as the card in the Inbox." },
    { id: "q-held", section: "Read before you decide", title: "What does it ask?",
      text: "The question says: *the list is archived… a timer can move it to deleted. What happens then?* What is it really asking?",
      choices: ["Whether Sam may delete the list", "What Sam and Alex see if the timer deletes the list while they still use it", "Whether archived lists should be kept forever", "How long the timer waits"], answer: 1,
      explain: "It asks about the timing clash: the use case is still going when the timer acts. If the timer only runs long after, you can mark it **Not applicable** and say so. If it can clash, you write an extension that says what they see." },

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
      text: "Find **Archive a finished list**. On the row *…What if it is already archived?*, click **Not applicable…**, type a reason (for example `Archive is hidden once the list is archived.`) and click **Save decision**.",
      check: (ctx) => { const u = ctx.ucs.find((x) => x.id === "uc-lists-02"); return u && isObj(u.decisions) && Object.keys(u.decisions).some((k) => /archived/.test(k)); },
      after: "The decision and its reason are now in `use-cases/uc-lists-02.json`. The Open count dropped by one." },
    { id: "w-rule", section: "Decide at scale", title: "One answer for many: a rule", kind: "do", target: { sel: "button", text: "By question" },
      text: `Click **By question**. The question *they change the task again* is open in many use cases.

Tick the box at the left of each of its rows, then click **Make a rule…**. Type \`Edits are saved as you type; the newest edit wins.\` and click **Save rule**.`,
      check: (ctx) => ctx.rules.length > ((ctx.start && Object.keys((ctx.start.project || {}).rules || {}).length) || 0),
      after: (ctx) => `One rule closed that question everywhere it was open. Open is now **${ctx.openCount()}**.` },
    { id: "w-write", section: "Decide at scale", title: "Exercise: write one yourself", kind: "exercise", target: { sel: "button", text: "Write it myself" },
      text: `Write an extension for an open question yourself:
1. Click **By use case**.
2. On the first row with **Write it myself**, click it. **When** is filled in from the question.
3. Under **Steps**, type \`Show a message and let Sam try again.\` (or your own steps).
4. Click **Save extension**.`,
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
      text: "Open the **Inbox**. The buttons at the top filter it by kind: **Drafts**, **Requests**, **Replies**, **Questions** and more.",
      check: route("inbox"),
      after: "The example came with requests already sent. Claude has answered one with a new draft while you were reading, asked a question about another, and replied in words to a third." },
    { id: "w-reply", section: "Work with Claude", title: "Read Claude's reply", kind: "do", target: { sel: "button", text: "Mark read" },
      text: "Find Claude's reply to *Why does Copy a list for the next trip have no open questions?* Read it, then mark it read.",
      check: (ctx) => !(ctx.data.requests || []).some((r) => r.id === "rq-20261210-0003"),
      hint: ["Click **Replies** at the top of the Inbox to see only replies."],
      after: "A reply you have read moves to History." },
    { id: "w-answer", section: "Work with Claude", title: "Answer Claude's question", kind: "do", target: { sel: "button", text: "Answer" },
      text: "Claude asks which wins when Sam unticks a task while Alex, offline, has it ticked. On that request, click **Answer…**, type `Alex's tick wins: Alex has the eggs in the basket.` (or what you think), and click **Send answer**.",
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
      text: "Find the draft *Saving with nothing typed*. Click **Reject**, type a reason such as `Add task should say why it is off.` (Claude reads it when it drafts again) and click **Reject** below the field.",
      check: (ctx) => ctx.newHistory("reject").length > 0,
      after: "The draft left the Inbox, and its question is open again under **Questions**. History keeps the draft and your reason." },
    { id: "w-review-yours", section: "Work with Claude", title: "Exercise: review the draft from your answer", kind: "exercise",
      text: "Find the draft Claude wrote from your answer, *Sam unticks the task while Alex, offline, still has it ticked*. Read it. Then click **Accept…** on it, and **Accept** in the box. (Or **Reject** it with a reason, if it is not what you meant.)",
      hint: ["It is under **Drafts**: *Sam unticks the task while Alex, offline, still has it ticked*. Its group says *Extension untick-offline*."],
      check: (ctx) => ctx.newHistory().some((e) => (e.type === "accept" || e.type === "reject") && JSON.stringify(e.draft || "").includes("d-tut-20261210-0002")) },
    { id: "q-stale", section: "Work with Claude", title: "A stale draft",
      text: "The draft *Say where Alex is when ticking…* is marked **Stale**. What does that mean?",
      choices: ["Claude is still working on it", "Something it changes was edited after Claude wrote it, so a group no longer applies", "It is older than a week", "It failed the tests"], answer: 1,
      explain: "A draft records what it expects to find. When the model changed since, the group cannot apply safely. Accept the groups still *Ready*, or **Re-draft** to send it back to Claude." },
    { id: "w-ask-draft", section: "Work with Claude", title: "Ask for a draft", kind: "do", target: { sel: "button", text: "Draft an extension" },
      text: "Open **Coverage**. On the first open question, click **Draft an extension**. The request goes to the queue; the scripted Claude answers in a few seconds.",
      check: (ctx) => (ctx.data.drafts || []).some((d) => /^d-tut-/.test(d.id) && d.id !== "d-tut-20261210-0001" && d.id !== "d-tut-20261210-0002"),
      waiting: "Waiting for your request, then for Claude's draft…", success: "Claude's draft is in the Inbox.",
      after: "The row you asked from does not change: the Inbox is where you see what is asked and what came back." },
    { id: "w-review", section: "Work with Claude", title: "Exercise: review it", kind: "exercise",
      text: (ctx) => `Open the **Inbox** and find that draft${askedDraft(ctx) ? `, *${askedDraft(ctx).summary}*` : ""}. Click **Accept…** on it, and **Accept** in the box. (Or **Reject** it with a reason.)`,
      hint: ["Click **Drafts** at the top of the Inbox to see only drafts. **Review on the map** shows where it would go in the use case."],
      check: (ctx) => ctx.newHistory().some((e) => (e.type === "accept" || e.type === "reject") && /d-tut-(?!20261210-000[12])/.test(JSON.stringify(e.draft || ""))) },
    { id: "w-new-uc", section: "Work with Claude", title: "Ask Claude for a whole use case", kind: "do", target: { sel: "button", text: "New use case" },
      text: "Open **Use cases** and click **New use case**. Under *Or ask Claude*, type `Clear the ticked tasks from a list` and click **Ask Claude to draft it**. When the draft arrives in the Inbox, accept it.",
      check: (ctx) => ctx.ucs.some((u) => u.origin === "claude"),
      hint: ["The draft's group is called *Use case uc-…*. Accepting it creates the use case file."],
      after: "Claude drafted a sketch. From here it is your use case: add layers, and the model starts asking about it." },

    { id: "w-history", section: "History and undo", title: "Undo an accepted draft", kind: "do", target: { sel: "nav.ja-rail a", text: "History" },
      text: "Open **History**. Find the newest *Accepted draft* entry and click its **Undo**.",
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


// ---------------------------------------------------------------- what each step allows, and how the coach does it

// While a step is open, only the controls in its allow list work (src/app/tutorial-actions.js, the lock); keys names
// the shortcut keys it lets through. doIt(api) does the step the way a learner would, for "Do this step for me".
const norm = (s) => String(s || "").trim().replace(/[‘’]/g, "'").replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
const same = (a, b) => norm(a) === norm(b);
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
const ext1 = { at: "1 ", when: "The task belongs on another list.", steps: "Tap the list pill and pick Groceries.", end: "Goes on with the next step" };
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
  trigger: { allow: PEN("Edit trigger"), check: (ctx) => mine(ctx) && same(ctx.triggerText(mine(ctx).trigger), T.trigger),
    waiting: "Type the trigger exactly as shown and press Enter.", doIt: (api) => api.pen("Edit trigger", T.trigger) },
  outcome: { allow: PEN("Edit outcome"), check: (ctx) => mine(ctx) && same(mine(ctx).outcome, T.outcome), doIt: (api) => api.pen("Edit outcome", T.outcome) },
  inbox: { allow: [RAIL("Inbox")], doIt: (api) => api.click(RAIL("Inbox")) },
  "use-cases": { allow: [RAIL("Use cases")], doIt: (api) => api.click(RAIL("Use cases")) },
  history: { allow: [RAIL("History")], doIt: (api) => api.click(RAIL("History")) },
  undo: { allow: [{ sel: "li.ja-hist-row:first-child button", text: /^Undo$/ }], target: { sel: "li.ja-hist-row:first-child button", text: /^Undo$/ },
    doIt: (api) => api.click({ sel: "li.ja-hist-row:first-child button", text: /^Undo$/ }) },
  goto: { allow: GOTO, keys: ["k"], doIt: (api) => goto(api, "capture") },
  "outcome-again": { allow: PEN("Edit outcome"), check: (ctx) => mine(ctx) && same(mine(ctx).outcome, T.outcome), doIt: (api) => api.pen("Edit outcome", T.outcome) },

  // chapter 2
  "c-open": { allow: TO_UC("Capture a task"), keys: ["k"], target: LINK("Capture a task"), doIt: (api) => api.click(LINK("Capture a task")) },
  "c-resp1": { allow: PEN("Edit step 1 response"), check: (ctx) => same((mainSteps(mine(ctx))[0] || {}).response, T.resp1),
    waiting: "Type the response exactly as shown and press Enter.", doIt: (api) => api.pen("Edit step 1 response", T.resp1) },
  "c-resp2": { allow: PEN("Edit step 2 response"), doIt: (api) => api.pen("Edit step 2 response", T.resp2) },
  "c-ext1": { allow: EXT, check: (ctx) => hasExt(mine(ctx), ext1),
    waiting: "Fill in the form exactly as shown and click Save extension.", doIt: (api) => writeExt(api, ext1) },
  "c-ext2": { allow: EXT, doIt: (api) => writeExt(api, ext2) },
  "c-surface": { allow: [RAIL("Screens"), "section[aria-labelledby='ja-surfaces-h']"],
    check: (ctx) => Object.values(ctx.surfaces || {}).some((v) => same((v && v.label) || "", "Phone")),
    doIt: async (api) => {
      await api.click(RAIL("Screens"));
      if (!document.querySelector("input[aria-label='New surface']")) await api.click(BTN("+ Surface"));
      await api.fill("input[aria-label='New surface']", "Phone");
      await api.click(BTN("Add surface"));
    } },
  "c-screens": { allow: [BTN("+ Screen"), "[role=group][aria-label='New screen']"],
    check: (ctx) => ["Today", "Quick add"].every((n) => Object.entries(ctx.screens).some(([k, v]) => same((v && v.label) || k, n) && v && v.surface)),
    waiting: "Add Today and Quick add, both on the surface Phone.",
    doIt: async (api) => {
      for (const n of ["Today", "Quick add"]) {
        if (!document.querySelector("input[aria-label='New screen']")) await api.click(BTN("+ Screen"));
        await api.fill("input[aria-label='New screen']", n);
        await api.select("[role=group][aria-label='New screen'] select", "Phone");
        await api.click(BTN("Add screen")); await api.sleep(400);
      }
    } },
  "c-states": { allow: [LINK("Today"), "input[aria-label='New state']", BTN("Add state")],
    check: (ctx) => { const sc = screenOf(ctx, /^today$/i); return sc && Object.values((sc[1] && sc[1].states) || {}).some((v) => same(v && v.label, "No tasks yet")); },
    doIt: async (api) => {
      if (api.ctx().route.lens !== "screen") await api.click(LINK("Today"));
      await api.fill("input[aria-label='New state']", "No tasks yet");
      await api.click(BTN("Add state"));
    } },
  "c-place": { allow: [...TO_UC("Capture a task"), ...DETAILS(1), ...DETAILS(2)], keys: ["k"],
    check: (ctx) => { const st = mainSteps(mine(ctx)); const t = screenOf(ctx, /^today$/i), q = screenOf(ctx, /quick/i); return st.length >= 2 && t && q && st[0].screen === t[0] && st[1].screen === q[0]; },
    waiting: "Put step 1 on Today and step 2 on Quick add.",
    doIt: async (api) => {
      await openMine(api);
      await details(api, 1, (g) => api.select(`${g} select[aria-label^='Screen of step']`, "Today"));
      await details(api, 2, (g) => api.select(`${g} select[aria-label^='Screen of step']`, "Quick add"));
    } },
  "c-screen-ext": { allow: [...TO_UC("Capture a task"), ...EXT, ...ANY_DETAILS], keys: ["k"],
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
  "c-na": { allow: [COV(/enters the title/)],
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
  "q-object": { allow: [TAB("Map")], keys: ["3"] },
  "c-map": { allow: [TAB("Map"), ".ja-lane-open"], keys: ["3"],
    doIt: async (api) => {
      await api.click(TAB("Map")); await api.sleep(300);
      await api.click({ sel: ".ja-lane-open button", text: "Not applicable" });
      await api.fill("input[placeholder='Why it does not apply']", "Ticking a task is its own use case.");
      await api.click(BTN("Save decision"));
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
  "w-capture": { allow: [...GOTO, TAB("Walkthrough"), BTN(/^(Play|Pause)/)], keys: ["k", "2", " "],
    // Done once it has played: the Pause button shows while it plays.
    check: (ctx) => ctx.route.lens === "uc" && ctx.route.id === "uc-tasks-01" && ctx.route.tab === "walkthrough"
      && (played.on = played.on || Boolean(ctx.findTarget(BTN(/^Pause/)))),
    doIt: async (api) => {
      if (api.ctx().route.id !== "uc-tasks-01") await goto(api, "capture");
      await api.click(TAB("Walkthrough")); await api.sleep(300);
      await api.click(BTN(/^Play/));
    } },
  "q-most": { allow: [RAIL("Use cases")] },
  "b-inbox": { allow: [RAIL("Inbox"), FILTER],
    doIt: async (api) => { await api.click(RAIL("Inbox")); await api.sleep(300); await api.click({ sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ }); } },
  "b-uc": { allow: [...GOTO], doIt: (api) => goto(api, "archive") },
  "b-object": { allow: [RAIL("Objects"), { sel: "a", text: /^List$/ }],
    doIt: async (api) => { await api.click(RAIL("Objects")); await api.sleep(300); await api.go("#/object/list"); } },
  "b-map": { allow: [...GOTO, TAB("Map")],
    doIt: async (api) => { if (api.ctx().route.id !== "uc-lists-02") { await goto(api, "archive"); await api.sleep(400); } await api.click(TAB("Map")); } },
  "w-coverage": { allow: [RAIL("Coverage")], doIt: (api) => api.click(RAIL("Coverage")) },
  "w-na": { allow: [COV(/What if it is already archived/)], target: COV(/What if it is already archived/),
    doIt: async (api) => {
      (await api.inRow("li.ja-cov-row", /What if it is already archived/, "Not applicable")).click(); await api.sleep(300);
      const row = api.rowOf("li.ja-cov-row", /What if it is already archived/);
      await api.fill(row.querySelector("input[placeholder='Why it does not apply']"), "Archive is hidden once the list is archived.");
      await api.click([...row.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save decision"));
    } },
  "w-rule": { allow: [BTN("By question"), "input[aria-label^='Select edit:task in']", "section[aria-label='Selection']"],
    doIt: async (api) => {
      await api.click(BTN("By question")); await api.sleep(400);
      for (const c of document.querySelectorAll("input[aria-label^='Select edit:task in']")) if (!c.checked) { c.click(); await api.sleep(60); }
      await api.click({ sel: "section[aria-label='Selection'] button", text: "Make a rule" });
      await api.fill("#ja-rule-text", T.editRule); await api.click(BTN("Save rule"));
    } },
  "w-write": { allow: [BTN("By use case"), BTN("By question"), "li.ja-cov-row"],
    doIt: async (api) => {
      await api.click(BTN("By use case")); await api.sleep(300);
      await api.click(BTN("Write it myself")); await api.sleep(300);
      await writeExt(api, { steps: "Show a message and let Sam try again." }, false);
    } },
  "w-inbox": { allow: [RAIL("Inbox")], doIt: (api) => api.click(RAIL("Inbox")) },
  "w-reply": { allow: [FILTER, ROW(/It is a sketch: steps and one extension/)],
    doIt: async (api) => (await api.inRow("li.ja-inbox-row", /It is a sketch: steps and one extension/, "Mark read")).click() },
  "w-answer": { allow: [FILTER, ROW(/which wins/)],
    doIt: async (api) => {
      if (!document.querySelector("[aria-label='Your answer']")) (await api.inRow("li.ja-inbox-row", /which wins/, "Answer")).click();
      await api.fill("[aria-label='Your answer']", "Alex's tick wins: Alex has the eggs in the basket.");
      await api.click(BTN("Send answer"));
    } },
  "w-wait": { allow: [FILTER] },
  "w-accept-group": { allow: [FILTER, ROW(/Sam deletes a task Alex was asked to do/)],
    doIt: async (api) => {
      await api.click({ sel: "button", text: /^Accept$/, near: "Extension deleted-first" }); await api.sleep(350);
      await api.click({ sel: "button", text: /^Accept$/, near: "Extension deleted-first" }); await api.sleep(400);
    } },
  "w-reject": { allow: [FILTER, ROW(/Saving with nothing typed/)],
    doIt: async (api) => {
      (await api.inRow("li.ja-inbox-row", /Saving with nothing typed/, /^Reject$/)).click(); await api.sleep(300);
      await api.fill("#ja-reject-why", "Add task should say why it is off.");
      await api.click({ sel: "[role=group][aria-label='Reject this draft'] button", text: /^Reject$/ });
    } },
  "w-review-yours": { allow: [FILTER, ROW(/Sam unticks the task while Alex/)], doIt: (api) => acceptIn(api, /Sam unticks the task while Alex/) },
  "w-ask-draft": { allow: [RAIL("Coverage"), { sel: "li.ja-cov-row button", text: "Draft an extension" }],
    doIt: async (api) => { await api.click(RAIL("Coverage")); await api.sleep(300); await api.click({ sel: "li.ja-cov-row button", text: "Draft an extension" }); } },
  "w-review": { allow: (ctx) => [RAIL("Inbox"), FILTER, ...(askedDraft(ctx) ? [ROW(askedDraft(ctx).summary)] : [])],
    doIt: async (api) => { await api.click(RAIL("Inbox")); await api.sleep(400); const d = askedDraft(api.ctx()); if (d) await acceptIn(api, d.summary); } },
  "w-new-uc": { allow: [RAIL("Use cases"), RAIL("Inbox"), BTN("New use case"), ".ja-new-uc-box", FILTER, ROW(/New use case: Clear the ticked/)],
    doIt: async (api) => {
      if (!api.ctx().data.drafts.some((d) => /Clear the ticked/.test(d.summary || ""))) {
        await api.click(RAIL("Use cases"));
        if (!document.querySelector(".ja-new-uc-box textarea.ja-ask-box")) await api.click(BTN("New use case"));
        await api.fill(".ja-new-uc-box textarea.ja-ask-box", "Clear the ticked tasks from a list");
        await api.click(BTN("Ask Claude to draft it"));
      }
      await api.click(RAIL("Inbox"));
      await acceptIn(api, /New use case: Clear the ticked/);
    } },
  "w-history": { allow: [RAIL("History"), { sel: "li.ja-hist-row", text: "Accepted draft" }],
    doIt: async (api) => {
      await api.click(RAIL("History")); await api.sleep(300);
      const rows = [...document.querySelectorAll("li.ja-hist-row")].filter((r) => /Accepted draft/.test(r.textContent));
      const b = rows.map((r) => [...r.querySelectorAll("button")].find((x) => x.textContent.trim() === "Undo")).find(Boolean);
      if (b) await api.click(b);
    } },
};

// The page each step's doIt starts from. "Do this step for me" goes there first, so it works from wherever the
// learner is: after a reload, Back, Reset or a jump from the chapter menu.
const UC_PAGE = (ctx) => (mine(ctx) ? ucLink(mine(ctx).id) : null);
const PAGES = {
  "who-what": "#/inbox", create: "#/inbox", trigger: UC_PAGE, outcome: UC_PAGE, "outcome-again": UC_PAGE, undo: "#/history",
  "c-open": "#/use-cases", "c-resp1": UC_PAGE, "c-resp2": UC_PAGE, "c-ext1": UC_PAGE, "c-ext2": UC_PAGE,
  "c-screens": "#/screens", "c-states": "#/screens", "c-na": "#/coverage", "c-map": UC_PAGE,
  "c-transition": (ctx) => { const o = byLabel(ctx.objects, /^task$/i); return o ? `#/object/${encodeURIComponent(o[0])}` : "#/objects"; },
  "c-rule": "#/conditions",
  "w-na": "#/coverage", "w-rule": "#/coverage", "w-write": "#/coverage",
  "w-reply": "#/inbox", "w-answer": "#/inbox", "w-accept-group": "#/inbox", "w-reject": "#/inbox", "w-review-yours": "#/inbox",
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
  "c-place": toMine((ctx) => {
    const st = mainSteps(mine(ctx));
    for (const n of [1, 2]) {
      if (openGroup(n)) return `[role=group][aria-label='Details of step ${n}'] select[aria-label^='Screen of step']`;
      if (!(st[n - 1] || {}).screen) return `button[aria-label='Details of step ${n}']`;
    }
    return null;
  }),
  "c-screen-ext": toMine((ctx) => (hasExt(mine(ctx), ext3) ? "button[aria-label^='Details of step 1b']" : BTN("Add extension"))),
  "c-people": toMine("button[aria-label='Details of step 1']"),
  "c-change": toMine("button[aria-label='Details of step 2']"),
  "c-walk": toMine(null, "walkthrough"),
  "c-map": toMine({ sel: ".ja-lane-open button", text: "Not applicable" }, "map"),
  "c-na": via("coverage", "Coverage", { sel: "button", text: "Write it myself", near: "enters the title" }),
  "w-capture": (ctx) => (ctx.route.lens === "uc" && ctx.route.id === "uc-tasks-01" ? (ctx.route.tab === "walkthrough" ? BTN(/^Play/) : TAB("Walkthrough")) : "button.ja-goto"),
  "b-inbox": via("inbox", "Inbox", { sel: "[aria-label='Filter the Inbox'] button", text: /^Questions/ }),
  "b-object": (ctx) => (ctx.route.lens === "objects" ? { sel: "a", text: /^List$/ } : RAIL("Objects")),
  "b-map": (ctx) => (ctx.route.lens === "uc" && ctx.route.id === "uc-lists-02" ? TAB("Map") : "button.ja-goto"),
  "w-na": via("coverage", "Coverage", COV(/What if it is already archived/)),
  "w-rule": via("coverage", "Coverage", BTN("By question")),
  "w-write": via("coverage", "Coverage", BTN("Write it myself")),
  "w-reply": via("inbox", "Inbox", { sel: "button", text: "Mark read", near: "It is a sketch" }),
  "w-answer": via("inbox", "Inbox", { sel: "button", text: "Answer", near: "which wins" }),
  "w-accept-group": via("inbox", "Inbox", { sel: "button", text: /^Accept$/, near: "Extension deleted-first" }),
  "w-reject": via("inbox", "Inbox", { sel: "button", text: /^Reject$/, near: "Saving with nothing typed" }),
  "w-review-yours": via("inbox", "Inbox", { sel: "button", text: /^Accept/, near: "Sam unticks the task while Alex" }),
  "w-ask-draft": via("coverage", "Coverage", { sel: "li.ja-cov-row button", text: "Draft an extension" }),
  "w-review": via("inbox", "Inbox", (ctx) => (askedDraft(ctx) ? { sel: "button", text: /^Accept/, near: askedDraft(ctx).summary } : null)),
  "w-new-uc": (ctx) => ((ctx.data.drafts || []).some((d) => /Clear the ticked/.test(d.summary || ""))
    ? via("inbox", "Inbox", { sel: "button", text: /^Accept/, near: "New use case: Clear the ticked" })(ctx)
    : via("use-cases", "Use cases", () => (document.querySelector(".ja-new-uc-box") ? BTN("Ask Claude to draft it") : BTN("New use case")))(ctx)),
  "w-history": via("history", "History", { sel: "li.ja-hist-row button", text: /^Undo$/ }),
};
for (const [id, t] of Object.entries(TARGETS)) EXTRA[id].target = t;
for (const id of ["c-na", "w-na", "w-rule", "w-write", "w-ask-draft"]) EXTRA[id].allow = [].concat(EXTRA[id].allow, RAIL("Coverage"));
for (const id of ["w-reply", "w-answer", "w-accept-group", "w-reject", "w-review-yours"]) EXTRA[id].allow = [].concat(EXTRA[id].allow, RAIL("Inbox"));
EXTRA["c-see-q"] = { allow: [RAIL("Coverage")], doIt: (api) => api.click(RAIL("Coverage")) };
EXTRA["q-why-screen"] = { allow: [RAIL("Coverage"), RAIL("Inbox")] };

for (const ch of [ch1, ch2, ch3]) for (const st of ch.steps) if (EXTRA[st.id]) Object.assign(st, EXTRA[st.id]);

export const CHAPTERS = [ch1, ch2, ch3];
