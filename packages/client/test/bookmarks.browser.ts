import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SavesPanel } from '../saves-panel.tsx';

// Phase 6 Task 2: the player names the moment, and the bookmark shows the GDD's four facts.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

test('naming the moment sends the name, and a bookmark lists its card', async () => {
  const named: string[] = [];
  const opened: unknown[] = [];
  const card = {
    name: 'Before the drought', tick: 1320 as never, seed: 'aurel', rules: 'phase-6.1',
    stocks: { food: 680_000, water: 412_500, wood: 31_000, stone: 12_000, fish: 800_000, forest: 400_000 }, households: 9,
  };
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(SavesPanel, {
    lineage: { branches: [], current: 'main' }, onDelete: () => undefined, picked: [], onPick: () => undefined, onCompare: () => undefined, onExport: () => undefined, onForecast: () => undefined, onImport: () => undefined,
    onOpen: (...args: unknown[]) => { opened.push(args); }, onBookmark: (name: string) => { named.push(name); },
    entries: [{ branchId: 'main', slot: 100, tick: 1320 as never, name: 'Before the drought', card, problem: null, otherRules: null }],
  }));
  await expect.poll(() => page.textContent).toContain('Seed aurel, rules phase-6.1');
  expect(page.textContent).toContain('Before the drought, Day 331');
  expect(page.textContent).toContain('9 households');
  const input = page.querySelector('input');
  if (!input) throw new Error('no name field');
  await userEvent.type(input, '  Before the flood ');
  const button = [...page.querySelectorAll('button')].find((b) => b.textContent === 'Bookmark');
  if (!button) throw new Error('no Bookmark button');
  await userEvent.click(button);
  expect(named).toEqual(['Before the flood']);
  expect(input.value).toBe('');
  const open = page.querySelector<HTMLElement>('.saves .open');
  if (!open) throw new Error('no bookmark button');
  await userEvent.click(open);
  expect(opened).toEqual([[1320, { branchId: 'main', slot: 100 }]]);
});
