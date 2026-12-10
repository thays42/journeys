// Browser tests: a draft's groups are accepted one by one, or together when one uses what another adds
// (spec: "Drafts"; src/app/walkthrough.js DraftBox, shown in the Inbox, the Map and the Walkthrough).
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

const UC = "use-cases/uc-park-01.json";
const DRAFT = {
  id: "d-three", created: "2026-12-10T10:00:00Z", summary: "The city pauses a session; the phone dies while paying", answers: [],
  groups: [
    { label: "State paused", ops: [{ op: "add", file: "project.json", path: "/screens/Session/states/paused", value: { label: "Paused by the city" } }] },
    { label: "Extension city-pause", ops: [{ op: "add", file: UC, path: "/extensions/-", value: {
      id: "city-pause", at: "started", when: "The city pauses the zone.",
      steps: [{ id: "cp1", actor: "system", response: "The countdown stops with Paused by the city.", screen: "Session", screenState: "paused" }],
      end: { rejoin: "next" } } }] },
    { label: "Extension lost-phone", ops: [{ op: "add", file: UC, path: "/extensions/-", value: {
      id: "lost-phone", at: "pay", when: "The phone dies while paying.",
      steps: [{ id: "lp1", action: "The screen goes dark.", response: "Nothing is charged; no session starts.", screen: "Pay sheet" }],
      end: { outcome: "failure", text: "No session." } } }] },
  ],
};
const setup = async (root, dir) => {
  await mkdir(join(dir, "drafts", DRAFT.id), { recursive: true });
  await writeFile(join(dir, "drafts", DRAFT.id, "draft.json"), JSON.stringify(DRAFT, null, 1));
};
const item = (page, key) => page.locator(`[data-item="${key}"]`);

test("Inbox: accept one group, then the two that must go together; the accepted group is listed", { skip }, async () => {
  const t = await startApp(browser, { setup });
  try {
    const page = t.page;
    await page.goto(t.url + "#/inbox");
    const row = item(page, "draft:d-three");
    await row.waitFor();
    const g = (i) => row.locator(`[data-group="${i}"]`);
    assert.match(await g(0).innerText(), /State paused[\s\S]*Ready/);
    assert.match(await g(1).innerText(), /Extension city-pause[\s\S]*Needs State paused/);
    assert.equal(await g(1).getByRole("button", { name: "Accept these together" }).count(), 1);
    assert.equal(await g(1).getByRole("button", { name: "Accept", exact: true }).count(), 0);
    // One group alone.
    await g(2).getByRole("button", { name: "Accept", exact: true }).click();
    const confirm = row.getByRole("group", { name: "Accept Extension lost-phone" });
    await confirm.getByText(/use-cases\/uc-park-01\.json/).waitFor();
    // The confirm names the groups that stay a draft.
    await confirm.getByText("State paused and Extension city-pause stay a draft.").waitFor();
    await confirm.getByRole("button", { name: "Accept", exact: true }).click();
    await page.getByRole("status").getByText(/Accepted Extension lost-phone/).waitFor();
    await row.locator(".ja-draft-group.is-accepted").getByText("Extension lost-phone").waitFor();
    let uc = JSON.parse(await readFile(join(t.dir, UC), "utf8"));
    assert.ok(uc.extensions.some((e) => e.id === "lost-phone"));
    assert.ok(!uc.extensions.some((e) => e.id === "city-pause"));
    // The two that go together.
    await g(1).getByRole("button", { name: "Accept these together" }).click();
    const both = row.getByRole("group", { name: "Accept State paused and Extension city-pause" });
    await both.getByText(/project\.json/).first().waitFor();
    await both.getByRole("button", { name: "Accept", exact: true }).click();
    await row.waitFor({ state: "detached" });
    uc = JSON.parse(await readFile(join(t.dir, UC), "utf8"));
    assert.ok(uc.extensions.some((e) => e.id === "city-pause"));
    const p = JSON.parse(await readFile(join(t.dir, "project.json"), "utf8"));
    assert.equal(p.screens.Session.states.paused.label, "Paused by the city");
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("Map: the draft lane lists the groups with their own Accept", { skip }, async () => {
  const t = await startApp(browser, { setup });
  try {
    await t.page.goto(t.url + "#/uc/uc-park-01/map");
    const lane = t.page.locator(".ja-lane-draft").first();
    await lane.waitFor();
    if (!(await lane.locator("[data-group]").count())) await lane.locator(".ja-lane-h button").first().click();
    await lane.locator('[data-group="2"]').getByRole("button", { name: "Accept", exact: true }).waitFor();
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test("a stale draft with no group that applies has no Accept the rest", { skip }, async () => {
  const STALE = { id: "d-gone", created: "2026-12-10T10:00:00Z", summary: "Rename a step that is gone", answers: [],
    groups: [{ label: "Rename gone", ops: [{ op: "replace", file: UC, path: "/steps/99/action", value: "x" }] }] };
  const t = await startApp(browser, { setup: async (root, dir) => {
    await mkdir(join(dir, "drafts", STALE.id), { recursive: true });
    await writeFile(join(dir, "drafts", STALE.id, "draft.json"), JSON.stringify(STALE, null, 1));
  } });
  try {
    const row = item(t.page, "draft:d-gone");
    await t.page.goto(t.url + "#/inbox");
    await row.getByRole("button", { name: "Re-draft" }).or(row.getByRole("button", { name: "Revise" })).first().waitFor();
    assert.equal(await row.getByRole("button", { name: /Accept/ }).count(), 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
