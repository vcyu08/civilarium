import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, milliunits, tick } from '@civilarium/contracts';
import type { Building, SetPlaces, World } from '@civilarium/contracts';
import { advance, applyCommand, createVillage, crewStandsDown, idleAdults, runUntil, seatsIn, tileIdAt, tilePair } from '@civilarium/sim-core';
import { citizenRules, die } from '../index.ts';

// Civilarium 1.3 Task 1 (decisions 1 to 3): while the queue is empty and the last day close was short of food or
// water, the hall offers no crew places, so a starving village never keeps its adults at the hall.

const hallOf = (world: World): Building => {
  const hall = world.buildings.find((b) => b.type === 'hall');
  if (!hall) throw new Error('no hall');
  return hall;
};
const farmOf = (world: World): Building => {
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  return farm;
};

/** Aurel at the boundary of day 3's dawn, with the founders' crew at the hall and the queue empty. */
function village(): World {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(3)), citizenRules);
  return world;
}

/** Day 2's close recorded people going without `commodity`. */
const shortYesterday = (world: World, commodity: 'food' | 'water'): void => {
  world.shortages.push({ tick: tick(world.tick - 1), commodity, quantity: milliunits(1000) });
};

test('the opening keeps its crew: no shortage, so the hall offers all four places', () => {
  const world = village();
  expect(world.queue).toHaveLength(0);
  expect(crewStandsDown(world)).toBe(false);
  expect(hallOf(world).assignedIds).toHaveLength(4);
  expect(seatsIn(world, hallOf(world))).toBe(4);
});

test('a shortage at the last day close with nothing to build closes the hall for the day', () => {
  for (const commodity of ['food', 'water'] as const) {
    const world = village();
    shortYesterday(world, commodity);
    expect(crewStandsDown(world)).toBe(true);
    expect(seatsIn(world, hallOf(world))).toBe(0);
  }
});

test('an older shortage does not count, only the last day close', () => {
  const world = village();
  world.shortages.push({ tick: tick(world.tick - 5), commodity: 'food', quantity: milliunits(1000) });
  expect(crewStandsDown(world)).toBe(false);
});

test('the crew leaves at dawn and takes the farm place nobody else is free to take', () => {
  const world = village();
  const crew = [...hallOf(world).assignedIds];
  // Leave no other job seeker, and one open place at the farm.
  for (const c of idleAdults(world)) die(world, c.id);
  const [farmer] = farmOf(world).assignedIds;
  if (farmer === undefined) throw new Error('no farmer');
  die(world, farmer);
  shortYesterday(world, 'food');
  advance(world, citizenRules);
  // One place open, so one of the crew leaves: the latest hired, then the highest ID, as with fewer places offered.
  expect(hallOf(world).assignedIds).toHaveLength(3);
  const left = crew.filter((id) => !hallOf(world).assignedIds.includes(id));
  expect(left).toHaveLength(1);
  expect(farmOf(world).assignedIds).toContain(left[0]);
  // Leaving a job the hall closed costs no switching cost: the move is recorded as from no job.
  const moved = world.events.filter((e) => e.kind === 'job-change' && e.subjectIds.some((id) => left.includes(id)));
  expect(moved.map((e) => e.measurements['from'])).toEqual([0]);
});

test('with no farm, dock or well place open, the crew stays put', () => {
  const world = village();
  for (const c of idleAdults(world)) die(world, c.id);
  shortYesterday(world, 'food');
  advance(world, citizenRules);
  expect(hallOf(world).assignedIds).toHaveLength(4);
});

test('job seekers fill the open places first, so the crew stays while there are enough of them', () => {
  const world = village();
  expect(idleAdults(world).length).toBeGreaterThanOrEqual(1);
  const [farmer] = farmOf(world).assignedIds;
  if (farmer === undefined) throw new Error('no farmer');
  die(world, farmer);
  shortYesterday(world, 'food');
  advance(world, citizenRules);
  expect(hallOf(world).assignedIds).toHaveLength(4);
  expect(farmOf(world).assignedIds).toHaveLength(4);
});

test('the places reopen after a day close with no shortage', () => {
  const world = village();
  shortYesterday(world, 'food');
  advance(world, citizenRules);
  expect(seatsIn(world, hallOf(world))).toBe(0);
  runUntil(world, [], firstTickOfDay(gameDay(4)), citizenRules);
  // Day 3's close fed everyone, since the founders' stores are full.
  expect(world.shortages.some((s) => s.tick >= firstTickOfDay(gameDay(3)))).toBe(false);
  expect(seatsIn(world, hallOf(world))).toBe(4);
});

test('the places reopen as soon as anything is queued, even while short', () => {
  const world = village();
  shortYesterday(world, 'food');
  expect(seatsIn(world, hallOf(world))).toBe(0);
  const from = tileIdAt(1, 0);
  const to = tileIdAt(2, 0);
  if (from === null || to === null) throw new Error('ocean');
  const queued = applyCommand(world, { type: 'PlacePath', seq: 1, tick: world.tick, edge: tilePair(from, to), edgeRevision: 0 }, citizenRules);
  expect(queued.ok).toBe(true);
  expect(world.queue.length).toBeGreaterThan(0);
  expect(crewStandsDown(world)).toBe(false);
  expect(seatsIn(world, hallOf(world))).toBe(4);
});

test("the player's own places setting is kept, and comes back with the crew", () => {
  const world = village();
  const hall = hallOf(world);
  const command: SetPlaces = { type: 'SetPlaces', seq: 1, tick: world.tick, buildingId: hall.id, tileRevision: world.tileRevisions[hall.tileId - 1] ?? 0, places: 2 };
  expect(applyCommand(world, command, citizenRules).ok).toBe(true);
  shortYesterday(world, 'food');
  advance(world, citizenRules);
  expect(hallOf(world).places).toBe(2);
  expect(seatsIn(world, hallOf(world))).toBe(0);
  runUntil(world, [], firstTickOfDay(gameDay(4)), citizenRules);
  expect(hallOf(world).places).toBe(2);
  expect(seatsIn(world, hallOf(world))).toBe(2);
});
