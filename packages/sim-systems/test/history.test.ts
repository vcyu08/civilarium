import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { balance, createVillage, dailySeries, HALL, population, rollingCoverage, runUntil, stockLevel } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';

// Phase 6 Task 5 (decision 3): the comparison's series are rebuilt from one save's ledger and events. Each day's
// point must equal what the world itself read at the close of that day.

const knowledgeHeld = (world: World): number =>
  Object.keys(world.accounts).reduce((sum, account) => sum + balance(world, account as never, 'knowledge'), 0)
  + world.ledger.filter((e) => e.commodity === 'knowledge' && e.destination === 'external:research').reduce((s, e) => s + e.quantity, 0);

const direct = (world: World) => ({
  food: rollingCoverage(world, 'food'), water: rollingCoverage(world, 'water'),
  timber: stockLevel(world, 'forest') + balance(world, HALL, 'wood'), population: population(world), knowledge: knowledgeHeld(world),
});

test('every day of the series equals the world read at the close of that day', () => {
  const world = createVillage('aurel');
  const days = [1, 29, 30, 31, 200, 330, 400, 450];
  const seen = new Map<number, ReturnType<typeof direct>>();
  for (const day of days) {
    runUntil(world, [], firstTickOfDay(gameDay(day + 1)), citizenRules);
    seen.set(day, direct(world));
  }
  // The island changed: people came or went, and knowledge grew.
  expect(seen.get(450)?.knowledge).toBeGreaterThan(0);
  const series = dailySeries(world, 1, 450);
  expect(series).toHaveLength(450);
  for (const day of days) expect({ day, ...seen.get(day) }).toEqual(series[day - 1]);
});

test('the series stops at the last closed day', () => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(firstTickOfDay(gameDay(41)) + 2), citizenRules);
  expect(dailySeries(world, 30, 999).map((p) => p.day)).toEqual(Array.from({ length: 11 }, (_, i) => 30 + i));
});
