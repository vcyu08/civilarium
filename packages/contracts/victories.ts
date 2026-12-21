/** GDD section 05's three ways to finish. */
export const VICTORIES = ['prosperity', 'stewardship', 'learning'] as const;
export type Victory = (typeof VICTORIES)[number];

export type ConditionName =
  | 'residents' | 'foodDays' | 'employment' | 'forestStock' | 'foodCoverage' | 'discoveries' | 'graduates' | 'waterCoverage';

/** Why a streak ended: the first condition that failed, its value (null when it cannot be measured yet) and target. */
export interface StreakReset {
  readonly day: number;
  readonly condition: ConditionName;
  readonly value: number | null;
  readonly target: number;
  /** The days the streak had held. */
  readonly held: number;
}

/** Phase 4 decision 8: each victory's streak, its last reset, and the victory won, if any. */
export interface VictoryState {
  readonly streaks: Readonly<Record<Victory, number>>;
  readonly resets: Readonly<Record<Victory, StreakReset | null>>;
  readonly won: { readonly victory: Victory; readonly day: number } | null;
}
