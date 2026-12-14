// The served explorer for a product folder: plan 2's handler (API, live updates) with index.html at / and the browser
// modules under /src/. The project's own files (the folder that holds .journeys) are under /files/, so a screen's
// relative preview URL resolves against /files/.journeys/ (settings.base). Used by `journeys serve` and the browser tests.
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createProductHandler, hostAllowed, pathOf } from "./server.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SRC = resolve(ROOT, "src");
const MIME = {
  ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".html": "text/html; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".webm": "video/webm", ".mp4": "video/mp4", ".txt": "text/plain; charset=utf-8",
};

/** index.html with the page's settings: where the API and the event stream are, and that it may write. */
export async function appPage(settings = { api: "/__product__", events: "/__events__", writable: true }) {
  const html = await readFile(resolve(ROOT, "index.html"), "utf8");
  const safe = JSON.stringify(settings).replace(/</g, "\\u003c");
  return html.replace("<!--JE:SETTINGS-->", `<script>window.JOURNEYS=${safe}</script>`);
}

/** Send the file rel inside base; a path that leaves base is refused. */
async function sendFile(res, base, rel) {
  const full = resolve(base, "." + sep + rel);
  if (!full.startsWith(base + sep)) { res.writeHead(403).end(); return; }
  try {
    if (!(await stat(full)).isFile()) throw new Error("not a file");
    const body = await readFile(full);
    res.writeHead(200, { "content-type": MIME[extname(full).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404).end("Not found"); }
}

/**
 * { handle(req, res), close, ready } for the .journeys folder dir. handle answers every path (404 for unknown ones).
 * opts.root: the project folder served under /files/ (default: the folder that holds dir). opts.settings: more page
 * settings (the tutorial sets { tutorial: "/__tutorial__" }).
 */
export function createAppServer(dir, opts = {}) {
  const { root: rootOpt, settings: extra, ...rest } = opts;
  const root = resolve(rootOpt || dirname(resolve(dir)));
  const inRoot = relative(root, resolve(dir));
  const base = inRoot.startsWith("..") ? null : `/files/${inRoot.split(sep).filter(Boolean).map(encodeURIComponent).join("/")}${inRoot ? "/" : ""}`;
  const settings = { api: "/__product__", events: "/__events__", writable: true, ...(base ? { base } : {}), ...(extra || {}) };
  const product = createProductHandler(dir, { ...rest, page: () => appPage(settings) });
  async function handle(req, res) {
    try {
      if (!hostAllowed(req)) { res.writeHead(403, { "content-type": "text/plain" }).end("This page answers only on this machine's own address."); return; }
      const p = pathOf(req);
      if (p === null) { res.writeHead(400, { "content-type": "text/plain" }).end("Bad path"); return; }
      if (await product.handle(req, res)) return;
      if (req.method === "GET" && p.startsWith("/src/")) await sendFile(res, SRC, p.slice(5));
      else if (req.method === "GET" && p.startsWith("/files/")) await sendFile(res, root, p.slice(7));
      else res.writeHead(404).end("Not found");
    } catch (e) {
      if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
      res.end(e.message);
    }
  }
  return { handle, close: product.close, ready: product.ready };
}
