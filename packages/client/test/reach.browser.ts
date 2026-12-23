import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { createVillage } from '@civilarium/sim-core';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { audit, nameOf } from './audit.ts';

// Phase 9 Task 6: the gaps the Phase 6 audit left open (docs/Civilarium_Phase6_Accessibility.md, "What is open"):
// - 1.4.4 Resize text: the page at 200% zoom (a 1280 × 800 window shows 640 × 400 CSS pixels), and the text alone at
//   200% (the root font size doubled, as a browser's text-only zoom does);
// - 1.4.10 Reflow: every panel, the earlier ones included, at 320 pixels;
// - 1.4.12 Text spacing: the criterion's own spacing, wide and at 320 pixels;
// - 2.4.11 Focus not obscured: on a narrow screen, the bottom sheet never covers a focused control.
// In each, every panel passes the audit, nothing scrolls sideways, and no text or control is cut off where it cannot
// be scrolled to.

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
  document.documentElement.style.fontSize = '';
  document.getElementById('spacing')?.remove();
  await browserPage.viewport(1280, 800);
});

/** WCAG 1.4.12's test spacing: line height 1.5, paragraphs 2 em apart, letters 0.12 em, words 0.16 em. */
const SPACING = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';

interface Condition { readonly name: string; readonly width: number; readonly height: number; readonly text?: string; readonly spacing?: boolean }
const CONDITIONS: readonly Condition[] = [
  { name: 'at 320 pixels', width: 320, height: 640 },
  { name: 'at 200% zoom', width: 640, height: 400 },
  { name: 'with text at 200%', width: 1280, height: 800, text: '200%' },
  { name: 'with text spacing', width: 1280, height: 800, spacing: true },
  { name: 'with text spacing at 320 pixels', width: 320, height: 640, spacing: true },
];
async function apply(condition: Condition | null): Promise<void> {
  const { width = 1280, height = 800 } = condition ?? {};
  document.documentElement.style.fontSize = condition?.text ?? '';
  document.getElementById('spacing')?.remove();
  if (condition?.spacing) {
    const style = document.createElement('style');
    style.id = 'spacing';
    style.textContent = SPACING;
    document.head.append(style);
  }
  await browserPage.viewport(width, height);
  await expect.poll(() => [window.innerWidth, window.innerHeight]).toEqual([width, height]);
  await new Promise((done) => { requestAnimationFrame(() => { requestAnimationFrame(done); }); });
}

const speaks = (element: Element): boolean =>
  [...element.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) || element.matches('button, input, [role="option"]');
const scrolls = (overflow: string): boolean => overflow === 'auto' || overflow === 'scroll';

/**
 * Text and controls that are cut off: outside an ancestor that clips them, or outside the window, on an axis where no
 * ancestor between them scrolls. Where one does, that box must itself be reachable, so the check goes on with its box.
 */
export function cutOff(page: HTMLElement): string[] {
  const out: string[] = [];
  for (const element of page.querySelectorAll('*')) {
    if (!speaks(element) || element.closest('.spoken')) continue;
    const own = element.getBoundingClientRect();
    if (own.width === 0 && own.height === 0) continue;
    let [x, y] = [own, own];
    let bad = '';
    for (let a = element.parentElement; a && !bad; a = a.parentElement) {
      const style = getComputedStyle(a);
      const box = a.getBoundingClientRect();
      // A box that scrolls makes what is inside reachable, so from there on it is the box that must be.
      if (scrolls(style.overflowX)) x = box;
      else if (style.overflowX !== 'visible' && (x.left < box.left - 1 || x.right > box.right + 1)) bad = 'x';
      if (scrolls(style.overflowY)) y = box;
      else if (!bad && style.overflowY !== 'visible' && (y.top < box.top - 1 || y.bottom > box.bottom + 1)) bad = 'y';
    }
    if (!bad && (x.left < -1 || x.right > window.innerWidth + 1)) bad = 'x, window';
    if (!bad && (y.top < -1 || y.bottom > window.innerHeight + 1)) bad = 'y, window';
    if (bad) out.push(`${element.tagName.toLowerCase()}.${element.className} "${nameOf(element).slice(0, 30)}" (${bad})`);
  }
  return out.slice(0, 6);
}

const fits = (element: Element | null, where: string): void => {
  if (!element) throw new Error(`${where}: nothing to measure`);
  const edge = element.getBoundingClientRect().right;
  const out = [...element.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > edge + 1 && !e.closest('.table-scroll > *'))
    .slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${e.className} (${Math.round(e.getBoundingClientRect().width)})`);
  expect(element.scrollWidth, `${where}: scrolls sideways: ${out.join(', ')}`).toBeLessThanOrEqual(element.clientWidth + 1);
};

/** Every check, in every condition, then back to a plain wide window. */
async function check(page: HTMLElement, name: string, box = '.panel'): Promise<void> {
  audit(page, `${name}, wide`);
  for (const condition of CONDITIONS) {
    await apply(condition);
    const where = `${name} ${condition.name}`;
    fits(page.querySelector(box), where);
    expect(cutOff(page), `${where}: cut off`).toEqual([]);
    audit(page, where);
  }
  await apply(null);
}

const button = (page: HTMLElement, name: RegExp): HTMLElement => {
  const found = [...page.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
  if (!found) throw new Error(`no button ${String(name)}`);
  return found;
};
async function mount(database: string, opening?: 'rival'): Promise<HTMLElement> {
  await apply(null);
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database, ...(opening ? { opening } : {}) }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  return page;
}
const heading = (page: HTMLElement): string => page.querySelector('.panel h2')?.textContent ?? '';

test('the strip, the tray and the map\'s buttons are never cut off', { timeout: 60_000 }, async () => {
  const page = await mount(`reach-${crypto.randomUUID()}`);
  await check(page, 'the game with no panel', 'main');
  // A narrow screen shows day, food and water; More shows every other reading, and they wrap.
  await apply(CONDITIONS[0] ?? null);
  expect(page.querySelector<HTMLElement>('.extra')?.offsetHeight, 'Jobs hidden at 320').toBe(0);
  await userEvent.click(button(page, /^More/));
  await expect.poll(() => page.querySelector<HTMLElement>('.extra')?.offsetHeight ?? 0).toBeGreaterThan(0);
  await check(page, 'the game with every reading', 'main');
});

test('every panel from the strip passes, zoomed, spaced and at 320 pixels', { timeout: 240_000 }, async () => {
  const page = await mount(`reach-${crypto.randomUUID()}`);
  const panels: [RegExp, string][] = [
    [/^\s*Day/, 'saves'], [/^\s*Food/, 'food'], [/^\s*Water/, 'water'], [/^\s*Jobs/, 'jobs'], [/^\s*Research/, 'research'],
    [/^\s*Treasury/, 'budget'], [/^\s*Chronicle/, 'chronicle'], [/^\s*Laboratory/, 'Laboratory'], [/^\s*Settings/, 'settings'],
  ];
  for (const [opener, name] of panels) {
    await userEvent.click(button(page, opener));
    await expect.poll(() => heading(page), { timeout: 5_000 }).not.toBe('');
    await check(page, `the ${name} panel`);
    await userEvent.click(button(page, /^Close$/));
  }
});

test('a building, a citizen, the place panel and the list of cells pass, zoomed, spaced and at 320 pixels', { timeout: 180_000 }, async () => {
  const page = await mount(`reach-${crypto.randomUUID()}`);
  await userEvent.click(button(page, /^List of cells$/));
  await expect.poll(() => page.querySelector('[role="listbox"]') !== null).toBe(true);
  await check(page, 'the list of cells');
  const hall = [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => /hall/i.test(o.textContent));
  if (!hall) throw new Error('no hall in the list of cells');
  await userEvent.click(hall);
  await expect.poll(() => page.querySelector('.people') !== null).toBe(true);
  await check(page, 'the hall');
  // The people here are a way to their cards, so a narrow screen keeps them (WCAG 1.4.10: no loss of function).
  await apply(CONDITIONS[0] ?? null);
  expect(page.querySelector('.panel .people')?.getBoundingClientRect().height, 'people at the hall at 320').toBeGreaterThan(0);
  await apply(null);
  await userEvent.click(page.querySelector<HTMLElement>('.panel .people button') as HTMLElement);
  await expect.poll(() => page.querySelector('.citizen') !== null).toBe(true);
  await check(page, 'a citizen');
  await userEvent.click(button(page, /^Close$/));
  const tray = page.querySelector<HTMLElement>('.tray li button');
  if (!tray) throw new Error('no tray button');
  await userEvent.click(tray);
  await expect.poll(() => heading(page)).not.toBe('');
  await check(page, 'the place panel');
});

test('the village upriver and zoning pass in a rival game, zoomed, spaced and at 320 pixels', { timeout: 120_000 }, async () => {
  const page = await mount(`reach-${crypto.randomUUID()}`, 'rival');
  await userEvent.click(button(page, /^\s*Upriver/));
  await expect.poll(() => heading(page)).toBe('Village upriver');
  await check(page, 'the village upriver');
  await userEvent.click(button(page, /^List of cells$/));
  await expect.poll(() => page.querySelector('[role="listbox"]') !== null).toBe(true);
  const vacant = [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => /grass/i.test(o.textContent));
  if (!vacant) throw new Error('no vacant grass in the list of cells');
  await userEvent.click(vacant);
  await expect.poll(() => page.querySelector('.zoning') !== null).toBe(true);
  await check(page, 'zoning');
});

test('the campaign panel passes, zoomed, spaced and at 320 pixels', { timeout: 60_000 }, async () => {
  await apply(null);
  const { Shell } = await import('../start-screen.tsx');
  const prefix = `reach-${crypto.randomUUID()}`;
  const world = createVillage('aurel');
  world.victory = { ...world.victory, won: { victory: 'prosperity', day: 1 } };
  await new IndexedDbShelf(`${prefix}-civilarium-campaign`).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(Shell, { databaseFor: (name: string) => `${prefix}-${name}` }));
  await expect.poll(() => page.querySelectorAll('.game').length).toBe(3);
  await check(page, 'the new-game screen', '.start');
  await userEvent.click(button(page, /^A campaign/));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  await userEvent.click(button(page, /Campaign\s*settlements/));
  await userEvent.click(button(page, /^Found settlement 2…$/));
  await expect.poll(() => page.querySelector('[aria-label="Found settlement 2?"]') !== null).toBe(true);
  await check(page, 'the campaign panel with its founding question');
});

test('on a narrow screen the bottom sheet never covers a focused control', { timeout: 60_000 }, async () => {
  const page = await mount(`reach-${crypto.randomUUID()}`);
  for (const condition of [CONDITIONS[0], CONDITIONS[1]]) {
    await userEvent.click(button(page, /^\s*Research/));
    await expect.poll(() => heading(page)).not.toBe('');
    if (!condition) throw new Error('no condition');
    await apply(condition);
    // WCAG 2.4.11: Tab through everything; each control, once focused and scrolled to, shows at least its middle.
    const seen = new Set<Element>();
    for (let i = 0; i < 60; i += 1) {
      await userEvent.keyboard('{Tab}');
      const focused = document.activeElement;
      if (!focused || focused === document.body || seen.has(focused)) break;
      seen.add(focused);
      // WebKit on CI scrolled the focused control into view a frame or more after Tab (Phase 9 Task 11), so this waits
      // for it; a control the sheet covers is still covered when the wait ends.
      // The poll gives '' once the control shows its middle, or else what covers it.
      await expect.poll(() => {
        const box = focused.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return top !== null && (focused === top || focused.contains(top)) ? ''
          : `${condition.name}: ${nameOf(focused)} is covered by ${top?.tagName.toLowerCase()}.${top?.className} at ${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}×${Math.round(box.height)}`;
      }).toBe('');
    }
    expect(seen.size, `${condition.name}: controls reached`).toBeGreaterThan(10);
    expect([...seen].some((e) => e.closest('.tray')), `${condition.name}: the tray is reached`).toBe(true);
    await apply(null);
    await userEvent.click(button(page, /^Close$/));
  }
});
