import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { KNOWN_LIMITS } from '../known-limits.ts';
import { DEFAULT_SETTINGS, SETTINGS_KEY, settingsText } from '../settings.ts';
import { Shell } from '../start-screen.tsx';
import { audit } from './audit.ts';

// Phase 9 Task 1: choose a game by keyboard or touch, play it, and come back to choose another.

let root: Root | null = null;
let page: HTMLElement | null = null;
afterEach(() => { root?.unmount(); page?.remove(); root = null; page = null; localStorage.removeItem(SETTINGS_KEY); });

function mount(prefix = `start-${crypto.randomUUID()}`): HTMLElement {
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  // Each test brings its own saves, so nothing here touches a real game.
  root.render(createElement(Shell, { databaseFor: (name: string) => `${prefix}-${name}` }));
  return page;
}
const buttons = (shown: HTMLElement) => [...shown.querySelectorAll<HTMLButtonElement>('button')];

test('the screen offers three games, all named, and the first has focus', async () => {
  const shown = mount();
  await expect.poll(() => shown.querySelector('h1')?.textContent).toBe('Civilarium');
  expect(buttons(shown).map((b) => b.querySelector('b')?.textContent)).toEqual(['Aurel island', 'With a rival upriver', 'A campaign']);
  expect(document.activeElement).toBe(buttons(shown)[0]);
});

test('by keyboard: the rival game opens with the village upriver, and the saves panel leads back', { timeout: 30_000 }, async () => {
  const shown = mount();
  await expect.poll(() => buttons(shown).length).toBe(3);
  await userEvent.keyboard('{ArrowDown}');
  expect(document.activeElement).toBe(buttons(shown)[1]);
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => [...shown.querySelectorAll('.strip button')].some((b) => /Upriver/.test(b.textContent)), { timeout: 10_000 }).toBe(true);
  const saves = [...shown.querySelectorAll<HTMLElement>('.strip button')].find((b) => /^\s*Day/.test(b.textContent));
  await userEvent.click(saves as HTMLElement);
  await expect.poll(() => buttons(shown).some((b) => b.textContent === 'Choose another game')).toBe(true);
  await userEvent.click(buttons(shown).find((b) => b.textContent === 'Choose another game') as HTMLElement);
  await expect.poll(() => shown.querySelector('h1')?.textContent).toBe('Civilarium');
  // Focus returns to the game just left.
  expect(document.activeElement).toBe(buttons(shown)[1]);
});

// Phase 9 Task 5 (decision 4), from the Phase 9 review: the games move with the keys chosen for the list of cells,
// so no key on this screen is fixed.
test('the games move with the keys chosen for the next and previous cell', async () => {
  localStorage.setItem(SETTINGS_KEY, settingsText({ ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys, cellNext: 'j', cellPrevious: 'k', cellLast: 'l' } }));
  const shown = mount();
  await expect.poll(() => buttons(shown).length).toBe(3);
  await userEvent.keyboard('j');
  expect(document.activeElement).toBe(buttons(shown)[1]);
  await userEvent.keyboard('k');
  expect(document.activeElement).toBe(buttons(shown)[0]);
  await userEvent.keyboard('l');
  expect(document.activeElement).toBe(buttons(shown)[2]);
  // The arrows are no one's now.
  await userEvent.keyboard('{ArrowUp}');
  expect(document.activeElement).toBe(buttons(shown)[2]);
});

test('by touch: the island opens without the village upriver', { timeout: 30_000 }, async () => {
  const shown = mount();
  await expect.poll(() => buttons(shown).length).toBe(3);
  await userEvent.click(buttons(shown)[0] as HTMLElement);
  await expect.poll(() => shown.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  expect([...shown.querySelectorAll('.strip button')].some((b) => /Upriver/.test(b.textContent))).toBe(false);
});

// Phase 9 Task 12 (decision 10): the known limits, read from the start screen by keyboard, passing the audit.
test('the known limits open from the start screen by keyboard, every section shown', async () => {
  // The audit measures the page as drawn, so this test loads the game's styles.
  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  const shown = mount();
  await expect.poll(() => buttons(shown).length).toBe(3);
  // Tab passes the three games and reaches the known limits next.
  for (let i = 0; i < 3; i += 1) await userEvent.keyboard('{Tab}');
  expect(document.activeElement?.textContent).toBe('Known limits');
  expect(shown.querySelector('.limits')?.hasAttribute('open')).toBe(false);
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => shown.querySelector('.limits')?.hasAttribute('open')).toBe(true);
  expect([...shown.querySelectorAll('.limits h2')].map((h) => h.textContent)).toEqual(KNOWN_LIMITS.map((s) => s.heading));
  expect(shown.querySelector('.limits table caption')?.textContent).toBe('Saves measured on the test Mac');
  audit(shown, 'known limits');
  // WCAG 1.4.10: at 320 pixels nothing scrolls sideways; the table scrolls inside its own box.
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  const start = shown.querySelector('.start');
  expect(start && start.scrollWidth <= start.clientWidth + 1).toBe(true);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(321);
  audit(shown, 'known limits at 320');
  await browserPage.viewport(1280, 800);
  styles.remove();
});

// 1.2 Task 2: each card has a picture of its island, and a game with a save says the day it was saved on.
test('a saved game says its day, an unsaved one does not, and every card has a picture', { timeout: 30_000 }, async () => {
  const prefix = `start-${crypto.randomUUID()}`;
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(12)), citizenRules);
  await new IndexedDbShelf(`${prefix}-civilarium`).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const shown = mount(prefix);
  await expect.poll(() => buttons(shown)[0]?.textContent, { timeout: 10_000 }).toContain('Saved on day 12');
  expect(buttons(shown)[1]?.textContent).not.toContain('Saved on day');
  expect(buttons(shown)[2]?.textContent).not.toContain('Saved on day');
  expect(buttons(shown).map((b) => b.querySelector('svg.game-picture')?.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
  expect(document.activeElement).toBe(buttons(shown)[0]);
});
