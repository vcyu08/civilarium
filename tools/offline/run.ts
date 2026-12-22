import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { build } from 'vite';
import type { Plugin } from 'vite';
import { chromium, firefox, webkit } from 'playwright';
import type { BrowserType, Page } from 'playwright';

// Phase 9 Task 7: "after one visit, the game loads and plays with the network off in three engines, and a new build
// replaces the cached one."   pnpm test:offline
// Builds the game twice, A and B, told apart by a marker in the page, and serves them from a local server. In each
// engine: visit A, go offline, reload and play; back online, serve B, reload until B is in charge; offline, play B.

const marker = (label: string): Plugin => ({
  name: 'offline-test-marker',
  transformIndexHtml: (html) => html.replace('</head>', `<meta name="civilarium-build" content="${label}"></head>`),
});

const root = mkdtempSync(join(tmpdir(), 'civilarium-offline-'));
const dirs = { A: join(root, 'A'), B: join(root, 'B') };
for (const [label, outDir] of Object.entries(dirs)) {
  await build({ configFile: 'vite.config.ts', logLevel: 'warn', plugins: [marker(label)], build: { outDir, emptyOutDir: true } });
}

const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let serving = dirs.A;
const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://x').pathname;
  const file = normalize(join(serving, path === '/' ? 'index.html' : path));
  try {
    if (!file.startsWith(serving)) throw new Error('outside');
    const body = readFileSync(file);
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

const shownBuild = (page: Page) => page.evaluate<string | null>(`document.querySelector('meta[name="civilarium-build"]')?.content ?? null`);
const day = (page: Page) => page.evaluate<number>(`Number((document.body.textContent.match(/Day\\s*(\\d+)/) ?? [])[1] ?? 0)`);

async function play(page: Page, label: string, engine: string): Promise<void> {
  if ((await shownBuild(page)) !== label) throw new Error(`${engine}: build ${String(await shownBuild(page))} is showing, not ${label}`);
  await page.getByRole('button', { name: /^Aurel island/ }).click({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Play at 20 times speed' }).click({ timeout: 60_000 });
  const until = Date.now() + 60_000;
  while ((await day(page)) < 3) {
    if (Date.now() > until) throw new Error(`${engine}: build ${label} did not play offline`);
    await page.waitForTimeout(250);
  }
}

const failures: string[] = [];
const ci = process.env['CI'] !== undefined;
const engines: [string, BrowserType, object][] = [
  ['chromium', chromium, {}],
  // As in vitest.browser.config.ts: Firefox needs a window on CI to start WebGL, and software graphics.
  ['firefox', firefox, { headless: !ci, firefoxUserPrefs: { 'webgl.force-enabled': true } }],
  ['webkit', webkit, {}],
];
for (const [engine, type, options] of engines) {
  serving = dirs.A;
  const browser = await type.launch(options);
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(url);
    await page.evaluate('navigator.serviceWorker.ready.then(() => true)');
    await context.setOffline(true);
    await page.reload();
    await play(page, 'A', engine);

    await context.setOffline(false);
    serving = dirs.B;
    const until = Date.now() + 60_000;
    for (;;) {
      await page.reload();
      await page.evaluate('navigator.serviceWorker.ready.then(() => true)');
      if ((await shownBuild(page)) === 'B') break;
      if (Date.now() > until) throw new Error(`${engine}: build B never replaced build A`);
      await page.waitForTimeout(500);
    }
    const caches = await page.evaluate<string[]>('caches.keys()');
    if (caches.length !== 1) throw new Error(`${engine}: ${caches.length} caches after the update, not 1: ${caches.join(', ')}`);
    await context.setOffline(true);
    await page.reload();
    await play(page, 'B', engine);
    console.log(`PASS ${engine}`);
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
    console.log(`FAIL ${engine}: ${failures.at(-1) ?? ''}`);
  } finally {
    await browser.close();
  }
}
server.close();
rmSync(root, { recursive: true, force: true });
if (failures.length > 0) process.exit(1);
