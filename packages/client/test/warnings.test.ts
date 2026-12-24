import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Milliunits, TransactionId, World } from '@civilarium/contracts';
import { createVillage, DRY_SEASON, HALL } from '@civilarium/sim-core';
import { shortageCause } from '../warnings.ts';

// Civilarium 1.1 Task 6 (GDD section 06, "A shortage warning in context"): the bell names the cause from the ledger.

/** The farm's harvest yesterday, as the ledger records it, with today's tick just after `day`. */
function harvested(world: World, day: number, quantity: number): void {
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  world.tick = tick(firstTickOfDay(gameDay(day + 1)));
  world.ledger.push({
    tick: firstTickOfDay(gameDay(day)), transactionId: 9_999 as TransactionId, causeId: `building:${farm.id}`, recipeId: 'farm',
    commodity: 'food', quantity: quantity as Milliunits, source: 'external:harvest', destination: HALL,
  });
}

test('in the dry season the bell says how much the farm harvest was cut', () => {
  const world = createVillage('aurel');
  // 14.4 at the dry season's 60% would be 24 in a wet one: the season cut 9.6.
  harvested(world, DRY_SEASON.firstDay + 2, 14_400);
  expect(shortageCause(world, 'food')).toBe('The dry season cut the farm harvest by 9.6 a day. The village needs 20 a day and made 14.4 yesterday.');
});

test('open jobs at the farm are named', () => {
  const world = createVillage('aurel');
  harvested(world, 10, 18_000);
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  world.buildings = world.buildings.map((b) => (b === farm ? { ...b, assignedIds: b.assignedIds.slice(1) } : b));
  expect(shortageCause(world, 'food')).toBe('The farm has 1 open job. The village needs 20 a day and made 18 yesterday.');
});

test('water names the well, and with nothing else to say the need and the supply', () => {
  const world = createVillage('aurel');
  world.tick = tick(firstTickOfDay(gameDay(11)));
  expect(shortageCause(world, 'water')).toBe('The village needs 20 a day and made 0 yesterday.');
});
