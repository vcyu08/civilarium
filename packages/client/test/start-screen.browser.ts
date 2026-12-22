import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Shell } from '../start-screen.tsx';

// Phase 9 Task 1: choose a game by keyboard or touch, play it, and come back to choose another.

let root: Root | null = null;
let page: HTMLElement | null = null;
afterEach(() => { root?.unmount(); page?.remove(); root = null; page = null; });

function mount(): HTMLElement {
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  // Each test brings its own saves, so nothing here touches a real game.
  const prefix = `start-${crypto.randomUUID()}`;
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

test('by touch: the island opens without the village upriver', { timeout: 30_000 }, async () => {
  const shown = mount();
  await expect.poll(() => buttons(shown).length).toBe(3);
  await userEvent.click(buttons(shown)[0] as HTMLElement);
  await expect.poll(() => shown.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  expect([...shown.querySelectorAll('.strip button')].some((b) => /Upriver/.test(b.textContent))).toBe(false);
});
