import type { DistributionView } from '@civilarium/runtime/messages';
import { coinAmount } from './words.ts';

// Phase 4 Task 1: the wealth lines of the treasury panel. TDD M04 says to show food coverage and mobility next to G,
// and to keep income apart from wealth.

const thousandthsText = (value: number): string => (value / 1000).toFixed(3);
const percentText = (value: number): string => `${new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(value / 10)}%`;

const noData = { 'no-wallets': 'No data: nobody lives here', 'nothing-held': 'No data: every wallet is empty' } as const;

export function wealthLines(view: DistributionView): [string, string][] {
  const { up, down, stayed } = view.mobility;
  return [
    ['Wealth held unevenly (Gini)', typeof view.gini === 'string'
      ? noData[view.gini]
      : `${thousandthsText(view.gini)} across ${view.wallets} wallet${view.wallets === 1 ? '' : 's'}, the treasury left out`],
    ['Food coverage, last 30 days', percentText(view.foodCoverage)],
    ['Class moves this year', `${up} up, ${down} down, ${stayed} stayed`],
    ['Wages paid, last 30 days', `${coinAmount(view.grossIncome)} coins before tax`],
  ];
}
