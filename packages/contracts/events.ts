import type { BuildingId, CitizenId, Id } from './ids.ts';
import type { Benefit } from './people.ts';
import type { Tick } from './time.ts';

export type EventId = Id<'event'>;

/** The life events recorded (TDD section 02 Event); `mobility` is a yearly M08 proposal and its answer. */
export const LIFE_EVENTS = ['job-change', 'graduation', 'birth', 'death', 'arrival', 'departure', 'mobility', 'grant-cut',
  // Phase 4 decision 7: an island event fired as a proposal, and the player's answer to it.
  'island-event', 'event-answer',
  // Phase 4 decision 8: a victory held for 360 days.
  'victory',
  // Phase 4 decision 10: a policy that took effect at dawn, so the chronicle has a record behind it.
  'policy'] as const;
export type LifeEventKind = (typeof LIFE_EVENTS)[number];

/** One part of an M09 utility: a weighted benefit, the walk, the switching cost or the noise. */
export type UtilityTerm = Benefit | 'travel' | 'switching' | 'noise';
export interface TermValue {
  readonly term: UtilityTerm;
  /** Millionths of utility. */
  readonly value: number;
}

/**
 * A fact, stored apart from any text that describes it (TDD section 02). Measurements are whole numbers, named by
 * kind. A choice keeps its two largest utility terms, by how much each favored the choice over staying put.
 */
export interface LifeEvent {
  readonly id: EventId;
  readonly tick: Tick;
  readonly kind: LifeEventKind;
  /** The citizens it is about, the main one first. */
  readonly subjectIds: readonly CitizenId[];
  readonly parentEventIds: readonly EventId[];
  readonly measurements: Readonly<Record<string, number>>;
  readonly terms: readonly TermValue[];
  readonly location: BuildingId | null;
  readonly templateVersion: number;
}
