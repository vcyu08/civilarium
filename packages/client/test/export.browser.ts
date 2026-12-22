import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { SavesPanel } from '../saves-panel.tsx';

// Phase 6 Task 9: any save can be exported by keyboard, and a chosen file is handed over as text to import.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

test('Export names the save, and a chosen file is imported as its text', async () => {
  const exported: unknown[] = [];
  const imported: string[] = [];
  const card = { name: null, tick: 0 as never, seed: 'aurel', rules: 'phase-6.1', stocks: { food: 0, water: 0, wood: 0, stone: 0, fish: 0, forest: 0 }, households: 1 };
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(SavesPanel, {
    entries: [{ branchId: 'main', slot: 2, tick: 1800 as never, name: null, card, problem: null, otherRules: null }],
    lineage: { branches: [], current: 'main' }, picked: [], onPick: () => undefined, onCompare: () => undefined,
    onOpen: () => undefined, onBookmark: () => undefined, onDelete: () => undefined,
    onExport: (place: unknown) => { exported.push(place); }, onForecast: () => undefined, onImport: (text: string) => { imported.push(text); },
  }));
  await expect.poll(() => page.querySelector('[aria-label="Export Day 451"]')).not.toBeNull();
  page.querySelector<HTMLElement>('[aria-label="Export Day 451"]')?.focus();
  await userEvent.keyboard('{Enter}');
  expect(exported).toEqual([{ branchId: 'main', slot: 2 }]);
  const input = page.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file field');
  await userEvent.upload(input, new File(['{"format":"civilarium-save"}'], 'save.json', { type: 'application/json' }));
  await expect.poll(() => imported).toEqual(['{"format":"civilarium-save"}']);
});
