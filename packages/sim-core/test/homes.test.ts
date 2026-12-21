import { expect, test } from 'vitest';
import { recipes } from '@civilarium/content';
import { allocateId, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { BuildingId, TileId, World } from '@civilarium/contracts';
import { runUntil } from '../clock.ts';
import { commuteShare, workMinutes } from '../commute.ts';
import { dailyOutput, LABOR_PER_MINUTE } from '../production.ts';
import { routeBetween } from '../routes.ts';
import { commutes } from '../view.ts';
import { villageRules } from '../village.ts';
import { at, village } from './building.ts';

const farmTile = at(1, 0);
const farOff = at(0, 4);

/** Puts a house on a cell of the path to the south coast, as if built there. */
function farHouse(world: World): BuildingId {
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'house', tileId: farOff, assignedIds: [], remainder: 0 });
  return id;
}

const moveHome = (world: World, name: number, homeId: BuildingId) => {
  world.citizens = world.citizens.map((c, i) => (i === name ? { ...c, homeId } : c));
};
const farmOutput = (world: World): number => {
  const farm = world.buildings.find((b) => b.type === 'farm');
  return world.ledger.find((e) => e.causeId === `building:${farm?.id ?? 0}`)?.quantity ?? 0;
};

test('M05 work minutes: a nine-hour day away, eight at work, never below nothing', () => {
  expect([0, 60, 120, 200, 540, 900].map(workMinutes)).toEqual([480, 480, 420, 340, 0, 0]);
  expect(workMinutes(Infinity)).toBe(0);
  expect(workMinutes(120) / 480).toBe(commuteShare(120));
});

test('a farmer moved to a farther house loses the commute share M05 predicts', () => {
  const world = village();
  const minutes = routeBetween(world, farOff, farmTile)?.minutes ?? 0;
  const share = commuteShare(2 * minutes);
  expect(share).toBeLessThan(1);
  // Joss is the third founder. The other three farmers still lose nothing to their walk. M14 weighs his share by
  // his skill of 0.9, beside Elara's 1.3 and the other two partners' 0.9.
  moveHome(world, 2, farHouse(world));
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  expect(farmOutput(world)).toBe(Math.floor(24_000 * ((3.1 + 0.9 * share) / 4) ** 0.55));
});

test('a flat recipe loses output in step with its workers average share', () => {
  const day = gameDay(1);
  expect(dailyOutput(recipes.dock, 3, day, 0, (480 + 480 + 420) * LABOR_PER_MINUTE).quantity).toBe(15_000 * 1380 / 1440);
  expect(dailyOutput(recipes.dock, 3, day, 0).quantity).toBe(15_000);
});

test('every worker walks from their own home', () => {
  const world = village();
  const house = farHouse(world);
  moveHome(world, 2, house);
  const farm = world.buildings.find((b) => b.type === 'farm');
  const homes = new Map(world.buildings.map((b) => [b.id, b.tileId]));
  const walks = commutes(world).filter((c) => c.building === farm?.id);
  const expected = (farm?.assignedIds ?? []).map((cid) => homes.get(world.citizens.find((c) => c.id === cid)?.homeId ?? (0 as BuildingId)));
  expect(walks.map((w) => w.tiles[0])).toEqual(expected);
  expect(walks.map((w) => w.tiles[0])).toContain(farOff);
  expect(walks.every((w) => w.tiles.at(-1) === farmTile)).toBe(true);
});

test('the construction crew is not drawn walking to the hall; it walks to its sites', () => {
  const world = village();
  const hall = world.buildings.find((b) => b.type === 'hall');
  expect(commutes(world).some((c) => c.building === hall?.id)).toBe(false);
});

test('a worker whose home has no route to work does no work there', () => {
  const world = village();
  const island = at(-1, -3) as TileId;
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'house', tileId: island, assignedIds: [], remainder: 0 });
  for (const farmer of [0, 1, 2, 3]) moveHome(world, farmer, id);
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  expect(farmOutput(world)).toBe(0);
});
