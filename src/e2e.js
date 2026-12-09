// Journeys as end-to-end tests. No DOM, no Playwright import.
//
// planJourney() turns a journey into ordered operations per step. Two consumers use the plan:
//   toPlaywrightSpec()  renders it as a Playwright test file (journeys export --playwright)
//   src/drift.js        runs it against the live app and reports what no longer matches
//
// Mapping from a step:
//   first on-screen step   goto the screen's route, from the journey's "start": params fill the route,
//                          the seed goes in the query, storage is written before the app loads
//   later step, new screen the URL must match the screen's route (when it has one)
//   screen beat            the same URL check, at that point in the step; a missing screen stops the step
//   frame change           set the viewport, and the color scheme when the new frame's differs
//   color scheme           the first frame's surface colorScheme (light by default), for the whole run
//   beats                  tap -> click the anchor, type -> keyboard.type; other beats are visual only
//   checks                 visible, hidden, anchor, url -> assertions; note -> TODO
//
// Pacing: a step's clock starts when it has arrived on its screen, where the mock step starts. Each tap and
// type op carries its beat's time on that clock (at, ms) from compile(), and the step its total, so a spec
// or a drift walk can run at the mock's pace: the tap marker shows over [at, at + ms], then the click.

import { buildModel, stepKey, colorSchemeOf } from "./model.js";
import { compile } from "./beats.js";

export const DEFAULT_ANCHOR_ATTR = "data-je-anchor";

const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

/** Regex for a route against a full URL. ':name' matches one path segment, '*' matches anything. */
export function routeRegex(route) {
  const body = route.split(/(:[A-Za-z_]\w*|\*)/).map((part) =>
    part === "*" ? ".*" : part.startsWith(":") && part.length > 1 ? "[^/?#]+" : esc(part)).join("");
  const tail = route.includes("?") ? "(?:[&#].*)?" : "(?:[?#].*)?";
  return new RegExp(`^[a-z][a-z0-9+.-]*://[^/]*${body}${tail}$`, "i");
}

/**
 * The path a journey opens first: the route with start.params filled in (URL-encoded) and start.seed
 * added to the query as seedParam. A parameter with no value is left as written. No route means "/".
 */
export function startPath(route, start, seedParam = "seed") {
  const st = start || {}, params = st.params || {};
  let path = (route || "/").replace(/:([A-Za-z_]\w*)/g, (m, name) => (params[name] !== undefined && params[name] !== null ? encodeURIComponent(String(params[name])) : m));
  if (st.seed !== undefined && st.seed !== null && st.seed !== "") {
    const hash = path.indexOf("#"), head = hash < 0 ? path : path.slice(0, hash), tail = hash < 0 ? "" : path.slice(hash);
    path = `${head}${head.includes("?") ? "&" : "?"}${encodeURIComponent(seedParam)}=${encodeURIComponent(String(st.seed))}${tail}`;
  }
  return path;
}

/** start.storage as localStorage entries: strings as they are, anything else as JSON. Null when there are none. */
export function startStorage(start) {
  const entries = Object.entries((start && start.storage) || {});
  return entries.length ? Object.fromEntries(entries.map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])) : null;
}

/**
 * Plan one journey. doc must pass validate(). Returns
 * { id, title, trigger, triggers, outcome, status, gaps, viewport, colorScheme, start, steps: [{ n, title, actor, action, response, screen, screens, surface, kind, total, ops }] }.
 * trigger is every trigger's text on one line; screen is the screen the step starts on, screens every screen it shows.
 * total is the step's length in the mock (ms). A click, clickAt or type op has at (its beat's start on the step's
 * clock), ms (the beat's length) and until (the next action's start, or the total); a type op also has delay (ms per character).
 * colorScheme is the scheme of the journey's first frame ("light" when it has none); a viewport op (a later step on
 * another frame) has colorScheme when the new frame's differs from the one in use.
 * The goto op has path (the route with start.params and start.seed applied) and storage (localStorage entries, or null).
 */
export function planJourney(doc, journeyOrId) {
  const model = buildModel(doc);
  const j = typeof journeyOrId === "string" ? model.byId[journeyOrId] : model.byId[journeyOrId.id];
  if (!j) throw new Error(`Unknown journey ${typeof journeyOrId === "string" ? journeyOrId : journeyOrId.id}`);
  let started = false, lastScreen = null, frame = null, viewport = null, scheme = "light";
  const steps = j.steps.map((s) => {
    const ops = [];
    const scr = s.screen;
    const f = s.frames[0] || null;
    if (f && f !== frame) {
      const vp = doc.surfaces[f].viewport;
      const cs = colorSchemeOf(doc, f);
      if (!viewport) viewport = { width: vp.width, height: vp.height, frame: f };
      else ops.push({ op: "viewport", frame: f, width: vp.width, height: vp.height, ...(cs !== scheme ? { colorScheme: cs } : {}) });
      scheme = cs;
      frame = f;
    }
    if (s.kind === "gap") ops.push({ op: "gap", screen: scr.name });
    else if (scr) {
      if (!started) ops.push({ op: "goto", screen: scr.name, route: scr.route || null, path: startPath(scr.route, j.start, (doc.app && doc.app.seedParam) || "seed"), storage: startStorage(j.start) });
      else if (scr.name !== lastScreen && scr.route) ops.push({ op: "url", screen: scr.name, route: scr.route });
      started = true;
    }
    if (scr) lastScreen = scr.name;
    const tl = compile(s.beats);
    const time = (beat) => ({ at: tl.segments[beat].start, ms: tl.segments[beat].d });
    (s.beats || []).forEach((b, beat) => {
      if (typeof b.screen === "string") {
        const to = doc.screens[b.screen] || {};
        if (to.status === "missing") ops.push({ op: "gap", screen: b.screen });
        else if (b.screen !== lastScreen && to.route) ops.push({ op: "url", screen: b.screen, route: to.route });
        lastScreen = b.screen;
      }
      else if (typeof b.tap === "string") ops.push({ op: "click", anchor: b.tap, label: b.label, beat, ...time(beat) });
      else if (b.tap && typeof b.tap === "object") ops.push({ op: "clickAt", x: b.tap.x, y: b.tap.y, label: b.label, beat, ...time(beat) });
      else if (typeof b.type === "string") ops.push({ op: "type", text: b.type, into: b.into || "draft", label: b.label, beat, ...time(beat), delay: b.ms ?? 40 });
    });
    // How long the app has after each action before the next one: the next action's start, or the step's end.
    let until = tl.total;
    for (let k = ops.length - 1; k >= 0; k--) if (ops[k].at !== undefined) { ops[k].until = until; until = ops[k].at; }
    for (const c of s.checks || []) ops.push({ op: "check", check: c });
    return { n: s.n, title: `${s.n}. ${s.actorLabel}: ${s.action}`, actor: s.actor, action: s.action, response: s.response || null,
      screen: scr ? scr.name : null, screens: s.screens.map((x) => x.name), surface: s.surfaces.join(", ") || null, kind: s.kind, key: stepKey(s), total: tl.total, ops };
  });
  return { id: j.id, title: j.title, trigger: j.triggerText, triggers: j.triggers, outcome: j.outcome, status: j.status, gaps: j.gaps, viewport, colorScheme: viewport ? colorSchemeOf(doc, viewport.frame) : "light", start: j.start || null, steps };
}

const q = (v) => JSON.stringify(v);

/** One check as a line of Playwright code. */
export function checkCode(c) {
  const scope = c.in ? `anchor(page, ${q(c.in)})` : "page";
  const tail = c.label ? ` // ${c.label}` : "";
  if (c.visible !== undefined) return `await expect(${scope}.getByText(${q(c.visible)}).first()).toBeVisible();${tail}`;
  if (c.hidden !== undefined) return `await expect(${scope}.getByText(${q(c.hidden)}).first()).toBeHidden();${tail}`;
  if (c.anchor !== undefined) return `await expect(anchor(page, ${q(c.anchor)})).toBeVisible();${tail}`;
  if (c.url !== undefined) return `await expect(page).toHaveURL(${routeRegex(c.url)});${tail}`;
  return `// TODO check: ${c.note.replace(/\n/g, " ")}`;
}

/**
 * Render a plan as a Playwright spec (TypeScript).
 * opts: { anchorAttr, source, fixme } where source is the journey file, for the header comment.
 * By default every journey is a plain test, so journeys the app does not support yet fail (red).
 * With fixme, wanted journeys and journeys with gaps are test.fixme (skipped).
 * The spec captures evidence for `journeys results`: a screenshot after each action and each step
 * (animations at their end state), step and tap times, whether it ran paced, and video at the viewport's size.
 * It always sets the color scheme (the plan's, light by default), so a run does not depend on the machine's.
 * It runs at the mock's pace from the times in the plan, unless JOURNEYS_PACE=0.
 */
export function toPlaywrightSpec(plan, { anchorAttr = DEFAULT_ANCHOR_ATTR, source, fixme = false } = {}) {
  const L = [];
  const line = (s = "", ind = 0) => L.push("  ".repeat(ind) + s);
  line(`// Journey ${plan.id}${source ? ` (${source})` : ""}.`);
  line("// Written by `journeys export --playwright`. Edit freely: export does not overwrite it without --force.");
  line("// Anchor names come from data-je-anchor in the screen previews and beats. Match them in the app,");
  line("// or set app.anchorAttr in project.json (e.g. data-testid) and export again.");
  line('import { test as base, expect, type Page, type Locator } from "@playwright/test";');
  line();
  line(anchorAttr === "data-testid"
    ? "const anchor = (page: Page, name: string) => page.getByTestId(name).first();"
    : `const anchor = (page: Page, name: string) => page.locator(\`[${anchorAttr}="\${name}"]\`).first();`);
  line();
  line("// Evidence for `journeys results`: screenshots at the start and end of each step and after each");
  line("// action, the box and time of each tap, and step times. Keep these helpers when you edit.");
  line("// The pacing (the numbers passed to step, arrived, tap and type are ms from the journey's beats), the tap");
  line("// times, the screenshot options, the color scheme and the video size come from export: do not set them by hand.");
  line("// After changing the journey's beats, export again (--force) so the times match the walkthrough.");
  line("// JOURNEYS_PACE=0 runs without the waits.");
  line('const PACE = process.env.JOURNEYS_PACE !== "0";');
  line("// The video starts when the page is created; record that time so step and tap times line up with it.");
  line("const test = base.extend({");
  line("page: async ({ page }, use, testInfo) => {", 1);
  line('await testInfo.attach("journeys:video.start", { body: JSON.stringify(Date.now()), contentType: "application/json" });', 2);
  line('await testInfo.attach("journeys:paced", { body: JSON.stringify(PACE), contentType: "application/json" });', 2);
  line("await use(page);", 2);
  line("},", 1);
  line("});");
  line("const attach = (name: string, body: Buffer | string, contentType: string) => test.info().attach(`journeys:${name}`, { body, contentType });");
  line("// Animations are taken at their end state, so a sheet still sliding in is captured fully open.");
  line('const snap = async (page: Page, name: string) => attach(name, await page.screenshot({ animations: "disabled" }), "image/png");');
  line("// The step's clock: it starts when the step has arrived on its screen, where the step starts in the walkthrough.");
  line("let clock = 0;");
  line("const at = async (ms: number) => {");
  line("const left = clock + ms - Date.now();", 1);
  line("if (PACE && clock && left > 0) await new Promise((done) => setTimeout(done, left));", 1);
  line("};");
  line("// A screenshot ends the animations in the page, so a paced run first lets them play out for the video, until `until` at the latest.");
  line("const settle = async (page: Page, until: number) => {");
  line("const left = clock + until - Date.now();", 1);
  line("if (!PACE || !clock || left <= 0) return;", 1);
  line("await page.evaluate((ms: number) => Promise.race([", 1);
  line("new Promise<void>((done) => setTimeout(done, ms)),", 2);
  line("new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => {", 2);
  line("const finite = document.getAnimations().filter((a) => a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));", 3);
  line("Promise.all(finite.map((a) => a.finished.catch(() => {}))).then(() => done());", 3);
  line("}))),", 2);
  line("]), left).catch(() => {});", 1);
  line("};");
  line("const arrived = async (page: Page, n: number, until: number, shoot = true) => {");
  line("clock = Date.now();", 1);
  line("if (!shoot) return;", 1);
  line("await settle(page, until);", 1);
  line("await snap(page, `s${n}.start`);", 1);
  line("};");
  line("// The walkthrough shows the tap marker from `start` for `ms`, then the app reacts: so wait, then click.");
  line("const tap = async (page: Page, name: string, target: Locator | [number, number], start = 0, ms = 0, until = 0) => {");
  line("await at(start);", 1);
  line("const box = Array.isArray(target) ? { x: target[0], y: target[1], width: 0, height: 0 } : await target.boundingBox().catch(() => null);", 1);
  line("await at(start + ms);", 1);
  line("const when = Date.now();", 1);
  line("if (Array.isArray(target)) await page.mouse.click(target[0], target[1]);", 1);
  line("else await target.click();", 1);
  line("if (box) await attach(`${name}.box`, JSON.stringify([box.x, box.y, box.width, box.height]), \"application/json\");", 1);
  line("await attach(`${name}.tap`, JSON.stringify(when), \"application/json\");", 1);
  line("await settle(page, until);", 1);
  line("await snap(page, name);", 1);
  line("};");
  line("// Types into the focused field, one character every `delay` ms from `start`.");
  line("const type = async (page: Page, name: string, text: string, start = 0, delay = 0) => {");
  line("if (!PACE || !delay) { await at(start); await page.keyboard.type(text); }", 1);
  line("else for (const [i, ch] of Array.from(text).entries()) { await at(start + delay * (i + 1)); await page.keyboard.type(ch); }", 1);
  line("await snap(page, name);", 1);
  line("};");
  line("const step = async (page: Page, n: number, title: string, total: number, body: () => Promise<void>) => {");
  line("const began = Date.now();", 1);
  line("clock = 0;", 1);
  line("// A step that fails ends there; one that passes lasts as long as it does in the walkthrough.", 1);
  line("try { await test.step(title, async () => { await body(); await at(total); }); }", 1);
  line("finally {", 1);
  line("const end = Date.now();", 2);
  line("await snap(page, `s${n}`).catch(() => {});", 2);
  line("await attach(`s${n}.time`, JSON.stringify([clock || began, end]), \"application/json\");", 2);
  line("}", 1);
  line("};");
  line();
  const vp = plan.viewport && `{ width: ${plan.viewport.width}, height: ${plan.viewport.height} }`;
  const cs = `colorScheme: ${q(plan.colorScheme === "dark" ? "dark" : "light")}`;
  line(vp ? `test.use({ viewport: ${vp}, ${cs}, video: { mode: "on", size: ${vp} } }); // ${plan.viewport.frame}` : `test.use({ ${cs}, video: "on" });`);
  line();
  const why = !fixme ? null : plan.status === "wanted" ? "journey is wanted, not built yet"
    : plan.gaps ? `${plan.gaps} step${plan.gaps > 1 ? "s" : ""} on missing screens` : null;
  if (why) line(`// fixme: ${why}. Change test.fixme to test when the app supports it.`);
  line(`${why ? "test.fixme" : "test"}(${q(`${plan.id}: ${plan.title}`)}, async ({ page }) => {`);
  const triggers = plan.triggers && plan.triggers.length ? plan.triggers.map((t) => t.text) : [plan.trigger];
  if (triggers.length > 1) { line("// Triggers:", 1); for (const t of triggers) line(`//   - ${t}`, 1); }
  else line(`// Trigger: ${triggers[0]}`, 1);
  line(`// Outcome: ${plan.outcome}`, 1);
  for (const s of plan.steps) {
    line();
    line(`await step(page, ${s.n}, ${q(s.title)}, ${s.total || 0}, async () => {`, 1);
    if (s.response) line(`// App: ${s.response}`, 2);
    const later = (s.screens || []).filter((x) => x !== s.screen);
    const where = [s.screen && `screen ${s.screen}${later.length ? `, then ${later.join(", then ")}` : ""}`, s.surface && `on ${s.surface}`, s.kind === "background" && "background step"].filter(Boolean);
    if (where.length) line(`// ${where.join(", ")}`, 2);
    // The step's clock starts, with a screenshot, once the step has arrived on its screen, before its actions.
    const arrive = (o) => o.op === "viewport" || o.op === "goto" || o.op === "url";
    const startAt = s.ops.findIndex((o) => !arrive(o));
    const shootStart = s.kind !== "gap" && s.kind !== "background" && s.ops.length > 0;
    const first = s.ops.find((o) => o.at !== undefined);
    const arrived = () => { if (s.kind !== "gap") line(`await arrived(page, ${s.n}, ${first ? first.at : s.total || 0}${shootStart ? "" : ", false"});`, 2); };
    s.ops.forEach((o, k) => {
      if (k === startAt) arrived();
      if (o.op === "viewport") {
        line(`await page.setViewportSize({ width: ${o.width}, height: ${o.height} }); // ${o.frame}`, 2);
        if (o.colorScheme) line(`await page.emulateMedia({ colorScheme: ${q(o.colorScheme)} }); // ${o.frame}`, 2);
      }
      else if (o.op === "gap") line(fixme ? `// TODO: screen ${q(o.screen)} is missing. Write this step when it is built.`
        : `throw new Error(${q(`Screen "${o.screen}" is missing. Build it, then write this step.`)});`, 2);
      else if (o.op === "goto") {
        if (o.storage) {
          line("// The journey's start.storage: written before the app loads, and once, so a reload keeps what the app saved.", 2);
          line("await page.addInitScript((data: Record<string, string>) => {", 2);
          line("try {", 3);
          line('if (window !== window.top || sessionStorage.getItem("journeys:start")) return;', 4);
          line('sessionStorage.setItem("journeys:start", "1");', 4);
          line("for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);", 4);
          line("} catch { /* a page with no storage, such as about:blank */ }", 3);
          line(`}, ${q(o.storage)});`, 2);
        }
        line(`await page.goto(${q(o.path || o.route || "/")});${o.route ? "" : ` // TODO: set screens[${q(o.screen)}].route in project.json`}`, 2);
      }
      else if (o.op === "url") line(`await expect(page).toHaveURL(${routeRegex(o.route)}); // ${o.screen}`, 2);
      else if (o.op === "click") line(`await tap(page, "s${s.n}.b${o.beat}", anchor(page, ${q(o.anchor)}), ${o.at}, ${o.ms}, ${o.until});${o.label ? ` // ${o.label}` : ""}`, 2);
      else if (o.op === "clickAt") line(`await tap(page, "s${s.n}.b${o.beat}", [${o.x}, ${o.y}], ${o.at}, ${o.ms}, ${o.until}); // TODO: name this target with an anchor`, 2);
      else if (o.op === "type") line(`await type(page, "s${s.n}.b${o.beat}", ${q(o.text)}, ${o.at}, ${o.delay}); // into the focused field (state key ${q(o.into)})`, 2);
      else if (o.op === "check") line(checkCode(o.check), 2);
    });
    if (startAt < 0) arrived();
    if (!s.ops.some((o) => o.op === "check")) line("// TODO: add checks (what must be true after this step)", 2);
    line("});", 1);
  }
  line("});");
  return L.join("\n") + "\n";
}
