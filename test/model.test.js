import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { validate, buildModel, triggersOf, triggerText, evidenceOf, frequencyOf, frequencyText, monthlyRate, rateText, stepScreens, pathSignature, screenUsers, colorSchemeOf } from "../src/model.js";
import { locate, load } from "../src/store.js";

const TODO = fileURLToPath(new URL("../examples/todo", import.meta.url));
const loaded = (await load(await locate(TODO))).doc;
const todo = () => structuredClone(loaded);

test("todo example validates", () => {
  const { errors } = validate(todo());
  assert.deepEqual(errors, []);
});

test("gaps are derived from missing screens", () => {
  const m = buildModel(todo());
  assert.equal(m.byId["j-tasks-03"].gaps, 1);
  assert.equal(m.byId["j-tasks-01"].gaps, 0);
  assert.equal(m.byId["j-tasks-01"].walkable, true);
  assert.equal(m.byId["j-reminders-01"].walkable, false); // Notification has no preview
});

test("voice-style surfaces render in their frame", () => {
  const m = buildModel(todo());
  const s = m.byId["j-reminders-01"].steps[1];
  assert.deepEqual(s.frames, ["phone"]);
  assert.deepEqual(m.frames, ["phone", "desk"]);
});

test("screens to build are ranked by journey frequency", () => {
  const m = buildModel(todo());
  // Date picker: weekly (4 a month). Overdue review and Share sheet: twice a month, by their rates.
  assert.deepEqual(m.toBuild.map((t) => t.name), ["Date picker", "Overdue review", "Share sheet"]);
  assert.deepEqual(m.toBuild.map((t) => t.score), [4, 2, 2]);
});

test("bad references are errors", () => {
  const d = todo();
  const j = d.journeys.find((x) => x.id === "j-tasks-03");
  j.steps[0].screen = "Nope";
  j.steps[1].actor = "ghost";
  d.journeys[1].id = d.journeys[0].id;
  d.journeys[2].group = "other";
  const { errors } = validate(d);
  assert.equal(errors.length, 4, errors.join("\n"));
});

test("unstated surface is a warning, not an error", () => {
  const { errors, warnings } = validate(todo());
  assert.equal(errors.length, 0);
  assert.ok(warnings.some((w) => w.includes("j-reminders-02") && w.includes("not stated")));
});

// A small document for the model's rules. steps: [[actor, screen, beats, extra]].
const mini = (...journeys) => ({
  version: 1, project: { name: "Mini" },
  actors: { user: { label: "User" }, agent: { label: "Agent" }, system: { label: "System" } },
  surfaces: { phone: { label: "Phone", viewport: { width: 390, height: 844 } } },
  screens: { List: { status: "built", surface: "phone", preview: "app.html" }, Add: { status: "built", surface: "phone", anchors: { save: [0, 0, 10, 10] } }, Detail: { status: "missing", surface: "phone" } },
  journeys: journeys.map((steps, i) => ({ id: `j-a-0${i + 1}`, title: "T", status: "exists", trigger: "t", outcome: "o", frequency: { cadence: "daily" },
    steps: steps.map(([actor, screen, beats, extra]) => ({ actor, action: "Do.", surface: screen === null ? null : "phone", ...(screen ? { screen } : {}), ...(beats ? { beats } : {}), ...extra })) })),
});
const warningsOf = (d) => { const r = validate(d); assert.deepEqual(r.errors, []); return r.warnings; };

test("the example is free of the step-model warnings", () => {
  assert.deepEqual(validate(todo()).warnings, ["journeys[7] (j-reminders-02).steps[1].surface: not stated"]);
});

test("trigger: a string or a list, read through triggersOf", () => {
  assert.deepEqual(triggersOf({ trigger: "A thought." }), [{ text: "A thought.", frequency: null, evidence: null }]);
  const j = { trigger: [{ text: "In a shop.", frequency: { cadence: "monthly" }, evidence: "\"Saw it.\"" }, { text: "On a podcast." }], evidence: "\"Both.\"" };
  assert.deepEqual(triggersOf(j), [{ text: "In a shop.", frequency: { cadence: "monthly" }, evidence: "\"Saw it.\"" }, { text: "On a podcast.", frequency: null, evidence: null }]);
  assert.equal(triggerText(j), "In a shop. / On a podcast.");
  assert.deepEqual(evidenceOf(j), ["\"Both.\"", "\"Saw it.\""]);
  assert.deepEqual(triggersOf({}), []);
  const m = buildModel(todo()).byId["j-tasks-01"];
  assert.equal(m.triggers.length, 2);
  assert.match(m.triggerText, /away from the desk\. \/ Someone asks/);
  assert.equal(m.quotes.length, 2);
});

test("trigger list: validation, and frequency is optional only when every trigger has one", () => {
  const d = mini([["user", "List"]]);
  const j = d.journeys[0];
  j.trigger = [{ text: "a", frequency: { cadence: "weekly" } }, { text: "b", frequency: { rate: { per: "month", times: 2 } } }];
  assert.ok(warningsOf(d).some((w) => w.includes("frequency: not used")));
  delete j.frequency;
  assert.deepEqual(validate(d).errors, []);
  delete j.trigger[1].frequency;
  assert.match(validate(d).errors.join("\n"), /frequency: required unless every trigger has a frequency/);
  j.frequency = { cadence: "weekly" };
  j.trigger = [{ text: "" }, { text: "b", frequency: { cadence: "often" }, evidence: 3 }];
  assert.equal(validate(d).errors.length, 3, validate(d).errors.join("\n"));
  j.trigger = [];
  assert.match(validate(d).errors.join("\n"), /trigger: needs at least one trigger/);
  j.trigger = 5;
  assert.match(validate(d).errors.join("\n"), /trigger: required/);
});

test("frequency: cadence or rate, the rate wins, and a trigger list sums", () => {
  assert.equal(monthlyRate({ cadence: "weekly" }), 4);
  assert.equal(monthlyRate({ cadence: "rarely", rate: { per: "month", times: 0.5 } }), 0.5);
  assert.equal(monthlyRate({ rate: { per: "year", times: 6 } }), 0.5);
  assert.equal(rateText({ per: "month", times: 0.5 }), "every other month");
  assert.equal(rateText({ per: "week", times: 0.25 }), "every 4 weeks");
  assert.equal(rateText({ per: "week", times: 3 }), "3 × a week");
  assert.equal(rateText({ per: "day", times: 1 }), "daily");
  assert.equal(rateText({ per: "month", times: 2 }), "twice a month");
  assert.equal(rateText({ per: "month", times: 0.3 }), "0.3 × a month");
  assert.deepEqual(frequencyText({ rate: { per: "month", times: 0.5 }, note: "when a stack builds up", estimated: true }), { label: "Every other month", text: "Every other month, when a stack builds up (estimate)" });
  const one = frequencyOf({ trigger: "t", frequency: { cadence: "daily", note: "several times" } });
  assert.deepEqual([one.perMonth, one.cadence, one.label, one.text, one.summed], [30, "daily", "Daily", "Daily, several times", false]);
  const rate = frequencyOf({ trigger: "t", frequency: { rate: { per: "month", times: 0.5 } } });
  assert.deepEqual([rate.perMonth, rate.cadence, rate.label], [0.5, "monthly", "Every other month"]);
  const sum = frequencyOf({ trigger: [{ text: "a", frequency: { cadence: "weekly" } }, { text: "b", frequency: { rate: { per: "month", times: 2 }, estimated: true } }], frequency: { cadence: "daily" } });
  assert.deepEqual([sum.perMonth, sum.cadence, sum.label, sum.estimated, sum.summed], [6, "weekly", "About 1.5 × a week", true, true]);
  assert.equal(sum.text, "About 1.5 × a week, across 2 triggers (part estimate)");
  // One trigger without a frequency: the journey's own frequency stands.
  const own = frequencyOf({ trigger: [{ text: "a", frequency: { cadence: "weekly" } }, { text: "b" }], frequency: { cadence: "monthly" } });
  assert.deepEqual([own.perMonth, own.summed], [1, false]);
  const d = mini([["user", "List"]]);
  d.journeys[0].frequency = { note: "sometimes" };
  assert.match(validate(d).errors.join("\n"), /frequency: needs a cadence .* or a rate/);
  d.journeys[0].frequency = { rate: { per: "fortnight", times: 1 } };
  assert.match(validate(d).errors.join("\n"), /frequency: rate must be/);
  d.journeys[0].frequency = { rate: { per: "month", times: 0 } };
  assert.equal(validate(d).errors.length, 1);
  d.journeys[0].frequency = { rate: { per: "month", times: 0.5 } };
  assert.deepEqual(validate(d).errors, []);
});

test("a rate ranks screens to build ahead of a coarser cadence", () => {
  const d = mini([["user", "Detail"]], [["user", "List"], ["user", "Add"]]);
  d.screens.Add.status = "missing"; delete d.screens.Add.anchors;
  d.journeys[0].frequency = { cadence: "rarely" };                        // 0.25 a month
  d.journeys[1].frequency = { cadence: "rarely", rate: { per: "month", times: 0.5 } };
  assert.deepEqual(buildModel(d).toBuild.map((t) => [t.name, t.score]), [["Add", 0.5], ["Detail", 0.25]]);
});

test("screen beats: validated, and screens, gaps and screens to build count them", () => {
  const d = mini([["user", "List", [{ tap: "add" }, { screen: "Add" }, { tap: "save" }, { screen: "Detail", state: { id: 1 } }]]]);
  assert.deepEqual(stepScreens(d.journeys[0].steps[0]), ["List", "Add", "Detail"]);
  const w = warningsOf(d);
  assert.ok(!w.some((x) => x.includes("not used by any step")), w.join("\n"));
  // "add" is tapped on List (has a preview, so it reports anchors); "save" on Add, where it is a fixed anchor.
  assert.ok(!w.some((x) => x.includes(".tap")), w.join("\n"));
  d.journeys[0].steps[0].beats[2] = { tap: "nope" };
  assert.ok(warningsOf(d).some((x) => x.includes('beats[2].tap: anchor "nope" is not in screens.Add.anchors')));
  const m = buildModel(d), j = m.journeys[0];
  assert.deepEqual(j.steps[0].screens.map((x) => x.name), ["List", "Add", "Detail"]);
  assert.deepEqual(j.steps[0].missing, ["Detail"]);
  assert.equal(j.steps[0].kind, "preview");   // the screen it starts on
  assert.equal(j.gaps, 1);
  assert.equal(j.walkable, false);
  assert.deepEqual(m.toBuild.map((t) => [t.name, t.steps]), [["Detail", 1]]);
  assert.deepEqual(screenUsers(m, "Add").map((x) => x.id), ["j-a-01"]);
  d.journeys[0].steps[0].beats[1] = { screen: "Nowhere" };
  assert.match(validate(d).errors.join("\n"), /beats\[1\]\.screen: "Nowhere" is not in screens/);
});

test("warnings: steps that could merge, hold-only beats, off-app steps", () => {
  // Same actor, same screen, twice in a row.
  let w = warningsOf(mini([["user", "List"], ["user", "List"]]));
  assert.ok(w.some((x) => /steps\[1\]: same actor and screen \("List"\)/.test(x)), w.join("\n"));
  // Not when the step before moves on to another screen, or the actor differs.
  w = warningsOf(mini([["user", "List", [{ tap: "add" }, { screen: "Add" }]], ["user", "Add", [{ tap: "save" }, { screen: "List" }]], ["agent", "List"]]));
  assert.ok(!w.some((x) => x.includes("same actor")), w.join("\n"));
  // The system answering the user on the screen the user's step ended on.
  w = warningsOf(mini([["user", "List", [{ tap: "add" }, { screen: "Add" }]], ["system", "Add"]]));
  assert.ok(w.some((x) => /steps\[1\]: the system answers user's step on the same screen \("Add"\).*"response"/.test(x)), w.join("\n"));
  // Not a system step first, and not a system step elsewhere.
  w = warningsOf(mini([["system", "List"], ["user", "List"], ["system", null]]));
  assert.ok(!w.some((x) => x.includes("system answers") || x.includes("same actor")), w.join("\n"));
  // Only holds.
  w = warningsOf(mini([["user", "List", [{ hold: 800 }]], ["user", "Add", [{ hold: 300 }, { tap: "save" }]]]));
  assert.deepEqual(w.filter((x) => x.includes("only holds")).length, 1);
  assert.ok(w.some((x) => x.includes("steps[0].beats: only holds")));
  // A background step is the system's.
  w = warningsOf(mini([["user", null], ["agent", null], ["system", null], ["user", "List"]]));
  assert.deepEqual(w.filter((x) => x.includes("null is for background steps by the system")).map((x) => /steps\[(\d)\]/.exec(x)[1]), ["0", "1"]);
});

test("warning: two journeys that walk the same path", () => {
  const path = (text) => [["user", "List", [{ hold: 400 }, { tap: "add" }, { screen: "Add", state: { title: "" } }, { type: text, into: "title" }]], ["user", "Add", [{ tap: "save" }, { screen: "List", state: { added: text } }]]];
  let w = warningsOf(mini(path("Dune"), path("Piranesi")));
  assert.ok(w.some((x) => /^journeys\[1\] \(j-a-02\): walks the same path as j-a-01/.test(x)), w.join("\n"));
  assert.equal(pathSignature(mini(path("Dune")).journeys[0]), pathSignature(mini(path("Piranesi")).journeys[0]));
  // A different tap target is a different path.
  const other = path("Dune"); other[1][2][0] = { tap: "cancel" };
  w = warningsOf(mini(path("Dune"), other));
  assert.ok(!w.some((x) => x.includes("same path")), w.join("\n"));
  // Too little to tell: no screens, or no taps, typing or screen changes.
  assert.equal(pathSignature(mini([["user", "List"], ["user", "Add"]]).journeys[0]), null);
  assert.equal(pathSignature(mini([["system", null]]).journeys[0]), null);
  w = warningsOf(mini([["user", "List"], ["agent", "Add"]], [["user", "List"], ["agent", "Add"]]));
  assert.ok(!w.some((x) => x.includes("same path")), w.join("\n"));
});

test("response and fixtures are validated", () => {
  const d = mini([["user", "List", null, { response: "The list opens." }]]);
  d.fixtures = { books: [{ title: "Dune" }] };
  assert.deepEqual(validate(d).errors, []);
  d.journeys[0].steps[0].response = 5;
  d.fixtures = [];
  assert.equal(validate(d).errors.length, 2, validate(d).errors.join("\n"));
  assert.equal(todo().fixtures, undefined);   // the example keeps its data in its app (examples/todo/app/data.js)
});

test("the single-file schema matches the journey and project schemas", async () => {
  const read = async (f) => JSON.parse(await readFile(new URL(`../schema/${f}`, import.meta.url), "utf8"));
  const [all, journey, project] = await Promise.all(["journeys.schema.json", "journey.schema.json", "project.schema.json"].map(read));
  const { $schema, ...jp } = journey.properties;
  assert.deepEqual(all.$defs.journey.properties, jp);
  assert.deepEqual(all.$defs.journey.required, journey.required);
  assert.deepEqual(all.$defs.journey.anyOf, journey.anyOf);
  for (const k of Object.keys(journey.$defs)) assert.deepEqual(all.$defs[k], journey.$defs[k], k);
  const { journeys, ...pp } = all.properties;
  assert.deepEqual(pp, project.properties);
});

test("start: shape errors, and warnings when the first route's parameters and start.params do not match", () => {
  const d = todo();
  const j = d.journeys.find((x) => x.id === "j-tasks-01");
  const mine = (list) => list.filter((m) => m.includes("(j-tasks-01)") && m.includes("start"));
  // No start and no parameters: nothing to say. buildModel hands the start over as written.
  assert.deepEqual(mine(validate(d).warnings), []);
  assert.equal(buildModel(d).byId["j-tasks-01"].start, undefined);
  j.start = { seed: "busy-day", storage: { tasks: [] } };
  assert.deepEqual([validate(d).errors, mine(validate(d).warnings)], [[], []]);
  assert.deepEqual(buildModel(d).byId["j-tasks-01"].start, j.start);
  // The first screen's route has a parameter and start.params has no value for it.
  d.screens.Today.route = "/lists/:list/today";
  let w = mine(validate(d).warnings);
  assert.equal(w.length, 1, w.join("\n"));
  assert.match(w[0], /first screen "Today" has the route \/lists\/:list\/today and start\.params has no "list"/);
  delete j.start;
  assert.equal(mine(validate(d).warnings).length, 1);   // the same with no start at all
  j.start = { params: { list: "home" } };
  assert.deepEqual(mine(validate(d).warnings), []);
  // A value for a parameter the route does not have.
  j.start.params.id = 4;
  w = mine(validate(d).warnings);
  assert.equal(w.length, 1, w.join("\n"));
  assert.match(w[0], /start\.params\.id: the first screen "Today" has no ":id" in its route/);
  assert.deepEqual(validate(d).errors, []);
  // Shape.
  j.start = { params: { list: {} }, seed: "", storage: [], fixture: "x" };
  assert.equal(mine(validate(d).errors).length, 4, validate(d).errors.join("\n"));
  j.start = "reading-02";
  assert.equal(mine(validate(d).errors).length, 1);
  delete j.start;
  d.app = { seedParam: 5 };
  assert.match(validate(d).errors.join("\n"), /app\.seedParam: must be a string/);
});

test("a changed start makes a run stale", async () => {
  const { journeyHash } = await import("../src/model.js");
  const j = todo().journeys[0];
  const before = journeyHash(j);
  assert.notEqual(journeyHash({ ...j, start: { seed: "a" } }), before);
  assert.notEqual(journeyHash({ ...j, start: { seed: "a" } }), journeyHash({ ...j, start: { seed: "b" } }));
});

test("a type beat into another field with no tap before it warns; the example does not", () => {
  const typing = (doc) => validate(doc).warnings.filter((m) => /types into/.test(m));
  const d = todo();
  assert.deepEqual(typing(d), []);
  const s = d.journeys.find((x) => x.id === "j-tasks-01").steps[0];
  s.beats.push({ type: "Tuesday", into: "due" });
  const w = typing(d);
  assert.equal(w.length, 1, w.join("\n"));
  assert.match(w[0], /types into "due" after "draft" with no tap between them/);
  // A tap between them, or the same field again, is fine; so is the first type beat of a step whatever its field.
  s.beats.splice(s.beats.length - 1, 0, { tap: "due" });
  assert.deepEqual(typing(d), []);
  s.beats = [{ type: "a", into: "title" }, { hold: 100 }, { type: "b", into: "title" }, { tap: "x" }, { type: "c" }, { type: "d", into: "draft" }];
  assert.deepEqual(typing(d), []);
});

test("colorScheme: light or dark, on a surface with a viewport", () => {
  const d = todo();
  d.surfaces.phone.colorScheme = "dark";
  d.surfaces.desk.colorScheme = "light";
  assert.deepEqual(validate(d).errors, []);
  assert.equal(colorSchemeOf(d, "phone"), "dark");
  assert.equal(colorSchemeOf(d, "desk"), "light");
  delete d.surfaces.desk.colorScheme;
  assert.equal(colorSchemeOf(d, "desk"), "light", "light is the default");
  for (const bad of ["auto", "Dark", "", null, true]) {
    d.surfaces.phone.colorScheme = bad;
    assert.deepEqual(validate(d).errors, ['surfaces.phone.colorScheme: must be "light" or "dark"'], JSON.stringify(bad));
  }
  d.surfaces.phone.colorScheme = "dark";
  // A surface that renders inside another frame is shown in that frame's scheme: it cannot have its own.
  const inner = Object.keys(d.surfaces).find((id) => d.surfaces[id].frame);
  d.surfaces[inner].colorScheme = "light";
  assert.deepEqual(validate(d).errors, [`surfaces.${inner}.colorScheme: set it on "${d.surfaces[inner].frame}", the surface this one renders inside`]);
  delete d.surfaces[inner].colorScheme;
  d.surfaces.email = { label: "Email", colorScheme: "dark" };
  assert.deepEqual(validate(d).errors, ["surfaces.email.colorScheme: needs a viewport"]);
});

test("colorScheme is in both schemas", async () => {
  for (const f of ["project", "journeys"]) {
    const s = JSON.parse(await readFile(new URL(`../schema/${f}.schema.json`, import.meta.url), "utf8"));
    assert.deepEqual(s.properties.surfaces.additionalProperties.properties.colorScheme.enum, ["light", "dark"], f);
  }
});
