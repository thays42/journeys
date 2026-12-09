// The app: routes, live data and input. Every screen comes from views.js and every change from data.js,
// the same two files the journey previews use.
//   /            Today, with the add sheet and the all-done screen
//   /tasks/:id   one task
//   /planner     the week planner (desk)
//   ?seed=<name> starts from a named data set (data.js); journeys name one in start.seed
import { seed, addTask, tick, allDone, moveTask, confirmPlan } from "./data.js";
import * as views from "./views.js";

const root = document.getElementById("root");
let data = seed(new URLSearchParams(location.search).get("seed"));
const ui = { sheet: null, draft: "", lift: null };   // what is on screen for a moment and is not data

function render() {
  const path = location.pathname, m = /^\/tasks\/([^/]+)$/.exec(path);
  root.className = path === "/planner" ? "desk" : "phone";
  root.innerHTML = path === "/planner" ? views.planner(data, ui)
    : m ? views.taskDetail(data, m[1])
    : ui.sheet !== null ? views.quickAdd(data, ui)
    : allDone(data) ? views.allDone(data) : views.today(data);
}
const go = (path) => { history.pushState(null, "", path + location.search); render(); };
window.addEventListener("popstate", render);

root.addEventListener("click", (e) => {
  const el = e.target.closest("[data-je-anchor]");
  if (!el) return;
  const [name, arg] = el.dataset.jeAnchor.split(/:(.*)/);
  const id = (x) => (/^\d+$/.test(x) ? +x : x);   // seeded tasks have numbers, added ones names
  if (name === "fab") { ui.sheet = 1; ui.draft = ""; }
  else if (name === "save") { if (ui.draft.trim()) data = addTask(data, ui.draft.trim()); ui.sheet = null; }
  else if (name === "check") data = tick(data, [id(arg)]);
  else if (name === "row") return go(`/tasks/${arg}`);
  else if (name === "back" || name === "navToday") return go("/");
  else if (name === "card") ui.lift = ui.lift === arg ? null : arg;   // pick a card up, then choose its day
  else if (name === "day" && ui.lift) { data = moveTask(data, ui.lift, arg); ui.lift = null; }
  else if (name === "confirm") data = confirmPlan(data);
  render();
});
// The add sheet takes the keyboard while it is open.
window.addEventListener("keydown", (e) => {
  if (ui.sheet === null) return;
  if (e.key === "Enter") { if (ui.draft.trim()) data = addTask(data, ui.draft.trim()); ui.sheet = null; }
  else if (e.key === "Escape") ui.sheet = null;
  else if (e.key === "Backspace") ui.draft = ui.draft.slice(0, -1);
  else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) ui.draft += e.key;
  else return;
  e.preventDefault();
  render();
});
render();
