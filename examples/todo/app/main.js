// The app: routes, live data and input. Every screen comes from views.js and every change from data.js,
// the same two files the use case previews use.
//   /                    Today, with the add sheet and the all-done screen
//   /tasks/:id           one task, with who does it and its comments (the assign sheet over it)
//   /lists               every list         /lists/:id         one list (the share sheet over it)
//   /lists/:id/people    the people on it, with the confirm dialog
//   /invite/:id          the invite, on the invited person's phone (use ?as=alex)
//   /activity            what the others changed
//   /planner             the week planner (desk)
//   ?seed=<name> starts from a named data set (data.js); use cases name one in start.seed. ?as=<person> is who uses the app.
import { seed, addTask, tick, allDone, moveTask, confirmPlan, invite, answerInvite, setRole, removeMember, assign, comment, PEOPLE } from "./data.js";
import * as views from "./views.js";

const root = document.getElementById("root");
const q = new URLSearchParams(location.search);
let data = { ...seed(q.get("seed")), me: q.get("as") || "sam" };
// What is on screen for a moment and is not data: a sheet, the text being typed, a dialog.
const ui = { sheet: null, draft: "", lift: null, share: false, role: "editor", copied: false, ask: null, who: null, pick: false, typing: undefined, error: null };
const typingInto = () => (ui.sheet !== null ? "draft" : ui.share ? "draft" : ui.typing !== undefined ? "typing" : null);

function render() {
  const path = location.pathname;
  const m = (re) => re.exec(path);
  let t, l;
  root.className = path === "/planner" ? "desk" : "phone";
  root.innerHTML = path === "/planner" ? views.planner(data, ui)
    : (t = m(/^\/tasks\/([^/]+)$/)) ? (ui.pick ? views.assignSheet(data, t[1]) : views.taskDetail(data, t[1], { typing: ui.typing }))
    : (l = m(/^\/lists\/([^/]+)\/people$/)) ? (ui.ask ? views.confirm(data, l[1], ui) : views.members(data, l[1]))
    : (l = m(/^\/lists\/([^/]+)$/)) ? (ui.share ? views.shareSheet(data, l[1], { ...ui, typingEmail: true }) : views.listView(data, l[1]))
    : (l = m(/^\/invite\/([^/]+)$/)) ? views.invite(data, l[1], { to: data.me })
    : path === "/lists" ? views.lists(data)
    : path === "/activity" ? views.activity(data)
    : ui.sheet !== null ? views.quickAdd(data, ui)
    : allDone(data) ? views.allDone(data) : views.today(data);
}
const go = (path) => { Object.assign(ui, { share: false, ask: null, pick: false, typing: undefined, error: null, copied: false }); history.pushState(null, "", path + location.search); render(); };
window.addEventListener("popstate", render);

root.addEventListener("click", (e) => {
  const el = e.target.closest("[data-je-anchor]");
  if (!el) return;
  const [name, arg] = el.dataset.jeAnchor.split(/:(.*)/);
  const id = (x) => (/^\d+$/.test(x) ? +x : x);   // seeded tasks have numbers, added ones names
  const listId = (/^\/lists\/([^/]+)/.exec(location.pathname) || /^\/invite\/([^/]+)/.exec(location.pathname) || [])[1];
  const taskId = (/^\/tasks\/([^/]+)$/.exec(location.pathname) || [])[1];
  if (name === "fab") { ui.sheet = 1; ui.draft = ""; }
  else if (name === "save") { if (ui.draft.trim()) data = addTask(data, ui.draft.trim()); ui.sheet = null; }
  else if (name === "check") data = tick(data, [id(arg)]);
  else if (name === "row") return go(`/tasks/${arg}`);
  else if (name === "back") return go(location.pathname.startsWith("/lists/") && location.pathname.endsWith("/people") ? `/lists/${listId}` : location.pathname.startsWith("/lists/") ? "/lists" : "/");
  else if (name === "navToday") return go("/");
  else if (name === "navLists") return go("/lists");
  else if (name === "navActivity") return go("/activity");
  else if (name === "list") return go(`/lists/${arg}`);
  else if (name === "members") return go(`/lists/${listId}/people`);
  else if (name === "share") { ui.share = true; ui.draft = ""; ui.role = "editor"; }
  else if (name === "role" && ui.share) ui.role = arg;
  else if (name === "send") {
    if (data.offline) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ui.draft)) { ui.error = "bad-email"; return render(); }
    data = invite(data, listId, { to: ui.draft, role: ui.role }); ui.draft = ""; ui.error = null;
  }
  else if (name === "copyLink") ui.copied = true;
  else if (name === "cancelInvite" || name === "resend") {
    const who = el.closest("[data-je-anchor^='invite:']").dataset.jeAnchor.slice(7);
    const to = PEOPLE[who] ? PEOPLE[who].email : who;
    data = name === "resend" ? invite(data, listId, { to, role: data.lists.find((x) => x.id === listId).invites.find((i) => i.to === to).role }) : answerInvite(data, listId, to, "cancelled");
  }
  else if (name === "accept" || name === "decline") data = answerInvite(data, listId, PEOPLE[data.me].email, name === "accept" ? "accepted" : "declined", data.me);
  else if (name === "role") { const l = data.lists.find((x) => x.id === listId); const mb = l.members.find((x) => x.who === arg); data = setRole(data, listId, arg, mb.role === "editor" ? "viewer" : "editor"); }
  else if (name === "remove") { ui.ask = "remove"; ui.who = arg; }
  else if (name === "stop") { go(`/lists/${listId}/people`); ui.ask = "remove"; ui.who = arg; }
  else if (name === "leave") ui.ask = "leave";
  else if (name === "cancel") ui.ask = null;
  else if (name === "confirm" && ui.ask) {
    data = removeMember(data, listId, ui.ask === "leave" ? data.me : ui.who, ui.ask === "leave" ? "left" : "removed");
    const leaving = ui.ask === "leave"; ui.ask = null;
    if (leaving) return go(`/lists/${listId}`);
  }
  else if (name === "confirm") data = confirmPlan(data);
  else if (name === "assign") ui.pick = true;
  else if (name === "pick") { data = assign(data, taskId, arg); ui.pick = false; }
  else if (name === "anyone") { data = assign(data, taskId, null); ui.pick = false; }
  else if (name === "commentInput") ui.typing = ui.typing ?? "";
  else if (name === "sendComment") { if ((ui.typing || "").trim()) data = comment(data, taskId, ui.typing.trim()); ui.typing = undefined; }
  else if (name === "card") ui.lift = ui.lift === arg ? null : arg;   // pick a card up, then choose its day
  else if (name === "day" && ui.lift) { data = moveTask(data, ui.lift, arg); ui.lift = null; }
  render();
});
// A sheet or a field takes the keyboard while it is open.
window.addEventListener("keydown", (e) => {
  const key = typingInto();
  if (!key) return;
  if (e.key === "Enter" && ui.sheet !== null) { if (ui.draft.trim()) data = addTask(data, ui.draft.trim()); ui.sheet = null; }
  else if (e.key === "Escape") Object.assign(ui, { sheet: null, share: false, typing: undefined });
  else if (e.key === "Backspace") ui[key] = ui[key].slice(0, -1);
  else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { ui[key] += e.key; ui.error = null; }
  else return;
  e.preventDefault();
  render();
});
render();
