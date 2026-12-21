import { expect, test } from 'vitest';
import { previewLines } from '../demolish.tsx';

// Phase 4 Task 9: the displacement preview, shown before anything is pulled down (GDD section 03).

test('the preview gives the materials back and names everyone displaced', () => {
  const names = new Map([[1, 'Elara'], [2, 'Corin'], [3, 'Bram']]);
  const nameOf = (id: number) => names.get(id) ?? '';
  const householdName = (id: number) => `household ${id}`;
  expect(previewLines({ back: { wood: 3000, stone: 0 }, jobs: [1, 2], students: [], moves: [], leaves: [] } as never, nameOf, householdName))
    .toEqual(['3 wood and 0 stone come back, a quarter of the cost.', 'Loses work: Elara, Corin.']);
  expect(previewLines({ back: { wood: 2000, stone: 0 }, jobs: [], students: [3], moves: [4], leaves: [5] } as never, nameOf, householdName)).toEqual([
    '2 wood and 0 stone come back, a quarter of the cost.', 'Loses a school place: Bram.',
    'Moves to other beds: household 4.', 'No beds left, so they leave the island: household 5.',
  ]);
  expect(previewLines({ back: { wood: 0, stone: 0 }, jobs: [], students: [], moves: [], leaves: [] } as never, nameOf, householdName).at(-1)).toBe('Nobody is displaced.');
});
