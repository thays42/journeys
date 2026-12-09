// Review comments (Node only). One file per batch: <journeys folder>/review/<batch>.json
//
// { batch, comments: [{
//     id, journey, version: "after" | "before", source: "mock" | "live", frame, step, beat, t, ref,
//     element: { anchor, selector, text, rect: [x, y, w, h] } | null, point: [x, y] | null,
//     text, author, created, status: "open" | "addressed" | "resolved",
//     replies: [{ author, text, at, status }] }] }
//
// Positions are in viewport pixels of the step's surface. step is the step number in that version
// of the journey; beat is the beat index (0-based) or null. A reviewer opens comments; whoever acts
// on one replies and marks it "addressed"; the reviewer resolves it or opens it again.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
export { STATUSES, cleanComment, applyReview, importComments } from "./comments.js";

export const REVIEW_DIR = "review";
export const batchSlug = (name) => String(name || "default").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "default";
export const reviewFile = (base, batch) => join(base, REVIEW_DIR, `${batchSlug(batch)}.json`);
export async function loadReview(base, batch) {
  try {
    const r = JSON.parse(await readFile(reviewFile(base, batch), "utf8"));
    return { batch: r.batch || batch || "default", comments: Array.isArray(r.comments) ? r.comments : [] };
  } catch { return { batch: batch || "default", comments: [] }; }
}

export async function saveReview(base, review) {
  await mkdir(join(base, REVIEW_DIR), { recursive: true });
  await writeFile(reviewFile(base, review.batch), JSON.stringify(review, null, 2) + "\n");
}
