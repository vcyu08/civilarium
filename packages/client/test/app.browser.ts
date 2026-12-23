import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { balance, createVillage, HALL, runUntil, stateHash, villageRules } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { dockedStart } from '../../../tools/headless/a02-drought.ts';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { whenText } from '../saves-panel.tsx';
import { amount } from '../words.ts';

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

async function open(world: World): Promise<{ readonly shelf: IndexedDbShelf; readonly page: HTMLElement }> {
  const database = `app-${crypto.randomUUID()}`;
  const shelf = new IndexedDbShelf(database);
  await shelf.apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  return { shelf, page };
}

const press = (page: HTMLElement, name: RegExp): void => {
  const button = [...page.querySelectorAll('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
  if (!button) throw new Error(`no button ${String(name)}`);
  button.click();
};
const day = (page: HTMLElement): number => Number(page.querySelector('.reading b')?.textContent);

test('the A02 run with a dock, played in the browser, shows the food the headless run reports', { timeout: 60_000 }, async () => {
  const { shelf, page } = await open(dockedStart());
  expect(day(page)).toBe(361);
  press(page, /^Food/);
  press(page, /20 times/);
  await expect.poll(() => day(page), { timeout: 20_000, interval: 20 }).toBeGreaterThanOrEqual(445);
  press(page, /1 times/);
  await expect.poll(() => day(page), { timeout: 20_000, interval: 20 }).toBeGreaterThanOrEqual(451);
  press(page, /Pause/);
  // The worker may run on for a moment, and a slow machine can miss day 451, so compare on whatever day it stopped.
  // Node tests hold the 1,166 of day 451 itself. The game draws illness and the frozen A02 does not, so the game's
  // own rules with illness left out must give A02's 1,166.
  const foodOn = (shown: number, rules: typeof citizenRules = citizenRules): string => {
    const headless = dockedStart();
    runUntil(headless, [], firstTickOfDay(gameDay(shown)), rules);
    return amount(balance(headless, HALL, 'food'));
  };
  expect(foodOn(451, { ...citizenRules, monthClose: (world) => villageRules.monthClose?.(world) })).toBe('1,166');
  await expect.poll(() => page.querySelector('.panel')?.textContent.includes(`In store ${foodOn(day(page))} of 1,200`), { timeout: 5_000 }).toBe(true);
  // Pausing saved the island where it stopped.
  await expect.poll(async () => Math.max(...(await shelf.read()).saves.map(({ save }) => save.tick)), { timeout: 5_000 }).toBeGreaterThanOrEqual(1800);
});

test('a game opens paused, and pausing twice without a change saves once', async () => {
  const { shelf, page } = await open(createVillage('aurel'));
  expect(page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed')).toBe('true');
  press(page, /Pause/);
  press(page, /1 times/);
  await expect.poll(() => day(page), { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
  press(page, /Pause/);
  await expect.poll(async () => (await shelf.read()).saves.length, { timeout: 5_000 }).toBe(2);
  press(page, /Pause/);
  press(page, /Pause/);
  await expect.poll(() => page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed')).toBe('true');
  // Proving that no save follows needs a moment's wait. The two presses resume and stop the clock, and on a loaded
  // machine it can run a tick in between: that is a change, saved once. What must never happen is a save without a
  // change, so no two saves may hold the same tick.
  await new Promise((done) => { setTimeout(done, 200); });
  const ticks = (await shelf.read()).saves.map(({ save }) => save.tick);
  expect(new Set(ticks).size).toBe(ticks.length);
  expect(ticks.length).toBeLessThanOrEqual(3);
});

test('hiding the page pauses the island and saves it', async () => {
  const { shelf, page } = await open(createVillage('aurel'));
  press(page, /1 times/);
  await expect.poll(() => day(page), { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  try {
    document.dispatchEvent(new Event('visibilitychange'));
  } finally {
    Reflect.deleteProperty(document, 'visibilityState');
  }
  await expect.poll(() => page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed')).toBe('true');
  await expect.poll(async () => Math.max(...(await shelf.read()).saves.map(({ save }) => save.tick)), { timeout: 5_000 }).toBeGreaterThanOrEqual(4);
});

test('a failed save is reported in the strip, and pausing after more play tries again', async () => {
  const real = window.Worker;
  // Stands in for a full disk: the worker's answer to a Checkpoint is the Fault a failed write sends.
  let failing = true;
  window.Worker = class extends real {
    override postMessage(message: { readonly type: string; readonly sessionId: string }): void {
      super.postMessage(message);
      if (message.type === 'Checkpoint' && failing) {
        const data = { type: 'Fault', sessionId: message.sessionId, revision: 0, message: 'autosave stopped: full', fatal: false };
        setTimeout(() => { this.dispatchEvent(new MessageEvent('message', { data })); }, 50);
      }
    }
  };
  try {
    const { page } = await open(createVillage('aurel'));
    press(page, /1 times/);
    await expect.poll(() => day(page), { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
    press(page, /Pause/);
    // Under a loaded machine the stand-in Fault can take longer than the default second to come round.
    await expect.poll(() => page.querySelector('[role="alert"]')?.textContent, { timeout: 5_000 }).toContain('Saving has stopped');
    failing = false;
    const stopped = day(page);
    press(page, /1 times/);
    await expect.poll(() => day(page), { timeout: 5_000 }).toBeGreaterThan(stopped);
    press(page, /Pause/);
    await expect.poll(() => page.querySelector('[role="alert"]')).toBeNull();
  } finally {
    window.Worker = real;
  }
});

test('going back opens an earlier save, and playing on from it gives the same food again', { timeout: 60_000 }, async () => {
  const { shelf, page } = await open(dockedStart());
  const ticks = async () => (await shelf.read()).saves.map(({ save }) => save.tick).sort((a, b) => a - b);
  press(page, /^Food/);
  press(page, /5 times/);
  await expect.poll(() => day(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(366);
  press(page, /Pause/);
  await expect.poll(async () => (await ticks()).length, { timeout: 5_000 }).toBe(2);
  const saved = await ticks();
  const end = saved[1] ?? 0;
  const world = dockedStart();
  runUntil(world, [], end as World['tick'], citizenRules);
  const stored = `In store ${amount(balance(world, HALL, 'food'))} of`;
  // Each wait below is on the worker; CI is slower than this Mac (Phase 9 Task 11).
  await expect.poll(() => page.querySelector('.panel')?.textContent, { timeout: 10_000 }).toContain(stored);

  press(page, /^Day/);
  // The newest save is the one the pause made, wherever the pause landed; it is named exactly as stored.
  await expect.poll(() => [...page.querySelectorAll('.saves .open')].map((b) => b.textContent), { timeout: 10_000 }).toEqual([whenText(end as World['tick']), 'Day 361']);
  [...page.querySelectorAll<HTMLElement>('.saves .open')].at(-1)?.click();
  await expect.poll(() => day(page), { timeout: 10_000 }).toBe(361);
  expect(page.querySelector('.panel')).toBeNull();
  expect(page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(await ticks()).toEqual(saved);
  // The first save was not used up, so it can be opened again.
  press(page, /^Day/);
  await expect.poll(() => page.querySelectorAll('.saves .open').length, { timeout: 10_000 }).toBe(2);
});

// Phase 6 Task 4: starting over deletes every save, so it asks first, and Keep leaves them all.
test('starting a new island over a save that cannot be opened asks before deleting anything', { timeout: 30_000 }, async () => {
  const database = `app-${crypto.randomUUID()}`;
  const shelf = new IndexedDbShelf(database);
  // A save from a newer version of the game: refused, never opened. (One from other rules would open read-only.)
  const newer = makeSave(createVillage('aurel'), 0);
  await shelf.apply({ save: { slot: 0, save: { ...newer, snapshot: { ...newer.snapshot, schemaVersion: '4' } } }, active: 0 });
  const before = JSON.stringify(await shelf.read());
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.problem')?.textContent, { timeout: 10_000 }).toContain('could not be opened');
  press(page, /^Start a new island$/);
  await expect.poll(() => page.querySelector('.confirm')?.textContent).toContain('cannot be got back');
  expect(document.activeElement?.textContent).toBe('Keep them');
  press(page, /^Keep them$/);
  await expect.poll(() => page.querySelector('.confirm')).toBeNull();
  expect(JSON.stringify(await shelf.read())).toBe(before);
  press(page, /^Start a new island$/);
  await expect.poll(() => page.querySelector('.confirm') !== null).toBe(true);
  press(page, /^Delete them and start$/);
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
});

// Phase 6 Task 8 (decision 4): a save from other rules opens read-only, and continuing forks a labeled branch.
test('a save from other rules opens read-only, and Continue under these rules forks without touching it', { timeout: 30_000 }, async () => {
  const database = `app-${crypto.randomUUID()}`;
  const shelf = new IndexedDbShelf(database);
  const world = createVillage('aurel');
  const snapshot = { ...world, rulesHash: 'earlier-rules' };
  await shelf.apply({ save: { slot: 0, save: { ...makeSave(world, 0), snapshot, contentHash: 'earlier-rules', rulesVersion: 'phase-5.9', checksum: stateHash(snapshot) } }, active: 0 });
  const before = JSON.stringify(await shelf.read('main'));
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.read-only')?.textContent, { timeout: 10_000 }).toContain('made under rules phase-5.9 · earlier-');
  // Ready comes just before the world, so the banner can show a moment before the strip does.
  await expect.poll(() => page.querySelector('.strip') !== null).toBe(true);
  press(page, /5 times/);
  await new Promise((resolve) => { setTimeout(resolve, 600); });
  expect(day(page)).toBe(1);
  press(page, /^Continue under these rules$/);
  await expect.poll(() => page.querySelector('.read-only')).toBeNull();
  expect((await shelf.branches()).branches.map((b) => b.scenario)).toEqual([['rules-from:phase-5.9 · earlier-', expect.stringMatching(/^rules-to:/)]]);
  expect(JSON.stringify(await shelf.read('main'))).toBe(before);
});

// Phase 6 Task 11 (WCAG 3.3.1): an error the worker reports while a game runs is shown, not dropped.
test('a file that is not a save is refused on screen, as an alert, and nothing opens', { timeout: 30_000 }, async () => {
  const { page } = await open(createVillage('aurel'));
  press(page, /^Day/);
  await expect.poll(() => page.querySelector('input[type="file"]')).not.toBeNull();
  const input = page.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file field');
  await userEvent.upload(input, new File(['not a save'], 'notes.txt', { type: 'text/plain' }));
  await expect.poll(() => page.querySelector('.refusal[role="alert"]')?.textContent).toBe('That could not be done: this file is not a Civilarium save.');
  expect(day(page)).toBe(1);
});
