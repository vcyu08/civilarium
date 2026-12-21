import { expect, test } from 'vitest';
import { wealthLines } from '../wealth.ts';

// Phase 4 Task 1: the wealth section of the treasury panel (TDD M04: show food coverage and mobility next to G).

const view = {
  wallets: 24, gini: 375, lorenz: [], grossIncome: 61_234, foodCoverage: 875, mobility: { up: 2, down: 1, stayed: 9 },
} as const;

test('G is shown with food coverage and mobility beside it, and income apart from wealth', () => {
  expect(wealthLines(view)).toEqual([
    ['Wealth held unevenly (Gini)', '0.375 across 24 wallets, the treasury left out'],
    ['Food coverage, last 30 days', '87.5%'],
    ['Class moves this year', '2 up, 1 down, 9 stayed'],
    ['Wages paid, last 30 days', '612.34 coins before tax'],
  ]);
});

test('with no measure the line says why', () => {
  expect(wealthLines({ ...view, wallets: 0, gini: 'no-wallets' })[0]).toEqual(['Wealth held unevenly (Gini)', 'No data: nobody lives here']);
  expect(wealthLines({ ...view, gini: 'nothing-held' })[0]).toEqual(['Wealth held unevenly (Gini)', 'No data: every wallet is empty']);
});
