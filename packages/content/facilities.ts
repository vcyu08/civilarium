import { units } from '@civilarium/contracts';
import type { BuildableType, EdgeMode, Milliunits } from '@civilarium/contracts';

export interface Facility {
  readonly wood: Milliunits;
  readonly stone: Milliunits;
  /** Crew-days of work: the GDD's build days assume the full crew. */
  readonly crewDays: number;
  /** The research project that unlocks it. */
  readonly technology?: 'tools' | 'pottery' | 'writing' | 'currency' | 'sanitation';
}

/** GDD section 03: the crew has four places, filled by adults who work at the hall. */
export const CREW_SIZE = 4;

const build = (wood: number, stone: number, days: number) =>
  ({ wood: units(wood), stone: units(stone), crewDays: days * CREW_SIZE });

/** Construction costs, build days and unlocks (GDD section 03). */
export const facilities: Readonly<Record<BuildableType, Facility>> = {
  house: build(10, 2, 3),
  farm: build(12, 2, 5),
  well: build(4, 6, 3),
  lumberCamp: build(6, 0, 3),
  quarry: build(8, 0, 4),
  dock: build(16, 4, 6),
  granary: { ...build(18, 6, 6), technology: 'pottery' },
  market: { ...build(20, 8, 7), technology: 'currency' },
  // PHASE-3: the school needs Writing. Phase 2 decision 1 opens it from day 1 so citizens have somewhere to study.
  school: build(20, 10, 8),
  workshop: { ...build(24, 12, 8), technology: 'tools' },
  clinic: { ...build(22, 14, 9), technology: 'sanitation' },
};

/** Cost and work per edge (GDD section 03). */
export const edgeWorks: Readonly<Record<EdgeMode, Facility>> = {
  path: build(1, 0, 1),
  bridge: build(6, 2, 3),
};
