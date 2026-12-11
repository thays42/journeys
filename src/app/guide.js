// The Guide: an in-app tutorial. It lists the steps a model usually grows by, ticks the ones this model already shows,
// and links to where the next one is done.
import { html } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { guideSteps } from "./guide-steps.js";

export function Guide() {
  const store = useStore();
  const steps = guideSteps(store.state.data);
  const n = steps.filter((s) => s.done).length;
  return html`<section class="ja-guide">
    <h1 class="ja-h1">Guide</h1>
    <p class="ja-lede">${n === steps.length ? "Every step is done. The model has all its layers."
      : "A model grows in layers, from a sketch to a full description. These steps are the usual order. Each is ticked when the model shows it, so you can do them in any order or skip one."}</p>
    <p class="ja-guide-count"><strong>${n} of ${steps.length}</strong> done</p>
    <ol class="ja-guide-list">${steps.map((s, i) => html`<li key=${s.id} class="ja-guide-step" data-guide-step=${s.id} data-done=${String(s.done)} data-next=${String(s.next)}>
      <span class="ja-guide-mark" aria-hidden="true">${s.done ? "✓" : i + 1}</span>
      <div class="ja-guide-body">
        <h2 class="ja-h3">${s.title} <span class="ja-guide-state">${s.done ? "Done" : s.next ? "Next" : ""}</span></h2>
        <p>${s.why}</p>
        ${s.done ? null : html`<p class="ja-guide-how">${s.how}</p>`}
        <p><a class=${s.next ? "ja-btn ja-btn-primary" : "ja-guide-link"} href=${s.href}>${s.done ? `Open ${s.go}` : `Show me: ${s.go}`}</a></p>
      </div>
    </li>`)}</ol>
    <p class="ja-note">The written tutorial, <code>docs/tutorial.md</code>, part 4, does the same steps on an example with the output to expect.</p>
  </section>`;
}
