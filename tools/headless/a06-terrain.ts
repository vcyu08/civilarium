import { allocateId, firstTickOfDay, gameDay, permille, units } from '@civilarium/contracts';
import type { BuildingId, BuildingType, TileId, World } from '@civilarium/contracts';
import {
  addEdge, auditLedger, balance, closeEdge, createVillage, fillJobs, HALL, routeBetween, runUntil, settleHousehold, tileIdAt, tilePair,
  villageRules,
} from '@civilarium/sim-core';

function same(actual: unknown, expected: unknown, what: string): void {
  if (actual !== expected) throw new Error(`${what}: expected ${String(expected)}, got ${String(actual)}`);
}

function at(q: number, r: number): TileId {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error(`no cell at ${q},${r}`);
  return tile;
}

function addBuilding(world: World, type: BuildingType, tileId: TileId): BuildingId {
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type, tileId, assignedIds: [], remainder: 0 });
  return id;
}

export const toDay = (world: World, day: number) => { runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules); };

/**
 * A06's island: a farm and a house on the far bank of the only bridge, its four farmers at full ramp. Phase 5 Task 9's
 * flood runs on the same island, so the setup is shared and A06's checks are unchanged.
 */
export function farBank() {
  const world = createVillage('aurel');
  const [landing, farmTile, houseTile] = [at(0, -3), at(-1, -3), at(1, -4)];
  addEdge(world, tilePair(at(0, -1), at(0, -2)));
  addEdge(world, tilePair(at(0, -2), landing));
  addEdge(world, tilePair(landing, farmTile));
  addEdge(world, tilePair(landing, houseTile));
  const farHouse = addBuilding(world, 'house', houseTile);
  const farm = addBuilding(world, 'farm', farmTile);
  // One more adult makes 15 adults and 21 residents. With the 3 job seekers they staff the new farm.
  settleHousehold(world, { adults: 1, children: 0 });
  fillJobs(world);
  const farmers = world.buildings.find((b) => b.id === farm)?.assignedIds ?? [];
  same(farmers.length, 4, 'far farm workers');
  // They live in the far house, so the closure leaves their walk to work alone (M05: workers walk from home), and
  // they know the work already, at full M14 ramp. The farm cell has river frontage, so under M02 it makes
  // 24 × 1.25 = 30 a day (GDD section 03; Phase 3 Task 1 recomputes these totals, by the designer's choice).
  world.citizens = world.citizens.map((c) => (farmers.includes(c.id) ? { ...c, homeId: farHouse, ramp: permille(1000) } : c));
  const bridges = world.edges.filter((e) => e.mode === 'bridge');
  const [bridge] = bridges;
  if (!bridge || bridges.length !== 1) throw new Error('needs exactly one bridge');

  const food = () => balance(world, HALL, 'food');
  const fromFarm = () => world.ledger
    .filter((e) => e.destination === HALL && (e.source === `store:building:${farm}` || e.causeId === `building:${farm}`))
    .reduce((sum, e) => sum + e.quantity, 0);
  const linked = () => routeBetween(world, farmTile, at(0, 0)) !== null;
  return { world, farm, bridge, food, fromFarm, linked };
}

/**
 * A06: close the only bridge, then reopen it (TDD section 11). A farm and a house stand on the far bank, so the
 * farm keeps working while cut off. Its food must wait there, and must arrive once the route is back.
 */
export function a06Terrain(): void {
  const { world, farm, bridge, food, fromFarm, linked } = farBank();

  // 21 residents. Both farms feed the hall for ten days: 500 + 10 * (24 + 30 - 21).
  toDay(world, 11);
  same(food(), units(830), 'food before the bridge closes');
  same(fromFarm(), units(300), 'far farm deliveries before the bridge closes');

  closeEdge(world, bridge.id, firstTickOfDay(gameDay(21)));
  same(linked(), false, 'route while closed');
  toDay(world, 21);
  same(fromFarm(), units(300), 'far farm deliveries while closed');
  same(food(), units(860), 'food while closed');
  same(balance(world, `store:building:${farm}`, 'food'), units(300), 'food waiting at the far farm');

  // The closure has run out, but routes come back only with the next graph revision, at dawn.
  same(linked(), false, 'route before dawn');
  const version = world.topologyVersion;
  toDay(world, 22);
  same(world.topologyVersion, version + 1, 'graph revision');
  same(linked(), true, 'route after reopening');
  same(fromFarm(), units(630), 'far farm deliveries after reopening');
  same(food(), units(1193), 'food after reopening');
  same(balance(world, `store:building:${farm}`, 'food'), 0, 'food left at the far farm');
  same(auditLedger(world).length, 0, 'ledger problems');
}
