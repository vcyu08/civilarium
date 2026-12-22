import { expect, test } from 'vitest';
import { saveTree } from '../save-tree.ts';

// Phase 6 Task 4: saves by lineage. Each branch under the one it forked from, its saves newest first.

const entry = (branchId: string, slot: number, tick: number, name: string | null = null) =>
  ({ branchId, slot, tick, name, problem: null, card: {} }) as never;
const branch = (id: string, parentId: string, forkTick: number) =>
  ({ id, parentId, forkTick, snapshotHash: '', rulesHash: '', commandCursor: 0, scenario: [] }) as never;

test('branches nest under their parents, with labels a listener can follow', () => {
  const tree = saveTree(
    [branch('b2', 'main', 1320), branch('b3', 'b2', 1400), branch('b4', 'main', 1320)],
    [entry('main', 0, 1800), entry('main', 100, 1320, 'Before the drought'), entry('b2', 99, 1320), entry('b3', 99, 1400), entry('b4', 99, 1320)],
    'b3',
  );
  expect(tree.label).toBe('First line');
  expect(tree.playing).toBe(false);
  expect(tree.saves.map((s) => s.label)).toEqual(['Day 451', 'Before the drought, Day 331']);
  expect(tree.children.map((c) => c.label)).toEqual(['Branch 2, from Day 331', 'Branch 4, from Day 331']);
  expect(tree.children[0]?.children.map((c) => [c.label, c.playing])).toEqual([['Branch 3, from Day 351', true]]);
  expect(tree.children[0]?.saves.map((s) => s.label)).toEqual(['Start, Day 331']);
});
