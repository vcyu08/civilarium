import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SavesPanel } from '../saves-panel.tsx';

// Phase 6 Task 4: every save is reachable and openable by keyboard alone. Deleting asks first.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

const card = { name: null, tick: 0 as never, seed: 'aurel', rules: 'phase-6.1', stocks: { food: 0, water: 0, wood: 0, stone: 0, fish: 0, forest: 0 }, households: 1 };
const entry = (branchId: string, slot: number, tick: number, name: string | null = null) =>
  ({ branchId, slot, tick: tick as never, name, card: { ...card, name }, problem: null, otherRules: null });
const branch = (id: string, parentId: string, forkTick: number) =>
  ({ id, parentId, forkTick: forkTick as never, snapshotHash: '', rulesHash: '', commandCursor: 0, scenario: [] });

test('Tab reaches every save in every branch, Enter opens it, and Delete asks before anything goes', async () => {
  const opened: unknown[] = [];
  const deleted: unknown[] = [];
  const entries = [entry('main', 0, 1800), entry('main', 100, 1320, 'Before the drought'), entry('b2', 99, 1320), entry('b2', 1, 1800), entry('b3', 99, 1400)];
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(SavesPanel, {
    entries, lineage: { branches: [branch('b2', 'main', 1320), branch('b3', 'b2', 1400)], current: 'b3' },
    picked: [], onPick: () => undefined, onCompare: () => undefined, onExport: () => undefined, onForecast: () => undefined, onImport: () => undefined,
    onOpen: (...args: unknown[]) => { opened.push(args); }, onBookmark: () => undefined, onDelete: (place: unknown) => { deleted.push(place); },
  }));
  await expect.poll(() => page.querySelectorAll('.open').length).toBe(5);
  expect([...page.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['First line', 'Branch 2, from Day 331', 'Branch 3, from Day 351 (playing)']);

  // Keyboard only: Tab through the panel and note every open button it lands on.
  const reached = new Set<string>();
  for (let i = 0; i < 40; i += 1) {
    await userEvent.tab();
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.classList.contains('open')) reached.add(focused.textContent);
  }
  expect([...reached].sort()).toEqual(['Before the drought, Day 331', 'Day 451', 'Day 451', 'Start, Day 331', 'Start, Day 351'].filter((v, i, a) => a.indexOf(v) === i).sort());
  const startOfThree = [...page.querySelectorAll<HTMLElement>('.open')].find((b) => b.textContent === 'Start, Day 351');
  startOfThree?.focus();
  await userEvent.keyboard('{Enter}');
  expect(opened).toEqual([[1400, { branchId: 'b3', slot: 99 }]]);

  // Delete asks, with Keep focused, so a second Enter keeps the save.
  page.querySelector<HTMLElement>('[aria-label="Delete Day 451"]')?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.confirm')?.textContent).toContain('Delete Day 451? It cannot be got back.');
  expect(document.activeElement?.textContent).toBe('Keep');
  await userEvent.keyboard('{Enter}');
  expect(deleted).toEqual([]);
  expect(page.querySelector('.confirm')).toBeNull();
  // Asked again and answered Delete, the one save goes.
  page.querySelector<HTMLElement>('[aria-label="Delete Day 451"]')?.focus();
  await userEvent.keyboard('{Enter}');
  await userEvent.tab({ shift: true });
  expect(document.activeElement?.textContent).toBe('Delete');
  await userEvent.keyboard('{Enter}');
  expect(deleted).toEqual([{ branchId: 'main', slot: 0 }]);
});
