// Review comments (Node only). One file: <journeys folder>/review/comments.json
//
// { comments: [{
//     id, useCase, step, source: "mock" | "live", frame, beat, t, ref,
//     element: { anchor, selector, text, rect: [x, y, w, h] } | null, point: [x, y] | null,
//     text, author, created, status: "open" | "addressed" | "resolved",
//     replies: [{ author, text, at, status }] }] }
//
// A comment anchors to a use case and a step id (a main or an extension step), or to no step: the use case as a
// whole. Positions are in viewport pixels of the step's surface; beat is the beat index (0-based) or null.
// A reviewer opens comments; whoever acts on one replies and marks it "addressed"; the reviewer resolves it or
// opens it again. The old journeys explorer's comments ({ journey, version, step: number }) are read as they are.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { writeAtomic, toText } from "./product/workspace.js";
export { STATUSES, cleanComment, applyReview, importComments } from "./comments.js";

export const REVIEW_DIR = "review";
export const reviewFile = (base) => join(base, REVIEW_DIR, "comments.json");
export async function loadReview(base) {
  try {
    const r = JSON.parse(await readFile(reviewFile(base), "utf8"));
    return { comments: Array.isArray(r.comments) ? r.comments : [] };
  } catch { return { comments: [] }; }
}

export async function saveReview(base, review) {
  await writeAtomic(reviewFile(base), toText({ comments: review.comments }));
}
