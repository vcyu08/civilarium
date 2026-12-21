import { expect, test } from 'vitest';
import { grantEffect, taxEffect } from '../budget-panel.tsx';

// Phase 4 Task 3: the budget effect of a grant is shown before it is chosen (GDD section 04).

test('the grant line gives the month cost and how long the treasury lasts at it', () => {
  expect(grantEffect(4, 5, 20_000)).toBe('5 coins to each of 4 students: 20.00 a month from the treasury, enough for 10 months at today\'s balance.');
  expect(grantEffect(4, 0, 20_000)).toBe('No grants. 4 students on a course now; 5 coins each would cost 20.00 a month.');
  expect(grantEffect(0, 5, 20_000)).toBe('5 coins to each of 0 students: 0.00 a month from the treasury.');
});

test('the tax line shows what a rate would take from yesterday\'s wages', () => {
  expect(taxEffect(1000, 0)).toBe('No tax. At 10%, yesterday\'s 10.00 coins of wages would have given the treasury about 1.00.');
  expect(taxEffect(1000, 20)).toBe('20% of each wage goes to the treasury: about 2.00 of yesterday\'s 10.00 coins. The 20% band needs Ledgers.');
});
