// Review comments on a use case (spec: "CLI and skills": a comment anchors to a use case and a step id, main or
// extension, or none). The built file is read-only, so a reader's comments are kept in this browser and copied out
// for Claude (journeys comments import); under serve the comments in review/comments.json are listed.
import { html, useMemo, useState } from "../vendor/preact-htm.js";
import { useStore } from "./store.js";
import { applyReview, importComments } from "../comments.js";
import { numbers, mainOf, extsOf, extStepsOf, stepId } from "./numbers.js";
import { Button, Chip } from "./ui.js";

const AUTHOR_KEY = "journeys-author";
const STATUS_WORD = { open: "Open comment", addressed: "Addressed", resolved: "Resolved" };
const keyOf = (data) => `journeys-comments:${(data.project && data.project.project && data.project.project.name) || "project"}`;
const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

/** The comments this browser added to a built file: { comments }. */
const localOf = (data) => { const l = read(keyOf(data), null); return l && Array.isArray(l.comments) ? l : { comments: [] }; };

/** Every comment the page knows: the file's (review/comments.json at build or serve time), then this browser's. */
export function allComments(data, local) {
  const own = (data.comments && Array.isArray(data.comments.comments) ? data.comments.comments : []);
  try { return importComments({ comments: own }, local.comments).review.comments; } catch { return own; }
}

/** The places a comment can be on: the use case, then each step by its display number. */
function placesOf(u) {
  const nums = numbers(u);
  const out = [{ id: "", label: "The use case as a whole" }];
  const add = (st, id) => out.push({ id, label: `Step ${nums.step.get(id) || id}${st.action ? ` · ${String(st.action).slice(0, 60)}` : ""}` });
  mainOf(u).forEach((st, i) => add(st, stepId(st, i)));
  for (const x of nums.order) {
    const e = extsOf(u).find((y) => y.id === x);
    if (e) extStepsOf(e).forEach((st, i) => add(st, stepId(st, i, `${x}.`)));
  }
  return out;
}

/** The Comments region of a Use case page. */
export function Comments({ useCase: u }) {
  const store = useStore();
  const { data, served } = store.state;
  const [local, setLocal] = useState(() => localOf(data));
  const [text, setText] = useState("");
  const [on, setOn] = useState("");
  const [author, setAuthor] = useState(() => read(AUTHOR_KEY, "Reviewer"));
  const [note, setNote] = useState(null);
  const all = allComments(data, local);
  const mine = all.filter((c) => c.useCase === u.id);
  const places = useMemo(() => placesOf(u), [u]);
  const placeLabel = (c) => (c.step ? (places.find((p) => p.id === c.step) || { label: `Step ${c.step}` }).label.split(" · ")[0] : "Use case");
  if (served && !mine.length) return null;

  function add() {
    if (!text.trim()) return;
    const next = applyReview(local, { op: "add", comment: { useCase: u.id, step: on || null, text: text.trim(), author: author.trim() || "Reviewer" } });
    write(keyOf(data), next);
    write(AUTHOR_KEY, author.trim() || "Reviewer");
    setLocal(next);
    setText("");
  }
  function copy() {
    const out = JSON.stringify({ journeysReview: 1, comments: allComments(data, localOf(data)) }, null, 2);
    const done = () => setNote("Copied. Paste it to Claude, who runs: journeys comments import");
    (navigator.clipboard ? navigator.clipboard.writeText(out) : Promise.reject()).then(done, () => { prompt("Copy these comments:", out); });
  }
  const keys = (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } };

  return html`<section class="ja-comments" aria-labelledby="ja-comments-h">
    <h2 id="ja-comments-h" class="ja-h2">Comments${mine.length ? html` <span class="ja-muted">· ${mine.length}</span>` : null}</h2>
    ${mine.length ? html`<ul class="ja-comment-list">${mine.map((c) => html`<li key=${c.id} class="ja-comment" data-comment=${c.id}>
      <span class="ja-row"><${Chip} tone=${c.status === "resolved" ? "ok" : "muted"}>${STATUS_WORD[c.status] || c.status}<//><span class="ja-muted">${placeLabel(c)} · ${c.author}</span></span>
      <p class="ja-comment-text">${c.text}</p>
      ${c.replies.filter((r) => r.text).map((r, i) => html`<p key=${i} class=${r.author === "Claude" ? "ja-comment-reply ja-claude-text" : "ja-comment-reply"}><span class="ja-muted">${r.author}:</span> ${r.text}</p>`)}
    </li>`)}</ul>` : html`<p class="ja-muted">No comments on this use case.</p>`}
    ${served ? html`<p class="ja-muted">From review/comments.json. Claude reads and answers them with journeys comments.</p>` : html`
      <div class="ja-comment-form">
        <label class="ja-comment-field"><span aria-hidden="true">On</span>
          <select class="ja-input" aria-label="On" value=${on} onChange=${(e) => setOn(e.currentTarget.value)}>
            ${places.map((p) => html`<option key=${p.id} value=${p.id}>${p.label}</option>`)}
          </select></label>
        <textarea class="ja-input ja-comment-box" rows="3" aria-label="Your comment" placeholder="What reads wrong, or is missing?" value=${text}
          onInput=${(e) => setText(e.currentTarget.value)} onKeyDown=${keys}></textarea>
        <span class="ja-row">
          <input class="ja-input ja-comment-name" aria-label="Your name" value=${author} onInput=${(e) => setAuthor(e.currentTarget.value)} />
          <${Button} variant="primary" onClick=${add} disabled=${!text.trim()}>Comment<//>
          ${all.length ? html`<${Button} onClick=${copy}>Copy comments for Claude<//>` : null}
        </span>
        <p class="ja-muted" role="status">${note || "This page cannot save to the project, so comments stay in this browser. Copy them and paste them to Claude."}</p>
      </div>`}
  </section>`;
}
