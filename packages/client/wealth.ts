import type { DistributionView, HouseholdBudget } from '@civilarium/runtime/messages';
import { amount, coinAmount } from './words.ts';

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

/** Phase 4 Task 2: each household's month budget against its pooled wallets and its last 30 days of wages. */
export function householdLines(rows: readonly HouseholdBudget[], nameOf: (citizenId: number) => string): [string, string][] {
  return rows.map((r) => {
    const people = `${r.memberIds.length} ${r.memberIds.length === 1 ? 'person' : 'people'}`;
    const short = r.funds < r.budget ? `, short by ${coinAmount(r.budget - r.funds)}` : '';
    return [
      `${nameOf(r.memberIds[0] ?? 0)}'s household, ${people}`,
      `Needs ${coinAmount(r.budget)} for the month; holds ${coinAmount(r.funds)}${short}; earned ${coinAmount(r.income)} in 30 days`,
    ];
  });
}

/** Phase 4 Task 6: trust, with the TDD's warning after three months below 0.35. */
export function trustLine(trust: number, lowMonths: number, warning: boolean): [string, string] {
  const value = (trust / 1000).toFixed(3);
  return ['Trust', warning ? `${value}. Below 0.35 for ${lowMonths} months: households may leave` : value];
}

/** Phase 5 decision 7: happiness beside trust, with its four shares, in thousandths shown as decimals. */
export function happinessLine(h: { value: number; food: number; water: number; beds: number; occupied: number }): [string, string] {
  const d = (n: number) => (n / 1000).toFixed(3);
  return ['Happiness', `${d(h.value)}: food ${d(h.food)}, water ${d(h.water)}, beds ${d(h.beds)}, work or study ${d(h.occupied)}`];
}

/** Phase 5 Task 5: a stock's last 30 days as three readings: now, 30 days ago and the lowest between. */
export function stockLine(name: string, capacity: number, history: readonly { readonly day: number; readonly level: number }[], now: number): [string, string] {
  const first = history[0];
  const low = history.reduce((m, h) => Math.min(m, h.level), now);
  return [name, first ? `${amount(now)} of ${amount(capacity)}; ${amount(first.level)} on day ${first.day}; lowest ${amount(low)}` : `${amount(now)} of ${amount(capacity)}`];
}
