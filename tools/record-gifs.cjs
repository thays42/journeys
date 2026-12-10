// Records the README GIFs from the todo example. Needs playwright and ffmpeg.
// 1) cp -r examples/todo /tmp/todo-gif && node cli/journeys.mjs serve /tmp/todo-gif --port 4391
//    (a copy: the review recording accepts a draft, which changes the model's files)
// 2) JOURNEYS_URL=http://127.0.0.1:4391/ node tools/record-gifs.cjs   (webm files land in /tmp/vid/<name>/)
// 3) ffmpeg -ss <trim> -i <webm> -vf "fps=8,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" docs/<name>.gif
//    <trim> is the "trim at" number this script prints for each recording.
const { chromium } = require("playwright");
const base = process.env.JOURNEYS_URL || "http://127.0.0.1:4391/";
const out = process.env.JOURNEYS_VIDEO_DIR || "/tmp/vid";
async function rec(name, fn) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ colorScheme: "light", viewport: { width: 1280, height: 800 }, recordVideo: { dir: `${out}/${name}`, size: { width: 1280, height: 800 } } });
  const p = await ctx.newPage();
  const t0 = Date.now();
  const start = await fn(p, t0);
  await ctx.close(); await b.close();
  console.log(name, "trim at", start.toFixed(2));
}
const go = async (p, hash, ms = 1500) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(ms); };
(async () => {
  // Walkthrough: "Capture a task" plays on the app's own screens, then the extension "nothing typed".
  await rec("walkthrough", async (p, t0) => {
    await p.goto(base + "#/uc/uc-tasks-01/walkthrough"); await p.waitForTimeout(1200);
    const s = (Date.now() - t0) / 1000;
    await p.keyboard.press("Space"); await p.waitForTimeout(6500);
    await p.keyboard.press("ArrowRight"); await p.waitForTimeout(5000);
    return s;
  });
  // Tour: Inbox, Use cases, one use case's Definition, Walkthrough and Map, then Coverage.
  await rec("tour", async (p, t0) => {
    await p.goto(base + "#/inbox"); await p.waitForTimeout(1200);
    const s = (Date.now() - t0) / 1000;
    await p.waitForTimeout(1200);
    await p.mouse.wheel(0, 500); await p.waitForTimeout(1200);
    await go(p, "#/use-cases", 2200);
    await go(p, "#/uc/uc-lists-01/definition", 2000);
    await p.keyboard.press("2"); await p.waitForTimeout(2600);
    await p.keyboard.press("3"); await p.waitForTimeout(1800);
    await p.mouse.wheel(0, 450); await p.waitForTimeout(1800);
    await go(p, "#/coverage", 2400);
    return s;
  });
  // Review: a draft from Claude on the map of its use case, then accepted from the Inbox.
  await rec("review", async (p, t0) => {
    await p.goto(base + "#/uc/uc-tasks-01/map"); await p.waitForTimeout(1200);
    const s = (Date.now() - t0) / 1000;
    await p.waitForTimeout(2200);
    await go(p, "#/inbox", 1800);
    const card = p.locator("div").filter({ hasText: "Saving with nothing typed" }).filter({ has: p.getByRole("button", { name: /^Accept/ }) }).last();
    await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(1400);
    const accept = card.getByRole("button", { name: /^Accept/ });
    await accept.first().hover(); await p.waitForTimeout(700);
    await accept.first().click(); await p.waitForTimeout(1800);
    await accept.last().click();
    await p.waitForTimeout(2600);
    return s;
  });
})();
