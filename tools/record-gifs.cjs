// Records the README GIFs from the todo sample. Needs playwright and ffmpeg.
// 1) node cli/journeys.mjs serve examples/todo/journeys.json
// 2) node tools/record-gifs.cjs   (webm files land in /tmp/vid/<name>/)
// 3) ffmpeg -ss 1.0 -i <webm> -vf "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" docs/<name>.gif
const { chromium } = require("playwright");
const base = "http://localhost:4321/";
async function rec(name, fn, scheme = "light") {
  const b = await chromium.launch();
  const ctx = await b.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 800 }, recordVideo: { dir: "/tmp/vid/" + name, size: { width: 1280, height: 800 } } });
  const p = await ctx.newPage();
  const t0 = Date.now();
  const start = await fn(p, t0);
  await ctx.close(); await b.close();
  console.log(name, "trim at", start);
}
(async () => {
  await rec("walkthrough", async (p, t0) => {
    await p.goto(base + "#/j-tasks-01/phone/1"); await p.waitForTimeout(600);
    const s = (Date.now() - t0) / 1000;
    await p.keyboard.press("j");
    await p.waitForTimeout(9500);
    return s;
  });
  await rec("desk", async (p, t0) => {
    await p.goto(base + "#/j-tasks-04/desk/2"); await p.waitForTimeout(600);
    const s = (Date.now() - t0) / 1000;
    await p.keyboard.press("j");
    await p.waitForTimeout(6200);
    return s;
  }, "dark");
  await rec("tour", async (p, t0) => {
    await p.goto(base + "#/"); await p.waitForTimeout(800);
    const s = (Date.now() - t0) / 1000;
    await p.waitForTimeout(900);
    await p.click('[data-act="gaps"]'); await p.waitForTimeout(1100);
    await p.click('[data-act="gaps"]'); await p.waitForTimeout(500);
    await p.keyboard.press("Control+k"); await p.waitForTimeout(400);
    await p.keyboard.type("week", { delay: 120 }); await p.waitForTimeout(500);
    await p.keyboard.press("Enter"); await p.waitForTimeout(1500);
    await p.click('[data-act="view"][data-v="walk"]'); await p.waitForTimeout(2600);
    await p.click('[data-act="surface"][data-frame="phone"]'); await p.waitForTimeout(1600);
    await p.click('[data-act="theme"]'); await p.waitForTimeout(300);
    await p.click('[data-act="theme"]'); await p.waitForTimeout(1600);
    return s;
  });
})();
