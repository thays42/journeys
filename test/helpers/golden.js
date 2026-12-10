// Stress fixtures (test/fixtures/stress/<name>/.journeys) and their golden files.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../fixtures/stress/", import.meta.url));

export const FIXTURES = ["bank", "calculator", "clinic", "gap", "habit", "journeys-self", "parking", "rstudio"];

const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));

/** The fixture's project and use cases, sorted by file name as the reference script reads them. */
export async function readFixture(name) {
  const root = join(DIR, name, ".journeys");
  const files = (await readdir(join(root, "use-cases"))).filter((f) => f.endsWith(".json")).sort();
  return {
    project: await readJson(join(root, "project.json")),
    useCases: await Promise.all(files.map((f) => readJson(join(root, "use-cases", f)))),
  };
}

export const fixtureDir = (name) => join(DIR, name);

export const readGolden = (name, { raw = false } = {}) => readJson(join(DIR, name, raw ? "golden-raw.json" : "golden.json"));
