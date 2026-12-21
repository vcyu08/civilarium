import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay, permille, units } from '@civilarium/contracts';
import type { BuildingId, BuildingType, ResearchId, TileId, World } from '@civilarium/contracts';
import {
  addEdge, auditLedger, balance, cells, createVillage, HALL, hexDistance, judge, runUntil, runWorkshops, seatsAt,
  stockReport, tilePair, villageRules, workshopFarms,
} from '../index.ts';

// Phase 3 Task 5: the granary, market, workshop and clinic (GDD section 03).

const learn = (world: World, ...projects: ResearchId[]) => {
  for (const project of projects) world.discoveries.push({ project, tick: world.tick });
};
const farmOf = (world: World) => {
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  return farm;
};
const taken = (world: World) => new Set<TileId>(world.buildings.map((b) => b.tileId));
const open = (world: World, tile: TileId) => !taken(world).has(tile) && world.map.tiles[tile - 1]?.terrain !== 'rock';

/** Puts a building on a cell, joined by a path to `from`, staffed by idle adults at full ramp. */
function staffed(world: World, type: BuildingType, tileId: TileId, from: TileId, workers: number) {
  addEdge(world, tilePair(from, tileId));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const crew = world.citizens.filter((c) => c.status === 'living' && c.workplaceId === null && c.name !== 'Yara').slice(0, workers).map((c) => c.id);
  world.buildings.push({ id, type, tileId, assignedIds: crew, remainder: 0 });
  world.citizens = world.citizens.map((c) => (crew.includes(c.id) ? { ...c, workplaceId: id, ramp: permille(1000) } : c));
  return id;
}
const harvest = (world: World, day: number) => world.ledger
  .filter((e) => e.recipeId === 'farm' && e.tick >= firstTickOfDay(gameDay(day)) && e.tick < firstTickOfDay(gameDay(day + 1)))
  .reduce((s, e) => s + e.quantity, 0);
const runDay = (world: World, day: number) => { runUntil(world, [], firstTickOfDay(gameDay(day + 1)), villageRules); };

test('each new building can be placed only after its discovery', () => {
  const world = createVillage('aurel');
  // Every founding cell beside a path is taken, so lay one path from a building to a free cell first.
  const pair = world.buildings.flatMap((b) => (world.map.tiles[b.tileId - 1]?.neighbors ?? [])
    .flatMap((n) => (n !== null && open(world, n) ? [[b.tileId, n] as const] : [])))[0];
  if (!pair) throw new Error('no free cell');
  addEdge(world, tilePair(pair[0], pair[1]));
  const verdict = (recipe: BuildingType) => {
    const site = world.map.tiles.find((t) => judge(world, { type: 'PlaceBuilding', seq: 1, tick: world.tick, recipe: recipe as never, tileId: t.id, tileRevision: world.tileRevisions[t.id - 1] ?? 0 }).ok);
    if (site) return 'ok';
    const any = judge(world, { type: 'PlaceBuilding', seq: 1, tick: world.tick, recipe: recipe as never, tileId: pair[1], tileRevision: world.tileRevisions[pair[1] - 1] ?? 0 });
    return any.ok ? 'ok' : any.reason;
  };
  const unlocks: [ResearchId, BuildingType][] = [['pottery', 'granary'], ['currency', 'market'], ['tools', 'workshop'], ['sanitation', 'clinic']];
  for (const [project, type] of unlocks) {
    expect(verdict(type)).toBe('needs-technology');
    learn(world, project);
    expect(verdict(type)).toBe('ok');
  }
});

test('a granary adds 1,800 food storage, so the hall keeps food above 1,200', () => {
  const world = createVillage('aurel');
  expect(stockReport(world, 'food').capacity).toBe(units(1200));
  world.accounts[HALL] = { ...world.accounts[HALL], food: units(1500) } as never;
  const site = world.map.tiles.find((t) => open(world, t.id));
  if (!site) throw new Error('no free cell');
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'granary', tileId: site.id, assignedIds: [], remainder: 0 });
  expect(stockReport(world, 'food').capacity).toBe(units(3000));
  runDay(world, 1);
  // 1,500 + 24 harvested − 20 eaten, all kept.
  expect(balance(world, HALL, 'food')).toBe(units(1504));
  expect(world.ledger.some((e) => e.causeId === 'storage-full' && e.commodity === 'food')).toBe(false);
});

test('a staffed workshop takes 1 wood and 1 stone a day and raises its neighbouring farm from 24 to 27.6', () => {
  const plain = createVillage('aurel');
  const shop = createVillage('aurel');
  learn(shop, 'tools');
  const farm = farmOf(shop);
  const site = shop.map.tiles[farm.tileId - 1]?.neighbors.find((n): n is TileId => n !== null && open(shop, n));
  if (!site) throw new Error('no free cell beside the farm');
  const id = staffed(shop, 'workshop', site, farm.tileId, 2);
  expect(seatsAt(shop.buildings.find((b) => b.id === id) ?? farm)).toBe(2);
  runDay(plain, 1);
  runDay(shop, 1);
  expect([harvest(plain, 1), harvest(shop, 1)]).toEqual([units(24), units(27.6)]);
  const inputs = shop.ledger.filter((e) => e.causeId === `building:${id}`);
  expect(inputs.map((e) => [e.source, e.destination, e.commodity, e.quantity])).toEqual([
    [HALL, 'external:workshop', 'wood', units(1)], [HALL, 'external:workshop', 'stone', units(1)],
  ]);
  // Only what the workshop took and the farm's extra 3.6 differ between the two days' stores.
  expect(balance(shop, HALL, 'stone')).toBe(balance(plain, HALL, 'stone') - units(1));
  expect(auditLedger(shop)).toEqual([]);
});

test('without its wood the workshop takes nothing and boosts nothing', () => {
  const world = createVillage('aurel');
  learn(world, 'tools');
  const farm = farmOf(world);
  const site = world.map.tiles[farm.tileId - 1]?.neighbors.find((n): n is TileId => n !== null && open(world, n));
  if (!site) throw new Error('no free cell beside the farm');
  const id = staffed(world, 'workshop', site, farm.tileId, 2);
  world.accounts[HALL] = { ...world.accounts[HALL], wood: units(0.5) } as never;
  expect(runWorkshops(world).size).toBe(0);
  expect(world.ledger.some((e) => e.causeId === `building:${id}`)).toBe(false);
});

test('Guilds: a workshop reaches a farm two cells away, for 2 wood and 2 stone', () => {
  const world = createVillage('aurel');
  learn(world, 'tools');
  const farm = farmOf(world);
  const from = cells[farm.tileId - 1];
  const far = world.map.tiles.find((t) => open(world, t.id) && from && hexDistance(from, cells[t.id - 1] ?? from) === 2
    && world.map.tiles[t.id - 1]?.neighbors.some((n) => n !== null && world.buildings.some((b) => b.tileId === n)));
  if (!far) throw new Error('no free cell two from the farm beside a building');
  const next = world.map.tiles[far.id - 1]?.neighbors.find((n) => n !== null && world.buildings.some((b) => b.tileId === n)) as TileId;
  const id = staffed(world, 'workshop', far.id, next, 2);
  expect(workshopFarms(world, id)).toEqual([]);
  learn(world, 'roads', 'currency', 'guilds');
  expect(workshopFarms(world, id)).toEqual([farm.id]);
  expect(runWorkshops(world).get(farm.id)).toBe(1150);
  expect(world.ledger.filter((e) => e.causeId === `building:${id}`).map((e) => e.quantity)).toEqual([units(2), units(2)]);
});

test('a workshop boosts at most three farms', () => {
  const world = createVillage('aurel');
  learn(world, 'tools');
  const centre = world.map.tiles.find((t) => open(world, t.id) && (t.neighbors.filter((n) => n !== null && open(world, n)).length >= 4));
  if (!centre) throw new Error('no open centre');
  const id = staffed(world, 'workshop', centre.id, centre.neighbors.find((n) => n !== null) as TileId, 0);
  for (const n of centre.neighbors.filter((x): x is TileId => x !== null && open(world, x)).slice(0, 4)) {
    const { id: farmId, cursor } = allocateId<BuildingId>(world.nextId);
    world.nextId = cursor;
    world.buildings.push({ id: farmId, type: 'farm', tileId: n, assignedIds: [], remainder: 0 });
  }
  expect(workshopFarms(world, id)).toHaveLength(3);
});

test('the market has two places and, until its matching arrives, moves nothing', () => {
  const world = createVillage('aurel');
  learn(world, 'tools', 'writing', 'currency');
  const farm = farmOf(world);
  const site = world.map.tiles[farm.tileId - 1]?.neighbors.find((n): n is TileId => n !== null && open(world, n));
  if (!site) throw new Error('no free cell beside the farm');
  const id = staffed(world, 'market', site, farm.tileId, 2);
  expect(seatsAt(world.buildings.find((b) => b.id === id) ?? farm)).toBe(2);
  runDay(world, 1);
  expect(world.ledger.some((e) => e.causeId === `building:${id}`)).toBe(false);
});
