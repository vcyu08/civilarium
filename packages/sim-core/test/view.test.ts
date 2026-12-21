import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage } from '../village.ts';
import { commutes, isDrySeason, jobsAt } from '../view.ts';
import { closeEdge } from '../edges.ts';
import { at } from './building.ts';

const farmTile = at(1, 0);

test('every worker at the farm has a route of cells from a house to the farm', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  const walks = commutes(world).filter((c) => c.building === farm?.id);
  expect(walks.map((c) => c.worker)).toEqual([0, 1, 2, 3]);
  expect(walks.map((c) => c.citizen)).toEqual(farm?.assignedIds);
  const houses = world.buildings.filter((b) => b.type === 'house').map((b) => b.tileId);
  for (const { tiles } of walks) {
    expect(houses).toContain(tiles[0]);
    expect(tiles.slice(1)).toEqual([at(0, 0), farmTile]);
  }
});

test('the founding farmers walk from houses A and B, where they live', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  const starts = commutes(world).filter((c) => c.building === farm?.id).map((c) => c.tiles[0]);
  const [a, b] = world.buildings.filter((h) => h.type === 'house').map((h) => h.tileId);
  expect(starts).toEqual([a, a, b, b]);
});

test('a worker with no route has no commute', () => {
  const world = createVillage('aurel');
  const edge = world.edges.find((e) => e.endpoints.includes(farmTile));
  if (!edge) throw new Error('the farm has no path');
  closeEdge(world, edge.id, firstTickOfDay(gameDay(9)));
  const farm = world.buildings.find((b) => b.type === 'farm');
  expect(commutes(world).some((c) => c.building === farm?.id)).toBe(false);
});

test('the dry season shows on days 361 to 450', () => {
  const world = createVillage('aurel');
  const on = (day: number) => isDrySeason({ ...world, tick: firstTickOfDay(gameDay(day)) });
  expect([360, 361, 450, 451].map(on)).toEqual([false, true, true, false]);
});

test('jobs come from the recipes', () => {
  expect([jobsAt('farm'), jobsAt('dock'), jobsAt('house')]).toEqual([4, 3, 0]);
});
