// The in-app guide: the order a model usually grows in, read from the model itself. A step is done when the model
// shows it, so the guide stores no progress and cannot disagree with the files. Pure: no DOM, no store.

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const some = (o) => isObj(o) && Object.keys(o).length > 0;

/** Every step of every use case: the main scenario and each extension's steps. */
const allSteps = (ucs) => ucs.flatMap((u) => [...(u.steps || []), ...(u.extensions || []).flatMap((e) => (isObj(e) && e.steps) || [])]).filter(isObj);

/**
 * The guide for this model: [{ id, title, why, how, href, go, done, next }], in order. `next` marks the first step
 * that is not done; `href` is where it is done and `go` names that place.
 */
export function guideSteps(data) {
  const p = (data && data.project) || {};
  const ucs = (data && data.useCases) || [];
  const steps = allSteps(ucs);
  const first = ucs[0];
  const def = first ? `#/uc/${encodeURIComponent(first.id)}/definition` : "#/use-cases";
  const where = first ? `the Definition of "${first.title || first.id}"` : "Use cases";
  const derived = ((data && data.derived) || {}).useCases || {};
  const open = Object.values(derived).some((d) => (d.candidates || []).some((c) => c.status === "open"));
  const decided = some(p.decisions) || ucs.some((u) => some(u.decisions))
    || Object.values(derived).some((d) => (d.candidates || []).some((c) => c.status && c.status !== "open"));
  const screens = Object.entries(isObj(p.screens) ? p.screens : {});
  const bare = screens.find(([, s]) => !(isObj(s) && s.preview));
  const list = [
    { id: "persona", title: "Say who uses the product",
      why: "Every goal and use case belongs to someone. One persona is enough to start.",
      how: first ? "In People, press + Persona and give them a name." : "On the start page, fill in \"Who uses the product?\".",
      href: first ? "#/people" : "#/use-cases", go: first ? "People" : "the start page", done: some(p.personas) },
    { id: "goal", title: "Say what they want",
      why: "A goal is the broad thing the person is after. Use cases are the specific ways they get it.",
      how: first ? "In Use cases, press New goal." : "On the start page, fill in \"What do they want?\".",
      href: "#/use-cases", go: first ? "Use cases" : "the start page", done: some(p.goals) },
    { id: "use-case", title: "Sketch a first use case",
      why: "A sketch is a title and the steps of the path where all goes well, one per line.",
      how: first ? "In Use cases, press New use case." : "On the start page, give it a title and type the steps, then press Create.",
      href: "#/use-cases", go: first ? "Use cases" : "the start page", done: ucs.length > 0 },
    { id: "extension", title: "Write one thing that can go differently",
      why: "An extension is what else can happen at a step: an error, a refusal, another choice. This is what a sketch leaves out.",
      how: "Under Extensions, press Add extension. Pick the step, say when it happens, type its steps and how it ends.",
      href: def, go: where, done: ucs.some((u) => (u.extensions || []).length > 0) },
    { id: "screen", title: "Put steps on screens",
      why: "With screens, the model can ask what each screen's other states mean for this path, and the Walkthrough can show it.",
      how: some(p.screens) ? "Hover a step and press its details control (the sliders). Pick the screen under Screen." : "In Screens, press + Screen for each page of the product. Then give steps their screens in a use case's Definition.",
      href: some(p.screens) ? def : "#/screens", go: some(p.screens) ? where : "Screens", done: some(p.screens) && steps.some((s) => s.screen) },
    { id: "details", title: "Say who acts or what they enter",
      why: "A step with inputs gets questions about bad input. A step done by the system or another actor gets questions about it failing or not answering.",
      how: "Hover a step and press its details control (the sliders). Set who does it, or what is typed or chosen.",
      href: def, go: where, done: steps.some((s) => s.actor || (s.inputs || []).length || s.requires) },
    { id: "object", title: "Declare an object and change its state",
      why: "Objects are the things the product keeps: a list, an order, an invite. Their states tell the model what else can happen to them meanwhile.",
      how: some(p.objects) ? "In a step's details, add the change it makes to an object." : "In Objects, press + Object. Open the new object and add its states. Then add the change to a step in its details.",
      href: some(p.objects) ? def : "#/objects", go: some(p.objects) ? where : "Objects", done: some(p.objects) && steps.some((s) => (s.transitions || []).length) },
    { id: "condition", title: "Add a condition or another actor",
      why: "Conditions are circumstances such as offline or signed out. Actors are outside systems, timers and agents. Each one adds its own questions.",
      how: "In Conditions, press + Condition, then Edit scope: a condition asks nothing until it says where it applies. Or in People, press + Actor.",
      href: "#/conditions", go: "Conditions", done: some(p.conditions) || some(p.actors) },
    { id: "preview", title: "Give a screen a preview",
      why: "A preview is an HTML page that draws the screen. The Walkthrough plays the use case over it. You or Claude write the page; the explorer does not make it.",
      how: "When the page exists, open the screen and type its path under Settings, Preview page. The path is relative to the .journeys folder. Skip this step until you have a page.",
      href: bare ? `#/screen/${encodeURIComponent(bare[0])}` : "#/screens", go: bare ? `the screen ${bare[0]}` : "Screens", done: Object.values(isObj(p.screens) ? p.screens : {}).some((s) => isObj(s) && s.preview) },
    { id: "decide", title: "Decide an open question",
      why: "The model asks what happens at each point it found. You answer with an extension, or say why it does not apply.",
      how: open ? "In Coverage, pick an open question. Press Write it myself, Draft an extension (Claude), or Not applicable… with a reason."
        : "No question is open now. Add screens, inputs or object changes to steps and questions will appear in Coverage.",
      href: "#/coverage", go: "Coverage", done: decided },
    { id: "rule", title: "Make a rule for a question that repeats",
      why: "A rule answers the same question everywhere it comes up, so you decide it once.",
      how: "In Coverage, tick the box at the left of an open question, then press Make a rule…. A condition's detail in Conditions has the same button. Rules are listed in Coverage, under Rules.",
      href: "#/coverage", go: "Coverage", done: some(p.rules) },
    { id: "claude", title: "Ask Claude to draft something",
      why: "Claude writes drafts and you accept, change or reject them. Nothing Claude writes enters the model until you accept it.",
      how: "Press Draft an extension on an open question, or use any Ask Claude box. In Claude Code, run /journeys:work so Claude picks requests up.",
      href: "#/inbox", go: "Inbox", done: ((data && data.requests) || []).length > 0 || ((data && data.drafts) || []).length > 0 },
  ];
  const next = list.find((s) => !s.done);
  return list.map((s) => ({ ...s, next: s === next }));
}
