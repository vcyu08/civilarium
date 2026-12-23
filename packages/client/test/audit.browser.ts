import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { createVillage, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { audit } from './audit.ts';

// Phase 6 Task 11 (decision 8): the audit's automated part for what Phase 6 added, with the real stylesheet. Contrast,
// target size, names and labels (audit.ts), reflow at 320 pixels (WCAG 1.4.10), and nothing fixed over the controls
// (2.4.11). The checklist is docs/Civilarium_Phase6_Accessibility.md.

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
  await browserPage.viewport(1280, 800);
});

async function mount(database: string, opening?: 'rival'): Promise<HTMLElement> {
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database, ...(opening ? { opening } : {}) }));
  return page;
}
const button = (page: HTMLElement, name: RegExp): HTMLElement => {
  const found = [...page.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
  if (!found) throw new Error(`no button ${String(name)}`);
  return found;
};
const day = (page: HTMLElement): number => Number(page.querySelector('.reading b')?.textContent);
const fits = (element: Element | null, where: string): void => {
  if (!element) throw new Error(`${where}: nothing to measure`);
  // A failure names what sticks out, outermost first, so the fix goes to the right place.
  const edge = element.getBoundingClientRect().right;
  const out = [...element.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > edge + 1 && !e.closest('.table-scroll > *'))
    .slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${e.className} (${Math.round(e.getBoundingClientRect().width)})`);
  expect(element.scrollWidth, `${where}: scrolls sideways: ${out.join(', ')}`).toBeLessThanOrEqual(element.clientWidth + 1);
};

test('the saves panel, its delete question, a comparison and a bookmark in the chronicle pass, wide and at 320 pixels', { timeout: 90_000 }, async () => {
  const page = await mount(`audit-${crypto.randomUUID()}`);
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  await userEvent.click(button(page, /^Play at 20 times speed$/));
  await expect.poll(() => day(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(33);
  await userEvent.click(button(page, /^Pause$/));
  // The Day button is found by its name, which changes with the day, so the day must have stopped first: on CI the
  // day moved on between finding the button and clicking it, and after the pause showed, the screen still caught up
  // with ticks the worker had already sent (Phase 9 Task 11). Wait until the day holds for half a second.
  await expect.poll(() => button(page, /^Pause$/).getAttribute('aria-pressed'), { timeout: 10_000 }).toBe('true');
  let last = -1;
  await expect.poll(async () => {
    const before = day(page);
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    const held = day(page) === before && before === last;
    last = day(page);
    return held;
  }, { timeout: 10_000 }).toBe(true);

  await userEvent.click(button(page, /^\s*Day/));
  await expect.poll(() => page.querySelectorAll('.saves .open').length, { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
  const name = page.querySelector<HTMLInputElement>('.panel input:not([type="file"])');
  if (!name) throw new Error('no name field');
  await userEvent.type(name, 'Audit');
  await userEvent.click(button(page, /^Bookmark$/));
  // The card comes from the worker once the bookmark is written; CI is slower than this Mac.
  await expect.poll(() => page.textContent, { timeout: 10_000 }).toContain('Seed aurel');
  audit(page, 'saves panel');

  await userEvent.click(page.querySelectorAll<HTMLElement>('.saves .delete')[0] as HTMLElement);
  await expect.poll(() => page.querySelector('.confirm') !== null).toBe(true);
  audit(page, 'delete question');
  await userEvent.click(button(page, /^Keep$/));

  const picks = [...page.querySelectorAll<HTMLElement>('.saves .pick')];
  await userEvent.click(picks[0] as HTMLElement);
  await userEvent.click(picks[1] as HTMLElement);
  await userEvent.click(button(page, /^Compare the two$/));
  await expect.poll(() => page.querySelector('.comparison table') !== null, { timeout: 20_000 }).toBe(true);
  audit(page, 'comparison');

  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  fits(page.querySelector('.panel'), 'saves panel at 320');
  audit(page, 'comparison at 320');
  await browserPage.viewport(1280, 800);

  await userEvent.click(button(page, /^Close/));
  await userEvent.click(button(page, /^Chronicle/));
  await expect.poll(() => page.textContent).toContain('Bookmarked Audit.');
  audit(page, 'chronicle with a bookmark');
});

test('the read-only banner passes, and fixed to nothing, it hides no control', { timeout: 30_000 }, async () => {
  const database = `audit-${crypto.randomUUID()}`;
  const shelf = new IndexedDbShelf(database);
  const world = createVillage('aurel');
  const snapshot = { ...world, rulesHash: 'earlier-rules' };
  await shelf.apply({ save: { slot: 0, save: { ...makeSave(world, 0), snapshot, contentHash: 'earlier-rules', rulesVersion: 'phase-5.9', checksum: stateHash(snapshot) } }, active: 0 });
  const page = await mount(database);
  await expect.poll(() => page.querySelector('.read-only') !== null, { timeout: 10_000 }).toBe(true);
  audit(page, 'read-only banner');
  const banner = page.querySelector('.read-only');
  expect(banner && getComputedStyle(banner).position).not.toBe('fixed');
});

// Phase 7 Task 11: the same audit for what Phase 7 added, wide and at 320 pixels.
test('the water panel, the Laboratory and the forecast form pass, wide and at 320 pixels', { timeout: 120_000 }, async () => {
  const page = await mount(`audit-${crypto.randomUUID()}`);
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  await userEvent.click(button(page, /^Play at 20 times speed$/));
  await expect.poll(() => day(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(62);
  await userEvent.click(button(page, /^Pause$/));

  const screens: [RegExp, string, () => Promise<void>][] = [
    [/^\s*Water/, 'water panel', async () => { await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Water'); }],
    [/^\s*Laboratory/, 'Laboratory', async () => { await expect.poll(() => page.querySelectorAll('.lab-series input').length).toBeGreaterThan(10); }],
    [/^\s*Day/, 'forecast form', async () => {
      await expect.poll(() => page.querySelector('.forecast-from') !== null, { timeout: 5_000 }).toBe(true);
      await userEvent.click(page.querySelector<HTMLElement>('.forecast-from') as HTMLElement);
      await expect.poll(() => page.querySelector('.forecast-form') !== null).toBe(true);
    }],
  ];
  for (const [reading, name, ready] of screens) {
    await userEvent.click(button(page, reading));
    await ready();
    audit(page, name);
    await browserPage.viewport(320, 640);
    await expect.poll(() => window.innerWidth).toBe(320);
    fits(page.querySelector('.panel'), `${name} at 320`);
    audit(page, `${name} at 320`);
    await browserPage.viewport(1280, 800);
    await userEvent.click(button(page, /^Close/));
  }
});

test('a paired forecast report passes, wide and at 320 pixels', { timeout: 30_000 }, async () => {
  const { ForecastView } = await import('../forecast-view.tsx');
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  const outcomes = [0, 1, 2].flatMap((index) => [0, 1].map((plan) => ({
    index, plan, food: 900 + plan * 50, water: 1000, timber: 600_000 + index, population: 22 + plan, knowledge: 983_000 + plan * 7_000_000, missedFood: plan === 0 ? 76_000 : 0, extinct: false,
  })));
  root = createRoot(page);
  root.render(createElement('section', { className: 'panel', 'aria-label': 'Details' }, createElement(ForecastView, {
    from: 'Before the drought, Day 330', progress: { done: 3, total: 3 },
    run: {
      jobId: 1, place: { branchId: 'main', slot: 100 }, forecastNumber: 1, seed: 'forecast:9327cc326913145d20e1331eb3f28ab38edac54d0ac0afa85876f64597136108:1',
      method: 'exact', rulesVersion: 'phase-6.1', plans: [{ name: 'hold-course', hash: 'a' }, { name: 'dock-first', hash: 'b' }],
      paths: 3, years: 25, until: 37_320 as never, done: 3, canceledTrials: 0, elapsedMs: 465_000, outcomes,
    },
    onStart: () => undefined, onCancel: () => undefined, onExport: () => undefined,
  })));
  await expect.poll(() => page.querySelectorAll('.forecast table').length).toBe(3);
  audit(page, 'forecast report');
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  fits(page.querySelector('.panel'), 'forecast report at 320');
  audit(page, 'forecast report at 320');
});

// Phase 8 Task 11: the same audit for what Phase 8 added, wide and at 320 pixels. First in the real App in a rival game:
// the water panel with its review section, the village upriver, and a vacant cell's zoning.
test('the water review, the village upriver and zoning pass in a rival game, wide and at 320 pixels', { timeout: 120_000 }, async () => {
  const page = await mount(`audit-${crypto.randomUUID()}`, 'rival');
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  const screens: [() => Promise<void>, string, () => Promise<void>][] = [
    [() => userEvent.click(button(page, /^\s*Water/)), 'water review', async () => { await expect.poll(() => page.querySelector('.water-review') !== null).toBe(true); }],
    [() => userEvent.click(button(page, /^\s*Upriver/)), 'village upriver', async () => { await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Village upriver'); }],
    [async () => {
      await userEvent.click(button(page, /^List of cells$/));
      await expect.poll(() => page.querySelector('[role="listbox"]') !== null).toBe(true);
      const vacant = [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => /grass/i.test(o.textContent));
      if (!vacant) throw new Error('no vacant grass in the list of cells');
      await userEvent.click(vacant);
    }, 'zoning', async () => { await expect.poll(() => page.querySelector('.zoning') !== null).toBe(true); }],
  ];
  for (const [open, name, ready] of screens) {
    await open();
    await ready();
    audit(page, name);
    await browserPage.viewport(320, 640);
    await expect.poll(() => window.innerWidth).toBe(320);
    fits(page.querySelector('.panel'), `${name} at 320`);
    audit(page, `${name} at 320`);
    await browserPage.viewport(1280, 800);
    await userEvent.click(button(page, /^Close/));
  }
});

// Then with what only years of play would bring: reviews and a search upriver, and a proposed house waiting.
test('the village upriver with its reviews, and a proposed house in the cell and the budget, pass, wide and at 320 pixels', { timeout: 60_000 }, async () => {
  const [{ RivalPanel }, { ZoneControl }, { BudgetPanel }, { NEUTRAL_GENES }] = await Promise.all([
    import('../rival-panel.tsx'), import('../zoning.tsx'), import('../budget-panel.tsx'), import('@civilarium/sim-core'),
  ]);
  const world = createVillage('aurel', { rival: true });
  const rival = world.rival;
  if (!rival) throw new Error('not a rival game');
  rival.reviews = Array.from({ length: 6 }, (_, i) => ({
    year: i + 1, mine: i % 2 === 0 ? 'conserve' as const : 'extract' as const, theirs: 'conserve' as const, scores: [i % 2 === 0 ? 3 : 6, i % 2 === 0 ? 3 : 1] as const, trust: { mine: 600, theirs: 500 - i * 20 },
  }));
  rival.searches = [{ year: 5, training: [], winner: NEUTRAL_GENES, heldOut: { winner: [{ score: 943, survival: 1000 }], incumbent: [{ score: 938, survival: 1000 }] }, adopted: false }];
  const cell = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id))?.id;
  if (cell === undefined) throw new Error('no vacant cell');
  world.development = { zoned: [cell], proposals: [{ id: 77 as never, tileId: cell, chance: 240, tick: world.tick }], lastDraws: [] };
  const screens: [string, ReturnType<typeof createElement>, string][] = [
    ['village upriver with reviews', createElement(RivalPanel, { world }), 'table'],
    ['a proposed house in its cell', createElement(ZoneControl, { world, tile: cell, onCommand: () => undefined }), '.zoning [role="group"]'],
    ['a proposed house in the budget', createElement(BudgetPanel, { world, onCommand: () => undefined }), 'section[aria-label="Waiting for your answer"]'],
  ];
  for (const [name, node, ready] of screens) {
    const page = document.createElement('div');
    page.id = 'app';
    document.body.append(page);
    root = createRoot(page);
    root.render(createElement('section', { className: 'panel', 'aria-label': 'Details' }, node));
    await expect.poll(() => page.querySelector(ready) !== null).toBe(true);
    audit(page, name);
    await browserPage.viewport(320, 640);
    await expect.poll(() => window.innerWidth).toBe(320);
    fits(page.querySelector('.panel'), `${name} at 320`);
    audit(page, `${name} at 320`);
    await browserPage.viewport(1280, 800);
    root.unmount();
    root = null;
    page.remove();
  }
});

// Phase 9 Task 1: the new-game screen, wide and at 320 pixels.
test('the new-game screen passes, wide and at 320 pixels', { timeout: 30_000 }, async () => {
  const { Shell } = await import('../start-screen.tsx');
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(Shell, { databaseFor: (name: string) => `audit-${crypto.randomUUID()}-${name}` }));
  await expect.poll(() => page.querySelectorAll('.game').length).toBe(3);
  audit(page, 'new-game screen');
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  fits(page.querySelector('.start'), 'new-game screen at 320');
  audit(page, 'new-game screen at 320');
  // Phase 9 Task 5: high contrast reaches the first screen too.
  document.documentElement.classList.add('contrast-high');
  try {
    audit(page, 'new-game screen in high contrast at 320', { highContrast: true });
  } finally {
    document.documentElement.classList.remove('contrast-high');
  }
});

test('the campaign panel, its founding question and an earlier chronicle pass, wide and at 320 pixels', { timeout: 60_000 }, async () => {
  const { Shell } = await import('../start-screen.tsx');
  const prefix = `audit-${crypto.randomUUID()}`;
  // Phase 9 Task 2: a first settlement that has won, so the founding question can be asked.
  const world = createVillage('aurel');
  world.victory = { ...world.victory, won: { victory: 'prosperity', day: 1 } };
  await new IndexedDbShelf(`${prefix}-civilarium-campaign`).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(Shell, { databaseFor: (name: string) => `${prefix}-${name}` }));
  const press = async (name: RegExp) => {
    await expect.poll(() => [...page.querySelectorAll('button')].some((b) => name.test(b.textContent)), { timeout: 10_000 }).toBe(true);
    await userEvent.click(button(page, name));
  };
  await press(/^A campaign/);
  await press(/Campaign\s*settlements/);
  await press(/^Found settlement 2…$/);
  await expect.poll(() => page.querySelector('[aria-label="Found settlement 2?"]') !== null).toBe(true);
  audit(page, 'campaign founding question');
  await press(/^Found settlement 2$/);
  await press(/Campaign\s*settlements/);
  await press(/^Read the chronicle of settlement 1$/);
  await expect.poll(() => page.querySelector('[aria-label="Chronicle of settlement 1"]') !== null, { timeout: 10_000 }).toBe(true);
  audit(page, 'earlier chronicle');
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  fits(page.querySelector('.panel'), 'earlier chronicle at 320');
  audit(page, 'earlier chronicle at 320');
  await press(/^Back to the campaign$/);
  fits(page.querySelector('.panel'), 'campaign panel at 320');
  audit(page, 'campaign panel at 320');
});

test('the sound settings and a bell caption pass, wide and at 320 pixels', { timeout: 60_000 }, async () => {
  // Phase 9 Task 4: the end of day 330, so pressing Play brings the dry-season bell and its caption.
  const world = createVillage('aurel');
  runUntil(world, [], tick(firstTickOfDay(gameDay(331)) - 1), citizenRules);
  const database = `audit-${crypto.randomUUID()}`;
  await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = await mount(database);
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  await userEvent.click(button(page, /Settings\s*sound/));
  await userEvent.click(button(page, /^Play at 20 times speed$/));
  await expect.poll(() => page.querySelector('.caption') !== null, { timeout: 15_000 }).toBe(true);
  await userEvent.click(button(page, /^Pause$/));
  audit(page, 'sound settings and caption');
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  fits(page.querySelector('.panel'), 'sound settings at 320');
  fits(page.querySelector('.caption'), 'caption at 320');
  audit(page, 'sound settings and caption at 320');
});
