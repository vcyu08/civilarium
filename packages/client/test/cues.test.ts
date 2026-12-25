import { expect, test } from 'vitest';
import { id, units } from '@civilarium/contracts';
import type { BuildingId, Milliunits, World } from '@civilarium/contracts';
import { createVillage, HALL, stockReport } from '@civilarium/sim-core';
import { cueWords, LOW_DAYS, SACKS, stateCues } from '../cues.ts';
import { describeTile } from '../describe.ts';

// 1.2 Task 7 (GDD section 06, "State you can see"): each cue is found in each of its states, and the inspector's
// words say the same.

const farmOf = (world: World) => world.buildings.find((b) => b.type === 'farm') as World['buildings'][number];
const hallOf = (world: World) => world.buildings.find((b) => b.type === 'hall') as World['buildings'][number];
const setFood = (world: World, quantity: number): void => {
  const hall = world.accounts[HALL];
  if (hall) world.accounts[HALL] = { ...hall, food: quantity as Milliunits };
};
const lines = (world: World, b: World['buildings'][number]) => describeTile(world, b.tileId).lines;

test('a short-handed farm has tools on its fence and says so; a fully staffed one has neither', () => {
  const world = createVillage('aurel');
  const farm = farmOf(world);
  const staffed = world.citizens.slice(0, 4).map((c) => c.id);
  Object.assign(farm, { assignedIds: staffed });
  expect(stateCues(world).tools).toEqual([]);
  expect(lines(world, farm)).not.toContain('Short-handed: tools lean on the fence');
  Object.assign(farm, { assignedIds: staffed.slice(0, 1) });
  expect(stateCues(world).tools).toHaveLength(1);
  expect(lines(world, farm)).toContain('Short-handed: tools lean on the fence');
  Object.assign(farm, { assignedIds: [] });
  expect(stateCues(world).tools).toHaveLength(1);
});

test('sacks at the hall shrink with the stores, and empty crates stand there when food is low', () => {
  const world = createVillage('aurel');
  const hall = hallOf(world);
  const { capacity, dailyNeed } = stockReport(world, 'food');
  setFood(world, capacity);
  expect(stateCues(world).sacks).toHaveLength(SACKS);
  expect(stateCues(world).crates).toEqual([]);
  expect(cueWords(world, hall)[0]).toBe(`4 sacks of food by the door, for 1,200 of 1,200 food in store`);
  setFood(world, Math.floor(capacity / 3));
  expect(stateCues(world).sacks).toHaveLength(2);
  setFood(world, dailyNeed * (LOW_DAYS - 1));
  expect(stockReport(world, 'food').daysStored).toBeLessThan(LOW_DAYS);
  expect(stateCues(world).sacks).toHaveLength(1);
  expect(stateCues(world).crates).toHaveLength(2);
  expect(lines(world, hall)).toContain('Food is low, under 5 days: empty crates stand by the door');
  setFood(world, 0);
  expect(stateCues(world).sacks).toEqual([]);
  expect(cueWords(world, hall)[0]).toMatch(/^0 sacks of food/);
});

test('a granary shows the same sacks and crates as the hall', () => {
  const world = createVillage('aurel');
  const free = world.map.tiles.find((t) => t.terrain === 'grass' && !world.buildings.some((b) => b.tileId === t.id));
  if (!free) throw new Error('no free cell');
  world.buildings.push({ id: id<BuildingId>(900), type: 'granary', tileId: free.id, assignedIds: [], remainder: 0 });
  setFood(world, units(1));
  const cues = stateCues(world);
  expect(cues.sacks).toHaveLength(2);
  expect(cues.crates).toHaveLength(4);
  expect(lines(world, world.buildings.at(-1) as World['buildings'][number])).toContain('Food is low, under 5 days: empty crates stand by the door');
});

test('a household short of food or water has a cold chimney, and the house says why', () => {
  const world = createVillage('aurel');
  const houses = world.buildings.filter((b) => b.type === 'house' && world.citizens.some((c) => c.homeId === b.id));
  expect(stateCues(world).smoke).toHaveLength(houses.length);
  const [first] = houses;
  if (!first) throw new Error('no house');
  expect(lines(world, first)).toContain('Smoke from the chimney: everyone here has eaten and drunk');
  const resident = world.citizens.find((c) => c.homeId === first.id);
  Object.assign(resident as object, { deficits: { food: 0, water: units(1) } });
  expect(stateCues(world).smoke).toHaveLength(houses.length - 1);
  expect(lines(world, first)).toContain('The chimney is cold: someone here is short of food or water');
});
