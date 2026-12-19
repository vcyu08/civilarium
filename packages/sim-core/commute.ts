import { workday } from '@civilarium/content';
import type { TileId, WorldView } from '@civilarium/contracts';
import { routeBetween } from './routes.ts';

/** M05: the share of a full day's work left after walking there and back. */
export const commuteShare = (roundTripMinutes: number): number =>
  Math.max(0, Math.min(1, (workday.awayMinutes - roundTripMinutes) / workday.workMinutes));

/** PHASE-2: residents have no homes yet, so everyone commutes from the house nearest their job. No route, no work. */
export function commuteShareAt(world: WorldView, workplace: TileId): number {
  const walks = world.buildings
    .filter((b) => b.type === 'house')
    .map((house) => routeBetween(world, house.tileId, workplace)?.minutes ?? Infinity);
  return commuteShare(2 * Math.min(Infinity, ...walks));
}
