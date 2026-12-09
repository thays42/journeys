// Helper for preview pages. Include it in a screen page, then:
//   onJourneyStep((step) => render(step.state));
// step = { journey, step, screen, state, ext, chrome: { keyboard: px } }. It fires on load (from the URL hash)
// and on every step change (from postMessage), so one page serves a whole journey.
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

export function onJourneyStep(cb) {
  let last = null;
  // The page's render runs outside any parse try: its errors are render errors, reported as such.
  const fire = (m) => {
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
