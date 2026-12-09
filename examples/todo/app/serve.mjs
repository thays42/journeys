#!/usr/bin/env node
// Serves the app: node examples/todo/app/serve.mjs [port]   (default 4040, this machine only)
// Any path that is not a file gets index.html, so /tasks/1 and /planner load the app.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL(".", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const port = +process.argv[2] || 4040;
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = TYPES[extname(path)] ? join(dir, path) : join(dir, "index.html");
  try { res.writeHead(200, { "content-type": TYPES[extname(file)] }); res.end(await readFile(file)); }
  catch { res.writeHead(404); res.end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`Todo: http://127.0.0.1:${port}/`));
