import { recipeOf } from '@civilarium/content';
import type { Building, Citizen, Trade, WorldView } from '@civilarium/contracts';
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
  const citizen = world.citizens.find((c) => c.id === shift.citizenId);
  return citizen ? laborOf(world, citizen, building, shift.ramp) : 0;
}

/** The effective labor a citizen would give a building at a ramp: skill × ramp × the work-minutes their walk leaves. */
export function laborOf(world: WorldView, citizen: Citizen, building: Building, ramp: number): number {
  const route = routeFromHome(world, citizen, building);
  return route ? laborFor(building, citizen.skill, ramp, workMinutes(2 * route.minutes)) : 0;
}

/** Labor from a skill table, ramp and minutes. A job with no trade counts everyone as average and at full ramp. */
export function laborFor(building: Building, skill: Readonly<Record<Trade, number>>, ramp: number, minutes: number): number {
  const recipe = recipeOf(building.type);
  return recipe ? skill[recipe.trade] * ramp * minutes : LABOR_PER_MINUTE * minutes;
}
