import { workday } from '@civilarium/content';
import type { Building, Citizen, TileId, WorldView } from '@civilarium/contracts';
import { routeBetween } from './routes.ts';
import type { Route } from './routes.ts';

/**
 * M05: minutes of a day's work left after the walk there and back, from 0 to 480. Whole minutes, so the labor of
 * several workers adds up exactly and is divided only once.
 */
export const workMinutes = (roundTripMinutes: number): number =>
  Math.max(0, Math.min(workday.workMinutes, workday.awayMinutes - roundTripMinutes));

/** M05: the share of a full day's work left after walking there and back. */
export const commuteShare = (roundTripMinutes: number): number => workMinutes(roundTripMinutes) / workday.workMinutes;

/** For a building not yet staffed, such as a placement preview: the routes from the nearest houses. Ties keep ID order. */
export function nearestHomes(world: WorldView, workplace: TileId): readonly Route[] {
  const routes = world.buildings
    .filter((b) => b.type === 'house')
    .flatMap((house) => routeBetween(world, house.tileId, workplace) ?? []);
  const least = Math.min(Infinity, ...routes.map((route) => route.minutes));
  return routes.filter((route) => route.minutes === least);
}

/** M05: a worker's way from their own home to their workplace, or null without a home, a job or a route. */
export function routeToWork(world: WorldView, citizen: Citizen): Route | null {
  const home = world.buildings.find((b) => b.id === citizen.homeId);
  const work = world.buildings.find((b) => b.id === citizen.workplaceId);
  return home && work ? routeBetween(world, home.tileId, work.tileId) : null;
}

/** The work-minutes a building's workers bring in a day, each from their own home. No route, no work. */
export function workMinutesAt(world: WorldView, building: Building): number {
  return building.assignedIds.reduce((sum, citizenId) => {
    const citizen = world.citizens.find((c) => c.id === citizenId);
    const route = citizen ? routeToWork(world, citizen) : null;
    return sum + (route ? workMinutes(2 * route.minutes) : 0);
  }, 0);
}
