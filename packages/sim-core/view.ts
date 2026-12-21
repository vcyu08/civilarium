import { recipeOf } from '@civilarium/content';
import { dayOfTick } from '@civilarium/contracts';
import type { BuildingId, BuildingType, CitizenId, TileId, WorldView } from '@civilarium/contracts';
import { routeToWork } from './commute.ts';
import { isDry } from './production.ts';

// Reads for display, using the same rules the engine runs on. Nothing here feeds back into the world.
export { isCoastal, isFertile } from './sites.ts';

/** One worker's way to work. */
export interface Commute {
  readonly building: BuildingId;
  readonly citizen: CitizenId;
  /** Counts from 0 within the building, so workers can stand side by side. */
  readonly worker: number;
  /** Every cell from home to work, both included. */
  readonly tiles: readonly TileId[];
}

/**
 * Each worker walks from their own home (M05). Workers without a route stay at home. PHASE-2: the crew walks to its
 * sites and is drawn with Task 12, so the hall has no commute here.
 */
export function commutes(world: WorldView): Commute[] {
  return world.buildings.filter((b) => b.type !== 'hall').flatMap((building) =>
    building.assignedIds.flatMap((citizenId, worker) => {
      const citizen = world.citizens.find((c) => c.id === citizenId);
      const route = citizen ? routeToWork(world, citizen) : null;
      return route ? [{ building: building.id, citizen: citizenId, worker, tiles: route.tiles }] : [];
    }));
}

export const isDrySeason = (world: WorldView): boolean => isDry(dayOfTick(world.tick));

/** Workers at full staffing, or 0 where nobody works. */
export const jobsAt = (type: BuildingType): number => recipeOf(type)?.jobs ?? 0;
