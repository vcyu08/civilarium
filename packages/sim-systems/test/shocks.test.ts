import { allocateId, dayOfTick, firstTickOfDay, gameDay, ISLAND_EVENTS, tick, units } from '@civilarium/contracts';
import type { BuildingId, BuildingType, IslandEvent, TileId, World } from '@civilarium/contracts';
import {
  balance, createVillage, expireEffects, HALL, openStocks, runUntil, stockAccount, villageRules, yieldShare,
} from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { illnessChance } from '../illness.ts';
import { eligibleEvents, islandEvents } from '../island-events.ts';

// Phase 5 Task 6: the eight events that happen to the island fire under their triggers and take effect (GDD section 05).

const atClose = (world: World, day: number) => { world.tick = tick(firstTickOfDay(gameDay(day)) + 3); };
const fresh = (day = 60, seed = 'aurel'): World => {
  const world = createVillage(seed);
  atClose(world, day);
  return world;
};
/** A new building on a free cell, staffed by `staff` workers moved from a farm, as the Phase 4 event tests build them. */
function add(world: World, type: BuildingType, staff = 0, tileId?: number): BuildingId {
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const used = new Set(world.buildings.map((b) => b.tileId));
  const cell = tileId ?? world.map.tiles.find((t) => !used.has(t.id))?.id ?? 1;
  const farm = world.buildings.find((b) => b.type === 'farm' && b.assignedIds.length >= staff);
  const moved = farm?.assignedIds.slice(0, staff) ?? [];
  world.buildings = world.buildings.map((b) => (b.id === farm?.id ? { ...b, assignedIds: b.assignedIds.filter((m) => !moved.includes(m)) } : b));
  world.buildings.push({ id, type, tileId: cell as TileId, assignedIds: moved, remainder: 0 });
  world.citizens = world.citizens.map((c) => (moved.includes(c.id) ? { ...c, workplaceId: id } : c));
  return id;
}
/** Every other event cools down, so the month close can only fire `event`; then it fires. */
function fireOnly(world: World, event: IslandEvent): Record<string, number> {
  expect(eligibleEvents(world).map((e) => e.event)).toContain(event);
  world.lastFired = Object.fromEntries(ISLAND_EVENTS.filter((e) => e !== event).map((e) => [e, world.tick]));
  islandEvents(world);
  const fact = world.events.filter((e) => e.kind === 'island-event').at(-1);
  expect(fact?.measurements['event']).toBe(ISLAND_EVENTS.indexOf(event));
  // Nothing is offered: it has happened.
  expect(world.proposals).toEqual([]);
  return { ...fact?.measurements };
}
/** A building's output over the next day, with the effects as they stand and with none. */
function nextDay(world: World, buildingId: number): { with: number; without: number } {
  const plain: World = structuredClone(world);
  plain.effects = [];
  const made = (w: World) => {
    const day = dayOfTick(w.tick) + 1;
    runUntil(w, [], firstTickOfDay(gameDay(day + 1)), villageRules);
    return w.ledger.filter((e) => e.causeId === `building:${buildingId}` && dayOfTick(e.tick) === day && e.destination === HALL)
      .reduce((s, e) => s + e.quantity, 0);
  };
  return { with: made(world), without: made(plain) };
}
const ratio = ({ with: a, without: b }: { with: number; without: number }) => Math.round((a * 1000) / b);

test('a drought draws once a year with chance 0.15, never in Aurel\'s benchmark year, and cuts every farm 20-50% for 90 days', () => {
  expect(eligibleEvents(fresh(330)).some((e) => e.event === 'drought')).toBe(false);
  const seeds = Array.from({ length: 60 }, (_, i) => `balance-${i + 1}`);
  const dry = seeds.map((seed) => fresh(690, seed)).filter((w) => eligibleEvents(w).some((e) => e.event === 'drought'));
  // About 0.15 of 60 seeds; never none, never all.
  expect(dry.length).toBeGreaterThan(2);
  expect(dry.length).toBeLessThan(20);
  const world = dry[0];
  if (!world) throw new Error('no drought');
  const { cut, days } = fireOnly(world, 'drought');
  expect(cut).toBeGreaterThanOrEqual(20);
  expect(cut).toBeLessThanOrEqual(50);
  expect(days).toBe(90);
  const farm = world.buildings.find((b) => b.type === 'farm' && b.assignedIds.length > 0);
  if (!farm) throw new Error('no farm');
  world.tick = tick(firstTickOfDay(gameDay(691)));
  expect(yieldShare(world, farm)).toBe(1000 - (cut ?? 0) * 10);
  world.tick = tick(firstTickOfDay(gameDay(781)));
  expireEffects(world);
  expect(yieldShare(world, farm)).toBe(1000);
});

test('a flood closes the bridge for 10 days', () => {
  const world = fresh();
  world.edges = world.edges.map((e, i) => (i === 0 ? { ...e, mode: 'bridge' } : e));
  const { edge, days } = fireOnly(world, 'flood');
  expect(days).toBe(10);
  expect(world.edges.find((e) => e.id === edge)?.disabledUntil).toBe(firstTickOfDay(gameDay(71)));
});

test('rich soil raises one farm 15% for 30 days, and a bare hillside lowers the farm beside a camp 10% for 60', () => {
  const rich = fresh();
  fireOnly(rich, 'richSoil');
  const lucky = rich.effects[0]?.buildingId ?? 0;
  expect(rich.effects).toEqual([{ event: 'richSoil', fromDay: 61, untilDay: 90, buildingId: lucky, permille: 1150 }]);
  expect(ratio(nextDay(rich, lucky))).toBeGreaterThanOrEqual(1145);
  expect(ratio(nextDay(fresh(), lucky))).toBe(1000);

  const bare = fresh();
  bare.buildings = bare.buildings.filter((b) => b.type !== 'lumberCamp');
  const farm = bare.buildings.find((b) => b.type === 'farm' && b.assignedIds.length > 0);
  const beside = bare.map.tiles[(farm?.tileId ?? 1) - 1]?.neighbors.find((n) => n !== null && !bare.buildings.some((b) => b.tileId === n));
  add(bare, 'lumberCamp', 0, beside ?? undefined);
  fireOnly(bare, 'bareHillside');
  expect(bare.effects[0]).toMatchObject({ event: 'bareHillside', untilDay: 120, permille: 900 });
  const hit = bare.effects[0]?.buildingId ?? 0;
  expect(ratio(nextDay(bare, hit))).toBeLessThanOrEqual(905);
  expect(ratio(nextDay(bare, hit))).toBeGreaterThanOrEqual(895);
});

test('low fish needs the stock below 500 and halves the docks\' catch for 30 days', () => {
  const plenty = fresh();
  const dock = add(plenty, 'dock', 3);
  expect(eligibleEvents(plenty).some((e) => e.event === 'lowFish')).toBe(false);
  const low = fresh();
  add(low, 'dock', 3);
  openStocks(low, { fish: units(400) });
  fireOnly(low, 'lowFish');
  expect(low.effects).toEqual([{ event: 'lowFish', fromDay: 61, untilDay: 90, buildingId: null, permille: 500 }]);
  const lowDock = low.buildings.find((b) => b.type === 'dock');
  if (!lowDock) throw new Error('no dock');
  expect(yieldShare({ ...low, tick: tick(firstTickOfDay(gameDay(61))) }, lowDock)).toBe(500);
  expect(dock).toBeGreaterThan(0);
});

test('forest renewal restores a tenth of the missing trees, from outside the island', () => {
  const world = fresh();
  openStocks(world, { forest: units(300) });
  const { restored } = fireOnly(world, 'forestRenewal');
  expect(restored).toBe(units(20));
  expect(balance(world, stockAccount('forest'), 'wood')).toBe(units(320));
  expect(world.ledger.at(-1)).toMatchObject({ source: 'external:renewal', destination: stockAccount('forest'), quantity: units(20) });
});

test('unmet water doubles the illness risk for 30 days', () => {
  const world = fresh();
  world.shortages.push({ tick: tick(firstTickOfDay(gameDay(50))), commodity: 'water', quantity: units(1) });
  const before = illnessChance(world);
  fireOnly(world, 'unmetWater');
  world.tick = tick(firstTickOfDay(gameDay(70)));
  expect(illnessChance(world)).toBe(before * 2);
  world.tick = tick(firstTickOfDay(gameDay(91)));
  expireEffects(world);
  expect(illnessChance(world)).toBeLessThan(before * 2);
});

test('a busy workshop saves one wood at its next cycle, and only that one', () => {
  const world = fresh();
  // Beside a staffed farm: a workshop serves farms within one cell.
  const farm = world.buildings.find((b) => b.type === 'farm' && b.assignedIds.length >= 3);
  const beside = world.map.tiles[(farm?.tileId ?? 1) - 1]?.neighbors.find((n) => n !== null && !world.buildings.some((b) => b.tileId === n));
  const workshop = add(world, 'workshop', 2, beside ?? undefined);
  world.accounts[HALL] = { ...world.accounts[HALL], wood: units(50), stone: units(50) } as never;
  fireOnly(world, 'busyWorkshop');
  const woodOn = (w: World, day: number) => w.ledger.filter((e) => e.causeId === `building:${workshop}` && e.commodity === 'wood' && dayOfTick(e.tick) === day)
    .reduce((s, e) => s + e.quantity, 0);
  const stoneOn = (w: World, day: number) => w.ledger.filter((e) => e.causeId === `building:${workshop}` && e.commodity === 'stone' && dayOfTick(e.tick) === day).length;
  runUntil(world, [], firstTickOfDay(gameDay(63)), villageRules);
  // The first cycle that ran took its stone and no wood; the next takes its wood again.
  const days = [61, 62].filter((d) => stoneOn(world, d) > 0);
  expect(days.length).toBeGreaterThan(0);
  expect(woodOn(world, days[0] ?? 0)).toBe(0);
  if (days[1] !== undefined) expect(woodOn(world, days[1])).toBe(units(1));
  expect(world.effects.some((e) => e.event === 'busyWorkshop')).toBe(false);
});
