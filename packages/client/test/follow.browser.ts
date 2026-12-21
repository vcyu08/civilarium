import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { tick } from '@civilarium/contracts';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { elarasIsland } from './story.ts';

// Phase 2 Task 11: a pinned Elara can be followed from the farm to the school, by pointer and by keyboard.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

/** Opens the app on Elara's island late on day 30, just before the month close where she leaves the farm. */
async function open(): Promise<HTMLElement> {
  const { world } = elarasIsland(30);
  world.tick = tick(world.tick + 2);
  const database = `follow-${crypto.randomUUID()}`;
  await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  return page;
}

const buttonNamed = (page: HTMLElement, name: RegExp): HTMLElement => {
  const found = [...page.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
  if (!found) throw new Error(`no button ${String(name)}`);
  return found;
};
const panel = (page: HTMLElement): string => page.querySelector('.panel')?.textContent ?? '';
const day = (page: HTMLElement): number => Number(page.querySelector('.reading b')?.textContent);

test('by pointer: pin Elara at the farm, play past the month close, and Find shows her at the school', { timeout: 60_000 }, async () => {
  const page = await open();
  await userEvent.click(buttonNamed(page, /^List of cells$/));
  const farm = [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => /: Farm$/.test(o.textContent));
  if (!farm) throw new Error('no farm in the list');
  await userEvent.click(farm);
  await userEvent.click(buttonNamed(page, /^Elara$/));
  expect(panel(page)).toContain('Works at the farm');
  await userEvent.click(buttonNamed(page, /^Pin$/));
  expect(page.querySelector('.pin')?.textContent).toContain('Pinned: Elara');
  await userEvent.click(buttonNamed(page, /^Play at 1 times speed$/));
  await expect.poll(() => day(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(31);
  await userEvent.click(buttonNamed(page, /^Pause$/));
  await userEvent.click(buttonNamed(page, /^Close$/));
  await userEvent.click(buttonNamed(page, /^Find Elara$/));
  expect(panel(page)).toContain('Studying teaching at the school');
  expect(panel(page)).toContain('Left the farm to study at the school, for more to learn and more creative work');
});

async function tabTo(name: RegExp): Promise<void> {
  const label = (e: Element | null) => e?.getAttribute('aria-label') ?? e?.textContent ?? '';
  for (let i = 0; i < 80; i += 1) {
    if (document.activeElement !== document.body && name.test(label(document.activeElement))) return;
    await userEvent.keyboard('{Tab}');
  }
  throw new Error(`Tab never reached ${String(name)}`);
}

test('by keyboard: the same, with Tab, the arrow keys, Enter and Space', { timeout: 60_000 }, async () => {
  const page = await open();
  await tabTo(/^List of cells$/);
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => document.activeElement?.role).toBe('listbox');
  for (let i = 0; i < 91 && !/: Farm$/.test(page.querySelector('[aria-selected="true"]')?.textContent ?? ''); i += 1) {
    await userEvent.keyboard('{ArrowDown}');
  }
  await userEvent.keyboard('{Enter}');
  await tabTo(/^Elara$/);
  await userEvent.keyboard('{Enter}');
  await tabTo(/^Pin$/);
  await userEvent.keyboard('{Enter}');
  expect(page.querySelector('.pin')?.textContent).toContain('Pinned: Elara');
  // Space plays at the last speed, 1×, and pauses again.
  await userEvent.keyboard(' ');
  await expect.poll(() => day(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(31);
  await userEvent.keyboard(' ');
  await tabTo(/^Find Elara$/);
  await userEvent.keyboard('{Enter}');
  expect(panel(page)).toContain('Studying teaching at the school');
});
