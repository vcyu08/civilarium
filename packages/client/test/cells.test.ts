import { expect, test } from 'vitest';
import type { TileId, World } from '@civilarium/contracts';
import { addEdge, createVillage, tileIdAt } from '@civilarium/sim-core';
import { cellGroups, startingCell } from '../cells.ts';

const at = (q: number, r: number): TileId => {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error('ocean');
  return tile;
};
/** Aurel with a path from the well to the south coast. */
function village(): World {
  const world = createVillage('aurel');
  for (const r of [1, 2, 3, 4]) addEdge(world, [at(0, r), at(0, r + 1)]);
  return world;
}

test('every cell is listed once, whatever the player is doing', () => {
  for (const mode of [
    { kind: 'look', tile: null }, { kind: 'building', type: 'dock', tile: null },
    { kind: 'path', from: null, to: null }, { kind: 'path', from: at(0, 1), to: null },
  ] as const) {
    const ids = cellGroups(village(), mode).flatMap((g) => g.cells.map((c) => c.tile));
    expect(ids).toHaveLength(91);
    expect(new Set(ids).size).toBe(91);
  }
});

test('a cell is named by its place and what is there', () => {
  const [all] = cellGroups(village(), { kind: 'look', tile: null });
  expect(all?.cells.find((c) => c.tile === at(0, 0))?.name).toBe('Row 6, cell 6: Town hall');
  expect(all?.cells.find((c) => c.tile === at(0, 5))?.name).toBe('Row 11, cell 6: Grass, on the coast');
});

test('when placing a dock, cells that will take one come first, then those that only lack a path', () => {
  const [open, unreached] = cellGroups(village(), { kind: 'building', type: 'dock', tile: null });
  expect(open).toMatchObject({ title: 'Can be built here', cells: [{ tile: at(0, 5) }] });
  expect(unreached?.title).toBe('Needs a finished path first');
  expect(unreached?.cells.some((c) => c.tile === at(-1, 5))).toBe(true);
});

test('a path is offered from cells already on one, then to the neighbors by direction', () => {
  const world = village();
  const [starts] = cellGroups(world, { kind: 'path', from: null, to: null });
  expect(starts?.title).toBe('Already on a path');
  expect(starts?.cells.some((c) => c.tile === at(0, 5))).toBe(true);
  const [next] = cellGroups(world, { kind: 'path', from: at(0, 2), to: null });
  expect(next?.title).toBe('Next to the start');
  // The cells north-west and south-east of it are joined already.
  expect(next?.cells.map((c) => c.name.split(':')[0])).toEqual(['East', 'South-west', 'West', 'North-east']);
});

test('the list opens on the chosen cell, or on the best place to begin', () => {
  const world = village();
  const start = (mode: Parameters<typeof cellGroups>[1]) => startingCell(world, cellGroups(world, mode), mode);
  expect(start({ kind: 'look', tile: at(2, 0) })).toBe(at(2, 0));
  expect(start({ kind: 'look', tile: null })).toBe(at(0, 0));
  expect(start({ kind: 'building', type: 'dock', tile: null })).toBe(at(0, 5));
  expect(start({ kind: 'path', from: at(0, 2), to: null })).toBe(at(1, 2));
});
