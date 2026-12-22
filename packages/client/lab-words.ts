import type { LabSeries } from '@civilarium/runtime/messages';
import { amount, coinAmount } from './words.ts';

// Phase 7 Task 8 (decision 7; GDD section 06: "Compare periods and export selected series locally").

interface Lab { readonly months: number; readonly series: readonly LabSeries[] }
export interface Period { readonly from: number; readonly to: number }

const decimals = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });
/** A value in the series' stored unit, said the way the rest of the game says it. */
export function valueText(series: LabSeries, value: number): string {
  switch (series.unit) {
    case 'milliunits': return amount(Math.round(value));
    case 'centicoins': return coinAmount(Math.round(value));
    case 'thousandths': return decimals.format(value / 1000);
    case 'people':
    case 'count': return decimals.format(value);
  }
}
const signed = (series: LabSeries, value: number): string =>
  value === 0 ? 'no change' : `${value > 0 ? '+' : '−'}${valueText(series, Math.abs(value))}`;

export function latestText(series: LabSeries): string {
  for (let m = series.values.length; m >= 1; m -= 1) {
    const value = series.values[m - 1];
    if (value !== null && value !== undefined) return `${valueText(series, value)} ${series.kind === 'flow' ? `in month ${m}` : `at the close of month ${m}`}`;
  }
  return 'no measure yet';
}

/** The monthly average over a period, months counted from 1, skipping months with no measure. */
const average = (series: LabSeries, period: Period): number | null => {
  const found = series.values.slice(period.from - 1, period.to).filter((v): v is number => v !== null);
  return found.length === 0 ? null : found.reduce((s, v) => s + v, 0) / found.length;
};

export interface PeriodRow { readonly key: string; readonly group: string; readonly name: string; readonly a: string; readonly b: string; readonly change: string }

export function periodRows(lab: Lab, a: Period, b: Period): PeriodRow[] {
  return lab.series.map((series) => {
    const x = average(series, a);
    const y = average(series, b);
    return {
      key: series.key, group: series.group, name: series.name,
      a: x === null ? '—' : valueText(series, x), b: y === null ? '—' : valueText(series, y),
      change: x === null || y === null ? '—' : signed(series, y - x),
    };
  });
}

const cell = (text: string): string => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** CSV of the chosen series in their stored units, in the panel's order, one row per closed month. */
export function labCsv(lab: Lab, keys: readonly string[]): string {
  const chosen = lab.series.filter((s) => keys.includes(s.key));
  const lines = [['month', 'last day', ...chosen.map((s) => `${s.name} (${s.unit})`)].map(cell).join(',')];
  for (let m = 1; m <= lab.months; m += 1) lines.push([String(m), String(m * 30), ...chosen.map((s) => String(s.values[m - 1] ?? ''))].join(','));
  return `${lines.join('\n')}\n`;
}
