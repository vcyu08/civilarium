import { allocateId, firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import type { BuildingId, World } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import {
  balance, campsAllowed, createVillage, knownFromStart, openStocks, regrowthRate, runUntil, stockAccount, stockFloor, villageRules,
} from '../index.ts';

// Phase 5 Task 3: the forest floor, extraction permits and Forestry act (GDD section 04, Phase 5 decisions 4 and 6).

const withPolicy = (world: World, floor: number, permits = 2): World => {
  world.policy = { ...world.policy, forestFloorPercent: floor, extractionPermits: permits };
  return world;
};
const felled = (world: World, buildingId?: number) =>
  world.ledger.filter((e) => e.source === stockAccount('forest') && (buildingId === undefined || e.causeId === `building:${buildingId}`))
    .reduce((s, e) => s + e.quantity, 0);

test('the floor is a share of the forest\'s habitat capacity; fish has none', () => {
  const world = createVillage('aurel');
  expect(stockFloor(withPolicy(world, 40), 'forest')).toBe(units(200));
  expect(stockFloor(withPolicy(world, 20), 'forest')).toBe(units(100));
  expect(stockFloor(withPolicy(world, 0), 'forest')).toBe(0);
  expect(stockFloor(withPolicy(world, 40), 'fish')).toBe(0);
});

test('at a 40% floor, the camps stop at 200 of 500', () => {
  const world = withPolicy(createVillage('aurel'), 40);
  openStocks(world, { forest: units(203) });
  for (let day = 2; day <= 40; day += 1) {
    runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules);
    // Felling happens before the day's regrowth, so the stock as felling ends is at least the floor.
    expect(balance(world, stockAccount('forest'), 'wood')).toBeGreaterThanOrEqual(units(200));
  }
  expect(felled(world)).toBeGreaterThan(0);
  expect(world.harvestShortfalls.some((s) => s.stock === 'forest')).toBe(true);
});

test('Forestry raises the forest\'s regrowth from 0.04 to 0.048', () => {
  const world = createVillage('aurel');
  expect(regrowthRate(world, 'forest')).toBe(40);
  expect(regrowthRate(world, 'fish')).toBe(80);
  knownFromStart(world, ['pottery', 'forestry']);
  expect(regrowthRate(world, 'forest')).toBe(48);
  expect(regrowthRate(world, 'fish')).toBe(80);
});

test('with one permit only the lower-ID camp works, and the other is idle for want of a permit', () => {
  const world = withPolicy(createVillage('aurel'), 0, 1);
  const camp = world.buildings.find((b) => b.type === 'lumberCamp');
  if (!camp) throw new Error('no camp');
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  // A second camp sharing the first one's crew: placement has its own tests, and only the permit is at stake here.
  world.buildings.push({ ...camp, id, assignedIds: [...camp.assignedIds] });
  expect([...campsAllowed(world)]).toEqual([camp.id]);
  runUntil(world, [], firstTickOfDay(gameDay(20)), villageRules);
  expect(felled(world, id)).toBe(0);
  world.policy = { ...world.policy, extractionPermits: 2 };
  expect([...campsAllowed(world)]).toEqual([camp.id, id]);
});
