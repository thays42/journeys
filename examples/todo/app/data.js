// The app's data, and the only functions that change it.
// The app, the use case previews (../screens/) and the tests' seeds all go through this file,
// so a preview cannot show data or rules the app does not have.

export const PEOPLE = {
  sam: { name: "Sam", email: "sam@example.com" },
  alex: { name: "Alex", email: "alex@example.com" },
  jo: { name: "Jo", email: "jo@example.com" },
};
export const nameOf = (who) => (PEOPLE[who] ? PEOPLE[who].name : who);

const LISTS = () => [
  { id: "groceries", name: "Groceries", owner: "sam", members: [], invites: [] },
  { id: "home", name: "Home", owner: "sam", members: [], invites: [] },
  { id: "work", name: "Work", owner: "sam", members: [], invites: [] },
  { id: "personal", name: "Personal", owner: "sam", members: [], invites: [] },
];
// Groceries holds more than today's one task; the others are not for today ("later"), so Today does not show them.
const GROCERIES = () => [
  { id: "g2", t: "Eggs", list: "Groceries", later: true },
  { id: "g3", t: "Coffee beans", list: "Groceries", later: true },
  { id: "g4", t: "Bin bags", list: "Groceries", later: true },
];

/** Named data sets. The app loads one with ?seed=<name>; a use case names one in start.seed. */
const SEEDS = {
  today: {
    me: "sam",
    date: "Tuesday 8 December",
    week: "Week of 7 December",
    tasks: [
      { id: 0, t: "Reply to Jo about Saturday", list: "Personal" },
      { id: 1, t: "Send the invoice", list: "Work", due: "Today 5 pm" },
      { id: 2, t: "Water the plants", list: "Home", due: "Today 6 pm" },
      { id: 3, t: "Buy oat milk", list: "Groceries" },
      ...GROCERIES(),
    ],
    lists: LISTS(),
    plan: [
      { day: "Mon", tasks: ["Send the invoice", "Quarterly report", "Call the bank", "Team review", "Book the dentist", "Fix the bike"] },
      { day: "Tue", tasks: ["Water the plants", "Reply to Jo"] },
      { day: "Wed", tasks: ["Buy oat milk", "Gym"] },
      { day: "Thu", tasks: ["Draft newsletter"] },
      { day: "Fri", tasks: ["Plan weekend"] },
    ],
    confirmed: false,
    activity: [],
  },
  // First run: no tasks yet.
  empty: {
    me: "sam",
    date: "Tuesday 8 December",
    week: "Week of 7 December",
    tasks: [],
    lists: LISTS().slice(0, 0),
    plan: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((day) => ({ day, tasks: [] })),
    confirmed: false,
    activity: [],
  },
};
// Groceries is shared: Alex edits it, Jo (the neighbour) only sees it.
SEEDS.shared = { ...SEEDS.today, lists: LISTS().map((l) => (l.id === "groceries"
  ? { ...l, members: [{ who: "alex", role: "editor" }, { who: "jo", role: "viewer" }] } : l)) };

export const seed = (name) => structuredClone(SEEDS[name] || SEEDS.today);

// ---- tasks

/** A new task goes to the top of today, in Inbox unless a list is given. The newest has the id "new"; the one before it gives that id up. */
export const addTask = (d, title, list = "Inbox", by = d.me) => log({ ...d, tasks: [{ id: "new", t: title, list, isNew: true, by },
  ...d.tasks.map((x) => (x.id === "new" ? { ...x, id: `added-${d.tasks.length}`, isNew: false } : x))] }, by, `added ${title}`);
/** Mark tasks done, by id. Offline, each tick also waits to be sent. */
export const tick = (d, ids, by = d.me) => {
  const n = d.tasks.filter((x) => ids.includes(x.id) && !x.done).length;
  const out = { ...d, tasks: d.tasks.map((x) => (ids.includes(x.id) ? { ...x, done: true, by } : x)) };
  return d.offline ? { ...out, waiting: (d.waiting || 0) + n } : n ? log(out, by, `ticked ${n === 1 ? task(d, ids[0]).t : n + " tasks"}`) : out;
};
/** The tasks Today shows: not deleted, not put off for later. */
export const onToday = (d) => d.tasks.filter((x) => !x.deleted && !x.later);
export const allDone = (d) => onToday(d).length > 0 && onToday(d).every((x) => x.done);
export const task = (d, id) => d.tasks.find((x) => String(x.id) === String(id));
/** Put a task's reminder off until a time. */
export const snooze = (d, id, until) => ({ ...d, tasks: d.tasks.map((x) => (String(x.id) === String(id) ? { ...x, snoozed: until } : x)) });
/** Give a task a new title. by: who changed it, shown to the others. */
export const rename = (d, id, title, by = d.me) => log(edit(d, id, { t: title, by, changed: true }), by, `renamed ${task(d, id).t} to ${title}`);
/** Remove a task for everyone on the list. */
export const removeTask = (d, id, by = d.me) => log(edit(d, id, { deleted: true, deletedBy: by }), by, `deleted ${task(d, id).t}`);
/** Give a task to someone on its list; null takes it back. */
export const assign = (d, id, who, by = d.me) => log(edit(d, id, { assignee: who }), by, who ? `asked ${nameOf(who)} to do ${task(d, id).t}` : `took back ${task(d, id).t}`);
/** Add a comment to a task. */
export const comment = (d, id, text, by = d.me) => log(edit(d, id, { comments: [...(task(d, id).comments || []), { by, text }] }), by, `commented on ${task(d, id).t}`);
const edit = (d, id, patch) => ({ ...d, tasks: d.tasks.map((x) => (String(x.id) === String(id) ? { ...x, ...patch } : x)) });

// ---- two people on one task at once

/** Someone else changed the task's title at the same moment: both versions are kept until one is chosen. */
export const clash = (d, id, theirs, by) => ({ ...d, conflict: { id, mine: task(d, id).t, theirs, by } });
/** Choose a version: "mine" or "theirs". */
export const settle = (d, keep) => {
  const c = d.conflict;
  return { ...rename(d, c.id, keep === "theirs" ? c.theirs : c.mine, keep === "theirs" ? c.by : d.me), conflict: null };
};

// ---- offline

export const goOffline = (d) => ({ ...d, offline: true });
/** The connection is back: changes made offline are sent. A task someone else deleted meanwhile cannot take them. */
export const sync = (d) => {
  const lost = d.tasks.filter((x) => x.deleted && x.done && x.by === d.me);
  return { ...d, offline: false, sent: (d.waiting || 0) - lost.length, lost: lost.map((x) => x.t), waiting: 0 };
};

// ---- lists and the people on them

export const list = (d, id) => d.lists.find((l) => l.id === id) || d.lists[0];
export const listOf = (d, t) => d.lists.find((l) => l.name === t.list);
export const roleOf = (l, who) => (l.owner === who ? "owner" : (l.members.find((m) => m.who === who) || {}).role || null);
const setList = (d, id, f) => ({ ...d, lists: d.lists.map((l) => (l.id === id ? f(l) : l)) });

/** Invite someone, by email or by a link, as an editor or a viewer. */
export const invite = (d, id, { to, via = "email", role = "editor" }) => log(setList(d, id, (l) => ({
  ...l, invites: [...l.invites.filter((i) => i.to !== to), { to, via, role, status: "pending", sent: "Just now" }] })), d.me, `invited ${to}`);
/** What happened to an invite: accepted, declined, expired or cancelled. An accepted invite makes its person a member. */
export const answerInvite = (d, id, to, status, who = to) => setList(d, id, (l) => ({
  ...l,
  invites: l.invites.map((i) => (i.to === to ? { ...i, status } : i)),
  members: status === "accepted" ? [...l.members.filter((m) => m.who !== who), { who, role: (l.invites.find((i) => i.to === to) || {}).role || "editor" }] : l.members,
}));
/** An invite that was not answered: "Invite sent 3 days ago". */
export const age = (d, id, to, sent) => setList(d, id, (l) => ({ ...l, invites: l.invites.map((i) => (i.to === to ? { ...i, sent } : i)) }));
export const setRole = (d, id, who, role) => log(setList(d, id, (l) => ({ ...l, members: l.members.map((m) => (m.who === who ? { ...m, role } : m)) })), d.me, `made ${nameOf(who)} ${role === "viewer" ? "a viewer" : "an editor"}`);
/** Someone leaves (how: "left") or is removed ("removed"). Their tasks on the list go back to nobody. */
export const removeMember = (d, id, who, how = "removed") => {
  const l = list(d, id);
  const out = setList(d, id, (x) => ({ ...x, members: x.members.filter((m) => m.who !== who), gone: { who, how } }));
  return log({ ...out, tasks: out.tasks.map((t) => (t.list === l.name && t.assignee === who ? { ...t, assignee: null, freed: true } : t)) },
    how === "left" ? who : d.me, how === "left" ? `left ${l.name}` : `removed ${nameOf(who)}`);
};
export const archive = (d, id) => setList(d, id, (l) => ({ ...l, archived: true }));
export const shared = (l) => l.members.length > 0;

// ---- what changed, for the other person

const log = (d, by, what) => ({ ...d, activity: [{ by, what }, ...(d.activity || [])] });
/** What the others did, newest first. */
export const news = (d) => (d.activity || []).filter((a) => a.by !== d.me);

// ---- the week planner

/** Move a planned task to another day; it goes to the end of that day. */
export const moveTask = (d, name, to) => ({ ...d, plan: d.plan.map((p) => ({ ...p, tasks: p.tasks.filter((x) => x !== name).concat(p.day === to ? [name] : []) })) });
export const confirmPlan = (d) => ({ ...d, confirmed: true });
/** A day holds four tasks; more is over capacity. */
export const overCapacity = (day) => day.tasks.length > 4;
