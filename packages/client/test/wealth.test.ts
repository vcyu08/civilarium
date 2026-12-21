import { expect, test } from 'vitest';
import { householdLines, trustLine, wealthLines } from '../wealth.ts';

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

test('each household shows its month budget against its funds and its wages, named for its first member', () => {
  const names = new Map([[3, 'Elara'], [4, 'Corin'], [9, 'Bram']]);
  expect(householdLines([
    { id: 1 as never, memberIds: [3, 4] as never, budget: 3600, funds: 5012, income: 2410 },
    { id: 2 as never, memberIds: [9] as never, budget: 1800, funds: 900, income: 0 },
  ], (id) => names.get(id) ?? '')).toEqual([
    ['Elara\'s household, 2 people', 'Needs 36.00 for the month; holds 50.12; earned 24.10 in 30 days'],
    ['Bram\'s household, 1 person', 'Needs 18.00 for the month; holds 9.00, short by 9.00; earned 0.00 in 30 days'],
  ]);
});

test('trust shows to the thousandth, with the warning after three months below 0.35', () => {
  expect(trustLine(550, 0, false)).toEqual(['Trust', '0.550']);
  expect(trustLine(344, 3, true)).toEqual(['Trust', '0.344. Below 0.35 for 3 months: households may leave']);
});
