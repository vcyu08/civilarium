import { units } from '@civilarium/contracts';
import type { BuildableType, EdgeMode, Milliunits } from '@civilarium/contracts';

export interface Facility {
  readonly wood: Milliunits;
  readonly stone: Milliunits;
  /** Crew-days of work: the GDD's build days assume the full crew. */
  readonly crewDays: number;
  /** The research project that unlocks it. */
  readonly technology?: 'tools' | 'pottery' | 'writing' | 'currency' | 'sanitation';
  /** Places for a building that makes no good, so has no recipe (GDD section 03). */
  readonly jobs?: number;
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
  market: { ...build(20, 8, 7), technology: 'currency', jobs: 2 },
  // Phase 3 decision 10: the school needs Writing again.
  school: { ...build(20, 10, 8), technology: 'writing' },
  workshop: { ...build(24, 12, 8), technology: 'tools', jobs: 2 },
  clinic: { ...build(22, 14, 9), technology: 'sanitation', jobs: 2 },
};

/** What the Phase 3 buildings do (GDD section 03; Guilds from section 04). */
export const BUILDING_EFFECTS = {
  /** Food storage each granary adds to the hall's. */
  granaryFood: units(1800),
  /**
   * A staffed workshop takes 1 wood and 1 stone a day to raise up to three farms' yield 15% (TDD M02's × workshop).
   * Its farms are its neighbours, or with Guilds those within two cells, for double the inputs.
   */
  workshop: { wood: units(1), stone: units(1), boost: 1150, farms: 3, reach: 1, guildsReach: 2, guildsInputs: 2 },
  /** A staffed clinic covers 24 residents, and halves their monthly illness risk above the base (TDD M15). */
  clinicResidents: 24,
} as const;

/** Cost and work per edge (GDD section 03). */
export const edgeWorks: Readonly<Record<EdgeMode, Facility>> = {
  path: build(1, 0, 1),
  bridge: build(6, 2, 3),
};
