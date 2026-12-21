import { DEMOGRAPHY, recipeOf } from '@civilarium/content';
import { dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Good, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';

/** Posted by a building's output reaching the hall, or by goods that waited at a cut-off building arriving later. */
const fromProduction = (causeId: string): boolean => causeId.startsWith('building:') || causeId.startsWith('delivery:');

/** The founding buildings' full daily output, which stands in for the days before day 1 (M01: seed missing history). */
function foundingOutput(world: WorldView, commodity: Good): number {
  return world.map.sites.reduce((sum, site) => {
    const recipe = recipeOf(site.facility);
    return recipe?.commodity === commodity ? sum + recipe.quantity : sum;
  }, 0);
}

/**
 * M01's F or W in milliunits a day: production that reached the hall over the last 30 closed days, before
 * consumption, so output later discarded by full storage still counts. A day is closed from its last tick, when
 * month close reads this. Goods stuck at a cut-off building count when they arrive.
 */
export function dailySupply(world: WorldView, commodity: 'food' | 'water'): number {
  const lastClosed = dayOfTick(world.tick) - (world.tick % TICKS_PER_DAY === TICKS_PER_DAY - 1 ? 0 : 1);
  const first = lastClosed - DEMOGRAPHY.supplyDays + 1;
  const delivered = world.ledger
    .filter((e) => e.destination === HALL && e.commodity === commodity && fromProduction(e.causeId) && dayOfTick(e.tick) >= first)
    .reduce((sum, e) => sum + e.quantity, 0);
  const seededDays = Math.max(0, Math.min(DEMOGRAPHY.supplyDays, 1 - first));
  return (delivered + seededDays * foundingOutput(world, commodity)) / DEMOGRAPHY.supplyDays;
}
