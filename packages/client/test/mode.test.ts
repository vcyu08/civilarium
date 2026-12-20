import { expect, test } from 'vitest';
import type { TileId, World } from '@civilarium/contracts';
import { createVillage, tileIdAt } from '@civilarium/sim-core';
import { afterBuilding, draftOf, tapTile } from '../mode.ts';
import type { Mode } from '../mode.ts';

const at = (q: number, r: number): TileId => {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error('ocean');
  return tile;
};
const world: World = createVillage('aurel');
const tap = (mode: Mode, tile: TileId | null) => tapTile(world, mode, tile);

test('without a tool, a tap inspects a cell and a tap on the sea closes the panel', () => {
  expect(tap({ kind: 'look', tile: null }, at(0, 0))).toEqual({ kind: 'look', tile: at(0, 0) });
  expect(tap({ kind: 'food' }, at(0, 0))).toEqual({ kind: 'look', tile: at(0, 0) });
  expect(tap({ kind: 'look', tile: at(0, 0) }, null)).toEqual({ kind: 'look', tile: null });
});

test('with a building chosen, taps move the preview and nothing is sent until then', () => {
  const chosen: Mode = { kind: 'building', type: 'dock', tile: null };
  expect(draftOf(world, chosen)).toBeNull();
  const placed = tap(chosen, at(0, 5));
  expect(draftOf(world, placed)).toEqual({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
  expect(tap(placed, null)).toEqual(placed);
});

test('a path needs two neighboring cells, and carries on from where it ended', () => {
  let mode: Mode = tap({ kind: 'path', from: null, to: null }, at(0, 1));
  expect(mode).toEqual({ kind: 'path', from: at(0, 1), to: null });
  mode = tap(mode, at(0, 2));
  expect(draftOf(world, mode)).toEqual({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
  expect(afterBuilding(mode)).toEqual({ kind: 'path', from: at(0, 2), to: null });
});

test('tapping far from a path start begins again there, and tapping the start clears it', () => {
  const started: Mode = { kind: 'path', from: at(0, 1), to: null };
  expect(tap(started, at(3, 0))).toEqual({ kind: 'path', from: at(3, 0), to: null });
  expect(tap(started, at(0, 1))).toEqual({ kind: 'path', from: null, to: null });
});

test('a built site is inspected next', () => {
  expect(afterBuilding({ kind: 'building', type: 'dock', tile: at(0, 5) })).toEqual({ kind: 'look', tile: at(0, 5) });
});
