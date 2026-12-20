import type { BuildingType, TileId, WorldView } from '@civilarium/contracts';
import { isCoastal, isDrySeason, isFertile, jobsAt } from '@civilarium/runtime/messages';
import { tileOf } from './layout.ts';

export const buildingNames: Readonly<Record<BuildingType, string>> = {
  hall: 'Town hall', house: 'House', farm: 'Farm', well: 'Well', lumberCamp: 'Lumber camp', quarry: 'Quarry', dock: 'Dock',
  granary: 'Granary', market: 'Market', school: 'School', workshop: 'Workshop', clinic: 'Clinic',
};

const terrainNames = { grass: 'Grass', hills: 'Hills', forest: 'Forest', rock: 'Rock' } as const;

export interface Description {
  readonly title: string;
  readonly lines: readonly string[];
}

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
        ...(jobs > 0 ? [`${building.workers} of ${jobs} workers`] : []),
        ...(building.type === 'farm' && isDrySeason(world) ? ['Dry season: smaller harvest'] : []),
        ground, ...coast,
      ],
    };
  }
  const project = world.queue.find((p) => 'tileId' in p && p.tileId === id);
  if (project) {
    return {
      title: `Planned ${buildingNames[project.type as BuildingType].toLowerCase()}`,
      lines: [project.state === 'active' ? 'Being built' : 'Waiting for the crew', ground, ...coast],
    };
  }
  return { title: ground, lines: ['Nothing built here', ...coast] };
}
