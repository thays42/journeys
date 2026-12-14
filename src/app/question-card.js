// The question card: what an open question asks, in plain words, with what you must know to decide it on the card
// (the situation, where it is, why the model asks) and the rest one click away (the Map at that step, the object,
// screen or condition behind it, how other use cases answered it, the raw key). Used by Coverage, the Map and the Inbox.
import { html, useState } from "../vendor/preact-htm.js";
import { href } from "./router.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const vals = (o) => (isObj(o) ? o : {});
const labelOf = (dict, k) => (isObj(vals(dict)[k]) && (vals(dict)[k].label || vals(dict)[k].title)) || k;
const CAUSE = { timer: "a timer", external: "an outside system", actor: "someone", derived: "a change elsewhere" };
const causeWords = (s) => s.split("/").map((c) => CAUSE[c] || c).join(" or ");

/** The use case's main steps (plain objects). */
const mainSteps = (u) => ((u && u.steps) || []).filter(isObj);

/**
 * The plain-words context of open question c ({ key, kind, question, anchor }) in use case uc (null: the whole product).
 * → { situation: [text parts; { b } bold, { i } italic], where: { uc, n, action, screen, actor } | null, why: { text, href } | null,
 *     map: hash of the Map at the question | null }
 */
export function explainQuestion(data, uc, c) {
  const p = (data && data.project) || {};
  const steps = mainSteps(uc);
  const i = steps.findIndex((s) => s.id === c.anchor);
  const st = i >= 0 ? steps[i] : null;
  const who = (a) => labelOf(p.personas, a) !== a ? labelOf(p.personas, a) : labelOf(p.actors, a);
  const person = st && st.actor ? who(st.actor) : uc && (uc.personas || [])[0] ? who(uc.personas[0]) : "the person";
  const act = st ? String(st.action || st.id).trim().replace(/[.\s]+$/, "") : "";
  const at = st ? [`At step ${i + 1} (`, { i: act }, "), "] : [];
  const after = st ? [`After step ${i + 1} (`, { i: act }, "), "] : [];
  const key = String(c.key || "");
  const q = String(c.question || key);
  const clean = (x) => String(x).replace(/[.,;:]+$/, "");
  const kind = c.kind || key.slice(0, key.indexOf(":"));
  const obj = (t) => labelOf(p.objects, t).toLowerCase();
  const objWhy = (t, f, s) => ({ text: `${labelOf(p.objects, t)} can go from ${f} to ${s}`, href: href("object", t) });
  let situation = null, why = null, m;

  // Object questions carry their facts (gen, type, from, to, causes): read those, not the words.
  const g = c.gen, T = c.type, F = c.from, S = c.to, CS = (c.causes || []).join("/");
  if (g === "while-held") {
    situation = [...after, `the ${obj(T)} is `, { b: F }, `. While this use case goes on, ${causeWords(CS || "derived")} can move it to `, { b: S }, ". What happens then?"];
    why = objWhy(T, F, S);
  } else if (g === "other-way-out") {
    situation = [...at, `the ${obj(T)} leaves `, { b: F }, ". It can also go to ", { b: S }, " instead. What if it does?"];
    why = objWhy(T, F, S);
  } else if (g === "already-moved" || g === "not-yet") {
    situation = [`This use case expects the ${obj(T)} to be `, { b: F }, " when it starts. It may ", g === "not-yet" ? "still" : "already", " be ", { b: S }, ". What then?"];
    why = objWhy(T, g === "not-yet" ? S : F, g === "not-yet" ? F : S);
  } else if (g === "already-exists") {
    situation = [...(st ? [`Step ${i + 1} (`, { i: act }, `) makes a new ${obj(T)}. `] : []), "What if there already is one?"];
    why = { text: `${labelOf(p.objects, T)} in Objects`, href: href("object", T) };
  } else if (g === "there-is-none") {
    situation = [`This use case needs a ${obj(T)} that already exists. What if there is none yet?`];
    why = { text: `${labelOf(p.objects, T)} in Objects`, href: href("object", T) };
  } else if (g === "already-there") {
    situation = [...at, `${person} makes the ${obj(T)} `, { b: S }, ". What if it is already ", { b: S }, "?"];
    why = { text: `${labelOf(p.objects, T)} in Objects`, href: href("object", T) };
  } else if (g === "screen-state" && c.screen) {
    situation = [{ b: c.screen }, " can show ", { b: c.state }, ". What happens here when it does?"];
  } else if (kind === "input" && (m = /^input:([^@]+)/.exec(key))) {
    situation = [...at, `${person} enters the `, { b: m[1] }, ". What if it is empty, too long, or not valid?"];
  } else if (kind === "object" && (m = /^while held: (\S+) (\S+) -> (\S+) \(([^)]*)\)/.exec(q))) {
    const [, t, cur, s, cs] = m;
    situation = [...after, `the ${obj(t)} is `, { b: cur }, `. While this use case goes on, ${causeWords(cs)} can move it to `, { b: s }, ". What happens then?"];
    why = objWhy(t, cur, s);
  } else if (kind === "object" && (m = /^other way out: (\S+) (\S+) -> (\S+)/.exec(q))) {
    const [, t, f, s] = m;
    situation = [...at, `the ${obj(t)} leaves `, { b: f }, ". It can also go to ", { b: s }, " instead. What if it does?"];
    why = objWhy(t, f, s);
  } else if (kind === "object" && (m = /^already moved: (\S+) may be (\S+), not (\S+)/.exec(q))) {
    const [, t, s, cur] = m.map(clean);
    situation = [`This use case expects the ${obj(t)} to be `, { b: cur }, " when it starts. It may already be ", { b: s }, ". What then?"];
    why = objWhy(t, cur, s);
  } else if (kind === "object" && (m = /^already exists: there may already be an? (\S+)/.exec(q))) {
    situation = [...(st ? [`Step ${i + 1} (`, { i: act }, `) makes a new ${obj(m[1])}. `] : []), `What if there already is one?`];
    why = { text: `${labelOf(p.objects, m[1])} in Objects`, href: href("object", m[1]) };
  } else if (kind === "object" && (m = /^there is none: no (\S+) yet/.exec(q))) {
    situation = [`This use case needs a ${obj(m[1])} that already exists. What if there is none yet?`];
    why = { text: `${labelOf(p.objects, m[1])} in Objects`, href: href("object", m[1]) };
  } else if (kind === "object" && (m = /^not yet: (\S+) may still be (\S+), not (\S+)/.exec(q))) {
    const [, t, f, cur] = m.map(clean);
    situation = [`This use case expects the ${obj(t)} to be `, { b: cur }, ". It may still be ", { b: f }, ". What then?"];
    why = objWhy(t, f, cur);
  } else if (kind === "object" && (m = /^already there: already (\S+)/.exec(q)) && (m = [m[0], /^object:([^:]+):/.exec(key)?.[1], m[1]])[1]) {
    situation = [...at, `${person} makes the ${obj(m[1])} `, { b: m[2] }, ". What if it is already ", { b: m[2] }, "?"];
    why = { text: `${labelOf(p.objects, m[1])} in Objects`, href: href("object", m[1]) };
  } else if (kind === "object" && (m = /^(.+) shows (.+)$/.exec(q))) {
    situation = [{ b: m[1] }, " can show ", { b: m[2] }, ". What happens here when it does?"];
  } else if (kind === "edit" && (m = /^edit:(.+)$/.exec(key))) {
    situation = [...after, `the ${obj(m[1])} can still be changed. What if they change it again, or two people change it at once?`];
    why = { text: `${labelOf(p.objects, m[1])} in Objects`, href: href("object", m[1]) };
  } else if (kind === "race" && (m = /: (\S+) (\S+) -> (\S+)$/.exec(q))) {
    const [, t, f, s] = m;
    situation = [...at, `${person} moves the ${obj(t)} from ${f} to `, { b: s }, ". A timer or an outside system can do it first. What then?"];
    why = objWhy(t, f, s);
  } else if (kind === "reverse" && (m = /: (\S+) (\S+) -> (\S+)$/.exec(q))) {
    const [, t, to, f] = m;
    situation = [...at, `the ${obj(t)} becomes `, { b: to }, ". What if they take it back to ", { b: f }, "?"];
    why = objWhy(t, to, f);
  } else if (kind === "after" && (m = /: (\S+) (\S+) -> (\S+)$/.exec(q))) {
    const [, t, cur, s] = m;
    situation = [`When this use case ends, the ${obj(t)} is `, { b: cur }, ". Later, someone can change it to ", { b: s }, ". Does this use case need to say what happens then?"];
    why = objWhy(t, cur, s);
  } else if (kind === "screen" && (m = /^(.+) shows (.+)$/.exec(q))) {
    const sc = (/^screen:([^:]+):/.exec(key) || [])[1] || m[1];
    situation = [{ b: m[1] }, " can show ", { b: m[2] }, ", and no step shows it yet. What does the person see and do then?"];
    why = { text: `${m[1]} has the state ${m[2]}, in Screens`, href: href("screen", sc) };
  } else if (kind === "condition" && (m = /^condition:([^=@]+)(?:=([^@]+))?/.exec(key))) {
    const cd = vals(p.conditions)[m[1]];
    const name = isObj(cd) && cd.label ? (m[2] ? `${cd.label} is ${m[2]}` : cd.label) : null;
    const what = name ? [{ b: name }, ...(isObj(cd) && cd.description && !m[2] ? [` (${clean(cd.description)})`] : [])] : [{ b: clean(q) }];
    situation = /\?$/.test(q) && !name ? [q]
      : [uc ? "While this use case runs, this can be true: " : "Anywhere in the product, this can be true: ", ...what, uc ? ". What changes then?" : ". What does the product do then?"];
    why = { text: `${(isObj(cd) && cd.label) || m[1]}, in Conditions`, href: href("conditions", null, null, { c: m[1] }) };
  } else if (kind === "limit" && (m = /^limit:([^@]+)/.exec(key))) {
    situation = [...at, "the limit ", { b: labelOf(p.limits, m[1]) }, " can be reached. What then?"];
    why = { text: "Limits, in Conditions", href: href("conditions") };
  } else if (kind === "permission" && (m = /^permission:([^@]+)/.exec(key))) {
    situation = [...at, "what if the person does not have the role ", { b: m[1] }, "?"];
  } else if (kind === "backout") {
    situation = [...at, `what if ${person} backs out or skips it?`];
  } else if (kind === "silent" && (m = /^silent:([^@]+)/.exec(key))) {
    situation = [...at, `${who(m[1])} has to act. What if they never do, or do it late?`];
  } else if (kind === "agent" && (m = /^agent:([^@]+)/.exec(key))) {
    situation = [...at, `${who(m[1])} (an agent) acts. What if it refuses, gets it wrong, does only part, or says nothing?`];
  } else if (kind === "external" && (m = /^external:([^@]+)/.exec(key))) {
    situation = [...at, `the outside system ${who(m[1])} is used. What if it is slow, fails, or disagrees?`];
  } else if (kind === "variant" && (m = /^variant:([^:]+):(.+)$/.exec(key))) {
    situation = ["This use case varies by ", { b: m[1] }, ". What is different when it is ", { b: m[2] }, "?"];
  }
  if (situation && situation.length && typeof situation[0] === "string") situation[0] = situation[0][0].toUpperCase() + situation[0].slice(1);
  const where = uc ? { uc, n: st ? i + 1 : null, action: st ? st.action : null, screen: st ? st.screen : null, actor: st && st.actor ? who(st.actor) : null } : null;
  const map = uc ? href("uc", uc.id, "map", { q: key }) : null;
  return { situation: situation || [q], where, why, map };
}

/** How the other use cases decided the same question (same kind and key without the step). */
export function similarOf(data, ucId, key) {
  const base = String(key).replace(/@.*$/, "");
  const out = { total: 0, by: {} };
  for (const [id, d] of Object.entries(((data && data.derived) || {}).useCases || {})) {
    if (id === ucId) continue;
    for (const c of d.candidates || []) {
      if (String(c.key).replace(/@.*$/, "") !== base) continue;
      out.total++;
      out.by[c.status] = (out.by[c.status] || 0) + 1;
    }
  }
  return out;
}

const STATUS_WORD = { open: "open", handled: "answered by an extension", rule: "by a rule", "not-applicable": "not applicable", elsewhere: "answered elsewhere" };

export function QuestionSentence({ data, uc, c }) { return html`<${Parts} parts=${explainQuestion(data, uc, c).situation} />`; }

function Parts({ parts }) {
  return parts.map((x, i) => (typeof x === "string" ? x : x.b ? html`<strong key=${i}>${x.b}</strong>` : html`<em key=${i}>${x.i}</em>`));
}

/**
 * The context of an open question: the situation sentence, where it is, why the model asks, then links.
 * uc: the use case (null for a product-wide question). showWhere: false where the page already says it (the Map).
 */
export function QuestionContext({ data, uc, c, showWhere = true, showMap = true, showSit = true, showWhy = true }) {
  const [details, setDetails] = useState(false);
  const x = explainQuestion(data, uc, c);
  const sim = uc ? similarOf(data, uc.id, c.key) : { total: 0 };
  return html`<div class="ja-qcard">
    ${showSit ? html`<p class="ja-qcard-sit"><${Parts} parts=${x.situation} /></p>` : null}
    ${showWhere && x.where ? html`<p class="ja-qcard-where"><span class="ja-cap">Where</span>
      <a href=${href("uc", uc.id, "definition")}>${uc.title || uc.id}</a>${x.where.n ? html` · step ${x.where.n}${x.where.screen ? `, on ${x.where.screen}` : ""}${x.where.actor ? `, ${x.where.actor}` : ""}` : ""}</p>` : null}
    ${showWhy && x.why ? html`<p class="ja-qcard-why"><span class="ja-cap">Why it asks</span> <a href=${x.why.href}>${x.why.text}</a></p>` : null}
    <p class="ja-qcard-more">
      ${showMap && x.map ? html`<a href=${x.map}>Show on the Map</a>` : null}
      ${sim.total ? html`<span class="ja-muted">${showMap && x.map ? " · " : ""}Same question in ${sim.total} other use case${sim.total === 1 ? "" : "s"}: ${Object.entries(sim.by).map(([s, n]) => `${n} ${STATUS_WORD[s] || s}`).join(", ")}</span>` : null}
      <button type="button" class="ja-linklike ja-qcard-details" aria-expanded=${details} onClick=${() => setDetails(!details)}>${details ? "Hide details" : "Details"}</button>
    </p>
    ${details ? html`<p class="ja-qcard-raw ja-muted">The model's words: ${c.question || c.key} · <code class="ja-key">${c.key}</code></p>` : null}
  </div>`;
}
