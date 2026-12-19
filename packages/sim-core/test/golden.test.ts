import { expect, test } from 'vitest';
import { goldenMismatches } from './golden.ts';

test('pinned math and random streams match bit for bit', () => {
  expect(goldenMismatches()).toEqual([]);
});
