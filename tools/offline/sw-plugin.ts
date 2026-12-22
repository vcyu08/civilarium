import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// Phase 9 Task 7 (decision 5): "No server, paid inference or network connection is required for the core loop" (TDD).
// After the build is written, this step lists its files and writes a handwritten service worker, sw.js, that caches
// them all on its first visit and serves them from the cache after, with no new dependency.

export interface BuiltFile { readonly fileName: string; readonly source: string | Uint8Array }

/** The first 16 hex digits of a SHA-256 over every file's name and contents, in name order. */
export function buildVersion(files: readonly BuiltFile[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) hash.update(file.fileName).update('\0').update(file.source).update('\0');
  return hash.digest('hex').slice(0, 16);
}

/**
 * The service worker. Installing caches every file under this build's version and takes over at once; activating
 * deletes every older build's cache, so a new build replaces the cached one. A page load is answered from the cache
 * (ignoring its query, so ?playtest works offline), then anything else of ours that was cached, then the network.
 */
export function workerSource(files: readonly BuiltFile[]): string {
  const list = files.map((f) => `./${f.fileName}`).sort();
  return `// Civilarium's offline cache, written by the build (tools/offline/sw-plugin.ts).
const CACHE = 'civilarium-${buildVersion(files)}';
const FILES = ${JSON.stringify(list)};
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('civilarium-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const page = request.mode === 'navigate';
  event.respondWith(caches.open(CACHE).then(async (cache) =>
    (await cache.match(request, { ignoreSearch: page })) ?? (page ? await cache.match('./index.html') : undefined) ?? fetch(request)));
});
`;
}

/**
 * Registers the worker from the built page only, so the development server and the tests run without it. Each load
 * also asks for a new build at once: Chromium's own check after a page load can wait, and miss a quick reload. Offline
 * the check fails, and the cached build carries on.
 */
const register = `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').then((r) => r.update()).catch(() => {});</script>`;

export function serviceWorker(): Plugin {
  return {
    name: 'civilarium-service-worker',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('</head>', `    ${register}\n  </head>`),
    writeBundle(options, bundle) {
      const files = Object.values(bundle).map((out) => ({ fileName: out.fileName, source: out.type === 'chunk' ? out.code : out.source }));
      writeFileSync(join(options.dir ?? 'dist', 'sw.js'), workerSource(files));
    },
  };
}
