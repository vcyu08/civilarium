import { firstTickOfDay, dayOfTick, gameDay, id, permille, units } from '@civilarium/contracts';
import type { BuildingId, World } from '@civilarium/contracts';
import {
  addEdge, auditLedger, balance, createVillage, fillJobs, HALL, population, post, runUntil, settleHousehold, tilePair, villageRules,
} from '@civilarium/sim-core';

function same(actual: number, expected: number, what: string): void {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}

/** The frozen fixture of TDD section 05: 24 residents and 680 food at dawn on day 361. */
export function droughtStart(): World {
  const world = createVillage('aurel');
  world.tick = firstTickOfDay(gameDay(361));
  // The two households the passive village gains by day 60, so 24 residents.
  settleHousehold(world, { adults: 1, children: 1 });
  settleHousehold(world, { adults: 1, children: 1 });
  same(population(world), 24, 'residents on day 361');
  post(world, {
    causeId: 'fixture',
    transfers: [{ source: 'external:fixture', destination: HALL, commodity: 'food', quantity: units(180) }],
  });
  same(balance(world, HALL, 'food'), units(680), 'food on day 361');
  return world;
}

/** Runs days 361 to 450 and returns the unmet food. */
export function runDrought(world: World): number {
  runUntil(world, [], firstTickOfDay(gameDay(451)), villageRules);
  same(population(world), 24, 'residents stay frozen');
  same(auditLedger(world).length, 0, 'ledger problems');
  same(world.shortages.filter((s) => s.commodity !== 'food').length, 0, 'other shortages');
  return world.shortages.reduce((sum, s) => sum + s.quantity, 0);
}

/** The same start with one staffed dock. */
export function dockedStart(): World {
  const world = droughtStart();
  const taken = new Set(world.buildings.map((b) => b.tileId));
  const hall = world.buildings.find((b) => b.type === 'hall');
  const tile = world.map.tiles.find((t) => hall && !taken.has(t.id) && t.neighbors.some((n) => n !== null && taken.has(n) && n !== hall.tileId));
  const beside = tile?.neighbors.find((n) => n !== null && taken.has(n));
  if (!tile || !beside) throw new Error('no free tile for the dock');
  // Next to the village, so no work is lost to the commute. Placement rules have their own tests.
  addEdge(world, tilePair(tile.id, beside));
  world.buildings.push({ id: id<BuildingId>(world.nextId), type: 'dock', tileId: tile.id, assignedIds: [], remainder: 0 });
  world.nextId = id(world.nextId + 1);
  // Every other place is filled, so three idle adults take the dock.
  fillJobs(world);
  const crew = world.buildings.at(-1)?.assignedIds ?? [];
  same(crew.length, 3, 'dock workers');
  // The frozen fixture's dock is fully staffed: its crew knows the work, at full M14 ramp, so under M02 it lands its
  // full 15 a day (Phase 3 Task 1, the designer's choice). A06's far farmers are set the same way.
  world.citizens = world.citizens.map((c) => (crew.includes(c.id) ? { ...c, ramp: permille(1000) } : c));
  return world;
}

/** A02: the dry season with and without one staffed dock (TDD section 11). */
export function a02Drought(): void {
  const passive = droughtStart();
  same(runDrought(passive), units(184), 'unmet food');
  same(balance(passive, HALL, 'food'), 0, 'food left');
  const first = passive.shortages[0];
  same(first ? dayOfTick(first.tick) : 0, 431, 'day stores run out');

  const docked = dockedStart();
  same(runDrought(docked), 0, 'unmet food with a dock');
  same(balance(docked, HALL, 'food'), units(1166), 'food left with a dock');
}
