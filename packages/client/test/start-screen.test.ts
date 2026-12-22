import { expect, test } from 'vitest';
import { GAMES } from '../start-screen.tsx';

// Phase 9 Task 1 (decision 9): the new-game screen replaces the ?rival and ?greybox routes.

test('three kinds of game, each in its own saves; the island keeps the saves it always had', () => {
  expect(GAMES.map((g) => [g.kind, g.database, g.opening ?? null])).toEqual([
    ['island', 'civilarium', null],
    ['rival', 'civilarium-rival', 'rival'],
    ['campaign', 'civilarium-campaign', null],
  ]);
});
