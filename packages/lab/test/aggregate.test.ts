import { expect, test } from 'vitest';
import type { TrialOutcome } from '../forecast.ts';
import { compare, percentile, spread, standardError, summarize, wilson } from '../aggregate.ts';

// Phase 7 Task 4 (decision 5, TDD M11 steps 4-5 and "Sampling and approximation errors").

test('A08: percentiles interpolate at (N-1)q between adjacent observations', () => {
  expect([0.1, 0.5, 0.9].map((q) => percentile([0, 10, 20], q))).toEqual([2, 10, 18]);
  expect(percentile([7], 0.9)).toBe(7);
  expect(spread([20, 0, 10])).toEqual({ n: 3, p10: 2, p50: 10, p90: 18 });
  expect(spread([])).toBeNull();
});

test('Wilson intervals match worked examples (z = 1.96, computed independently to 40 digits)', () => {
  const cases: [number, number, number, number][] = [
    [0, 10, 0, 0.27754], [5, 10, 0.23659, 0.76341], [10, 10, 0.72246, 1], [10, 100, 0.055229, 0.174367], [5000, 10000, 0.490202, 0.509798],
  ];
  for (const [k, n, low, high] of cases) {
    const share = wilson(k, n);
    expect(share).toMatchObject({ k, n, p: k / n });
    expect(share.low).toBeCloseTo(low, 5);
    expect(share.high).toBeCloseTo(high, 5);
  }
  // The TDD's own example: p = .5 and N = 10,000 give half a percentage point.
  expect(standardError(0.5, 10_000)).toBeCloseTo(0.005, 12);
  expect(() => wilson(1, 0)).toThrow();
});

const trial = (index: number, plan: number, population: number, more: Partial<TrialOutcome> = {}): TrialOutcome => ({
  index, plan, food: 900, water: 1000, timber: 5000, population, knowledge: 100, missedFood: 0, extinct: population === 0, ...more,
});

test('a plan summary: spreads over every path, coverage over survivors only and labeled so, shares with denominators', () => {
  const outcomes = [
    trial(0, 0, 20, { food: 800 }), trial(1, 0, 0, { food: 0, missedFood: 9000 }), trial(2, 0, 30, { food: 1000, missedFood: 500 }),
  ];
  const summary = summarize(outcomes, 0);
  expect(summary.paths).toBe(3);
  expect(summary.population).toEqual({ n: 3, p10: 4, p50: 20, p90: 28 });
  expect(summary.food).toEqual({ n: 2, p10: 820, p50: 900, p90: 980, survivorsOnly: true });
  expect(summary.missedMeals).toMatchObject({ k: 2, n: 3 });
  expect(summary.extinction).toMatchObject({ k: 1, n: 3 });
  expect(summary.missedFood.n).toBe(3);
});

test('when every path dies out, survivor-only results are absent, not zero', () => {
  const summary = summarize([trial(0, 0, 0), trial(1, 0, 0)], 0);
  expect(summary.food).toBeNull();
  expect(summary.water).toBeNull();
  expect(summary.extinction).toMatchObject({ k: 2, n: 2 });
});

test('paired differences are the second plan minus the first, by trial index; incomplete pairs are discarded', () => {
  const outcomes = [
    trial(0, 0, 20), trial(0, 1, 25, { food: 950 }),
    trial(1, 0, 10), trial(1, 1, 0),
    trial(2, 0, 30),
  ];
  const paired = compare(outcomes);
  expect(paired?.pairs).toBe(2);
  // Deltas 25 - 20 = 5 and 0 - 10 = -10; sorted [-10, 5]: p10 = -10 + 0.1 x 15, p50 = -10 + 0.5 x 15, p90 = -10 + 0.9 x 15.
  expect(paired?.population).toEqual({ n: 2, p10: -8.5, p50: -2.5, p90: 3.5 });
  // Coverage differences only where both paths survived.
  expect(paired?.food).toEqual({ n: 1, p10: 50, p50: 50, p90: 50, survivorsOnly: true });
  expect(compare([trial(0, 0, 5)])).toBeNull();
});
