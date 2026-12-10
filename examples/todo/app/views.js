// Every screen of the app, as a function from data to HTML. No fetching and no state in here:
// the app (main.js) calls these with its live data, the use case previews (../screens/) with a seed.
// "ui" holds what is only on screen for a moment and is not data: a sheet half open, the text being typed.
// data-je-anchor names the elements a use case taps and checks.
import { task, onToday, overCapacity, list as listById, listOf, roleOf, nameOf, news, shared, PEOPLE } from "./data.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nav = (d, on = "Today") => {
  const n = news(d).length;
  const tab = (name, anchor) => (name === on ? `<b data-je-anchor="${anchor}">${name}</b>` : `<span data-je-anchor="${anchor}">${name}</span>`);
  return `<nav>${tab("Today", "navToday")}${tab("Lists", "navLists")}${tab("Activity", "navActivity").replace("</", n ? `<i class="badge">${n}</i></` : "</")}</nav>`;
};
const av = (who, small) => `<span class="av av-${esc(who)}${small ? " sm" : ""}" title="${esc(nameOf(who))}">${esc(nameOf(who)[0])}</span>`;
const ROLE = { owner: "Owner", editor: "Can edit", viewer: "Can view" };

/** Today's tasks. ui.flash (0 to 1): how strongly a task just added is lit. */
export function today(d, ui = {}) {
  const flash = ui.flash ?? 0;
  const tasks = onToday(d);
  return `<div class="safe"></div><header><small>${esc(d.date)}</small><h1>Today</h1></header>
    ${d.offline ? `<p class="banner warn" data-je-anchor="banner">Offline. Changes are kept on this phone.</p>` : ""}
    ${tasks.length ? "" : `<p class="none" data-je-anchor="none">No tasks yet. Tap + to add the first one.</p>`}
    <ul>${tasks.map((r) => `<li data-je-anchor="row:${r.id}" class="${r.done ? "done" : ""}${r.isNew ? " new" : ""}" ${r.isNew ? `style="--flash:${(0.12 * flash).toFixed(3)}"` : ""}>
      <span class="box" data-je-anchor="check:${r.id}"></span><span>${esc(r.t)}</span><em>${esc(r.due || r.list)}</em></li>`).join("")}</ul>
    <div class="fab" data-je-anchor="fab">+</div>${nav(d)}`;
}

/** The add sheet over Today. ui.sheet (0 to 1): how far it is up. ui.draft: the text typed. ui.keyboard: its height in px. */
export function quickAdd(d, ui = {}) {
  const sheet = ui.sheet ?? 1;
  const empty = !(ui.draft || "").trim();
  return today(d) + `<div class="scrim" style="opacity:${sheet}"></div>
    <div class="sheet" style="padding-bottom:${(ui.keyboard || 0) + 24}px; transform: translateY(${Math.round((1 - sheet) * 100)}%)">
      <div class="input" data-je-anchor="input">${esc(ui.draft || "")}<span class="caret">|</span></div>
      ${ui.hint ? `<p class="hint">${esc(ui.hint)}</p>` : ""}
      <div class="row"><span class="pill" data-je-anchor="pillToday">Today</span><span class="pill" data-je-anchor="pillList">${esc(ui.list || "Inbox")}</span><span class="pill">No reminder</span></div>
      <div class="save${ui.hint && empty ? " off" : ""}" data-je-anchor="save">Add task</div></div>`;
}

/** One task: its list, due time, reminder, who does it and the talk about it.
 * ui.editing: the title is being changed, ui.draft its text; ui.typing: a comment being typed. */
export function taskDetail(d, id, ui = {}) {
  const t = task(d, id) || { t: "", list: "" };
  const l = listOf(d, t);
  const role = l ? roleOf(l, d.me) : "owner";
  const viewOnly = role === "viewer";
  const c = d.conflict && String(d.conflict.id) === String(t.id) ? d.conflict : null;
  const comments = t.comments || [];
  return `<div class="safe"></div><div class="detail"><small class="back" data-je-anchor="back">‹ ${esc(l && shared(l) ? l.name : "Today")}</small>
    ${t.deleted ? `<p class="banner warn" data-je-anchor="banner">${esc(nameOf(t.deletedBy))} deleted this task.</p>` : ""}
    ${viewOnly ? `<p class="banner" data-je-anchor="banner">View only. ${esc(nameOf(l.owner))} and the editors change this list.</p>` : ""}
    ${c ? `<div class="clash" data-je-anchor="clash"><b>${esc(nameOf(c.by))} changed this too</b>
      <div class="pick" data-je-anchor="keepMine"><small>Yours</small>${esc(c.mine)}</div>
      <div class="pick" data-je-anchor="keepTheirs"><small>${esc(nameOf(c.by))}'s</small>${esc(c.theirs)}</div></div>` : ""}
    ${ui.editing ? `<div class="input title" data-je-anchor="title">${esc(ui.draft ?? t.t)}<span class="caret">|</span></div>`
      : `<h2 data-je-anchor="title" class="${t.deleted ? "gone" : ""}">${esc(t.t)}${t.changed && t.by !== d.me ? ` <i class="by">${esc(nameOf(t.by))}</i>` : ""}</h2>`}
    <div class="field" data-je-anchor="list"><span>List</span><span>${esc(t.list)}</span></div>
    ${l && shared(l) ? `<div class="field" data-je-anchor="assign"><span>Who does it</span><span>${t.assignee ? `${av(t.assignee, 1)} ${esc(nameOf(t.assignee))}` : viewOnly ? "Nobody" : "Anyone · Ask someone"}</span></div>` : ""}
    <div class="field" data-je-anchor="due"><span>Due</span><span>${esc(t.due || "None")}</span></div>
    <div class="field" data-je-anchor="reminder"><span>Reminder</span><span>${t.snoozed ? "Snoozed to " + esc(t.snoozed) : t.due ? "At due time" : "None"}</span></div>
    ${l && shared(l) ? `<h3 data-je-anchor="comments">Comments${comments.length ? ` · ${comments.length}` : ""}</h3>
      ${comments.map((m) => `<div class="say${m.by === d.me ? " me" : ""}">${av(m.by, 1)}<p>${esc(m.text)}</p></div>`).join("")}
      ${`<div class="reply"><div class="input" data-je-anchor="commentInput">${esc(ui.typing || "")}${ui.typing != null ? `<span class="caret">|</span>` : `<span class="ph">Add a comment</span>`}</div><span class="send" data-je-anchor="sendComment">Send</span></div>`}`
      : `<div class="field"><span>Notes</span><span>Add</span></div>`}
  </div>${nav(d)}`;
}

/** Shown in place of Today when every task is done. ui.reveal (0 to 1): how far it has faded in. */
export function allDone(d, ui = {}) {
  const p = ui.reveal ?? 1;
  return `<div class="empty" style="opacity:${p}; transform: scale(${(0.9 + 0.1 * p).toFixed(3)})"><div class="tick">✓</div><h2>All done for today</h2><p>Tomorrow has 3 tasks.</p></div>${nav(d)}`;
}

/** Every list, with who it is shared with. */
export function lists(d) {
  return `<div class="safe"></div><header><small>${esc(nameOf(d.me))}'s lists</small><h1>Lists</h1></header>
    <ul>${d.lists.map((l) => {
      const open = d.tasks.filter((t) => t.list === l.name && !t.done && !t.deleted).length;
      return `<li data-je-anchor="list:${l.id}"><span class="lname">${esc(l.name)}</span>
        <span class="avs">${shared(l) ? [l.owner, ...l.members.map((m) => m.who)].map((w) => av(w, 1)).join("") : ""}</span>
        <em>${l.archived ? "Archived" : open + " open"}</em></li>`;
    }).join("")}</ul>${nav(d, "Lists")}`;
}

/** One list and its tasks. What it says on top follows the data: offline, sent, archived, view only, removed. ui.flash: how strongly the other person's change is lit. */
export function listView(d, id, ui = {}) {
  const l = listById(d, id);
  const role = roleOf(l, d.me);
  if (!role && l.gone && l.gone.who === d.me) {
    return `<div class="safe"></div><div class="detail"><small class="back" data-je-anchor="back">‹ Lists</small>
      <div class="gone-card" data-je-anchor="gone"><h2>${esc(l.name)}</h2><p>${l.gone.how === "left" ? "You left this list." : `${esc(nameOf(l.owner))} removed you from this list.`}</p>
      <p class="muted">Its tasks are no longer on your phone.</p></div></div>${nav(d, "Lists")}`;
  }
  const tasks = d.tasks.filter((t) => t.list === l.name && (!t.deleted || (t.done && t.by === d.me)));
  const flash = ui.flash ?? 1;
  const people = shared(l) ? [l.owner, ...l.members.map((m) => m.who)] : [];
  const pending = l.invites.filter((i) => i.status === "pending").length;
  const banner = d.offline ? `<p class="banner warn" data-je-anchor="banner">Offline · ${d.waiting ? `${d.waiting} ${d.waiting === 1 ? "change" : "changes"} waiting to be sent` : "changes are kept on this phone"}</p>`
    : d.lost && d.lost.length ? `<p class="banner warn" data-je-anchor="banner">${esc(d.lost.join(", "))} was deleted by ${esc(nameOf(l.owner))} before your tick was sent. Nothing to do.</p>`
    : d.sent ? `<p class="banner ok" data-je-anchor="banner">Back online · ${d.sent} ${d.sent === 1 ? "change" : "changes"} sent</p>`
    : l.archived ? `<p class="banner" data-je-anchor="banner">Archived · read-only <b data-je-anchor="restore">Restore</b></p>`
    : role === "viewer" ? `<p class="banner" data-je-anchor="banner">View only. ${esc(nameOf(l.owner))} and the editors change this list.</p>` : "";
  return `<div class="safe"></div><div class="top"><small class="back" data-je-anchor="back">‹ Lists</small>
      <span class="avs" data-je-anchor="members">${people.map((w) => av(w)).join("")}${pending ? `<i class="more">+${pending}</i>` : ""}</span>
      ${role === "viewer" || l.archived ? "" : `<span class="share" data-je-anchor="share">Share</span>`}</div>
    <header><h1>${esc(l.name)}</h1>${people.length ? `<small>${people.length} people</small>` : ""}</header>${banner}
    <ul>${tasks.map((r) => {
      const theirs = r.by && r.by !== d.me && (r.isNew || r.changed);
      return `<li data-je-anchor="row:${r.id}" class="${r.done ? "done" : ""}${theirs ? " theirs" : ""}${r.deleted ? " lost" : ""}"${theirs ? ` style="--flash:${(0.14 * flash).toFixed(3)}"` : ""}>
      <span class="box${role === "viewer" ? " off" : ""}" data-je-anchor="check:${r.id}"></span><span>${esc(r.t)}</span>
      <em>${theirs ? `${esc(nameOf(r.by))} ${r.isNew ? "added" : "changed"}` : ""}${(r.comments || []).length ? ` ${(r.comments || []).length} comments` : ""}</em>${r.assignee ? av(r.assignee, 1) : r.done && r.by && r.by !== d.me ? av(r.by, 1) : ""}</li>`;
    }).join("")}</ul>
    ${role === "viewer" || l.archived ? "" : `<div class="addrow" data-je-anchor="add">+ Add to ${esc(l.name)}</div>`}${nav(d, "Lists")}`;
}

/** The share sheet over the list. ui.draft: the address typed; ui.role: the role picked; ui.error: "bad-email";
 * ui.copied: the link was copied; ui.sheet (0 to 1): how far it is up. */
export function shareSheet(d, id, ui = {}) {
  const l = listById(d, id);
  const sheet = ui.sheet ?? 1;
  const role = ui.role || "editor";
  const draft = ui.draft || "";
  const known = Object.values(PEOPLE).some((p) => p.email === draft);
  const row = (who, label, extra = "") => `<div class="person">${av(who, 1)}<span>${esc(label)}</span>${extra}</div>`;
  const invites = l.invites.filter((i) => i.status !== "accepted").map((i) => {
    const who = Object.keys(PEOPLE).find((k) => PEOPLE[k].email === i.to) || i.to;
    const s = i.status === "pending" ? `<small>Invite sent ${esc(i.sent).toLowerCase()} · ${ROLE[i.role]}</small><span class="act"><b data-je-anchor="resend">Resend</b><b data-je-anchor="cancelInvite">Cancel</b></span>`
      : i.status === "bounced" ? `<small class="bad">Couldn't reach ${esc(i.to)}. Check the address.</small>`
      : i.status === "declined" ? `<small>Said no to the invite</small>` : `<small>Invite ${esc(i.status)}</small>`;
    return `<div class="person" data-je-anchor="invite:${esc(who)}">${PEOPLE[who] ? av(who, 1) : `<span class="av sm">@</span>`}<span>${esc(PEOPLE[who] ? PEOPLE[who].name : i.to)}${s}</span></div>`;
  }).join("");
  return listView(d, id, { flash: 0 }) + `<div class="scrim" style="opacity:${sheet}"></div>
    <div class="sheet tall" style="padding-bottom:${(ui.keyboard || 0) + 24}px; transform: translateY(${Math.round((1 - sheet) * 100)}%)">
      <h2>Share ${esc(l.name)}</h2>
      ${d.offline ? `<p class="banner warn" data-je-anchor="banner">Sharing needs a connection.</p>` : ""}
      <div class="input${ui.error ? " err" : ""}" data-je-anchor="email">${draft ? esc(draft) : `<span class="ph">Email address</span>`}${ui.typingEmail ? `<span class="caret">|</span>` : ""}</div>
      ${ui.error ? `<p class="hint bad">That doesn't look like an email address.</p>`
        : draft && !known && draft.includes("@") ? `<p class="hint">${esc(draft)} isn't on Todo yet. The email has a link to join.</p>` : ""}
      <div class="seg"><span data-je-anchor="role:editor" class="${role === "editor" ? "on" : ""}">Can edit</span><span data-je-anchor="role:viewer" class="${role === "viewer" ? "on" : ""}">Can view</span></div>
      <div class="save${d.offline ? " off" : ""}" data-je-anchor="send">Send invite</div>
      <div class="link" data-je-anchor="copyLink">${ui.copied ? "Link copied. It works for 7 days." : "Copy invite link"}</div>
      <h3>People</h3>
      ${row(l.owner, nameOf(l.owner) + (l.owner === d.me ? " (you)" : ""), `<small class="r">Owner</small>`)}
      ${l.members.map((m) => row(m.who, nameOf(m.who), `<small class="r">${ROLE[m.role]}</small>${l.owner === d.me ? `<b class="stop" data-je-anchor="stop:${m.who}">Remove</b>` : ""}`)).join("")}
      ${invites}
    </div>`;
}

/** The invite email, in the other person's mail app. */
export function inviteEmail(d, id, ui = {}) {
  const l = listById(d, id);
  const i = l.invites.find((x) => x.to === PEOPLE[ui.to || "alex"].email) || { role: "editor" };
  return `<div class="safe"></div><div class="mail"><small class="back">‹ Inbox</small>
    <p class="from"><b>Todo</b> &lt;invites@todo.app&gt;<br><small>to ${esc(PEOPLE[ui.to || "alex"].email)}</small></p>
    <h2>${esc(nameOf(l.owner))} invited you to ${esc(l.name)}</h2>
    <p>${esc(nameOf(l.owner))} wants to share the list "${esc(l.name)}" with you. You ${i.role === "viewer" ? "can see its tasks but not change them" : "can add, tick and change its tasks"}.</p>
    <div class="save" data-je-anchor="join">Open the invite</div>
    <p class="muted">The link works for 7 days. If you don't know ${esc(nameOf(l.owner))}, ignore this email.</p></div>`;
}

/** The invite, on the invited person's phone. The invite's status decides what it says. */
export function invite(d, id, ui = {}) {
  const l = listById(d, id);
  const i = l.invites.find((x) => x.to === PEOPLE[ui.to || "alex"].email) || { role: "editor", status: "pending" };
  const body = i.status === "expired" ? `<p>This invite has expired.</p><p class="muted">Ask ${esc(nameOf(l.owner))} to send a new one.</p>`
    : i.status === "cancelled" ? `<p>${esc(nameOf(l.owner))} cancelled this invite.</p>`
    : i.status === "declined" ? `<p>You said no. ${esc(nameOf(l.owner))} will see that.</p>`
    : `<p>You ${i.role === "viewer" ? "can see its tasks but not change them" : "can add, tick and change its tasks"}.</p>
       <div class="save" data-je-anchor="accept">Join the list</div><div class="link" data-je-anchor="decline">No thanks</div>`;
  return `<div class="safe"></div><div class="invite">${av(l.owner)}<h2>${esc(nameOf(l.owner))} invited you to ${esc(l.name)}</h2>${body}</div>`;
}

/** The people on a list. The owner can change roles and remove people; anyone else can leave. */
export function members(d, id) {
  const l = listById(d, id);
  const owner = l.owner === d.me;
  return `<div class="safe"></div><div class="detail"><small class="back" data-je-anchor="back">‹ ${esc(l.name)}</small><h2>People on ${esc(l.name)}</h2>
    <div class="person">${av(l.owner, 1)}<span>${esc(nameOf(l.owner))}${owner ? " (you)" : ""}</span><small class="r">Owner</small></div>
    ${l.members.map((m) => `<div class="person" data-je-anchor="member:${m.who}">${av(m.who, 1)}<span>${esc(nameOf(m.who))}${m.who === d.me ? " (you)" : ""}</span>
      ${owner ? `<span class="pill" data-je-anchor="role:${m.who}">${ROLE[m.role]} ▾</span><b class="stop" data-je-anchor="remove:${m.who}">Remove</b>` : `<small class="r">${ROLE[m.role]}</small>`}</div>`).join("")}
    ${owner ? "" : `<div class="link danger" data-je-anchor="leave">Leave ${esc(l.name)}</div>`}
  </div>${nav(d, "Lists")}`;
}

/** Are you sure? ui.ask: "remove" (with ui.who) or "leave". */
export function confirm(d, id, ui = {}) {
  const l = listById(d, id);
  const who = ui.who || "alex";
  const mine = d.tasks.filter((t) => t.list === l.name && t.assignee === (ui.ask === "leave" ? d.me : who)).length;
  const [title, text, ok] = ui.ask === "leave"
    ? [`Leave ${l.name}?`, `It goes from your phone. ${nameOf(l.owner)} sees that you left.${mine ? ` Your ${mine} ${mine === 1 ? "task goes" : "tasks go"} back to anyone.` : ""}`, "Leave"]
    : [`Remove ${nameOf(who)} from ${l.name}?`, `${nameOf(who)} sees that you removed them.${mine ? ` ${nameOf(who)}'s ${mine} ${mine === 1 ? "task goes" : "tasks go"} back to anyone.` : ""}`, "Remove"];
  return members(d, id) + `<div class="scrim"></div><div class="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p>
    <div class="btns"><span data-je-anchor="cancel">Cancel</span><b data-je-anchor="confirm">${ok}</b></div></div>`;
}

/** Who should do this task: the people on its list who can edit it. */
export function assignSheet(d, id, ui = {}) {
  const t = task(d, id);
  const l = listOf(d, t);
  const people = [{ who: l.owner, role: "owner" }, ...l.members];
  return taskDetail(d, id) + `<div class="scrim"></div><div class="sheet"><h2>Who should do this?</h2>
    ${people.map((m) => `<div class="person${m.role === "viewer" ? " off" : ""}" data-je-anchor="pick:${m.who}">${av(m.who, 1)}<span>${esc(nameOf(m.who))}${m.who === d.me ? " (you)" : ""}</span>
      <small class="r">${m.role === "viewer" ? "Can only view" : t.assignee === m.who ? "✓" : ""}</small></div>`).join("")}
    <div class="link" data-je-anchor="anyone">Anyone</div></div>`;
}

/** What the others changed, newest first. ui.bundle: many changes from one person in a short time, shown as one row until opened. */
export function activity(d, ui = {}) {
  const items = news(d);
  const by = items.length && items.every((a) => a.by === items[0].by) ? items[0].by : null;
  const rows = ui.bundle && by && items.length > 3
    ? `<li data-je-anchor="item:0">${av(by, 1)}<span>${esc(nameOf(by))} made ${items.length} changes to Groceries in a few minutes</span><em>Show</em></li>`
    : items.map((a, k) => `<li data-je-anchor="item:${k}">${av(a.by, 1)}<span>${esc(nameOf(a.by))} ${esc(a.what)}</span></li>`).join("");
  return `<div class="safe"></div><header><small>On your shared lists</small><h1>Activity</h1></header>
    ${items.length ? `<ul class="feed">${rows}</ul>` : `<p class="none" data-je-anchor="none">Nothing new. Changes from the people you share with show here.</p>`}${nav(d, "Activity")}`;
}

/** The week planner, on the desk. ui.lift: the task being dragged. */
export function planner(d, ui = {}) {
  return `<header class="top"><h1>${esc(d.week)}</h1><span data-je-anchor="confirm" class="btn ${d.confirmed ? "ok" : ""}">${d.confirmed ? "Plan confirmed ✓" : "Confirm plan"}</span></header>
  <div class="week">${d.plan.map((p) => `<div class="day ${overCapacity(p) ? "over" : ""}" data-je-anchor="day:${p.day}"><h2>${p.day}<span>${p.tasks.length} tasks</span></h2>${p.tasks.map((t) => `<div class="card${ui.lift === t ? " lift" : ""}" data-je-anchor="card:${esc(t)}">${esc(t)}</div>`).join("")}</div>`).join("")}</div>`;
}
