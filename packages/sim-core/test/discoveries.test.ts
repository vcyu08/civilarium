import { expect, test } from 'vitest';
import { recipeOf, workday } from '@civilarium/content';
import { allocateId, firstTickOfDay, gameDay, tick, units } from '@civilarium/contracts';
import type { BuildingId, BuildingType, ResearchId, TileId, World } from '@civilarium/contracts';
import {
  addEdge, addKnowledge, balance, dryOutlook, bonusAt, buildOptions, createVillage, dailyOutput, HALL, judge, LABOR_PER_MINUTE, recipeIn,
  routeBetween, runUntil, stockReport, tilePair, villageRules,
} from '../index.ts';

// Phase 3 Task 4: each discovery's effect changes one number by the amount GDD section 04 states.

const learn = (world: World, ...projects: ResearchId[]) => {
  for (const project of projects) world.discoveries.push({ project, tick: world.tick });
};
const madeOnDay = (world: World, type: BuildingType, day: number) => {
  const building = world.buildings.find((b) => b.type === type);
  return world.ledger.filter((e) => e.causeId === `building:${building?.id}` && e.recipeId === type
    && e.tick >= firstTickOfDay(gameDay(day)) && e.tick < firstTickOfDay(gameDay(day + 1))).reduce((s, e) => s + e.quantity, 0);
};
const runDay = (world: World, day: number) => { runUntil(world, [], firstTickOfDay(gameDay(day + 1)), villageRules); };

/** A building's day at full staffing and full ramp on Aurel, as M02 gives it with this world's discoveries. */
function fullDay(world: World, type: 'dock' | 'quarry', tileId: TileId): number {
  const recipe = recipeOf(type);
  if (!recipe) throw new Error(`no recipe for ${type}`);
  return dailyOutput(recipeIn(world, recipe), recipe.jobs, gameDay(1), 0, recipe.jobs * workday.workMinutes * LABOR_PER_MINUTE,
    bonusAt(world, type, recipe, tileId)).quantity;
}

test('Nets: a full dock lands 18 instead of 15', () => {
  const world = createVillage('aurel');
  expect(fullDay(world, 'dock', 37 as TileId)).toBe(units(15));
  learn(world, 'nets');
  expect(fullDay(world, 'dock', 37 as TileId)).toBe(units(18));
});

test('Tools: a full quarry makes 3.3 instead of 3', () => {
  const world = createVillage('aurel');
  expect(fullDay(world, 'quarry', 59 as TileId)).toBe(units(3));
  learn(world, 'tools');
  expect(fullDay(world, 'quarry', 59 as TileId)).toBe(units(3.3));
});

test('Tools, Pottery, Writing, Currency and Sanitation each open their building, and only theirs', () => {
  const world = createVillage('aurel');
  const locked = () => buildOptions(world).filter((o) => o.technology !== null).map((o) => o.type);
  expect(locked()).toEqual(['granary', 'market', 'school', 'workshop', 'clinic']);
  const opens: [ResearchId, string][] = [['tools', 'workshop'], ['pottery', 'granary'], ['writing', 'school'], ['currency', 'market'], ['sanitation', 'clinic']];
  for (const [project, building] of opens) {
    const before = locked();
    learn(world, project);
    expect(before.filter((type) => !locked().includes(type))).toEqual([building]);
  }
  // And the engine agrees: a school is accepted on an open cell beside a path with Writing, and refused without it.
  const place = (t: { id: TileId }) => judge(world, { type: 'PlaceBuilding', seq: 1, tick: world.tick, recipe: 'school', tileId: t.id, tileRevision: world.tileRevisions[t.id - 1] ?? 0 });
  // Every founding cell beside a path is taken, so lay one path from a building to a free cell first.
  const taken = new Set<TileId>(world.buildings.map((b) => b.tileId));
  const free = world.buildings.flatMap((b) => (world.map.tiles[b.tileId - 1]?.neighbors ?? [])
    .flatMap((n) => (n !== null && !taken.has(n) && world.map.tiles[n - 1]?.terrain !== 'rock' ? [[b.tileId, n] as const] : [])))[0];
  if (!free) throw new Error('no free cell beside a building');
  addEdge(world, tilePair(free[0], free[1]));
  const site = world.map.tiles.find((t) => place(t).ok);
  if (!site) throw new Error('no open site for a school');
  world.discoveries = world.discoveries.filter((d) => d.project !== 'writing');
  expect(place(site)).toEqual({ ok: false, reason: 'needs-technology' });
});

test('Ledgers and Archives change nothing in the ledger (Phase 3 decision 9; Ledgers acts through the tax band)', () => {
  const plain = createVillage('aurel');
  const learned = createVillage('aurel');
  learn(learned, 'ledgers', 'archives');
  runDay(plain, 1);
  runDay(learned, 1);
  expect(learned.ledger).toEqual(plain.ledger);
});

test('Forestry changes only the forest\'s regrowth: 0.048 × 400 × 0.2 = 3.84 wood on day 1 instead of 3.2 (Phase 5 Task 3)', () => {
  const plain = createVillage('aurel');
  const learned = createVillage('aurel');
  learn(learned, 'forestry');
  runDay(plain, 1);
  runDay(learned, 1);
  const forest = (e: { destination: string }) => e.destination === 'store:stock:forest' && 'causeId' in e && (e as { causeId: string }).causeId === 'regrowth';
  expect(plain.ledger.filter(forest).map((e) => e.quantity)).toEqual([units(3) + 200]);
  expect(learned.ledger.filter(forest).map((e) => e.quantity)).toEqual([units(3) + 840]);
  expect(learned.ledger.filter((e) => !forest(e))).toEqual(plain.ledger.filter((e) => !forest(e)));
});

test('Cisterns: the hall stores 720 water instead of 480', () => {
  const world = createVillage('aurel');
  expect(stockReport(world, 'water').capacity).toBe(units(480));
  learn(world, 'cisterns');
  expect(stockReport(world, 'water').capacity).toBe(units(720));
  // And the store keeps it: 30 days of 32 − 20 from 160 is 520, all kept now.
  runUntil(world, [], firstTickOfDay(gameDay(31)), villageRules);
  expect(balance(world, HALL, 'water')).toBe(units(520));
});

test('Roads: every path is paved, so the walk from a house to the well halves', () => {
  const world = createVillage('aurel');
  const house = world.buildings.find((b) => b.type === 'house');
  const well = world.buildings.find((b) => b.type === 'well');
  if (!house || !well) throw new Error('no house or well');
  const before = routeBetween(world, house.tileId, well.tileId)?.minutes ?? 0;
  expect(before).toBeGreaterThan(0);
  world.research = 'roads';
  learn(world, 'tools', 'pottery', 'nets');
  addKnowledge(world, 'test', 'external:test', units(35));
  runDay(world, 1);
  expect(world.discoveries.at(-1)?.project).toBe('roads');
  expect(routeBetween(world, house.tileId, well.tileId)?.minutes).toBe(before / 2);
  expect(world.edges.filter((e) => e.mode === 'path').every((e) => e.costMinutes === 5)).toBe(true);
});

test('Irrigation: a farm yields 30 instead of 24 for 4 water a day', () => {
  const plain = createVillage('aurel');
  const watered = createVillage('aurel');
  learn(watered, 'irrigation');
  runDay(plain, 1);
  runDay(watered, 1);
  expect([madeOnDay(plain, 'farm', 1), madeOnDay(watered, 'farm', 1)]).toEqual([units(24), units(30)]);
  expect(balance(plain, HALL, 'water') - balance(watered, HALL, 'water')).toBe(units(4));
  expect(watered.ledger.filter((e) => e.destination === 'external:irrigation').map((e) => e.quantity)).toEqual([units(4)]);
});

test('Irrigation waits for water beyond the day\'s need', () => {
  const world = createVillage('aurel');
  learn(world, 'irrigation');
  // 20 residents need 20 water; the well's 32 arrive at day close. With 0 in store and the well gone, nothing is spare.
  world.buildings = world.buildings.filter((b) => b.type !== 'well');
  world.accounts[HALL] = { ...world.accounts[HALL], water: 0 } as never;
  runDay(world, 1);
  expect(madeOnDay(world, 'farm', 1)).toBe(units(24));
});

test('Academy: a full school makes 3 knowledge a day instead of 2', () => {
  const make = (academy: boolean) => {
    const world = createVillage('aurel');
    const { id, cursor } = allocateId<BuildingId>(world.nextId);
    world.nextId = cursor;
    const teachers = world.citizens.filter((c) => ['Bram', 'Nell'].includes(c.name)).map((c) => c.id);
    world.buildings.push({ id, type: 'school', tileId: 37 as TileId, assignedIds: teachers, remainder: 0 });
    world.citizens = world.citizens.map((c) => (teachers.includes(c.id) ? { ...c, workplaceId: id } : c));
    if (academy) learn(world, 'tools', 'writing', 'academy');
    runDay(world, 1);
    return world.ledger.filter((e) => e.causeId === `building:${id}` && e.commodity === 'knowledge').reduce((s, e) => s + e.quantity, 0);
  };
  expect([make(false), make(true)]).toEqual([units(2), units(3)]);
});

test('Crop rotation: the dry-season farm keeps 19.2 instead of 14.4', () => {
  const plain = createVillage('aurel');
  const rotated = createVillage('aurel');
  learn(rotated, 'cropRotation');
  for (const world of [plain, rotated]) {
    world.tick = tick(firstTickOfDay(gameDay(361)));
    runDay(world, 361);
  }
  expect([madeOnDay(plain, 'farm', 361), madeOnDay(rotated, 'farm', 361)]).toEqual([units(14.4), units(19.2)]);
  // The dry-season warning counts the same: a farm loses 4.8 a day instead of 9.6.
  const fresh = [createVillage('aurel'), createVillage('aurel')] as const;
  learn(fresh[1], 'cropRotation');
  const [a, b] = fresh.map((w) => {
    w.tick = tick(firstTickOfDay(gameDay(340)));
    runDay(w, 340);
    return dryOutlook(w)?.gap ?? 0;
  });
  expect((a ?? 0) - (b ?? 0)).toBe(90 * units(4.8));
});
