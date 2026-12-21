import { recipeOf } from '@civilarium/content';
import type { Building, WorldView } from '@civilarium/contracts';
import { routeFromHome, workMinutes } from './commute.ts';
import { LABOR_PER_MINUTE } from './production.ts';
import { shiftsAt } from './staffing.ts';
import type { Shift } from './staffing.ts';

// M14. Production is a Phase 1 rule that stays in sim-core (Phase 2 decision 11), and its labor now reads each
// worker's skill and ramp. The ramp's rise is a people model, in sim-systems.

/**
 * Effective labor at a building: skill × ramp × work-minutes summed over today's shifts, each worker walking from
 * their own home, a cover at the newcomer ramp. Every recipe follows M02, so a new dock crew at ramp 0.6 makes
 * 0.6 of its catch.
 */
export function laborAt(world: WorldView, building: Building): number {
  return shiftsAt(world, building).reduce((sum, shift) => sum + shiftLabor(world, building, shift), 0);
}

/**
 * One shift's effective labor. A job with no trade, such as the hall's crew or the clinic, counts every worker as
 * average and at full ramp.
 */
export function shiftLabor(world: WorldView, building: Building, shift: Shift): number {
  const recipe = recipeOf(building.type);
  const citizen = world.citizens.find((c) => c.id === shift.citizenId);
  const route = citizen ? routeFromHome(world, citizen, building) : null;
  if (!citizen || !route) return 0;
  if (!recipe) return LABOR_PER_MINUTE * workMinutes(2 * route.minutes);
  return citizen.skill[recipe.trade] * shift.ramp * workMinutes(2 * route.minutes);
}
