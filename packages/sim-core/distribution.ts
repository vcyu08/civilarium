import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { WorldView } from '@civilarium/contracts';
import { balance } from './ledger.ts';
import { WAGE_POOL } from './money.ts';
import { isAdult, livingCitizens } from './people.ts';

// Phase 4 Task 1: M04 distribution and solvency (TDD section 06). Liquid wealth is the citizens' wallets, the treasury
// left out. Sums are BigInt, so they stay exact past a double's range, and the one sort is O(n log n).

/** Why there is no measure: nobody holds a wallet, or every wallet is empty. */
export type NoMeasure = 'no-wallets' | 'nothing-held';

/** G as an exact fraction in lowest terms. */
export interface Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

const ascending = (values: readonly number[]): bigint[] => [...values].sort((a, b) => a - b).map((v) => BigInt(v));
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

/** G = 2Σ(i xᵢ)/(n Σxᵢ) − (n + 1)/n over nonnegative balances in ascending order, i from one (TDD M04). */
export function gini(values: readonly number[]): Fraction | NoMeasure {
  const n = BigInt(values.length);
  if (n === 0n) return 'no-wallets';
  const sorted = ascending(values);
  const total = sorted.reduce((s, x) => s + x, 0n);
  if (total === 0n) return 'nothing-held';
  const weighted = sorted.reduce((s, x, i) => s + BigInt(i + 1) * x, 0n);
  const numerator = 2n * weighted - (n + 1n) * total;
  const denominator = n * total;
  const common = gcd(numerator, denominator);
  return { numerator: numerator / common, denominator: denominator / common };
}

/** A fraction in thousandths, rounded half up. */
export const thousandths = ({ numerator, denominator }: Fraction): number =>
  Number((numerator * 2000n + denominator) / (2n * denominator));

/**
 * The Lorenz curve from the origin: for i = 0..n, the point (i/n, cumulative share held by the poorest i), both in
 * thousandths and rounded down. Empty with nobody, and flat at zero then a jump to the top when nothing is held.
 */
export function lorenz(values: readonly number[]): [number, number][] {
  const n = BigInt(values.length);
  if (n === 0n) return [];
  const sorted = ascending(values);
  const total = sorted.reduce((s, x) => s + x, 0n);
  let held = 0n;
  const points: [number, number][] = [[0, 0]];
  sorted.forEach((x, i) => {
    held += x;
    const share = total === 0n ? (i + 1 === sorted.length ? 1000n : 0n) : (held * 1000n) / total;
    points.push([Number((BigInt(i + 1) * 1000n) / n), Number(share)]);
  });
  return points;
}

export interface DistributionView {
  /** Living citizens' wallets counted. */
  readonly wallets: number;
  /** G in thousandths, or why there is none. */
  readonly gini: number | NoMeasure;
  readonly lorenz: readonly (readonly [number, number])[];
  /** Wages paid over the last 30 days, before any tax, in hundredths: tracked apart from wealth (TDD M04). */
  readonly grossIncome: number;
  /** Food eaten over food needed in the last 30 days, in thousandths; 1000 when nothing was needed. */
  readonly foodCoverage: number;
  /** M08's yearly draws over the last 360 days: who moved up a class, down, or stayed. */
  readonly mobility: { readonly up: number; readonly down: number; readonly stayed: number };
}

/** The first tick of the window of `days` whole days that ends before today. */
const windowStart = (world: WorldView, days: number) => firstTickOfDay(gameDay(Math.max(1, dayOfTick(world.tick) - days)));

/** M04 with what the TDD says to show beside it: food coverage and mobility. */
export function distributionView(world: WorldView): DistributionView {
  const balances = [...livingCitizens(world)].sort((a, b) => a.id - b.id).map((c) => balance(world, c.walletId, 'coins'));
  const measure = gini(balances);
  const month = windowStart(world, 30);
  const recent = world.ledger.filter((e) => e.tick >= month && e.tick < world.tick);
  const eaten = recent.filter((e) => e.commodity === 'food' && e.destination === 'external:consumed').reduce((s, e) => s + e.quantity, 0);
  const missed = world.shortages.filter((s) => s.commodity === 'food' && s.tick >= month && s.tick < world.tick).reduce((s, x) => s + x.quantity, 0);
  const year = windowStart(world, 360);
  const draws = world.events.filter((e) => e.kind === 'mobility' && e.tick >= year && e.tick < world.tick);
  const moved = (up: boolean) => draws.filter((e) => {
    const from = e.measurements['from'] ?? 1;
    const to = e.measurements['to'] ?? -1;
    return to >= 0 && to !== from && (to > from) === up;
  }).length;
  return {
    wallets: balances.length,
    gini: typeof measure === 'string' ? measure : thousandths(measure),
    lorenz: lorenz(balances),
    grossIncome: recent.filter((e) => e.causeId === 'wages' && e.source === WAGE_POOL).reduce((s, e) => s + e.quantity, 0),
    foodCoverage: eaten + missed === 0 ? 1000 : Math.floor((eaten * 1000) / (eaten + missed)),
    mobility: { up: moved(true), down: moved(false), stayed: draws.length - moved(true) - moved(false) },
  };
}

/**
 * Rolling coverage of a staple over the last `days` whole days, in thousandths, rounded down: eaten over eaten plus
 * missed. 1000 when nothing was needed (GDD section 05, "use rolling 30-day coverage").
 */
export function rollingCoverage(world: WorldView, commodity: 'food' | 'water', days = 30): number {
  const from = windowStart(world, days);
  const eaten = world.ledger.filter((e) => e.commodity === commodity && e.destination === 'external:consumed' && e.tick >= from && e.tick < world.tick)
    .reduce((s, e) => s + e.quantity, 0);
  const missed = world.shortages.filter((s) => s.commodity === commodity && s.tick >= from && s.tick < world.tick).reduce((s, x) => s + x.quantity, 0);
  return eaten + missed === 0 ? 1000 : Math.floor((eaten * 1000) / (eaten + missed));
}

/**
 * Phase 5 decision 7: M10's happiness, "the mean share of food, water, bed and work-or-study needs met over 30 days",
 * in thousandths. Food and water are their rolling 30-day coverage. Beds and work are read as they stand today, since
 * no record keeps them by day: residents with a home, and adults working or studying. A read-only indicator; no rule
 * reads it.
 */
export interface HappinessView {
  readonly value: number;
  readonly food: number;
  readonly water: number;
  readonly beds: number;
  readonly occupied: number;
}

export function happinessView(world: WorldView): HappinessView {
  const living = livingCitizens(world);
  const adults = living.filter((c) => isAdult(c, dayOfTick(world.tick)));
  const share = (part: number, whole: number) => (whole === 0 ? 1000 : Math.floor((part * 1000) / whole));
  const food = rollingCoverage(world, 'food');
  const water = rollingCoverage(world, 'water');
  const beds = share(living.filter((c) => c.homeId !== null).length, living.length);
  const occupied = share(adults.filter((c) => c.workplaceId !== null || c.study !== null).length, adults.length);
  return { value: Math.floor((food + water + beds + occupied) / 4), food, water, beds, occupied };
}
