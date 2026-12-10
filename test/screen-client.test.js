// screen-client.js in a real browser (moved from the old explorer's tests). Skips when Playwright is not installed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { loadPlaywright } from "../src/drift.js";

const playwright = loadPlaywright();
const skip = playwright ? false : "playwright is not installed";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
let server, url, browser;
const pages = {};   // path -> html

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    if (p in pages) { res.writeHead(200, { "content-type": p.endsWith(".css") ? "text/css" : "text/html" }); res.end(pages[p]); return; }
    try {
      const body = await readFile(join(ROOT, p));
      res.writeHead(200, { "content-type": p.endsWith(".js") ? "text/javascript" : "text/plain" });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${server.address().port}`;
  browser = await playwright.chromium.launch();
});
after(async () => { if (browser) await browser.close(); if (server) server.close(); });

test("screen-client: chrome.theme sets color-scheme and makes the page's prefers-color-scheme rules follow it, either way and back", { skip }, async () => {
  pages["/sheet.css"] = "";
  pages["/pcs.html"] = `<!doctype html><style>
      body { background: rgb(255, 255, 255); color: rgb(1, 1, 1); }
      @media (prefers-color-scheme: dark) { body { background: rgb(0, 0, 0); } }
      @supports (display: block) { @media screen and (prefers-color-scheme: dark) and (min-width: 10px) { body { color: rgb(200, 200, 200); } } }
      @media (prefers-color-scheme: light) { p { margin-left: 7px; } }
      @media not all and (prefers-color-scheme: dark) { p { margin-right: 9px; } }
      @media (min-width: 100000px), (prefers-color-scheme: dark) { p { padding-top: 3px; } }
      @media (min-width: 100000px) and (prefers-color-scheme: dark) { p { padding-left: 5px; } }
    </style>
    <style media="(prefers-color-scheme: dark)">p { padding-bottom: 4px; }</style>
    <body><p>x</p><script type="module">
      import { onJourneyStep, applyColorScheme } from "/src/screen-client.js";
      window.calls = [];
      window.applyColorScheme = applyColorScheme;
      onJourneyStep((m) => { window.calls.push(getComputedStyle(document.body).backgroundColor); });
      window.ready = true;
    </script>`;
  const look = (page) => page.evaluate(() => { const b = getComputedStyle(document.body), p = getComputedStyle(document.querySelector("p"));
    return { bg: b.backgroundColor, color: b.color, ml: p.marginLeft, mr: p.marginRight, pt: p.paddingTop, pl: p.paddingLeft, pb: p.paddingBottom, scheme: document.documentElement.style.colorScheme, sys: matchMedia("(prefers-color-scheme: dark)").matches }; });
  const DARK = { bg: "rgb(0, 0, 0)", color: "rgb(200, 200, 200)", ml: "0px", mr: "0px", pt: "3px", pl: "0px", pb: "4px", scheme: "dark" };
  const LIGHT = { bg: "rgb(255, 255, 255)", color: "rgb(1, 1, 1)", ml: "7px", mr: "9px", pt: "0px", pl: "0px", pb: "0px", scheme: "light" };
  const msg = (theme, step = 1) => ({ type: "journeys:step", journey: "j", step, screen: "S", state: {}, ext: {}, chrome: { keyboard: 0, ...(theme ? { theme } : {}) } });
  const send = (page, m) => page.evaluate((x) => new Promise((r) => { addEventListener("message", () => r(), { once: true }); postMessage(x, "*"); }), m);
  for (const sys of ["light", "dark"]) {
    const other = sys === "light" ? "dark" : "light", want = { light: LIGHT, dark: DARK };
    const ctx = await browser.newContext({ colorScheme: sys });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // No chrome.theme: the page is left as the system has it.
    await page.goto(`${url}/pcs.html#je=${encodeURIComponent(JSON.stringify(msg(null)))}`);
    await page.waitForFunction(() => window.ready);
    assert.deepEqual(await look(page), { ...want[sys], scheme: "", sys: sys === "dark" }, `${sys} system, no theme`);
    // The theme the system does not have, then back, then again: each is applied before the render callback runs.
    for (const [k, theme] of [other, sys, other, other].entries()) {
      await send(page, msg(theme, k + 2));
      assert.deepEqual(await look(page), { ...want[theme], sys: sys === "dark" }, `${sys} system, theme ${theme}`);
      assert.equal(await page.evaluate(() => window.calls.at(-1)), want[theme].bg, "applied before the callback");
    }
    // A stylesheet added later is picked up by the next message, or by calling applyColorScheme.
    await page.evaluate(() => { const st = document.createElement("style"); st.textContent = "@media (prefers-color-scheme: dark) { p { text-indent: 11px; } } @media (prefers-color-scheme: light) { p { text-indent: 12px; } }"; document.head.append(st); });
    await send(page, msg(other, 9));
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("p")).textIndent), other === "dark" ? "11px" : "12px");
    await page.evaluate((t) => window.applyColorScheme(t), sys);
    assert.deepEqual(await look(page), { ...want[sys], sys: sys === "dark" });
    await page.evaluate(() => window.applyColorScheme("sepia"));   // not a scheme: nothing changes
    assert.deepEqual(await look(page), { ...want[sys], sys: sys === "dark" });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
