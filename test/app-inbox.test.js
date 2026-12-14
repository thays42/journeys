// Browser tests for the Inbox (src/app/inbox.js).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";
import { startApp } from "./helpers/app.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
let browser;

before(async () => { if (!skip) browser = await playwright.chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

const item = (page, key) => page.locator(`[data-item="${key}"]`);
const rail = (page) => page.getByRole("navigation", { name: "Lenses" });
const inboxCount = async (page) => Number((await rail(page).getByRole("link", { name: /Inbox/ }).innerText()).replace(/\D+/g, "") || 0);
const product = async (t) => (await fetch(t.url + "__product__")).json();

test("a key open in 3 use cases is one row; Decide for all writes a rule", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/inbox");
    const row = item(t.page, "key:edit:session");
    await row.waitFor();
    assert.match(await row.innerText(), /is open in 3 use cases/);
    // The use cases it is open in are named on the row.
    assert.match(await row.innerText(), /Start a parking session|Extend a session|End a session early|Check whether/);
    await row.getByRole("button", { name: "Decide for all…" }).click();
    const form = row.getByRole("group", { name: "Decide for all" });
    await form.getByRole("textbox", { name: "Rule text" }).fill("A running session cannot be changed again; the owner ends it and starts another.");
    await form.getByText(/Would close 3 questions in 3 use cases/).waitFor();
    await form.getByRole("button", { name: "Save rule" }).click();
    await t.page.getByRole("status").getByText(/Saved rule/).waitFor();
    const p = JSON.parse(await readFile(join(t.dir, "project.json"), "utf8"));
    const rules = Object.values(p.rules || {});
    assert.equal(rules.length, 1);
    assert.equal(rules[0].decides, "edit:session");
    assert.match(rules[0].text, /cannot be changed again/);
    assert.equal(rules[0].appliesTo.useCases.length, 3);
    await row.waitFor({ state: "detached" });
    const d = (await product(t)).derived;
    for (const id of rules[0].appliesTo.useCases) assert.equal(d.useCases[id].candidates.find((c) => c.key === "edit:session").status, "rule");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Later sets a row aside, the rail count drops, and Bring back returns it", { skip }, async () => {
  const t = await startApp(browser);
  try {
    await t.page.goto(t.url + "#/inbox");
    const row = item(t.page, "branches:uc-pay-01");
    await row.waitFor();
    const before = await inboxCount(t.page);
    assert.equal(before, (await product(t)).inbox.items.length);
    // Filter buttons by kind with counts, plus Later.
    const filters = t.page.getByRole("group", { name: "Filter the Inbox" });
    assert.match(await filters.innerText(), new RegExp(`All\\s+${before}[\\s\\S]*Questions\\s+\\d+[\\s\\S]*Later\\s+0`));
    await row.getByRole("button", { name: "Later" }).click();
    await row.waitFor({ state: "detached" });
    await t.page.waitForFunction((n) => {
      const a = [...document.querySelectorAll('nav[aria-label="Lenses"] a')].find((x) => /Inbox/.test(x.textContent));
      return Number(a.textContent.replace(/\D+/g, "") || 0) === n;
    }, before - 1);
    const later = JSON.parse(await readFile(join(t.dir, "later.json"), "utf8"));
    assert.ok(later.items["branches:uc-pay-01"]);
    await filters.getByRole("button", { name: /^Later 1/ }).click();
    const aside = item(t.page, "branches:uc-pay-01");
    await aside.getByRole("button", { name: "Bring back" }).click();
    await filters.getByRole("button", { name: /^All/ }).click();
    await item(t.page, "branches:uc-pay-01").waitFor();
    assert.equal(await inboxCount(t.page), before);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

const DRAFT = {
  id: "d-lost", created: "2026-12-10T10:00:00Z", summary: "The phone dies while paying",
  answers: ["uc-park-01:object:session:expired"],
  groups: [{ label: "Extension lost-phone", ops: [{ op: "add", file: "use-cases/uc-park-01.json", path: "/extensions/-", value: {
    id: "lost-phone", at: "pay", when: "The phone dies while paying.",
    steps: [{ id: "lp1", action: "The screen goes dark.", response: "Nothing is charged; no session starts.", screen: "Pay sheet" }],
    end: { outcome: "failure", text: "No session." },
  } }] }],
};

test("a draft comes first; Accept shows what it writes, then a toast with Undo", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await mkdir(join(dir, "drafts", "d-lost"), { recursive: true });
    await writeFile(join(dir, "drafts", "d-lost", "draft.json"), JSON.stringify(DRAFT, null, 1));
  } });
  try {
    await t.page.goto(t.url + "#/inbox");
    const row = item(t.page, "draft:d-lost");
    await row.waitFor();
    const keys = await t.page.locator("[data-item]").evaluateAll((els) => els.map((e) => e.dataset.item));
    assert.equal(keys[0], "draft:d-lost");
    assert.match(await row.innerText(), /The phone dies while paying[\s\S]*Start a parking session/);
    await row.getByRole("button", { name: /^Accept/ }).click();
    const confirm = row.getByRole("group", { name: "Accept this draft" });
    await confirm.getByText(/use-cases\/uc-park-01\.json/).waitFor();
    await confirm.getByRole("button", { name: /^Accept/ }).click();
    const toast = t.page.getByRole("status");
    await toast.getByText(/Accepted/).waitFor();
    await row.waitFor({ state: "detached" });
    let doc = JSON.parse(await readFile(join(t.dir, "use-cases", "uc-park-01.json"), "utf8"));
    assert.ok(doc.extensions.some((e) => e.id === "lost-phone"));
    await toast.getByRole("button", { name: "Undo" }).click();
    await item(t.page, "draft:d-lost").waitFor();
    doc = JSON.parse(await readFile(join(t.dir, "use-cases", "uc-park-01.json"), "utf8"));
    assert.ok(!doc.extensions.some((e) => e.id === "lost-phone"));
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a question from Claude is answered; a reply is marked read", { skip }, async () => {
  const t = await startApp(browser, { setup: async (root, dir) => {
    await mkdir(join(dir, "requests"), { recursive: true });
    await writeFile(join(dir, "requests", "rq-20261210-0001.json"), JSON.stringify({
      id: "rq-20261210-0001", created: "2026-12-10T09:00:00Z", kind: "draft-extension", text: "Draft an extension for the city being down",
      scope: { useCase: "uc-park-01", candidates: ["external:city@started"] }, status: "question", question: "Should the session start anyway?", requeues: 0,
    }));
    await writeFile(join(dir, "requests", "rq-20261210-0002.json"), JSON.stringify({
      id: "rq-20261210-0002", created: "2026-12-10T09:10:00Z", kind: "ask", text: "Why is offline open?",
      scope: { useCase: "uc-park-02" }, status: "done", reply: "No rule decides offline yet.", requeues: 0,
    }));
  } });
  try {
    await t.page.goto(t.url + "#/inbox");
    const q = item(t.page, "request:rq-20261210-0001");
    await q.waitFor();
    assert.match(await q.innerText(), /Should the session start anyway\?/);
    await q.getByRole("button", { name: "Answer…" }).click();
    await q.getByRole("textbox", { name: "Your answer" }).fill("Yes, and say the city will be told later.");
    await q.getByRole("button", { name: "Send answer" }).click();
    // Answered: the request is queued again for Claude.
    await q.getByText(/Request · queued/).waitFor();
    const r = JSON.parse(await readFile(join(t.dir, "requests", "rq-20261210-0001.json"), "utf8"));
    assert.equal(r.status, "queued");
    const reply = item(t.page, "reply:rq-20261210-0002");
    assert.match(await reply.innerText(), /No rule decides offline yet/);
    await reply.getByRole("button", { name: "Mark read" }).click();
    await reply.waitFor({ state: "detached" });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
