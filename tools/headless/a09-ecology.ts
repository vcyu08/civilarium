import { firstTickOfDay, gameDay, id, permille, units } from '@civilarium/contracts';
import type { BuildingId, World } from '@civilarium/contracts';
import {
  addEdge, auditLedger, balance, createVillage, fillJobs, openStocks, runUntil, settleHousehold, stockAccount, tilePair, villageRules,
} from '@civilarium/sim-core';

function same(actual: number, expected: number, what: string): void {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}

/**
 * A09's start (TDD section 11): fish at 500 and two staffed docks beside the village, each crew knowing the work at full
 * M14 ramp, so each lands its reference 15 fish a day, as A02's dock does.
 */
export function twoDocks(fish = units(500), docks = 2): World {
  const world = createVillage('aurel');
  openStocks(world, { fish });
  // Six more adults, so both docks fill without emptying another workplace.
  for (let i = 0; i < 3; i += 1) settleHousehold(world, { adults: 2, children: 0 });
  for (let dock = 0; dock < docks; dock += 1) {
    // Beside a house, so no work is lost to the commute. Placement rules have their own tests.
    const taken = new Set(world.buildings.map((b) => b.tileId));
    const houses = new Set(world.buildings.filter((b) => b.type === 'house').map((b) => b.tileId));
    const tile = world.map.tiles.find((t) => !taken.has(t.id) && t.neighbors.some((n) => n !== null && houses.has(n)));
    const beside = tile?.neighbors.find((n) => n !== null && houses.has(n));
    if (!tile || !beside) throw new Error('no free tile for a dock');
    addEdge(world, tilePair(tile.id, beside));
    world.buildings.push({ id: id<BuildingId>(world.nextId), type: 'dock', tileId: tile.id, assignedIds: [], remainder: 0 });
    world.nextId = id(world.nextId + 1);
  }
  fillJobs(world);
  const crews = world.buildings.filter((b) => b.type === 'dock').map((b) => b.assignedIds);
  for (const crew of crews) same(crew.length, 3, 'dock workers');
  const crew = new Set(crews.flat());
  world.citizens = world.citizens.map((c) => (crew.has(c.id) ? { ...c, ramp: permille(1000), skill: { ...c.skill, fishing: permille(1000) } } : c));
  return world;
}

const fishAfterOneDay = (world: World): number => {
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  same(auditLedger(world).length, 0, 'ledger problems');
  return balance(world, stockAccount('fish'), 'food');
};

/** A09: after one day the stock is 490 (500 + 20 grown − 30 caught), and reversing the cell order changes nothing. */
export function a09Ecology(): void {
  const world = twoDocks();
  same(fishAfterOneDay(world), units(490), 'fish after one day');
  const caught = world.ledger.filter((e) => e.source === stockAccount('fish') && e.causeId.startsWith('building:'));
  same(caught.reduce((s, e) => s + e.quantity, 0), units(30), 'fish caught');
  const reversed = twoDocks();
  reversed.buildings = [...reversed.buildings].reverse();
  same(fishAfterOneDay(reversed), units(490), 'fish after one day, in reverse order');
}
