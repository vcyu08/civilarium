import { expect, test } from 'vitest';
import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, laboratorySeries, population, runUntil, stockLevel } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { labCsv, latestText, periodRows } from '../lab-words.ts';

// Phase 7 Task 8 (decision 7): the Laboratory's words, its two-period comparison and its CSV export.

let ran: World | null = null;
const played = (): World => {
  if (!ran) { ran = createVillage('aurel'); runUntil(ran, [], tick(200 * TICKS_PER_DAY), citizenRules); }
  return ran;
};

test('the CSV holds the selected series in stored units, one row per closed month, matching a headless reading', () => {
  const lab = laboratorySeries(played());
  const csv = labCsv(lab, ['residents', 'forest', 'gini']);
  const [header, ...rows] = csv.trimEnd().split('\n');
  // Panel order: Population, then Wealth, then Ecology.
  expect(header).toBe('month,last day,Residents (people),Gini of wallets (thousandths),Forest stock (milliunits)');
  expect(rows).toHaveLength(6);
  for (const [i, row] of rows.entries()) {
    const month = i + 1;
    const close = createVillage('aurel');
    runUntil(close, [], tick(month * 30 * TICKS_PER_DAY), citizenRules);
    const [m, day, residents, , forest] = row.split(',');
    expect([Number(m), Number(day), Number(residents), Number(forest)]).toEqual([month, month * 30, population(close), stockLevel(close, 'forest')]);
  }
});

test('a missing measure is an empty cell, and selection order follows the panel, not the click order', () => {
  const lab = { months: 2, series: [
    { key: 'a', group: 'Wealth', name: 'A', unit: 'thousandths', kind: 'level', values: [null, 250] },
    { key: 'b', group: 'Economy', name: 'B, with a comma', unit: 'count', kind: 'flow', values: [3, 4] },
  ] } as const;
  expect(labCsv(lab, ['b', 'a'])).toBe('month,last day,A (thousandths),"B, with a comma (count)"\n1,30,,3\n2,60,250,4\n');
});

test('two periods side by side: the monthly average of each series, and the change', () => {
  const lab = { months: 4, series: [
    { key: 'food-eaten', group: 'Economy', name: 'Food eaten', unit: 'milliunits', kind: 'flow', values: [1000, 3000, 2000, 6000] },
    { key: 'gini', group: 'Wealth', name: 'Gini of wallets', unit: 'thousandths', kind: 'level', values: [null, null, 200, 300] },
  ] } as const;
  expect(periodRows(lab, { from: 1, to: 2 }, { from: 3, to: 4 })).toEqual([
    { key: 'food-eaten', group: 'Economy', name: 'Food eaten', a: '2', b: '4', change: '+2' },
    { key: 'gini', group: 'Wealth', name: 'Gini of wallets', a: '—', b: '0.25', change: '—' },
  ]);
  expect(latestText(lab.series[0])).toBe('6 in month 4');
  expect(latestText(lab.series[1])).toBe('0.3 at the close of month 4');
});
