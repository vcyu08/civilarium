import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { App } from '../app.tsx';

// Phase 7 Task 8: the Laboratory in the real game, by keyboard: seven groups, a series ticked with Space, a CSV that
// stays on this device, and two periods side by side.

let root: Root;
let page: HTMLElement;
let styles: HTMLLinkElement;
const made: Blob[] = [];
const realCreate = URL.createObjectURL.bind(URL);
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  // Catch the file the export hands to the browser, instead of saving it.
  URL.createObjectURL = (blob: Blob | MediaSource) => { if (blob instanceof Blob) made.push(blob); return realCreate(blob); };
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `laboratory-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
});
afterEach(() => { root.unmount(); page.remove(); styles.remove(); URL.createObjectURL = realCreate; made.length = 0; });

const press = (keys: string) => userEvent.keyboard(keys);
const TAB = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent) ? '{Alt>}{Tab}{/Alt}' : '{Tab}';
const nameOf = (element: Element | null): string =>
  element instanceof HTMLInputElement ? element.labels?.[0]?.textContent?.trim() ?? '' : element?.getAttribute('aria-label') ?? element?.textContent ?? '';
async function tabTo(name: RegExp): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (document.activeElement !== document.body && name.test(nameOf(document.activeElement))) return;
    await press(TAB);
  }
  throw new Error(`Tab never reached ${String(name)}`);
}
const paused = (): boolean => page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed') === 'true';

test('the Laboratory by keyboard: seven groups, Space ticks a series without pausing, and the CSV stays local', { timeout: 120_000 }, async () => {
  await tabTo(/^Play at 20/);
  await press('{Enter}');
  await expect.poll(() => Number(page.querySelector('.reading b')?.textContent), { timeout: 30_000 }).toBeGreaterThanOrEqual(62);
  // The test window is 414 pixels wide, a phone's: past day, food and water, the readings are behind More (Phase 9 Task 6).
  await tabTo(/^\s*More/);
  await press('{Enter}');
  await tabTo(/^\s*Laboratory/);
  await press('{Enter}');
  await expect.poll(() => [...page.querySelectorAll('.panel h3')].map((h) => h.textContent).slice(0, 7))
    .toEqual(['Population', 'Economy', 'Wealth', 'Ecology', 'Networks', 'Stability', 'Mobility']);
  const playing = !paused();
  await tabTo(/^Residents: /);
  await press(' ');
  await expect.poll(() => (document.activeElement as HTMLInputElement | null)?.checked).toBe(true);
  // Space went to the box, not to the clock.
  expect(!paused()).toBe(playing);
  await tabTo(/^Export the ticked series$/);
  await press('{Enter}');
  await expect.poll(() => made.length).toBe(1);
  const csv = await made[0]?.text() ?? '';
  const [header, ...rows] = csv.trimEnd().split('\n');
  expect(header).toBe('month,last day,Residents (people)');
  expect(rows.length).toBeGreaterThanOrEqual(2);
  expect(rows[0]).toMatch(/^1,30,2\d$/);
  expect(page.querySelector('.panel table caption')?.textContent).toMatch(/^Months 1–1 against months \d+–\d+$/);
  expect(page.querySelectorAll('.panel tbody tr').length).toBe(19);
});

test('Space belongs to a focused checkbox, not to the clock', async () => {
  // The test window is 414 pixels wide, a phone's: past day, food and water, the readings are behind More (Phase 9 Task 6).
  await tabTo(/^\s*More/);
  await press('{Enter}');
  await tabTo(/^\s*Laboratory/);
  await press('{Enter}');
  // The first month has not closed in a new game, so there are no series yet; a plain checkbox stands in.
  await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Laboratory');
  const box = document.createElement('input');
  box.type = 'checkbox';
  page.querySelector('.panel')?.append(box);
  box.focus();
  const before = paused();
  await press(' ');
  expect(box.checked).toBe(true);
  expect(paused()).toBe(before);
});
