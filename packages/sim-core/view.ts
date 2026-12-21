import { recipeOf } from '@civilarium/content';
import { dayOfTick } from '@civilarium/contracts';
import type { BuildingId, BuildingType, TileId, WorldView } from '@civilarium/contracts';
import { nearestHomes } from './commute.ts';
import { isDry } from './production.ts';

// Reads for display, using the same rules the engine runs on. Nothing here feeds back into the world.
export { isCoastal, isFertile } from './sites.ts';

/** One worker's way to work. */
export interface Commute {
  readonly building: BuildingId;
  /** Counts from 0 within the building. PHASE-2: the citizen's ID replaces it. */
  readonly worker: number;
  /** Every cell from home to work, both included. */
  readonly tiles: readonly TileId[];
}

/** Equally near houses take turns, which changes no one's walking time. Workers without a route stay at home. */
export function commutes(world: WorldView): Commute[] {
  return world.buildings.flatMap((building) => {
    const staff = building.assignedIds.length;
    const routes = staff > 0 ? nearestHomes(world, building.tileId) : [];
    return Array.from({ length: staff }, (_, worker) => ({ worker, route: routes[worker % routes.length] }))
      .flatMap(({ worker, route }) => (route ? [{ building: building.id, worker, tiles: route.tiles }] : []));
  });
}

export const isDrySeason = (world: WorldView): boolean => isDry(dayOfTick(world.tick));

/** Workers at full staffing, or 0 where nobody works. */
export const jobsAt = (type: BuildingType): number => recipeOf(type)?.jobs ?? 0;
