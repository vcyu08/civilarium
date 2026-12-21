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

/** M05: a citizen's way from their own home to a building, or null without a home or a route. */
export function routeFromHome(world: WorldView, citizen: Citizen, building: Building): Route | null {
  const home = world.buildings.find((b) => b.id === citizen.homeId);
  return home ? routeBetween(world, home.tileId, building.tileId) : null;
}

/** M05: a worker's way from their own home to their workplace, or null without a home, a job or a route. */
export function routeToWork(world: WorldView, citizen: Citizen): Route | null {
  const work = world.buildings.find((b) => b.id === citizen.workplaceId);
  return work ? routeFromHome(world, citizen, work) : null;
}
