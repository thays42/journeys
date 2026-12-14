// `journeys tutorial` without a browser: the scripted Claude (respond, the queue worker), the tutorial server
// (fixtures, reset, progress) and the script's own consistency.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, cp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { respond, startTutor, SCRIPTED } from "../src/product/tutor-claude.js";
import { createTutorialServer, writeFixture, FIXTURES } from "../src/product/tutorial.js";
import { loadProduct, derive } from "../src/product/index.js";
import { readFiles } from "../src/product/workspace.js";
import { listRequests, createRequest } from "../src/product/queue.js";
import { readDraft, draftState } from "../src/product/drafts.js";
import { validateProduct } from "../src/product/validate.js";
import { CHAPTERS } from "../src/app/tutorial-script.js";
import { locate, move, makeCtx, passes } from "../src/app/tutorial-engine.js";

const TODO = fileURLToPath(new URL("../examples/todo/.journeys", import.meta.url));
const tmp = () => mkdtemp(join(tmpdir(), "journeys-tut-"));

async function modelOf(dir) {
  const { project, useCases } = await loadProduct(dir);
  const { files } = await readFiles(dir);
  return { project, useCases, files, derived: derive(project, useCases) };
}

/** Does the draft apply cleanly to the folder's files? */
async function applies(dir, draft) {
  const { files } = await readFiles(dir);
  return draftState(files, { id: "x", ...draft }).state;
}

test("respond: the todo example's queued request gets its canned extension, and the draft applies", async () => {
  const m = await modelOf(TODO);
  const out = respond({ kind: "draft-extension", scope: { useCase: "uc-lists-02", step: "archive", candidates: ["object:list:archived>deleted"] } }, m);
  const ext = out.draft.groups[0].ops[0].value;
  assert.equal(ext.at, "archive");
  assert.deepEqual(ext.answers, ["object:list:archived>deleted"]);
  assert.match(ext.when, /30 days/);
  assert.deepEqual(out.draft.answers, ["uc-lists-02:object:list:archived>deleted"]);
  assert.equal(out.draft.note, SCRIPTED);
  assert.equal(await applies(TODO, out.draft), "ready");
});

test("respond: Claude asks first, then drafts from the owner's answer", async () => {
  const m = await modelOf(TODO);
  const req = { kind: "draft-extension", scope: { useCase: "uc-together-05", step: "tick", candidates: ["object:task:done>open"] } };
  assert.match(respond(req, m).question, /which wins/);
  const alex = respond({ ...req, answers: [{ question: "q", text: "Alex's tick wins, the eggs are in the basket" }] }, m).draft.groups[0].ops[0].value;
  assert.match(alex.steps[0].response, /Alex's tick stays/);
  assert.match(alex.end.text, /eggs are in the basket/);
  const sam = respond({ ...req, answers: [{ question: "q", text: "Sam's untick wins: later wins" }] }, m).draft.groups[0].ops[0].value;
  assert.match(sam.steps[0].response, /Sam's untick wins/);
  assert.equal(await applies(TODO, respond({ ...req, answers: [{ text: "Alex" }] }, m).draft), "ready");
});

test("respond: any open question gets a generic draft that applies; asks get a reply about the use case", async () => {
  const m = await modelOf(TODO);
  for (const [uc, cands] of Object.entries(m.derived.useCases)) {
    for (const c of cands.candidates.filter((x) => x.status === "open")) {
      const out = respond({ kind: "draft-extension", scope: { useCase: uc, candidates: [c.key] } }, m);
      assert.ok(out.draft || out.question, `${uc} ${c.key}`);
      if (out.draft) assert.equal(await applies(TODO, out.draft), "ready", `${uc} ${c.key}`);
    }
  }
  assert.match(respond({ kind: "ask", scope: { useCase: "uc-lists-03" }, text: "Why?" }, m).reply, /Copy a list for the next trip/);
  assert.match(respond({ kind: "ask", text: "Hello" }, m).reply, /Hello/);
});

test("respond: a new use case is drafted as a new file in the asked goal", async () => {
  const m = await modelOf(TODO);
  const out = respond({ kind: "new-use-case", scope: { goal: "household" }, text: "Clear the ticked tasks from a list" }, m);
  const op = out.draft.groups[0].ops[0];
  assert.equal(op.op, "create-file");
  assert.equal(op.value.goal, "household");
  assert.equal(op.value.origin, "claude");
  assert.equal(op.value.steps.length, 3);
  assert.match(op.file, /^use-cases\/uc-household-\d\d\.json$/);
  assert.equal(await applies(TODO, out.draft), "ready");
});

test("startTutor works the queue like a Claude session: heartbeat, claim, draft, done", async () => {
  const root = await tmp();
  const dir = join(root, ".journeys");
  await cp(TODO, dir, { recursive: true });
  await rm(join(dir, "requests"), { recursive: true, force: true });
  const r = await createRequest(dir, { kind: "draft-extension", scope: { useCase: "uc-lists-02", candidates: ["object:list:archived>deleted"] }, text: "Draft it" });
  const t = startTutor(() => dir, { pollMs: 50, thinkMs: 0 });
  try {
    let done;
    for (let i = 0; i < 100 && !done; i++) { await new Promise((ok) => setTimeout(ok, 50)); done = (await listRequests(dir)).find((x) => x.id === r.id && x.status === "done"); }
    assert.ok(done, "the request is done");
    const d = await readDraft(join(dir, "drafts", done.draft));
    assert.equal(d.state, undefined, d.error);
    assert.match(d.summary, /30 days/);
    const w = JSON.parse(await readFile(join(dir, "requests", ".worker"), "utf8"));
    assert.equal(w.pid, process.pid);
  } finally { t.stop(); await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});

test("fixtures: each one loads and validates; concepts and claude are where chapters 1 and 2 end", async () => {
  for (const f of FIXTURES) {
    const root = await tmp();
    try {
      await writeFixture(root, f);
      const { project, useCases } = await loadProduct(join(root, ".journeys"));
      const v = validateProduct(project, useCases);
      assert.equal(v.errors.length, 0, `${f}: ${v.errors.join("; ")}`);
      const names = await readdir(join(root, ".journeys", "use-cases"));
      assert.equal(names.length, { empty: 0, concepts: 1, claude: 2, todo: 17 }[f], f);
      if (f === "todo") {
        assert.deepEqual((await readdir(join(root, ".journeys", "requests"))).sort(), ["rq-20261210-0001.json", "rq-20261210-0002.json", "rq-20261210-0003.json"]);
        assert.ok((await readdir(join(root, "screens"))).includes("app.html"), "the previews come along");
      }
    } finally { await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
  }
});

test("tutorial server: page settings, progress saved, reset to a fixture, writes only from the page", async () => {
  const work = await tmp();
  const t = await createTutorialServer(work, { thinkMs: 0, pollMs: 50 });
  const server = createServer(t.handle);
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${url}/__tutorial__`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  try {
    assert.match(await (await fetch(url + "/")).text(), /"tutorial":"\/__tutorial__"/);
    assert.deepEqual((await (await fetch(`${url}/__tutorial__`)).json()).progress, { chapter: 0, step: 0, fixture: "empty", done: [] });
    assert.equal((await (await fetch(`${url}/__product__`)).json()).useCases.length, 0);

    const r = await (await post({ action: "progress", chapter: 1, step: 3, done: ["welcome"] })).json();
    assert.deepEqual(r.progress, { chapter: 1, step: 3, fixture: "empty", done: ["welcome"] });
    assert.deepEqual(JSON.parse(await readFile(join(work, "progress.json"), "utf8")).done, ["welcome"]);

    assert.equal((await post({ action: "reset", fixture: "todo" })).status, 200);
    const d = await (await fetch(`${url}/__product__`)).json();
    assert.equal(d.useCases.length, 17);
    assert.equal(JSON.parse(await readFile(join(work, "progress.json"), "utf8")).fixture, "todo");

    assert.equal((await post({ action: "reset", fixture: "nope" })).status, 400);
    assert.equal((await post({ action: "progress" }, { origin: "http://evil.example" })).status, 403);
    assert.equal((await fetch(`${url}/__tutorial__`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status, 403);
  } finally {
    await t.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok));
    await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
  // A second start goes on where the learner was.
  const work2 = await tmp();
  try {
    await mkdir(work2, { recursive: true });
    await writeFile(join(work2, "progress.json"), JSON.stringify({ chapter: 2, step: 4, fixture: "concepts", done: [] }));
    const t2 = await createTutorialServer(work2, { thinkMs: 0 });
    assert.equal((await readdir(join(work2, "project", ".journeys", "use-cases"))).length, 1, "the fixture of where the learner was");
    await t2.close();
    const t3 = await createTutorialServer(work2, { fresh: true, thinkMs: 0 });
    assert.equal(JSON.parse(await readFile(join(work2, "progress.json"), "utf8")).chapter, 0, "--fresh starts over");
    await t3.close();
  } finally { await rm(work2, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});

test("script: ids are unique, every step can be shown, quizzes have their answer among the choices", () => {
  const ids = CHAPTERS.flatMap((c) => c.steps.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length, "unique step ids");
  for (const c of CHAPTERS) {
    assert.ok(FIXTURES.includes(c.fixture), c.id);
    assert.ok(c.title && c.summary, c.id);
    for (const s of c.steps) {
      assert.ok(s.title && s.text, s.id);
      if (s.kind === "do" || s.kind === "exercise") assert.equal(typeof s.check, "function", s.id);
      if (Array.isArray(s.choices) && typeof s.answer === "number") assert.ok(s.answer >= 0 && s.answer < s.choices.length, s.id);
      if (s.choices) assert.ok(s.kind === "predict" ? s.reveal : s.explain, s.id);
      // A wrong quiz answer teaches: each one has its own line.
      if (s.choices && s.kind !== "predict" && Array.isArray(s.choices)) for (let i = 0; i < s.choices.length; i++) if (i !== s.answer) assert.ok(s.wrong && s.wrong[i], `${s.id}: answer ${i} needs its own feedback`);
      // A read step is short: at most three sentences.
      if (!s.kind && !s.check && !s.choices && typeof s.text === "string") assert.ok((s.text.replace(/`[^`]*`/g, "x").match(/[.!?](\s|$)/g) || []).length <= 3, `${s.id}: a read step of more than three sentences`);
    }
    // Each chapter makes the learner predict before a reveal (except the last, where the final task stands alone) and checks understanding.
    assert.ok(c.steps.some((s) => s.kind === "predict"), `${c.id}: a prediction`);
    assert.ok(c.steps.some((s) => s.choices && s.kind !== "predict"), `${c.id}: a quiz`);
  }
  // The help fades: the last chapter ends on a task with no outline and no values.
  const final = CHAPTERS[CHAPTERS.length - 1].steps.find((s) => s.id === "c-final");
  assert.ok(final && final.kind === "exercise" && !final.target && !final.values && !final.hint);
});

test("script: each chapter is ready on its own fixture, and the computed quizzes answer on the todo example", async () => {
  const ctxFor = async (fixture) => {
    const root = await tmp();
    try { await writeFixture(root, fixture); const m = await modelOf(join(root, ".journeys")); return makeCtx({ data: m, start: m }); }
    finally { await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
  };
  for (const c of CHAPTERS) assert.equal(Boolean(c.ready(await ctxFor(c.fixture))), true, c.id);
  const todo = await ctxFor("todo");
  // A "do" step does not pass before it is done, and the final task is open on the example.
  const last = CHAPTERS[CHAPTERS.length - 1].steps;
  assert.equal(passes(last.find((s) => s.id === "w-rule"), todo), false);
  assert.equal(passes(last.find((s) => s.id === "c-final"), todo), false);
});

test("engine: moving between steps and chapters", () => {
  const ch = [{ steps: [1, 2] }, { steps: [1] }];
  assert.deepEqual(move(ch, 0, 1, 1), { chapter: 1, step: 0 });
  assert.deepEqual(move(ch, 1, 0, -1), { chapter: 0, step: 1 });
  assert.equal(move(ch, 1, 0, 1), null);
  assert.equal(move(ch, 0, 0, -1), null);
  assert.equal(locate(ch, 9, 9).c, 1);
});
