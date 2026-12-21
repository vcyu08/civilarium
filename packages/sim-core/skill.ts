import { RAMP, recipeOf } from '@civilarium/content';
import { dayOfTick, permille } from '@civilarium/contracts';
import type { Building, World, WorldView } from '@civilarium/contracts';
import { routeToWork, workMinutes } from './commute.ts';
import { LABOR_PER_MINUTE } from './production.ts';

// M14. Production is a Phase 1 rule that stays in sim-core (Phase 2 decision 11), and its labor now reads each
// worker's skill and ramp. PHASE-2: the ramp's daily rise moves to sim-systems with the other people models once
// the rules are composed there (Task 5).

/**
 * Effective labor at a building: skill × ramp × work-minutes summed over its workers, each walking from their own
 * home. PHASE-3: only the farm follows M02 in Phase 2, so a flat recipe counts work-minutes alone, and a new dock
 * crew at ramp 0.6 still makes its full catch.
 */
export function laborAt(world: WorldView, building: Building): number {
  const recipe = recipeOf(building.type);
  return building.assignedIds.reduce((sum, citizenId) => {
    const citizen = world.citizens.find((c) => c.id === citizenId);
    const route = citizen ? routeToWork(world, citizen) : null;
    if (!citizen || !route) return sum;
    const weight = recipe?.laborExponent === undefined ? LABOR_PER_MINUTE : citizen.skill[recipe.trade] * citizen.ramp;
    return sum + weight * workMinutes(2 * route.minutes);
  }, 0);
}

/** M14: a worker's ramp rises 0.1 on each 30th day after their hire, until it is full. */
export function rampUp(world: World): void {
  const today = dayOfTick(world.tick);
  world.citizens = world.citizens.map((c) => {
    if (c.hiredDay === null || c.ramp >= RAMP.full) return c;
    const days = today - c.hiredDay;
    if (days <= 0 || days % RAMP.stepDays !== 0) return c;
    return { ...c, ramp: permille(Math.min(RAMP.full, c.ramp + RAMP.step)) };
  });
}
