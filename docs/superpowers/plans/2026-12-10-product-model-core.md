# Product model core (plan 1 of 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load the new product model (`project.json` plus `use-cases/*.json`) and compute all of its derived data in JavaScript: scenarios, the walk, candidates, status, product questions, unreached and uncaused, layers, coverage, and validation. Expose it through `journeys validate`, `journeys status` and a new `journeys coverage`.

**Architecture:** A new folder `src/product/` holds pure functions, shared later by the CLI, `serve` and the explorer. It is a port of the reference script `docs/superpowers/stress/derive7.py`, which the stress tests used. Golden files produced by that script pin the port: for 8 stress models the JS output must deep-equal the script's JSON. The old journey code (`src/model.js`, the explorer) stays untouched until plan 3 replaces it. The CLI picks the new code when the folder has `use-cases/`.

**Tech Stack:** Node 18+, ES modules, `node:test`, no npm dependencies. Python 3 only to regenerate golden files (developer tool, not shipped).

**Spec:** `docs/superpowers/specs/2026-12-09-product-model-design.md` (revision 7). Read "The model", "Derived data" and "CLI and skills" before starting.

## The four plans

The spec covers four subsystems. Each plan gives working, testable software on its own.

1. **Product model core (this plan).** Derived data and the CLI.
2. **Editing, queue and drafts.** `serve` edit endpoint, conflict check, `history.jsonl`, `.serve-state.json`, SSE; `journeys queue` (claim by rename, heartbeat, re-queue cap); the draft op engine (apply, stale per op, groups, accept the rest, undo); `journeys history`; the `work` skill.
3. **Explorer rebuild.** Vendored Preact + htm; Inbox, Coverage, History, Use cases, Use case (Definition, Walkthrough, Map), Objects, Object, Screens, Screen, Conditions; the todo example rewritten; `init`, `export`, `drift`, `check`, `build`, `comments` moved to the new model on the main scenario; old journey code and `split`, `join`, `batch`, `build --compare` removed.
4. **Skills and dogfood.** `author` and `interview` for use cases (the modelling guide, the extension pass), `review` for extension comments, and Journeys modelled in `.journeys/` at the repo root.

Plans 2–4 are written when the previous plan lands, so they can use its real interfaces.

## Global Constraints

- Node 18+, no npm dependencies, ES modules loaded directly (no build step).
- All derived data is computed, never stored (spec: "All derived data is computed in `src/model.js` … never stored"; here `src/product/`, which replaces `src/model.js` in plan 3).
- Pure functions: nothing in `src/product/` except `load.js` touches the file system. Inputs are never mutated: `createModel` deep-clones the use cases before filling defaults.
- Message strings in `warnings`, `refErrors`, `unreached` and `uncaused` match `derive7.py` character for character (the golden tests compare them).
- Key formats are exactly the spec's: `object:<o>:<s>`, `reverse:<o>:<t>><c>`, `after:<o>:<s>`, `race:<o>:<s>`, `edit:<o>`, `condition:<c>` / `condition:<c>=<v>`, `variant:<n>:<v>`, `silent:<p>@<step>`, `agent:<a>@<step>`, `external:<a>@<step>` / `external:<a>`, `permission:<r>@<step>`, `input:<f>@<step>`, `limit:<id>@<step>`, `backout@<step>`, `screen:<sc>:<st>`.
- Status order: decision, then handled, then rule, then open. A written extension beats a rule; a decision beats both.
- Position links are suggestions only: they never set `handled`, and the extension stays unpredicted.
- Where `derive7.py` and the spec disagree, the spec wins: fix `derive7.py` to match, regenerate the golden files in the same commit, and say so in the commit message.

## Review Focus

1. **A broken use case file** (bad JSON, or a file name that differs from its `id`) is reported in `problems`; every other use case still derives, and the CLI exits 1. Test: Task 2, `load reports a bad file and keeps the rest`.
2. **Dangling or circular references** (`at` to a missing step, `rejoin` to a missing id, `include` of a missing use case, a use case that includes itself, a rejoin loop) give `refErrors` and never hang or throw. Test: Task 3, `scenarios survive cycles and missing targets`.
3. **A layer-0 model** (titles and actions only: no screens, personas, objects or ids) derives scenarios with no candidates and no errors. Test: Task 6, `a layer-0 model derives with no candidates`.
4. **Inserting a step in a model without stored step ids** shifts the default ids (`s1`, `s2`, …), so decisions keyed to them silently point at the wrong step. `validate` must report every decision and `answers` key that is no longer a candidate. Test: Task 8, `edits that move ids are reported`.
5. **Rule patterns with characters other than `*`** (`external:carrier@*`, a key containing `?` or `[`) match by the spec's patterns only: `*` is the only wildcard; `?` and `[` are literal. Test: Task 5, `rule patterns treat only * as a wildcard`.

---

### Task 1: Stress fixtures and golden files

**Files:**
- Create: `test/fixtures/stress/<name>/.journeys/` for 8 models, copied from `docs/superpowers/stress/`: `calculator` (from `holdout-1/calculator/.journeys`), `clinic` (`clinic-C/.journeys`), `habit` (`holdout-2/habit/L4/.journeys`), `parking` (`holdout-3/parking/L4/.journeys`), `bank` (`holdout-3/bank/L4/.journeys`), `journeys-self` (`journeys-self-v3/.journeys`), `gap` (`gap-v3/.journeys`), `rstudio` (`rstudio-v3/.journeys`)
- Create: `test/fixtures/stress/<name>/golden-raw.json` and `golden.json`
- Create: `tools/golden.sh`
- Create: `test/helpers/golden.js`
- Test: `test/golden.test.js`

**Interfaces:**
- Produces: `FIXTURES: string[]` (the 8 names); `readFixture(name) → Promise<{ project: object, useCases: object[] }>` (use cases sorted by file name, as the script does); `readGolden(name, { raw }) → Promise<object>`.

- [ ] **Step 1: Copy the 8 models** into `test/fixtures/stress/<name>/.journeys/`, keeping only `project.json` and `use-cases/`. Check with `ls test/fixtures/stress/*/.journeys/use-cases | head`.

- [ ] **Step 2: Write `tools/golden.sh`**: for each fixture, run `python3 docs/superpowers/stress/derive7.py test/fixtures/stress/$n/.journeys --raw --json test/fixtures/stress/$n/golden-raw.json`, then the same without `--raw` into `golden.json`. Run it. Expected: 16 JSON files, each with top-level keys `conditionQuestions, refErrors, screenQuestions, uncaused, unreached, useCases, warnings`.

- [ ] **Step 3: Write the helper and a smoke test**

```js
test("every fixture has a model and both golden files", async () => {
  assert.equal(FIXTURES.length, 8);
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    assert.ok(project && useCases.length > 0, n);
    const g = await readGolden(n, { raw: true });
    assert.deepEqual(Object.keys(g.useCases).sort(), useCases.map((u) => u.id).sort(), n);
  }
});
```

- [ ] **Step 4: Run** `node --test test/golden.test.js`. Expected: PASS.

- [ ] **Step 5: Commit** `git add test/fixtures/stress tools/golden.sh test/helpers test/golden.test.js && git commit -m "test: stress fixtures and golden files from derive7"`

---

### Task 2: Loader and model

**Files:**
- Create: `src/product/load.js`, `src/product/model.js`
- Test: `test/product-model.test.js`

**Interfaces:**
- Consumes: `readFixture` (Task 1).
- Produces:
  - `isProductDir(dir: string) → Promise<boolean>`: true when `dir/use-cases/` exists. `dir` is the `.journeys` folder that `locate()` in `src/store.js` returns.
  - `loadProduct(dir) → Promise<{ project, useCases, sources: Record<string,string>, problems: string[] }>`. `sources.project` and `sources[<uc id>]` are file paths. `problems` holds `<file>: <message>` for bad JSON, and `<file>: file name must be <id>.json`.
  - `createModel(project, useCases) → Model`, where `Model` is `{ project, ucs: Map<id, uc>, personas, actors, screens, objects, conditions, rules, goals, surfaces: string[], productExtensions: object[], takers: Map<"<type>:<state>", Set<actor>>, warnings: string[], kindOf(actor) → "persona"|"agent"|"external"|"timer"|"person"|"system"|"unknown", defaultState(screen) → string|null }`.
  - Helpers exported from `model.js`: `normState(s)` (`undefined`/`null` → `"none"`), `objType(ref)` (strips `#instance`), `causesOf(transition) → Set<string>` (default `"actor"`; a list stays a list).

- [ ] **Step 1: Write the failing tests**

```js
test("load reports a bad file and keeps the rest", async () => {
  // temp dir: project.json, use-cases/uc-a-01.json (valid), uc-a-02.json ("{"), uc-a-03.json with id "uc-x"
  const r = await loadProduct(dir);
  assert.deepEqual(r.useCases.map((u) => u.id), ["uc-a-01", "uc-x"]);
  assert.equal(r.problems.length, 2);
  assert.match(r.problems[1], /file name must be uc-x\.json/);
});

test("defaults: ids, actor, screen and surface follow the spec table", () => {
  const m = createModel(
    { personas: { sam: {} }, surfaces: { phone: {} }, screens: { List: { surface: "phone" } } },
    [{ id: "uc-a-01", title: "T", steps: [{ action: "a", screen: "List" }, { action: "b" }, { actor: "system", response: "c" }],
       extensions: [{ id: "x", at: "s2", when: "w", steps: [{ action: "d" }], end: { rejoin: "next" } }] }]);
  const u = m.ucs.get("uc-a-01");
  assert.deepEqual(u.steps.map((s) => [s.id, s.actor, s.screen, s.surface]),
    [["s1", "sam", "List", "phone"], ["s2", "sam", "List", "phone"], ["s3", "system", "List", "phone"]]);
  assert.deepEqual([u.extensions[0].steps[0].id, u.extensions[0].steps[0].actor], ["x.1", "sam"]);
  assert.equal(m.kindOf("sam"), "persona");
  assert.equal(m.kindOf("patient#other"), "unknown");
  assert.equal(m.kindOf(undefined), "system");
});

test("createModel does not mutate its input", () => {
  const ucs = [{ id: "uc-a-01", steps: [{ action: "a" }] }];
  createModel({}, ucs);
  assert.equal(ucs[0].steps[0].id, undefined);
});
```

- [ ] **Step 2: Run** `node --test test/product-model.test.js`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `load.js`**, reading `project.json` and `use-cases/*.json` sorted by file name. Use the same error wording as `src/store.js` `load()`.

- [ ] **Step 4: Implement `model.js`.** Port `Model.__init__`, `kind`, `default_state` and `apply_defaults` from `derive7.py`, including `takers` and the use case `personas` default (the goal's personas, else the only persona). An extension's first step takes the actor, surface and screen of its `at` step: the `at` step's `screen`, or where it ends for `mode: after`.

- [ ] **Step 5: Run** the tests. Expected: PASS.

- [ ] **Step 6: Commit** `git commit -m "feat(product): load the model and fill defaults"`

---

### Task 3: Scenarios and the walk

**Files:**
- Create: `src/product/scenarios.js`
- Test: `test/product-scenarios.test.js`

**Interfaces:**
- Consumes: `Model`, `normState`, `objType` (Task 2).
- Produces:
  - `mainSteps(uc) → Step[]` and `extSteps(ext) → Step[]` (dict steps only);
  - `resolveAt(uc, at) → { container: "main" | Extension, index: number } | null`. `at` may be a step id, an extension step id, `"*"`, `"a..b"`, a list (first member), or a 1-based number;
  - `scenarios(uc) → Array<{ id: string, steps: Step[] }>`: `"main"` first, then one per extension. An extension with `start.objects` gets a marker step `{ _set: <objects> }` before its first step;
  - `screensOf(step, { views = true } = {}) → Array<[screen, state | null]>`;
  - `walk(model, uc, steps, onTrans?) → Record<instance, state>`. `onTrans(step, instance, from, to)` is called for every transition, including those inside an `include` (`from`/`to` limit the included steps). A `from` that disagrees with the walked state pushes the warning `"<uc> <step>: <inst> is <cur>, step says from <from>"` onto `model.warnings`.

- [ ] **Step 1: Write the failing tests**

```js
test("scenarios match the golden files", async () => {
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const m = createModel(project, useCases);
    const g = await readGolden(n, { raw: true });
    for (const u of m.ucs.values())
      assert.deepEqual(scenarios(u).map((s) => [s.id, s.steps.filter((x) => !x._set).map((x) => x.id)]),
        g.useCases[u.id].scenarios.map(([id, ids]) => [id, ids.filter((x) => x !== undefined && x !== null)]), `${n} ${u.id}`);
  }
});

test("rejoin next, retry, a step id, and mode after", () => {
  // main s1 s2 s3; ext a at s2 rejoin next; ext b at s2 rejoin retry; ext c at s3 rejoin s1; ext d at s2 mode after, end outcome
  assert.deepEqual(ids(sc.a), ["s1", "a.1", "s3"]);
  assert.deepEqual(ids(sc.b), ["s1", "b.1", "s2", "s3"]);
  assert.deepEqual(ids(sc.c), ["s1", "s2", "c.1", "s1", "s2", "s3"]);
  assert.deepEqual(ids(sc.d), ["s1", "s2", "d.1"]);
});

test("scenarios survive cycles and missing targets", () => {
  // ext x at "nope"; ext y rejoins its own step y.1; a use case that includes itself
  assert.doesNotThrow(() => scenarios(u));
  assert.doesNotThrow(() => walk(m, self, mainSteps(self)));
});
```

(Golden `scenarios` lists step ids; marker steps have no id, hence the filter.)

- [ ] **Step 2: Run** `node --test test/product-scenarios.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**, porting `resolve_at`, `tail`, `follow_end`, `prefix`, `scenarios`, `screens_of` and `walk` from `derive7.py`. Keep its depth caps (8 for tails and prefixes, 4 for includes): they are what stops cycles.

- [ ] **Step 4: Run** the tests. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat(product): scenarios and the object walk"`

---

### Task 4: Candidates

**Files:**
- Create: `src/product/candidates.js`
- Test: `test/product-candidates.test.js`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
  - `candidates(model, uc) → Map<key, { key, kind, anchor, question }>`. Every kind in the spec's candidate table, made once per use case at its first anchor. `kind` is the key's prefix (`object`, `reverse`, `after`, `race`, `edit`, `condition`, `variant`, `silent`, `agent`, `external`, `permission`, `input`, `limit`, `backout`). Bound screen states ask their `when` key. Screen questions are not here unless `{ perUseCaseScreens: true }` is passed (default false).
  - `extAnswers(model, uc | null, ext) → Set<key>`: the keys an extension's first step, `on`, `start` and `answers` show, as in spec "Status" rule 2, including `edit:` for a self-transition, every transition of the first step, and the confirm and prompt look-ahead that skips the main path's own states.
  - `objTransFrom(model, type, state) → Transition[]` (`*` matches any non-final state not in `except`); `ucSurfaces(uc) → Set<string>`.

- [ ] **Step 1: Write the failing tests**

```js
test("candidate keys, kinds and anchors match the golden files", async () => {
  for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const m = createModel(project, useCases);
    const g = await readGolden(n, { raw: true });
    for (const u of m.ucs.values())
      assert.deepEqual([...candidates(m, u).values()].map(({ key, kind, anchor }) => ({ key, kind, anchor })).sort(byKey),
        g.useCases[u.id].candidates.map(({ key, kind, anchor }) => ({ key, kind, anchor })), `${n} ${u.id}`);
  }
});

test("a self-transition asks edit:, never object:", () => {
  // object loan: active->active (actor), active->returned; main step renews (active->active) then returns
  const keys = [...candidates(m, u).keys()];
  assert.ok(keys.includes("edit:loan"));
  assert.ok(!keys.includes("object:loan:active"));
});

test("backout only on a person's step", () => {
  // step 1 sam on a confirm screen; step 2 actor clock on a confirm screen
  assert.deepEqual([...candidates(m, u).keys()].filter((k) => k.startsWith("backout")), ["backout@s1"]);
});

test("limits: a step's checks ask limit:<id>@<step>", () => {
  // project.limits.max-stay; step s2 checks ["max-stay"]
  assert.ok(candidates(m, u).has("limit:max-stay@s2"));
});
```

- [ ] **Step 2: Run** `node --test test/product-candidates.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**, porting `candidates`, `obj_trans_from`, `uc_surfaces` and `ext_answers` from `derive7.py`, section by section: the object walk (other ways out, while held, already moved, not yet, race, there is none, already exists), take it back, afterwards, conditions with `ask: "per-use-case"` only, variants, the actor-driven keys (silent, agent, external with `askOnce`, permission, backout, limit, input), then bound screen states.

- [ ] **Step 4: Run** the tests. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat(product): derive candidates"`

---

### Task 5: Status, product questions and suggestions

**Files:**
- Create: `src/product/status.js`, `src/product/questions.js`
- Test: `test/product-status.test.js`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `ruleMatches(rule, key) → boolean`: `decides` is a key or a pattern in which only `*` is a wildcard (matches any run of characters).
  - `ruleApplies(rule, uc, surfaces) → boolean`: every given `appliesTo` field (`groups`, `goals`, `useCases`, `surfaces`) must match. The group is read from `uc.group`, else from the id `uc-<group>-<nn>`.
  - `screenQuestions(model, { raw }) → Record<"screen:<sc>:<st>", status>` and `conditionQuestions(model, { raw }) → Record<"condition:…", status>`, where status is one of `open`, `handled`, `rule`, `not-applicable`, `elsewhere`. Condition question order: a decision in `project.decisions`, then a product-wide extension, then a rule with no `appliesTo`. An extension `on` the condition in one use case does not answer it.
  - `statusOf(model, uc, cands, { raw, screenKeys, conditionKeys }) → { unpredicted: Extension[], suggestions: Record<extId, key[]>, screenOnly: extId[], stale: key[] }`. It sets `status` (and `ext` or `rule`, when there is one) on every candidate entry in `cands`. With `raw`, decisions and rules are ignored. A decision key starting `extension:` is never stale. An `answers` key that is not asked here pushes `"<uc> <ext>: answers <key>, which is not asked here"` onto `model.warnings`.

- [ ] **Step 1: Write the failing tests**

```js
test("status, unpredicted, suggestions and product questions match the golden files, raw and decided", async () => {
  for (const raw of [true, false]) for (const n of FIXTURES) {
    const d = deriveForTest(n, { raw });   // test-local: createModel + screenQuestions + conditionQuestions + candidates + statusOf
    const g = await readGolden(n, { raw });
    assert.deepEqual(d.screenQuestions, g.screenQuestions, n);
    assert.deepEqual(d.conditionQuestions, g.conditionQuestions, n);
    for (const [id, u] of Object.entries(g.useCases)) {
      assert.deepEqual(d.useCases[id].candidates.map((c) => [c.key, c.status]), u.candidates.map((c) => [c.key, c.status]), `${n} ${id}`);
      for (const f of ["unpredicted", "suggestions", "screenOnly", "stale"]) assert.deepEqual(d.useCases[id][f], u[f], `${n} ${id} ${f}`);
    }
  }
});

test("a suggestion never handles a key", () => {
  // step s2 by alex after sam (silent:alex@s2); extension x at s2 whose first step shows nothing derivable
  const r = statusOf(m, u, cands, { raw: true, screenKeys: new Set(), conditionKeys: new Set() });
  assert.equal(cands.get("silent:alex@s2").status, "open");
  assert.deepEqual(r.suggestions, { x: ["silent:alex@s2"] });
  assert.deepEqual(r.unpredicted.map((e) => e.id), ["x"]);
});

test("decision beats extension beats rule", () => { /* one key each way; assert "not-applicable", "handled", "rule" */ });

test("rule patterns treat only * as a wildcard", () => {
  assert.ok(ruleMatches({ decides: "external:carrier@*" }, "external:carrier@ship"));
  assert.ok(!ruleMatches({ decides: "input:a?" }, "input:ab"));
  assert.ok(ruleMatches({ decides: "input:a?" }, "input:a?"));
});

test("one extension on a condition does not close the product question", () => {
  // condition offline, surfaces [phone]; one use case has an extension on condition:offline
  assert.equal(conditionQuestions(m, { raw: true })["condition:offline"], "open");
});
```

- [ ] **Step 2: Run** `node --test test/product-status.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**, porting `rule_applies`, `rule_matches`, `status`, `screen_questions` and `cond_questions`. Write `ruleMatches` without `fnmatch`: escape every regex character, then turn `\*` into `.*`, anchored at both ends. (The reference uses `fnmatch`, which also treats `?` and `[` as wildcards; the spec does not. If a fixture's golden output changes because of this, fix `derive7.py` to match and regenerate.)

- [ ] **Step 4: Run** the tests. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat(product): status, suggestions and product questions"`

---

### Task 6: Reach, references, layers, and `derive()`

**Files:**
- Create: `src/product/reach.js`, `src/product/index.js`
- Modify: `package.json` (add `"./product": "./src/product/index.js"` to `exports`)
- Test: `test/product-derive.test.js`

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces:
  - `reach(model) → { unreached: string[] /* "<screen>:<state>" */, uncaused: string[] /* "<object>:<from>><to>" */ }`;
  - `refErrors(model) → string[]`;
  - `layersOf(model, uc) → string[]`, ordered: `"sketch"` always, then `screens`, `people`, `objects`, `conditions`, each when present as in the spec's layer table. `conditions` only when the use case has `start.conditions`, an extension `on` a condition, or a condition with `ask: "per-use-case"` exists;
  - `derive(project, useCases, { raw = false } = {}) → Derived`, shaped exactly like a golden file: `{ useCases: { [id]: { candidates: [{ key, kind, anchor, status }] /* sorted by key */, unpredicted, suggestions, screenOnly, stale, scenarios: [[id, stepIds]], layers } }, screenQuestions, conditionQuestions, unreached, uncaused, refErrors, warnings }`, with every array sorted as the golden files sort it;
  - `coverage(derived, ucId?) → { extensions, open, dismissed, unpredicted }` for one use case, or summed over all when `ucId` is omitted. `dismissed` counts `not-applicable`, `elsewhere` and `rule`. Needs `useCases`' extension counts, so `derive` also stores `extensions: number` per use case (outside the golden comparison).

- [ ] **Step 1: Write the failing tests**

```js
const strip = ({ extensions, ...u }) => u;
test("derive deep-equals the golden files", async () => {
  for (const raw of [true, false]) for (const n of FIXTURES) {
    const { project, useCases } = await readFixture(n);
    const d = derive(project, useCases, { raw });
    d.useCases = Object.fromEntries(Object.entries(d.useCases).map(([k, u]) => [k, strip(u)]));
    assert.deepEqual(d, await readGolden(n, { raw }), `${n} raw=${raw}`);
  }
});

test("a layer-0 model derives with no candidates", () => {
  const d = derive({}, [{ id: "uc-a-01", title: "Tip", steps: [{ action: "Enter the bill." }, { action: "Read the tip." }],
    extensions: [{ id: "zero", at: "s1", when: "Bill is 0.", steps: [{ action: "See 0." }], end: { outcome: "success" } }] }]);
  const u = d.useCases["uc-a-01"];
  assert.deepEqual(u.candidates, []);
  assert.deepEqual(u.layers, ["sketch"]);
  assert.deepEqual(u.unpredicted, ["zero"]);
  assert.deepEqual(d.refErrors, []);
});

test("coverage counts", async () => {
  const { project, useCases } = await readFixture("parking");
  const c = coverage(derive(project, useCases), "uc-park-02");
  assert.equal(typeof c.open, "number");
  assert.equal(c.extensions, useCases.find((u) => u.id === "uc-park-02").extensions.length);
});
```

- [ ] **Step 2: Run** `node --test test/product-derive.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement** `reach.js` (port `reach`, `ref_errors`, `layers`) and `index.js` (`derive` and `coverage`, re-exporting `createModel`, `loadProduct`, `isProductDir`). In `derive`, compute screen and condition questions before per-use-case status, because status needs their keys.

- [ ] **Step 4: Run** `node --test`. Expected: all PASS, the old suite included.

- [ ] **Step 5: Commit** `git commit -m "feat(product): derive() with reach, layers and coverage"`

---

### Task 7: Scenario cases the reference script lacks

The spec asks for these and `derive7.py` does not do them. Extend both together.

**Files:**
- Modify: `src/product/scenarios.js`, `docs/superpowers/stress/derive7.py`
- Regenerate: the golden files (`tools/golden.sh`)
- Test: `test/product-scenarios.test.js`

**Interfaces:**
- Produces: `scenarios(uc, { productExtensions = [] } = {})`. Scenario ids: `"<ext>"`; `"<ext>@<step>"` for each member of a list `at`; `"*<id>"` for a product-wide extension, which leaves at the use case's first step.

- [ ] **Step 1: Write the failing tests**

```js
test("a list at gives one scenario per member", () => {
  // ext x at ["s1", "s3"], rejoin next
  assert.deepEqual(scenarios(u).map((s) => s.id), ["main", "x@s1", "x@s3"]);
  assert.deepEqual(ids(byId["x@s3"]), ["s1", "s2", "x.1"]);
});
test("a nested extension's scenario includes its parent's path", () => {
  // ext a at s2 (steps a.1 a.2, end failure); ext b at a.2, rejoin next
  assert.deepEqual(ids(byId.b), ["s1", "a.1", "b.1", "a.2"]);
});
test("a product-wide extension makes one scenario in each use case it applies to", () => {
  assert.ok(scenarios(u, { productExtensions: [crash] }).some((s) => s.id === "*crash"));
});
test("include from/to plays only that part of the sub-function", () => { /* walk end states reflect only s2..s3 of the sub-function */ });
```

- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** in JS and in `derive7.py` (`scenarios(u, pw)` and its callers). Run `tools/golden.sh`.
- [ ] **Step 4: Run** `node --test`. Expected: all PASS. Read `git diff --stat test/fixtures/stress`: only `scenarios` arrays (and counts that follow from them) may change.
- [ ] **Step 5: Commit** `git commit -m "feat(product): list, nested and product-wide scenarios (derive7.py updated to match)"`

---

### Task 8: `validateProduct`

**Files:**
- Create: `src/product/validate.js`
- Test: `test/product-validate.test.js`

**Interfaces:**
- Consumes: `createModel`, `derive`, `refErrors`, `resolveAt` (Tasks 2–6).
- Produces: `validateProduct(project, useCases) → { errors: string[], warnings: string[] }`.
  - **Errors** (each begins `<file id>: `, where `project` or a use case id names the file to fix): every `refErrors` entry, plus unknown goal, persona, role, screen state, object state, `include`, `continues` or `elsewhere` target, rule `appliesTo` reference, and bad `at`, `rejoin` or `when`.
  - **Warnings:** a decision on a key that is no longer a candidate (`stale`); an `answers` or `on` key that is not derived; a rule that matches no candidate anywhere; a range or `repeat` whose ends are in the wrong order; a rejoin that goes backward; a walk `from` mismatch; unreached states; uncaused transitions; a goal with no use case; a condition with no scope; a step with no stored `id` ("ids are written on first save; decisions on it may move").

- [ ] **Step 1: Write the failing tests**

```js
test("every fixture validates with no errors", async () => {
  for (const n of FIXTURES) { const { project, useCases } = await readFixture(n);
    assert.deepEqual(validateProduct(project, useCases).errors, [], n); }
});

test("edits that move ids are reported", async () => {
  const { project, useCases } = await readFixture("parking");
  const u = structuredClone(useCases.find((x) => x.id === "uc-park-01"));
  const keyed = Object.keys(u.decisions || {}).filter((k) => /@/.test(k));
  u.steps.splice(1, 0, { id: "inserted", action: "New step." });        // insert
  [u.steps[2], u.steps[3]] = [u.steps[3], u.steps[2]];                   // reorder
  const { warnings } = validateProduct(project, useCases.map((x) => x.id === u.id ? u : x));
  const d = derive(project, useCases.map((x) => x.id === u.id ? u : x));
  const asked = new Set(d.useCases[u.id].candidates.map((c) => c.key));
  for (const k of keyed) assert.ok(asked.has(k) || warnings.some((w) => w.includes(k)), k);
});

test("unknown references are errors naming the file", () => {
  // uc-a-01: goal "nope", extension at "zz", include "uc-missing"
  const { errors } = validateProduct(project, [u]);
  for (const s of ["goal nope", "at zz", "include uc-missing"]) assert.ok(errors.some((e) => e.startsWith("uc-a-01") && e.includes(s)), s);
});
```

- [ ] **Step 2: Run** `node --test test/product-validate.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** Build on `derive` (stale decisions, warnings, unreached, uncaused) and add the checks it lacks.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(product): validateProduct"`

---

### Task 9: CLI: `validate`, `status` and `coverage`

**Files:**
- Modify: `cli/journeys.mjs` (`HELP`, the dispatch switch, `validate` and `status`; add `coverage`)
- Test: `test/cli.test.js`

**Interfaces:**
- Consumes: `isProductDir`, `loadProduct`, `derive`, `coverage`, `validateProduct` (`src/product/index.js`).
- Produces (command behaviour):
  - `validate [path]` on a product dir: prints `problems`, then errors, then warnings, one per line, each prefixed `error: ` or `warning: `. Exits 1 on any problem or error, else 0. Last line: `<n> use cases, <e> errors, <w> warnings`.
  - `status [path]` on a product dir: one row per use case, `<id>  <title>  <status>  <layers>  ext <n>  open <n>  unpredicted <n>`, grouped by goal (sub-functions last under `Sub-functions`). Then a totals line from `coverage(derived)`, then `screen questions <n> open` and `condition questions <n> open`.
  - `coverage [path] [uc] [--raw] [--json]`: open candidates as `<uc>  <anchor>  <key>  <question>`, then `Unpredicted:` lines `<uc> <ext>: <when>` (with `suggested: <keys>` when there are suggestions), then product questions that are open. `--json` prints `derive()`'s object.
  - On a folder without `use-cases/`, `validate` and `status` behave exactly as today.

- [ ] **Step 1: Write the failing tests**

```js
test("validate on a product fixture exits 0 and prints counts", async () => {
  const r = await run(["validate", "test/fixtures/stress/parking"]);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^6 use cases, 0 errors, \d+ warnings$/m);
});
test("validate exits 1 on a broken use case file", async () => { /* temp copy of parking with "{" in one file */ });
test("coverage --json equals derive()", async () => {
  const r = await run(["coverage", "test/fixtures/stress/parking", "--json", "--raw"]);
  assert.deepEqual(stripExt(JSON.parse(r.stdout)), await readGolden("parking", { raw: true }));
});
test("status lists every use case with layers and counts", async () => {
  const r = await run(["status", "test/fixtures/stress/parking"]);
  assert.match(r.stdout, /uc-park-02 .* ext \d+ +open \d+ +unpredicted \d+/);
});
```

Add `"coverage"` to the command list in the existing help test.

- [ ] **Step 2: Run** `node --test test/cli.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** In `validate` and `status`, after `locate()`, branch on `isProductDir(loc.dir)`. Add `coverage` with its `HELP` entry: "Prints open questions and unpredicted extensions for the product model (use-cases/), for one use case or all."
- [ ] **Step 4: Run** `node --test`. Expected: all PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(cli): validate, status and coverage for the product model"`

---

## Done when

- `node --test` passes, including 16 golden comparisons, the Review Focus tests and the old suite.
- `node cli/journeys.mjs coverage test/fixtures/stress/bank` prints the bank's open questions in under a second.
- `src/product/` has no imports from `src/model.js`, `src/explorer.js` or `src/store.js`, except `load.js`, which may reuse the error wording only.
