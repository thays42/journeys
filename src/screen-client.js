// Helper for preview pages. Include it in a screen page, then:
//   onJourneyStep((step) => render(step.state));
// step = { journey, step, screen, state, ext, chrome: { keyboard: px } }. It fires on load (from the URL hash)
// and on every step change (from postMessage), so one page serves a whole journey.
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
  window.parent.postMessage({ type: "journey-explorer:anchors", anchors }, "*");
}

export function onJourneyStep(cb) {
  let last = null;
  const fire = (m) => { const k = JSON.stringify(m); if (k !== last) { last = k; cb(m); requestAnimationFrame(reportAnchors); } };
  const fromHash = () => {
    const m = /(?:^|[#&])je=([^&]*)/.exec(location.hash);
    if (m) { try { fire(JSON.parse(decodeURIComponent(m[1]))); } catch (e) { console.warn("journey-explorer: bad state in hash", e); } }
  };
  window.addEventListener("message", (e) => { if (e.data && e.data.type === "journey-explorer:step") fire(e.data); });
  window.addEventListener("hashchange", fromHash);
  fromHash();
}
