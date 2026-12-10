// journeys build for a product folder (spec: Constraints, "journeys build still writes one self-contained HTML
// file. That file is read-only"): index.html with the CSS inlined, GET /__product__'s JSON as the page's data, and
// the explorer's modules in an import map of data: URLs, so the file opens from file:// with no server.
import { readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { productData } from "./server.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ENTRY = "src/app/main.js";
/** The prefix of the bare specifiers the import map maps: a relative import of src/x.js becomes "journeys:/src/x.js". */
const PREFIX = "journeys:/";
const IMPORT = /(\bfrom\s*|^\s*import\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+)\2/gm;

/**
 * Every module the explorer loads, from src/app/main.js through its relative imports: an import map
 * ({ imports: { "journeys:/src/...": "data:text/javascript;base64,..." } }) and the entry's specifier.
 * Each module's relative imports are rewritten to the map's specifiers (data: URLs cannot resolve relative ones).
 */
export async function bundle(entry = ENTRY) {
  const imports = {};
  const seen = new Set();
  async function add(rel) {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = await readFile(resolve(ROOT, rel), "utf8");
    const deps = [];
    const body = src.replace(IMPORT, (_, lead, q, spec) => {
      const dep = relative(ROOT, resolve(ROOT, dirname(rel), spec)).split(sep).join("/");
      deps.push(dep);
      return `${lead}${q}${PREFIX}${dep}${q}`;
    });
    imports[PREFIX + rel] = `data:text/javascript;base64,${Buffer.from(body).toString("base64")}`;
    for (const d of deps) await add(d);
  }
  await add(entry);
  return { imports, entry: PREFIX + entry };
}

/** A script's text with nothing that could close the element early. */
const safeJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const safeText = (s) => s.replace(/<\/(script|style)/gi, "<\\/$1");

/**
 * The built page for the .journeys folder dir. base: where relative preview URLs resolve, relative to the page
 * (or an absolute URL from --base-url). themeCss: a CSS file of --je-* tokens, appended to the styles.
 */
export async function buildPage(dir, { base, themeCss = "" } = {}) {
  const data = await productData(dir);
  const [html, tokens, css] = await Promise.all(["index.html", "src/tokens.css", "src/app/app.css"].map((f) => readFile(resolve(ROOT, f), "utf8")));
  const { imports, entry } = await bundle();
  const name = data.project && data.project.project && data.project.project.name;
  const settings = { data, writable: false, base };
  const title = `${name ? `${name} · ` : ""}Journeys`.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/<!--JE:STYLES-->[\s\S]*<!--\/JE:STYLES-->/, () => `<style>\n${safeText(tokens)}\n${safeText(css)}\n${safeText(themeCss)}\n</style>`)
    .replace("<!--JE:SETTINGS-->", () => `<script>window.JOURNEYS=${safeJson(settings)}</script>`)
    .replace(/<!--JE:SCRIPT-->[\s\S]*<!--\/JE:SCRIPT-->/, () => `<script type="importmap">${safeJson({ imports })}</script>
<script type="module">
import { mount } from ${JSON.stringify(entry)};
mount(document.getElementById("app"), window.JOURNEYS);
</script>`);
}
