import { expect, test } from 'vitest';
import { dayOfTick, firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { runUntil } from '../clock.ts';
import { stateHash } from '../hash.ts';
import { auditLedger, balance, post } from '../ledger.ts';
import { adults, idleAdults, population } from '../people.ts';
import { beds, createVillage, villageRules } from '../village.ts';
import { depart, workersAt } from './building.ts';

const hall = 'store:hall';
const residents = (world: World) => ({ adults: adults(world).length, children: population(world) - adults(world).length });
/** Runs to the dawn boundary of a day, so "after 30 days" is day 31. */
const toDay = (world: World, day: number) => runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules);
const stock = (world: World) => (['food', 'water', 'wood', 'stone', 'coins'] as const).map((c) => balance(world, hall, c));
const total = (world: World, where: (e: World['ledger'][number]) => boolean) =>
  world.ledger.filter(where).reduce((sum, e) => sum + e.quantity, 0);

test('the village starts with the GDD section 02 stock', () => {
  const world = createVillage('aurel');
  expect(stock(world)).toEqual([500_000, 160_000, 80_000, 40_000, 20_000]);
  expect(residents(world)).toEqual({ adults: 14, children: 6 });
  expect(beds(world)).toBe(24);
  expect(world.buildings.map((b) => b.type)).toEqual(world.map.sites.map((s) => s.facility));
  expect(auditLedger(world)).toEqual([]);
});

test('one day makes 24 food and 32 water, and 20 residents use 20 of each', () => {
  const world = createVillage('aurel');
  toDay(world, 2);
  expect(stock(world).slice(0, 2)).toEqual([504_000, 172_000]);
});

test('after 30 days of a farm and a well, stores match the hand calculation', () => {
  const world = createVillage('aurel');
  toDay(world, 31);
  // Food 500 + 30 * (24 - 20). Water 160 + 30 * (32 - 20) = 520, less 40 over the 480 cap. Wood 80 + 30 * 4.
  expect(stock(world)).toEqual([620_000, 480_000, 200_000, 40_000, 20_000]);
  expect(total(world, (e) => e.recipeId === 'farm')).toBe(720_000);
  expect(total(world, (e) => e.recipeId === 'well')).toBe(960_000);
  expect(total(world, (e) => e.causeId === 'daily-needs' && e.commodity === 'food')).toBe(600_000);
  const waste = world.ledger.filter((e) => e.causeId === 'storage-full');
  expect(waste.map((e) => [dayOfTick(e.tick), e.commodity, e.quantity])).toEqual([
    [27, 'water', 4_000], [28, 'water', 12_000], [29, 'water', 12_000], [30, 'water', 12_000],
  ]);
  expect(world.shortages).toEqual([]);
});

test('every change in stock traces to a ledger entry with a tick, a cause and a positive quantity', () => {
  const world = createVillage('aurel');
  for (let day = 2; day <= 91; day += 1) {
    toDay(world, day);
    expect(auditLedger(world)).toEqual([]);
  }
  const buildings = new Set(world.buildings.map((b) => `building:${b.id}`));
  for (const entry of world.ledger) {
    expect(entry.quantity).toBeGreaterThan(0);
    expect(buildings.has(entry.causeId) || ['founding', 'founders-coins', 'arrival-coins', 'daily-needs', 'storage-full', 'knowledge:hall', 'habitat', 'regrowth'].includes(entry.causeId)).toBe(true);
  }
});

test('hall storage never ends a day above its GDD section 03 caps', () => {
  const world = createVillage('aurel');
  post(world, {
    causeId: 'test-delivery',
    transfers: (['food', 'water', 'wood', 'stone'] as const).map((commodity) =>
      ({ source: 'external:test', destination: hall, commodity, quantity: units(2000) })),
  });
  toDay(world, 2);
  expect(stock(world)).toEqual([1_200_000, 480_000, 300_000, 300_000, 20_000]);
  expect(auditLedger(world)).toEqual([]);
});

test('residents eat what is left, and unmet need is recorded instead of going negative', () => {
  const world = createVillage('aurel');
  world.buildings = world.buildings.filter((b) => b.type !== 'farm');
  post(world, { causeId: 'test-loss', transfers: [{ source: hall, destination: 'external:test', commodity: 'food', quantity: units(10) }] });
  toDay(world, 27);
  // 490 food feeds 20 people for 24 days and leaves 10 for day 25.
  expect(balance(world, hall, 'food')).toBe(0);
  expect(world.shortages.map((s) => [dayOfTick(s.tick), s.commodity, s.quantity])).toEqual([[25, 'food', 10_000], [26, 'food', 20_000]]);
  expect(auditLedger(world)).toEqual([]);
});

test('a passive village holds 24 residents by day 61 and 680 food on day 361', () => {
  const world = createVillage('aurel');
  toDay(world, 30);
  expect(residents(world)).toEqual({ adults: 14, children: 6 });
  toDay(world, 31);
  expect(residents(world)).toEqual({ adults: 15, children: 7 });
  toDay(world, 61);
  expect(residents(world)).toEqual({ adults: 16, children: 8 });
  toDay(world, 361);
  // Sella came of age on day 200 (approved founders), so one child fewer and one adult more than in Phase 1.
  expect(residents(world)).toEqual({ adults: 17, children: 7 });
  expect(balance(world, hall, 'food')).toBe(680_000);
  expect(world.shortages).toEqual([]);
});

test('a passive village runs out of food on day 431 of the dry season and misses 184', () => {
  const world = createVillage('aurel');
  toDay(world, 451);
  expect(balance(world, hall, 'food')).toBe(0);
  expect(world.shortages.every((s) => s.commodity === 'food')).toBe(true);
  expect(world.shortages.map((s) => dayOfTick(s.tick))).toEqual(Array.from({ length: 20 }, (_, i) => 431 + i));
  expect(world.shortages.reduce((sum, s) => sum + s.quantity, 0)).toBe(184_000);
  expect(auditLedger(world)).toEqual([]);
});

test('a short-handed farm carries its remainder in the building and posts whole thousandths', () => {
  const world = createVillage('aurel');
  // Nobody is idle, so the open job stays open: 3 farmers, 1 at the well, 2 loggers and 4 crew.
  depart(world, [...workersAt(world, 'farm').slice(3), ...idleAdults(world).map((c) => c.id)]);
  expect(residents(world)).toEqual({ adults: 10, children: 6 });
  toDay(world, 4);
  // M14: Elara at 1.3 and two partners at 0.9 make L = 3.1, so 20.8606... a day. Three days make 62.5818...,
  // where flooring alone would give 62.580.
  expect(total(world, (e) => e.recipeId === 'farm')).toBe(Math.floor(3 * 24_000 * (3.1 / 4) ** 0.55));
  expect(world.buildings.find((b) => b.type === 'farm')?.remainder).toBeGreaterThan(0);
  expect(auditLedger(world)).toEqual([]);
});

test('a passive year repeats to the same hash', () => {
  const run = () => { const world = createVillage('seed-1'); toDay(world, 361); return stateHash(world); };
  expect(run()).toBe(run());
});
