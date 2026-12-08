// Helper for preview pages. Include it in a screen page, then:
//   onJourneyStep((step) => render(step.state));
// step = { journey, step, screen, state, ext }. It fires on load (from the URL hash)
// and on every step change (from postMessage), so one page serves a whole journey.
export function onJourneyStep(cb) {
  let last = null;
  const fire = (m) => { const k = JSON.stringify(m); if (k !== last) { last = k; cb(m); } };
  const fromHash = () => {
    const m = /(?:^|[#&])je=([^&]*)/.exec(location.hash);
    if (m) { try { fire(JSON.parse(decodeURIComponent(m[1]))); } catch (e) { console.warn("journey-explorer: bad state in hash", e); } }
  };
  window.addEventListener("message", (e) => { if (e.data && e.data.type === "journey-explorer:step") fire(e.data); });
  window.addEventListener("hashchange", fromHash);
  fromHash();
}
