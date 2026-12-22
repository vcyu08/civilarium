import { COOPERATION, PAYOFFS } from '@civilarium/content/rival';
import { dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { CommandRefusal, SetWaterChoice, WaterChoice, World, WorldView } from '@civilarium/contracts';
import type { Plan } from './clock.ts';

// Phase 8 Task 2 (TDD M07, cooperation): the payoff table, perceived trust and discounted returns, in integer
// arithmetic. Trust and returns are in thousandths.

/** Each side's score for one review, row player first. */
export const payoff = (mine: WaterChoice, theirs: WaterChoice): readonly [number, number] => PAYOFFS[mine][theirs];

/** 0.8 × prior + 0.2 × (1 if the other side conserved, else 0), to the nearest thousandth, halves up. */
export const nextTrust = (prior: number, conserved: boolean): number =>
  Math.floor((COOPERATION.trustKeep * prior + (1000 - COOPERATION.trustKeep) * (conserved ? 1000 : 0) + 500) / 1000);

/**
 * Σ δᵗuₜ from t = 0, in thousandths, rounded once, halves up. It is summed exactly over the common denominator
 * underᴺ⁻¹ in BigInt, because 0.9¹⁹ already needs more digits than a double holds.
 */
export function discountedReturn(scores: readonly number[], { over, under } = COOPERATION.discount): number {
  if (scores.length === 0) return 0;
  // Powers by repeated multiplication, which BigInt does exactly (the lint keeps ** out of sim code).
  const powers = (base: number): bigint[] => scores.reduce<bigint[]>((list) => [...list, (list.at(-1) ?? 1n) * BigInt(base)], [1n]);
  const [ups, downs] = [powers(over), powers(under)];
  const last = scores.length - 1;
  let numerator = 0n;
  scores.forEach((score, t) => {
    if (!Number.isSafeInteger(score) || score < 0) throw new RangeError(`a score must be a whole number, not ${score}`);
    numerator += BigInt(score) * (ups[t] ?? 0n) * (downs[last - t] ?? 0n);
  });
  const denominator = downs[last] ?? 1n;
  return Number((numerator * 2000n + denominator) / (2n * denominator));
}

/** The TDD's "reciprocal and fixed strategies". Reciprocal conserves first, then does what the other side did last. */
export type Strategy = 'reciprocal' | 'always-conserve' | 'always-extract';

const choose = (strategy: Strategy, theirLast: WaterChoice | null): WaterChoice =>
  strategy === 'always-conserve' ? 'conserve' : strategy === 'always-extract' ? 'extract' : theirLast ?? 'conserve';

export interface Rounds {
  /** Both choices, round by round, row player first. */
  readonly choices: readonly (readonly [WaterChoice, WaterChoice])[];
  /** Each side's trust of the other before each round, and after the last. */
  readonly trust: readonly (readonly [number, number])[];
  readonly scores: readonly (readonly [number, number])[];
  /** Each side's discounted return over the rounds. */
  readonly returns: readonly [number, number];
}

/** Plays a repeated review between two strategies, as RV1 and the treaty details show it. */
export function playRounds(a: Strategy, b: Strategy, rounds: number = COOPERATION.rounds): Rounds {
  const choices: (readonly [WaterChoice, WaterChoice])[] = [];
  const trust: (readonly [number, number])[] = [[COOPERATION.trustStart, COOPERATION.trustStart]];
  for (let round = 0; round < rounds; round += 1) {
    const last = choices.at(-1);
    const pair = [choose(a, last?.[1] ?? null), choose(b, last?.[0] ?? null)] as const;
    choices.push(pair);
    const [ta, tb] = trust.at(-1) ?? [COOPERATION.trustStart, COOPERATION.trustStart];
    trust.push([nextTrust(ta, pair[1] === 'conserve'), nextTrust(tb, pair[0] === 'conserve')]);
  }
  const scores = choices.map(([x, y]) => payoff(x, y));
  return { choices, trust, scores, returns: [discountedReturn(scores.map((s) => s[0])), discountedReturn(scores.map((s) => s[1]))] };
}

// Phase 8 Task 3 (decisions 3 and 4): the annual water review of a rival game.

const DAYS_PER_YEAR = 360;

/** The year's last tick is about to run: play is held on this boundary so the review can be answered first. */
export const reviewDue = (world: WorldView): boolean =>
  world.rival !== undefined && world.tick % TICKS_PER_DAY === TICKS_PER_DAY - 1 && dayOfTick(world.tick) % DAYS_PER_YEAR === 0;

/**
 * The village upriver's choice, from public information only (decision 7). PHASE-8 Task 4: the rival model chooses;
 * until then it is reciprocal, conserving first and then doing what you did in the year before.
 */
const theirChoice = (world: WorldView): WaterChoice => world.rival?.reviews.at(-1)?.mine ?? 'conserve';

/** At the year's close, after settlement: both choices are scored, both trusts move, and the choices take force. */
export function holdWaterReview(world: World): void {
  const rival = world.rival;
  if (!rival || dayOfTick(world.tick) % DAYS_PER_YEAR !== 0) return;
  const [mine, theirs] = [rival.choice, theirChoice(world)];
  const trust = { mine: nextTrust(rival.trust.mine, theirs === 'conserve'), theirs: nextTrust(rival.trust.theirs, mine === 'conserve') };
  rival.reviews = [...rival.reviews, { year: dayOfTick(world.tick) / DAYS_PER_YEAR, mine, theirs, scores: payoff(mine, theirs), trust }];
  rival.trust = trust;
  rival.inForce = { mine, theirs };
}

export function planWaterChoice(world: WorldView, { seq, choice }: SetWaterChoice): Plan<CommandRefusal> {
  if (!world.rival) return { ok: false, reason: 'no-rival' };
  return {
    ok: true, causeId: `command:${seq}`, transfers: [],
    commit: (next) => { if (next.rival) next.rival.choice = choice; return undefined; },
  };
}
