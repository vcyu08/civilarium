import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { firstTickOfDay, gameDay, RESEARCH_IDS, tick } from '@civilarium/contracts';
import type { Milliunits, TransactionId, World } from '@civilarium/contracts';
import { balance, createVillage, DRY_SEASON, HALL, knownFromStart } from '@civilarium/sim-core';
import { record } from '@civilarium/sim-systems';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { SETTINGS_KEY } from '../settings.ts';
import { audit } from './audit.ts';

// Civilarium 1.1 Task 6: panels leave the strip clear; the first shortage's bell says why and opens its panel; a win
// rings once; and on a wide screen the strip is one row, its readings level.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  // The guide is a panel of its own; these tests look at the others.
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, sound: { muted: true, music: 0, ambience: 0 }, guidance: false }));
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
  await browserPage.viewport(1280, 800);
});

async function open(world: World | null): Promise<HTMLElement> {
  const database = `strip-${crypto.randomUUID()}`;
  if (world) await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  return page;
}
const buttons = (page: HTMLElement) => [...page.querySelectorAll<HTMLButtonElement>('button')];
const named = (page: HTMLElement, name: RegExp) => buttons(page).find((b) => name.test(b.textContent) || name.test(b.getAttribute('aria-label') ?? ''));
/** Everything said, as it is said: a later line may replace one before a poll reads it. */
function listen(page: HTMLElement): string[] {
  const said: string[] = [];
  const spoken = page.querySelector('.spoken');
  if (!spoken) throw new Error('no status region');
  new MutationObserver(() => { said.push(spoken.textContent); }).observe(spoken, { childList: true, characterData: true, subtree: true });
  return said;
}
const overlaps = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test('at 1440 pixels the strip is one row, speeds included, and its readings are level', { timeout: 30_000 }, async () => {
  await browserPage.viewport(1440, 900);
  const page = await open(null);
  // Verdana is wider than the fonts Linux and Windows give system-ui, so a Mac run catches what they would show.
  for (const font of ['', 'Verdana']) {
    document.body.style.fontFamily = font;
    const controls = [...page.querySelectorAll<HTMLElement>('.strip .reading, .strip .speeds button')].filter((c) => c.offsetParent !== null);
    const tops = new Set(controls.map((c) => Math.round(c.getBoundingClientRect().top)));
    expect([...tops], `rows in ${font || 'system-ui'}`).toHaveLength(1);
    // The figures sit on one line, People's with the rest.
    const figures = new Set([...page.querySelectorAll<HTMLElement>('.strip .reading b')].filter((b) => b.offsetParent !== null)
      .map((b) => Math.round(b.getBoundingClientRect().bottom)));
    expect([...figures], `figures in ${font || 'system-ui'}`).toHaveLength(1);
  }
  document.body.style.fontFamily = '';
  audit(page, 'strip at 1440');
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`at ${width} pixels no panel from the strip covers a reading`, { timeout: 60_000 }, async () => {
    await browserPage.viewport(width, height);
    const page = await open(null);
    const more = named(page, /^\s*More/);
    if (more && more.offsetParent !== null) await userEvent.click(more);
    const readings = () => [...page.querySelectorAll<HTMLElement>('.strip .reading')].filter((r) => r.offsetParent !== null);
    for (const label of readings().map((r) => r.querySelector('span')?.textContent ?? '').filter((l) => l !== 'People' && l !== 'More')) {
      const reading = readings().find((r) => r.querySelector('span')?.textContent === label);
      if (!(reading instanceof HTMLButtonElement)) continue;
      await userEvent.click(reading);
      await expect.poll(() => page.querySelector('.panel') !== null).toBe(true);
      const panel = page.querySelector('.panel')?.getBoundingClientRect();
      const covered = readings().filter((r) => panel && overlaps(panel, r.getBoundingClientRect())).map((r) => r.textContent);
      expect(covered, `${label} at ${width}`).toEqual([]);
      await userEvent.click(page.querySelector('.panel [aria-label="Close"]') as HTMLElement);
    }
  });
}

/** Day 152, in the dry season, with one day of food left: the next close runs short. */
function dryAndShort(): World {
  const world = createVillage('aurel');
  world.tick = tick(firstTickOfDay(gameDay(DRY_SEASON.firstDay + 2)));
  const extra = balance(world, HALL, 'food') - 5_000;
  world.ledger.push({ tick: tick(0), transactionId: 9_999 as TransactionId, causeId: 'test', commodity: 'food', quantity: extra as Milliunits, source: HALL, destination: 'external:waste' });
  const hall = world.accounts[HALL];
  if (!hall) throw new Error('no hall');
  world.accounts[HALL] = { ...hall, food: 5_000 as Milliunits };
  return world;
}

test('the first shortage in the dry season names the season, and its bell opens Food by keyboard', { timeout: 30_000 }, async () => {
  await browserPage.viewport(1440, 900);
  const page = await open(dryAndShort());
  await userEvent.click(named(page, /^Play at 1 times/) as HTMLElement);
  await expect.poll(() => page.querySelector('.caption')?.textContent ?? '', { timeout: 15_000 }).toContain('The village has gone without food. The dry season cut the farm harvest by');
  audit(page, 'shortage bell');
  named(page, /^Open Food$/)?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Food');
  named(page, /^Open the Job board$/)?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Job board');
});

test('a victory rings the bell once and names the win', { timeout: 30_000 }, async () => {
  await browserPage.viewport(1440, 900);
  const world = createVillage('aurel');
  knownFromStart(world, RESEARCH_IDS);
  for (const c of world.citizens.slice(0, 8)) record(world, 'graduation', [c.id]);
  world.victory = { ...world.victory, streaks: { prosperity: 0, stewardship: 0, learning: 359 } };
  const page = await open(world);
  const said = listen(page);
  await userEvent.click(named(page, /^Play at 1 times/) as HTMLElement);
  await expect.poll(() => page.querySelector('.caption')?.textContent ?? '', { timeout: 15_000 }).toContain('Learning is won, after 360 days held. Free play goes on.');
  await expect.poll(() => page.querySelector('.goals')?.textContent).toBe('Goals Free play');
  await new Promise((done) => { setTimeout(done, 3_000); });
  expect(said.filter((line) => line.includes('Learning is won')).length).toBe(1);
});
