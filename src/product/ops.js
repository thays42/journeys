// The draft op engine: paths, checks, apply and inverses on a file map (spec: "Drafts").
import { createHash } from "node:crypto";
import { fillIds } from "./model.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const OPS = new Set(["replace", "add", "remove", "remove-last", "insert", "move", "create-file", "delete-file"]);

/** Deep equality for JSON values (key order does not matter). */
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a)) {
    if (!isObj(b)) return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => has(b, k) && same(a[k], b[k]));
  }
  return false;
}

/** sha256 hex of JSON.stringify(doc): the `base` of a delete-file op. */
export const docHash = (doc) => createHash("sha256").update(JSON.stringify(doc)).digest("hex");

/** "/a/b~1c" → ["a", "b/c"]; "" → []. */
export function parsePath(path) {
  if (path === "" || path === undefined || path === null) return [];
  return String(path).replace(/^\//, "").split("/").map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
}

const esc = (s) => String(s).replace(/~/g, "~0").replace(/\//g, "~1");
const idOf = (el) => (isObj(el) ? el.id : typeof el === "string" ? el : undefined);
const indexById = (arr, id) => arr.findIndex((el) => idOf(el) !== undefined && idOf(el) === id);

/** Read at segments: `@x` picks the array element whose id (or string value) is x; `-` is not readable. */
export function getAt(doc, segments) {
  let cur = doc, parent, key;
  for (const seg of segments) {
    if (Array.isArray(cur)) {
      if (!seg.startsWith("@")) return { found: false };
      const i = indexById(cur, seg.slice(1));
      if (i < 0) return { found: false };
      parent = cur; key = i;
    } else if (isObj(cur)) {
      if (!has(cur, seg)) return { found: false };
      parent = cur; key = seg;
    } else return { found: false };
    cur = parent[key];
  }
  return { found: true, value: cur, parent, key };
}

const isUseCaseFile = (file) => /^use-cases\/[^/]+\.json$/.test(String(file));

/** A clone of doc with default step ids written (use case files only). */
export function withIds(file, doc) {
  const d = structuredClone(doc);
  return isUseCaseFile(file) && isObj(d) ? fillIds(d) : d;
}

/** The parent path string of an op path ("/a/b/-" → "/a/b"). */
const parentOf = (path) => String(path).slice(0, String(path).lastIndexOf("/"));
const lastSeg = (path) => parsePath(path).slice(-1)[0];

function refMissing(files, op, ref) {
  const s = String(ref);
  const at = s.indexOf("#");
  const file = at < 0 ? s : at === 0 ? op.file : s.slice(0, at);
  if (!has(files, file)) return true;
  return !getAt(withIds(file, files[file]), parsePath(at < 0 ? "" : s.slice(at + 1))).found;
}

/** Why op does not apply to files, or null. */
export function checkOp(files, op) {
  if (!isObj(op)) return "an op must be an object";
  if (!OPS.has(op.op)) return `unknown op ${op.op}`;
  const { file, path } = op;
  if (typeof file !== "string" || !file) return `${op.op} needs a file`;
  if (op.op === "create-file") return has(files, file) ? `${file} already exists` : null;
  if (!has(files, file)) return `${file} is missing`;
  for (const ref of op.refs || []) if (refMissing(files, op, ref)) return `ref ${ref} is missing`;
  const doc = withIds(file, files[file]);
  if (op.op === "delete-file") return op.base === docHash(files[file]) || op.base === docHash(doc) ? null : `${file} changed`;
  if (typeof path !== "string") return `${op.op} needs a path in ${file}`;
  const segs = parsePath(path);
  const missing = (p) => `${p} is missing in ${file}`;
  const exists = (id, p) => `${id} already exists in ${p} of ${file}`;
  if (op.op === "replace") {
    const t = getAt(doc, segs);
    if (!t.found) return missing(path);
    return has(op, "base") && !same(t.value, op.base) ? `${path} changed in ${file}` : null;
  }
  if (op.op === "remove") {
    if (!segs.length) return `remove needs a path inside ${file}`;
    const t = getAt(doc, segs);
    if (!t.found) return missing(path);
    return has(op, "base") && !same(t.value, op.base) ? `${path} changed in ${file}` : null;
  }
  if (op.op === "add") {
    if (!segs.length) return `add needs a path inside ${file}`;
    const pp = parentOf(path), last = segs[segs.length - 1];
    const p = getAt(doc, segs.slice(0, -1));
    if (!p.found) return missing(pp);
    if (Array.isArray(p.value)) {
      if (last !== "-") return `add to an array needs a path ending in - (${path} in ${file})`;
      const id = idOf(op.value);
      return id !== undefined && indexById(p.value, id) >= 0 ? exists(id, pp) : null;
    }
    if (!isObj(p.value)) return missing(pp);
    return has(p.value, last) ? exists(last, pp) : null;
  }
  const arr = getAt(doc, op.op === "move" ? segs.slice(0, -1) : segs);
  const arrPath = op.op === "move" ? parentOf(path) : path;
  if (!arr.found || !Array.isArray(arr.value)) return missing(arrPath);
  if (op.op === "remove-last") {
    const n = arr.value.length;
    return n && same(arr.value[n - 1], op.base) ? null : `${path} changed in ${file}`;
  }
  const anchor = (list) => (op.after === null || op.after === undefined || indexById(list, op.after) >= 0 ? null : missing(`${arrPath}/@${esc(op.after)}`));
  if (op.op === "insert") {
    const id = idOf(op.value);
    if (id === undefined) return `insert needs a value with an id (${path} in ${file})`;
    if (indexById(arr.value, id) >= 0) return exists(id, path);
    return anchor(arr.value);
  }
  // move
  const last = segs[segs.length - 1] || "";
  const i = last.startsWith("@") ? indexById(arr.value, last.slice(1)) : -1;
  if (i < 0) return missing(path);
  if (op.after !== null && op.after !== undefined && op.after === idOf(arr.value[i])) return `${path} cannot move after itself in ${file}`;
  return anchor(arr.value.filter((_, j) => j !== i));
}

const prevId = (arr, i) => (i > 0 ? idOf(arr[i - 1]) ?? null : null);
const elementPath = (arrPath, el) => `${arrPath}/@${esc(idOf(el))}`;

/** Apply one op. Returns a new file map (only the op's file is cloned) and the op that undoes it. */
export function applyOp(files, op) {
  const reason = checkOp(files, op);
  if (reason) throw new Error(reason);
  const { file, path } = op;
  const out = { ...files };
  if (op.op === "create-file") {
    out[file] = withIds(file, op.value);
    return { files: out, inverse: { op: "delete-file", file, base: docHash(out[file]) } };
  }
  if (op.op === "delete-file") {
    const old = files[file];
    delete out[file];
    return { files: out, inverse: { op: "create-file", file, value: structuredClone(old) } };
  }
  const doc = withIds(file, files[file]);
  out[file] = doc;
  const segs = parsePath(path);
  let inverse;
  if (op.op === "replace") {
    const t = getAt(doc, segs);
    const old = t.value;
    const value = structuredClone(op.value);
    if (!segs.length) out[file] = value;
    else t.parent[t.key] = value;
    inverse = { op: "replace", file, path, base: value, value: old };
  } else if (op.op === "remove") {
    const t = getAt(doc, segs);
    if (Array.isArray(t.parent)) {
      inverse = { op: "insert", file, path: parentOf(path), after: prevId(t.parent, t.key), value: t.value };
      t.parent.splice(t.key, 1);
    } else {
      inverse = { op: "add", file, path, value: t.value };
      delete t.parent[t.key];
    }
  } else if (op.op === "add") {
    const p = getAt(doc, segs.slice(0, -1)).value;
    const value = structuredClone(op.value);
    if (Array.isArray(p)) {
      p.push(value);
      const pp = parentOf(path);
      inverse = idOf(value) !== undefined
        ? { op: "remove", file, path: elementPath(pp, value), base: value }
        : { op: "remove-last", file, path: pp, base: value };
    } else {
      p[lastSeg(path)] = value;
      inverse = { op: "remove", file, path, base: value };
    }
  } else if (op.op === "remove-last") {
    const arr = getAt(doc, segs).value;
    const old = arr.pop();
    inverse = { op: "add", file, path: `${path}/-`, value: old };
  } else if (op.op === "insert") {
    const arr = getAt(doc, segs).value;
    const value = structuredClone(op.value);
    const at = op.after === null || op.after === undefined ? 0 : indexById(arr, op.after) + 1;
    arr.splice(at, 0, value);
    inverse = { op: "remove", file, path: elementPath(path, value), base: value };
  } else {
    // move
    const arr = getAt(doc, segs.slice(0, -1)).value;
    const i = indexById(arr, segs[segs.length - 1].slice(1));
    const before = prevId(arr, i);
    const [el] = arr.splice(i, 1);
    const at = op.after === null || op.after === undefined ? 0 : indexById(arr, op.after) + 1;
    arr.splice(at, 0, el);
    inverse = { op: "move", file, path, after: before };
  }
  // Steps the op added get their default ids too, so the inverse's base matches the file as it is saved.
  if (isUseCaseFile(file) && isObj(out[file])) fillIds(out[file]);
  if (has(inverse, "base")) inverse.base = structuredClone(inverse.base);
  return { files: out, inverse };
}

/** Apply ops in order, all or nothing. Inverses come in undo order (last op first). */
export function applyOps(files, ops) {
  let cur = files;
  const inverses = [];
  for (const op of ops) {
    const r = applyOp(cur, op);
    cur = r.files;
    inverses.unshift(r.inverse);
  }
  return { files: cur, inverses };
}
