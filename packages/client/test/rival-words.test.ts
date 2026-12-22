import { expect, test } from 'vitest';
import { createVillage, NEUTRAL_GENES } from '@civilarium/sim-core';
import { rivalReport } from '../rival-words.ts';

// Phase 8 Task 7 (decision 8; TDD M07 "Expose both histories in treaty details"): the village upriver in words.

test('an island game has no rival to report', () => {
  expect(rivalReport(createVillage('aurel'))).toBeNull();
});

test('a new rival game: who they are, the aquifer, both trusts at one half, and no reviews yet', () => {
  const report = rivalReport(createVillage('aurel', { rival: true }));
  expect(report).toEqual({
    summary: ['20 people live upriver. Their happiness is 1.00.', 'The shared aquifer holds 6,000 of 8,000.'],
    trust: 'You trust them 0.50. They trust you 0.50.',
    rows: [],
    returns: 'No water review has been held yet. The first is at the close of year 1.',
    searches: [],
  });
});

test('reviews, both trusts and both discounted returns, and each search the rival has run', () => {
  const world = createVillage('aurel', { rival: true });
  const rival = world.rival;
  if (!rival) throw new Error('not a rival game');
  rival.reviews = [
    { year: 1, mine: 'extract', theirs: 'conserve', scores: [6, 1], trust: { mine: 600, theirs: 400 } },
    { year: 2, mine: 'extract', theirs: 'extract', scores: [2, 2], trust: { mine: 480, theirs: 320 } },
  ];
  rival.trust = { mine: 480, theirs: 320 };
  rival.searches = [
    { year: 5, training: [], winner: NEUTRAL_GENES, heldOut: { winner: [{ score: 943, survival: 1000 }], incumbent: [{ score: 938, survival: 1000 }] }, adopted: false },
  ];
  const report = rivalReport(world);
  expect(report?.trust).toBe('You trust them 0.48. They trust you 0.32.');
  expect(report?.rows).toEqual([
    { year: 1, mine: 'Extracted', theirs: 'Conserved', scores: '6 and 1', trust: '0.60 and 0.40' },
    { year: 2, mine: 'Extracted', theirs: 'Extracted', scores: '2 and 2', trust: '0.48 and 0.32' },
  ]);
  // 6 + 0.9 × 2 = 7.8 for you, 1 + 0.9 × 2 = 2.8 for them.
  expect(report?.returns).toBe('Over 2 reviews, discounted by 0.9 a year: 7.80 for you and 2.80 for them.');
  expect(report?.searches).toEqual(['Year 5: they tested a new strategy on eight unseen years. It scored 0.943 against their own 0.938, not enough to change, so they kept their own.']);
});
