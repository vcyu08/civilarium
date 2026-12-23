import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { SETTINGS_KEY } from '../settings.ts';
import { playing } from '../sound.ts';

// Phase 9 Task 4 (decision 3): the sliders and the mute work and are kept; sound starts at the first press of Play; the
// warning bell rings once for each warning, with a caption on screen.

let root: Root | null = null;
let page: HTMLElement | null = null;
beforeEach(() => { localStorage.removeItem(SETTINGS_KEY); });
afterEach(() => { root?.unmount(); page?.remove(); root = null; page = null; localStorage.removeItem(SETTINGS_KEY); });

function mount(database: string): HTMLElement {
  root?.unmount();
  page?.remove();
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  return page;
}
const named = (shown: HTMLElement, name: RegExp) =>
  [...shown.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
const press = async (shown: HTMLElement, name: RegExp) => {
  await expect.poll(() => named(shown, name) !== undefined, { timeout: 10_000 }).toBe(true);
  await userEvent.click(named(shown, name) as HTMLElement);
};
const mute = (shown: HTMLElement) =>
  [...shown.querySelectorAll<HTMLLabelElement>('.settings label')].find((l) => l.textContent === 'Mute all sound')?.querySelector('input') ?? null;
const slider = (shown: HTMLElement, label: RegExp) =>
  [...shown.querySelectorAll<HTMLLabelElement>('.settings label')].find((l) => label.test(l.textContent))?.querySelector('input') ?? null;

test('the sliders and the mute change the sound at once and are kept for next time', { timeout: 30_000 }, async () => {
  const database = `sound-${crypto.randomUUID()}`;
  let shown = mount(database);
  await press(shown, /Settings\s*sound/);
  expect(shown.textContent).toContain('Sound starts when you first press Play.');
  const music = slider(shown, /^Music/);
  expect(music?.value).toBe('30');
  music?.focus();
  await userEvent.keyboard('{ArrowLeft}');
  await expect.poll(() => slider(shown, /^Music/)?.value).toBe('25');
  expect(slider(shown, /^Music/)?.getAttribute('aria-valuetext')).toBe('25 percent');
  await userEvent.click(mute(shown) as HTMLInputElement);
  // Pressing Play starts the sound, muted as asked.
  await press(shown, /^Play at 1 times speed$/);
  await expect.poll(() => playing.engine?.heard.mix?.master, { timeout: 10_000 }).toBe(0);
  expect(playing.engine?.heard.mix?.music).toBeCloseTo(0.5 * 0.25);
  await userEvent.click(mute(shown) as HTMLInputElement);
  await expect.poll(() => playing.engine?.heard.mix?.master).toBe(1);
  await expect.poll(() => playing.engine?.heard.state, { timeout: 10_000 }).toBe('running');
  expect(playing.engine?.heard.mix?.wind).toBeGreaterThan(0);

  shown = mount(database);
  await press(shown, /Settings\s*sound/);
  expect(slider(shown, /^Music/)?.value).toBe('25');
  expect(mute(shown)?.checked).toBe(false);
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')).toMatchObject({ version: 1, sound: { muted: false, music: 25, ambience: 60 } });
});

test('the dry season warning rings the bell once, with a caption on screen that can be dismissed', { timeout: 60_000 }, async () => {
  // The end of day 330: the warning comes with day 331 (GDD section 05).
  const world = createVillage('aurel');
  runUntil(world, [], tick(firstTickOfDay(gameDay(331)) - 1), citizenRules);
  const database = `sound-${crypto.randomUUID()}`;
  await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const shown = mount(database);
  // At 1x, not 20x: the first food shortage comes at the end of day 443, and at 20x a slow machine reached its warning
  // before the poll saw this one (Phase 9 Task 11). At 1x it is nearly two minutes away.
  await press(shown, /^Play at 1 times speed$/);
  await expect.poll(() => shown.querySelector('.caption')?.textContent ?? '', { timeout: 15_000 }).toContain('Warning bell. The dry season starts in 30 days.');
  expect(playing.engine?.heard.bells).toBe(1);
  // The same warning does not ring again as the days go on.
  const day = Number(shown.querySelector('.reading b')?.textContent);
  await expect.poll(() => Number(shown.querySelector('.reading b')?.textContent), { timeout: 15_000 }).toBeGreaterThan(day + 2);
  expect(playing.engine?.heard.bells).toBe(1);
  await press(shown, /^Dismiss the caption$/);
  expect(shown.querySelector('.caption')).toBeNull();
});
