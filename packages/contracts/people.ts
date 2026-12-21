import type { BuildingId, CitizenId, HouseholdId, TileId } from './ids.ts';
import type { Good, StoreAccount } from './ledger.ts';
import type { GameDay, Tick } from './time.ts';
import type { Centicoins, Milliunits, Permille } from './units.ts';

/** One trade per kind of job (approved for Phase 2). Later phases add the trades of the buildings they bring. */
export const TRADES = ['farming', 'fishing', 'water', 'forestry', 'quarrying', 'building', 'teaching'] as const;
export type Trade = (typeof TRADES)[number];

/** The five benefits M09 scores a job on. */
export const BENEFITS = ['security', 'income', 'learning', 'relationships', 'creativity'] as const;
export type Benefit = (typeof BENEFITS)[number];

/** Dead and departed citizens keep their records, so family links and the chronicle can still name them. */
export type CitizenStatus = 'living' | 'dead' | 'departed';

/** TDD section 02. */
/** A course at a school: its trade and the student-days done, from 0 to 179. */
export interface Study {
  readonly schoolId: BuildingId;
  readonly trade: Trade;
  readonly days: number;
}

export interface Citizen {
  readonly id: CitizenId;
  /** Shown on the citizen card and in the chronicle. Approved addition to the TDD section 02 record. */
  readonly name: string;
  /** Calendar day of birth. Founders were born before day 1, so theirs is zero or below. */
  readonly birthDay: number;
  /** The household they belong to, or last belonged to. */
  readonly householdId: HouseholdId;
  /** Sorted. Founders have none. */
  readonly parentIds: readonly CitizenId[];
  /** A house. Null once they have died or left. */
  readonly homeId: BuildingId | null;
  /** Null without a job. The construction crew works at the hall. */
  readonly workplaceId: BuildingId | null;
  /** M14: from 500 to 1500 in every trade. */
  readonly skill: Readonly<Record<Trade, Permille>>;
  /** M14: courses completed, from 0 to 3. */
  readonly education: number;
  /** M14: the trades of every course completed, in order. A graduate starts at ramp 0.8 in these. */
  readonly graduated: readonly Trade[];
  /** M14: the course under way, or null. A student has no job. */
  readonly study: Study | null;
  /** M14: from 600 to 1000 at the current workplace. */
  readonly ramp: Permille;
  /** M14: the day they started at their current workplace, which sets when their ramp rises. Null without a job. */
  readonly hiredDay: GameDay | null;
  /** M15: ill until this tick, or null. */
  readonly illnessUntil: Tick | null;
  /** M09: non-negative and summing to 1000. */
  readonly weights: Readonly<Record<Benefit, Permille>>;
  /** Need not yet met. */
  readonly deficits: Readonly<Record<'food' | 'water', Milliunits>>;
  /** Their own coins, kept apart from the household's. */
  readonly walletId: StoreAccount;
  readonly status: CitizenStatus;
  /** The tiles of their walk to work, home first. Empty while they stay home. */
  readonly path: readonly TileId[];
  /** When they last chose a job, or null if never. */
  readonly lastChoiceTick: Tick | null;
}

/** TDD section 02. */
export interface Household {
  readonly id: HouseholdId;
  /** The living members, sorted. */
  readonly memberIds: readonly CitizenId[];
  /** A house. Null once no member lives on the island. */
  readonly dwellingId: BuildingId | null;
  /** The month plan set at each month close (Phase 4 decision 3): 30 days of food at the ration and price. */
  readonly budget: Centicoins;
  readonly inventoryId: StoreAccount;
  /** What the household used this month, by good. */
  readonly monthlyConsumption: Readonly<Record<Good, Milliunits>>;
}
