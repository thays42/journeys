#!/usr/bin/env node
// journeys CLI. Node 18+, no dependencies.
import { createServer } from "node:http";
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { resolve, dirname, join, extname, basename, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, buildModel } from "../src/model.js";
import { locate, load, writeFolder, writeFile1, starterProject, withFiles, rebasePreviews } from "../src/store.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = `Usage: journeys <command> [path] [options]

path is a journeys folder (.journeys/, or any folder with project.json), a
journeys.json file, or a project folder that contains one. Default: the current
folder, looking for .journeys/, then journeys/, then journeys.json.

  init     [dir] [--name NAME]           Create .journeys/project.json and journeys/
  status   [path]                        Summary: journeys, gaps, screens to build
  validate [path]                        Check everything; errors name the file to fix
  serve    [path] [--port 4321] [--theme theme.css] [--root DIR]
  build    [path] [-o journeys.html] [--theme theme.css] [--base-url URL]
  split    <journeys.json> [--out DIR]   Convert one file to a folder (default .journeys/ beside it)
  join     [path] [-o journeys.json]     Convert a folder to one file

serve   Serves --root (default: the current folder, or the journeys folder's
        parent if it is outside it) at /data/, so relative preview URLs work.
        The explorer's files are at /src/ (previews can import /src/screen-client.js).
        Journey files are re-read on every page load.
build   Writes one self-contained HTML file. Relative preview URLs are rewritten
        to work from the output file's folder, or pass --base-url where they are hosted.`;

const args = process.argv.slice(2);
const cmd = args.shift();
const opt = (name, short) => {
  const i = args.findIndex((a) => a === `--${name}` || (short && a === `-${short}`));
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const rel = (p) => relative(process.cwd(), p) || ".";
const die = (m) => { console.error(m); process.exit(1); };

async function open(arg) {
  let loc;
  try { loc = await locate(arg); } catch (e) { die(e.message); }
  const { doc, sources, problems } = await load(loc);
  return { loc, doc, sources, problems };
}

/** Validate and print. Returns true when there are no errors. */
function report({ loc, doc, sources, problems }, { quiet = false } = {}) {
  const where = rel(loc.kind === "folder" ? loc.dir : loc.file);
  for (const p of problems) console.error(`error    ${rel(p.split(": ")[0])}: ${p.split(": ").slice(1).join(": ")}`);
  if (!doc) return false;
  const { errors, warnings } = validate(doc);
  for (const w of withFiles(warnings, doc, sources, process.cwd())) console.warn(`warning  ${w}`);
  for (const e of withFiles(errors, doc, sources, process.cwd())) console.error(`error    ${e}`);
  const ok = !errors.length && !problems.length;
  if (ok && !quiet) {
    const s = buildModel(doc).stats;
    console.log(`${where}: ok. ${s.total} journeys, ${s.withGaps} with gaps (${s.gapSteps} gap steps), ${s.walkable} walkable.`);
  }
  if (!ok) console.error(`${where}: ${errors.length + problems.length} error(s).`);
  return ok;
}

async function init() {
  const nameOpt = opt("name");
  const dir = resolve(args[0] || ".", ".journeys");
  if (await stat(join(dir, "project.json")).then(() => true, () => false)) die(`${rel(dir)}/project.json already exists.`);
  const name = nameOpt || basename(resolve(args[0] || "."));
  await writeFolder(starterProject(name), dir);
  console.log(`Created ${rel(join(dir, "project.json"))} and ${rel(join(dir, "journeys"))}/.
Next: set surfaces, actors and groups in project.json, then add journeys/<id>.json files.`);
}

async function status() {
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const m = buildModel(o.doc), s = m.stats;
  console.log(`${o.doc.project.name}: ${s.total} journeys (${s.exists} exist, ${s.wanted} wanted), ${s.withGaps} with gaps, ${s.walkable} walkable.\n`);
  const w = Math.max(4, ...m.journeys.map((j) => j.id.length));
  for (const g of m.groups) {
    const js = m.journeys.filter((j) => j.group === g.id);
    if (!js.length) continue;
    console.log(g.label);
    for (const j of js) console.log(`  ${j.id.padEnd(w)}  ${j.status.padEnd(7)} ${j.frequency.cadence.padEnd(8)} ${(j.gaps ? j.gaps + " gap" + (j.gaps > 1 ? "s" : "") : j.walkable ? "walkable" : "").padEnd(9)} ${j.title}`);
  }
  if (m.toBuild.length) {
    console.log("\nScreens to build (by how often the journeys that need them happen):");
    for (const t of m.toBuild) console.log(`  ${t.name}  (${t.journeys.length} journey${t.journeys.length > 1 ? "s" : ""}: ${t.journeys.join(", ")})`);
  }
}

async function split() {
  const outOpt = opt("out");
  if (!args[0]) die("Usage: journeys split <journeys.json> [--out DIR]");
  const file = resolve(args[0]);
  const out = resolve(outOpt || join(dirname(file), ".journeys"));
  let doc;
  try { doc = JSON.parse(await readFile(file, "utf8")); } catch (e) { die(`Cannot read ${args[0]}: ${e.message}`); }
  const { errors } = validate(doc);
  if (errors.length) { errors.forEach((e) => console.error(`error    ${e}`)); die("Fix these before splitting."); }
  if (await stat(join(out, "project.json")).then(() => true, () => false)) die(`${rel(out)}/project.json already exists.`);
  const w = await writeFolder(doc, out, { fromDir: dirname(file) });
  console.log(`Wrote ${rel(w.project)} and ${w.journeys.length} files in ${rel(join(out, "journeys"))}/. You can delete ${rel(file)} after checking.`);
}

async function join_() {
  const out = opt("out", "o");
  const o = await open(args[0]);
  if (!report(o, { quiet: true })) process.exit(1);
  const file = resolve(out || "journeys.json");
  await writeFile1(o.doc, file, { fromDir: o.loc.base });
  console.log(`Wrote ${rel(file)}.`);
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".woff2": "font/woff2" };

async function sendFile(res, base, rel) {
  const full = resolve(base, "." + sep + rel);
  if (full !== base && !full.startsWith(base + sep)) { res.writeHead(403).end(); return; }
  try {
    const st = await stat(full);
    if (!st.isFile()) throw new Error("not a file");
    res.writeHead(200, { "content-type": MIME[extname(full).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(full));
  } catch { res.writeHead(404).end("Not found"); }
}

async function serve() {
  const port = Number(opt("port", "p") || 4321);
  const theme = opt("theme");
  const rootOpt = opt("root");
  const o = await open(args[0]);
  report(o);
  const base = o.loc.base;
  const cwd = process.cwd();
  const root = resolve(rootOpt || ((base + sep).startsWith(cwd + sep) ? cwd : dirname(base)));
  if (!(base + sep).startsWith(root + sep)) die(`The journeys folder must be inside --root (${rel(root)}).`);
  const dataUrl = "/data/" + relative(root, base).split(sep).map(encodeURIComponent).join("/") + "/__journeys__.json";
  const themePath = theme ? resolve(theme) : null;
  const page = (await readFile(join(ROOT, "index.html"), "utf8")).replace("<!--JE:SCRIPT-->",
    `<script>window.JOURNEYS=${JSON.stringify({ dataUrl: dataUrl.replace("//", "/"), themeUrl: themePath ? "/_theme.css" : undefined })}</script>`)
    .replace(/href="src\//g, 'href="/src/').replace('from "./src/', 'from "/src/');
  createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    if (p === "/" || p === "/index.html") { res.writeHead(200, { "content-type": "text/html" }); res.end(page); }
    else if (p.endsWith("/__journeys__.json")) {
      const { doc, problems } = await load(o.loc);   // re-read on every load
      if (!doc || problems.length) { res.writeHead(500, { "content-type": "text/plain" }); res.end(problems.join("\n") || "Cannot read journeys"); return; }
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(doc));
    }
    else if (p === "/_theme.css" && themePath) { res.writeHead(200, { "content-type": "text/css", "cache-control": "no-store" }); res.end(await readFile(themePath)); }
    else if (p.startsWith("/src/")) await sendFile(res, join(ROOT, "src"), p.slice(5));
    else if (p.startsWith("/data/")) await sendFile(res, root, p.slice(6));
    else { res.writeHead(404).end("Not found"); }
  }).listen(port, () => console.log(`Journeys: http://localhost:${port}/  (data: ${rel(o.loc.kind === "folder" ? o.loc.dir : o.loc.file)}, root: ${rel(root)})`));
}

async function build() {
  const out = resolve(opt("out", "o") || "journeys.html");
  const theme = opt("theme");
  const baseUrl = opt("base-url");
  const o = await open(args[0]);
  if (!report(o)) process.exit(1);
  const data = { ...o.doc, screens: baseUrl ? o.doc.screens : rebasePreviews(o.doc.screens, o.loc.base, dirname(out)) };
  const [tokens, css, beats, model, explorer, html] = await Promise.all(
    ["src/tokens.css", "src/explorer.css", "src/beats.js", "src/model.js", "src/explorer.js", "index.html"].map((f) => readFile(join(ROOT, f), "utf8")));
  const themeCss = theme ? await readFile(resolve(theme), "utf8") : "";
  // Bundle the modules (in dependency order) into one inline module.
  // Each module gets its own scope; imports become destructuring.
  const wrap = (name, src) => {
    const names = [...src.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
    const body = src.replace(/^import \{([^}]*)\} from "\.\/(\w+)\.js";$/gm, (_, ids, mod) => `const {${ids}} = __je_${mod};`).replace(/^export /gm, "");
    return `const __je_${name} = (() => {\n${body}\nreturn { ${names.join(", ")} };\n})();`;
  };
  const js = [wrap("beats", beats), wrap("model", model), wrap("explorer", explorer)].join("\n") + "\nconst { mount } = __je_explorer;";
  const safe = (s) => s.replace(/<\/(script|style)/gi, "<\\/$1");
  const boot = `const data = ${JSON.stringify(data)};
document.title = (data.project && data.project.name ? data.project.name + " · " : "") + "Journeys";
mount(document.getElementById("app"), { data, baseUrl: ${JSON.stringify(baseUrl || "")} || location.href });`;
  const page = html
    .replace(/<!--JE:STYLES-->[\s\S]*<!--\/JE:STYLES-->/, () => `<style>\n${safe(tokens)}\n${safe(css)}\n${safe(themeCss)}\n</style>`)
    .replace(/<!--JE:SCRIPT-->[\s\S]*<!--\/JE:SCRIPT-->/, () => `<script type="module">\n${safe(js)}\n${safe(boot)}\n</script>`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, page);
  console.log(`Wrote ${rel(out)}`);
}

switch (cmd) {
  case "init": await init(); break;
  case "status": await status(); break;
  case "validate": { const o = await open(args[0]); process.exit(report(o) ? 0 : 1); }
  case "serve": await serve(); break;
  case "build": await build(); break;
  case "split": await split(); break;
  case "join": await join_(); break;
  default: console.log(USAGE); process.exit(cmd && cmd !== "help" && cmd !== "--help" ? 2 : 0);
}
