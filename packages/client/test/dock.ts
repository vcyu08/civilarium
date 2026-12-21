import { allocateId } from '@civilarium/contracts';
import type { BuildingId, World } from '@civilarium/contracts';
import { createVillage, tileIdAt } from '@civilarium/sim-core';

/** Aurel with a dock at (5, 0) that no path reaches. */
export function withDock(): { world: World; dock: BuildingId; tile: number } {
  const world = createVillage('aurel');
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const tile = tileIdAt(5, 0) ?? 0;
  world.buildings.push({ id, type: 'dock', tileId: tile as never, assignedIds: [], remainder: 0 });
  return { world, dock: id, tile };
}
