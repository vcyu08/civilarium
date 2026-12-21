import { allocateId } from '@civilarium/contracts';
import type { BuildingId, CitizenId, EventId, LifeEvent, LifeEventKind, TermValue, World } from '@civilarium/contracts';

/** Bumped whenever a kind's measurements change meaning, so old facts can still be told apart. */
const TEMPLATE_VERSION = 1;

interface Details {
  readonly location?: BuildingId | null;
  readonly measurements?: Readonly<Record<string, number>>;
  readonly terms?: readonly TermValue[];
  readonly parentEventIds?: readonly EventId[];
}

/** Records a life event as a fact with its subjects, the main one first (TDD section 02). */
export function record(world: World, kind: LifeEventKind, subjectIds: readonly CitizenId[], details: Details = {}): LifeEvent {
  const { id, cursor } = allocateId<EventId>(world.nextId);
  world.nextId = cursor;
  const event: LifeEvent = {
    id, tick: world.tick, kind, subjectIds, parentEventIds: details.parentEventIds ?? [], measurements: details.measurements ?? {},
    terms: details.terms ?? [], location: details.location ?? null, templateVersion: TEMPLATE_VERSION,
  };
  world.events.push(event);
  return event;
}
