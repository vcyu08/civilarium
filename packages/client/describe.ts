import type { BuildingProject, TileId, WorldView } from '@civilarium/contracts';
import { isCoastal, isDrySeason, isFertile, jobsAt } from '@civilarium/runtime/messages';
import { tileOf } from './layout.ts';
import { buildingNames } from './words.ts';

const terrainNames = { grass: 'Grass', hills: 'Hills', forest: 'Forest', rock: 'Rock' } as const;

export interface Description {
  readonly title: string;
  readonly lines: readonly string[];
}

/** The building planned on a cell. */
export const plannedAt = (world: WorldView, id: TileId): BuildingProject | undefined =>
  world.queue.find((p): p is BuildingProject => 'tileId' in p && p.tileId === id);

/** What the map shows on a cell, in words, so that color never carries it alone (GDD section 06). */
export function describeTile(world: WorldView, id: TileId): Description {
  const tile = tileOf(world, id);
  const ground = isFertile(tile) ? 'Fertile grass' : terrainNames[tile.terrain];
  const coast = isCoastal(tile) ? ['On the coast'] : [];
  const building = world.buildings.find((b) => b.tileId === id);
  if (building) {
    const jobs = jobsAt(building.type);
    return {
      title: buildingNames[building.type],
      lines: [
        ...(jobs > 0 ? [`${building.assignedIds.length} of ${jobs} workers`] : []),
        ...(building.type === 'farm' && isDrySeason(world) ? ['Dry season: smaller harvest'] : []),
        ground, ...coast,
      ],
    };
  }
  const project = plannedAt(world, id);
  if (project) {
    return {
      title: `Planned ${buildingNames[project.type].toLowerCase()}`,
      lines: [project.state === 'active' ? 'Being built' : 'Waiting for the crew', ground, ...coast],
    };
  }
  return { title: ground, lines: ['Nothing built here', ...coast] };
}
