import { dayOfTick } from '@civilarium/contracts';
import type { Building, CitizenId, Trade, UtilityTerm, WorldView } from '@civilarium/contracts';
import { isAdult, isSick, JOB_TRADE, livingCitizens, routeFromHome, seatsAt } from '@civilarium/sim-core';
import { compareWithStaying } from './jobs.ts';

// Phase 2 Task 13: the job board (GDD section 02). Every open place says what it needs and why nobody has taken it,
// read with the same utility the citizens choose by (M09).

export type VacancyReason =
  /** No adult is free to choose: all are ill or studying, or there are none. */
  | { readonly kind: 'nobody' }
  /** No free adult's house has a path there. */
  | { readonly kind: 'no-route' }
  /** Someone would rather work here, and moves at their next choice. */
  | { readonly kind: 'next-choice'; readonly citizen: CitizenId; readonly when: 'dawn' | 'month-close' }
  /** Everyone who could come would rather stay; `held` is what keeps the closest of them where they are. */
  | { readonly kind: 'preferred'; readonly citizen: CitizenId; readonly held: UtilityTerm };

export interface Vacancy {
  readonly building: Building;
  readonly open: number;
  /** The trade that does this work best. Anyone may take it; skill only makes them faster. */
  readonly trade: Trade | null;
  readonly reason: VacancyReason;
}

const tradeOf = (building: Building): Trade | null =>
  (Object.hasOwn(JOB_TRADE, building.type) ? JOB_TRADE[building.type as keyof typeof JOB_TRADE] : null);

function reasonAt(world: WorldView, building: Building): VacancyReason {
  const today = dayOfTick(world.tick);
  const free = livingCitizens(world)
    .filter((c) => isAdult(c, today) && c.study === null && !isSick(c, world.tick) && c.workplaceId !== building.id);
  if (free.length === 0) return { kind: 'nobody' };
  const closest = free.filter((c) => routeFromHome(world, c, building) !== null)
    .flatMap((c) => {
      const found = compareWithStaying(world, c, building);
      return found ? [{ citizen: c, ...found }] : [];
    })
    .sort((a, b) => a.gap - b.gap || a.citizen.id - b.citizen.id)[0];
  if (!closest) return { kind: 'no-route' };
  if (closest.gap < 0) return { kind: 'next-choice', citizen: closest.citizen.id, when: closest.citizen.workplaceId === null ? 'dawn' : 'month-close' };
  return { kind: 'preferred', citizen: closest.citizen.id, held: closest.held };
}

/** Every building with places open, in ID order. */
export const vacancies = (world: WorldView): Vacancy[] => world.buildings.flatMap((building): Vacancy[] => {
  const open = seatsAt(building) - building.assignedIds.length;
  return open > 0 ? [{ building, open, trade: tradeOf(building), reason: reasonAt(world, building) }] : [];
});
