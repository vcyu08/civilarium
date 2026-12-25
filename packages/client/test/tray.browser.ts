import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage } from 'vitest/browser';
import { App } from '../app.tsx';
import { SETTINGS_KEY, DEFAULT_SETTINGS, settingsText } from '../settings.ts';

// 1.2 Task 3: the build tray on a phone. A cost never breaks inside "10 wood", no text is cut off in its box, an edge
// shadow shows where the tray scrolls, and the map buttons sit in their own band, clear of the island.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
});
afterEach(async () => {
  root?.unmount();
  root = null;
  document.body.replaceChildren();
  styles.remove();
  localStorage.removeItem(SETTINGS_KEY);
  await browserPage.viewport(414, 896);
});

for (const [width, height] of [[390, 844], [320, 640]] as const) {
  test(`at ${width} pixels the tray's words are whole, its scrolling shows, and the map buttons are off the island`, { timeout: 30_000 }, async () => {
    localStorage.setItem(SETTINGS_KEY, settingsText({ ...DEFAULT_SETTINGS, guidance: false }));
    await browserPage.viewport(width, height);
    await expect.poll(() => window.innerWidth).toBe(width);
    const page = document.createElement('div');
    page.id = 'app';
    document.body.append(page);
    root = createRoot(page);
    root.render(createElement(App, { database: `tray-${crypto.randomUUID()}` }));
    await expect.poll(() => page.querySelectorAll('.tray li button').length, { timeout: 10_000 }).toBeGreaterThan(4);

    for (const words of page.querySelectorAll<HTMLElement>('.tray li small, .tray li b')) {
      expect(words.scrollWidth, `"${words.textContent}" is cut off`).toBeLessThanOrEqual(words.clientWidth + 1);
      expect(words.textContent, 'a number stays with its unit').not.toMatch(/\d /);
    }
    const list = page.querySelector('.tray ul') as HTMLElement;
    expect(list.scrollWidth, 'the tray scrolls at this width').toBeGreaterThan(list.clientWidth);
    expect(getComputedStyle(list).backgroundImage, 'an edge shadow shows the scrolling').toContain('gradient');

    const buttons = (page.querySelector('.turns') as HTMLElement).getBoundingClientRect();
    const canvas = (page.querySelector('.map canvas') as HTMLElement).getBoundingClientRect();
    expect(buttons.bottom, 'the map buttons sit above the drawn island').toBeLessThanOrEqual(canvas.top + 1);
    expect(canvas.height).toBeGreaterThan(100);
    for (const b of page.querySelectorAll('.turns button')) {
      const { left, right } = b.getBoundingClientRect();
      expect(left, `${b.getAttribute('aria-label')} is on screen`).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(width);
    }
  });
}
