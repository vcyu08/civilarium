import { recipeOf } from '@civilarium/content';
import type { World, WorldView } from '@civilarium/contracts';

/** Adults with neither a job nor a place in the crew. The crew is employed even when it has nothing to build. */
export function idleAdults(world: WorldView): number {
  const employed = world.buildings.reduce((sum, b) => sum + b.workers, world.crew);
  return Math.max(0, world.residents.adults - employed);
}

/** PHASE-2: citizens choose jobs (M09). Until then idle adults fill open ones, oldest building first. */
export function fillJobs(world: World): void {
  let idle = idleAdults(world);
  world.buildings = world.buildings.map((building) => {
    const open = (recipeOf(building.type)?.jobs ?? 0) - building.workers;
    const hired = Math.min(open, idle);
    if (hired <= 0) return building;
    idle -= hired;
    return { ...building, workers: building.workers + hired };
  });
}
