import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { App } from '../app.tsx';
import { DEFAULT_SETTINGS, SETTINGS_KEY, settingsText } from '../settings.ts';
import { audit } from './audit.ts';

// 1.2 Task 4: each map button is named, and says its name in a tooltip on hover and on keyboard focus. The turn
// arrows are drawn large enough to read.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  await browserPage.viewport(1280, 800);
});
afterEach(async () => {
  root?.unmount();
  root = null;
  document.body.replaceChildren();
  styles.remove();
  localStorage.removeItem(SETTINGS_KEY);
  await browserPage.viewport(414, 896);
});

const NAMES = ['Turn left', 'Turn right', 'Zoom out', 'Zoom in', 'List of cells', 'Map legend'];
const shown = (tip: Element | null): boolean => tip !== null && getComputedStyle(tip).display !== 'none';

test('the map buttons are named, show tooltips on hover and on keyboard focus, and pass the audit', { timeout: 30_000 }, async () => {
  localStorage.setItem(SETTINGS_KEY, settingsText({ ...DEFAULT_SETTINGS, guidance: false }));
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `map-buttons-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelectorAll('.turns button').length, { timeout: 10_000 }).toBe(6);
  const buttons = [...page.querySelectorAll<HTMLElement>('.turns button')];
  expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(NAMES);
  expect(buttons.map((b) => b.querySelector('.tip')?.textContent)).toEqual(NAMES);
  for (const b of buttons) expect(shown(b.querySelector('.tip')), 'no tooltip until asked').toBe(false);

  for (const b of buttons.slice(0, 2)) expect(b.querySelector('svg')?.getBoundingClientRect().width).toBeGreaterThanOrEqual(22);

  await userEvent.hover(buttons[2] as HTMLElement);
  await expect.poll(() => shown(buttons[2]?.querySelector('.tip') ?? null)).toBe(true);
  audit(page, 'map buttons with a tooltip');
  const tip = (buttons[2]?.querySelector('.tip') as HTMLElement).getBoundingClientRect();
  expect(tip.right).toBeLessThanOrEqual(window.innerWidth);
  await userEvent.unhover(buttons[2] as HTMLElement);
  await expect.poll(() => shown(buttons[2]?.querySelector('.tip') ?? null)).toBe(false);

  for (let i = 0; i < 40 && document.activeElement !== buttons[0]; i += 1) await userEvent.keyboard('{Tab}');
  expect(document.activeElement).toBe(buttons[0]);
  await expect.poll(() => shown(buttons[0]?.querySelector('.tip') ?? null)).toBe(true);
  const last = buttons[5] as HTMLElement;
  for (let i = 0; i < 6 && document.activeElement !== last; i += 1) await userEvent.keyboard('{Tab}');
  expect(shown(last.querySelector('.tip')), 'the last tooltip, at the screen edge').toBe(true);
  expect((last.querySelector('.tip') as HTMLElement).getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
});

// 1.2 Task 6: the legend opens from the map buttons, labels each ground in both seasons, and passes the audit.
test('the map legend opens from the map buttons and labels every color', { timeout: 30_000 }, async () => {
  localStorage.setItem(SETTINGS_KEY, settingsText({ ...DEFAULT_SETTINGS, guidance: false }));
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `legend-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelectorAll('.turns button').length, { timeout: 10_000 }).toBe(6);
  const legend = [...page.querySelectorAll<HTMLElement>('.turns button')].find((b) => b.getAttribute('aria-label') === 'Map legend') as HTMLElement;
  expect(legend.getAttribute('aria-expanded')).toBe('false');
  await userEvent.click(legend);
  await expect.poll(() => page.querySelector('.legend') !== null).toBe(true);
  expect(legend.getAttribute('aria-expanded')).toBe('true');
  const rows = [...page.querySelectorAll('.legend tbody tr')];
  expect(rows.map((r) => r.querySelector('th')?.textContent)).toEqual(['Grass', 'Fertile land', 'Hills', 'Forest', 'Stone', 'Water']);
  for (const row of rows) expect(row.querySelectorAll('td').length).toBe(2);
  expect(page.querySelector('.legend thead')?.textContent).toContain('Dry season');
  audit(page, 'map legend');
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  const box = (page.querySelector('.legend') as HTMLElement).getBoundingClientRect();
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(320);
  audit(page, 'map legend at 320');
  await userEvent.click(legend);
  await expect.poll(() => page.querySelector('.legend')).toBeNull();
});
