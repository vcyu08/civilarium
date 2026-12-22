import { expect, test } from 'vitest';
import { cardLines } from '../bookmarks.ts';

// Phase 6 Task 2 (GDD "Compare two futures" step 1): a bookmark shows seed, rule version, stocks and household count.

test("a bookmark's card reads as four plain lines", () => {
  const card = {
    name: 'Before the drought', tick: 1320 as never, seed: 'aurel', rules: 'phase-6.1',
    stocks: { food: 680_000, water: 412_500, wood: 31_000, stone: 12_000, fish: 800_000, forest: 400_000 }, households: 9,
  };
  expect(cardLines(card)).toEqual([
    'Seed aurel, rules phase-6.1',
    'Stores: 680 food, 412.5 water, 31 wood, 12 stone',
    'Fish 800, forest 400',
    '9 households',
  ]);
  expect(cardLines({ ...card, households: 1 }).at(-1)).toBe('1 household');
});
