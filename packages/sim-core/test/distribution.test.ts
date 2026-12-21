import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, distributionView, gini, knownFromStart, lorenz, runUntil, villageRules } from '../index.ts';

// Phase 4 Task 1: M04 distribution and solvency (TDD section 06).

test('the TDD\'s two examples: [0, 0, 0, 100] gives 0.75 and [10, 10, 10, 10] gives 0, exactly', () => {
  expect(gini([0, 0, 0, 100])).toEqual({ numerator: 3n, denominator: 4n });
  expect(gini([100, 0, 0, 0])).toEqual({ numerator: 3n, denominator: 4n });
  expect(gini([10, 10, 10, 10])).toEqual({ numerator: 0n, denominator: 1n });
});

test('with nobody, or nothing held, there is no measure and the reason says why', () => {
  expect(gini([])).toBe('no-wallets');
  expect(gini([0, 0, 0])).toBe('nothing-held');
});

test('the sums stay exact past the range of a double', () => {
  const big = Number.MAX_SAFE_INTEGER;
  expect(gini([0, big, big, big])).toEqual({ numerator: 1n, denominator: 4n });
});

test('the Lorenz curve runs from the origin through each cumulative share in thousandths', () => {
  expect(lorenz([0, 0, 0, 100])).toEqual([[0, 0], [250, 0], [500, 0], [750, 0], [1000, 1000]]);
  expect(lorenz([30, 10, 0, 60])).toEqual([[0, 0], [250, 0], [500, 100], [750, 400], [1000, 1000]]);
  expect(lorenz([])).toEqual([]);
});

const withCurrency = (): World => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  return world;
};

test('the view counts living wallets but not the treasury, with food coverage and the year\'s class moves beside G', () => {
  // The founders bring their own coins, so the measure exists from day 1.
  expect(typeof distributionView(createVillage('aurel')).gini).toBe('number');
  const world = withCurrency();
  runUntil(world, [], firstTickOfDay(gameDay(31)), villageRules);
  const view = distributionView(world);
  expect(view.wallets).toBe(world.citizens.length);
  expect(typeof view.gini).toBe('number');
  expect(view.gini).toBeGreaterThan(0);
  expect(view.gini).toBeLessThan(1000);
  expect(view.lorenz.length).toBe(view.wallets + 1);
  // Thirty days of wages paid out of the food sales, all of it gross for now.
  const wages = world.ledger.filter((e) => e.causeId === 'wages' && e.tick >= firstTickOfDay(gameDay(1))).reduce((s, e) => s + e.quantity, 0);
  expect(view.grossIncome).toBe(wages);
  expect(view.foodCoverage).toBe(1000);
  expect(view.mobility).toEqual({ up: 0, down: 0, stayed: 0 });
});
