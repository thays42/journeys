// Helper for preview pages. Include it in a screen page, then:
//   onJourneyStep((step) => render(step.state));
// step = { journey, step, screen, state, fixtures, start, ext, chrome: { keyboard, theme } }:
//   journey, step   the journey's id and the step's number in it
//                   (product explorer: useCase and journey are the use case's id, step its display number
//                   such as "2a.1", stepId the step's id)
//   screen          the screen on show now (a screen beat changes it within a step)
//   screenState     the screen state on show now (product explorer), null for the screen's default
//   state           the state at this moment
//   fixtures        project.json's sample data, unchanged; left out when the project has none
//   start           the journey's start ({ params, seed, storage }), unchanged; left out when the journey has none
//   ext             host-specific step data, untouched
//   chrome.keyboard height in px of the on-screen keyboard now (0 when down)
//   chrome.theme    "light" or "dark": the surface's colorScheme, not the explorer's theme
// It fires on load (from the URL hash) and on every step change (from postMessage), so one page serves a whole journey.
//
// Before each render the page is put in chrome.theme: applyColorScheme(theme) sets the page's color-scheme and
// makes its own prefers-color-scheme rules follow the theme instead of the system, so a stylesheet written for
// the system setting needs no change. Stylesheets from another origin cannot be read and are left alone.
// Call applyColorScheme yourself after adding a stylesheet outside a render.
//
// A render callback that throws is logged with console.error and reported to the explorer as
// { type: "journeys:error", message }, which shows it over the preview. Do not catch render errors yourself.
//
// Tap beats find their targets by anchor name. Mark elements with data-je-anchor="name"
// and this helper reports their rectangles to the explorer after every render.
export function reportAnchors() {
  if (window.parent === window) return;
  const anchors = {};
  document.querySelectorAll("[data-je-anchor]").forEach((el) => {
    const r = el.getBoundingClientRect();
    anchors[el.dataset.jeAnchor] = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  });
  window.parent.postMessage({ type: "journeys:anchors", anchors }, "*");
}

/** Tell the explorer the page failed to render, so the stage shows it. Also logs it. */
export function reportError(err) {
  const message = err && err.message ? String(err.message) : String(err);
  console.error("journeys: render failed", err);
  if (window.parent !== window) window.parent.postMessage({ type: "journeys:error", message }, "*");
}

// A media feature that is always true, and one that never is, to stand in for (prefers-color-scheme: ...).
// Both are plain features, so they fit wherever the original stood: after "and", inside "not", in a list.
const MQ_TRUE = "(min-width: 0px)", MQ_FALSE = "(min-width: 99999999px)";
const SCHEME_FEATURE = /\(\s*prefers-color-scheme\s*(?::\s*([a-z-]+)\s*)?\)/gi;
const mediaWas = new WeakMap();   // MediaList -> its text as the page wrote it
const sheetDone = new WeakMap();  // sheet -> "theme:rule count" when it was last walked

/**
 * Show the page in a color scheme, "light" or "dark", whatever the system setting is. Anything else does nothing.
 * Sets color-scheme on the root element, and rewrites each prefers-color-scheme media query in the page's
 * stylesheets (style and link elements, @import, nested @media, adopted sheets) so it evaluates as that scheme.
 * The original text is kept, so it can be called again with the other scheme, and again after sheets are added.
 */
export function applyColorScheme(theme) {
  if (theme !== "dark" && theme !== "light") return;
  document.documentElement.style.colorScheme = theme;
  const force = (media) => {
    if (!media) return;
    let was = mediaWas.get(media);
    if (was === undefined) {
      was = media.mediaText;
      SCHEME_FEATURE.lastIndex = 0;
      if (!SCHEME_FEATURE.test(was)) return;
      mediaWas.set(media, was);
    }
    // The bare feature (prefers-color-scheme) is true for either scheme.
    const text = was.replace(SCHEME_FEATURE, (_, v) => (!v || v.toLowerCase() === theme ? MQ_TRUE : MQ_FALSE));
    if (media.mediaText !== text) media.mediaText = text;
  };
  // Both return whether an @import was met: its sheet may still be loading, so the walk is not final.
  const walkRules = (rules) => {
    let imports = false;
    for (const r of rules) {
      if (r.media) force(r.media);               // @media, @import with a media query
      if (r.styleSheet !== undefined) { imports = true; if (r.styleSheet) walkSheet(r.styleSheet); }   // @import
      if (r.cssRules && r.cssRules.length && walkRules(r.cssRules)) imports = true;   // @media, @supports, @layer, @container, nested rules
    }
    return imports;
  };
  const walkSheet = (sheet) => {
    force(sheet.media);                          // <link media>, <style media>
    let rules;
    try { rules = sheet.cssRules; } catch { return; }   // another origin: cannot be read
    if (!rules) return;
    // Messages arrive on every animation frame, so a sheet is walked again only when the scheme or its rules changed.
    const mark = theme + ":" + rules.length;
    if (sheetDone.get(sheet) === mark) return;
    if (!walkRules(rules)) sheetDone.set(sheet, mark);
  };
  for (const sheet of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) walkSheet(sheet);
}

/**
 * onJourneyStep(cb, { states }): call cb with each step message. states (optional) lists the screen states this page
 * draws; it is sent once, answering the first message, as { type: "journeys:states", states }, so the explorer can
 * mark a reached state the preview does not draw (spec: "Previews and screen states").
 */
export function onJourneyStep(cb, { states } = {}) {
  let last = null, told = false;
  const tell = () => {
    if (told || !Array.isArray(states) || window.parent === window) return;
    told = true;
    window.parent.postMessage({ type: "journeys:states", states: states.map(String) }, "*");
  };
  // The page's render runs outside any parse try: its errors are render errors, reported as such.
  const fire = (m) => {
    // Every message, not only a changed one: the page may have added a stylesheet since the last.
    if (m && m.chrome && m.chrome.theme) applyColorScheme(m.chrome.theme);
    tell();
    const k = JSON.stringify(m);
    if (k === last) return;
    last = k;
    try {
      const r = cb(m);
      // An async render reports anchors when it settles, and none when it rejects, so the error stays on show.
      if (r && typeof r.then === "function") { r.then(() => requestAnimationFrame(reportAnchors), reportError); return; }
    } catch (e) { reportError(e); return; }
    requestAnimationFrame(reportAnchors);
  };
  const fromHash = () => {
    const h = /(?:^|[#&])je=([^&]*)/.exec(location.hash);
    if (!h) return;
    let m;
    try { m = JSON.parse(decodeURIComponent(h[1])); } catch (e) { console.warn("journeys: bad state in hash", e); return; }
    fire(m);
  };
  window.addEventListener("message", (e) => { if (e.data && e.data.type === "journeys:step") fire(e.data); });
  window.addEventListener("hashchange", fromHash);
  fromHash();
}
