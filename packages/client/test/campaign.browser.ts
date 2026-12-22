import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { tick } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { Shell } from '../start-screen.tsx';

// Phase 9 Task 2 (decision 1): a settlement that wins is followed by a new one; the campaign lists both and reads the
// first one's chronicle without changing it; each settlement's saves are ordinary saves in a database of its own.

let root: Root | null = null;
let page: HTMLElement | null = null;
afterEach(() => { root?.unmount(); page?.remove(); root = null; page = null; });

function mount(prefix: string): HTMLElement {
  root?.unmount();
  page?.remove();
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(Shell, { databaseFor: (name: string) => `${prefix}-${name}` }));
  return page;
}
const buttons = (shown: HTMLElement) => [...shown.querySelectorAll<HTMLButtonElement>('button')];
const named = (shown: HTMLElement, name: RegExp) => buttons(shown).find((b) => name.test(b.textContent));
const click = async (shown: HTMLElement, name: RegExp) => {
  await expect.poll(() => named(shown, name) !== undefined, { timeout: 10_000 }).toBe(true);
  await userEvent.click(named(shown, name) as HTMLElement);
};
const dump = async (database: string) => JSON.stringify(await new IndexedDbShelf(database).read());

/** The first settlement, saved on day 401 having won Stewardship on day 400. */
async function wonSettlement(prefix: string): Promise<void> {
  const world = createVillage('aurel');
  world.tick = tick(400 * 4);
  world.victory = { ...world.victory, won: { victory: 'stewardship', day: 400 } };
  await new IndexedDbShelf(`${prefix}-civilarium-campaign`).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
}

test('a won settlement is followed by a new one, and the first is listed and read, unchanged', { timeout: 60_000 }, async () => {
  const prefix = `campaign-${crypto.randomUUID()}`;
  await wonSettlement(prefix);
  let shown = mount(prefix);
  await click(shown, /^A campaign/);
  await click(shown, /Campaign\s*settlements/);
  await expect.poll(() => shown.querySelector('.settlements')?.textContent).toBe('Settlement 1: being played now.');
  expect(shown.textContent).toContain('This settlement has won Stewardship on day 400. You can play on, or found settlement 2.');
  // Founding asks first, and "Not yet" changes nothing.
  await click(shown, /^Found settlement 2…$/);
  await click(shown, /^Not yet$/);
  expect(named(shown, /^Found settlement 2…$/)).toBeDefined();
  await click(shown, /^Found settlement 2…$/);
  await click(shown, /^Found settlement 2$/);

  // The new settlement starts on day 1 in its own saves; the first one's last save is its day 401.
  await expect.poll(() => shown.querySelector('.strip')?.textContent ?? '', { timeout: 10_000 }).toMatch(/^Day\s*1(?!\d)/);
  await expect.poll(async () => (await new IndexedDbShelf(`${prefix}-civilarium-campaign-2`).read()).saves.length, { timeout: 10_000 }).toBeGreaterThan(0);
  const first = await new IndexedDbShelf(`${prefix}-civilarium-campaign`).read();
  expect(Math.max(...first.saves.map((s) => s.save.tick))).toBe(400 * 4);
  const before = await dump(`${prefix}-civilarium-campaign`);

  await click(shown, /Campaign\s*settlements/);
  await expect.poll(() => [...shown.querySelectorAll('.settlements > li > p')].map((p) => p.textContent))
    .toEqual(['Settlement 1: won Stewardship on day 400.', 'Settlement 2: being played now.']);
  expect(shown.textContent).toContain('Settlement 3 can be founded once this one has died out or won a victory.');
  await click(shown, /^Read the chronicle of settlement 1$/);
  await expect.poll(() => shown.querySelector('[aria-label="Chronicle of settlement 1"] h2')?.textContent, { timeout: 10_000 }).toBe('Chronicle of settlement 1');
  // Read-only: nothing in it opens a save or a citizen, and its saves are as they were.
  const chronicle = shown.querySelector('[aria-label="Chronicle of settlement 1"]') as HTMLElement;
  expect(buttons(chronicle).some((b) => /^(See|Open) /.test(b.textContent))).toBe(false);
  expect(await dump(`${prefix}-civilarium-campaign`)).toBe(before);
  await click(shown, /^Back to the campaign$/);
  expect(document.activeElement?.textContent).toBe('Read the chronicle of settlement 1');

  // Coming back to the campaign continues settlement 2.
  shown = mount(prefix);
  await click(shown, /^A campaign/);
  await click(shown, /Campaign\s*settlements/);
  await expect.poll(() => [...shown.querySelectorAll('.settlements > li > p')].map((p) => p.textContent).at(-1)).toBe('Settlement 2: being played now.');
});

test('a settlement still going cannot be followed yet; a damaged record is left as it is', { timeout: 30_000 }, async () => {
  const prefix = `campaign-${crypto.randomUUID()}`;
  let shown = mount(prefix);
  await click(shown, /^A campaign/);
  await click(shown, /Campaign\s*settlements/);
  await expect.poll(() => shown.textContent).toContain('Settlement 2 can be founded once this one has died out or won a victory.');
  expect(named(shown, /^Found settlement/)).toBeUndefined();

  localStorage.setItem(`${prefix}-civilarium-campaign-record`, 'damaged');
  shown = mount(prefix);
  await click(shown, /^A campaign/);
  await expect.poll(() => shown.querySelector('h1')?.textContent).toBe('The campaign could not be opened');
  expect(localStorage.getItem(`${prefix}-civilarium-campaign-record`)).toBe('damaged');
  await click(shown, /^Choose another game$/);
  await expect.poll(() => shown.querySelector('h1')?.textContent).toBe('Civilarium');
});
