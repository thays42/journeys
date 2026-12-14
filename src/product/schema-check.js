// Used by validateProduct: every model file is checked against schema/project.schema.json and schema/use-case.schema.json.
// A small JSON Schema checker: the subset schema/*.schema.json use. Keywords: type, properties, required,
// additionalProperties, items, enum, const, oneOf, anyOf, not, $ref (to #/$defs/... in the same file, or
// <file>#/$defs/... in another schema passed in `files`), minimum, minProperties.
// Others (description, title, $id, $schema) are ignored.
import { createRequire } from "node:module";

const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
const isType = (v, t) => t === typeOf(v) || (t === "number" && typeof v === "number");

/**
 * Messages for each place doc breaks schema; [] when it is valid. Paths look like "steps[2].action".
 * files: { "<file name>": schema } for $refs into other files (default: the shared common.schema.json).
 */
export function checkSchema(schema, doc, files = sharedFiles()) {
  const out = [];
  const at = (path) => path || "(top)";
  function check(s, v, path, errs, root = schema) {
    if (s === true || s === undefined) return;
    if (s === false) { errs.push(`${at(path)}: not allowed`); return; }
    if (s.$ref) {
      const m = /^([^#]*)#\/\$defs\/(.+)$/.exec(s.$ref);
      const r = m && (m[1] ? files[m[1]] : root);
      if (!r || !r.$defs || !r.$defs[m[2]]) throw new Error(`Unknown $ref ${s.$ref}`);
      check(r.$defs[m[2]], v, path, errs, r);
    }
    if (s.type) {
      const types = [].concat(s.type);
      if (!types.some((t) => isType(v, t))) { errs.push(`${at(path)}: must be ${types.join(" or ")}, not ${typeOf(v)}`); return; }
    }
    if ("const" in s && JSON.stringify(s.const) !== JSON.stringify(v)) errs.push(`${at(path)}: must be ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.some((e) => JSON.stringify(e) === JSON.stringify(v))) errs.push(`${at(path)}: must be one of ${s.enum.map((e) => JSON.stringify(e)).join(", ")}, not ${JSON.stringify(v)}`);
    if (typeof s.minimum === "number" && typeof v === "number" && v < s.minimum) errs.push(`${at(path)}: must be at least ${s.minimum}`);
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const k of s.required || []) if (!(k in v)) errs.push(`${at(path)}: ${k} is missing`);
      if (typeof s.minProperties === "number" && Object.keys(v).length < s.minProperties) errs.push(`${at(path)}: needs at least ${s.minProperties} entries`);
      for (const [k, x] of Object.entries(v)) {
        const p = path ? `${path}.${k}` : k;
        if (s.properties && k in s.properties) check(s.properties[k], x, p, errs, root);
        else if (s.additionalProperties === false) errs.push(`${p}: unknown key ${k}`);
        else if (s.additionalProperties && typeof s.additionalProperties === "object") check(s.additionalProperties, x, p, errs, root);
      }
    }
    if (Array.isArray(v) && s.items) v.forEach((x, i) => check(s.items, x, `${path}[${i}]`, errs, root));
    if (s.anyOf || s.oneOf) {
      const alts = s.anyOf || s.oneOf;
      const results = alts.map((a) => { const e = []; check(a, v, path, e, root); return e; });
      const ok = results.filter((e) => !e.length).length;
      if (s.anyOf && !ok) errs.push(...results.reduce((a, b) => (b.length < a.length ? b : a)));
      if (s.oneOf && ok !== 1) {
        if (!ok) errs.push(...results.reduce((a, b) => (b.length < a.length ? b : a)));
        else errs.push(`${at(path)}: matches ${ok} of the choices, needs exactly one`);
      }
    }
    if (s.not) { const e = []; check(s.not, v, path, e, root); if (!e.length) errs.push(`${at(path)}: must not match`); }
  }
  check(schema, doc, "", out);
  return out;
}

// The model's schemas, read once (Node only: validateProduct runs in the CLI and the server).
const require = createRequire(import.meta.url);
let schemas;
const load = () => (schemas ||= { project: require("../../schema/project.schema.json"), useCase: require("../../schema/use-case.schema.json") });
let shared;
/** The schemas the model's two schemas refer to, by file name. */
function sharedFiles() { return (shared ||= { "common.schema.json": require("../../schema/common.schema.json") }); }

/** Schema errors of the model, each prefixed with the file to fix ("project" or the use case id). */
export function schemaErrors(project, useCases) {
  const s = load();
  const out = checkSchema(s.project, project).map((e) => `project: ${e}`);
  for (const u of useCases) out.push(...checkSchema(s.useCase, u).map((e) => `${u.id}: ${e}`));
  return out;
}
