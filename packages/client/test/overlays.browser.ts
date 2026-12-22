import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { App } from '../app.tsx';

// Phase 7 Task 9 (GDD "Overlays follow panels"): each overlay comes with its panel, opened from the strip by keyboard,
// says itself in words there, and leaves when the panel closes. No hotkey reaches one.

let root: Root;
let page: HTMLElement;
let styles: HTMLLinkElement;
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `overlays-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
});
afterEach(() => { root.unmount(); page.remove(); styles.remove(); });

const press = (keys: string) => userEvent.keyboard(keys);
const nameOf = (element: Element | null): string => element?.getAttribute('aria-label') ?? element?.textContent ?? '';
async function tabTo(name: RegExp): Promise<void> {
  for (let i = 0; i < 120; i += 1) {
    if (document.activeElement !== document.body && name.test(nameOf(document.activeElement))) return;
    await press('{Tab}');
  }
  throw new Error(`Tab never reached ${String(name)}`);
}
const overlay = (): string => page.querySelector('canvas')?.dataset['overlay'] ?? '';
const legend = (): string => page.querySelector('.panel .legend')?.textContent ?? '';

test('each panel brings its overlay and its words, and takes them away when it closes', { timeout: 120_000 }, async () => {
  // A few days in, so the food makers have a closed day to be shaded by.
  await tabTo(/^Play at 20/);
  await press('{Enter}');
  await expect.poll(() => Number(page.querySelector('.reading b')?.textContent), { timeout: 30_000 }).toBeGreaterThanOrEqual(35);
  await press(' ');
  // The test window is 414 pixels wide, a phone's: past day, food and water, the readings are behind More (Phase 9 Task 6).
  await tabTo(/^\s*More/);
  await press('{Enter}');
  const panels: [RegExp, string, RegExp][] = [
    [/^\s*Food/, 'tint', /^On the map, each food maker is shaded by what it made on day \d+/],
    [/^\s*Water/, 'tint', /^On the map, each home is shaded by the share of its people with no water owed/],
    [/^\s*Jobs/, 'ring', /^On the map, buildings with an open place are ringed\.$/],
    [/^\s*Laboratory/, 'tint', /^On the map, forest cells are shaded by the forest stock and coastal cells by the fish stock/],
  ];
  expect(overlay()).toBe('none');
  for (const [reading, kind, words] of panels) {
    await tabTo(reading);
    await press('{Enter}');
    await expect.poll(legend).toMatch(words);
    expect(overlay()).toMatch(new RegExp(`^${kind} \\d+$`));
    if (kind === 'tint') expect(Number(overlay().split(' ')[1])).toBeGreaterThan(0);
    await press('{Escape}');
    await expect.poll(overlay).toBe('none');
  }
  // Panels without an overlay leave the map as it is.
  await tabTo(/^\s*Chronicle/);
  await press('{Enter}');
  await expect.poll(() => page.querySelector('.panel') !== null).toBe(true);
  expect(overlay()).toBe('none');
});
