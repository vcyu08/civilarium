import { firstTickOfDay, dayOfTick, gameDay, id, units } from '@civilarium/contracts';
import type { BuildingId, World } from '@civilarium/contracts';
import { auditLedger, balance, createVillage, HALL, post, runUntil, villageRules } from '@civilarium/sim-core';

function same(actual: number, expected: number, what: string): void {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}

/** The frozen fixture of TDD section 05: 24 residents and 680 food at dawn on day 361. */
function droughtStart(): World {
  const world = createVillage('aurel');
  world.tick = firstTickOfDay(gameDay(361));
  world.residents = { adults: 16, children: 8 };
  post(world, {
    causeId: 'fixture',
    transfers: [{ source: 'external:fixture', destination: HALL, commodity: 'food', quantity: units(180) }],
  });
  same(balance(world, HALL, 'food'), units(680), 'food on day 361');
  return world;
}

/** Runs days 361 to 450 and returns the unmet food. */
function runDrought(world: World): number {
  runUntil(world, [], firstTickOfDay(gameDay(451)), villageRules);
  same(world.residents.adults + world.residents.children, 24, 'residents stay frozen');
  same(auditLedger(world).length, 0, 'ledger problems');
  same(world.shortages.filter((s) => s.commodity !== 'food').length, 0, 'other shortages');
  return world.shortages.reduce((sum, s) => sum + s.quantity, 0);
}

/** A02: the dry season with and without one staffed dock (TDD section 11). */
export function a02Drought(): void {
  const passive = droughtStart();
  same(runDrought(passive), units(184), 'unmet food');
  same(balance(passive, HALL, 'food'), 0, 'food left');
  const first = passive.shortages[0];
  same(first ? dayOfTick(first.tick) : 0, 431, 'day stores run out');

  const docked = droughtStart();
  const tile = docked.map.tiles.find((t) => !docked.map.sites.some((s) => s.tileId === t.id));
  if (!tile) throw new Error('no free tile for the dock');
  // Output does not depend on the tile. Placement rules are Task 8's subject.
  docked.buildings.push({ id: id<BuildingId>(docked.nextId), type: 'dock', tileId: tile.id, workers: 3, remainder: 0 });
  docked.nextId = id(docked.nextId + 1);
  same(runDrought(docked), 0, 'unmet food with a dock');
  same(balance(docked, HALL, 'food'), units(1166), 'food left with a dock');
}
