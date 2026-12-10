// A draft seen applied to one file, in the browser (spec: "Drafts": the explorer shows a draft applied wherever it
// changes something). The server's op engine (src/product/ops.js) needs node:crypto, so this is a small reader of the
// same paths: `@id` picks an array element by id, `-` appends. Ops that do not apply are skipped: the page shows what
// the draft would do, the server decides at Accept.
import { fillIds } from "../product/model.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const isUseCase = (file) => /^use-cases\/[^/]+\.json$/.test(String(file));
const idOf = (el) => (isObj(el) ? el.id : typeof el === "string" ? el : undefined);
const segs = (path) => (path ? String(path).replace(/^\//, "").split("/").map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~")) : []);

/** The container at segments, or undefined. */
function at(doc, list) {
  let cur = doc;
  for (const s of list) {
    if (Array.isArray(cur)) {
      if (!s.startsWith("@")) return undefined;
      cur = cur.find((el) => idOf(el) !== undefined && String(idOf(el)) === s.slice(1));
    } else if (isObj(cur)) cur = cur[s];
    else return undefined;
    if (cur === undefined) return undefined;
  }
  return cur;
}

const indexIn = (arr, id) => arr.findIndex((el) => idOf(el) !== undefined && String(idOf(el)) === String(id));

/** Apply one op to doc in place; false when it does not apply. */
function apply(doc, op) {
  const p = segs(op.path);
  if (op.op === "insert") {
    const arr = at(doc, p);
    if (!Array.isArray(arr)) return false;
    const i = op.after === null || op.after === undefined ? 0 : indexIn(arr, op.after) + 1;
    if (i < 0) return false;
    arr.splice(i, 0, structuredClone(op.value));
    return true;
  }
  if (!p.length) return false;
  const parent = at(doc, p.slice(0, -1)), last = p[p.length - 1];
  if (Array.isArray(parent)) {
    if (op.op === "add" && last === "-") { parent.push(structuredClone(op.value)); return true; }
    if (!last.startsWith("@")) return false;
    const i = indexIn(parent, last.slice(1));
    if (i < 0) return false;
    if (op.op === "replace") parent[i] = structuredClone(op.value);
    else if (op.op === "remove") parent.splice(i, 1);
    else if (op.op === "move") {
      const [el] = parent.splice(i, 1);
      const j = op.after === null || op.after === undefined ? 0 : indexIn(parent, op.after) + 1;
      parent.splice(Math.max(0, j), 0, el);
    } else return false;
    return true;
  }
  if (!isObj(parent)) return false;
  if (op.op === "add" || op.op === "replace") { parent[last] = structuredClone(op.value); return true; }
  if (op.op === "remove") { delete parent[last]; return true; }
  return false;
}

/**
 * The document file holds (doc; undefined when the file does not exist yet) as the draft would leave it, or null when
 * the draft does not touch file. Use case files get their default step ids first, as the server's paths expect.
 */
export function draftedDoc(doc, file, draft) {
  const ops = ((draft && draft.groups) || []).flatMap((g) => (isObj(g) && Array.isArray(g.ops) ? g.ops : [])).filter((o) => isObj(o) && o.file === file);
  if (!ops.length) return null;
  let cur = doc === undefined ? undefined : structuredClone(doc);
  if (isUseCase(file) && isObj(cur)) fillIds(cur);
  for (const op of ops) {
    if (op.op === "create-file") { cur = structuredClone(op.value); continue; }
    if (op.op === "delete-file") { cur = undefined; continue; }
    if (isObj(cur) || Array.isArray(cur)) apply(cur, op);
  }
  if (isUseCase(file) && isObj(cur)) fillIds(cur);
  return cur === undefined ? undefined : cur;
}
