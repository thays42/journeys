// The served explorer for a product folder: plan 2's handler (API, live updates) with app.html at / and the browser
// modules under /src/. Used by `journeys serve` and the browser tests.
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createProductHandler } from "./server.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SRC = resolve(ROOT, "src");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

/** app.html with the page's settings: where the API and the event stream are, and that it may write. */
export async function appPage(settings = { api: "/__product__", events: "/__events__", writable: true }) {
  const html = await readFile(resolve(ROOT, "app.html"), "utf8");
  const safe = JSON.stringify(settings).replace(/</g, "\\u003c");
  return html.replace("<!--JE:SETTINGS-->", `<script>window.JOURNEYS=${safe}</script>`);
}

async function sendSrc(res, rel) {
  const full = resolve(SRC, "." + sep + rel);
  if (!full.startsWith(SRC + sep)) { res.writeHead(403).end(); return; }
  try {
    if (!(await stat(full)).isFile()) throw new Error("not a file");
    const body = await readFile(full);
    res.writeHead(200, { "content-type": MIME[extname(full).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404).end("Not found"); }
}

/** { handle(req, res), close, ready } for the .journeys folder dir. handle answers every path (404 for unknown ones). */
export function createAppServer(dir, opts = {}) {
  const product = createProductHandler(dir, { ...opts, page: () => appPage() });
  async function handle(req, res) {
    try {
      if (await product.handle(req, res)) return;
      const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (req.method === "GET" && p.startsWith("/src/")) await sendSrc(res, p.slice(5));
      else res.writeHead(404).end("Not found");
    } catch (e) {
      if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
      res.end(e.message);
    }
  }
  return { handle, close: product.close, ready: product.ready };
}
