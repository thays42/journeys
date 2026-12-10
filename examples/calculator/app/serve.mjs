#!/usr/bin/env node
// Serves the app: node examples/calculator/app/serve.mjs [port]   (default 4050, this machine only)
// Any path that is not a file gets index.html, so /graphs and /shared load the app.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL(".", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const port = +process.argv[2] || 4050;
createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = TYPES[extname(path)] ? join(dir, path) : join(dir, "index.html");
    const body = await readFile(file);   // read first: a missing file must not have a 200 already sent
    res.writeHead(200, { "content-type": TYPES[extname(file)] }); res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }   // a missing file, or a path that does not decode
}).listen(port, "127.0.0.1", () => console.log(`Graph: http://127.0.0.1:${port}/`));
