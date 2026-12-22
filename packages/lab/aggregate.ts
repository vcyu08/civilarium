import type { TrialOutcome } from './forecast.ts';

// Phase 7 Task 4 (decision 5, TDD section 09): M11 step 4 "Merge by trial index. Sort end values. For percentile q
// interpolate at (N-1)q between adjacent zero-based observations. Keep p10, p50 and p90." Step 5 "Report paired
// differences, extinction share, food shortfall and denominators. Exclude undefined per-capita outcomes and label
// survivor-only results." Results here are reports, not world state, so they may hold fractions.

/** TDD M11 step 4 on values already sorted ascending. */
export function percentile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) throw new RangeError('no observations');
  const at = (sorted.length - 1) * q;
  const below = Math.floor(at);
  const low = sorted[below] ?? 0;
  const high = sorted[Math.min(below + 1, sorted.length - 1)] ?? low;
  return low + (at - below) * (high - low);
}

export interface Spread { readonly n: number; readonly p10: number; readonly p50: number; readonly p90: number }
/** Coverage means nothing on an empty island, so it is read over survivors only and says so. */
export type SurvivorSpread = Spread & { readonly survivorsOnly: true };

export function spread(values: readonly number[]): Spread | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return { n: sorted.length, p10: percentile(sorted, 0.1), p50: percentile(sorted, 0.5), p90: percentile(sorted, 0.9) };
}
const survivors = (values: readonly number[]): SurvivorSpread | null => {
  const found = spread(values);
  return found && { ...found, survivorsOnly: true };
};
const always = (values: readonly number[]): Spread => {
  const found = spread(values);
  if (!found) throw new RangeError('no paths');
  return found;
};

/** 95% coverage. */
export const Z95 = 1.96;

/** A share with its Wilson interval ("Use Wilson intervals at the boundaries"). */
export interface Share { readonly k: number; readonly n: number; readonly p: number; readonly low: number; readonly high: number }

export function wilson(k: number, n: number, z = Z95): Share {
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(k) || k < 0 || k > n) throw new RangeError(`no share of ${k} in ${n}`);
  const p = k / n;
  const z2 = z * z;
  const scale = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / scale;
  const half = (z / scale) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return { k, n, p, low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

/** "For an estimated probability p, standard error ≈ √[p(1−p)/N]." */
export const standardError = (p: number, n: number): number => Math.sqrt((p * (1 - p)) / n);

export interface PlanSummary {
  readonly plan: number;
  readonly paths: number;
  readonly population: Spread;
  readonly timber: Spread;
  readonly knowledge: Spread;
  /** Food unmet since the save, in milliunits, over every path. */
  readonly missedFood: Spread;
  readonly food: SurvivorSpread | null;
  readonly water: SurvivorSpread | null;
  /** The GDD's step 5: "the share of paths that missed meals". */
  readonly missedMeals: Share;
  readonly extinction: Share;
}

export function summarize(outcomes: readonly TrialOutcome[], plan: number): PlanSummary {
  const mine = outcomes.filter((o) => o.plan === plan);
  const alive = mine.filter((o) => !o.extinct);
  return {
    plan, paths: mine.length,
    population: always(mine.map((o) => o.population)), timber: always(mine.map((o) => o.timber)),
    knowledge: always(mine.map((o) => o.knowledge)), missedFood: always(mine.map((o) => o.missedFood)),
    food: survivors(alive.map((o) => o.food)), water: survivors(alive.map((o) => o.water)),
    missedMeals: wilson(mine.filter((o) => o.missedFood > 0).length, mine.length),
    extinction: wilson(mine.filter((o) => o.extinct).length, mine.length),
  };
}

export interface PairedSummary {
  /** Trial indices run under both plans. */
  readonly pairs: number;
  /** Second plan minus first, path by path. */
  readonly population: Spread;
  readonly timber: Spread;
  readonly knowledge: Spread;
  readonly missedFood: Spread;
  /** Only pairs where both paths survived. */
  readonly food: SurvivorSpread | null;
  readonly water: SurvivorSpread | null;
}

/** Paired differences by trial index. A trial index without both plans is an incomplete pair and is left out. */
export function compare(outcomes: readonly TrialOutcome[]): PairedSummary | null {
  const first = new Map(outcomes.filter((o) => o.plan === 0).map((o) => [o.index, o]));
  const pairs = outcomes.filter((o) => o.plan === 1).flatMap((b) => {
    const a = first.get(b.index);
    return a ? [[a, b] as const] : [];
  });
  if (pairs.length === 0) return null;
  const delta = (read: (o: TrialOutcome) => number) => pairs.map(([a, b]) => read(b) - read(a));
  const bothAlive = pairs.filter(([a, b]) => !a.extinct && !b.extinct);
  return {
    pairs: pairs.length,
    population: always(delta((o) => o.population)), timber: always(delta((o) => o.timber)),
    knowledge: always(delta((o) => o.knowledge)), missedFood: always(delta((o) => o.missedFood)),
    food: survivors(bothAlive.map(([a, b]) => b.food - a.food)), water: survivors(bothAlive.map(([a, b]) => b.water - a.water)),
  };
}
