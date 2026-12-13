// The whole tutorial in a browser, played like a learner: every step of the three chapters, from an empty project
// to the full todo example, with the scripted Claude. It fails when a change to the explorer breaks a step, so the
// tutorial cannot drift from the product. Each step title maps to what a learner does; read steps press Next and
// quizzes try each answer until the coach says it is right.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { createTutorialServer } from "../src/product/tutorial.js";
import { CHAPTERS } from "../src/app/tutorial-script.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;
before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

test("the tutorial plays from the first step to the last", { skip, timeout: 300_000 }, async () => {
  const work = await mkdtemp(join(tmpdir(), "journeys-tutorial-e2e-"));
  const t = await createTutorialServer(work, { thinkMs: 300, pollMs: 200 });
  const server = createServer(t.handle);
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  const shot = async () => {};
  const coach = p.locator('aside.ja-coach'); const main = p.locator('main');
  const title = () => coach.locator('.ja-coach-h').innerText();
  const next = () => coach.locator('.ja-coach-foot .ja-btn-primary').click();
  const rail = (t) => p.locator('nav.ja-rail a', { hasText: t }).click();
  const openUc = async (t) => { await p.keyboard.press('Control+k'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(400); };
  const pen = async (label, text) => { await main.locator(`button[aria-label="${label}"]`).first().click(); const i = main.locator('.ja-field-editing .ja-input').first(); await i.fill(text); await i.press('Enter'); await p.waitForTimeout(300); };
  const ext = async ({ at, when, steps, end }) => {
    await main.getByRole('button', { name: 'Add extension' }).click();
    const f = main.getByRole('group', { name: 'Write the extension' });
    if (at) await f.locator('select').first().selectOption({ label: at });
    await f.locator('input[placeholder^="What is different"]').fill(when);
    await f.locator('textarea').fill(steps);
    if (end) await f.locator('select').last().selectOption({ label: end });
    await f.getByRole('button', { name: 'Save extension' }).click(); await p.waitForTimeout(400);
  };
  const details = async (label, fn) => {
    await main.locator(`button[aria-label="Details of step ${label}"]`).first().click();
    const g = main.getByRole('group', { name: `Details of step ${label}` });
    await fn(g); await g.getByRole('button', { name: 'Done' }).click(); await p.waitForTimeout(300);
  };
  const item = (text) => main.locator('article, li, .ja-inbox-item').filter({ hasText: text }).last();
  const waitDraft = async (text) => { for (let i = 0; i < 30; i++) { if (await item(text).count()) return; await p.waitForTimeout(500); } };

  const A = {
    'Say who and what': async () => { await p.fill('#ja-start-who', 'Sam'); await p.fill("input[placeholder^='A goal']", "Stay on top of what I've promised people"); },
    'Sketch the first use case': async () => { await p.fill("input[placeholder^='What the person gets done']", 'Capture a task'); await main.locator('textarea').first().fill('Tap + and type the task.\nTap Save.'); await main.getByRole('button', { name: 'Create' }).click(); },
    'Edit in place: the trigger': () => pen('Edit trigger', 'Someone asks Sam for something in a meeting.'),
    'Your turn: the outcome': () => pen('Edit outcome', "The task is on today's list."),
    'Open the Inbox': () => rail('Inbox'),
    'Open Use cases': () => rail('Use cases'),
    'Open History': () => rail('History'),
    'Undo a change': () => main.getByRole('button', { name: 'Undo' }).first().click(),
    'Go to anything': () => openUc('capture'),
    'Put the outcome back': () => pen('Edit outcome', "The task is on today's list."),
    'Open your use case': () => openUc('capture'),
    'Write a response': async () => { await openUc('capture'); await pen('Edit step 1 response', 'The add sheet slides up with the keyboard.'); },
    'Exercise: the second response': () => pen('Edit step 2 response', 'The sheet closes and the task is at the top of Today.'),
    'Add an extension': async () => { await openUc('capture'); await ext({ at: '1 Tap + and type the task.', when: 'The task belongs on another list.', steps: 'Tap the list pill and pick Groceries.', end: 'Goes on with the next step' }); },
    'Exercise: an extension that ends': () => ext({ at: '2 Tap Save.', when: 'Sam added it by mistake.', steps: 'Swipe the task left and tap Delete.', end: 'Ends: the goal is still reached' }),
    'Add a surface': async () => { await rail('Screens'); await main.getByRole('button', { name: '+ Surface' }).click(); await main.locator('input').last().fill('Phone'); await main.getByRole('button', { name: 'Add surface' }).click(); },
    'Add two screens': async () => { for (const s of ['Today', 'Quick add']) { await main.getByRole('button', { name: '+ Screen' }).click(); await main.locator('input[placeholder^="Screen name"]').fill(s); await main.getByRole('button', { name: 'Add screen' }).click(); await p.waitForTimeout(400); } },
    'Give Today a second state': async () => { await main.getByRole('link', { name: 'Today' }).first().click(); await main.locator('input[placeholder*="state" i], input[aria-label*="state" i]').first().fill('No tasks yet'); await main.getByRole('button', { name: 'Add state' }).click(); },
    'Put the steps on screens': async () => { await openUc('capture'); await details('1', (g) => g.getByLabel('Screen of step 1').selectOption('Today')); await details('2', (g) => g.getByLabel('Screen of step 2').selectOption('Quick add')); },
    'Exercise: answer it': async () => { await openUc('capture'); await ext({ at: '1 Tap + and type the task.', when: 'There are no tasks yet.', steps: 'Look at the empty list and tap +.', end: 'Goes on with the next step' });
      const labs = await main.locator('button[aria-label^="Details of step"]').evaluateAll(es => es.map(e => e.getAttribute('aria-label').replace('Details of step ', '')));
      const lab = labs.filter(x => /^1[a-z]\.1$/.test(x)).pop();
      await details(lab, async (g) => { await g.getByLabel(/Screen of step/).selectOption('Today'); await g.getByRole('button', { name: 'More details' }).click(); await g.getByLabel(/Screen state of step/).selectOption({ label: 'No tasks yet' }); }); },
    'Who acts, and what they type': async () => { await openUc('capture'); await details('1', async (g) => { await g.getByLabel('Who acts in step 1').selectOption('sam'); const i = g.getByLabel('What step 1 enters'); await i.fill('title'); await i.press('Enter'); await p.waitForTimeout(300); }); },
    'Open Coverage': () => rail('Coverage'),
    'Exercise: close the input question': async () => { await rail('Coverage'); await main.getByRole('button', { name: 'Write it myself' }).first().click(); const f = main.getByRole('group', { name: 'Write the extension' }); await f.locator('input[placeholder^="What is different"]').fill('Nothing is typed.'); await f.locator('textarea').fill('Tap Save with the field empty.'); await f.getByRole('button', { name: 'Save extension' }).click(); },
    'Declare the Task object': async () => { await rail('Objects'); await main.getByRole('button', { name: '+ Object' }).click(); await main.locator('input').first().fill('Task'); await main.getByRole('button', { name: 'Add object' }).click(); await p.waitForTimeout(400); await main.getByRole('link', { name: 'Task' }).first().click(); for (const st of ['open', 'done']) { await main.locator('input[placeholder*="state" i], input[aria-label*="state" i]').first().fill(st); await main.getByRole('button', { name: 'Add state' }).click(); await p.waitForTimeout(300); } },
    'How a task is born': async () => { for (const [f, t] of [['Nothing (it is created)', 'open'], ['open', 'done']]) { const g = main.getByRole('group', { name: /transition/i }).first(); await g.getByLabel('From').selectOption({ label: f }); await g.getByLabel('To').selectOption({ label: t }); await g.getByRole('button', { name: 'Add transition' }).click(); await p.waitForTimeout(300); } },
    'The step that creates it': async () => { await openUc('capture'); await details('2', async (g) => { await g.getByLabel('Object').selectOption({ label: 'Task' }); await g.getByLabel('From').selectOption({ label: 'It does not exist yet' }); await g.getByLabel('To').selectOption({ label: 'open' }); await g.getByRole('button', { name: 'Add change' }).click(); await p.waitForTimeout(300); }); },
    'Exercise: decide one on the Map': async () => { await openUc('capture'); await p.keyboard.press('3'); await p.waitForTimeout(400); await main.getByRole('button', { name: /Not applicable/ }).first().click(); await main.locator('input[placeholder="Why it does not apply"]').first().fill('Ticking is its own use case.'); await main.getByRole('button', { name: 'Save decision' }).click(); },
    'A condition: offline': async () => { await rail('Conditions'); await main.getByRole('button', { name: '+ Condition' }).click(); await main.locator('input').first().fill('Offline'); await main.getByRole('button', { name: 'Add condition' }).click(); await p.waitForTimeout(400); await main.getByRole('link', { name: 'Offline' }).first().click(); await main.getByRole('button', { name: 'Edit scope' }).click(); await main.getByRole('checkbox', { name: /Phone/ }).check(); await main.getByRole('button', { name: 'Save scope' }).click(); },
    'Answer it once, with a rule': async () => { await main.getByRole('button', { name: /Make a rule/ }).first().click(); await main.locator('#ja-rule-text').fill('Offline, everything stays usable; changes are sent when the connection is back.'); await main.getByRole('button', { name: 'Save rule' }).click(); },
    'Walk it through': async () => { await openUc('capture'); await p.keyboard.press('2'); },
    'The same app, weeks later': async () => { const b = coach.getByRole('button', { name: 'Load the full todo example' }); if (await b.count()) { await b.click(); await coach.locator('.ja-coach-ready').waitFor({ state: 'detached', timeout: 15000 }); } await next(); },
    'Play Capture a task': async () => { await openUc('capture'); await p.keyboard.press('2'); await p.waitForTimeout(300); await main.getByRole('button', { name: /^Play/ }).click(); await p.waitForTimeout(1500); await shot('playing'); await next(); },
    'Coverage on a big model': () => rail('Coverage'),
    'Decide one': async () => { await rail('Coverage'); const row = main.locator('li, tr, [class*=row]').filter({ hasText: 'already there: already archived' }).last(); await row.getByRole('button', { name: /Not applicable/ }).click(); await main.locator('input[placeholder="Why it does not apply"]').first().fill('Archive is hidden once the list is archived.'); await main.getByRole('button', { name: 'Save decision' }).click(); },
    'One answer for many: a rule': async () => { await rail('Coverage'); await main.getByRole('button', { name: 'By question' }).click(); await p.waitForTimeout(400); const c = main.locator('input[type=checkbox][aria-label^="Select edit:task in"]'); const k = await c.count(); for (let i = 0; i < k; i++) await c.nth(i).check(); await main.getByRole('button', { name: 'Make a rule…' }).click(); await main.locator('#ja-rule-text').fill('Edits are saved as you type; the newest edit wins.'); await main.getByRole('button', { name: 'Save rule' }).click(); },
    'Exercise: write one yourself': async () => { await main.getByRole('button', { name: 'By use case' }).click(); await p.waitForTimeout(300); await main.getByRole('button', { name: 'Write it myself' }).first().click(); const f = main.getByRole('group', { name: 'Write the extension' }); await f.locator('textarea').fill('Carry on.'); await f.getByRole('button', { name: 'Save extension' }).click(); },
    'What waits for you': () => rail('Inbox'),
    "Read Claude's reply": async () => { await rail('Inbox'); await item('It is a sketch: steps and one extension').getByRole('button', { name: 'Mark read' }).click(); },
    "Answer Claude's question": async () => { await rail('Inbox'); await p.waitForTimeout(300); if (!(await main.getByLabel('Your answer').count())) await item('which wins').getByRole('button', { name: 'Answer…' }).click(); await main.getByLabel('Your answer').fill("Alex's tick wins: Alex has the eggs in the basket."); await main.getByRole('button', { name: 'Send answer' }).click(); },
    'Claude drafts': async () => { await shot('working'); },
    'Accept one group': async () => { const it = item('Sam deletes a task Alex was asked to do'); await it.getByRole('button', { name: 'Accept', exact: true }).first().click(); await p.waitForTimeout(300); await shot('accept-box'); await it.getByRole('button', { name: 'Accept', exact: true }).first().click(); },
    'Reject with a reason': async () => { const it = item('Saving with nothing typed'); await it.getByRole('button', { name: 'Reject' }).first().click(); await main.locator('#ja-reject-why').fill('Add task should say why it is off.'); await main.getByRole('group', { name: 'Reject this draft' }).getByRole('button', { name: 'Reject' }).click(); },
    'Exercise: review the draft from your answer': async () => { const it = item('Sam unticks the task while Alex'); await it.getByRole('button', { name: 'Accept…' }).click(); await p.waitForTimeout(300); await it.getByRole('button', { name: 'Accept', exact: true }).click(); },
    'Ask for a draft': async () => { await rail('Coverage'); await p.waitForTimeout(300); await main.getByRole('button', { name: 'Draft an extension' }).first().click(); },
    'Exercise: review it': async () => { await rail('Inbox'); await p.waitForTimeout(500); const sum = (await coach.locator('.ja-coach-text em').first().innerText()); console.log('asked draft:', sum); const it = item(sum); await it.getByRole('button', { name: 'Accept…' }).click(); await p.waitForTimeout(300); await it.getByRole('button', { name: 'Accept', exact: true }).click(); },
    'Ask Claude for a whole use case': async () => { await rail('Use cases'); await main.getByRole('button', { name: 'New use case' }).first().click(); await shot('new-uc'); const t = main.locator('textarea').last(); await t.fill('Clear the ticked tasks from a list'); await main.getByRole('button', { name: /Ask Claude to draft it/ }).click(); await rail('Inbox'); await waitDraft('New use case: Clear the ticked tasks'); const it = item('New use case: Clear the ticked tasks'); await it.getByRole('button', { name: 'Accept…' }).click(); await p.waitForTimeout(300); await it.getByRole('button', { name: 'Accept', exact: true }).click(); },
    'Undo an accepted draft': async () => { await rail('History'); await p.waitForTimeout(300); const it = main.locator('li, article, div').filter({ hasText: 'Accepted draft' }).filter({ has: p.getByRole('button', { name: 'Undo' }) }).last(); await it.getByRole('button', { name: 'Undo' }).first().click(); },
  };

  const seen = [];
  try {
    await p.goto(url);
    await coach.locator(".ja-coach-h").waitFor();
    const last = CHAPTERS[2].steps[CHAPTERS[2].steps.length - 1].title;
    for (let guard = 0; guard < 200; guard++) {
      const t0 = await title();
      seen.push(t0);
      if (t0 === last) break;
      const key = Object.keys(A).find((k) => t0.startsWith(k));
      if (key) await A[key]();
      else if (await coach.locator(".ja-quiz-choice").count()) {
        const c = coach.locator(".ja-quiz-choice");
        const k = await c.count();
        for (let i = 0; i < k && !(await coach.locator(".ja-coach-good").count()); i++) { if (!(await c.nth(i).isDisabled())) await c.nth(i).click(); }
        await next();
      } else await next();
      await p.waitForFunction((old) => document.querySelector(".ja-coach-h")?.textContent !== old, t0, { timeout: 20_000 })
        .catch(() => { throw new Error(`The coach did not move on from "${t0}"`); });
    }
    const all = CHAPTERS.flatMap((c) => c.steps.map((s) => (typeof s.title === "string" ? s.title : null))).filter(Boolean);
    assert.deepEqual(seen, all, "every step, in order");
    assert.deepEqual(errs, []);
  } finally {
    await p.close();
    await t.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok));
    await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
