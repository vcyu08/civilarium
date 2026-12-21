import type { Building, WorldView } from '@civilarium/contracts';
import { vacancies } from '@civilarium/runtime/messages';
import type { CommandContent, Vacancy, VacancyReason } from '@civilarium/runtime/messages';
import { placeOf } from './cells.ts';
import { reasonNames, tradeNames } from './citizen.ts';
import { buildingNames, coinAmount, plural } from './words.ts';

// The job board in words (GDD section 02): each open place, what it needs, and why nobody has taken it.

const nameOf = (world: WorldView, id: number): string => world.citizens.find((c) => c.id === id)?.name ?? 'Someone';

export function reasonText(world: WorldView, reason: VacancyReason): string {
  switch (reason.kind) {
    case 'nobody': return 'Nobody is free to take it: every adult is ill or at school.';
    case 'no-route': return 'No path leads here from anyone\'s house. Build one.';
    case 'next-choice':
      return `${nameOf(world, reason.citizen)} would rather work here and moves ${reason.when === 'dawn' ? 'at dawn' : 'at the month close'}.`;
    case 'preferred':
      return `Everyone would rather stay where they are. ${nameOf(world, reason.citizen)} comes closest, but stays for ${reasonNames[reason.held]}.`;
  }
}

export interface BoardEntry {
  readonly vacancy: Vacancy;
  readonly title: string;
  readonly lines: readonly string[];
}

export function boardEntries(world: WorldView): BoardEntry[] {
  return vacancies(world).map((vacancy) => ({
    vacancy,
    title: `${buildingNames[vacancy.building.type]}, ${placeOf(world, vacancy.building.tileId)}`,
    lines: [
      `${plural(vacancy.open, 'place')} open`,
      vacancy.trade === null ? 'Anyone may take it.' : `Best done by someone skilled in ${tradeNames[vacancy.trade]}. Anyone may take it.`,
      ...(vacancy.wage === null ? [] : [`Pays about ${coinAmount(vacancy.wage)} coins a day after the hire`]),
      `Why: ${reasonText(world, vacancy.reason)}`,
    ],
  }));
}

/** The vacancy at one building, for its own panel and the map. */
export const vacancyAt = (world: WorldView, building: Building): Vacancy | undefined =>
  vacancies(world).find((v) => v.building.id === building.id);

/** The command for a different number of places (decision 9). */
export const placesCommand = (world: WorldView, building: Building, places: number): CommandContent => ({
  type: 'SetPlaces', buildingId: building.id, places, tileRevision: world.tileRevisions[building.tileId - 1] ?? 0,
});
