import { dayOfTick } from '@civilarium/contracts';
import type { Building, IslandEvent, World, WorldView } from '@civilarium/contracts';

// Phase 5 Task 6: the timed effects of the events that happen to the island (GDD section 05). Dawn expires them first
// (TDD section 03); while one lasts, it scales a yield or a risk.

const PER = 1000;

/** The effects in force today, optionally of one event. */
export function activeEffects(world: WorldView, event?: IslandEvent) {
  const today = dayOfTick(world.tick);
  return world.effects.filter((e) => e.fromDay <= today && today <= e.untilDay && (event === undefined || e.event === event));
}

/** Dawn: effects whose last day has passed end here. */
export function expireEffects(world: World): void {
  const today = dayOfTick(world.tick);
  if (world.effects.some((e) => e.untilDay < today)) world.effects = world.effects.filter((e) => e.untilDay >= today);
}

/**
 * The share of its yield a building keeps under today's effects, in thousandths, multiplied together: a drought cuts
 * every farm, rich soil and a bare hillside act on one farm, and low fish halves every dock.
 */
export function yieldShare(world: WorldView, building: Building): number {
  return activeEffects(world).reduce((share, e) => {
    const applies = e.buildingId === null
      ? (e.event === 'drought' && building.type === 'farm') || (e.event === 'lowFish' && building.type === 'dock')
      : e.buildingId === building.id && (e.event === 'richSoil' || e.event === 'bareHillside');
    return applies ? Math.floor((share * e.permille) / PER) : share;
  }, PER);
}

/** The wood a busy workshop saves at its next cycle from the dawn after the event, in milliunits; 0 when none waits. */
export const workshopSaving = (world: WorldView, workshopId: number): number =>
  activeEffects(world, 'busyWorkshop').find((e) => e.buildingId === workshopId)?.permille ?? 0;
