#!/usr/bin/env node
// journey-explorer CLI: validate, serve, build. Node 18+, no dependencies.
import { createServer } from "node:http";
import { readFile, writeFile, stat } from "node:fs/promises";
import { resolve, dirname, join, extname, basename, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, buildModel } from "../src/model.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = `Usage:
  journey-explorer validate <journeys.json>
  journey-explorer serve    <journeys.json> [--port 4321] [--theme theme.css]
  journey-explorer build    <journeys.json> [-o journeys.html] [--theme theme.css] [--base-url URL]

serve   Opens the explorer on the file. The file's folder is served at /data/, so
        relative preview URLs work. The explorer's own files are at /src/
        (preview pages can import /src/screen-client.js).
build   Writes one self-contained HTML file (data, code and theme inlined).
        Previews still load from their URLs: pass --base-url where they are hosted.`;

const args = process.argv.slice(2);
const cmd = args.shift();
const opt = (name, short) => {
  const i = args.findIndex((a) => a === `--${name}` || (short && a === `-${short}`));
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};

async function load(file) {
  if (!file) { console.error(USAGE); process.exit(2); }
  const path = resolve(file);
  let data;
  try { data = JSON.parse(await readFile(path, "utf8")); }
  catch (e) { console.error(`Cannot read ${file}: ${e.message}`); process.exit(1); }
  return { path, data };
}

function report(data, file) {
  const { errors, warnings } = validate(data);
  for (const w of warnings) console.warn(`warning  ${w}`);
  for (const e of errors) console.error(`error    ${e}`);
  if (!errors.length) {
    const s = buildModel(data).stats;
    console.log(`${file}: ok. ${s.total} journeys, ${s.withGaps} with gaps (${s.gapSteps} gap steps), ${s.walkable} walkable.`);
  }
  return errors.length === 0;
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
  const { path, data } = await load(args[0]);
  report(data, args[0]);
  const dataDir = dirname(path);
  const themePath = theme ? resolve(theme) : null;
  const page = (await readFile(join(ROOT, "index.html"), "utf8")).replace("<!--JE:SCRIPT-->",
    `<script>window.JOURNEY_EXPLORER=${JSON.stringify({ dataUrl: "/data/" + basename(path), themeUrl: themePath ? "/_theme.css" : undefined })}</script>`)
    .replace(/href="src\//g, 'href="/src/').replace('from "./src/', 'from "/src/');
  createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    if (p === "/" || p === "/index.html") { res.writeHead(200, { "content-type": "text/html" }); res.end(page); }
    else if (p === "/_theme.css" && themePath) { res.writeHead(200, { "content-type": "text/css", "cache-control": "no-store" }); res.end(await readFile(themePath)); }
    else if (p.startsWith("/src/")) await sendFile(res, join(ROOT, "src"), p.slice(5));
    else if (p.startsWith("/data/")) await sendFile(res, dataDir, p.slice(6));
    else { res.writeHead(404).end("Not found"); }
  }).listen(port, () => console.log(`Journey explorer: http://localhost:${port}/  (data: ${relative(process.cwd(), path) || path})`));
}

async function build() {
  const out = resolve(opt("out", "o") || "journeys.html");
  const theme = opt("theme");
  const baseUrl = opt("base-url");
  const { path, data } = await load(args[0]);
  if (!report(data, args[0])) process.exit(1);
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
  await writeFile(out, page);
  const hasPreviews = Object.values(data.screens).some((s) => s.preview && !/^https?:/.test(s.preview));
  console.log(`Wrote ${relative(process.cwd(), out)}`);
  if (hasPreviews && !baseUrl) console.log("Note: relative preview URLs resolve against where the HTML file is opened. Copy the screens next to it or pass --base-url.");
}

switch (cmd) {
  case "validate": { const { data } = await load(args[0]); process.exit(report(data, args[0]) ? 0 : 1); }
  case "serve": await serve(); break;
  case "build": await build(); break;
  default: console.log(USAGE); process.exit(cmd ? 2 : 0);
}
