import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { rulesVersion } from '@civilarium/sim-core';
import { App } from '../app.tsx';

// Phase 6 exit run: the GDD's "Compare two futures", steps 1 to 4, through the real interface and worker, with the
// keyboard alone. The headless script (tools/headless/compare-futures.ts) checks the numbers; this checks the hands.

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
  root.render(createElement(App, { database: `futures-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
});
afterEach(() => { root.unmount(); page.remove(); styles.remove(); });

const press = (keys: string) => userEvent.keyboard(keys);
const nameOf = (element: Element | null): string =>
  element instanceof HTMLInputElement ? element.labels?.[0]?.textContent ?? '' : element?.getAttribute('aria-label') ?? element?.textContent ?? '';
const panel = (): string => page.querySelector('.panel')?.textContent ?? '';
const day = (): number => Number(page.querySelector('.reading b')?.textContent);
const paused = (): boolean => page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed') === 'true';
const list = (): HTMLElement => {
  const found = page.querySelector<HTMLElement>('[role="listbox"]');
  if (!found) throw new Error('the list of cells is not open');
  return found;
};
async function tabTo(name: RegExp): Promise<void> {
  for (let i = 0; i < 120; i += 1) {
    if (document.activeElement !== document.body && name.test(nameOf(document.activeElement))) return;
    await press('{Tab}');
  }
  throw new Error(`Tab never reached ${String(name)}`);
}
async function arrowTo(name: RegExp): Promise<void> {
  for (const key of ['{ArrowDown}', '{ArrowUp}']) {
    for (let i = 0; i < 91; i += 1) {
      if (name.test(list().querySelector('[aria-selected="true"]')?.textContent ?? '')) return;
      await press(key);
    }
  }
  throw new Error(`the arrow keys never reached ${String(name)}`);
}
/**
 * Plays at 20x until 40 days short of `until`, then at 5x until the day shown reaches it, then pauses with Space. At
 * 20x a slow CI machine let the pause land 10 days late (Phase 9 Task 11); at 5x it lands within a day or two. The game
 * pauses itself at the first shortage (by design), so play is pressed again whenever it has stopped short.
 */
const SLOW_DAYS = 40;
async function playTo(until: number): Promise<void> {
  for (let tries = 0; tries < 8 && day() < until; tries += 1) {
    const fast = until - day() > SLOW_DAYS;
    // From 20x, 5x is one Shift+Tab back. Tabbing forward round the whole page took seconds on CI, at 20x.
    if (!fast && /^Play at 20 times/.test(nameOf(document.activeElement))) await press('{Shift>}{Tab}{/Shift}');
    await tabTo(fast ? /^Play at 20 times/ : /^Play at 5 times/);
    await press('{Enter}');
    await expect.poll(() => day() >= (fast ? until - SLOW_DAYS : until) || paused(), { timeout: 40_000 }).toBe(true);
  }
  expect(day()).toBeGreaterThanOrEqual(until);
  if (!paused()) await press(' ');
  await expect.poll(paused).toBe(true);
}
/** Focuses a control and presses Enter on it: the keyboard's own way to use a button found by name. */
async function enter(selector: string): Promise<void> {
  const target = page.querySelector<HTMLElement>(selector);
  if (!target) throw new Error(`nothing at ${selector}`);
  target.focus();
  await press('{Enter}');
}

test('Compare two futures, steps 1 to 4, by keyboard in the real game', { timeout: 180_000 }, async () => {
  // Before the bookmark: paths from the well to the south coast, which both futures share.
  await tabTo(/^\s*Path/);
  await press('{Enter}');
  await arrowTo(/Well$/);
  await press('{Enter}');
  for (let edge = 0; edge < 4; edge += 1) {
    await arrowTo(/^South-east/);
    await press('{Enter}');
    await expect.poll(panel).toContain('Press Enter to build');
    await press('{Enter}');
    await expect.poll(panel).toContain('Now choose a cell next to it');
  }
  await press('{Escape}');

  // Step 1: pause on day 330 and name the save Before the drought. Its card shows the four facts.
  await playTo(330);
  await tabTo(/^\s*Day/);
  await press('{Enter}');
  await tabTo(/^Name/);
  await press('Before the drought');
  await press('{Enter}');
  // The bookmark's card: seed, rule version, stocks and household count. A pause can land mid-day ("Day 330, 12:00").
  await expect.poll(() => page.querySelector('.saves .card')?.textContent, { timeout: 20_000 }).toMatch(new RegExp(`^Seed aurel, rules ${rulesVersion.replaceAll('.', '\\.')} · [0-9a-f]{8}Stores: [\\d.]+ food, .* stoneFish [\\d.]+, forest [\\d.]+\\d+ households?$`));
  expect(page.querySelector('.saves .open')?.textContent).toMatch(/^Before the drought, Day \d+(, \d\d:00)?$/);
  const marked = Number(/Before the drought, Day (\d+)/.exec(panel())?.[1]);
  await press('{Escape}');

  // Step 2: Branch A, a single farm and no new construction, until day 450 has closed.
  await playTo(451);

  // Step 3: return to the bookmark and fund a dock. The first command there forks Branch B.
  await tabTo(/^\s*Day/);
  await press('{Enter}');
  // The list comes from the worker; Tab can only reach it once it is there.
  await expect.poll(() => [...page.querySelectorAll('.saves .open')].some((b) => b.textContent.startsWith('Before the drought, Day')), { timeout: 10_000 }).toBe(true);
  await tabTo(/^Before the drought, Day/);
  await press('{Enter}');
  await expect.poll(day, { timeout: 10_000 }).toBe(marked);
  await tabTo(/^\s*Dock/);
  await press('{Enter}');
  await arrowTo(/^Row 11, cell 6/);
  await press('{Enter}');
  await expect.poll(panel).toContain('food a day');
  await press('{Enter}');
  await expect.poll(panel).toContain('Planned dock');
  await press('{Escape}');
  await playTo(451);

  // Step 4: align both at the last day both reached, with the deltas and the changed setting.
  await tabTo(/^\s*Day/);
  await press('{Enter}');
  // The saves list comes from the worker after both branches' saves are written; CI is slower than this Mac.
  await expect.poll(panel, { timeout: 20_000 }).toContain(`Branch 2, from Day ${marked}`);
  const branches = [...page.querySelectorAll('.save-tree > li')];
  expect(branches.length).toBeGreaterThan(0);
  await enter('.save-tree > li > .saves > li:first-child .pick');
  await enter('.save-tree .save-tree > li > .saves > li:first-child .pick');
  await tabTo(/^Compare the two$/);
  await press('{Enter}');
  await expect.poll(() => page.querySelector('.comparison h2')?.textContent, { timeout: 30_000 }).toMatch(/^First line against Branch 2, aligned at Day 45[0-9]$/);
  expect(Number(/Day (\d+)$/.exec(page.querySelector('.comparison h2')?.textContent ?? '')?.[1])).toBeGreaterThanOrEqual(450);
  const rows = [...page.querySelectorAll('.comparison tbody th')].map((th) => th.textContent);
  expect(rows).toEqual(['Food coverage', 'Water coverage', 'Timber', 'Population', 'Knowledge']);
  expect(page.querySelector('.comparison ul')?.textContent).toMatch(new RegExp(`^Branch 2, Day ${marked}(, \\d\\d:00)?: ordered a dock$`));
});
