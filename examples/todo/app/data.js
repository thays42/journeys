// The app's data, and the only functions that change it.
// The app, the journey previews (../screens/) and the tests' seeds all go through this file,
// so a preview cannot show data or rules the app does not have.

/** Named data sets. The app loads one with ?seed=<name>; a journey names one in start.seed. */
const SEEDS = {
  today: {
    date: "Tuesday 8 December",
    week: "Week of 7 December",
    tasks: [
      { id: 0, t: "Reply to Jo about Saturday", list: "Personal" },
      { id: 1, t: "Send the invoice", list: "Work", due: "Today 5 pm" },
      { id: 2, t: "Water the plants", list: "Home", due: "Today 6 pm" },
      { id: 3, t: "Buy oat milk", list: "Groceries" },
    ],
    plan: [
      { day: "Mon", tasks: ["Send the invoice", "Quarterly report", "Call the bank", "Team review", "Book the dentist", "Fix the bike"] },
      { day: "Tue", tasks: ["Water the plants", "Reply to Jo"] },
      { day: "Wed", tasks: ["Buy oat milk", "Gym"] },
      { day: "Thu", tasks: ["Draft newsletter"] },
      { day: "Fri", tasks: ["Plan weekend"] },
    ],
    confirmed: false,
  },
  // First run: no tasks yet.
  empty: {
    date: "Tuesday 8 December",
    week: "Week of 7 December",
    tasks: [],
    plan: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((day) => ({ day, tasks: [] })),
    confirmed: false,
  },
};

export const seed = (name) => structuredClone(SEEDS[name] || SEEDS.today);

/** A new task goes to the top of today, in Inbox unless a list is given. The newest has the id "new"; the one before it gives that id up. */
export const addTask = (d, title, list = "Inbox") => ({ ...d, tasks: [{ id: "new", t: title, list, isNew: true },
  ...d.tasks.map((x) => (x.id === "new" ? { ...x, id: `added-${d.tasks.length}`, isNew: false } : x))] });
/** Mark tasks done, by id. */
export const tick = (d, ids) => ({ ...d, tasks: d.tasks.map((x) => (ids.includes(x.id) ? { ...x, done: true } : x)) });
export const allDone = (d) => d.tasks.length > 0 && d.tasks.every((x) => x.done);
export const task = (d, id) => d.tasks.find((x) => String(x.id) === String(id));
/** Put a task's reminder off until a time. */
export const snooze = (d, id, until) => ({ ...d, tasks: d.tasks.map((x) => (String(x.id) === String(id) ? { ...x, snoozed: until } : x)) });
/** Move a planned task to another day; it goes to the end of that day. */
export const moveTask = (d, name, to) => ({ ...d, plan: d.plan.map((p) => ({ ...p, tasks: p.tasks.filter((x) => x !== name).concat(p.day === to ? [name] : []) })) });
export const confirmPlan = (d) => ({ ...d, confirmed: true });
/** A day holds four tasks; more is over capacity. */
export const overCapacity = (day) => day.tasks.length > 4;
