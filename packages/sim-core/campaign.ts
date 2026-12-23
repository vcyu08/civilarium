import { ARCHIVES, RUINS } from '@civilarium/content/campaign';
import { allocateId, milliunits } from '@civilarium/contracts';
import type { BuildableType, BuildingId, Founding, Milliunits, Ruin, TileId, World, WorldView } from '@civilarium/contracts';
import { facilities } from '@civilarium/content';
import { knownFromStart } from './discoveries.ts';

// Phase 9 decisions 1 and 2: a campaign's next settlement lands on the same island among the earlier one's ruins, and
// keeps its discoveries only if Archives was among them.

const bySite = (world: WorldView): ReadonlySet<TileId> => new Set(world.map.sites.map((s) => s.tileId));

/**
 * What the next settlement lands with: every building put up off the starting sites, and every ruin still standing, by
 * cell, and the discoveries in the order made. The starting sites are built again, so nothing on them is carried.
 */
export function foundingOf(world: WorldView, settlement: number): Founding {
  const sites = bySite(world);
  const standing = [...world.buildings, ...(world.campaign?.ruins ?? [])]
    .flatMap((b): { readonly type: BuildableType; readonly tileId: TileId }[] => (b.type === 'hall' || sites.has(b.tileId) ? [] : [{ type: b.type, tileId: b.tileId }]))
    .sort((a, b) => a.tileId - b.tileId);
  return { settlement, ruins: standing, discoveries: world.discoveries.map((d) => d.project) };
}

/**
 * Lays the founding on a new village whose starting buildings and founders are in place: a ruin for each cell of the
 * map left free, IDs in cell order, and the discoveries if Archives is among them (decision 2). Research starts afresh.
 */
export function land(world: World, founding: Founding): void {
  const taken = new Set(world.buildings.map((b) => b.tileId));
  const onMap = new Set(world.map.tiles.map((t) => t.id));
  const ruins: Ruin[] = [];
  for (const { type, tileId } of [...founding.ruins].sort((a, b) => a.tileId - b.tileId)) {
    if (taken.has(tileId) || !onMap.has(tileId)) continue;
    taken.add(tileId);
    const { id, cursor } = allocateId<BuildingId>(world.nextId);
    world.nextId = cursor;
    ruins.push({ id, type, tileId });
  }
  world.campaign = { settlement: founding.settlement, ruins };
  if (founding.discoveries.includes(ARCHIVES)) knownFromStart(world, founding.discoveries);
}

export const ruinOf = (world: WorldView, id: BuildingId): Ruin | undefined => world.campaign?.ruins.find((r) => r.id === id);
export const ruinAt = (world: WorldView, tileId: TileId): Ruin | undefined => world.campaign?.ruins.find((r) => r.tileId === tileId);

/** Decision 2, approved as it stood (Phase 9 Task 10): the share of a ruin's materials that clearing it pays back, rounded down to whole units. */
export function salvageOf(type: BuildableType): { readonly wood: Milliunits; readonly stone: Milliunits } {
  const share = (cost: number): Milliunits => milliunits(Math.floor((cost * RUINS.salvagePermille) / 1_000_000) * 1000);
  return { wood: share(facilities[type].wood), stone: share(facilities[type].stone) };
}
