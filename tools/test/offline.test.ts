import { expect, test } from 'vitest';
import { buildVersion, workerSource } from '../offline/sw-plugin.ts';

// Phase 9 Task 7 (decision 5): the offline build. A small Vite step lists the built files and writes a handwritten
// service worker that caches them under a version taken from their contents.

const page = { fileName: 'index.html', source: '<html>a</html>' };
const files = [page, { fileName: 'assets/index-1.js', source: 'console.log(1)' }];

test('the version is the same for the same files, in any order, and changes when any file does', () => {
  const v = buildVersion(files);
  expect(v).toMatch(/^[0-9a-f]{16}$/);
  expect(buildVersion([...files].reverse())).toBe(v);
  expect(buildVersion([page, { fileName: 'assets/index-1.js', source: 'console.log(2)' }])).not.toBe(v);
  expect(buildVersion([...files, { fileName: 'assets/worker-2.js', source: '' }])).not.toBe(v);
});

test('the service worker caches every built file, sorted, under its version', () => {
  const source = workerSource(files);
  expect(source).toContain(`const CACHE = 'civilarium-${buildVersion(files)}';`);
  expect(source).toContain(`const FILES = ["./assets/index-1.js","./index.html"];`);
  // It parses as a script.
  expect(() => new Function(source)).not.toThrow();
});
