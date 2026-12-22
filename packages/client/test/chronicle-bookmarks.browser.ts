import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createVillage } from '@civilarium/sim-core';
import { ChroniclePanel } from '../chronicle-panel.tsx';

// Phase 6 Task 6: a bookmark is in the chronicle with its record, and jumping from it opens that save.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

test('a bookmark entry shows its card and opens its save', async () => {
  const opened: unknown[] = [];
  const card = {
    name: 'Before the drought', tick: 1320 as never, seed: 'aurel', rules: 'phase-6.1',
    stocks: { food: 680_000, water: 412_500, wood: 31_000, stone: 12_000, fish: 800_000, forest: 400_000 }, households: 9,
  };
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(ChroniclePanel, {
    world: { ...createVillage('aurel'), tick: 1800 as never }, onCitizen: () => undefined,
    bookmarks: [{ branchId: 'main', slot: 100, tick: 1320 as never, name: 'Before the drought', card, problem: null, otherRules: null }],
    onOpen: (...args: unknown[]) => { opened.push(args); },
  }));
  await expect.poll(() => page.textContent).toContain('Day 331: Bookmarked Before the drought.');
  expect(page.textContent).toContain('Seed aurel, rules phase-6.1');
  expect(page.textContent).toContain('9 households');
  const jump = [...page.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Open Before the drought');
  jump?.focus();
  await userEvent.keyboard('{Enter}');
  expect(opened).toEqual([[1320, { branchId: 'main', slot: 100 }]]);
});
