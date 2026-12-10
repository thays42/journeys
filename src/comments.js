// Review comments: pure functions shared by the explorer (browser) and src/review.js (Node).
// Format: see src/review.js.

export const STATUSES = ["open", "addressed", "resolved"];
const newId = () => "c-" + Math.random().toString(36).slice(2, 8);
const str = (v, max = 4000) => (typeof v === "string" ? v.slice(0, max) : null);
const num = (v) => (typeof v === "number" && isFinite(v) ? Math.round(v * 10) / 10 : null);

/**
 * Keep only known fields with the right types, so a page cannot write anything else. A comment anchors to a
 * useCase and a step id (main or extension), or no step. A comment of the old journeys explorer
 * ({ journey, version, step: number }, no useCase) keeps that shape until the old explorer is removed.
 */
export function cleanComment(c) {
  const useCase = c && typeof c === "object" ? str(c.useCase, 200) : null;
  const journey = c && typeof c === "object" && !useCase ? str(c.journey, 200) : null;
  if (!c || typeof c !== "object" || !str(c.text) || !(useCase || journey)) throw new Error("A comment needs a use case and text.");
  const el = c.element && typeof c.element === "object" ? {
    anchor: str(c.element.anchor, 200), selector: str(c.element.selector, 500), text: str(c.element.text, 200),
    rect: Array.isArray(c.element.rect) && c.element.rect.length === 4 ? c.element.rect.map(num) : null,
  } : null;
  const anchor = useCase
    ? { useCase, step: str(c.step, 200) }
    : { journey, version: c.version === "before" ? "before" : "after", step: Number.isInteger(c.step) ? c.step : null };
  return {
    id: str(c.id, 40) && /^c-[a-z0-9]+$/.test(c.id) ? c.id : newId(),
    ...anchor, source: c.source === "live" ? "live" : "mock",
    frame: str(c.frame, 100), beat: Number.isInteger(c.beat) ? c.beat : null, t: num(c.t),
    ref: str(c.ref, 400), element: el, point: Array.isArray(c.point) && c.point.length === 2 ? c.point.map(num) : null,
    text: str(c.text), author: str(c.author, 100) || "Reviewer", created: str(c.created, 40) || new Date().toISOString(),
    status: STATUSES.includes(c.status) ? c.status : "open",
    replies: Array.isArray(c.replies) ? c.replies.filter((r) => r && str(r.text)).map((r) => ({ author: str(r.author, 100) || "Reviewer", text: str(r.text), at: str(r.at, 40) || new Date().toISOString(), status: STATUSES.includes(r.status) ? r.status : null })) : [],
  };
}

/**
 * Apply one change. action: { op: "add", comment } | { op: "reply", id, text, author, status } | { op: "status", id, status, author }
 * Returns the updated review (not saved).
 */
export function applyReview(review, action) {
  const r = { ...review, comments: review.comments.slice() };
  const find = (id) => { const i = r.comments.findIndex((c) => c.id === id); if (i < 0) throw new Error(`No comment ${id}`); return i; };
  if (action.op === "add") {
    const c = cleanComment({ ...action.comment, id: undefined, status: "open", replies: [], created: undefined });
    r.comments.push(c);
  } else if (action.op === "reply" || action.op === "status") {
    const i = find(action.id);
    const status = action.status === undefined ? null : STATUSES.includes(action.status) ? action.status : (() => { throw new Error(`status must be ${STATUSES.join(", ")}`); })();
    const c = { ...r.comments[i], replies: r.comments[i].replies.slice() };
    if (action.op === "reply") {
      if (!str(action.text)) throw new Error("A reply needs text.");
      c.replies.push({ author: str(action.author, 100) || "Reviewer", text: str(action.text), at: new Date().toISOString(), status });
    } else if (!status) throw new Error("status needed");
    else c.replies.push({ author: str(action.author, 100) || "Reviewer", text: "", at: new Date().toISOString(), status });
    if (status) c.status = status;
    r.comments[i] = c;
  } else throw new Error(`Unknown op ${action.op}`);
  return r;
}

/** Merge comments exported from a static page (by id; new ids are added, existing ones get new replies). */
export function importComments(review, incoming) {
  let r = { ...review, comments: review.comments.slice() }, added = 0, replies = 0;
  for (const c of incoming || []) {
    const i = r.comments.findIndex((x) => x.id === c.id);
    if (i < 0) { r.comments.push(cleanComment(c)); added++; continue; }
    const have = new Set(r.comments[i].replies.map((x) => x.at + x.text));
    const extra = cleanComment(c).replies.filter((x) => !have.has(x.at + x.text));
    if (extra.length) { r.comments[i] = { ...r.comments[i], replies: [...r.comments[i].replies, ...extra], status: cleanComment(c).status }; replies += extra.length; }
  }
  return { review: r, added, replies };
}
