import type { EventId } from './events.ts';
import type { BuildingId, CitizenId } from './ids.ts';
import type { Tick } from './time.ts';

/** The fifteen events of GDD section 05's conditional pool, by trigger group. */
export const ISLAND_EVENTS = [
  'drought', 'flood', 'richSoil',
  'lowFish', 'bareHillside', 'forestRenewal',
  'housingPetition', 'skilledFamily', 'unmetWater',
  'giftedStudent', 'busyWorkshop', 'tradingVisitor',
  'hearing', 'feast', 'extraPlace',
] as const;
export type IslandEvent = (typeof ISLAND_EVENTS)[number];

/**
 * A fired event waiting for the player's answer (Phase 4 decision 7). Its ID is the island-event fact recorded when it
 * fired. Unanswered, it lapses at the next month close.
 */
export interface Proposal {
  readonly id: EventId;
  readonly event: IslandEvent;
  readonly tick: Tick;
  /** The citizens it is about, such as the gifted student. */
  readonly subjectIds: readonly CitizenId[];
  /** The building it is about, such as the school offering a place. */
  readonly buildingId: BuildingId | null;
}

/** A school's extra student place, offered for 30 days. */
export interface ExtraPlace {
  readonly schoolId: BuildingId;
  /** The last day it lasts. */
  readonly untilDay: number;
}
