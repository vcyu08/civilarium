import type { BuildingId, BuildingProject, TileId, WorldView } from '@civilarium/contracts';
import { campsAllowed, isCoastal, isDrySeason, isFertile, jobsAt, seamLeft } from '@civilarium/runtime/messages';
import { tileOf } from './layout.ts';
import { amount, buildingNames } from './words.ts';
import { cueWords } from './cues.ts';

const terrainNames = { grass: 'Grass', hills: 'Hills', forest: 'Forest', rock: 'Rock' } as const;

export interface Description {
  readonly title: string;
  readonly lines: readonly string[];
}

/** The building planned on a cell. */
export const plannedAt = (world: WorldView, id: TileId): BuildingProject | undefined =>
  world.queue.find((p): p is BuildingProject => 'tileId' in p && p.tileId === id);

/** Phase 3 Task 2: how much stone the quarry's seams still hold. */
function seamText(world: WorldView, id: BuildingId): string {
  const { left, total } = seamLeft(world, id);
  return left === 0 ? 'Worked out: the seam is spent' : `Seam: ${amount(left)} of ${amount(total)} stone left`;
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
        ...(jobs > 0 ? [`${building.assignedIds.length} of ${jobs} workers`] : []),
        // 1.2 Task 7: what the diorama shows here, in words.
        ...cueWords(world, building),
        ...(building.type === 'farm' && isDrySeason(world) ? ['Dry season: smaller harvest'] : []),
        ...(building.type === 'quarry' ? [seamText(world, building.id)] : []),
        ...(building.type === 'lumberCamp' && !campsAllowed(world).has(building.id) ? ['Idle: no extraction permit for this camp'] : []),
        ground, ...coast,
      ],
    };
  }
  // Phase 9 Task 3: an earlier settlement's building, standing empty until it is cleared.
  const ruin = world.campaign?.ruins.find((r) => r.tileId === id);
  if (ruin) return { title: `Ruin of a ${buildingNames[ruin.type].toLowerCase()}`, lines: ['Left by an earlier settlement, standing empty', ground, ...coast] };
  const project = plannedAt(world, id);
  if (project) {
    return {
      title: `Planned ${buildingNames[project.type].toLowerCase()}`,
      lines: [project.state === 'active' ? 'Being built' : 'Waiting for the crew', ground, ...coast],
    };
  }
  return { title: ground, lines: ['Nothing built here', ...coast] };
}
