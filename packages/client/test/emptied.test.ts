import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { CitizenId, EventId, LifeEvent, Milliunits, Tick, TransactionId, World } from '@civilarium/contracts';
import { createVillage, HALL } from '@civilarium/sim-core';
import { emptiedReport } from '../emptied.ts';

// Civilarium 1.1 Task 3 (GDD section 05, "Failure leaves evidence"): when no one is left, the screen shows the last
// year's food and water in store and every death and departure of that year, with its reason.

const at = (day: number): Tick => firstTickOfDay(gameDay(day));

function loss(world: World, kind: 'death' | 'departure', day: number, ids: readonly number[], measurements: Record<string, number>): void {
  const event: LifeEvent = {
    id: (world.events.length + 1) as EventId, tick: at(day), kind, subjectIds: ids as CitizenId[], parentEventIds: [],
    measurements, terms: [], location: null, templateVersion: 1,
  };
  world.events.push(event);
}

const flow = (world: World, day: number, commodity: 'food' | 'water', quantity: number, into: boolean): void => {
  world.ledger.push({
    tick: at(day), transactionId: world.ledger.length as TransactionId, causeId: 'test', commodity,
    quantity: quantity as Milliunits, source: into ? 'external:harvest' : HALL, destination: into ? HALL : 'external:consumed',
  });
};

/** A village of nobody, on day 500, with a year of losses behind it. */
function emptied(): World {
  const world = createVillage('aurel');
  world.tick = tick(at(500) + 1);
  world.citizens = world.citizens.map((c) => ({ ...c, status: 'dead' }));
  const hall = world.accounts[HALL];
  if (!hall) throw new Error('no hall');
  world.accounts[HALL] = { ...hall, food: 0 as Milliunits, water: 40_000 as Milliunits };
  // Food after day 140 was 300: 100 eaten on day 200, then 250 eaten and 50 harvested by day 430. Water held at 40.
  flow(world, 200, 'food', 100_000, false);
  flow(world, 420, 'food', 250_000, false);
  flow(world, 430, 'food', 50_000, true);
  const id = (n: number): number => world.citizens[n]?.id ?? 0;
  loss(world, 'death', 100, [id(0)], { illness: 1, crowded: 0 });
  loss(world, 'departure', 300, [id(1), id(2)], { shortMonths: 2, staplesMonths: 2, food: 1, water: 0, trustMonths: 0 });
  loss(world, 'death', 480, [id(3)], { illness: 0, crowded: 1 });
  return world;
}

test('a village with people left has no report', () => {
  expect(emptiedReport(createVillage('aurel'))).toBeNull();
});

test('the hall held this much food and water at each quarter of the last year', () => {
  const report = emptiedReport(emptied());
  // Day 500's year runs from day 140. After day 140: 300 food; after day 230 and 320: 200; after day 410: 200; now 0.
  expect(report?.stocks).toEqual([
    { day: 140, food: 300_000, water: 40_000 },
    { day: 230, food: 200_000, water: 40_000 },
    { day: 320, food: 200_000, water: 40_000 },
    { day: 410, food: 200_000, water: 40_000 },
    { day: 500, food: 0, water: 40_000 },
  ]);
});

test('the year’s deaths and departures are listed oldest first, each with its reason', () => {
  const world = emptied();
  const name = (n: number) => world.citizens[n]?.name ?? '';
  // The death on day 100 is more than a year before day 500, so it is left out.
  expect(emptiedReport(world)?.losses).toEqual([
    `Day 300: ${name(1)} and ${name(2)} left the island after 2 months short of food.`,
    `Day 480: ${name(3)} died when the village had more people than its food could support.`,
  ]);
});

test('an island younger than a year starts its stocks on day 1', () => {
  const world = emptied();
  world.tick = tick(at(200) + 1);
  world.ledger = [];
  world.events = [];
  expect(emptiedReport(world)?.stocks.map((s) => s.day)).toEqual([1, 50, 100, 150, 200]);
});
