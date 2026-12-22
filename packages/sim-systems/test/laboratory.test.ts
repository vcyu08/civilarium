import { expect, test } from 'vitest';
import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, dailySeries, distributionView, LAB_GROUPS, laboratorySeries, population, runUntil, stockLevel } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';

// Phase 7 Task 8 (decision 7, GDD section 06 Laboratory): seven groups of series rebuilt from the world's records,
// one point at each closed month. Each is checked here against a reading of a world stopped at that month's close.

const DAY = TICKS_PER_DAY;
let ran: World | null = null;
const played = (): World => {
  if (!ran) { ran = createVillage('aurel'); runUntil(ran, [], tick(460 * DAY), citizenRules); }
  return ran;
};
const at = (day: number): World => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(day * DAY), citizenRules);
  return world;
};
const series = (key: string) => {
  const found = laboratorySeries(played()).series.find((s) => s.key === key);
  if (!found) throw new Error(`no series ${key}`);
  return found;
};

test('seven groups, each with at least one series; only closed months count', () => {
  const lab = laboratorySeries(played());
  expect(LAB_GROUPS).toEqual(['Population', 'Economy', 'Wealth', 'Ecology', 'Networks', 'Stability', 'Mobility']);
  for (const group of LAB_GROUPS) expect(lab.series.some((s) => s.group === group)).toBe(true);
  // Tick 460 x 4 closes 460 days: 15 whole months.
  expect(lab.months).toBe(15);
  for (const s of lab.series) expect(s.values).toHaveLength(15);
  expect(laboratorySeries(at(29)).months).toBe(0);
});

test('levels match a world stopped at the month close', () => {
  const month = 12;
  // Running to tick 360 x 4 closes day 360, the month's last.
  const close = at(month * 30);
  expect(series('residents').values[month - 1]).toBe(population(close));
  expect(series('fish').values[month - 1]).toBe(stockLevel(close, 'fish'));
  expect(series('forest').values[month - 1]).toBe(stockLevel(close, 'forest'));
  const wealth = distributionView(close).gini;
  expect(series('gini').values[month - 1]).toBe(typeof wealth === 'number' ? wealth : null);
});

test("flows are the month's own records", () => {
  const world = played();
  const month = 15;
  const from = (month - 1) * 30 * DAY;
  const to = month * 30 * DAY;
  const inMonth = (t: number) => t >= from && t < to;
  expect(series('food-eaten').values[month - 1])
    .toBe(world.ledger.filter((e) => e.commodity === 'food' && e.destination === 'external:consumed' && inMonth(e.tick)).reduce((s, e) => s + e.quantity, 0));
  expect(series('food-missed').values[month - 1])
    .toBe(world.shortages.filter((s) => s.commodity === 'food' && inMonth(s.tick)).reduce((sum, s) => sum + s.quantity, 0));
  expect(series('job-changes').values[month - 1]).toBe(world.events.filter((e) => e.kind === 'job-change' && inMonth(e.tick)).length);
  // A passive village runs out of food on day 431 (A02): month 15 is days 421-450.
  expect(series('food-missed').values[14]).toBeGreaterThan(0);
});

test('residents agree with the daily series the comparison draws', () => {
  const daily = dailySeries(played(), 1, 450);
  expect(series('residents').values).toEqual(Array.from({ length: 15 }, (_, i) => daily[(i + 1) * 30 - 1]?.population));
});
