// Journeys as end-to-end tests. No DOM, no Playwright import.
//
// planJourney() turns a journey into ordered operations per step. Two consumers use the plan:
//   toPlaywrightSpec()  renders it as a Playwright test file (journeys export --playwright)
//   src/drift.js        runs it against the live app and reports what no longer matches
//
// Mapping from a step:
//   first on-screen step   goto the screen's route
//   later step, new screen the URL must match the screen's route (when it has one)
//   screen beat            the same URL check, at that point in the step; a missing screen stops the step
//   frame change           set the viewport
//   beats                  tap -> click the anchor, type -> keyboard.type; other beats are visual only
//   checks                 visible, hidden, anchor, url -> assertions; note -> TODO

import { buildModel, stepKey } from "./model.js";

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
 * Plan one journey. doc must pass validate(). Returns
 * { id, title, trigger, triggers, outcome, status, gaps, viewport, steps: [{ n, title, actor, action, response, screen, screens, surface, kind, ops }] }.
 * trigger is every trigger's text on one line; screen is the screen the step starts on, screens every screen it shows.
 */
export function planJourney(doc, journeyOrId) {
  const model = buildModel(doc);
  const j = typeof journeyOrId === "string" ? model.byId[journeyOrId] : model.byId[journeyOrId.id];
  if (!j) throw new Error(`Unknown journey ${typeof journeyOrId === "string" ? journeyOrId : journeyOrId.id}`);
  let started = false, lastScreen = null, frame = null, viewport = null;
  const steps = j.steps.map((s) => {
    const ops = [];
    const scr = s.screen;
    const f = s.frames[0] || null;
    if (f && f !== frame) {
      const vp = doc.surfaces[f].viewport;
      if (!viewport) viewport = { ...vp, frame: f };
      else ops.push({ op: "viewport", frame: f, width: vp.width, height: vp.height });
      frame = f;
    }
    if (s.kind === "gap") ops.push({ op: "gap", screen: scr.name });
    else if (scr) {
      if (!started) ops.push({ op: "goto", screen: scr.name, route: scr.route || null });
      else if (scr.name !== lastScreen && scr.route) ops.push({ op: "url", screen: scr.name, route: scr.route });
      started = true;
    }
    if (scr) lastScreen = scr.name;
    (s.beats || []).forEach((b, beat) => {
      if (typeof b.screen === "string") {
        const to = doc.screens[b.screen] || {};
        if (to.status === "missing") ops.push({ op: "gap", screen: b.screen });
        else if (b.screen !== lastScreen && to.route) ops.push({ op: "url", screen: b.screen, route: to.route });
        lastScreen = b.screen;
      }
      else if (typeof b.tap === "string") ops.push({ op: "click", anchor: b.tap, label: b.label, beat });
      else if (b.tap && typeof b.tap === "object") ops.push({ op: "clickAt", x: b.tap.x, y: b.tap.y, label: b.label, beat });
      else if (typeof b.type === "string") ops.push({ op: "type", text: b.type, into: b.into || "draft", label: b.label, beat });
    });
    for (const c of s.checks || []) ops.push({ op: "check", check: c });
    return { n: s.n, title: `${s.n}. ${s.actorLabel}: ${s.action}`, actor: s.actor, action: s.action, response: s.response || null,
      screen: scr ? scr.name : null, screens: s.screens.map((x) => x.name), surface: s.surfaces.join(", ") || null, kind: s.kind, key: stepKey(s), ops };
  });
  return { id: j.id, title: j.title, trigger: j.triggerText, triggers: j.triggers, outcome: j.outcome, status: j.status, gaps: j.gaps, viewport, steps };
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
 * The spec captures evidence for `journeys results`: a screenshot after each action and each step,
 * step times, and video.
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
  line("// action, the box of each tapped element, and step times. Keep these helpers when you edit.");
  line("// The video starts when the page is created; record that time so step times line up with it.");
  line("const test = base.extend({");
  line('page: async ({ page }, use, testInfo) => { await testInfo.attach("journeys:video.start", { body: JSON.stringify(Date.now()), contentType: "application/json" }); await use(page); },', 1);
  line("});");
  line("const attach = (name: string, body: Buffer | string, contentType: string) => test.info().attach(`journeys:${name}`, { body, contentType });");
  line("const snap = async (page: Page, name: string) => attach(name, await page.screenshot(), \"image/png\");");
  line("const tap = async (page: Page, name: string, target: Locator) => {");
  line("const box = await target.boundingBox().catch(() => null);", 1);
  line("await target.click();", 1);
  line("if (box) await attach(`${name}.box`, JSON.stringify([box.x, box.y, box.width, box.height]), \"application/json\");", 1);
  line("await snap(page, name);", 1);
  line("};");
  line("const step = async (page: Page, n: number, title: string, body: () => Promise<void>) => {");
  line("const start = Date.now();", 1);
  line("try { await test.step(title, body); }", 1);
  line("finally {", 1);
  line("await snap(page, `s${n}`).catch(() => {});", 2);
  line("await attach(`s${n}.time`, JSON.stringify([start, Date.now()]), \"application/json\");", 2);
  line("}", 1);
  line("};");
  line();
  line(`test.use({ ${plan.viewport ? `viewport: { width: ${plan.viewport.width}, height: ${plan.viewport.height} }, ` : ""}video: "on" });${plan.viewport ? ` // ${plan.viewport.frame}` : ""}`);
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
    line(`await step(page, ${s.n}, ${q(s.title)}, async () => {`, 1);
    if (s.response) line(`// App: ${s.response}`, 2);
    const later = (s.screens || []).filter((x) => x !== s.screen);
    const where = [s.screen && `screen ${s.screen}${later.length ? `, then ${later.join(", then ")}` : ""}`, s.surface && `on ${s.surface}`, s.kind === "background" && "background step"].filter(Boolean);
    if (where.length) line(`// ${where.join(", ")}`, 2);
    // A screenshot once the step has arrived on its screen, before its actions.
    const arrive = (o) => o.op === "viewport" || o.op === "goto" || o.op === "url";
    const startAt = s.ops.findIndex((o) => !arrive(o));
    const shootStart = s.kind !== "gap" && s.kind !== "background";
    s.ops.forEach((o, k) => {
      if (shootStart && k === startAt) line(`await snap(page, "s${s.n}.start");`, 2);
      if (o.op === "viewport") line(`await page.setViewportSize({ width: ${o.width}, height: ${o.height} }); // ${o.frame}`, 2);
      else if (o.op === "gap") line(fixme ? `// TODO: screen ${q(o.screen)} is missing. Write this step when it is built.`
        : `throw new Error(${q(`Screen "${o.screen}" is missing. Build it, then write this step.`)});`, 2);
      else if (o.op === "goto") line(o.route ? `await page.goto(${q(o.route)});` : `await page.goto("/"); // TODO: set screens[${q(o.screen)}].route in project.json`, 2);
      else if (o.op === "url") line(`await expect(page).toHaveURL(${routeRegex(o.route)}); // ${o.screen}`, 2);
      else if (o.op === "click") line(`await tap(page, "s${s.n}.b${o.beat}", anchor(page, ${q(o.anchor)}));${o.label ? ` // ${o.label}` : ""}`, 2);
      else if (o.op === "clickAt") { line(`await page.mouse.click(${o.x}, ${o.y}); // TODO: name this target with an anchor`, 2); line(`await snap(page, "s${s.n}.b${o.beat}");`, 2); }
      else if (o.op === "type") { line(`await page.keyboard.type(${q(o.text)}); // into the focused field (state key ${q(o.into)})`, 2); line(`await snap(page, "s${s.n}.b${o.beat}");`, 2); }
      else if (o.op === "check") line(checkCode(o.check), 2);
    });
    if (shootStart && startAt < 0 && s.ops.length) line(`await snap(page, "s${s.n}.start");`, 2);
    if (!s.ops.some((o) => o.op === "check")) line("// TODO: add checks (what must be true after this step)", 2);
    line("});", 1);
  }
  line("});");
  return L.join("\n") + "\n";
}
