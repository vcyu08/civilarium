import type { WorldView } from '@civilarium/contracts';
import { buildingNames } from './words.ts';

// GDD section 06: each life event is announced once, in words, as it happens.

const nameOf = (world: WorldView, id: number | undefined): string => world.citizens.find((c) => c.id === id)?.name ?? 'Someone';

/** What to say about the events after `since`, oldest first. */
export function announce(world: WorldView, since: number): string[] {
  return world.events.filter((e) => e.id > since).flatMap((e): string[] => {
    const who = nameOf(world, e.subjectIds[0]);
    switch (e.kind) {
      case 'birth': return [`${who} was born.`];
      case 'death': return [`${who} died${e.measurements['illness'] === 1 ? ' of illness' : ''}.`];
      case 'arrival': return [`${e.subjectIds.map((id) => nameOf(world, id)).join(' and ')} arrived.`];
      case 'departure': return [`${e.subjectIds.map((id) => nameOf(world, id)).join(' and ')} left the island.`];
      case 'graduation': return [`${who} finished a course.`];
      case 'job-change': {
        const to = world.buildings.find((b) => b.id === e.measurements['to']);
        if (!to) return [`${who} stopped work.`];
        return [e.measurements['study'] === 1 ? `${who} started school.` : `${who} went to work at the ${buildingNames[to.type].toLowerCase()}.`];
      }
      default: return [];
    }
  });
}
