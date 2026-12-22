import { expect, test } from 'vitest';
import { createVillage } from '@civilarium/sim-core';
import type { TileId } from '@civilarium/contracts';
import { proposalLine, zoningOf } from '../zoning-words.ts';

// Phase 8 Task 8: what the cell panel says about zoning, in a rival game only.

const free = (world: ReturnType<typeof createVillage>): TileId => {
  const tile = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id));
  if (!tile) throw new Error('no free cell');
  return tile.id;
};

test('an island game, or a built cell, has no zoning', () => {
  const island = createVillage('aurel');
  expect(zoningOf(island, free(island))).toBeNull();
  const world = createVillage('aurel', { rival: true });
  expect(zoningOf(world, world.buildings[0]?.tileId ?? (1 as TileId))).toBeNull();
});

test('a vacant cell in a rival game can be zoned, and says what zoning does; a proposal is worded with its chance and cost', () => {
  const world = createVillage('aurel', { rival: true });
  const cell = free(world);
  expect(zoningOf(world, cell)).toEqual({ zoned: false, proposal: null, note: 'Zoned land may propose a house at a month close. You decide whether to build it.' });
  world.development = { zoned: [cell], proposals: [{ id: 77 as never, tileId: cell, chance: 240, tick: world.tick }], lastDraws: [] };
  expect(zoningOf(world, cell)?.zoned).toBe(true);
  expect(proposalLine(world, 77)).toBe('Settlers propose a house here (a 24% chance this month). It costs 10 wood, 2 stone from the hall. It lapses if you clear the zoning.');
});
