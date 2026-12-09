// Records the README GIFs from the todo sample. Needs playwright and ffmpeg.
// 1) node cli/journeys.mjs serve examples/todo --no-compare
// 2) node tools/record-gifs.cjs   (webm files land in /tmp/vid/<name>/; JOURNEYS_URL names another explorer address)
// 3) ffmpeg -ss <trim> -i <webm> -vf "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" docs/<name>.gif
//    <trim> is the "trim at" number this script prints for each recording.
const { chromium } = require("playwright");
const base = process.env.JOURNEYS_URL || "http://localhost:4321/";
const out = process.env.JOURNEYS_VIDEO_DIR || "/tmp/vid";
async function rec(name, fn, scheme = "light") {
  const b = await chromium.launch();
  const ctx = await b.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 800 }, recordVideo: { dir: `${out}/${name}`, size: { width: 1280, height: 800 } } });
  const p = await ctx.newPage();
  const t0 = Date.now();
  const start = await fn(p, t0);
  await ctx.close(); await b.close();
  console.log(name, "trim at", start.toFixed(2));
}
(async () => {
  // Phone: tap +, type a task, save. The preview is the app's own Today and add sheet.
  await rec("walkthrough", async (p, t0) => {
    await p.goto(base + "#/j-tasks-01/phone/1"); await p.waitForTimeout(600);
    const s = (Date.now() - t0) / 1000;
    await p.keyboard.press("j");
    await p.waitForTimeout(9500);
    return s;
  });
  // Desk: drag tasks between days, confirm. The desk surface's colorScheme is dark, so the planner is dark in either theme.
  await rec("desk", async (p, t0) => {
    await p.goto(base + "#/j-tasks-04/desk/2"); await p.waitForTimeout(600);
    const s = (Date.now() - t0) / 1000;
    await p.keyboard.press("j");
    await p.waitForTimeout(6200);
    return s;
  }, "dark");
  // Tour: the list, a filter button, a keyword from the menu, ⌘K, Definition, Walkthrough, the surface switch, the theme.
  await rec("tour", async (p, t0) => {
    await p.goto(base + "#/"); await p.waitForTimeout(800);
    const s = (Date.now() - t0) / 1000;
    await p.waitForTimeout(900);
    await p.click('[data-tok="screens:gaps"]'); await p.waitForTimeout(1200);
    await p.click('[data-tok="screens:gaps"]'); await p.waitForTimeout(500);
    await p.keyboard.press("/"); await p.waitForTimeout(900);
    await p.keyboard.type("status:", { delay: 110 }); await p.waitForTimeout(900);
    await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(500);
    await p.keyboard.press("Enter"); await p.waitForTimeout(1400);
    await p.click('[data-act="clearQ"]'); await p.waitForTimeout(500);
    await p.keyboard.press("Control+k"); await p.waitForTimeout(400);
    await p.keyboard.type("week", { delay: 120 }); await p.waitForTimeout(500);
    await p.keyboard.press("Enter"); await p.waitForTimeout(1200);
    await p.keyboard.press("1"); await p.waitForTimeout(1500);
    await p.keyboard.press("2"); await p.waitForTimeout(2600);
    await p.keyboard.press("s"); await p.waitForTimeout(1600);
    await p.click('[data-act="theme"]'); await p.waitForTimeout(300);
    await p.click('[data-act="theme"]'); await p.waitForTimeout(1600);
    return s;
  });
})();
