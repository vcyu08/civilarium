import { units } from '@civilarium/contracts';
import { createVillage, openStocks } from '@civilarium/sim-core';
import type { World } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { fishCues, trees } from '../scenery.ts';

// Phase 5 Task 5: the island shows its stocks: trees by the forest, fish shadows and gulls by the fish.

const withStocks = (fish: number, forest: number): World => {
  const world = createVillage('aurel');
  openStocks(world, { fish, forest });
  return world;
};

test('the tree count follows the forest stock, out of its capacity of 500', () => {
  const full = trees(withStocks(units(800), units(500))).length;
  expect(full).toBeGreaterThan(20);
  expect(trees(withStocks(units(800), units(250))).length).toBe(Math.floor(full / 2));
  expect(trees(withStocks(units(800), units(400))).length).toBe(Math.floor((full * 4) / 5));
  expect(trees(withStocks(units(800), 0))).toEqual([]);
  // Felling thins the woods: the trees left at 250 are among those at 400.
  const at = (forest: number) => new Set(trees(withStocks(units(800), forest)).map((t) => `${t.x},${t.z}`));
  const half = at(units(250));
  const most = at(units(400));
  expect([...half].every((t) => most.has(t))).toBe(true);
});

test('each dock has fewer fish shadows and gulls as the fish stock falls', () => {
  const docked = (fish: number) => {
    const world = withStocks(fish, units(400));
    const camp = world.buildings.find((b) => b.type === 'lumberCamp');
    if (!camp) throw new Error('no building to copy');
    const coast = world.map.tiles.find((t) => t.neighbors.some((n) => n === null) && !world.buildings.some((b) => b.tileId === t.id));
    if (!coast) throw new Error('no coast');
    world.buildings.push({ ...camp, id: 9999 as never, type: 'dock', tileId: coast.id, assignedIds: [] });
    return fishCues(world);
  };
  expect([docked(units(1000)).shadows.length, docked(units(1000)).gulls.length]).toEqual([4, 2]);
  expect([docked(units(500)).shadows.length, docked(units(500)).gulls.length]).toEqual([2, 1]);
  expect([docked(units(100)).shadows.length, docked(units(100)).gulls.length]).toEqual([0, 0]);
  expect(fishCues(withStocks(units(1000), units(400)))).toEqual({ shadows: [], gulls: [] });
});
