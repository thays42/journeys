// Reads the product model from disk: .journeys/project.json and .journeys/use-cases/<id>.json.
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const isDir = async (p) => { try { return (await stat(p)).isDirectory(); } catch { return false; } };

/** Where the JSON schemas of the model's files are published; init and new files point $schema at them. */
export const SCHEMA_URLS = {
  project: "https://raw.githubusercontent.com/thays42/journeys/main/schema/project.schema.json",
  useCase: "https://raw.githubusercontent.com/thays42/journeys/main/schema/use-case.schema.json",
};

/** True when dir (a .journeys folder) holds the product model. */
export const isProductDir = (dir) => isDir(join(dir, "use-cases"));

/**
 * Load the model. Returns { project, useCases, sources, problems }.
 * problems are file-level errors (bad JSON, a file name that differs from the id); the other files still load.
 */
export async function loadProduct(dir) {
  const problems = [];
  const readJson = async (f) => {
    try { return JSON.parse(await readFile(f, "utf8")); }
    catch (e) { problems.push(`${f}: ${e.message}`); return null; }
  };
  const projectFile = join(dir, "project.json");
  const sources = { project: projectFile };
  const project = (await readJson(projectFile)) || {};
  delete project.$schema;
  const ucDir = join(dir, "use-cases");
  const files = (await isDir(ucDir)) ? (await readdir(ucDir)).filter((f) => f.endsWith(".json")).sort() : [];
  const useCases = [];
  for (const f of files) {
    const full = join(ucDir, f);
    const before = problems.length;
    let u = await readJson(full);
    if (u === null && problems.length === before) u = "null";
    if (u === null) continue;
    if (!u || typeof u !== "object" || Array.isArray(u)) { problems.push(`${full}: not a use case (expected an object)`); continue; }
    if (!u.id) { problems.push(`${full}: id is missing`); continue; }
    delete u.$schema;
    if (`${u.id}.json` !== f) problems.push(`${full}: file name must be ${u.id}.json (the use case's id)`);
    sources[u.id] = full;
    useCases.push(u);
  }
  return { project, useCases, sources, problems };
}
