import { firstTickOfDay, gameDay, tick, units } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { HALL } from '../accounts.ts';
import { runUntil } from '../clock.ts';
import { post } from '../ledger.ts';
import { dailySupply } from '../supply.ts';
import { createVillage, villageRules } from '../village.ts';

/** Takes the farm away, so its farmers are idle and no food is produced. */
function withoutFarm(world: World): void {
  const farm = world.buildings.find((b) => b.type === 'farm');
  world.buildings = world.buildings.filter((b) => b !== farm);
  world.citizens = world.citizens.map((c) => (c.workplaceId === farm?.id ? { ...c, workplaceId: null, hiredDay: null } : c));
}

// M01's F and W: the trailing 30-day average of food and water production reaching the hall, before consumption.
// Days before day 1 count as the founding buildings' full output (approved for Phase 2 Task 6).

/** Runs through the close of `day`. */
const throughCloseOf = (world: World, day: number) => runUntil(world, [], tick(firstTickOfDay(gameDay(day)) + 4), villageRules);

test('with no history the founding farm and well count at full output: 24 food and 32 water a day', () => {
  const world = createVillage('aurel');
  expect([dailySupply(world, 'food'), dailySupply(world, 'water')]).toEqual([units(24), units(32)]);
});

test('thirty days of the founding village average 24 food and 32 water', () => {
  const world = createVillage('aurel');
  throughCloseOf(world, 30);
  expect([dailySupply(world, 'food'), dailySupply(world, 'water')]).toEqual([units(24), units(32)]);
});

test('losing the farm brings the food average down day by day, to zero after 30 days', () => {
  const world = createVillage('aurel');
  withoutFarm(world);
  throughCloseOf(world, 10);
  // Ten days with nothing and twenty seeded days of 24.
  expect(dailySupply(world, 'food')).toBe(units(16));
  throughCloseOf(world, 30);
  expect(dailySupply(world, 'food')).toBe(0);
});

test('stock that does not come from production is not supply', () => {
  const world = createVillage('aurel');
  withoutFarm(world);
  throughCloseOf(world, 30);
  post(world, { causeId: 'fixture', transfers: [{ source: 'external:fixture', destination: HALL, commodity: 'food', quantity: units(900) }] });
  expect(dailySupply(world, 'food')).toBe(0);
});
