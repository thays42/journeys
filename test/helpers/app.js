// Shared by the browser tests of the product explorer: serve a temp copy of the parking fixture through
// createAppServer and open a page on it.
import { createServer } from "node:http";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAppServer } from "../../src/product/app-server.js";

export const FIXTURE = fileURLToPath(new URL("../fixtures/stress/parking/.journeys", import.meta.url));

/** Serve the .journeys folder dir on port (0: any free one). */
export async function listen(dir, port = 0) {
  const app = createAppServer(dir);
  const server = createServer(app.handle);
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  const stop = async () => { app.close(); server.closeAllConnections?.(); await new Promise((ok) => server.close(ok)); };
  return { port: server.address().port, stop };
}

/**
 * A temp copy of the fixture, served, and a page in browser. setup(root, dir) runs before serving (add files to the
 * copy); page options go to browser.newPage.
 */
export async function startApp(browser, { setup, page: pageOpts = {} } = {}) {
  const root = await mkdtemp(join(tmpdir(), "journeys-app-"));
  const dir = join(root, ".journeys");
  await cp(FIXTURE, dir, { recursive: true });
  if (setup) await setup(root, dir);
  let s = await listen(dir);
  const url = `http://127.0.0.1:${s.port}/`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ...pageOpts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return {
    root, dir, url, page, errors,
    stopServer: async () => { await s.stop(); s = null; },
    restartServer: async () => { s = await listen(dir, Number(new URL(url).port)); },
    close: async () => { await page.close(); if (s) await s.stop(); await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); },
  };
}
