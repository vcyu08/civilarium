import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay, permille, units } from '@civilarium/contracts';
import type { BuildingId, TileId, World } from '@civilarium/contracts';
import { SEAM } from '@civilarium/content';
import { addEdge, auditLedger, balance, createVillage, post, runUntil, seamLeft, tilePair, villageRules } from '../index.ts';

// Phase 3 Task 2: quarry seams (GDD section 03: "Finite seams"; Phase 3 decision 3).

const QUARRY_TILE = 59 as TileId;

/**
 * Aurel with a quarry at cell 59, between rock cells 60 and 69, worked by two average quarriers at full ramp who live
 * in the house at cell 56, three edges away, so their round trip is an hour and costs no work (M05).
 */
function quarried(): { world: World; quarry: BuildingId } {
  const world = createVillage('aurel');
  // The shortest way over the map's cells from the house at cell 56, laid as paths.
  const from = new Map<TileId, TileId>([[56 as TileId, 56 as TileId]]);
  for (const queue: TileId[] = [56 as TileId]; queue.length > 0 && !from.has(QUARRY_TILE);) {
    const here = queue.shift() as TileId;
    for (const next of world.map.tiles[here - 1]?.neighbors ?? []) {
      if (next !== null && !from.has(next) && world.map.tiles[next - 1]?.terrain !== 'rock') { from.set(next, here); queue.push(next); }
    }
  }
  for (let cell = QUARRY_TILE; cell !== 56; cell = from.get(cell) as TileId) addEdge(world, tilePair(from.get(cell) as TileId, cell));
  const house = world.buildings.find((b) => b.tileId === 56)?.id ?? null;
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const idle = world.citizens.filter((c) => c.status === 'living' && c.workplaceId === null && ['Bram', 'Nell'].includes(c.name)).map((c) => c.id);
  world.buildings.push({ id, type: 'quarry', tileId: QUARRY_TILE, assignedIds: idle, remainder: 0 });
  world.citizens = world.citizens.map((c) => (idle.includes(c.id) ? { ...c, workplaceId: id, homeId: house, ramp: permille(1000), skill: { ...c.skill, quarrying: permille(1000) } } : c));
  return { world, quarry: id };
}
const day = (world: World, n: number) => { runUntil(world, [], firstTickOfDay(gameDay(n + 1)), villageRules); };
const taken = (world: World, quarry: BuildingId) => world.ledger
  .filter((e) => e.causeId === `building:${quarry}` && e.commodity === 'stone').reduce((sum, e) => sum + e.quantity, 0);

test('a quarry opens the seams of its rock neighbours and takes its stone from them, in the ledger', () => {
  const { world, quarry } = quarried();
  expect(seamLeft(world, quarry)).toEqual({ left: units(1200), total: units(1200) });
  day(world, 1);
  const entries = world.ledger.filter((e) => e.causeId === `building:${quarry}`);
  expect(entries.map((e) => [e.source, e.quantity])).toEqual([['store:seam:60', units(3)]]);
  expect(world.ledger.filter((e) => e.source === 'external:geology').map((e) => [e.destination, e.quantity]))
    .toEqual([['store:seam:60', SEAM.perRockCell], ['store:seam:69', SEAM.perRockCell]]);
  expect(seamLeft(world, quarry)).toEqual({ left: units(1197), total: units(1200) });
  expect(auditLedger(world)).toEqual([]);
});

test('output falls with the share of the seam left: a quarter left gives 3 × 0.25^0.4', () => {
  const { world, quarry } = quarried();
  day(world, 1);
  // Move three quarters of what is left out of the ground, as if long worked, so 300 of 1,200 remain.
  const left = balance(world, 'store:seam:60', 'stone') + balance(world, 'store:seam:69', 'stone');
  post(world, { causeId: 'test', transfers: [
    { source: 'store:seam:60', destination: 'external:test', commodity: 'stone', quantity: units(597) },
    { source: 'store:seam:69', destination: 'external:test', commodity: 'stone', quantity: units(300) },
  ] });
  expect(left - units(897)).toBe(units(300));
  const before = taken(world, quarry);
  day(world, 2);
  expect(taken(world, quarry) - before).toBe(Math.floor(3000 * 0.25 ** 0.4));
});

test('a seam runs out on the day the arithmetic says, and the quarry says so', () => {
  const { world, quarry } = quarried();
  day(world, 1);
  // 0.2 stone left: day 2 takes 3000 × (200/1,200,000)^0.4 = 92.44, so 92; day 3 takes 72.247 of the 108 left, so 72
  // (with the carried 0.44 and 0.247 still under one); on day 4, 3000 × (36/1,200,000)^0.4 = 46.555 is more than the
  // 36 left, so it takes the rest, and day 5 takes nothing.
  post(world, { causeId: 'test', transfers: [
    { source: 'store:seam:60', destination: 'external:test', commodity: 'stone', quantity: units(597) },
    { source: 'store:seam:69', destination: 'external:test', commodity: 'stone', quantity: 599_800 as never },
  ] });
  expect(seamLeft(world, quarry).left).toBe(200);
  const daily: number[] = [];
  for (let n = 2; n <= 5; n += 1) {
    const before = taken(world, quarry);
    day(world, n);
    daily.push(taken(world, quarry) - before);
  }
  expect(daily).toEqual([92, 72, 36, 0]);
  expect(seamLeft(world, quarry).left).toBe(0);
  expect(auditLedger(world)).toEqual([]);
});
