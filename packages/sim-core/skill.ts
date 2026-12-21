import { recipeOf } from '@civilarium/content';
import type { Building, WorldView } from '@civilarium/contracts';
import { routeFromHome, workMinutes } from './commute.ts';
import { LABOR_PER_MINUTE } from './production.ts';
import { shiftsAt } from './staffing.ts';

// M14. Production is a Phase 1 rule that stays in sim-core (Phase 2 decision 11), and its labor now reads each
// worker's skill and ramp. The ramp's rise is a people model, in sim-systems.

/**
 * Effective labor at a building: skill × ramp × work-minutes summed over today's shifts, each worker walking from
 * their own home, a cover at the newcomer ramp. Every recipe follows M02, so a new dock crew at ramp 0.6 makes
 * 0.6 of its catch.
 */
export function laborAt(world: WorldView, building: Building): number {
  const recipe = recipeOf(building.type);
  return shiftsAt(world, building).reduce((sum, shift) => {
    const citizen = world.citizens.find((c) => c.id === shift.citizenId);
    const route = citizen ? routeFromHome(world, citizen, building) : null;
    if (!citizen || !route) return sum;
    if (!recipe) return sum + LABOR_PER_MINUTE * workMinutes(2 * route.minutes);
    return sum + citizen.skill[recipe.trade] * shift.ramp * workMinutes(2 * route.minutes);
  }, 0);
}
