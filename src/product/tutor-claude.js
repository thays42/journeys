// The tutorial's scripted Claude: it answers requests from the explorer with canned or generated drafts, replies and
// questions, so `journeys tutorial` runs with no Claude session and no network. respond() is pure; startTutor() works
// the queue in requests/ the same way a real Claude session does (claim, heartbeat, finish), so the explorer cannot
// tell the difference.
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { listRequests, claimNext, finish, ask, fail } from "./queue.js";
import { readFiles, writeAtomic, toText, ensureIgnore } from "./workspace.js";
import { readDraft, draftState } from "./drafts.js";
import { loadProduct } from "./load.js";
import { derive } from "./index.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "x";
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const label = (dict, k) => (isObj(dict) && isObj(dict[k]) && dict[k].label) || k;
const esc = (s) => String(s).replace(/~/g, "~0").replace(/\//g, "~1");

/** The note every scripted answer carries, so nobody mistakes it for a real Claude's work. */
export const SCRIPTED = "(Scripted tutorial answer: no real Claude was asked.)";

/**
 * Canned answers for the todo example, keyed by "<use case>:<question key>". Each gives the extension's when, steps
 * and end; answerAware(answer) is used once the owner answered a question.
 */
const CANNED = {
  "uc-lists-02:object:list:archived>deleted": {
    id: "deleted-later", when: "The archived list is deleted 30 days later.",
    steps: [{ action: "Open Archived after 30 days.", response: "The list is gone; a line says \"Packing list was deleted 30 days after it was archived\"." }],
    end: { outcome: "success", text: "Alex knows why the list is gone." },
  },
  "uc-lists-02:object:list:archived": {
    id: "already-archived", when: "Alex archived the list a moment earlier.",
    steps: [{ action: "Tap Archive.", response: "The list is already in Archived; Todo says \"Alex archived this list\"." }],
    end: { outcome: "success", text: "The list is archived once." },
  },
  "uc-together-05:object:task:done>open": {
    id: "untick-offline", question: "Sam unticks Eggs at home while Alex's phone, offline, still has Eggs ticked. When Alex is back online, which wins: Sam's untick (it came later) or Alex's tick (Alex has the eggs in the basket)?",
    answerAware: (a) => {
      const alexWins = /alex|tick(ed)?\b|basket/i.test(a) && !/sam'?s untick|later wins|untick wins/i.test(a);
      return {
        id: "untick-offline", when: "Sam unticks the task while Alex, offline, still has it ticked.",
        steps: [{ action: "Alex comes back online.", response: alexWins
          ? "Alex's tick stays; Sam sees \"Alex ticked Eggs\" and the task is done for both."
          : "Sam's untick wins because it came later; Alex sees \"Sam unticked Eggs\"." }],
        end: { outcome: "success", text: `Both phones agree. (Your answer: "${a.trim().slice(0, 140)}")` },
      };
    },
  },
  "uc-tasks-01:input:title@type": {
    id: "empty-title", when: "Nothing is typed.",
    steps: [{ action: "Tap Add task with the field empty.", response: "Add task stays off and the field says \"Type a task first\"." }],
    end: { rejoin: "retry" },
  },
};

/** A generic extension for an open question that has no canned answer: when, steps and end from its kind. */
function generic(c, model) {
  const p = model.project || {};
  const [kind, ...rest] = String(c.key).split(":");
  const tail = rest.join(":");
  const actorOf = (t) => label(p.actors, t.split("@")[0]);
  switch (kind) {
    case "input": {
      const f = tail.split("@")[0];
      return { id: `bad-${slug(f)}`, when: `The ${f} is empty or makes no sense.`,
        steps: [{ action: `Save with the ${f} empty.`, response: `Save stays off and the field says what the ${f} needs.` }], end: { rejoin: "retry" } };
    }
    case "external": case "agent":
      return { id: `${slug(tail.split("@")[0])}-fails`, when: `${actorOf(tail)} is slow or fails.`,
        steps: [{ action: "Wait a moment.", response: `The app says ${actorOf(tail)} did not answer, keeps what was entered and tries again.` }], end: { rejoin: "retry" } };
    case "silent":
      return { id: `${slug(tail.split("@")[0])}-silent`, when: `${label(p.personas, tail.split("@")[0])} does not act, or acts late.`,
        steps: [{ action: "Wait.", response: "After a day the app reminds them once." }], end: { outcome: "success", text: "Nobody is left waiting without knowing." } };
    case "condition": {
      const cd = tail.split("=")[0];
      return { id: slug(cd), when: `${label(p.conditions, cd)}.`,
        steps: [{ action: "Carry on as usual.", response: `The app shows that it is ${label(p.conditions, cd).toLowerCase()} and keeps working.` }], end: { rejoin: "next" } };
    }
    case "object": case "after": case "race": case "reverse": {
      const [type, st] = tail.split(":");
      const o = label(p.objects, type);
      const t = o.toLowerCase();
      // Object questions carry their facts: say the situation in words, not the question's shorthand.
      const WHEN = { "already-there": `The ${t} is already ${c.to}.`, "there-is-none": `There is no ${t} yet.`, "already-exists": `There already is a ${t}.`,
        "already-moved": `The ${t} is already ${c.to}, not ${c.from}.`, "not-yet": `The ${t} is still ${c.to}, not ${c.from}.`,
        "while-held": `While this goes on, the ${t} becomes ${c.to}.`, "other-way-out": `The ${t} goes to ${c.to} instead.` };
      return { id: `${slug(type)}-${slug(st)}`, when: WHEN[c.gen] || `${cap(c.question || `${o} is ${st}`)}.`,
        steps: [{ action: "Carry on.", response: `The app says the ${o.toLowerCase()} is ${String(st).replace(">", " to ")} now and shows it as it is.` }],
        end: { outcome: "success", text: "Nobody is surprised." } };
    }
    case "screen": {
      const [sc, state] = tail.split(":");
      return { id: `${slug(sc)}-${slug(state)}`, when: `${sc} shows ${label((p.screens || {})[sc]?.states, state)}.`,
        steps: [{ action: "Look at the screen.", response: "It says what is going on and how to go on." }], end: { rejoin: "next" } };
    }
    case "limit": {
      const lim = tail.split("@")[0];
      const l = label(p.limits, lim);
      return { id: `${slug(lim)}-reached`, when: `${cap(l)} is reached.`,
        steps: [{ action: "Try to add one more.", response: `The app says "${l}" and what can be done instead.` }], end: { outcome: "failure", text: "Nothing is added past the limit." } };
    }
    case "permission":
      return { id: `no-${slug(tail.split("@")[0])}`, when: `Someone without ${tail.split("@")[0]} tries it.`,
        steps: [{ action: "Try it.", response: "The control is not there; a line says who can do it." }], end: { outcome: "failure", text: "Nothing changes." } };
    case "backout":
      return { id: "backs-out", when: "They back out halfway.",
        steps: [{ action: "Close the sheet.", response: "Nothing is saved; what was typed comes back next time." }], end: { outcome: "failure", text: "Nothing changes." } };
    case "edit":
      return { id: `edit-${slug(tail)}`, when: `They change the ${tail} again before they finish.`,
        steps: [{ action: `Change the ${tail}.`, response: "The app keeps the newest version." }], end: { rejoin: "next" } };
    default:
      return { id: slug(kind), when: `${cap(c.question || c.key)}.`,
        steps: [{ action: "Carry on.", response: "The app says what happened and how to go on." }], end: { rejoin: "next" } };
  }
}

/** An extension id that the use case does not use yet. */
function freeId(uc, id) {
  const used = new Set((uc.extensions || []).map((e) => e && e.id));
  let out = id, n = 2;
  while (used.has(out)) out = `${id}-${n++}`;
  return out;
}

/** The step an extension starts at: the question's anchor, or the first step when the question is about the whole use case. */
function stepOf(uc, c, scopeStep) {
  const ids = (uc.steps || []).map((s) => s && s.id).filter(Boolean);
  if (scopeStep && ids.includes(scopeStep)) return scopeStep;
  if (c && ids.includes(c.anchor)) return c.anchor;
  return ids[0];
}

/**
 * What the scripted Claude does with one request: { draft } (a draft.json without id), { reply } or { question }.
 * model: { project, useCases, files: { [file]: doc } with use-cases/<x>.json, derived }.
 */
export function respond(request, model) {
  const r = request || {};
  const scope = isObj(r.scope) ? r.scope : {};
  const ucs = model.useCases || [];
  const derived = (model.derived && model.derived.useCases) || {};
  const fileOf = (id) => Object.keys(model.files || {}).find((f) => f.startsWith("use-cases/") && model.files[f].id === id);

  if (r.kind === "draft-extension" || r.kind === "product-extension") {
    // Keys are "<question>" with scope.useCase, or "<use case>:<question>" without it.
    const pairs = (scope.candidates || []).map((k) => {
      if (scope.useCase) return [scope.useCase, k];
      const i = String(k).indexOf(":");
      return [k.slice(0, i), k.slice(i + 1)];
    }).filter(([u]) => ucs.some((x) => x.id === u));
    if (!pairs.length) return { reply: `This tutorial's Claude drafts extensions for one use case's open questions. Pick one in Coverage and press Draft an extension. ${SCRIPTED}` };
    const answers = (r.answers || []).map((a) => a.text).filter(Boolean);
    const groups = [];
    const keys = [];
    for (const [ucId, key] of pairs) {
      const uc = ucs.find((x) => x.id === ucId);
      const c = ((derived[ucId] || {}).candidates || []).find((x) => x.key === key) || { key, question: key, anchor: null };
      const canned = CANNED[`${ucId}:${key}`];
      if (canned && canned.question && !answers.length) return { question: canned.question };
      const body = canned ? (canned.answerAware ? canned.answerAware(answers[answers.length - 1] || "") : canned) : generic(c, model);
      const id = freeId(uc, body.id);
      const ext = {
        id, at: stepOf(uc, c, scope.step), when: body.when, answers: [key],
        steps: body.steps.map((s, i) => ({ id: `${id}-${i + 1}`, ...s })),
        end: body.end,
      };
      // A use case without extensions gets the list, not an item of it.
      const has = Array.isArray(uc.extensions);
      groups.push({ label: `Extension ${id}`, ops: [{ op: "add", file: fileOf(ucId), path: has ? "/extensions/-" : "/extensions", refs: [`#/steps/@${esc(ext.at)}`], value: has ? ext : [ext] }] });
      keys.push(`${ucId}:${key}`);
    }
    const first = groups[0].ops[0].value;
    return { draft: {
      summary: `${first.when}${groups.length > 1 ? ` And ${groups.length - 1} more.` : ""}`,
      answers: keys, note: SCRIPTED, groups,
    } };
  }

  if (r.kind === "new-use-case") return newUseCase(r, model);

  // Questions in words ("ask") and anything else: a reply that is useful in the tutorial.
  const uc = scope.useCase && ucs.find((x) => x.id === scope.useCase);
  if (uc) {
    const open = ((derived[uc.id] || {}).candidates || []).filter((c) => c.status === "open");
    const layers = ["screen", "actor", "inputs", "transitions"].filter((k) => (uc.steps || []).some((s) => s && (Array.isArray(s[k]) ? s[k].length : s[k])));
    return { reply: open.length
      ? `"${uc.title}" has ${open.length} open question${open.length === 1 ? "" : "s"}: ${open.slice(0, 3).map((c) => c.question).join("; ")}${open.length > 3 ? "; …" : ""}. Each one is a place where the model does not know what happens yet. ${SCRIPTED}`
      : `"${uc.title}" has no open questions. ${layers.length ? "Every question its layers raise is answered." : "It is a sketch: with no screens, people, inputs or objects on its steps, the model has nothing to ask yet."} ${SCRIPTED}` };
  }
  return { reply: `I read your request: "${String(r.text || "").slice(0, 160)}". In this tutorial I only draft extensions, draft a new use case from a short description, and answer questions about one use case. ${SCRIPTED}` };
}

/** A new use case drafted from the request's text: title from the text, three steps, the first goal and persona. */
function newUseCase(r, model) {
  const p = model.project || {};
  const text = String(r.text || "").replace(/^Draft (a|the) use case:?\s*/i, "").trim();
  const title = cap(text.split(/[.\n]/)[0].trim().slice(0, 70)) || "A new use case";
  const want = isObj(r.scope) && r.scope.goal;
  const goal = want && isObj(p.goals) && p.goals[want] ? want : Object.keys(p.goals || {})[0];
  const persona = ((goal && isObj(p.goals[goal]) && p.goals[goal].personas) || [])[0] || Object.keys(p.personas || {})[0];
  const area = slug(goal || "main").split("-")[0];
  const used = new Set((model.useCases || []).map((u) => u.id));
  let n = 1;
  while (used.has(`uc-${area}-${String(n).padStart(2, "0")}`)) n++;
  const id = `uc-${area}-${String(n).padStart(2, "0")}`;
  const clear = /clear|ticked|done|finished|completed/i.test(text);
  const steps = clear
    ? [{ id: "open", action: "Open the list.", response: "The ticked tasks are greyed at the bottom." },
      { id: "clear", action: "Tap Clear ticked.", response: "Todo asks to confirm and says how many tasks go." },
      { id: "confirm", action: "Confirm.", response: "The ticked tasks are gone; Undo shows for a few seconds." }]
    : [{ id: "open", action: "Open the app where this starts.", response: "The app shows what is needed to begin." },
      { id: "do", action: `Do it: ${text.slice(0, 60) || "the main action"}.`, response: "The app shows the change at once." },
      { id: "check", action: "Look at the result.", response: "It is saved and the others on the list see it too." }];
  const uc = {
    id, title, ...(goal ? { goal } : {}), ...(persona ? { personas: [persona] } : {}), status: "wanted", origin: "claude",
    trigger: clear ? "The list is full of ticked tasks after a shop." : `They want to: ${text.slice(0, 80) || title}.`,
    outcome: clear ? "Only the open tasks are left on the list." : "It is done, and everyone who needs to know can see it.",
    steps,
  };
  return { draft: {
    summary: `New use case: ${title}. A sketch of three steps for you to check.`, note: SCRIPTED,
    groups: [{ label: `Use case ${id}`, ops: [{ op: "create-file", file: `use-cases/${id}.json`, value: uc }] }],
  } };
}

// ---- working the queue

/** The model respond() needs, read from the .journeys folder. */
async function modelOf(dir) {
  const { project, useCases } = await loadProduct(dir);
  const { files } = await readFiles(dir);
  let derived = null;
  try { derived = derive(project, useCases); } catch { /* answered without questions */ }
  return { project, useCases, files, derived };
}

/** Write drafts/<id>/draft.json, check it applies, and return the id; null (folder removed) when it does not. */
async function writeDraft(dir, id, draft) {
  const folder = join(dir, "drafts", id);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "draft.json"), toText({ id, created: new Date().toISOString(), ...draft }));
  const d = await readDraft(folder);
  const { files } = await readFiles(dir);
  if (d.state === "invalid" || draftState(files, d).state !== "ready") { await rm(folder, { recursive: true, force: true }); return null; }
  return id;
}

/**
 * Work the queue of the folder getDir() names, as a Claude session would: a heartbeat in requests/.worker, then each
 * queued request claimed, held for thinkMs so the explorer shows "Claude working on 1", and answered.
 * getDir may change (the tutorial resets its sandbox); returns { stop }.
 */
export function startTutor(getDir, { pollMs = 1000, thinkMs = 2500, pid = process.pid } = {}) {
  let busy = false, stopped = false, lastBeat = 0, running = Promise.resolve();
  const tick = () => (busy || stopped ? running : (running = work()));
  const work = async () => {
    busy = true;
    const dir = getDir();
    try {
      if (!dir) return;
      if (Date.now() - lastBeat > 20_000) {
        await ensureIgnore(dir);
        await writeAtomic(join(dir, "requests", ".worker"), toText({ pid, at: new Date().toISOString() }));
        lastBeat = Date.now();
      }
      if (!(await listRequests(dir)).some((r) => r.status === "queued")) return;
      const req = await claimNext(dir, { pid });
      if (!req) return;
      await new Promise((ok) => setTimeout(ok, thinkMs));
      if (stopped || getDir() !== dir) return;
      const out = respond(req, await modelOf(dir));
      try {
        if (out.question) await ask(dir, req.id, { pid, question: out.question });
        else if (out.draft) {
          const id = await writeDraft(dir, `d-tut-${req.id.replace(/^rq-/, "")}`, out.draft);
          if (id) await finish(dir, req.id, { pid, draft: id });
          else await finish(dir, req.id, { pid, reply: `The draft I wrote did not fit the model as it is now, so I did not send it. Try another open question. ${SCRIPTED}` });
        } else await finish(dir, req.id, { pid, reply: out.reply });
      } catch (e) {
        try { await fail(dir, req.id, { pid, error: e.message }); } catch { /* cancelled meanwhile */ }
      }
    } catch { /* the sandbox was swapped mid-way; the next tick starts again */ }
    finally { busy = false; }
  };
  const timer = setInterval(tick, pollMs);
  timer.unref?.();
  tick();
  // idle(): resolves once the tick in progress is over, so the sandbox can be swapped under no one's feet.
  return { stop: () => { stopped = true; clearInterval(timer); }, tick, idle: () => running, beatNow: () => { lastBeat = 0; } };
}