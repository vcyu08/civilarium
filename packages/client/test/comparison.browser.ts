import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { Comparison } from '@civilarium/runtime/messages';
import { ComparisonView } from '../comparison-view.tsx';

// Phase 6 Task 5: the comparison as a reader sees it, and its Cancel button while the job runs.

let root: Root | null = null;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); });

const point = (day: number, food: number, population: number) => ({ day, food, water: 1000, timber: 400_000, population, knowledge: 0 });
const comparison = {
  jobId: 1, fromDay: 331, day: 450,
  a: { place: { branchId: 'main', slot: 0 }, series: [point(331, 1000, 20), point(450, 912, 18)] },
  b: { place: { branchId: 'b2', slot: 1 }, series: [point(331, 1000, 20), point(450, 1000, 21)] },
  delta: { food: 88, water: 0, timber: 0, population: 3, knowledge: 0 },
  changed: [{ branchId: 'b2', tick: 1320, command: { type: 'PlaceBuilding', seq: 5, tick: 1320, recipe: 'dock', tileId: 9, tileRevision: 0 } }],
} as unknown as Comparison;

const mount = (props: Parameters<typeof ComparisonView>[0]) => {
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(ComparisonView, props));
  return page;
};

test('the table, the changed settings and each chart are there in words', async () => {
  const page = mount({ comparison, progress: null, onCancel: () => undefined });
  await expect.poll(() => page.querySelector('h2')?.textContent).toBe('First line against Branch 2, aligned at Day 450');
  const rows = [...page.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent));
  expect(rows[0]).toEqual(['Food coverage', '91.2%', '100%', '+8.8 points']);
  expect(rows[3]).toEqual(['Population', '18', '21', '+3']);
  expect(page.textContent).toContain('Branch 2, Day 331: ordered a dock');
  expect(page.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Food coverage, Day 331 to Day 450: First line 100% to 91.2%; Branch 2 100% to 100%.');
  expect(page.querySelectorAll('svg polyline')).toHaveLength(10);
});

test('while the job runs it can be canceled by keyboard, and a canceled job says nothing changed', async () => {
  let canceled = 0;
  const page = mount({ comparison: null, progress: { done: 1, total: 4 }, onCancel: () => { canceled += 1; } });
  await expect.poll(() => page.textContent).toContain('Comparing: step 1 of 4.');
  page.querySelector<HTMLElement>('button')?.focus();
  await userEvent.keyboard('{Enter}');
  expect(canceled).toBe(1);
  root?.render(createElement(ComparisonView, { comparison: null, progress: { done: 1, total: 4, canceled: true }, onCancel: () => undefined }));
  await expect.poll(() => page.textContent).toBe('Comparison canceled. Nothing was changed.');
});
