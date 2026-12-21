import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { withDock } from './dock.ts';

// Phase 2 Task 13: an unstaffed dock explains itself in the board and on the map.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

test('the dock\'s panel gives its reason and opens the board, which outlines it and offers fewer places', { timeout: 60_000 }, async () => {
  const { world } = withDock();
  const database = `board-${crypto.randomUUID()}`;
  await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  const button = (name: RegExp): HTMLElement => {
    const found = [...page.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
    if (!found) throw new Error(`no button ${String(name)}`);
    return found;
  };
  expect(button(/^Jobs/).textContent).toContain('3 open');
  await userEvent.click(button(/^List of cells$/));
  const dock = [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => /: Dock, on the coast$/.test(o.textContent));
  if (!dock) throw new Error('no dock in the list');
  await userEvent.click(dock);
  const panel = (): string => page.querySelector('.panel')?.textContent ?? '';
  expect(panel()).toContain("No path leads here from anyone's house. Build one.");
  await userEvent.click(button(/^Open the job board$/));
  expect(panel()).toContain('Job board');
  expect(panel()).toMatch(/Dock, Row \d+, cell \d+/);
  await userEvent.click(button(/^Offer one fewer$/));
  await expect.poll(() => panel(), { timeout: 5_000 }).toContain('2 places open');
});
