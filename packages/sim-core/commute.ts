import { workday } from '@civilarium/content';
import type { TileId, WorldView } from '@civilarium/contracts';
import { routeBetween } from './routes.ts';
import type { Route } from './routes.ts';

/** M05: the share of a full day's work left after walking there and back. */
export const commuteShare = (roundTripMinutes: number): number =>
  Math.max(0, Math.min(1, (workday.awayMinutes - roundTripMinutes) / workday.workMinutes));

/** PHASE-2: residents have no homes yet, so everyone commutes from the house nearest their job. Ties keep ID order. */
export function nearestHomes(world: WorldView, workplace: TileId): readonly Route[] {
  const routes = world.buildings
    .filter((b) => b.type === 'house')
    .flatMap((house) => routeBetween(world, house.tileId, workplace) ?? []);
  const least = Math.min(Infinity, ...routes.map((route) => route.minutes));
  return routes.filter((route) => route.minutes === least);
}

/** No route, no work. */
export const commuteShareAt = (world: WorldView, workplace: TileId): number =>
  commuteShare(2 * (nearestHomes(world, workplace)[0]?.minutes ?? Infinity));
