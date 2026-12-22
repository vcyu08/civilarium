import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { App } from '../app.tsx';
import { contrastOf } from './audit.ts';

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
  root.render(createElement(App, { database: `keys-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
});
afterEach(() => { root.unmount(); page.remove(); styles.remove(); });

const press = (keys: string) => userEvent.keyboard(keys);
const nameOf = (element: Element | null): string => element?.getAttribute('aria-label') ?? element?.textContent ?? '';
const panel = (): string => page.querySelector('.panel')?.textContent ?? '';
const list = (): HTMLElement => {
  const found = page.querySelector<HTMLElement>('[role="listbox"]');
  if (!found) throw new Error('the list of cells is not open');
  return found;
};
const paused = (): boolean => page.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed') === 'true';

async function tabTo(name: RegExp): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    if (document.activeElement !== document.body && name.test(nameOf(document.activeElement))) return;
    await press('{Tab}');
  }
  throw new Error(`Tab never reached ${String(name)}`);
}
/** Walks the list with the arrow keys alone. */
async function arrowTo(name: RegExp): Promise<void> {
  expect(document.activeElement).toBe(list());
  for (const key of ['{ArrowDown}', '{ArrowUp}']) {
    for (let i = 0; i < 91; i += 1) {
      if (name.test(list().querySelector('[aria-selected="true"]')?.textContent ?? '')) return;
      await press(key);
    }
  }
  throw new Error(`the arrow keys never reached ${String(name)}`);
}

test('the dock is placed and built with the keyboard alone', { timeout: 60_000 }, async () => {
  await tabTo(/^\s*Path/);
  await press('{Enter}');
  await expect.poll(() => document.activeElement?.role).toBe('listbox');
  await arrowTo(/Well$/);
  await press('{Enter}');
  // From the well to the south coast. Each edge is chosen with one Enter and built with another.
  for (let edge = 0; edge < 4; edge += 1) {
    await arrowTo(/^South-east/);
    await press('{Enter}');
    await expect.poll(panel).toContain('Press Enter to build');
    await press('{Enter}');
    await expect.poll(panel).toContain('Now choose a cell next to it');
  }
  await press('{Escape}');
  expect(page.querySelector('.panel')).toBeNull();
  expect(nameOf(document.activeElement)).toMatch(/^\s*Path/);

  await tabTo(/^Play at 20/);
  await press('{Enter}');
  await expect.poll(() => Number(page.querySelector('.reading b')?.textContent), { timeout: 10_000 }).toBeGreaterThanOrEqual(6);
  await press(' ');
  await expect.poll(paused).toBe(true);

  await tabTo(/^\s*Dock/);
  await press('{Enter}');
  await expect.poll(() => document.activeElement?.role).toBe('listbox');
  await arrowTo(/^Row 11, cell 6/);
  await press('{Enter}');
  await expect.poll(panel).toContain('food a day');
  await press('{Enter}');
  await expect.poll(panel).toContain('Planned dock');
  await press(' ');
  await expect.poll(paused).toBe(false);
  await expect.poll(panel, { timeout: 10_000 }).toMatch(/^Dock3 of 3 workers/);
  await expect.poll(() => page.querySelector('[role="status"]')?.textContent).toContain('Dock finished');
});

test('Space pauses and resumes at the same speed, even with a button focused', async () => {
  await tabTo(/^Play at 5/);
  await press('{Enter}');
  await press(' ');
  expect(paused()).toBe(true);
  await press(' ');
  await expect.poll(() => page.querySelector('[aria-label^="Play at 5"]')?.getAttribute('aria-pressed')).toBe('true');
});

test('Escape closes the food panel and returns to the button that opened it', async () => {
  await tabTo(/^\s*Food/);
  await press('{Enter}');
  expect(panel()).toContain('In store');
  await tabTo(/^Close$/);
  await press('{Escape}');
  expect(page.querySelector('.panel')).toBeNull();
  expect(nameOf(document.activeElement)).toMatch(/^\s*Food/);
});

test('the list inspects cells too', async () => {
  await tabTo(/^List of cells/);
  await press('{Enter}');
  await expect.poll(() => document.activeElement?.role).toBe('listbox');
  await arrowTo(/Farm$/);
  await press('{Enter}');
  await expect.poll(panel).toContain('4 of 4 workers');
});

test('no key is lost when arrow keys come faster than the browser gets to other work', async () => {
  await tabTo(/^List of cells/);
  await press('{Enter}');
  await expect.poll(() => document.activeElement?.role).toBe('listbox');
  const chosen = () => list().querySelector('[aria-selected="true"]');
  await press('{Home}');
  const cells = [...list().querySelectorAll('[role="option"]')];
  for (let i = 0; i < 80; i += 1) {
    list().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    // Lets React finish this key, but gives no turn to anything it has put off.
    await Promise.resolve();
  }
  await expect.poll(() => cells.findIndex((c) => c === chosen())).toBe(80);
});

// 60 s: on a slow CI machine 15 s ran out mid-loop, and the loop's leftover key presses then reached the next test.
test('all text reaches 7:1 and every control is at least 44 pixels, in every panel', { timeout: 60_000 }, async () => {
  const check = (where: string): void => {
    for (const element of page.querySelectorAll('*')) {
      const speaks = [...element.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      // Controls that cannot be used are exempt from contrast targets.
      if (speaks && !element.closest('button:disabled')) {
        expect(contrastOf(element), `${where}: ${element.textContent}`).toBeGreaterThanOrEqual(7);
      }
    }
    for (const control of page.querySelectorAll('button, [role="option"]')) {
      // A control not drawn at all, such as a reading behind More on a narrow screen, is no target (Phase 9 Task 6).
      if (control.getClientRects().length === 0) continue;
      const { width, height } = control.getBoundingClientRect();
      expect(Math.min(width, height), `${where}: ${nameOf(control)}`).toBeGreaterThanOrEqual(44);
    }
  };
  check('start');
  for (const name of [/^\s*Day/, /^\s*Food/, /^\s*Farm/, /^List of cells/]) {
    await tabTo(name);
    await press('{Enter}');
    await expect.poll(panel).not.toBe('');
    check(String(name));
    await press('{Escape}');
  }
});

test('the opening decision\'s research and its cost, and the reserve, with the keyboard alone (GDD section 01)', { timeout: 60_000 }, async () => {
  // The test window is 414 pixels wide, a phone's: past day, food and water, the readings are behind More (Phase 9 Task 6).
  await tabTo(/^\s*More/);
  await press('{Enter}');
  await tabTo(/^\s*Research/);
  await press('{Enter}');
  await expect.poll(panel).toContain('The village makes 0.25 knowledge a day');
  // Writing waits for Tools: 12 + 25 = 37 knowledge, 148 days at the hall's 0.25. Pottery and its granary: 60 days.
  const item = (name: string): string =>
    [...page.querySelectorAll('.projects li')].find((li) => li.querySelector('b')?.textContent === name)?.textContent ?? '';
  expect(item('Writing')).toBe('Writing, 25 knowledge. The school.Needs Tools first. 37 knowledge in all, about 148 days at 0.25 a day.');
  expect(item('Pottery')).toBe('Pottery, 15 knowledge. The granary.15 knowledge in all, about 60 days at 0.25 a day. Study');
  await tabTo(/^Study Tools$/);
  await press('{Enter}');
  await expect.poll(panel).toContain('Studying Tools: 0 of 12.');
  await expect.poll(() => page.querySelector('.strip')?.textContent ?? '').toContain('Tools 0%');

  await tabTo(/^\s*Treasury/);
  await press('{Enter}');
  await expect.poll(panel).toContain('Prices, wages and the treasury arrive with Currency.');
  // Phase 4 Task 1: G with food coverage and mobility beside it.
  expect(panel()).toContain('Wealth held unevenly (Gini)');
  expect(panel()).toContain('Food coverage, last 30 days');
  expect(panel()).toContain('Class moves this year');
  // Phase 4 Task 3: immigration can be closed before Currency; grants and the fee wait for it.
  expect(panel()).toContain('Open: a household arrives at a month close');
  expect(panel()).not.toContain('Tuition grants');
  // Phase 5 Task 3: the forest floor acts from the start, naming where camps stop; permits wait for Forestry.
  expect(panel()).toContain('The share of the forest kept from felling: camps stop at 100 of 500.');
  expect(panel()).not.toContain('later version');
  expect(panel()).not.toContain('Extraction permits');
  await tabTo(/^30 days$/);
  await press('{Enter}');
  await expect.poll(panel).toContain('Food reserve (from tomorrow)');
});

// Phase 6 exit run: typing a bookmark's name must not pause or play the game, and keeps its spaces.
test('Space and Enter belong to a text field while it has the focus', { timeout: 30_000 }, async () => {
  await tabTo(/^\s*Day/);
  await press('{Enter}');
  await expect.poll(panel).toContain('Bookmark this moment');
  const field = page.querySelector<HTMLInputElement>('.panel input:not([type="file"])');
  if (!field) throw new Error('no name field');
  field.focus();
  const before = paused();
  await press('Before the drought');
  expect(field.value).toBe('Before the drought');
  expect(paused()).toBe(before);
  await press('{Enter}');
  await expect.poll(panel, { timeout: 5_000 }).toContain('Before the drought, Day');
  expect(paused()).toBe(before);
});
